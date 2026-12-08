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

import { randomBytes } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, mkdtempSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CODEX_FORCED, CODEX_LOGIN_RE, codexBin, codexHome, codexLogin, codexWords, probeWrite, runCodex, withoutKeys } from './codex.mjs';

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
const MAX_PROMPT = 4000;
/** A fixed name inside codex's folder, so the brief never carries a path that needs quoting. */
const MADE = 'image.png';

const USAGE = `사용법: sz-image make --prompt "<무엇을 담은 그림이고 어디에 쓰는지>" --out <경로>.png [--size WxH] [--style-ref <그림 경로>] [--json]
  크기: ${SIZE_LIST}
  --style-ref: codex가 먼저 이 그림을 열어 보고 화풍만 따른다(대상, 자세, 옷은 따르지 않는다). ${STYLE_TYPES.join(', ')}
  codex(ChatGPT 구독 로그인)로만 그림을 만듭니다. codex가 ~/.codex에 쓰므로 세션의 명령 샌드박스 밖에서 실행하세요.
  종료 코드: 0 만듦, 1 거절되었거나 시도했지만 실패, 3 명령 샌드박스에 막힘(샌드박스 밖에서 다시 실행)`;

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
  const check = probeWrite(dir, { create, prefix: '.sz-image-' });
  if (check.ok) return;
  const how = check.sandboxed
    ? '세션의 명령 샌드박스 밖에서 다시 실행하세요(Bash 호출에 dangerouslyDisableSandbox: true).'
    : `세션의 명령 샌드박스 안에서 실행했다면 밖에서 다시 실행하세요(Bash 호출에 dangerouslyDisableSandbox: true). 샌드박스 밖이었다면 이 사용자가 ${dir}에 쓸 수 있어야 합니다.`;
  throw new ImageError(`${lead} 이 명령은 그곳에 쓸 수 없습니다(${check.err.code ?? check.err.message}). 그림은 만들지 않았고 codex도 실행하지 않았습니다. ${how}`, check.sandboxed);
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
