import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 5174);
const HOST = process.env.HOST || '127.0.0.1';
const FREELLMAPI_TARGET = new URL(process.env.FREELLMAPI_URL || 'http://127.0.0.1:3001');
const UPSTREAM_TIMEOUT_MS = Number(process.env.UPSTREAM_TIMEOUT_MS || 120000);
const NO_CACHE_FILES = new Set([
  'sw.js',
  'app.js',
  'styles.css',
  'skills-data.js',
  'web-tools.js',
  'manifest.webmanifest'
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJsonError(res, status, message) {
  if (res.headersSent || res.writableEnded) {
    res.destroy();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: { message } }));
}

function proxyToFreeLLMAPI(req, res) {
  const rawUpstream = (req.url || '/').replace(/^\/llm(?=\/|\?|$)/, '') || '/';
  const basePath = FREELLMAPI_TARGET.pathname.replace(/\/+$/, '');
  const upstreamPath = `${basePath}${rawUpstream.startsWith('/') ? rawUpstream : `/${rawUpstream}`}`;
  const headers = { ...req.headers, host: FREELLMAPI_TARGET.host };
  // Drop hop-by-hop connection headers that confuse proxying
  delete headers.connection;
  delete headers['keep-alive'];

  const isHttps = FREELLMAPI_TARGET.protocol === 'https:';
  const transport = isHttps ? https : http;
  const options = {
    protocol: FREELLMAPI_TARGET.protocol,
    hostname: FREELLMAPI_TARGET.hostname,
    port: FREELLMAPI_TARGET.port || (isHttps ? 443 : 80),
    path: upstreamPath,
    method: req.method,
    headers,
    timeout: UPSTREAM_TIMEOUT_MS
  };

  const proxyReq = transport.request(options, (proxyRes) => {
    const resHeaders = { ...proxyRes.headers };
    // Avoid buffering SSE responses through proxies
    if (String(resHeaders['content-type'] || '').includes('text/event-stream')) {
      resHeaders['x-accel-buffering'] = 'no';
      resHeaders['cache-control'] = 'no-cache, no-transform';
    }
    res.writeHead(proxyRes.statusCode || 502, resHeaders);
    proxyRes.pipe(res, { end: true });

    proxyRes.on('error', () => {
      res.destroy();
    });
  });

  proxyReq.on('timeout', () => {
    proxyReq.destroy(new Error(`FreeLLMAPI timed out after ${UPSTREAM_TIMEOUT_MS / 1000}s`));
  });

  proxyReq.on('error', (err) => {
    sendJsonError(res, 502, `Cannot reach FreeLLMAPI at ${FREELLMAPI_TARGET.origin}: ${err.message}`);
  });

  // Clean up upstream request if the client aborts / closes early (prevents orphan streams)
  const cleanupUpstream = () => {
    if (!proxyReq.destroyed && !res.writableEnded) {
      proxyReq.destroy();
    }
  };
  req.on('aborted', cleanupUpstream);
  res.on('close', cleanupUpstream);

  req.pipe(proxyReq, { end: true });
}

function serveStatic(req, res) {
  let rawPath;
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    rawPath = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  let relPath = rawPath === '/' ? '/index.html' : rawPath;
  const segments = relPath.split(/[\\/]+/).filter(Boolean);
  if (segments.some((seg) => seg === '..' || seg.startsWith('.'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const safePath = path.normalize(relPath).replace(/^[/\\]+/, '');
  let filePath = path.resolve(__dirname, safePath);

  if (!filePath.startsWith(__dirname + path.sep) && filePath !== __dirname) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let stat = null;
  try {
    stat = fs.statSync(filePath);
  } catch {
    stat = null;
  }

  if (!stat || stat.isDirectory()) {
    if (!path.extname(safePath)) {
      filePath = path.join(__dirname, 'index.html');
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const normalizedRel = path.relative(__dirname, filePath).split(path.sep).join('/');
  const cacheControl =
    ext === '.html' || NO_CACHE_FILES.has(normalizedRel)
      ? 'no-cache'
      : 'public, max-age=86400';

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });

  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal server error');
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

const server = http.createServer((req, res) => {
  if (req.url && /^\/llm(?:\/|\?|$)/.test(req.url)) {
    return proxyToFreeLLMAPI(req, res);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }
  return serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`Memo Ai running at http://${HOST}:${PORT}`);
  console.log(`Proxying /llm/* -> ${FREELLMAPI_TARGET.origin}`);
});
