// sz-image make, run through its launcher against a fake `codex` put first on PATH: no real codex, no network, no
// real picture. CODEX_HOME and TMPDIR are each test's own, so ~/.codex is never touched.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'sz-image');
const PROMPT = '저녁 한강 둔치 산책로, 따뜻한 역광: 산책 기록 앱 첫 화면의 큰 사진';
const KEYS = { OPENAI_API_KEY: 'sk-proj-test', CODEX_API_KEY: 'sk-codex-test', ANTHROPIC_API_KEY: 'sk-ant-test', AZURE_OPENAI_API_KEY: 'az-test', GITHUB_TOKEN: 'gh-test', AWS_SECRET_ACCESS_KEY: 'aws-test', DATABASE_URL: 'postgres://u:p@db/app' };

/**
 * A fake codex: `login status` answers as the mode says; `exec` reads the brief on stdin and writes the PNG it asks
 * for into the folder it is given, or not, as the mode says. Every call is written down with its environment.
 */
function fakeCodex(root, mode) {
  const bin = join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  const record = join(root, 'calls.jsonl');
  const pid = join(root, 'codex.pid');
  writeFileSync(
    join(bin, 'codex'),
    `#!${process.execPath}
import { appendFileSync, copyFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
const MODE = ${JSON.stringify(mode)};
const args = process.argv.slice(2);
let input = '';
if (args.at(-1) === '-') for await (const chunk of process.stdin) input += chunk;
appendFileSync(${JSON.stringify(record)}, JSON.stringify({ args, cwd: process.cwd(), env: Object.keys(process.env), input, files: args.includes('-C') ? readdirSync(args[args.indexOf('-C') + 1]) : [] }) + '\\n');
if (args[0] === 'login') {
  if (MODE === 'apikey') { process.stderr.write('Logged in using an API key - sk-proj-***ABCD\\n'); process.exit(0); }
  if (MODE === 'none') { process.stderr.write('Not logged in\\n'); process.exit(1); }
  process.stderr.write('Logged in using ChatGPT\\n');
  process.exit(0);
}
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type, 'latin1'), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body)); return Buffer.concat([len, body, sum]); };
const png = (w, h) => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.alloc((w + 1) * h))), chunk('IEND', Buffer.alloc(0))]); };
const say = (event) => process.stdout.write(JSON.stringify(event) + '\\n');
say({ type: 'thread.started', thread_id: 'thread-1' });
if (MODE === 'hang') { writeFileSync(${JSON.stringify(pid)}, String(process.pid)); setInterval(() => {}, 1000); await new Promise(() => {}); }
const name = /working directory as (\\S+\\.png)/.exec(input)[1];
const [, w, h] = /exactly (\\d+)x(\\d+)/.exec(input).map(Number);
const folder = args[args.indexOf('-C') + 1];
if (MODE === 'ok') writeFileSync(join(folder, name), png(w, h));
if (MODE === 'wrong') writeFileSync(join(folder, name), png(512, 512));
if (MODE === 'copy-ref') copyFileSync(join(folder, 'style-ref.png'), join(folder, name));
// In every mode the model says it is done: its words are not what counts.
say({ type: 'item.completed', item: { id: 'item_1', type: 'agent_message', text: join(folder, name) } });
say({ type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 5 } });
`,
  );
  chmodSync(join(bin, 'codex'), 0o755);
  return {
    bin,
    pid,
    calls: () => (existsSync(record) ? readFileSync(record, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : []),
  };
}

/** A project folder, codex's home and a temporary folder, all the test's own. */
function place() {
  // Real path: the tool resolves --out against its cwd, which the OS reports without symlinks (/tmp on macOS).
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sz-image-test-')));
  const dirs = { root, project: join(root, 'project'), codexHome: join(root, 'codex-home'), tmp: join(root, 'tmp') };
  for (const dir of [dirs.project, dirs.codexHome, dirs.tmp]) mkdirSync(dir, { recursive: true });
  return { ...dirs, done: () => rmSync(root, { recursive: true, force: true }) };
}

/** `sz-image ...` as its own process, with API keys in the environment it starts with and PATH = `path` only. */
function sz(p, path, args, env = {}) {
  const base = { ...process.env, ...KEYS, CLAUDE_CODE_MAX_OUTPUT_TOKENS: '32000', CODEX_HOME: p.codexHome, TMPDIR: p.tmp, PATH: path, ...env };
  delete base.SZ_CODEX_BIN;
  return new Promise((done) => {
    const child = spawn(process.execPath, [BIN, ...args], { cwd: p.project, env: base });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.once('close', (code) => done({ code, out, err, text: out + err }));
  });
}

const sizeOf = (file) => {
  const bytes = readFileSync(file);
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
};
/** A file an earlier call left at the path: it must stay as it was when this call fails. */
const earlier = (file) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, 'an earlier picture');
};

test('signed in with ChatGPT: codex makes the PNG, it is checked on disk, and the path and size are printed', async () => {
  const p = place();
  try {
    const codex = fakeCodex(p.root, 'ok');
    const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'assets/hero.png', '--size', '1600x900']);
    assert.equal(run.code, 0, run.text);
    const file = join(p.project, 'assets', 'hero.png');
    assert.equal(sizeOf(file), '1600x900');
    assert.ok(run.out.includes(file), run.out);
    assert.match(run.out, /1600x900 PNG, \d+ KB, \d+초 걸림/);
    assert.deepEqual(readdirSync(join(p.project, 'assets')), ['hero.png'], 'nothing else is left beside it');
    assert.deepEqual(readdirSync(p.tmp), [], 'codex’s folder is gone after');

    const [status, exec] = codex.calls();
    assert.deepEqual(status.args, ['login', 'status'], 'the login is asked first, without the forced flag');
    assert.deepEqual(exec.args.slice(0, 3), ['-c', 'forced_login_method="chatgpt"', 'exec']);
    const line = exec.args.join(' ');
    for (const flag of ['--json', '--skip-git-repo-check', '--enable image_generation', '-s workspace-write']) assert.ok(line.includes(flag), line);
    assert.equal(exec.args.at(-1), '-', 'the brief comes on stdin');
    const folder = exec.args[exec.args.indexOf('-C') + 1];
    assert.ok(folder.startsWith(p.tmp), `codex works in a temporary folder of its own: ${folder}`);
    for (const words of [PROMPT, '1600x900', 'sips -z 900 1600', 'No text inside the image', 'Originals only', join(p.codexHome, 'generated_images'), 'Reply with only']) assert.ok(exec.input.includes(words), `the brief says ${words}:\n${exec.input}`);

    // --json, the default size, and an earlier file at the path replaced.
    const json = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'assets/hero.png', '--json']);
    assert.equal(json.code, 0, json.text);
    const said = JSON.parse(json.out);
    assert.equal(said.path, file);
    assert.equal(said.size, '1024x1024');
    assert.equal(said.replaced, true);
    assert.equal(sizeOf(file), '1024x1024');
  } finally {
    p.done();
  }
});

test('codex not signed in with ChatGPT: exit 1, nothing made, codex asked only how it is signed in', async () => {
  const p = place();
  try {
    for (const [mode, says] of [
      ['none', /로그인되어 있지 않습니다/],
      ['apikey', /API 키로 로그인되어 있습니다/],
    ]) {
      const codex = fakeCodex(join(p.root, mode), mode);
      const file = join(p.project, 'hero.png');
      earlier(file);
      const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'hero.png']);
      assert.equal(run.code, 1, run.text);
      assert.match(run.err, says);
      assert.match(run.err, /`codex login`/);
      assert.match(run.err, /그림은 만들지 않았/);
      assert.deepEqual(codex.calls().map((call) => call.args.join(' ')), ['login status']);
      assert.equal(readFileSync(file, 'utf8'), 'an earlier picture');
    }
  } finally {
    p.done();
  }
});

test('codex missing: exit 1, and it says how to install it and sign in', async () => {
  const p = place();
  try {
    const empty = join(p.root, 'empty-bin');
    mkdirSync(empty);
    const run = await sz(p, empty, ['make', '--prompt', PROMPT, '--out', 'hero.png']);
    assert.equal(run.code, 1, run.text);
    assert.match(run.err, /설치되어 있지 않습니다/);
    assert.match(run.err, /npm install -g @openai\/codex/);
    assert.match(run.err, /`codex login`/);
    assert.ok(!existsSync(join(p.project, 'hero.png')));
  } finally {
    p.done();
  }
});

test('codex says it is done but no PNG of the asked size is on disk: exit 1, and an earlier file stays', async () => {
  const p = place();
  try {
    for (const [mode, says] of [
      ['nothing', /디스크에 있는 파일만 결과로 칩니다/],
      ['wrong', /512x512로, 요청한 1024x1024가 아닙니다/],
    ]) {
      const codex = fakeCodex(join(p.root, mode), mode);
      const file = join(p.project, 'hero.png');
      earlier(file);
      const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'hero.png']);
      assert.equal(run.code, 1, `${mode}: ${run.text}`);
      assert.match(run.err, says);
      assert.match(run.err, /이미 있던 파일은 이전 것이라 그대로 두었습니다/);
      assert.equal(readFileSync(file, 'utf8'), 'an earlier picture');
      assert.deepEqual(readdirSync(p.project), ['hero.png']);
      assert.deepEqual(readdirSync(p.tmp), []);
    }
  } finally {
    p.done();
  }
});

test('API keys and other credentials never reach codex; settings do', async () => {
  const p = place();
  try {
    const codex = fakeCodex(p.root, 'ok');
    const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'hero.png']);
    assert.equal(run.code, 0, run.text);
    const calls = codex.calls();
    assert.equal(calls.length, 2);
    for (const call of calls) {
      for (const name of Object.keys(KEYS)) assert.ok(!call.env.includes(name), `${name} reached codex ${call.args[0]}`);
      for (const name of ['CODEX_HOME', 'PATH', 'CLAUDE_CODE_MAX_OUTPUT_TOKENS']) assert.ok(call.env.includes(name), `${name} was kept`);
    }
  } finally {
    p.done();
  }
});

test('a style reference is put in codex\'s folder and looked at first, for its style only; without one the brief is as it was', async () => {
  const p = place();
  try {
    const codex = fakeCodex(p.root, 'ok');
    const ref = join(p.project, '참고 그림', 'hero 1.PNG');
    mkdirSync(dirname(ref), { recursive: true });
    writeFileSync(ref, 'a picture');
    const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'assets/next.png', '--style-ref', ref]);
    assert.equal(run.code, 0, run.text);
    const exec = codex.calls().at(-1);
    assert.deepEqual(exec.files, ['style-ref.png'], 'copied under a plain name, apart from the picture codex makes');
    const [first, second] = exec.input.split('\n');
    assert.match(first, /^FIRST open the style reference image style-ref\.png .* with view_image\. Match its ART STYLE ONLY/);
    assert.match(first, /do not copy the reference's subject, pose or outfit/);
    assert.match(second, /^Then generate ONE original image, 1024x1024 pixels: /);
    assert.equal(sizeOf(join(p.project, 'assets', 'next.png')), '1024x1024');
    assert.deepEqual(readdirSync(p.tmp), [], 'the copy goes with codex\'s folder');

    const plain = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'assets/plain.png']);
    assert.equal(plain.code, 0, plain.text);
    const without = codex.calls().at(-1);
    assert.deepEqual(without.files, []);
    assert.match(without.input, /^Generate ONE original image, 1024x1024 pixels: /);
    assert.doesNotMatch(without.input, /style-ref|view_image|ART STYLE/);
  } finally {
    p.done();
  }
});

test('the style reference handed back as it is, is not a new picture', async () => {
  const p = place();
  try {
    // An earlier picture of the same size, the usual way to hold a style across pictures.
    const first = await sz(p, fakeCodex(p.root, 'ok').bin, ['make', '--prompt', PROMPT, '--out', 'assets/first.png']);
    assert.equal(first.code, 0, first.text);
    const run = await sz(p, fakeCodex(p.root, 'copy-ref').bin, ['make', '--prompt', PROMPT, '--out', 'assets/second.png', '--style-ref', join(p.project, 'assets', 'first.png')]);
    assert.notEqual(run.code, 0);
    assert.match(run.text, /--style-ref 그림과 같은 파일입니다/);
    assert.ok(!existsSync(join(p.project, 'assets', 'second.png')));
    assert.deepEqual(readdirSync(p.tmp), []);
  } finally {
    p.done();
  }
});

test('what the call asks is checked before codex is asked anything', async () => {
  const p = place();
  try {
    const codex = fakeCodex(p.root, 'ok');
    writeFileSync(join(p.project, 'notes.txt'), 'not a picture');
    for (const [args, says] of [
      [['make', '--out', 'hero.png'], /--prompt가 없습니다/],
      [['make', '--prompt', PROMPT], /--out <경로>\.png가 없습니다/],
      [['make', '--prompt', PROMPT, '--out', 'hero.jpg'], /\.png로 끝나는/],
      [['make', '--prompt', PROMPT, '--out', 'hero.png', '--size', '800x600'], /1024x1024.*1600x900/],
      [['make', '--prompt', PROMPT, '--out', 'hero.png', '--name', 'hero'], /인자를 읽지 못했습니다/],
      [['make', '--prompt', PROMPT, '--out', 'hero.png', '--style-ref', 'no-such.png'], /--style-ref .*no-such\.png이 없습니다/],
      [['make', '--prompt', PROMPT, '--out', 'hero.png', '--style-ref', '.'], /--style-ref .*파일이 아닙니다/],
      [['make', '--prompt', PROMPT, '--out', 'hero.png', '--style-ref', 'notes.txt'], /--style-ref는 .*\.png/],
      [['draw'], /모르는 명령입니다/],
    ]) {
      const run = await sz(p, codex.bin, args);
      assert.equal(run.code, 1, `${args.join(' ')}: ${run.text}`);
      assert.match(run.err, says);
    }
    assert.deepEqual(codex.calls(), [], 'codex was not even asked how it is signed in');
  } finally {
    p.done();
  }
});

test('a run past its time limit is stopped, codex with it', async () => {
  const p = place();
  try {
    const codex = fakeCodex(p.root, 'hang');
    const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'hero.png'], { SZ_IMAGE_TIMEOUT_MS: '1500' });
    assert.equal(run.code, 1, run.text);
    assert.match(run.err, /초 안에 끝나지 않아 중단했습니다/);
    const pid = Number(readFileSync(codex.pid, 'utf8'));
    let alive = true;
    for (let i = 0; i < 40 && alive; i++) {
      try {
        process.kill(pid, 0);
        await new Promise((done) => setTimeout(done, 50));
      } catch {
        alive = false;
      }
    }
    assert.equal(alive, false, 'codex was ended with the call');
    assert.deepEqual(readdirSync(p.tmp), []);
  } finally {
    p.done();
  }
});

test('codex home denied with EPERM (as the command sandbox does): exit 3, codex not started, run outside the sandbox', { skip: process.platform !== 'darwin' && 'needs chflags (macOS)' }, async () => {
  const p = place();
  try {
    const codex = fakeCodex(p.root, 'ok');
    // An immutable folder refuses writes with EPERM, as Seatbelt does.
    assert.equal(spawnSync('chflags', ['uchg', p.codexHome]).status, 0);
    const run = await sz(p, codex.bin, ['make', '--prompt', PROMPT, '--out', 'hero.png']);
    spawnSync('chflags', ['nouchg', p.codexHome]);
    assert.equal(run.code, 3, run.text);
    assert.match(run.err, /EPERM/);
    assert.match(run.err, /샌드박스 밖에서 다시 실행하세요/);
    assert.deepEqual(codex.calls().map((call) => call.args.join(' ')), ['login status']);
    assert.ok(!existsSync(join(p.project, 'hero.png')));
  } finally {
    spawnSync('chflags', ['nouchg', p.codexHome]);
    p.done();
  }
});
