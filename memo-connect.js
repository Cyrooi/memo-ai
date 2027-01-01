/*
 * MemoConnect — connectors module for Memo Ai (standalone, no dependencies).
 *
 * What this is:
 *   - GitHub client (user, star, fork, repo status, Actions status, write file,
 *     paced star/fork queue).
 *   - Google OAuth-ready client (Gmail search/send, Calendar list/create).
 *   - Settings UI builder for the above.
 *   - Cloudflare Worker /health checker.
 *
 * What this is NOT / honest limits:
 *   - It stores nothing. The caller passes tokens in and stores them locally
 *     (this device only). Never put a token in code, a repo, or a chat.
 *   - Google needs Mukthar's own free Google Cloud OAuth client ID first
 *     (see memo-connect-setup-guide.md). There is no client secret in the
 *     frontend: this uses Google's browser token flow, so the access token
 *     is short-lived (~1 hour) and the user must reconnect when it expires.
 *     No refresh token is available in this flow.
 *   - Default Google scopes are read-only (Gmail + Calendar). Sending mail
 *     or creating calendar events needs extra scopes added at connect time
 *     (SCOPES.gmailSend / SCOPES.calendarEvents) and listed on the OAuth
 *     consent screen, otherwise Google will refuse with 403.
 *   - Every write/star/fork/send/create call requires opts.approved === true.
 *     The caller must show the user exactly what will happen and get a clear
 *     yes first. Without it these functions throw before any network call.
 */
(function (global) {
  'use strict';

  var GITHUB_API = 'https://api.github.com';
  var GMAIL_API = 'https://gmail.googleapis.com/gmail/v1';
  var CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
  var GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
  var DEFAULT_REDIRECT_URI = 'https://cyrooi.github.io/memo-ai/';

  var SCOPES = {
    gmailReadonly: 'https://www.googleapis.com/auth/gmail.readonly',
    gmailSend: 'https://www.googleapis.com/auth/gmail.send',
    calendarReadonly: 'https://www.googleapis.com/auth/calendar.readonly',
    calendarEvents: 'https://www.googleapis.com/auth/calendar.events'
  };
  var DEFAULT_SCOPES = [SCOPES.gmailReadonly, SCOPES.calendarReadonly];
  var WRITE_SCOPES = DEFAULT_SCOPES.concat([SCOPES.gmailSend, SCOPES.calendarEvents]);

  /* ---------------------------------------------------------------- errors */

  function MemoConnectError(message, code, status) {
    var err = new Error(message);
    err.name = 'MemoConnectError';
    err.code = code || 'error';
    if (status != null) err.status = status;
    return err;
  }

  // Plain-English message for an HTTP failure. `service` is 'GitHub'|'Google'|'Worker'.
  function plainHttpMessage(service, status, serverMessage) {
    var tail = serverMessage ? ' (' + serverMessage + ')' : '';
    if (status === 401) {
      return service === 'GitHub'
        ? 'GitHub said the token is wrong or expired (401). Create a new token and paste it in Settings.' + tail
        : service + ' sign-in expired or is not valid (401). Connect again.' + tail;
    }
    if (status === 403) {
      return service + ' refused this (403). This is usually a rate limit or a missing permission. ' +
        'Stop and wait a while, or check the token/scopes have the needed permission.' + tail;
    }
    if (status === 404) {
      return service + ' could not find that (404). Check the name/path is exactly right, ' +
        'and that the token can see it (private repos need access).' + tail;
    }
    if (status === 409) return service + ' conflict (409). The file changed since it was read — try again.' + tail;
    if (status === 422) return service + ' rejected the request as invalid (422).' + tail;
    if (status === 429) return service + ' rate limit hit (429). Stop now and wait before trying again.' + tail;
    if (status >= 500) return service + ' had a server problem (' + status + '). Try again later.' + tail;
    return service + ' request failed (' + status + ').' + tail;
  }

  function errorCodeForStatus(status) {
    if (status === 401) return 'unauthorized';
    if (status === 403) return 'forbidden_or_rate_limited';
    if (status === 404) return 'not_found';
    if (status === 409) return 'conflict';
    if (status === 422) return 'invalid';
    if (status === 429) return 'rate_limited';
    return 'http_error';
  }

  function isRateLimitError(err) {
    return !!err && (err.status === 429 || err.status === 403);
  }

  /* ---------------------------------------------------------------- helpers */

  var injectedFetch = null;
  function configure(opts) {
    if (opts && typeof opts.fetch === 'function') injectedFetch = opts.fetch;
    if (opts && opts.fetch === null) injectedFetch = null;
  }
  function getFetch(opts) {
    if (opts && typeof opts.fetch === 'function') return opts.fetch;
    if (injectedFetch) return injectedFetch;
    if (typeof global.fetch === 'function') return global.fetch.bind(global);
    throw MemoConnectError('No fetch available in this browser/environment.', 'no_fetch');
  }

  function requireToken(token, what) {
    if (!token || typeof token !== 'string' || !token.trim()) {
      throw MemoConnectError(what + ' is missing. Add it in Settings first.', 'missing_token');
    }
    return token.trim();
  }

  function requireApproved(opts, actionLabel) {
    if (!opts || opts.approved !== true) {
      throw MemoConnectError(
        'Approval required before ' + actionLabel + '. Show the user exactly what will happen and get a clear yes first.',
        'approval_required'
      );
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function encodePath(path) {
    return String(path).split('/').map(encodeURIComponent).join('/');
  }

  function utf8ToBase64(text) {
    var str = String(text);
    if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64');
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return global.btoa(bin);
  }

  function base64Url(text) {
    return utf8ToBase64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function requestJson(service, url, init, opts) {
    var doFetch = getFetch(opts);
    var res;
    try {
      res = await doFetch(url, init || {});
    } catch (e) {
      throw MemoConnectError(
        'Could not reach ' + service + ' (network problem or offline). Check the internet connection and try again.',
        'network'
      );
    }
    var text = '';
    if (res && typeof res.text === 'function') {
      try { text = await res.text(); } catch (e) { text = ''; }
    }
    var data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (e) { data = null; }
    }
    var status = res ? res.status : 0;
    if (!res || status < 200 || status >= 300) {
      var serverMessage = data && (data.message || (data.error && data.error.message) || data.error_description);
      if (typeof serverMessage !== 'string') serverMessage = '';
      // Never echo anything that looks like a credential back to the UI.
      if (/ghp_|github_pat_|ya29\./.test(serverMessage)) serverMessage = '';
      throw MemoConnectError(plainHttpMessage(service, status, serverMessage), errorCodeForStatus(status), status);
    }
    return { status: status, data: data, headers: res.headers || null };
  }

  /* ---------------------------------------------------------------- GitHub */

  function ghHeaders(token) {
    return {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
  }

  function checkOwnerRepo(owner, repo) {
    if (!owner || !repo || /[\s/]/.test(String(owner)) || /[\s/]/.test(String(repo))) {
      throw MemoConnectError('Repository must be given as owner and repo, e.g. owner "Cyrooi", repo "memo-ai".', 'invalid_repo');
    }
  }

  async function ghUser(token, opts) {
    token = requireToken(token, 'GitHub token');
    var r = await requestJson('GitHub', GITHUB_API + '/user', { method: 'GET', headers: ghHeaders(token) }, opts);
    var d = r.data || {};
    return { login: d.login || '', name: d.name || '', htmlUrl: d.html_url || '', publicRepos: d.public_repos, followers: d.followers };
  }

  async function ghStar(token, owner, repo, opts) {
    requireApproved(opts, 'starring ' + owner + '/' + repo);
    token = requireToken(token, 'GitHub token');
    checkOwnerRepo(owner, repo);
    await requestJson('GitHub',
      GITHUB_API + '/user/starred/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo),
      { method: 'PUT', headers: ghHeaders(token) }, opts);
    return { ok: true, action: 'star', owner: owner, repo: repo };
  }

  async function ghFork(token, owner, repo, opts) {
    requireApproved(opts, 'forking ' + owner + '/' + repo);
    token = requireToken(token, 'GitHub token');
    checkOwnerRepo(owner, repo);
    var body = {};
    if (opts && opts.newName) body.name = opts.newName;
    if (opts && opts.organization) body.organization = opts.organization;
    var r = await requestJson('GitHub',
      GITHUB_API + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) + '/forks',
      { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(token)), body: JSON.stringify(body) },
      opts);
    var d = r.data || {};
    return { ok: true, action: 'fork', owner: owner, repo: repo, forkFullName: d.full_name || '', forkHtmlUrl: d.html_url || '' };
  }

  async function ghRepoStatus(token, owner, repo, opts) {
    // Token optional for public repos; required to see private ones.
    checkOwnerRepo(owner, repo);
    var headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers.Authorization = 'Bearer ' + requireToken(token, 'GitHub token');
    var r = await requestJson('GitHub',
      GITHUB_API + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo),
      { method: 'GET', headers: headers }, opts);
    var d = r.data || {};
    return {
      fullName: d.full_name || (owner + '/' + repo),
      description: d.description || '',
      htmlUrl: d.html_url || '',
      stars: d.stargazers_count,
      forks: d.forks_count,
      openIssues: d.open_issues_count,
      watchers: d.watchers_count,
      defaultBranch: d.default_branch || '',
      private: !!d.private,
      pushedAt: d.pushed_at || '',
      language: d.language || ''
    };
  }

  async function ghActionsStatus(token, owner, repo, opts) {
    checkOwnerRepo(owner, repo);
    var perPage = (opts && opts.perPage) || 5;
    var headers = { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers.Authorization = 'Bearer ' + requireToken(token, 'GitHub token');
    var r = await requestJson('GitHub',
      GITHUB_API + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
        '/actions/runs?per_page=' + encodeURIComponent(perPage),
      { method: 'GET', headers: headers }, opts);
    var runs = ((r.data && r.data.workflow_runs) || []).map(function (run) {
      return {
        id: run.id, name: run.name || '', status: run.status || '',
        conclusion: run.conclusion || '', branch: run.head_branch || '',
        event: run.event || '', createdAt: run.created_at || '', htmlUrl: run.html_url || ''
      };
    });
    return { owner: owner, repo: repo, total: (r.data && r.data.total_count) || runs.length, runs: runs, latest: runs[0] || null };
  }

  /*
   * Create or update a file. Reads the existing file first to get its sha
   * (GitHub requires the sha to update; a 404 means "new file", no sha).
   */
  async function ghWriteFile(token, owner, repo, path, content, message, opts) {
    requireApproved(opts, 'writing ' + path + ' to ' + owner + '/' + repo);
    token = requireToken(token, 'GitHub token');
    checkOwnerRepo(owner, repo);
    if (!path || typeof path !== 'string') throw MemoConnectError('File path is missing.', 'invalid_path');
    var cleanPath = path.replace(/^\/+/, '');
    var branch = opts && opts.branch;
    var url = GITHUB_API + '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo) +
      '/contents/' + encodePath(cleanPath);

    var sha = null;
    try {
      var existing = await requestJson('GitHub',
        url + (branch ? '?ref=' + encodeURIComponent(branch) : ''),
        { method: 'GET', headers: ghHeaders(token) }, opts);
      if (existing.data && existing.data.sha) sha = existing.data.sha;
      if (existing.data && Array.isArray(existing.data)) {
        throw MemoConnectError('That path is a folder on GitHub, not a file: ' + cleanPath, 'invalid_path');
      }
    } catch (e) {
      if (!e || e.status !== 404) throw e; // 404 = new file, continue without sha
    }

    var body = {
      message: message || ('Update ' + cleanPath + ' via Memo Ai'),
      content: utf8ToBase64(content == null ? '' : content)
    };
    if (sha) body.sha = sha;
    if (branch) body.branch = branch;

    var r = await requestJson('GitHub', url, {
      method: 'PUT',
      headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(token)),
      body: JSON.stringify(body)
    }, opts);
    var d = r.data || {};
    return {
      ok: true, created: !sha, path: cleanPath,
      commitSha: d.commit && d.commit.sha || '',
      htmlUrl: d.content && d.content.html_url || ''
    };
  }

  function parseRepoItem(item) {
    if (typeof item === 'string') {
      var s = item.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/[?#].*$/, '');
      var parts = s.split('/').filter(Boolean);
      if (parts.length < 2 || !parts[0] || !parts[1]) return null;
      return { owner: parts[0], repo: parts[1] };
    }
    if (item && item.owner && item.repo) {
      return { owner: String(item.owner), repo: String(item.repo), action: item.action, newName: item.newName };
    }
    return null;
  }

  /*
   * Star and/or fork a list slowly, one at a time.
   * list: ["owner/repo", {owner, repo, action?}]  action: 'star'|'fork'|'both'
   * opts: {approved:true (required), action:'star' (default for items without
   *        their own action), delayMs: 3000 default, onProgress(info),
   *        shouldStop() -> true to stop, fetch, sleep (for tests)}
   * Stops immediately on 403/429 (rate limit / too quick) — do not retry in a
   * loop; that is how accounts get flagged. Returns a summary; per-item
   * failures other than rate limits are recorded and the queue continues.
   */
  async function pacedStarFork(token, list, opts) {
    // Also accept pacedStarFork(list, {token, ...}).
    if (Array.isArray(token)) { opts = list || {}; list = token; token = opts.token; }
    opts = opts || {};
    requireApproved(opts, 'starring/forking ' + (Array.isArray(list) ? list.length : 0) + ' repositories');
    token = requireToken(token, 'GitHub token');
    if (!Array.isArray(list)) throw MemoConnectError('Repo list must be an array.', 'invalid_list');

    var delayMs = typeof opts.delayMs === 'number' ? Math.max(0, opts.delayMs) : 3000;
    var doSleep = typeof opts.sleep === 'function' ? opts.sleep : sleep;
    var defaultAction = opts.action || 'star';
    var results = [];
    var stoppedReason = null;

    for (var i = 0; i < list.length; i++) {
      if (typeof opts.shouldStop === 'function' && opts.shouldStop()) { stoppedReason = 'stopped_by_user'; break; }
      var item = parseRepoItem(list[i]);
      if (!item) {
        results.push({ input: list[i], ok: false, error: 'Not a valid owner/repo entry — skipped.' });
        continue;
      }
      var action = item.action || defaultAction;
      var entry = { owner: item.owner, repo: item.repo, action: action, ok: false };
      try {
        if (action === 'star' || action === 'both') await ghStar(token, item.owner, item.repo, { approved: true, fetch: opts.fetch });
        if (action === 'fork' || action === 'both') {
          var forked = await ghFork(token, item.owner, item.repo, { approved: true, fetch: opts.fetch, newName: item.newName });
          entry.forkFullName = forked.forkFullName;
        }
        if (action !== 'star' && action !== 'fork' && action !== 'both') {
          throw MemoConnectError('Unknown action "' + action + '" (use star, fork, or both).', 'invalid_action');
        }
        entry.ok = true;
      } catch (e) {
        entry.error = e && e.message ? e.message : String(e);
        entry.status = e && e.status;
        results.push(entry);
        if (typeof opts.onProgress === 'function') {
          opts.onProgress({ index: i, total: list.length, done: results.length, entry: entry, stopped: isRateLimitError(e) });
        }
        if (isRateLimitError(e)) { stoppedReason = 'rate_limited'; break; }
        if (i < list.length - 1 && delayMs > 0) await doSleep(delayMs);
        continue;
      }
      results.push(entry);
      if (typeof opts.onProgress === 'function') {
        opts.onProgress({ index: i, total: list.length, done: results.length, entry: entry, stopped: false });
      }
      if (i < list.length - 1 && delayMs > 0) await doSleep(delayMs);
    }

    var succeeded = results.filter(function (r) { return r.ok; }).length;
    return {
      total: list.length,
      attempted: results.length,
      succeeded: succeeded,
      failed: results.length - succeeded,
      remaining: list.length - results.length,
      stoppedReason: stoppedReason,
      results: results
    };
  }

  /* ---------------------------------------------------------------- Google */

  function buildGoogleAuthUrl(opts) {
    opts = opts || {};
    if (!opts.clientId || !String(opts.clientId).trim()) {
      throw MemoConnectError(
        'Google client ID is missing. Create a free one in Google Cloud Console (see the setup guide) and paste it in Settings.',
        'missing_client_id');
    }
    var redirectUri = opts.redirectUri || DEFAULT_REDIRECT_URI;
    var scopes = (opts.scopes && opts.scopes.length) ? opts.scopes : DEFAULT_SCOPES;
    var params = new URLSearchParams({
      client_id: String(opts.clientId).trim(),
      redirect_uri: redirectUri,
      response_type: 'token',
      scope: scopes.join(' '),
      include_granted_scopes: 'true'
    });
    var oauthState = opts.state ? String(opts.state) : ('memo-' + Array.from(crypto.getRandomValues(new Uint8Array(16))).map(function(b){return b.toString(16).padStart(2,'0')}).join(''));
    params.set('state', oauthState);
    try { sessionStorage.setItem('memo-oauth-state', oauthState); } catch (e) {}
    if (opts.prompt) params.set('prompt', String(opts.prompt));
    if (opts.loginHint) params.set('login_hint', String(opts.loginHint));
    return GOOGLE_AUTH + '?' + params.toString();
  }

  /*
   * Parse the URL fragment Google redirects back with, e.g.
   * "#access_token=...&token_type=Bearer&expires_in=3599&scope=..."
   * Accepts a full URL, a "#..." hash, or a bare query string.
   * Returns null when there is no token (normal page load).
   * Throws a plain error when Google returned an error (e.g. access_denied).
   */
  function parseOAuthRedirect(input) {
    if (!input || typeof input !== 'string') return null;
    var fragment = input;
    var hashAt = fragment.indexOf('#');
    if (hashAt >= 0) fragment = fragment.slice(hashAt + 1);
    else if (fragment.indexOf('?') >= 0 && fragment.indexOf('=') > fragment.indexOf('?')) {
      fragment = fragment.slice(fragment.indexOf('?') + 1);
    }
    if (!fragment || fragment.indexOf('=') < 0) return null;
    var params = new URLSearchParams(fragment);
    var error = params.get('error');
    if (error) {
      var friendly = error === 'access_denied'
        ? 'Google sign-in was cancelled or denied. Nothing was connected.'
        : 'Google sign-in failed (' + error + '). Nothing was connected.';
      throw MemoConnectError(friendly, 'oauth_' + error);
    }
    var accessToken = params.get('access_token');
    if (!accessToken) return null;
    try {
      var expectedState = sessionStorage.getItem('memo-oauth-state');
      if (!expectedState || params.get('state') !== expectedState) {
        throw MemoConnectError('Google sign-in state did not match. Nothing was connected — tap Connect Google again.', 'oauth_state_mismatch');
      }
      sessionStorage.removeItem('memo-oauth-state');
    } catch (e) { if (e && e.code === 'oauth_state_mismatch') throw e; }
    var expiresIn = parseInt(params.get('expires_in') || '', 10);
    if (!isFinite(expiresIn) || expiresIn < 0) expiresIn = 3600;
    return {
      accessToken: accessToken,
      tokenType: params.get('token_type') || 'Bearer',
      expiresIn: expiresIn,
      expiresAt: Date.now() + expiresIn * 1000,
      scope: params.get('scope') || '',
      state: params.get('state') || ''
    };
  }

  function googleHeaders(token) {
    return { 'Authorization': 'Bearer ' + token, 'Accept': 'application/json' };
  }

  function headerValue(headers, name) {
    if (!Array.isArray(headers)) return '';
    var lower = name.toLowerCase();
    for (var i = 0; i < headers.length; i++) {
      if (headers[i] && String(headers[i].name).toLowerCase() === lower) return headers[i].value || '';
    }
    return '';
  }

  /* List messages matching a Gmail search query, with From/Subject/Date metadata. */
  async function gmailSearch(token, query, opts) {
    token = requireToken(token, 'Google access token (connect Google first)');
    opts = opts || {};
    var maxResults = Math.min(50, Math.max(1, opts.maxResults || 10));
    var listUrl = GMAIL_API + '/users/me/messages?maxResults=' + maxResults +
      (query ? '&q=' + encodeURIComponent(query) : '');
    var list = await requestJson('Google', listUrl, { method: 'GET', headers: googleHeaders(token) }, opts);
    var stubs = (list.data && list.data.messages) || [];
    var messages = [];
    for (var i = 0; i < stubs.length; i++) {
      var metaUrl = GMAIL_API + '/users/me/messages/' + encodeURIComponent(stubs[i].id) +
        '?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date';
      var meta = await requestJson('Google', metaUrl, { method: 'GET', headers: googleHeaders(token) }, opts);
      var d = meta.data || {};
      var headers = d.payload && d.payload.headers;
      messages.push({
        id: d.id || stubs[i].id,
        threadId: d.threadId || stubs[i].threadId || '',
        from: headerValue(headers, 'From'),
        subject: headerValue(headers, 'Subject'),
        date: headerValue(headers, 'Date'),
        snippet: d.snippet || '',
        unread: Array.isArray(d.labelIds) && d.labelIds.indexOf('UNREAD') >= 0
      });
    }
    return { query: query || '', count: messages.length, messages: messages };
  }

  /* Send mail. Needs the gmail.send scope (not in the read-only default). */
  async function gmailSend(token, mail, opts) {
    mail = mail || {};
    requireApproved(opts && opts.approved === true ? opts : (mail.approved === true ? mail : opts),
      'sending an email to ' + (mail.to || '(no recipient)'));
    token = requireToken(token, 'Google access token (connect Google first)');
    if (!mail.to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(mail.to).trim())) {
      throw MemoConnectError('Recipient email address looks invalid.', 'invalid_email');
    }
    // Strip CR/LF from header fields so a subject cannot inject extra headers.
    var cleanHeader = function (v) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').trim(); };
    var raw = [
      'To: ' + cleanHeader(mail.to),
      'Subject: ' + cleanHeader(mail.subject || '(no subject)'),
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      String(mail.body || '')
    ].join('\r\n');
    var r = await requestJson('Google', GMAIL_API + '/users/me/messages/send', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, googleHeaders(token)),
      body: JSON.stringify({ raw: base64Url(raw) })
    }, opts);
    return { ok: true, id: (r.data && r.data.id) || '', threadId: (r.data && r.data.threadId) || '' };
  }

  async function calendarList(token, opts) {
    token = requireToken(token, 'Google access token (connect Google first)');
    opts = opts || {};
    var calendarId = opts.calendarId || 'primary';
    var params = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: String(Math.min(100, Math.max(1, opts.maxResults || 20))),
      timeMin: opts.timeMin || new Date().toISOString()
    });
    if (opts.timeMax) params.set('timeMax', opts.timeMax);
    if (opts.query) params.set('q', opts.query);
    var r = await requestJson('Google',
      CALENDAR_API + '/calendars/' + encodeURIComponent(calendarId) + '/events?' + params.toString(),
      { method: 'GET', headers: googleHeaders(token) }, opts);
    var items = ((r.data && r.data.items) || []).map(function (ev) {
      return {
        id: ev.id || '', summary: ev.summary || '(no title)',
        description: ev.description || '', location: ev.location || '',
        start: (ev.start && (ev.start.dateTime || ev.start.date)) || '',
        end: (ev.end && (ev.end.dateTime || ev.end.date)) || '',
        htmlLink: ev.htmlLink || ''
      };
    });
    return { count: items.length, events: items };
  }

  function normalizeEventTime(value, label) {
    if (!value) throw MemoConnectError('Event ' + label + ' time is missing.', 'invalid_event');
    if (typeof value === 'object') return value; // already {dateTime} or {date}
    var str = String(value);
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return { date: str };
    return { dateTime: str };
  }

  /* Create an event. Needs the calendar.events scope (not in the read-only default). */
  async function calendarCreate(token, event, opts) {
    event = event || {};
    requireApproved(opts && opts.approved === true ? opts : (event.approved === true ? event : opts),
      'creating calendar event "' + (event.summary || event.title || '(no title)') + '"');
    token = requireToken(token, 'Google access token (connect Google first)');
    var summary = event.summary || event.title;
    if (!summary) throw MemoConnectError('Event title is missing.', 'invalid_event');
    var body = {
      summary: String(summary),
      start: normalizeEventTime(event.start, 'start'),
      end: normalizeEventTime(event.end || (typeof event.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(event.start)
        ? new Date(Date.parse(event.start + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10) : event.start), 'end')
    };
    if (event.description) body.description = String(event.description);
    if (event.location) body.location = String(event.location);
    var tz = event.timeZone || (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '');
    if (tz && body.start.dateTime) { body.start.timeZone = tz; body.end.timeZone = tz; }
    var calendarId = (opts && opts.calendarId) || event.calendarId || 'primary';
    var r = await requestJson('Google',
      CALENDAR_API + '/calendars/' + encodeURIComponent(calendarId) + '/events',
      {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, googleHeaders(token)),
        body: JSON.stringify(body)
      }, opts);
    var d = r.data || {};
    return { ok: true, id: d.id || '', summary: d.summary || summary, htmlLink: d.htmlLink || '' };
  }

  /* ---------------------------------------------------------------- Worker */

  /*
   * Check a Cloudflare Worker backend: GET {url}/health.
   * Understands both shapes: {features:{...}} and flat booleans such as
   * {ok, service, version, nvidiaProxy, sync, configured}.
   */
  async function workerHealth(url, opts) {
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) {
      throw MemoConnectError('Worker URL is missing or invalid (it should start with https://).', 'invalid_url');
    }
    var base = url.trim().replace(/\/+$/, '');
    var healthUrl = /\/health$/.test(base) ? base : base + '/health';
    var r = await requestJson('Worker', healthUrl, { method: 'GET', headers: { 'Accept': 'application/json' } }, opts);
    var d = r.data || {};
    var features = {};
    if (d.features && typeof d.features === 'object') {
      Object.keys(d.features).forEach(function (k) { features[k] = !!d.features[k]; });
    }
    ['nvidiaProxy', 'sync', 'configured'].forEach(function (k) {
      if (typeof d[k] === 'boolean' && !(k in features)) features[k] = d[k];
    });
    return {
      ok: d.ok !== false,
      url: healthUrl,
      service: d.service || '',
      version: d.version || '',
      configured: typeof d.configured === 'boolean' ? d.configured : null,
      features: features,
      raw: d
    };
  }

  /* ---------------------------------------------------------------- Settings UI */

  var GITHUB_FINE_GRAINED_URL = 'https://github.com/settings/personal-access-tokens/new';
  var GITHUB_CLASSIC_URL = 'https://github.com/settings/tokens/new?scopes=public_repo&description=Memo%20Ai';

  /*
   * renderConnectSettings(container, state, callbacks) -> HTML string.
   * If container is a DOM element, sets its innerHTML and wires buttons.
   *
   * state: { githubTokenSaved:bool, githubUser, githubStatus,
   *          googleClientId, googleConnected:bool, googleStatus,
   *          workerUrl, workerStatus, redirectUri }
   *   (A saved GitHub token is never echoed back into the HTML.)
   * callbacks: { onSaveGithubToken(token), onTestGithub(), onClearGithubToken(),
   *              onSaveGoogleClientId(id), onConnectGoogle(), onDisconnectGoogle(),
   *              onCheckWorker(url) } — all optional.
   */
  function renderConnectSettings(container, state, callbacks) {
    state = state || {};
    callbacks = callbacks || {};
    var redirectUri = state.redirectUri || DEFAULT_REDIRECT_URI;
    var ghStatus = state.githubStatus ||
      (state.githubUser ? 'Connected as ' + state.githubUser + '.'
        : state.githubTokenSaved ? 'Token saved on this device. Tap Test to check it.'
        : 'Not connected.');
    var googleStatus = state.googleStatus ||
      (state.googleConnected ? 'Connected. Access lasts about 1 hour, then reconnect.'
        : state.googleClientId ? 'Client ID saved. Tap Connect Google.'
        : 'Not connected. Needs your free Google Cloud client ID (see setup guide).');
    var workerStatus = state.workerStatus || (state.workerUrl ? 'Not checked yet.' : 'No Worker URL saved.');

    var html =
      '<section class="memo-connect" aria-label="Connections">' +
        '<h3>Connections</h3>' +
        '<p class="memo-connect-note">Tokens stay on this device only. Memo Ai never sends them anywhere except GitHub/Google directly. ' +
        'Star, fork, write, send and create actions always ask you first.</p>' +

        '<div class="memo-connect-block">' +
          '<h4>GitHub</h4>' +
          '<p class="memo-connect-status" data-status="github">' + escapeHtml(ghStatus) + '</p>' +
          '<label>GitHub token (stored only on this device)' +
            '<input type="password" data-field="github-token" autocomplete="off" spellcheck="false" ' +
              'placeholder="' + (state.githubTokenSaved ? '•••••••• saved — paste a new one to replace' : 'Paste token here') + '">' +
          '</label>' +
          '<p class="memo-connect-help">Create a <a href="' + GITHUB_FINE_GRAINED_URL + '" target="_blank" rel="noopener noreferrer">fine-grained token</a> ' +
            'with: Repository access = All repositories (needed to star/fork other people\'s repos), ' +
            'Repository permissions: Contents = Read and write, Actions = Read-only, Administration = Read and write (for forking), Metadata = Read-only (automatic); ' +
            'Account permissions: Starring = Read and write. Set an expiry you are comfortable with. ' +
            'If forking still fails with 403, a <a href="' + GITHUB_CLASSIC_URL + '" target="_blank" rel="noopener noreferrer">classic token with public_repo</a> is the fallback — it is broader, so prefer fine-grained.</p>' +
          '<div class="memo-connect-actions">' +
            '<button type="button" data-action="save-github-token">Save token</button>' +
            '<button type="button" data-action="test-github">Test GitHub</button>' +
            '<button type="button" data-action="clear-github-token">Remove token</button>' +
          '</div>' +
        '</div>' +

        '<div class="memo-connect-block">' +
          '<h4>Google (Gmail + Calendar, read-only by default)</h4>' +
          '<p class="memo-connect-status" data-status="google">' + escapeHtml(googleStatus) + '</p>' +
          '<label>Google OAuth client ID' +
            '<input type="text" data-field="google-client-id" autocomplete="off" spellcheck="false" ' +
              'placeholder="1234567890-abc....apps.googleusercontent.com" value="' + escapeHtml(state.googleClientId || '') + '">' +
          '</label>' +
          '<p class="memo-connect-help">Free, one-time setup in Google Cloud Console — exact steps are in the setup guide. ' +
            'Authorized redirect URI must be exactly: <code>' + escapeHtml(redirectUri) + '</code>. ' +
            'There is no client secret in the app; access lasts about 1 hour per connect.</p>' +
          '<div class="memo-connect-actions">' +
            '<button type="button" data-action="save-google-client-id">Save client ID</button>' +
            '<button type="button" data-action="connect-google">Connect Google</button>' +
            '<button type="button" data-action="disconnect-google">Disconnect</button>' +
          '</div>' +
        '</div>' +

        '<div class="memo-connect-block">' +
          '<h4>Cloudflare Worker backend (optional)</h4>' +
          '<p class="memo-connect-status" data-status="worker">' + escapeHtml(workerStatus) + '</p>' +
          '<label>Worker URL' +
            '<input type="url" data-field="worker-url" autocomplete="off" spellcheck="false" ' +
              'placeholder="https://your-worker.workers.dev" value="' + escapeHtml(state.workerUrl || '') + '">' +
          '</label>' +
          '<div class="memo-connect-actions">' +
            '<button type="button" data-action="check-worker">Check Worker</button>' +
          '</div>' +
        '</div>' +
      '</section>';

    if (container && typeof container === 'object' && 'innerHTML' in container) {
      container.innerHTML = html;
      if (typeof container.querySelector === 'function') {
        var field = function (name) {
          var el = container.querySelector('[data-field="' + name + '"]');
          return el ? String(el.value || '').trim() : '';
        };
        var wire = function (action, fn) {
          var btn = container.querySelector('[data-action="' + action + '"]');
          if (btn && typeof fn === 'function') btn.addEventListener('click', fn);
        };
        wire('save-github-token', function () { callbacks.onSaveGithubToken && callbacks.onSaveGithubToken(field('github-token')); });
        wire('test-github', function () { callbacks.onTestGithub && callbacks.onTestGithub(); });
        wire('clear-github-token', function () { callbacks.onClearGithubToken && callbacks.onClearGithubToken(); });
        wire('save-google-client-id', function () { callbacks.onSaveGoogleClientId && callbacks.onSaveGoogleClientId(field('google-client-id')); });
        wire('connect-google', function () { callbacks.onConnectGoogle && callbacks.onConnectGoogle(field('google-client-id')); });
        wire('disconnect-google', function () { callbacks.onDisconnectGoogle && callbacks.onDisconnectGoogle(); });
        wire('check-worker', function () { callbacks.onCheckWorker && callbacks.onCheckWorker(field('worker-url')); });
      }
    }
    return html;
  }

  /* ---------------------------------------------------------------- export */

  var MemoConnect = {
    version: '1.0.0',
    SCOPES: SCOPES,
    DEFAULT_SCOPES: DEFAULT_SCOPES.slice(),
    WRITE_SCOPES: WRITE_SCOPES.slice(),
    DEFAULT_REDIRECT_URI: DEFAULT_REDIRECT_URI,
    MemoConnectError: MemoConnectError,
    configure: configure,
    escapeHtml: escapeHtml,
    plainHttpMessage: plainHttpMessage,
    isRateLimitError: isRateLimitError,
    // GitHub (token passed in by caller, stored by caller locally only)
    ghUser: ghUser,
    ghStar: ghStar,
    ghFork: ghFork,
    ghRepoStatus: ghRepoStatus,
    ghActionsStatus: ghActionsStatus,
    ghWriteFile: ghWriteFile,
    pacedStarFork: pacedStarFork,
    // Google
    buildGoogleAuthUrl: buildGoogleAuthUrl,
    parseOAuthRedirect: parseOAuthRedirect,
    gmailSearch: gmailSearch,
    gmailSend: gmailSend,
    calendarList: calendarList,
    calendarCreate: calendarCreate,
    // Worker + UI
    workerHealth: workerHealth,
    renderConnectSettings: renderConnectSettings
  };

  global.MemoConnect = MemoConnect;
  if (typeof module !== 'undefined' && module.exports) module.exports = MemoConnect;
})(typeof window !== 'undefined' ? window : globalThis);
