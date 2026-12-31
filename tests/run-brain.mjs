// MemoBrain tests — run: node tests/run-brain.mjs   (from memo-ai-check/)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const B = require('../memo-brain.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   - ' + name); }
  catch (e) { failed++; console.log('FAIL - ' + name + '\n       ' + e.message); }
}

/* ---- tokenizer / synonyms ---- */
test('tokenize lowercases, drops stopwords, stems', () => {
  assert.deepEqual(B.tokenize('The Cakes are Baking!'), ['cake', 'bake']);
  assert.deepEqual(B.tokenize('cake bake'), B.tokenize('cakes baking')); // singular/plural/verb forms match
  assert.deepEqual(B.tokenize(''), []);
  assert.deepEqual(B.tokenize(null), []);
});

test('expandTokens adds synonyms at lower weight', () => {
  const ex = B.expandTokens(['buy']);
  const buy = ex.find(e => e.token === 'buy');
  const purchase = ex.find(e => e.token === 'purchase');
  assert.equal(buy.weight, 1);
  assert.ok(purchase && purchase.weight < 1);
});

/* ---- rankMemory ---- */
const docs = [
  { id: 'a', title: 'Twinkles Bake House', text: 'Pure veg eggless cakes and cookies bakery website', ts: 300 },
  { id: 'b', title: 'Flight fares', text: 'Cheap airline ticket fares from Chennai to Dubai', ts: 200 },
  { id: 'c', title: 'GitHub queue', text: 'Star and fork useful repositories slowly', ts: 100 },
  { id: 'd', title: 'Empty', text: '', ts: 400 },
];

test('rankMemory ranks the relevant doc first', () => {
  const r = B.rankMemory('eggless cake bakery', docs, 5);
  assert.equal(r[0].id, 'a');
  assert.ok(r[0].score > 0 && r[0].snippet.length > 0);
});

test('rankMemory synonym expansion finds purchase via buy', () => {
  const r = B.rankMemory('buy ticket', [
    { id: 'x', title: '', text: 'purchase a flight booking', ts: 1 },
    { id: 'y', title: '', text: 'banana bread recipe', ts: 2 },
  ], 5);
  assert.equal(r[0].id, 'x');
});

test('rankMemory respects limit and empty inputs', () => {
  assert.equal(B.rankMemory('cake ticket github', docs, 1).length, 1);
  assert.deepEqual(B.rankMemory('', docs), []);
  assert.deepEqual(B.rankMemory('cake', []), []);
  assert.deepEqual(B.rankMemory('zzzznope', docs), []);
  assert.deepEqual(B.rankMemory('cake', docs, 0), []);
});

test('rankMemory title match beats body-only match', () => {
  const r = B.rankMemory('bakery', [
    { id: 'body', title: 'Notes', text: 'mentioned bakery once among many other words here today', ts: 9 },
    { id: 'title', title: 'Bakery', text: 'some other words entirely about nothing much', ts: 1 },
  ], 5);
  assert.equal(r[0].id, 'title');
});

/* ---- secrets ---- */
test('redactSecrets hides keys, passwords, OTP, bearer, card', () => {
  const s = B.redactSecrets('password is hunter2secret and api key: sk-abcdefgh12345678 otp is 482913');
  assert.ok(!s.includes('hunter2secret') && !s.includes('sk-abcdefgh') && !s.includes('482913'));
  assert.ok(s.includes('[redacted]'));
  assert.ok(!B.redactSecrets('Bearer abcdefgh12345678').includes('abcdefgh12345678'));
  assert.equal(B.containsSecret('my password is xyz12345'), true);
  assert.equal(B.containsSecret('I like cakes'), false);
});

/* ---- extraction ---- */
test('extracts name, preference, project, decision with approval flag', () => {
  const c = B.extractMemoryCandidates(
    'My name is Mukthar. I prefer free tools. I am building a bakery website. I decided to use Cloudflare Pages.'
  );
  const kinds = c.map(x => x.kind);
  assert.ok(kinds.includes('name') && kinds.includes('preference') &&
            kinds.includes('project') && kinds.includes('decision'), kinds.join(','));
  assert.ok(c.every(x => x.needsApproval === true && x.confidence > 0 && x.confidence <= 1));
  assert.ok(c.find(x => x.kind === 'name').text.includes('Mukthar'));
});

test('extraction never returns secrets', () => {
  const c = B.extractMemoryCandidates(
    'I like cakes. My password is hunter2secret. I prefer tea, my api key is sk-abcdefgh12345678.'
  );
  const blob = JSON.stringify(c);
  assert.ok(!blob.includes('hunter2secret') && !blob.includes('sk-abcdefgh'));
  assert.ok(c.some(x => x.text.toLowerCase().includes('cake')));
});

test('extraction dedupes and handles empty', () => {
  assert.deepEqual(B.extractMemoryCandidates(''), []);
  const c = B.extractMemoryCandidates('I like cakes. I like cakes.');
  assert.equal(c.filter(x => x.text.toLowerCase().includes('cake')).length, 1);
});

/* ---- packContext ---- */
test('packContext ranks, dedupes and stays in budget', () => {
  const p = B.packContext({
    system: 'You are Memo.',
    query: 'bakery cake',
    budgetChars: 400,
    memory: [
      { id: 'm1', title: 'Bakery', text: 'Twinkles Bake House sells eggless cakes', ts: 3 },
      { id: 'm2', title: 'Bakery', text: 'Twinkles Bake House sells eggless cakes', ts: 2 }, // dupe
      { id: 'm3', title: 'Flights', text: 'Chennai Dubai fares', ts: 1 },
    ],
    chats: [
      { role: 'user', text: 'hello there', ts: 1 },
      { role: 'assistant', text: 'hi, how can I help with the cake order?', ts: 2 },
    ],
  });
  assert.ok(p.text.length <= 400, 'len ' + p.text.length);
  assert.equal(p.charsUsed, p.text.length);
  assert.ok(p.text.includes('[SYSTEM]') && p.text.includes('[MEMORY]'));
  assert.ok(p.includedMemory.includes('m1') && !p.includedMemory.includes('m2'));
  assert.ok(p.omitted >= 1);
});

test('packContext truncates with marker under a tiny budget', () => {
  const p = B.packContext({
    system: 'S'.repeat(500),
    memory: [{ id: 'm1', text: 'cake '.repeat(200), ts: 1 }],
    chats: [{ role: 'user', text: 'x'.repeat(500) }],
    query: 'cake',
    budgetChars: 200,
  });
  assert.ok(p.text.length <= 200);
  assert.equal(p.truncated, true);
  assert.ok(p.text.includes('[truncated'));
});

test('packContext redacts secrets and handles zero budget', () => {
  const p = B.packContext({
    system: '', budgetChars: 1000, query: '',
    memory: [{ id: 'm1', text: 'note password is hunter2secret here', ts: 1 }],
    chats: [],
  });
  assert.ok(!p.text.includes('hunter2secret'));
  assert.equal(B.packContext({ budgetChars: 0, memory: docs, chats: [] }).text, '');
});

test('packContext keeps selected chats in conversation order', () => {
  const p = B.packContext({
    system: '', budgetChars: 2000, query: 'cake',
    memory: [],
    chats: [
      { role: 'user', text: 'first message about cake', ts: 1 },
      { role: 'assistant', text: 'second reply', ts: 2 },
      { role: 'user', text: 'third message', ts: 3 },
    ],
  });
  assert.ok(p.text.indexOf('first') < p.text.indexOf('second'));
  assert.ok(p.text.indexOf('second') < p.text.indexOf('third'));
});

/* ---- planner ---- */
test('planTask classifies kinds', () => {
  assert.equal(B.planTask('Build a bakery website').kind, 'build');
  assert.equal(B.planTask('Search the web for the latest flight prices').kind, 'browse');
  assert.equal(B.planTask('Fix the bug in this function').kind, 'code');
  assert.equal(B.planTask('Check my Gmail inbox').kind, 'connector');
  assert.equal(B.planTask('Read this PDF file and summarise it').kind, 'file');
  assert.equal(B.planTask('Hello, how are you?').kind, 'chat');
});

test('planTask steps are well-formed, first ready', () => {
  const plan = B.planTask('Build a small app');
  assert.ok(plan.steps.length >= 3);
  assert.equal(plan.steps[0].status, 'ready');
  assert.ok(plan.steps.slice(1).every(s => s.status === 'pending'));
  assert.ok(plan.steps.every(s => s.id && s.label && s.tool && typeof s.needsApproval === 'boolean'));
  assert.equal(plan.needsApproval, false);
});

test('planTask flags approval for send/post/buy/delete/push', () => {
  for (const prompt of [
    'Send an email to the bakery',
    'Post this photo on Instagram',
    'Buy the cheapest flight ticket',
    'Delete the old files',
    'Push the code to GitHub',
  ]) {
    const plan = B.planTask(prompt);
    assert.equal(plan.needsApproval, true, prompt);
    assert.ok(plan.steps.some(s => s.needsApproval && s.approvalReason), prompt);
  }
});

/* ---- state machine + progress ---- */
test('state machine allows legal moves, rejects illegal, is immutable', () => {
  const step = { id: 'step-1', label: 'x', tool: 'chat', status: 'pending', needsApproval: false };
  const ready = B.transitionStep(step, 'ready');
  assert.equal(ready.status, 'ready');
  assert.equal(step.status, 'pending'); // original untouched
  const running = B.transitionStep(ready, 'start');
  const done = B.transitionStep(running, 'complete');
  assert.equal(done.status, 'done');
  assert.throws(() => B.transitionStep(done, 'running'), /illegal transition/);
  assert.throws(() => B.transitionStep(step, 'nonsense'), /unknown/);
  assert.equal(B.canTransition('pending', 'running'), true);
  assert.equal(B.canTransition('done', 'pending'), false);
});

test('approval gate: waiting_approval -> ready clears needsApproval', () => {
  const gated = { id: 's', label: 'send', tool: 'connector', status: 'waiting_approval', needsApproval: true };
  const approved = B.transitionStep(gated, 'approve');
  assert.equal(approved.status, 'ready');
  assert.equal(approved.needsApproval, false);
});

test('failed step can retry; progressSummary counts and labels', () => {
  const failed = { id: 's', status: 'failed' };
  assert.equal(B.transitionStep(failed, 'retry').status, 'pending');
  const sum = B.progressSummary([
    { status: 'done' }, { status: 'done' }, { status: 'running' },
    { status: 'pending' }, { status: 'blocked' },
  ]);
  assert.equal(sum.total, 5);
  assert.equal(sum.done, 2);
  assert.equal(sum.percent, 40);
  assert.ok(sum.label.includes('2/5'));
  assert.equal(B.progressSummary(B.planTask('Build an app')).total > 0, true);
  assert.equal(B.progressSummary([]).percent, 100);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
