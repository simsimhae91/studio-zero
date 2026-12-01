import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Browser } from 'playwright-core';

/**
 * A game seen frame by frame: a film of real play (a game's trailer on its store page, a video file, a recording)
 * or the frames of a prototype taken with its time held, cut into sheets of frames a person or a model reads in
 * order, with what each frame measured. (2026-12-01: asked for a game "in the style of SANABI", a designer looked at
 * five stills of 600 by 338 from the store page and drew a harbour at sunset with an app's bar over it and a panel of
 * cards under it. Motion, the size of a figure against the screen, how much of the screen is the game's own words
 * and how a hit plays out are not in a still. The owner: "실제 게임 레퍼런스를 프레임단위로 확인해보는게 필요하겠어요".)
 */
export class FilmError extends Error {}

/**
 * What one frame measured, on a small copy of it: how bright and how coloured (0 to 255), how much changed since the
 * frame before on average (0 to 255), and what share of it changed a lot (0 to 1: a cut changes most of it).
 */
export type FilmFrame = { n: number; t: number; luma: number; chroma: number; motion: number; changed: number };

export type FilmEvent = {
  kind: 'cut' | 'flash' | 'drop';
  /** The frame it begins on, and its time in seconds. */
  n: number;
  t: number;
  /** How many frames it lasts, and how long that is. */
  frames: number;
  ms: number;
  said: string;
};

export type Sheet = { at: number; path: string; frames: { n: number; t: number; file: string; motion: number; luma: number; shift: [number, number] | null }[] };

export type Film = {
  given: string;
  title: string;
  /** Other films of the same game on its store page, `#<n> <name>`. */
  others: string[];
  width: number;
  height: number;
  fps: number;
  duration: number;
  frames: number;
  out: string;
  video: string | null;
  timeline: FilmFrame[];
  shots: { from: number; to: number; t: number }[];
  events: FilmEvent[];
  overview: string | null;
  sheets: Sheet[];
};

const FFMPEG_MISSING = 'ffmpeg is not on this machine. It reads films and cuts frames: brew install ffmpeg';

function ffmpegThere(): void {
  const ran = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (ran.error) throw new FilmError(FFMPEG_MISSING);
}

function run(command: string, args: string[], timeoutMs: number): { ok: boolean; said: string } {
  const ran = spawnSync(command, args, { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024 });
  if (ran.error && (ran.error as NodeJS.ErrnoException).code === 'ENOENT') throw new FilmError(FFMPEG_MISSING);
  return { ok: ran.status === 0, said: `${ran.stderr ?? ''}${ran.stdout ?? ''}`.trim() };
}

/** A game's films on its Steam store page: `steam:<app id>` takes the first, `steam:<app id>#<n>` another. */
async function steamFilm(given: string): Promise<{ url: string; title: string; others: string[] }> {
  const [, id, nth] = /^steam:(\d+)(?:#(\d+))?$/.exec(given) ?? [];
  if (!id) throw new FilmError(`${given} is not steam:<app id> or steam:<app id>#<n>`);
  const res = await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&l=english`, { signal: AbortSignal.timeout(30_000), headers: { 'user-agent': 'sz-eyes' } }).catch((err: unknown) => {
    throw new FilmError(`the Steam store did not answer for app ${id} (${err instanceof Error ? err.message : String(err)})`);
  });
  const body = (await res.json().catch(() => null)) as Record<string, { success: boolean; data?: { name: string; movies?: Record<string, unknown>[] } }> | null;
  const app = body?.[id];
  if (!app?.success || !app.data) throw new FilmError(`the Steam store has no app ${id}`);
  const movies = app.data.movies ?? [];
  if (movies.length === 0) throw new FilmError(`${app.data.name} (app ${id}) has no film on its store page: give a video file or an address instead`);
  const n = Number(nth ?? 0);
  const movie = movies[n];
  if (!movie) throw new FilmError(`${app.data.name} has ${movies.length} films (#0 to #${movies.length - 1}), not #${n}`);
  const pick = (value: unknown): string | null => (typeof value === 'string' ? value : value && typeof value === 'object' ? (Object.values(value).find((v) => typeof v === 'string') as string | undefined) ?? null : null);
  const url = pick(movie.hls_h264) ?? pick((movie.mp4 as Record<string, string> | undefined)?.max) ?? pick((movie.webm as Record<string, string> | undefined)?.max) ?? pick(movie.dash_h264);
  if (!url) throw new FilmError(`film #${n} of ${app.data.name} gives no address ffmpeg can read`);
  return { url, title: `${app.data.name} — ${String(movie.name ?? `film #${n}`)}`, others: movies.map((m, i) => `#${i} ${String(m.name ?? '')}`).filter((_, i) => i !== n) };
}

/** The size, rate and length of the first picture stream of a file. */
function probe(input: string): { width: number; height: number; fps: number; duration: number } {
  const ran = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,avg_frame_rate,r_frame_rate:format=duration', '-of', 'json', input], 60_000);
  if (!ran.ok) throw new FilmError(`ffprobe could not read ${input}: ${ran.said.split('\n')[0]}`);
  const info = JSON.parse(ran.said) as { streams?: { width: number; height: number; avg_frame_rate?: string; r_frame_rate?: string }[]; format?: { duration?: string } };
  const stream = info.streams?.[0];
  if (!stream) throw new FilmError(`${input} has no picture in it`);
  const rate = (text = '0/1'): number => {
    const [a, b] = text.split('/').map(Number);
    return b ? a! / b : Number(a);
  };
  const fps = rate(stream.avg_frame_rate) || rate(stream.r_frame_rate);
  return { width: stream.width, height: stream.height, fps: Math.round(fps * 100) / 100, duration: Number(info.format?.duration ?? 0) };
}

const W = 160;
const H = 90;

/** Every frame measured on a small copy: brightness, colour and change since the frame before (0 to 255 each). */
function measure(inputArgs: string[], fps: number): Promise<FilmFrame[]> {
  return new Promise((done, fail) => {
    // Each frame as it was decoded, none repeated or dropped to fit a rate: the frames counted here are the frames
    // `select` numbers when a moment is cut, also in a film whose frames do not come at an even pace.
    const ff = spawn('ffmpeg', ['-v', 'error', ...inputArgs, '-vf', `scale=${W}:${H}:flags=area,format=rgb24`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-']);
    const size = W * H * 3;
    const frames: FilmFrame[] = [];
    let held: Buffer = Buffer.alloc(0);
    let before: Float32Array | null = null;
    let said = '';
    ff.stderr.on('data', (d: Buffer) => (said += d.toString()));
    ff.on('error', (err: NodeJS.ErrnoException) => fail(err.code === 'ENOENT' ? new FilmError(FFMPEG_MISSING) : err));
    ff.stdout.on('data', (d: Buffer) => {
      held = held.length === 0 ? d : Buffer.concat([held, d]);
      while (held.length >= size) {
        const px = held.subarray(0, size);
        held = held.subarray(size);
        const grey = new Float32Array(W * H);
        let luma = 0;
        let chroma = 0;
        let motion = 0;
        let changed = 0;
        for (let i = 0; i < W * H; i++) {
          const r = px[i * 3]!;
          const g = px[i * 3 + 1]!;
          const b = px[i * 3 + 2]!;
          const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          grey[i] = y;
          luma += y;
          chroma += Math.max(r, g, b) - Math.min(r, g, b);
          if (before) {
            const d = Math.abs(y - before[i]!);
            motion += d;
            if (d > 24) changed++;
          }
        }
        const n = frames.length;
        const round = (v: number): number => Math.round(v * 10) / 10;
        frames.push({ n, t: Math.round((n / fps) * 1000) / 1000, luma: round(luma / (W * H)), chroma: round(chroma / (W * H)), motion: before ? round(motion / (W * H)) : 0, changed: Math.round((changed / (W * H)) * 100) / 100 });
        before = grey;
      }
    });
    ff.on('close', (code) => (code === 0 || frames.length > 0 ? done(frames) : fail(new FilmError(`ffmpeg could not read the frames: ${said.split('\n')[0]}`))));
  });
}

/**
 * Where something happens in a film, from its frames' figures alone:
 * - a cut: more than half of the picture changes a lot from one frame to the next, and it is not a flash (a thing
 *   that jumps across the screen changes a lot, and only where it was and is);
 * - a flash: brightness jumps and comes back within a few frames (a hit, an explosion, a camera flash);
 * - a drop: after frames that moved, movement falls to under a fifth of it for a few frames and comes back (a hit
 *   stop, a held pose, slow motion). Effects drawn over a held pose keep moving, so it is a drop and not a stop.
 * These are where to look, not verdicts: a trailer's own editing makes cuts and drops of its own.
 */
export function eventsOf(frames: readonly FilmFrame[], fps: number): FilmEvent[] {
  const events: FilmEvent[] = [];
  const ms = (k: number): number => Math.round((k * 1000) / fps);
  const at = (i: number): number => frames[i]!.t;
  const flashAt = new Set<number>();
  for (let i = 1; i < frames.length; i++) {
    const up = frames[i]!.luma - frames[i - 1]!.luma;
    if (up < 18) continue;
    const back = frames.slice(i + 1, i + 9).findIndex((f) => f.luma <= frames[i - 1]!.luma + 6);
    if (back < 0) continue;
    for (let k = i; k <= i + back + 1; k++) flashAt.add(k);
    events.push({ kind: 'flash', n: i, t: at(i), frames: back + 1, ms: ms(back + 1), said: `brightness up ${Math.round(up)} for ${back + 1} frame${back === 0 ? '' : 's'} (${ms(back + 1)} ms)` });
    i += back + 1;
  }
  const cuts: number[] = [];
  let lastBig = -10;
  for (let i = 1; i < frames.length; i++) {
    if (frames[i]!.changed < 0.5 || flashAt.has(i)) continue;
    // A run of big changes (a strobe, a glitch, a quick pan) is one cut where it begins.
    const inRun = i - lastBig <= 3;
    lastBig = i;
    if (inRun) continue;
    cuts.push(i);
    events.push({ kind: 'cut', n: i, t: at(i), frames: 1, ms: ms(1), said: `${Math.round(frames[i]!.changed * 100)}% of the picture changes at once` });
  }
  const nearCut = (i: number, j: number): boolean => cuts.some((c) => c >= i - 2 && c <= j + 2);
  // A picture made at a lower rate than its film repeats frames (24 a second in 60: three, two, three, two). A
  // repeat is one or two frames that do not change at all between frames that move. Where repeats are common, each
  // takes the movement around it, so that the pace of the film is not read as a drop; three and more still frames
  // are a hold. (On two seconds of steady movement at 24 in 60, every repeat had been listed: 22 drops.)
  const repeatAt = new Set<number>();
  let moving = 0;
  for (const f of frames) if (f.motion > 0.5) moving++;
  for (let i = 1; i < frames.length; i++) {
    if (frames[i]!.motion >= 0.05) continue;
    let j = i;
    while (j < frames.length && frames[j]!.motion < 0.05) j++;
    if (j - i <= 2 && frames[i - 1]!.motion > 0.5 && (frames[j]?.motion ?? 0) > 0.5) for (let k = i; k < j; k++) repeatAt.add(k);
    i = j;
  }
  const cadence = repeatAt.size > 0.15 * moving;
  const motionOf = (i: number): number => {
    if (!cadence || !repeatAt.has(i)) return frames[i]!.motion;
    let a = i - 1;
    while (a > 0 && repeatAt.has(a)) a--;
    let b = i + 1;
    while (b < frames.length - 1 && repeatAt.has(b)) b++;
    return Math.max(frames[a]?.motion ?? 0, frames[b]?.motion ?? 0);
  };
  // What moved before is read from frames that are neither a flash nor a cut: the frame after a flash is not a drop.
  const cutAt = new Set(cuts);
  for (let i = 8; i < frames.length - 1; i++) {
    const counted = frames.slice(i - 8, i).filter((f) => !flashAt.has(f.n) && !cutAt.has(f.n));
    if (counted.length < 4 || flashAt.has(i)) continue;
    const before = counted.reduce((sum, f) => sum + motionOf(f.n), 0) / counted.length;
    if (before < 3 || motionOf(i) > before / 5) continue;
    let j = i;
    while (j < frames.length && motionOf(j) <= before / 5) j++;
    const length = j - i;
    const after = j < frames.length ? motionOf(j) : 0;
    if (length >= 2 && length <= Math.round(fps) && after > before / 3 && !nearCut(i, j))
      events.push({ kind: 'drop', n: i, t: at(i), frames: length, ms: ms(length), said: `movement falls to under a fifth for ${length} frames (${ms(length)} ms) after moving (${before.toFixed(1)}), then comes back` });
    i = j;
  }
  return events.sort((a, b) => a.n - b.n);
}

/** The film between its cuts. */
export function shotsOf(frames: readonly FilmFrame[], events: readonly FilmEvent[]): { from: number; to: number; t: number }[] {
  const cuts = events.filter((e) => e.kind === 'cut').map((e) => e.n);
  const edges = [0, ...cuts, frames.length];
  const shots: { from: number; to: number; t: number }[] = [];
  for (let k = 0; k < edges.length - 1; k++) {
    const from = edges[k]!;
    const to = edges[k + 1]! - 1;
    if (to - from < 2) continue;
    shots.push({ from, to, t: frames[from]?.t ?? 0 });
  }
  return shots;
}

/**
 * How far what is on screen moved between two frames, in pixels of the film (right and down are positive): the
 * shift of the middle half of the first that best fits the second, or null when no shift fits much better than
 * none (things moved, not the picture). A camera that pans right moves the picture left.
 */
function shiftOf(a: Uint8Array, b: Uint8Array, w: number, h: number, scale: number): [number, number] | null {
  const R = 6;
  const cost = (dx: number, dy: number): number => {
    let sum = 0;
    for (let y = Math.floor(h / 4); y < Math.floor((3 * h) / 4); y += 2)
      for (let x = Math.floor(w / 4); x < Math.floor((3 * w) / 4); x += 2) sum += Math.abs(a[y * w + x]! - b[(y + dy) * w + (x + dx)]!);
    return sum;
  };
  const still = cost(0, 0);
  let best: [number, number, number] = [0, 0, still];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const c = cost(dx, dy);
    if (c < best[2]) best = [dx, dy, c];
  }
  if (best[0] === 0 && best[1] === 0) return [0, 0];
  return best[2] < still * 0.7 ? [Math.round(best[0] * scale), Math.round(best[1] * scale)] : null;
}

/** Small grey copies of the frames given, for the shift between each and the one before. */
function greyFrames(files: readonly string[], w: number, h: number): Uint8Array[] {
  return files.map((file) => {
    const ran = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: w * h * 4 });
    return new Uint8Array(ran.stdout ?? Buffer.alloc(w * h));
  });
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Frames laid out in order, each with what it measured under it and a line every tenth of its height and width, so
 * that a size can be read off it ("the figure stands two lines tall: a fifth of the screen"). Drawn by the browser.
 */
async function drawSheet(browser: Browser, folder: string, name: string, cells: { file: string; lines: string[] }[], columns: number, cellWidth: number, aspect: number, heading: string): Promise<string> {
  const cell = (c: { file: string; lines: string[] }): string =>
    `<figure><div class="pic"><img src="${esc(pathToFileURL(c.file).href)}"><div class="grid"></div></div><figcaption>${c.lines.map(esc).join('<br>')}</figcaption></figure>`;
  const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#111;color:#eee;font:12px/1.35 ui-monospace,Menlo,monospace}
h1{font:600 14px ui-monospace,Menlo,monospace;margin:10px 12px 6px}
main{display:grid;grid-template-columns:repeat(${columns},${cellWidth}px);gap:8px;padding:0 12px 12px}
figure{margin:0}
.pic{position:relative;width:${cellWidth}px;height:${Math.round(cellWidth / aspect)}px;background:#000}
.pic img{width:100%;height:100%;object-fit:contain;image-rendering:pixelated;display:block}
.grid{position:absolute;inset:0;background-image:linear-gradient(to right,rgba(255,255,255,.28) 1px,transparent 1px),linear-gradient(to bottom,rgba(255,255,255,.28) 1px,transparent 1px);background-size:10% 10%}
figcaption{padding:3px 2px 0;white-space:nowrap;overflow:hidden}
</style><h1>${esc(heading)}</h1><main>${cells.map(cell).join('')}</main>`;
  const page = join(folder, `${name}.html`);
  writeFileSync(page, html);
  const context = await browser.newContext({ viewport: { width: columns * (cellWidth + 8) + 16, height: 600 }, deviceScaleFactor: 1 });
  try {
    const tab = await context.newPage();
    await tab.goto(pathToFileURL(page).href, { waitUntil: 'load' });
    const picture = join(folder, `${name}.png`);
    await tab.screenshot({ path: picture, fullPage: true, type: 'png' });
    return picture;
  } finally {
    await context.close().catch(() => undefined);
  }
}

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'film';
const seconds = (t: number): string => `${t.toFixed(2)} s`;

export type FilmOptions = {
  out?: string;
  /** Seconds to cut a sheet at: the frames from there on, in order. */
  at?: number[];
  /** Frames on a sheet (24 unless said), and the step between them (1: every frame). */
  frames?: number;
  every?: number;
  /** For a folder of frames: how many were taken a second. */
  fps?: number;
  /** Where films kept in the owner's library go when no folder is given. */
  library?: string;
};

/**
 * Reads a film or a folder of frames and cuts sheets from it.
 * - `steam:<app id>[#<n>]`, an https address or a video file: the film is kept in the folder (`video.mp4`), every
 *   frame is measured, and a sheet of one frame a shot (`overview.png`) shows the whole film at a glance. With `at`,
 *   a sheet of frames in order from each of those seconds.
 * - a folder of pictures (the frames a prototype gave with its time held: `web do --step "film:<name>=<ms>"`): each
 *   is a frame, `fps` a second, measured the same way, and laid out on one sheet.
 */
export async function readFilm(given: string, browser: Browser, opts: FilmOptions = {}): Promise<Film> {
  ffmpegThere();
  const every = Math.max(1, Math.floor(opts.every ?? 1));
  const count = Math.max(1, Math.min(120, Math.floor(opts.frames ?? 24)));
  const local = !/^(steam:|https?:\/\/)/.test(given);
  if (local && existsSync(given) && statSync(given).isDirectory()) return framesFolder(resolve(given), browser, opts);
  let url = given;
  let title = local ? basename(given) : given;
  let others: string[] = [];
  if (given.startsWith('steam:')) ({ url, title, others } = await steamFilm(given));
  else if (local && !existsSync(given)) throw new FilmError(`no film at ${given}: give steam:<app id>, an https address of a video, a video file, or a folder of frames`);
  // An address's folder is named for the whole address: the store serves every film as movie_max.mp4.
  const named = given.startsWith('steam:') ? `steam-${given.slice(6).replace('#', '-')}` : local ? basename(given, extname(given)) : `${basename(new URL(given).pathname, extname(new URL(given).pathname))}-${createHash('sha256').update(given).digest('hex').slice(0, 8)}`;
  const out = resolve(opts.out ?? join(opts.library ?? '.', 'films', slug(named)));
  mkdirSync(out, { recursive: true });
  // The film is kept beside its sheets: a second look at other seconds reads it from here, not from the network.
  let video = local ? resolve(given) : join(out, 'video.mp4');
  if (!local) {
    const kept = join(out, 'source.json');
    const same = existsSync(kept) && existsSync(video) && (JSON.parse(readFileSync(kept, 'utf8')) as { given?: string }).given === given;
    if (!same) {
      // What was kept for another film goes first: a fetch that fails half-way leaves nothing named as this one.
      rmSync(kept, { force: true });
      rmSync(video, { force: true });
      const got = run('ffmpeg', ['-v', 'error', '-y', '-i', url, '-map', '0:v:0', '-c', 'copy', video], 15 * 60_000);
      if (!got.ok || !existsSync(video)) {
        rmSync(video, { force: true });
        throw new FilmError(`the film could not be fetched from ${url}: ${got.said.split('\n')[0]}`);
      }
    }
  }
  const { width, height, fps, duration } = probe(video);
  writeFileSync(join(out, 'source.json'), JSON.stringify({ given, title, url: local ? null : url, others, width, height, fps, duration }, null, 2));
  const timeline = await measure(['-i', video], fps);
  writeFileSync(join(out, 'timeline.json'), JSON.stringify(timeline));
  const events = eventsOf(timeline, fps);
  const shots = shotsOf(timeline, events);

  // The film at a glance: a frame from the middle of each shot, and one every two and a half seconds of a long one
  // (cuts between scenes on the same ground change less than half of the picture, and are not counted as cuts).
  let overview: string | null = null;
  if (shots.length > 0) {
    const every = Math.round(2.5 * fps);
    const picks: { n: number; shot: number }[] = [];
    shots.forEach((s, k) => {
      const length = s.to - s.from + 1;
      if (length <= every * 1.5) picks.push({ n: Math.floor((s.from + s.to) / 2), shot: k + 1 });
      else for (let n = s.from + Math.floor(every / 2); n <= s.to; n += every) picks.push({ n, shot: k + 1 });
    });
    const chosen = picks.length > 60 ? picks.filter((_, i) => i % Math.ceil(picks.length / 60) === 0) : picks;
    const folder = join(out, 'overview');
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    const made = run('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select='${chosen.map((p) => `eq(n\\,${p.n})`).join('+')}',scale=320:-2`, '-fps_mode', 'passthrough', '-q:v', '3', join(folder, '%03d.jpg')], 10 * 60_000);
    if (made.ok) {
      const cells = chosen
        .map((p, i) => {
          const s = shots[p.shot - 1]!;
          return { file: join(folder, `${String(i + 1).padStart(3, '0')}.jpg`), lines: [`${seconds(timeline[p.n]!.t)} · shot ${p.shot} (${seconds(timeline[s.from]!.t)}–${seconds(timeline[s.to]!.t)})`, `luma ${Math.round(timeline[p.n]!.luma)} · chroma ${Math.round(timeline[p.n]!.chroma)} · change ${timeline[p.n]!.motion}`] };
        })
        .filter((c) => existsSync(c.file));
      overview = await drawSheet(browser, out, 'overview', cells, 6, 320, width / height, `${title} · ${shots.length} shots · ${seconds(duration)} at ${fps} fps · a frame from each shot, and one every 2.5 s of a long one`);
    }
  }

  const sheets: Sheet[] = [];
  for (const t of opts.at ?? []) {
    const start = Math.round(t * fps);
    // The film's length counts its sound too: a second past the last picture has no frame, and an empty choice of
    // frames would be every frame of the film.
    if (!(t >= 0) || start >= timeline.length) throw new FilmError(`--at ${t}: the film is ${seconds(duration)} long, and its last frame is at ${seconds(timeline[timeline.length - 1]?.t ?? 0)}`);
    const folder = join(out, `at-${t.toFixed(2)}`);
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    const wanted = Array.from({ length: count }, (_, i) => start + i * every).filter((n) => n < timeline.length);
    if (wanted.length === 0) throw new FilmError(`--at ${t}: no frame there`);
    const made = run('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select='${wanted.map((m) => `eq(n\\,${m})`).join('+')}'`, '-fps_mode', 'passthrough', '-q:v', '2', join(folder, '%03d.jpg')], 10 * 60_000);
    if (!made.ok) throw new FilmError(`the frames at ${seconds(t)} could not be cut: ${made.said.split('\n')[0]}`);
    const files = wanted.map((_, i) => join(folder, `${String(i + 1).padStart(3, '0')}.jpg`)).filter((file) => existsSync(file));
    sheets.push(await sheetOf(browser, folder, files, wanted, timeline, fps, width, height, `${title} · from ${seconds(t)} · ${files.length} frames, every ${every === 1 ? 'frame' : `${every}th frame`} at ${fps} fps`, t));
  }
  return { given, title, others, width, height, fps, duration, frames: timeline.length, out, video, timeline, shots, events, overview, sheets };
}

const avg = (timeline: readonly FilmFrame[], from: number, to: number, key: 'luma' | 'chroma' | 'motion'): number => {
  const part = timeline.slice(from, to + 1);
  return part.length === 0 ? 0 : Math.round(part.reduce((sum, f) => sum + f[key], 0) / part.length);
};

async function sheetOf(browser: Browser, folder: string, files: string[], numbers: number[], timeline: readonly FilmFrame[], fps: number, width: number, height: number, heading: string, at: number, name = 'sheet'): Promise<Sheet> {
  const scale = width / 320;
  const greys = greyFrames(files, 320, Math.round(320 / (width / height)));
  const h = Math.round(320 / (width / height));
  const first = numbers[0] ?? 0;
  const frames = files.map((file, i) => {
    const n = numbers[i]!;
    const f = timeline[n] ?? { n, t: n / fps, luma: 0, chroma: 0, motion: 0, changed: 0 };
    const shift = i === 0 || numbers[i]! - numbers[i - 1]! !== 1 ? null : shiftOf(greys[i - 1]!, greys[i]!, 320, h, scale);
    return { n, t: f.t, file, motion: f.motion, luma: f.luma, shift };
  });
  const arrow = (s: [number, number] | null): string => (s === null ? 'moved ?' : s[0] === 0 && s[1] === 0 ? 'moved 0' : `moved ${s[0] > 0 ? '→' : s[0] < 0 ? '←' : ''}${Math.abs(s[0]) || ''}${s[1] > 0 ? ' ↓' : s[1] < 0 ? ' ↑' : ''}${Math.abs(s[1]) || ''} px`);
  const cells = frames.map((f) => ({ file: f.file, lines: [`#${f.n} · ${f.t.toFixed(3)} s · +${Math.round(((f.n - first) * 1000) / fps)} ms`, `change ${f.motion} · luma ${f.luma} · ${arrow(f.shift)}`] }));
  const columns = files.length <= 12 ? 4 : files.length <= 30 ? 6 : 8;
  const cellWidth = columns === 4 ? 480 : columns === 6 ? 400 : 320;
  const path = await drawSheet(browser, folder, name, cells, columns, cellWidth, width / height, heading);
  return { at, path, frames };
}

/** A folder of frames, `fps` a second: measured like a film and laid out on one sheet. */
async function framesFolder(folder: string, browser: Browser, opts: FilmOptions): Promise<Film> {
  // The sheets this writes beside the frames are not frames.
  const pictures = readdirSync(folder).filter((name) => /\.(png|jpe?g)$/i.test(name) && !name.startsWith('sheet')).sort();
  if (pictures.length === 0) throw new FilmError(`${folder} holds no frames (pictures named in the order they were taken)`);
  const fps = opts.fps ?? 60;
  // The frames are read by number from links made for them in a folder of their own: a pattern over the folder
  // would take any picture lying there (a sheet of an earlier run), and a folder named with [ or { breaks one.
  const numbered = mkdtempSync(join(tmpdir(), 'sz-frames-'));
  pictures.forEach((name, i) => symlinkSync(join(folder, name), join(numbered, `${String(i).padStart(6, '0')}${extname(name).toLowerCase()}`)));
  const ext = extname(pictures[0]!).toLowerCase();
  if (pictures.some((name) => extname(name).toLowerCase() !== ext)) throw new FilmError(`${folder} holds frames of more than one kind (${ext} and others): one kind, named in the order they were taken`);
  const timeline = await measure(['-framerate', String(fps), '-i', join(numbered, `%06d${ext}`)], fps).finally(() => rmSync(numbered, { recursive: true, force: true }));
  const { width, height } = probe(join(folder, pictures[0]!));
  writeFileSync(join(folder, 'timeline.json'), JSON.stringify(timeline));
  const events = eventsOf(timeline, fps);
  // The whole folder on one sheet of thirty frames at most, a frame every so often; from a second (`at`), the
  // frames in order. (A sheet of 121 frames of a prototype's battle was too small to read a figure on.)
  const sheets: Sheet[] = [];
  const cut = async (from: number, step: number, count: number, at: number, heading: string): Promise<void> => {
    const shown = Array.from({ length: count }, (_, i) => from + i * step).filter((i) => i < pictures.length);
    sheets.push(await sheetOf(browser, folder, shown.map((i) => join(folder, pictures[i]!)), shown, timeline, fps, width, height, heading, at, at === 0 && from === 0 && step > 1 ? 'sheet' : `sheet-${at.toFixed(2)}`));
  };
  const length = `${pictures.length} frames at ${fps} fps (${Math.round((pictures.length * 1000) / fps)} ms)`;
  if ((opts.at ?? []).length === 0) {
    const step = Math.max(1, Math.floor(opts.every ?? Math.ceil(pictures.length / 30)));
    await cut(0, step, Math.min(opts.frames ?? 30, Math.ceil(pictures.length / step)), 0, `${basename(folder)} · ${length} · ${step === 1 ? 'every frame' : `every ${step}th frame (${Math.round((step * 1000) / fps)} ms apart)`}`);
  }
  for (const at of opts.at ?? []) {
    const from = Math.round(at * fps);
    if (from >= pictures.length) throw new FilmError(`--at ${at}: the frames last ${seconds(pictures.length / fps)}`);
    const step = Math.max(1, Math.floor(opts.every ?? 1));
    await cut(from, step, opts.frames ?? 24, at, `${basename(folder)} · from ${seconds(at)} · ${step === 1 ? 'every frame' : `every ${step}th frame`} at ${fps} fps`);
  }
  return { given: folder, title: basename(folder), others: [], width, height, fps, duration: pictures.length / fps, frames: pictures.length, out: folder, video: null, timeline, shots: shotsOf(timeline, events), events, overview: null, sheets };
}

/** What a film or a folder of frames measured, for whoever reads the command's answer. */
export function renderFilm(film: Film): string {
  const quart = (key: 'luma' | 'chroma'): string => {
    const values = film.timeline.map((f) => f[key]).sort((a, b) => a - b);
    const at = (p: number): number => Math.round(values[Math.min(values.length - 1, Math.floor(p * values.length))] ?? 0);
    return `${at(0.5)} (middle half ${at(0.25)}–${at(0.75)})`;
  };
  const moving = film.timeline.filter((f) => f.n > 0);
  const still = moving.filter((f) => f.motion < 0.5).length;
  const lines = [
    `${film.title}: ${film.width}x${film.height}, ${film.fps} fps, ${seconds(film.duration)}, ${film.frames} frames${film.video ? ` (${film.given})` : ''}`,
    film.others.length > 0 ? `other films of this game: ${film.others.join(', ')}` : '',
    `kept in ${film.out}`,
    `brightness ${quart('luma')} and colour ${quart('chroma')} of 255; ${Math.round((still / Math.max(1, moving.length)) * 100)}% of frames hardly change from the one before`,
    film.overview ? `the whole film, a frame a shot: ${film.overview} (${film.shots.length} shots)` : '',
  ];
  const listed = film.events.filter((e) => e.kind !== 'cut');
  if (listed.length > 0) lines.push(`where to look (${listed.length}; cuts are on the shots sheet):`, ...listed.slice(0, 40).map((e) => `  ${e.kind} at ${seconds(e.t)} (frame ${e.n}): ${e.said}`), listed.length > 40 ? `  … ${listed.length - 40} more in the timeline` : '');
  for (const sheet of film.sheets) {
    lines.push(`sheet${film.video ? ` from ${seconds(sheet.at)}` : ''}: ${sheet.path}`);
    for (const f of sheet.frames) lines.push(`  #${f.n} ${f.t.toFixed(3)} s  change ${f.motion}  luma ${f.luma}${f.shift ? `  picture moved ${f.shift[0]},${f.shift[1]} px` : f.shift === null && f !== sheet.frames[0] ? '  picture moved ?' : ''}`);
  }
  if (film.video && film.sheets.length === 0) lines.push(`next: the frames of a moment in order, --at <seconds> (for example where a "drop" or a "flash" is listed)`);
  return lines.filter(Boolean).join('\n');
}
