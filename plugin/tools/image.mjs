// sz-image make: one picture made on the ChatGPT subscription the owner already pays for (the codex CLI's own image
// generation), never through an API that bills per image. Carried over from `sz-eyes image make` on
// archive/main-2026-12-03, without the picture stock.
//
//   - codex is asked how it is signed in first (`codex login status`) and runs only on "Logged in using ChatGPT";
//   - every run carries `-c forced_login_method="chatgpt"`, so a key kept in codex's own auth.json is never billed;
//   - every API key and other credential is taken out of the environment codex is given;
//   - codex works in a temporary folder of its own and copies the PNG it made there;
//   - the result is the PNG on disk at exactly the asked size, never what codex says it did.
//
// Exit 0 made · 1 refused or tried and failed (bad arguments, codex missing, not on ChatGPT, no PNG) · 3 the
// session's command sandbox stopped it: run it again outside · 2 a fault of this tool itself.

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

class ImageError extends Error {
  constructor(message, sandboxed = false) {
    super(message);
    this.sandboxed = sandboxed;
  }
}

/** The sizes a picture can be made at, and what each is for; 1024x1024 when none is asked. */
const SIZES = {
  '1024x1024': '정사각(기본)',
  '1600x900': '히어로',
  '1200x630': 'OG 이미지',
  '1080x1350': '공유 카드',
  '1080x1920': '스토리',
  '512x512': '파비콘·앱 아이콘',
};
const SIZE_LIST = Object.entries(SIZES).map(([size, use]) => `${size} ${use}`).join(', ');
/** Every picture is made under these two rules. */
const ART_RULES = [
  'No text inside the image (Korean lettering comes out wrong): leave room for the words, which are set in HTML.',
  "Originals only: no trademarked characters, logos, other products' mascots or a living artist's signature style.",
];
/** What codex can open as a style reference. */
const STYLE_TYPES = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
/** One picture takes one to three minutes; a run is stopped at five. */
const TIMEOUT_MS = 300_000;
const LOGIN_TIMEOUT_MS = 10_000;
const MAX_PROMPT = 4000;
/** Only the end of codex's output is kept: its last words are there. */
const OUTPUT_LIMIT = 60_000;
/** A fixed name inside codex's folder, so the brief never carries a path that needs quoting. */
const MADE = 'image.png';

// Never given to `codex login status` (an API-key login would then read "Not logged in"), and never to a run over
// an API-key login (codex then signs out and deletes ~/.codex/auth.json): so the login is asked first.
const CODEX_FORCED = ['-c', 'forced_login_method="chatgpt"'];
const CODEX_LOGIN_RE = /not logged in|chatgpt login is required/i;

const USAGE = `사용법: sz-image make --prompt "<무엇을 담은 그림이고 어디에 쓰는지>" --out <경로>.png [--size WxH] [--style-ref <그림 경로>] [--json]
  크기: ${SIZE_LIST}
  --style-ref: codex가 먼저 이 그림을 열어 보고 화풍만 따른다(대상, 자세, 옷은 따르지 않는다). ${STYLE_TYPES.join(', ')}
  codex(ChatGPT 구독 로그인)로만 그림을 만듭니다. codex가 ~/.codex에 쓰므로 세션의 명령 샌드박스 밖에서 실행하세요.
  종료 코드: 0 만듦, 1 거절되었거나 시도했지만 실패, 3 명령 샌드박스에 막힘(샌드박스 밖에서 다시 실행)`;

/** `$SZ_CODEX_BIN` (for tests), or `codex` on the PATH. */
const codexBin = (env) => env.SZ_CODEX_BIN || 'codex';
/** Where codex keeps its login and what it makes. */
const codexHome = (env) => (env.CODEX_HOME ? resolve(env.CODEX_HOME) : join(env.HOME || homedir(), '.codex'));

// Credentials, by the words of their names: codex signs in on its own and needs none of them, and an API key in its
// environment is a login that `codex login status` never shows. A count of tokens is a setting, not a key.
const CREDENTIAL = [
  /(^|_)(KEYS?|APIKEYS?|TOKENS?|SECRETS?|PASSWORD|PASSWD|PASSPHRASE|CREDENTIALS?)(_|$)/i,
  /^(\w+_)?DATABASE_URL$/,
  /^(PGPASSWORD|MYSQL_PWD|REDIS_URL|MONGO(DB)?_UR[IL])$/,
];
const TOKEN_COUNT = /(^|_)MAX_(\w+_)?TOKENS$/;

function withoutKeys(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => TOKEN_COUNT.test(name) || !CREDENTIAL.some((re) => re.test(name))));
}

/** What the call asks, checked whole before codex is asked anything. */
function readAsk(argv) {
  let values;
  try {
    ({ values } = parseArgs({ args: argv, options: { prompt: { type: 'string' }, out: { type: 'string' }, size: { type: 'string' }, 'style-ref': { type: 'string' }, json: { type: 'boolean' } } }));
  } catch (err) {
    throw new ImageError(`인자를 읽지 못했습니다: ${err.message}\n${USAGE}`);
  }
  const prompt = (values.prompt ?? '').trim();
  if (prompt === '') throw new ImageError(`--prompt가 없습니다.\n${USAGE}`);
  if (prompt.length > MAX_PROMPT) throw new ImageError(`--prompt가 ${prompt.length}자입니다. ${MAX_PROMPT}자까지 받습니다.`);
  const out = (values.out ?? '').trim();
  if (out === '') throw new ImageError(`--out <경로>.png가 없습니다.\n${USAGE}`);
  if (!/\.png$/i.test(out)) throw new ImageError(`--out은 .png로 끝나는 파일 경로여야 합니다: ${out}`);
  const target = resolve(out);
  if (existsSync(target) && statSync(target).isDirectory()) throw new ImageError(`--out ${target}은 폴더입니다. 파일 경로(.png)를 주세요.`);
  const size = (values.size ?? '1024x1024').trim().toLowerCase().replace('×', 'x');
  if (!Object.hasOwn(SIZES, size)) throw new ImageError(`--size ${values.size}: 다음 중 하나여야 합니다. ${SIZE_LIST}`);
  const [width, height] = size.split('x').map(Number);
  let styleRef = null;
  if (values['style-ref'] !== undefined) {
    styleRef = resolve(values['style-ref'].trim());
    if (!existsSync(styleRef)) throw new ImageError(`--style-ref ${styleRef}이 없습니다.`);
    if (!statSync(styleRef).isFile()) throw new ImageError(`--style-ref ${styleRef}은 파일이 아닙니다. 그림 파일 경로를 주세요.`);
    if (!STYLE_TYPES.includes(extname(styleRef).toLowerCase())) throw new ImageError(`--style-ref는 ${STYLE_TYPES.join(', ')} 그림이어야 합니다: ${styleRef}`);
  }
  return { prompt, target, width, height, styleRef, json: values.json === true };
}

/** The name the style reference is given in codex's folder: no path to quote, never the name of what it makes. */
const styleName = (styleRef) => `style-ref${extname(styleRef).toLowerCase()}`;

/** What codex is told: one original picture, the two rules, where to leave it, and to answer with its path only. */
function brief({ prompt, width, height, styleRef }, home) {
  // A style held across pictures: codex looks at the reference first and takes its style, not its subject.
  const style = styleRef
    ? [`FIRST open the style reference image ${styleName(styleRef)} in the current working directory with view_image. Match its ART STYLE ONLY (line weight, shading, palette treatment, finish): do not copy the reference's subject, pose or outfit.`]
    : [];
  return [
    ...style,
    `${styleRef ? 'Then generate' : 'Generate'} ONE original image, ${width}x${height} pixels: ${prompt}`,
    `Rules: ${ART_RULES.join(' ')}`,
    "Make it with codex's own image generation only: do not call any MCP tool, connector or API for it.",
    `When it is generated, copy the PNG file codex wrote (under ${join(home, 'generated_images')}/) into the current working directory as ${MADE}, then make it exactly ${width}x${height} (sips -z ${height} ${width} ${MADE} on macOS). Do not create any other file.`,
    `Reply with only the absolute path of ${MADE}.`,
  ].join('\n');
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A PNG's width and height from its header, or null for anything that is not a PNG. */
function pngSize(file) {
  try {
    const fd = openSync(file, 'r');
    try {
      const head = Buffer.alloc(24);
      if (readSync(fd, head, 0, 24, 0) < 24 || !head.subarray(0, 8).equals(PNG_SIGNATURE) || head.toString('latin1', 12, 16) !== 'IHDR') return null;
      return [head.readUInt32BE(16), head.readUInt32BE(20)];
    } finally {
      closeSync(fd);
    }
  } catch {
    return null;
  }
}

/** What `codex login status` printed (it prints on stderr) → how codex is signed in. */
function readLoginStatus(text, code) {
  if (/logged in using chatgpt/i.test(text) && code === 0) return 'chatgpt';
  if (/logged in using an api key/i.test(text)) return 'apikey';
  if (/not logged in/i.test(text)) return 'none';
  return 'unknown';
}

/**
 * Asked of codex itself before every run, not read from auth.json: codex may keep its login in the keychain.
 * Anything but a clear "Logged in using ChatGPT" is not ChatGPT.
 */
function codexLogin(bin, env) {
  return new Promise((done) => {
    let out = '';
    let settled = false;
    let child;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child && child.exitCode === null) child.kill('SIGKILL');
      done(result);
    };
    const timer = setTimeout(() => finish({ method: 'unknown', text: `codex login status가 ${LOGIN_TIMEOUT_MS / 1000}초 안에 답하지 않음` }), LOGIN_TIMEOUT_MS);
    const failed = (err) => finish({ method: err.code === 'ENOENT' ? 'missing' : 'unknown', text: err.message });
    try {
      child = spawn(bin, ['login', 'status'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      failed(err);
      return;
    }
    const add = (chunk) => {
      if (out.length < 4000) out += chunk.toString('utf8');
    };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.once('error', failed);
    child.once('close', (code) => finish({ method: readLoginStatus(out, code), text: out.trim() }));
  });
}

function loginRefusal(bin, login) {
  const signIn = '`codex login`을 실행해 ChatGPT(이미 결제 중인 구독)로 로그인한 뒤 다시 실행하세요.';
  switch (login.method) {
    case 'missing':
      return `Codex CLI가 설치되어 있지 않습니다(실행할 \`${bin}\`이 없음). 그림은 만들지 않았습니다. 그림은 ChatGPT 구독으로 로그인한 Codex CLI로만 만듭니다. npm install -g @openai/codex로 설치하고 ${signIn}`;
    case 'none':
      return `codex가 로그인되어 있지 않습니다. 그림은 만들지 않았습니다. ${signIn}`;
    case 'apikey':
      return `codex가 API 키로 로그인되어 있습니다. API 키는 그림 한 장마다 요금이 붙으므로 그림은 만들지 않았고 codex도 실행하지 않았습니다(로그인 상태는 건드리지 않았습니다). ${signIn}`;
    default:
      return `codex가 어떤 방식으로 로그인되어 있는지 확인하지 못했습니다(\`codex login status\` 출력: ${JSON.stringify(login.text.replace(/\s+/g, ' ').trim().slice(0, 200))}). 그림은 만들지 않았습니다. ChatGPT 로그인에서만 만듭니다. \`codex login status\`를 확인하고, ChatGPT가 아니면 ${signIn}`;
  }
}

/** A folder this command has to write in before codex starts; a denial there is reported, never spent through. */
function mustWrite(dir, lead, { create }) {
  try {
    if (create) mkdirSync(dir, { recursive: true });
    rmdirSync(mkdtempSync(join(dir, '.sz-image-')));
  } catch (err) {
    // No ~/.codex yet: codex makes it on its own.
    if (!create && err.code === 'ENOENT') return;
    const sandboxed = err.code === 'EPERM';
    const how = sandboxed
      ? '세션의 명령 샌드박스 밖에서 다시 실행하세요(Bash 호출에 dangerouslyDisableSandbox: true).'
      : `세션의 명령 샌드박스 안에서 실행했다면 밖에서 다시 실행하세요(Bash 호출에 dangerouslyDisableSandbox: true). 샌드박스 밖이었다면 이 사용자가 ${dir}에 쓸 수 있어야 합니다.`;
    throw new ImageError(`${lead} 이 명령은 그곳에 쓸 수 없습니다(${err.code ?? err.message}). 그림은 만들지 않았고 codex도 실행하지 않았습니다. ${how}`, sandboxed);
  }
}

/**
 * What codex last said, from its --json stream: the error it ended on (its own usage limit, a refusal) when the
 * turn failed, else the model's last message, else the end of whatever it printed that was not an event.
 */
function codexWords(out) {
  let failed = '';
  let error = '';
  let said = '';
  let completed = false;
  const loose = [];
  for (const line of out.split('\n')) {
    if (line.trim() === '') continue;
    let event = null;
    try {
      const parsed = JSON.parse(line);
      if (typeof parsed === 'object' && parsed !== null) event = parsed;
    } catch {
      // Not an event: codex's own words on stderr.
    }
    if (!event) loose.push(line);
    else if (event.type === 'turn.failed') failed = String(event.error?.message ?? 'the turn failed');
    else if (event.type === 'error') error = String(event.message ?? '');
    else if (event.type === 'turn.completed') completed = true;
    else if (event.type === 'item.completed' && event.item?.type === 'agent_message' && String(event.item.text ?? '').trim() !== '') said = String(event.item.text);
  }
  return (failed || (!completed && error) || said || loose.join('\n').slice(-600)).trim();
}

/** What ends each codex run still going; on ctrl-c or a stopped background task, codex must not keep spending. */
const running = new Set();
const STOPS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const stopAll = (signal) => {
  for (const end of running) end();
  process.exit(signal === 'SIGINT' ? 130 : 143);
};

/** One codex run in a process group of its own, so the time limit ends everything it started. */
function runCodex(bin, argv, { cwd, input, env, timeoutMs, cleanup }) {
  return new Promise((done) => {
    let out = '';
    let settled = false;
    let child;
    const killTree = () => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        try {
          child.kill('SIGKILL');
        } catch {
          // Gone already.
        }
      }
    };
    const end = () => {
      killTree();
      cleanup();
    };
    const finish = (ran) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      running.delete(end);
      if (running.size === 0) for (const signal of STOPS) process.off(signal, stopAll);
      killTree();
      done({ ...ran, out });
    };
    try {
      child = spawn(bin, argv, { cwd, env, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (err) {
      done({ code: null, signal: null, timedOut: false, out: err.message });
      return;
    }
    if (running.size === 0) for (const signal of STOPS) process.on(signal, stopAll);
    running.add(end);
    const timer = setTimeout(() => finish({ code: null, signal: null, timedOut: true }), timeoutMs);
    // Decoded per stream: a Korean character split across two chunks stays one character.
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    const add = (chunk) => {
      out += chunk;
      if (out.length > OUTPUT_LIMIT) out = out.slice(-OUTPUT_LIMIT);
    };
    child.stdout.on('data', add);
    child.stderr.on('data', add);
    child.once('error', (err) => {
      out += err.message;
      finish({ code: null, signal: null, timedOut: false });
    });
    child.once('close', (code, signal) => finish({ code, signal, timedOut: false }));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

const timeLimit = (env) => {
  const given = Number(env.SZ_IMAGE_TIMEOUT_MS);
  return Number.isInteger(given) && given > 0 ? given : TIMEOUT_MS;
};

/**
 * One picture: codex makes it in a folder of its own, and it is moved to the asked path only when a PNG of exactly
 * the asked size is there. A file already at that path is never taken for this call's, and stays when this fails.
 */
async function makeImage(ask, env) {
  const bin = codexBin(env);
  const runEnv = withoutKeys(env);
  const { target, width, height } = ask;
  const earlier = () => (existsSync(target) ? ` (${target}에 이미 있던 파일은 이전 것이라 그대로 두었습니다)` : '');

  const login = await codexLogin(bin, runEnv);
  if (login.method !== 'chatgpt') throw new ImageError(loginRefusal(bin, login));

  // codex keeps what it makes in its own home; where that cannot be written, a run would spend the subscription
  // on a picture that cannot be saved.
  const home = codexHome(runEnv);
  mustWrite(home, `codex는 만든 그림을 ${home}에 저장하는데,`, { create: false });
  const outDir = dirname(target);
  mustWrite(outDir, `그림을 둘 폴더가 ${outDir}인데,`, { create: true });

  const work = mkdtempSync(join(tmpdir(), 'sz-image-'));
  const cleanup = () => rmSync(work, { recursive: true, force: true });
  const made = join(work, MADE);
  const started = Date.now();
  const limit = timeLimit(env);
  let ran;
  let size;
  let there;
  let copied = false;
  try {
    if (ask.styleRef) {
      try {
        copyFileSync(ask.styleRef, join(work, styleName(ask.styleRef)));
      } catch (err) {
        throw new ImageError(`--style-ref ${ask.styleRef}을 codex의 폴더로 옮기지 못했습니다(${err.code ?? err.message}). 그림은 만들지 않았습니다.`);
      }
    }
    ran = await runCodex(bin, [...CODEX_FORCED, 'exec', '--json', '--skip-git-repo-check', '--enable', 'image_generation', '-s', 'workspace-write', '-C', work, '-'], { cwd: work, input: brief(ask, home), env: runEnv, timeoutMs: limit, cleanup });
    there = existsSync(made);
    size = pngSize(made);
    // The reference handed back as it is would pass every other check: same size, a PNG, on disk.
    copied = Boolean(size && ask.styleRef && readFileSync(made).equals(readFileSync(ask.styleRef)));
    if (size && size[0] === width && size[1] === height && !copied) {
      const replaced = existsSync(target);
      // Copied beside its place, then renamed into it: the path never holds a half-written file.
      const part = join(outDir, `.sz-image.${process.pid}-${randomBytes(4).toString('hex')}.part`);
      try {
        copyFileSync(made, part);
        renameSync(part, target);
      } catch (err) {
        rmSync(part, { force: true });
        throw err;
      }
      return { path: target, size: `${width}x${height}`, width, height, bytes: statSync(target).size, seconds: Math.round((Date.now() - started) / 1000), replaced };
    }
  } finally {
    cleanup();
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  const words = codexWords(ran.out);
  const said = words ? `\ncodex의 마지막 말:\n${words}` : '';
  const loginHint = CODEX_LOGIN_RE.test(ran.out) ? '\n그림은 ChatGPT 로그인에서만 만듭니다. `codex login`을 실행해 ChatGPT로 로그인하세요.' : '';
  if (ran.timedOut) throw new ImageError(`codex가 ${Math.round(limit / 1000)}초 안에 끝나지 않아 중단했습니다. 그림은 만들지 않았습니다${earlier()}.${said}`);
  if (ran.code !== 0) throw new ImageError(`codex가 그림 없이 끝났습니다(${ran.code === null ? (ran.signal ?? '종료 코드 없음') : `종료 코드 ${ran.code}`}, ${seconds}초). 그림은 만들지 않았습니다${earlier()}.${said}${loginHint}`);
  if (!there) throw new ImageError(`codex가 ${MADE}를 남기지 않았습니다(${seconds}초). 그림은 만들지 않았습니다${earlier()}. codex가 만들었다고 말한 것은 결과로 치지 않고, 디스크에 있는 파일만 결과로 칩니다.${said}`);
  if (copied) throw new ImageError(`codex가 남긴 ${MADE}가 --style-ref 그림과 같은 파일입니다(${seconds}초). 새 그림이 아니라서 결과로 치지 않습니다. 그림은 만들지 않았습니다${earlier()}.${said}`);
  if (!size) throw new ImageError(`codex가 남긴 ${MADE}가 PNG가 아닙니다(${seconds}초). 그림은 만들지 않았습니다${earlier()}.${said}`);
  throw new ImageError(`codex가 가져온 그림은 ${size[0]}x${size[1]}로, 요청한 ${width}x${height}가 아닙니다(${seconds}초). 그림은 만들지 않았습니다${earlier()}.${said}`);
}

async function main(argv, env) {
  const [command, ...rest] = argv;
  if (command === undefined || command === 'help' || command === '--help' || command === '-h') {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  if (command !== 'make') throw new ImageError(`모르는 명령입니다: ${command}\n${USAGE}`);
  const ask = readAsk(rest);
  const made = await makeImage(ask, env);
  if (ask.json) process.stdout.write(`${JSON.stringify(made, null, 2)}\n`);
  else process.stdout.write(`${made.path}\n${made.size} PNG, ${Math.round(made.bytes / 1024)} KB, ${made.seconds}초 걸림${made.replaced ? ' (같은 경로에 있던 파일을 새 그림으로 바꿨습니다)' : ''}\n`);
  return 0;
}

// exitCode, not exit(): stdout to a pipe is written asynchronously on macOS and would be cut short.
main(process.argv.slice(2), process.env).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    process.stderr.write(`sz-image: ${err instanceof ImageError ? err.message : (err?.stack ?? String(err))}\n`);
    process.exitCode = err instanceof ImageError ? (err.sandboxed ? 3 : 1) : 2;
  },
);
