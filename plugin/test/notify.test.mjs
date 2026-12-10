// ntfy 5-fail cap alerts and `sz wait`, tested against a local mock HTTP server and a mock `security` binary
// (`SZ_KEYS_SECURITY`): no external network, no real macOS Keychain access.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { look } from '../engine/core.mjs';
import { WAIT_EXIT_TIMEOUT } from '../engine/notify.mjs';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');
const SZ = join(PLUGIN, 'bin', 'sz');
const HOOK = join(PLUGIN, 'hooks', 'gate.mjs');
const stored = (value) => `sz1:${Buffer.from(value, 'utf8').toString('base64')}`;

const LIFE = `# demo
테스트 프로젝트
runs: 없음

## make
goal: 결과물이 있다
artifact: out/**
must:
- judge: 결과물이 제대로 동작한다
done:
- judge: 권장 관찰 항목이 맞다
`;

/** Mock macOS `security` binary backed by a test-local JSON store. */
function fakeSecurity(root, initial = {}) {
  const bin = join(root, 'sec-bin');
  mkdirSync(bin, { recursive: true });
  const store = join(root, 'sec-store.json');
  const map = {};
  for (const [id, value] of Object.entries(initial)) map[`studio-zero ${id}`] = { value: stored(value) };
  writeFileSync(store, JSON.stringify(map));
  const path = join(bin, 'security');
  writeFileSync(
    path,
    `#!${process.execPath}
const fs = require('node:fs');
const mode = process.env.FAKE_SECURITY || 'ok';
const args = process.argv.slice(2);
if (mode === 'denied') { process.stderr.write('security: SecKeychainSearchCopyNext: Operation not permitted\\n'); process.exit(1); }
const kept = JSON.parse(fs.readFileSync(${JSON.stringify(store)}, 'utf8'));
const opt = (list, flag) => list[list.indexOf(flag) + 1];
if (args[0] === 'find-generic-password') {
  const item = kept[opt(args, '-s') + ' ' + opt(args, '-a')];
  if (!item) { process.stderr.write('security: The specified item could not be found in the keychain.\\n'); process.exit(44); }
  if (args.includes('-w')) process.stdout.write(item.value + '\\n');
  else process.stdout.write('keychain: "/fake"\\n');
  process.exit(0);
}
process.exit(2);
`,
  );
  chmodSync(path, 0o755);
  return {
    path,
    set(id, value) {
      const kept = JSON.parse(readFileSync(store, 'utf8'));
      if (value === null) delete kept[`studio-zero ${id}`];
      else kept[`studio-zero ${id}`] = { value: stored(value) };
      writeFileSync(store, JSON.stringify(kept));
    },
  };
}

/** Fake codex binary that always emits one verdict supplied via VERDICT_FILE. */
function fakeCodex(root) {
  const bin = join(root, 'codex-bin');
  mkdirSync(bin, { recursive: true });
  writeFileSync(
    join(bin, 'codex'),
    `#!${process.execPath}
import { readFileSync, writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
if (args[0] === 'login') { process.stderr.write('Logged in using ChatGPT\\n'); process.exit(0); }
if (args.at(-1) === '-') for await (const _ of process.stdin) {}
const outFile = args.includes('-o') ? args[args.indexOf('-o') + 1] : null;
const verdict = readFileSync(process.env.FAKE_VERDICT_FILE, 'utf8');
const reply = '판정\\n\\n\`\`\`json\\n' + verdict + '\\n\`\`\`\\n';
if (outFile) writeFileSync(outFile, reply);
process.stdout.write(JSON.stringify({ type: 'item.completed', item: { id: 'm1', type: 'agent_message', text: reply } }) + '\\n');
process.stdout.write(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 5 } }) + '\\n');
`,
  );
  chmodSync(join(bin, 'codex'), 0o755);
  return bin;
}

/** Local mock ntfy server supporting POST publish, GET ?poll=1, and streaming NDJSON GET. */
async function mockNtfy() {
  const posts = [];
  const replies = [];
  const streams = new Set();
  let statusCode = 200;
  let postDelayMs = 0;

  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST') {
      let body = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const respond = () => {
          let parsed = null;
          try {
            parsed = JSON.parse(body);
          } catch {
            parsed = body;
          }
          posts.push({ path: url.pathname, headers: req.headers, body: parsed, raw: body });
          res.writeHead(statusCode, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: statusCode >= 200 && statusCode < 300 }));
        };
        if (postDelayMs > 0) setTimeout(respond, postDelayMs);
        else respond();
      });
      return;
    }
    if (req.method === 'GET' && url.pathname.endsWith('/json')) {
      const poll = url.searchParams.get('poll') === '1';
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.write(`${JSON.stringify({ event: 'open', time: Math.floor(Date.now() / 1000) })}\n`);
      for (const msg of replies) res.write(`${JSON.stringify(msg)}\n`);
      if (poll) {
        res.end();
        return;
      }
      streams.add(res);
      req.on('close', () => streams.delete(res));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    posts,
    replies,
    setStatus(code) { statusCode = code; },
    setPostDelay(ms) { postDelayMs = ms; },
    pushReply(message, timeSec = Math.floor(Date.now() / 1000)) {
      const ev = { event: 'message', time: timeSec, message };
      replies.push(ev);
      for (const stream of streams) stream.write(`${JSON.stringify(ev)}\n`);
    },
    close: () => new Promise((resolve) => {
      for (const stream of streams) stream.end();
      server.close(() => resolve());
    }),
  };
}

function setup(ntfyUrl, { keys = {}, extraEnv = {} } = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sz-notify-test-')));
  const project = join(root, 'project');
  const heard = join(root, 'heard');
  const running = join(root, 'running');
  const codexHome = join(root, 'codex-home');
  const stageTmp = join(root, 'stage-tmp');
  for (const dir of [project, heard, running, codexHome, stageTmp]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(project, 'life.md'), LIFE);

  const sec = fakeSecurity(root, {
    'notify/ntfy/server': ntfyUrl,
    'notify/ntfy/topic': 'sz-alerts-rand-a1b2',
    'notify/ntfy/reply-topic': 'sz-reply-rand-c3d4',
    ...keys,
  });
  const codexBin = fakeCodex(root);
  const session = 'notify-session';
  const baseEnv = {
    ...process.env,
    SZ_HEARD_DIR: heard,
    SZ_RUN_DIR: running,
    CLAUDE_CODE_SESSION_ID: session,
    CODEX_HOME: codexHome,
    SZ_JUDGE_TMPDIR: stageTmp,
    SZ_KEYS_SECURITY: sec.path,
    ...extraEnv,
  };
  delete baseEnv.SZ_NTFY_DISABLE;
  delete baseEnv.SZ_NTFY_TOPIC;
  delete baseEnv.SZ_CODEX_BIN;

  const here = {
    root,
    project,
    sec,
    write(rel, text) {
      mkdirSync(dirname(join(project, rel)), { recursive: true });
      writeFileSync(join(project, rel), text);
    },
    ledger() {
      const file = join(project, '.sz', 'ledger.jsonl');
      return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((row) => JSON.parse(row)) : [];
    },
    ledgerRaw() {
      const file = join(project, '.sz', 'ledger.jsonl');
      return existsSync(file) ? readFileSync(file, 'utf8') : '';
    },
    view: () => look(project),
    line: (id) => look(project).lines.find((one) => one.id === id),
    sz(args, envMore = {}) {
      const ran = spawnSync(process.execPath, [SZ, ...args], { cwd: project, encoding: 'utf8', env: { ...baseEnv, ...envMore } });
      return { code: ran.status, out: ran.stdout, err: ran.stderr, text: `${ran.stdout}${ran.stderr}` };
    },
    szAsync(args, envMore = {}) {
      return new Promise((done) => {
        const child = spawn(process.execPath, [SZ, ...args], { cwd: project, env: { ...baseEnv, ...envMore } });
        let out = '';
        let err = '';
        child.stdout.on('data', (c) => (out += c));
        child.stderr.on('data', (c) => (err += c));
        child.once('close', (code) => done({ code, out, err, text: out + err }));
      });
    },
    spawnSz(args, envMore = {}) {
      return spawn(process.execPath, [SZ, ...args], { cwd: project, env: { ...baseEnv, ...envMore } });
    },
    hookAsync(event, more = {}, envMore = {}) {
      return new Promise((done) => {
        const call = { session_id: session, transcript_path: join(root, 'none.jsonl'), cwd: project, hook_event_name: event, ...more };
        const child = spawn(process.execPath, [HOOK], { cwd: project, env: { ...baseEnv, ...envMore } });
        let out = '';
        let err = '';
        child.stdout.on('data', (c) => (out += c));
        child.stderr.on('data', (c) => (err += c));
        child.once('close', (code) => {
          let said = null;
          try {
            said = out.trim() === '' ? null : JSON.parse(out);
          } catch {
            said = { unreadable: out };
          }
          done({ code, out, err, said });
        });
        child.stdin.end(JSON.stringify(call));
      });
    },
    async failHook(id, n, envMore = {}, extraMore = {}) {
      here.write('out/a.txt', `v-${id}-${n}`);
      const at = here.line(id).hash;
      const verdict = {
        sz: 'verdict',
        lines: [{ id, at, result: 'fail', why: `결함 ${n}`, findings: [{ weight: 'blocks', where: `out/a.txt:${n}`, what: `문제 ${n}` }] }],
      };
      return here.hookAsync(
        'SubagentStop',
        {
          agent_id: `a-${id}-${n}`,
          agent_type: 'sz:judge',
          stop_hook_active: false,
          last_assistant_message: `\`\`\`json\n${JSON.stringify(verdict)}\n\`\`\``,
          ...extraMore,
        },
        envMore,
      );
    },
    async judgeFailCodex(id, n, envMore = {}) {
      here.write('out/a.txt', `codex-${id}-${n}`);
      const at = here.line(id).hash;
      const vf = join(root, `verdict-${id}-${n}.json`);
      writeFileSync(vf, JSON.stringify({
        sz: 'verdict',
        lines: [{ id, at, result: 'fail', why: `결함 ${n}`, findings: [{ weight: 'blocks', where: `out/a.txt:${n}`, what: `코덱스 문제 ${n}` }] }],
      }));
      return here.szAsync(['judge', id], { PATH: `${codexBin}:${process.env.PATH || ''}`, FAKE_VERDICT_FILE: vf, ...envMore });
    },
    done: () => rmSync(root, { recursive: true, force: true }),
  };

  spawnSync(process.execPath, [HOOK], {
    cwd: project,
    encoding: 'utf8',
    env: baseEnv,
    input: JSON.stringify({ session_id: session, cwd: project, hook_event_name: 'UserPromptSubmit', prompt: '결과물 만들어 줘' }),
  });
  assert.equal(here.sz(['start', 'life.md']).code, 0);
  return here;
}

test('1. 4 fails send 0 alerts, 5th fail sends 1 alert with 8-char hex nonce and actions, 6th held verdict sends no duplicate', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 4; i += 1) {
      await p.failHook('make.m1', i);
      assert.equal(ntfy.posts.length, 0, `fail ${i} must not alert`);
    }
    await p.failHook('make.m1', 5);
    assert.equal(ntfy.posts.length, 1);
    const post = ntfy.posts[0];
    assert.equal(post.path, '/');
    assert.equal(post.body.topic, 'sz-alerts-rand-a1b2');
    assert.match(post.body.title, /\[sz\] demo · make\.m1 5회 실패/);
    assert.match(post.body.message, /out\/a\.txt:5 — 문제 5/);
    assert.equal(post.body.actions.length, 2);
    assert.equal(post.body.actions[0].url, `${ntfy.url}/sz-reply-rand-c3d4`);

    const notified = p.ledger().filter((r) => r.type === 'notified');
    assert.equal(notified.length, 1);
    assert.match(notified[0].nonce, /^[0-9a-f]{8}$/);
    assert.equal(notified[0].channel, 'ntfy');
    assert.equal(notified[0].id, 'make.m1');
    assert.match(post.body.message, new RegExp(notified[0].nonce));

    // 6th fail is held by recordVerdict; no duplicate alert is sent.
    await p.failHook('make.m1', 6);
    assert.equal(ntfy.posts.length, 1);
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 1);
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('2. done recommended line reaching 5 fails (named) never sends an ntfy alert', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 5; i += 1) {
      const res = await p.judgeFailCodex('make.d1', i);
      assert.equal(res.code, 1, res.text);
    }
    assert.equal(p.line('make.d1').capped, true);
    assert.equal(ntfy.posts.length, 0);
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 0);
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('3. 500 error, connection refused, and Keychain denial fail-open without fake notified, then retry on next entry', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 4; i += 1) await p.failHook('make.m1', i);

    // 5th fail hits HTTP 500: sz judge completes fail-open and writes no notified row.
    ntfy.setStatus(500);
    const run500 = await p.judgeFailCodex('make.m1', 5);
    assert.equal(run500.code, 1, run500.text);
    assert.equal(p.line('make.m1').capped, true);
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 0);

    // Keychain denial on next SubagentStop: still fail-open, no fake notified.
    const denied = await p.hookAsync('SubagentStop', { agent_type: 'sz:judge', stop_hook_active: true, last_assistant_message: 'ok' }, { FAKE_SECURITY: 'denied' });
    assert.equal(denied.code, 0);
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 0);

    // Connection refused on unreachable port: still fail-open, no fake notified.
    p.sec.set('notify/ntfy/server', 'http://127.0.0.1:1');
    const refused = await p.szAsync(['judge', 'make.m1']);
    assert.equal(refused.code, 2, 'capped line still refused cleanly');
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 0);

    // Server recovers: next sz judge entry retries the unnotified capped line so alert is never permanently lost.
    p.sec.set('notify/ntfy/server', ntfy.url);
    ntfy.setStatus(200);
    const postsBefore = ntfy.posts.length;
    const retryRun = await p.szAsync(['judge', 'make.m1']);
    assert.equal(retryRun.code, 2);
    assert.equal(ntfy.posts.length, postsBefore + 1);
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 1);

    // Subsequent entry sees notified row and does NOT re-send.
    await p.szAsync(['judge', 'make.m1']);
    assert.equal(ntfy.posts.length, postsBefore + 1);
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('4. SubagentStop awaits ntfy POST before exiting and keeps reply JSON intact on stdout', async () => {
  const ntfy = await mockNtfy();
  ntfy.setPostDelay(150);
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 4; i += 1) await p.failHook('make.m1', i);
    // Include an unparseable non-empty transcript file so gate.mjs emits a reply JSON systemMessage too.
    const badTranscript = join(p.root, 'drift.jsonl');
    writeFileSync(badTranscript, '{"type":"other"}\n');
    const res = await p.failHook('make.m1', 5, {}, { agent_transcript_path: badTranscript });
    assert.equal(res.code, 0);
    assert.equal(ntfy.posts.length, 1, 'delayed POST completed before SubagentStop exited');
    assert.equal(typeof res.said?.systemMessage, 'string', `reply JSON intact: ${res.out}`);
    assert.match(res.said.systemMessage, /판정은 기록했지만/);
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('5. sz wait --once applies "<nonce> yes <memo>" as owner pass without writing any said row', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 5; i += 1) await p.failHook('make.m1', i);
    const saidBefore = p.ledger().filter((r) => r.type === 'said').length;
    const { nonce } = p.ledger().find((r) => r.type === 'notified');
    ntfy.pushReply(`${nonce} yes 이대로 진행`);

    const waitRes = await p.szAsync(['wait', '--once']);
    assert.equal(waitRes.code, 0, waitRes.text);
    assert.equal(p.line('make.m1').state, 'pass');
    assert.equal(p.ledger().filter((r) => r.type === 'said').length, saidBefore, 'no said row written');
    const passRow = p.ledger().findLast((r) => r.type === 'result' && r.id === 'make.m1');
    assert.equal(passRow.by, 'owner');
    assert.equal(passRow.result, 'pass');
    assert.equal(passRow.words, '[make.m1] yes — 이대로 진행');
    assert.equal(passRow.source, 'ntfy');
    assert.equal(passRow.nonce, nonce);
    assert.equal(typeof passRow.saidAt, 'string');
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('6. sz wait --once applies "<nonce> no <memo>" as again and resets looks to 0 without writing said', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 5; i += 1) await p.failHook('make.m1', i);
    const saidBefore = p.ledger().filter((r) => r.type === 'said').length;
    const { nonce } = p.ledger().find((r) => r.type === 'notified');
    ntfy.pushReply(`${nonce} no 다시 확인해 줘`);

    const waitRes = await p.szAsync(['wait', '--once']);
    assert.equal(waitRes.code, 0, waitRes.text);
    assert.equal(p.line('make.m1').looks, 0);
    assert.equal(p.line('make.m1').capped, false);
    assert.equal(p.ledger().filter((r) => r.type === 'said').length, saidBefore);
    const againRow = p.ledger().findLast((r) => r.type === 'again' && r.id === 'make.m1');
    assert.equal(againRow.words, '[make.m1] no — 다시 확인해 줘');
    assert.equal(againRow.source, 'ntfy');
    assert.equal(againRow.nonce, nonce);
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('7. wrong nonce or another line nonce is ignored by sz wait --once', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 5; i += 1) await p.failHook('make.m1', i);
    const { nonce } = p.ledger().find((r) => r.type === 'notified');
    const wrongNonce = nonce === '00000000' ? '11111111' : '00000000';
    ntfy.pushReply(`${wrongNonce} yes 잘못된 논스`);
    ntfy.pushReply('not even a reply');

    const waitRes = await p.szAsync(['wait', '--once']);
    assert.equal(waitRes.code, WAIT_EXIT_TIMEOUT, waitRes.text);
    assert.equal(p.line('make.m1').capped, true);
    assert.equal(p.line('make.m1').state, 'fail');
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('8. file edit after notified refuses "<nonce> yes" with exit 1, writes no pass, and posts notice', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 5; i += 1) await p.failHook('make.m1', i);
    const { nonce } = p.ledger().find((r) => r.type === 'notified');
    const postsBefore = ntfy.posts.length;

    // Modify watched file after notification.
    p.write('out/a.txt', 'edited-after-notified');
    ntfy.pushReply(`${nonce} yes 넘겨 줘`);

    const waitRes = await p.szAsync(['wait', '--once']);
    assert.equal(waitRes.code, 1, waitRes.text);
    assert.notEqual(p.line('make.m1').state, 'pass');
    assert.equal(p.ledger().some((r) => r.type === 'result' && r.by === 'owner' && r.result === 'pass'), false);
    assert.equal(ntfy.posts.length, postsBefore + 1);
    assert.match(ntfy.posts.at(-1).body.message, /파일이 바뀌어 반영하지 못함/);
    assert.match(ntfy.posts.at(-1).body.message, new RegExp(nonce));
    assert.equal(p.ledger().filter((r) => r.type === 'notified').length, 1, 'refusal notice is not written to ledger');
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('9. sz wait exits 0 immediately when resolved locally via sz answer while streaming', async () => {
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url);
  try {
    for (let i = 1; i <= 5; i += 1) await p.failHook('make.m1', i);
    const child = p.spawnSz(['wait', '--timeout', '60']);
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (err += c));
    const exitPromise = new Promise((resolve) => child.once('close', (code) => resolve(code)));

    await new Promise((r) => setTimeout(r, 250));
    await p.hookAsync('UserPromptSubmit', { prompt: '로컬에서 넘김' });
    const ans = p.sz(['answer', 'yes', 'make.m1']);
    assert.equal(ans.code, 0, ans.text);

    const startedWait = Date.now();
    const code = await exitPromise;
    assert.equal(code, 0, `out=${out} err=${err}`);
    assert.match(out, /이미 로컬에서 처리됨/);
    assert.ok(Date.now() - startedWait < 10_000, 'exited well before 60s timeout');
  } finally {
    await ntfy.close();
    p.done();
  }
});

test('10. Keychain token is sent as Bearer auth, omitted from actions, and never leaks to stdout, stderr, or ledger', async () => {
  const SECRET_TOKEN = 'tk_secret_ntfy_Zx9Qp4Lm7Wn2';
  const ntfy = await mockNtfy();
  const p = setup(ntfy.url, { keys: { 'notify/ntfy/token': SECRET_TOKEN } });
  try {
    let allOut = '';
    for (let i = 1; i <= 5; i += 1) {
      const r = await p.failHook('make.m1', i);
      allOut += `${r.out}${r.err}`;
    }
    assert.equal(ntfy.posts.length, 1);
    assert.equal(ntfy.posts[0].headers.authorization, `Bearer ${SECRET_TOKEN}`);
    assert.equal(ntfy.posts[0].body.actions, undefined, '1-tap actions omitted on authenticated server');

    const { nonce } = p.ledger().find((r) => r.type === 'notified');
    ntfy.pushReply(`${nonce} yes`);
    const waitRes = await p.szAsync(['wait', '--once']);
    assert.equal(waitRes.code, 0, waitRes.text);
    allOut += `${waitRes.out}${waitRes.err}`;

    assert.equal(allOut.includes(SECRET_TOKEN), false, 'token must never appear in stdout/stderr');
    assert.equal(p.ledgerRaw().includes(SECRET_TOKEN), false, 'token must never appear in ledger.jsonl');
    assert.equal(ntfy.posts[0].raw.includes(SECRET_TOKEN), false, 'token must never appear in alert payload');
  } finally {
    await ntfy.close();
    p.done();
  }
});
