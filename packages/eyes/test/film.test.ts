// 2026-12-01: asked for a game "in the style of SANABI", a designer looked at five stills of 600 by 338 from the
// store page and drew a harbour at sunset with an app's bar over it and a panel of cards under it, its figures a
// fifth of the screen tall and its camera still. The owner: "다시 돌려봤고 아직도 별로예요. 실제 게임 레퍼런스를
// 프레임단위로 확인해보는게 필요하겠어요". A game's film is read frame by frame here, and a prototype is filmed the
// same way, so that the two are read with one ruler.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { type FilmFrame, eventsOf, shotsOf } from '../src/film.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const eyes = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 240_000 });
const noFfmpeg = spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg is not on this machine' : null;
const cannotLook = (run: { status: number | null; stderr: string }): string | null => {
  if (run.status === 3) return "the session's command sandbox stopped the browser: run the suite outside it";
  if (/Chromium distribution 'chrome' is not found|Executable doesn't exist/.test(run.stderr)) return 'no Chrome on this machine';
  return null;
};

/** A timeline of `n` frames at 60 a second, each moving `motion`, with what `change` says changed. */
const timeline = (n: number, motion: number, change: (f: FilmFrame) => Partial<FilmFrame> = () => ({})): FilmFrame[] =>
  Array.from({ length: n }, (_, i) => {
    const f: FilmFrame = { n: i, t: Math.round((i / 60) * 1000) / 1000, luma: 40, chroma: 20, motion: i === 0 ? 0 : motion, changed: 0.05 };
    return { ...f, ...change(f) };
  });

test('a flash, a cut and a drop in movement are told apart by the frames\' figures alone', () => {
  const frames = timeline(120, 6, (f) =>
    f.n === 30 || f.n === 31 ? { luma: 200, motion: 80, changed: 1 } // a flash: two frames bright, then as before
      : f.n >= 60 && f.n < 66 ? { motion: 0.3 } // six frames held after moving
      : f.n === 90 ? { motion: 60, changed: 0.9 } // a cut
      : f.n === 100 ? { motion: 45, changed: 0.2 } // something big jumping across: not a cut
      : {});
  const events = eventsOf(frames, 60);
  assert.deepEqual(events.map((e) => [e.kind, e.n, e.frames, e.ms]), [['flash', 30, 2, 33], ['drop', 60, 6, 100], ['cut', 90, 1, 17]]);
  assert.match(events[0]!.said, /^brightness up 160 for 2 frames \(33 ms\)$/);
  assert.match(events[1]!.said, /^movement falls to under a fifth for 6 frames \(100 ms\) after moving \(6\.0\), then comes back$/);
  assert.match(events[2]!.said, /^90% of the picture changes at once$/);
  assert.deepEqual(shotsOf(frames, events).map((s) => [s.from, s.to]), [[0, 89], [90, 119]]);

  // A run of big changes (a strobe) is one cut; frames after a flash are not a drop; a film standing still has none.
  const strobe = eventsOf(timeline(60, 4, (f) => (f.n >= 20 && f.n <= 30 && f.n % 2 === 0 ? { motion: 70, changed: 0.8 } : {})), 60);
  assert.deepEqual(strobe.filter((e) => e.kind === 'cut').map((e) => e.n), [20]);
  assert.deepEqual(eventsOf(timeline(60, 0.1), 60), []);

  // A picture made at 24 a second inside a film of 60 repeats frames three, two, three, two: repeats are its pace,
  // not drops (two seconds of it had listed 22 drops). A hold of three still frames among them is still a hold.
  const pulldown = timeline(120, 5, (f) => ([1, 2, 4].includes(f.n % 5) ? {} : { motion: 0 }));
  assert.deepEqual(eventsOf(pulldown, 60).filter((e) => e.kind === 'drop'), []);
  const held = timeline(120, 5, (f) => (f.n >= 60 && f.n < 66 ? { motion: 0 } : [1, 2, 4].includes(f.n % 5) ? {} : { motion: 0 }));
  assert.deepEqual(eventsOf(held, 60).filter((e) => e.kind === 'drop').map((e) => [e.n, e.frames]), [[60, 6]]);
});

test('sz-eyes film reads a film: every frame measured, the shots on one sheet, and a moment cut frame by frame', { skip: noFfmpeg ?? false }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sz-film-'));
  const video = join(dir, 'test.mp4');
  // Two seconds at 60 a second: a white square moving right, a flash of the whole picture at 0.5 s for two frames,
  // the square held still from 1.0 s to 1.1 s, and the picture turned grey at 1.5 s.
  const made = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=320x180:r=60:d=2', '-f', 'lavfi', '-i', 'color=c=white:s=80x80:r=60:d=2', '-filter_complex',
    "[0][1]overlay=x='if(between(t\\,1.0\\,1.1)\\,120\\,mod(t*300\\,240))':y=50,drawbox=enable='between(t\\,0.5\\,0.53)':x=0:y=0:w=iw:h=ih:color=white:t=fill,drawbox=enable='gte(t\\,1.5)':x=0:y=0:w=iw:h=ih:color=gray:t=fill",
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '60', video]);
  assert.equal(made.status, 0, String(made.stderr));
  const out = join(dir, 'film');
  const read = eyes('film', video, '--out', out, '--at', '0.9', '--frames', '12');
  const why = cannotLook(read);
  if (why) return t.skip(why);
  assert.equal(read.status, 0, read.stderr);
  assert.match(read.stdout, /^test\.mp4: 320x180, 60 fps, 2\.00 s, 120 frames/);
  assert.match(read.stdout, /\n {2}flash at 0\.50 s \(frame 30\): brightness up \d+ for 2 frames \(33 ms\)\n/);
  assert.match(read.stdout, /\n {2}drop at 1\.02 s \(frame 61\): movement falls to under a fifth for 6 frames \(100 ms\)/);
  assert.equal(JSON.parse(readFileSync(join(out, 'timeline.json'), 'utf8')).length, 120);
  assert.ok(existsSync(join(out, 'overview.png')));
  // The moment from 0.9 s: twelve frames in order, the square moving right by about five pixels a frame.
  const sheet = read.stdout.split('\nsheet from 0.90 s: ')[1]!;
  assert.ok(existsSync(sheet.split('\n')[0]!));
  const lines = sheet.split('\n').slice(1).filter((line) => line.startsWith('  #'));
  assert.equal(lines.length, 12);
  assert.match(lines[0]!, /^ {2}#54 0\.900 s {2}change [\d.]+ {2}luma [\d.]+$/);
  assert.match(lines[1]!, /^ {2}#55 0\.917 s .* picture moved [56],0 px$/);
  assert.equal(readdirSync(join(out, 'at-0.90')).filter((name) => name.endsWith('.jpg')).length, 12);
  // A moment past the last frame is said to be so, also at the film's very end: an empty choice of frames would
  // have been every frame of it (found by the review in a new conversation, 2026-12-01).
  for (const at of ['9', '2']) {
    const late = eyes('film', video, '--out', out, '--at', at);
    assert.equal(late.status, 1, at);
    assert.match(late.stderr, new RegExp(`--at ${at}: the film is 2\\.00 s long, and its last frame is at 1\\.98 s`), at);
  }
  // A folder of frames is read by the frames' own names: a sheet lying there is not a frame, and a folder named
  // with brackets is read all the same.
  const frames = join(dir, 'frames [a]');
  spawnSync('mkdir', ['-p', frames]);
  const cutFrames = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-frames:v', '30', join(frames, '%04d.png')]);
  assert.equal(cutFrames.status, 0, String(cutFrames.stderr));
  writeFileSync(join(frames, 'sheet-old.png'), readFileSync(join(frames, '0001.png')));
  const folder = eyes('film', frames, '--fps', '60');
  assert.equal(folder.status, 0, folder.stderr);
  assert.match(folder.stdout, /^frames \[a\]: 320x180, 60 fps, 0\.50 s, 30 frames/);
  assert.equal(JSON.parse(readFileSync(join(frames, 'timeline.json'), 'utf8')).length, 30);
});

test('a page with its time held is filmed a frame at a time, CSS animations too, the same every time', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sz-film-page-'));
  const page = join(dir, 'game.html');
  // A square moved by the page's own frames, and a bar moved only by a CSS animation.
  // A square moved by the page's own frames and a bar moved only by a CSS animation, each about 32 px a frame: the
  // frames are measured on a copy a ninth of the size, as a game's film is.
  writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#000;overflow:hidden}#box{position:absolute;top:40px;width:360px;height:300px;background:#fff}
#bar{position:absolute;top:420px;left:0;width:360px;height:300px;background:#f80;animation:slide .5s linear infinite}@keyframes slide{to{transform:translateX(960px)}}</style>
<div id="box"></div><div id="bar"></div><script>const box=document.getElementById('box');function frame(now){box.style.left=(now*2%960)+'px';requestAnimationFrame(frame)}requestAnimationFrame(frame)</script>`);
  const film = (out: string, ...more: string[]) => eyes('web', 'do', `file://${page}`, '--size', 'desktop', '--out', out, '--name', 'g', ...more, '--step', 'film:move=200', '--json');
  const once = film(join(dir, 'a'), '--clock');
  const why = cannotLook(once);
  if (why) return t.skip(why);
  assert.equal(once.status, 0, once.stderr + once.stdout);
  const walked = JSON.parse(once.stdout) as { passed: boolean; reads: Record<string, { frames: number; sheet: string; meanChange: number; stillFrames: number }> };
  assert.equal(walked.passed, true);
  const summary = walked.reads['film:move']!;
  assert.equal(summary.frames, 13, 'twelve frames of 200 ms at 60 a second, and the one it starts on');
  assert.ok(existsSync(summary.sheet));
  assert.equal(summary.stillFrames, 0, 'with time held, every frame moved: the page\'s clock and its CSS animation went on a frame at a time');
  const folder = join(dir, 'a', 'g-film-move');
  assert.equal(readdirSync(folder).filter((name) => /^\d{4}\.png$/.test(name)).length, 13);
  // Filmed again, the same frames measure the same.
  const twice = film(join(dir, 'b'), '--clock');
  assert.equal(twice.status, 0, twice.stderr);
  const figures = (d: string) => (JSON.parse(readFileSync(join(d, 'g-film-move', 'timeline.json'), 'utf8')) as FilmFrame[]).map((f) => [f.motion, f.luma]);
  assert.deepEqual(figures(join(dir, 'b')), figures(join(dir, 'a')));
  // A page moved only by a CSS animation is moved by the film, and its animation runs again when the film is done.
  const css = join(dir, 'css.html');
  writeFileSync(css, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#000;overflow:hidden}#bar{position:absolute;top:300px;left:0;width:360px;height:300px;background:#f80;animation:slide .5s linear infinite}@keyframes slide{to{transform:translateX(960px)}}</style><div id="bar"></div>`);
  const cssFilm = eyes('web', 'do', `file://${css}`, '--size', 'desktop', '--clock', '--out', join(dir, 'd'), '--name', 'c', '--step', 'film:move=200', '--step', 'read:after=document.getAnimations()[0].playState', '--json');
  assert.equal(cssFilm.status, 0, cssFilm.stderr + cssFilm.stdout);
  const cssWalk = JSON.parse(cssFilm.stdout) as { reads: Record<string, { stillFrames: number; frames: number }> & { after: string } };
  assert.equal(cssWalk.reads['film:move']!.stillFrames, 0, 'every frame moved, though only a CSS animation moves on that page');
  assert.equal(cssWalk.reads.after, 'running');
  // With time running, a film is of wherever the machine happened to be: refused.
  const running = film(join(dir, 'c'));
  assert.equal(running.status, 1);
  assert.match(JSON.parse(running.stdout).steps[0].why, /^film: needs the page's time held \(--clock\)/);
});
