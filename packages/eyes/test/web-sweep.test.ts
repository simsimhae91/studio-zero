// `sz-eyes web sweep`: every screen of a page measured in one go, in one browser, and everything it finds said
// at once. Agents measured screen after screen with one `web look` each, a browser started every time, and ran
// out of time before the last; and "nothing is cut off on any screen" was shown false again and again because
// each look tried one more place.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { defaultThemeFindings, planScreens, renderSweep, repeats, sameView, screensFrom, type Sweep, type View } from '../src/sweep.ts';
import { oklabOf } from '../src/web.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '../src/cli.ts');

// Six screens shown by hash, one at a time: HM-02 has text cut off, HM-03 a button under 44px, the rest hold.
// A hash the page does not know shows the first screen, as a router does. HM-02's words come from the server
// 700 ms after it is shown, as a screen's data does: a sweep that measured it before it settled would find it holds.
const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Screens</title>
<style>
body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#111;background:#fff}
section{display:none;padding:24px;min-height:320px}
section.on{display:block}
button{min-width:44px;min-height:44px;font:inherit;color:#111;background:#fff;border:1px solid #111;padding:8px 16px}
.cut{width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tiny{width:30px;height:30px;min-width:0;min-height:0;padding:0}
</style></head><body>
<section data-screen="HM-01"><h1>Home</h1><p>Welcome back.</p><button>Start</button></section>
<section data-screen="HM-02"><h1>Notes</h1><p class="cut" id="note">…</p></section>
<section data-screen="HM-03"><h1>Settings</h1><p>Close the panel.</p><button class="tiny">x</button></section>
<section data-screen="HM-04"><h1>Friends</h1><p>Nobody yet.</p><button>Invite</button></section>
<section data-screen="HM-05"><h1>Shop</h1><p>Nothing for sale today.</p></section>
<section data-screen="HM-06"><h1>Profile</h1><p>Your name goes here.</p><button>Edit</button></section>
<script>
function show(){const id=decodeURIComponent(location.hash.slice(1));const all=[...document.querySelectorAll('section')];const hit=all.find((s)=>s.dataset.screen===id)??all[0];for(const s of all)s.classList.toggle('on',s===hit);
if(hit.dataset.screen==='HM-02'){const note=document.getElementById('note');note.textContent='…';fetch('/note').then((r)=>r.text()).then((t)=>{note.textContent=t})}}
addEventListener('hashchange',show);show();
</script></body></html>`;

const ABOUT = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>About</title>
<style>body{margin:0;padding:24px;min-height:320px;font:16px/1.5 system-ui,sans-serif;color:#111;background:#fff}</style></head>
<body><h1>About</h1><p>A small page that holds at every size.</p></body></html>`;

// A prototype as the design stage draws one, made the way the ones on the owner's disk are. It opens on an overview
// (every screen as a sheet) and shows that overview again at a hash it has no screen for. The overview is never the
// same picture twice: a dot on it pulses and a figure in one sheet ticks, as something moves on 19 of the 25 real
// prototypes a sweep was tried on (2026-11-29). It has the words of a small real one, a couple of dozen. A screen takes a state after `~`, and a state nobody drew shows the screen as it is.
// The theme comes from `?t=`, and the page writes the one it shows back into its address. PT-01 has a surface of
// its own (a splash in the brand's colour); the others stand on the theme's background.
const prototype = (first: 'plain' | 'cream' | 'paper'): string => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Prototype</title>
<style>
:root{--bg:#fff}
:root[data-theme="cream"]{--bg:oklch(0.962 0.009 85)}
:root[data-theme="paper"]{--bg:linear-gradient(#FBF6EC,#F3EAD8)}
body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#111;background:var(--bg)}
section,#overview{display:none;padding:24px;min-height:320px}
section.on,#overview.on{display:block}
#PT-01{min-height:100vh;box-sizing:border-box;background:#3b2bd6;color:#fff}
button{min-width:44px;min-height:44px;font:inherit;color:#111;background:#fff;border:1px solid #111;padding:8px 16px}
.sheet{border:1px solid #111;padding:12px;margin:12px 0}
.dot{width:16px;height:16px;border-radius:8px;background:#3b2bd6;animation:pulse .4s linear infinite alternate}
@keyframes pulse{from{opacity:.2;transform:scale(.6)}to{opacity:1;transform:scale(1.4)}}
</style></head><body>
<div id="overview"><h1>Every screen of the product</h1><p>Press a sheet to open it large.</p><div class="dot"></div>
<p>Themes</p><p>Plain</p><p>Cream</p><p>Press one and every screen follows.</p>
<div class="sheet"><h2>Welcome</h2><p>A splash in the brand colour.</p><p>Start here today.</p><p>Begin</p></div>
<div class="sheet"><h2>Entries</h2><p>Three entries this week.</p><p>Steps so far <span id="tick">0</span></p><p>Add one</p></div>
<div class="sheet"><h2>Settings</h2><p>Reminders are on.</p><p>Change the hour.</p><p>Quiet after ten at night.</p></div>
<div class="sheet"><h2>Parts</h2><p>The row at its longest name.</p><p>The card at its largest figure.</p><p>Two long names side by side.</p></div></div>
<section id="PT-01"><h1>Welcome</h1><p>Start here today.</p><button>Begin</button></section>
<section id="PT-02"><h1>Entries</h1><p>Three entries this week.</p><button>Add one</button></section>
<section id="PT-03"><h1>Settings</h1><p>Reminders are on.</p><button>Change the hour</button></section>
<script>
const theme=new URLSearchParams(location.search).get('t')||'${first}';document.documentElement.dataset.theme=theme;
history.replaceState(null,'',location.pathname+'?t='+theme+location.hash);
let n=0;setInterval(()=>{document.getElementById('tick').textContent=String(++n)},60);
function show(){const id=decodeURIComponent(location.hash.slice(1)).split('~')[0];const hit=id?document.getElementById(id):null;const screen=hit&&hit.tagName==='SECTION'?hit:null;
for(const s of document.querySelectorAll('section'))s.classList.toggle('on',s===screen);document.getElementById('overview').classList.toggle('on',!screen);window.scrollTo(0,0)}
addEventListener('hashchange',show);show();
</script></body></html>`;

let url = '';
let pageLoads = 0;
const server = createServer((req, res) => {
  const send = (r: ServerResponse, status: number, body: string): void => void r.writeHead(status, { 'content-type': 'text/html; charset=utf-8' }).end(body);
  const path = new URL(req.url ?? '/', 'http://here').pathname;
  if (path === '/') {
    pageLoads++;
    send(res, 200, PAGE);
  } else if (path === '/about') send(res, 200, ABOUT);
  else if (path === '/prototype') send(res, 200, prototype('plain'));
  else if (path === '/tinted') send(res, 200, prototype('cream'));
  else if (path === '/gradient') send(res, 200, prototype('paper'));
  else if (path === '/note') setTimeout(() => send(res, 200, 'This sentence is far too long to fit inside its narrow box'), 700);
  else send(res, 404, '<!doctype html><title>Not found</title><h1>Not found</h1>');
});
const folders: string[] = [];
const folder = (): string => {
  const made = mkdtempSync(join(tmpdir(), 'eyes-sweep-'));
  folders.push(made);
  return made;
};

before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/`;
});
after(() => {
  server.close();
  for (const made of folders) rmSync(made, { recursive: true, force: true });
});

/** The command line in a process of its own, not waited on: the test's own server has to keep answering it. */
const sweep = (...args: string[]): Promise<{ code: number | null; out: string; err: string }> =>
  new Promise((done, fail) => {
    const child = spawn(process.execPath, [CLI, 'web', 'sweep', ...args]);
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (out += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (err += chunk));
    child.on('error', fail);
    child.on('close', (code) => done({ code, out, err }));
  });

/** Why no browser could be started for this test, when none could: it is skipped, and says so. */
function cannotLook(run: { code: number | null; err: string }): string | null {
  if (run.code === 3) return "the session's command sandbox stopped the browser: run the suite outside it";
  if (/Chromium distribution 'chrome' is not found|Executable doesn't exist/.test(run.err)) return 'no Chrome on this machine';
  return null;
}

/** The screens' names as the text gives them, in order: each block opens with the name and the address. */
const namesIn = (text: string): string[] => [...text.matchAll(/^(\S+) {2}(?:http|file):\S+$/gm)].map((m) => m[1]!);

/** Each screen's block of text, by name. */
function blocks(text: string): Map<string, string> {
  const found = new Map<string, string>();
  const parts = text.split(/^(?=\S+ {2}(?:http|file):\S+$)/m).slice(1);
  for (const part of parts) found.set(part.split(' ')[0]!, part.split(/\n\n/)[0]!);
  return found;
}

const lastLine = (text: string): string => text.trimEnd().split('\n').at(-1)!;

test('every screen given is measured in one go, in the order given, and each one that does not hold is said with what it found', async (t) => {
  const out = folder();
  const loadsBefore = pageLoads;
  const run = await sweep(url, '--hash', 'HM-01', '--hash', 'HM-02', '--hash', 'HM-03', '--hash', 'HM-04', '--hash', 'HM-05', '--hash', 'HM-06', '--path', '/about', '--path', '/missing', '--out', out);
  const why = cannotLook(run);
  if (why) return t.skip(why);
  assert.equal(run.code, 1, `${run.out}\n${run.err}`);
  assert.deepEqual(namesIn(run.out), ['HM-01', 'HM-02', 'HM-03', 'HM-04', 'HM-05', 'HM-06', 'about', 'missing'], run.out);

  const by = blocks(run.out);
  for (const name of ['HM-01', 'HM-04', 'HM-05', 'HM-06', 'about']) assert.match(by.get(name)!, /nothing above minor/, `${name}:\n${by.get(name)}`);
  assert.match(by.get('HM-02')!, /^ {2}- (major|blocker) responsive\/clipped-text: /m, by.get('HM-02'));
  assert.doesNotMatch(by.get('HM-02')!, /touch\/target-size/);
  assert.match(by.get('HM-03')!, /^ {2}- (major|blocker) touch\/target-size: /m, by.get('HM-03'));
  assert.doesNotMatch(by.get('HM-03')!, /clipped-text/);
  assert.match(by.get('missing')!, /could not be opened[^\n]*404/, by.get('missing'));

  // A picture of every screen that opened, named by its hash or its path; none of one that did not.
  const pictures = readdirSync(out).sort();
  assert.deepEqual(pictures, ['HM-01-phone.png', 'HM-02-phone.png', 'HM-03-phone.png', 'HM-04-phone.png', 'HM-05-phone.png', 'HM-06-phone.png', 'about-phone.png']);

  // One summary line: how many screens, how many hold, how many findings in all, and which do not hold.
  const findings = run.out.split('\n').filter((line) => /^ {2}- (blocker|major) /.test(line)).length;
  assert.equal(findings, 2, run.out);
  assert.match(lastLine(run.out), new RegExp(`^8 screens, 5 hold, ${findings} findings above minor in all; not holding: HM-02, HM-03, missing\\b`), lastLine(run.out));

  // Six screens of one page are one load of it: a hash is changed on the page that is open, not reloaded.
  assert.equal(pageLoads - loadsBefore, 1, 'the page was loaded once for its six hash screens');
});

test('a sweep in which every screen holds exits 0, and a hash that shows nothing different is no error', async (t) => {
  const out = folder();
  const run = await sweep(url, '--hash', 'HM-01', '--hash', 'HM-04', '--hash', 'nowhere', '--path', '/about', '--size', 'desktop', '--out', out);
  const why = cannotLook(run);
  if (why) return t.skip(why);
  assert.equal(run.code, 0, `${run.out}\n${run.err}`);
  assert.deepEqual(namesIn(run.out), ['HM-01', 'HM-04', 'nowhere', 'about']);
  assert.match(lastLine(run.out), /^4 screens, 4 hold, 0 findings above minor in all; 1 screen repeats another picture; every screen holds/);
  assert.doesNotMatch(run.out, /could not be opened/);
  // What it repeats is said, and not judged: of a page that is not a prototype, two addresses may well be one screen.
  assert.match(blocks(run.out).get('nowhere')!, /^ {2}the same picture as HM-01\n {2}nothing above minor/m);
  assert.doesNotMatch(run.out, /not shown alone/);
  assert.deepEqual(readdirSync(out).sort(), ['HM-01-desktop.png', 'HM-04-desktop.png', 'about-desktop.png', 'nowhere-desktop.png']);
});

test('screens come from a file as well, a line each, mixed with the ones given on the command line, in the order given', async (t) => {
  const out = folder();
  const list = join(out, 'screens.txt');
  writeFileSync(list, `#HM-02\n\n/about\n  #HM-01  \n/missing\n${url}#HM-05\n`);
  const run = await sweep(url, '--hash', 'HM-06', '--from', list, '--path', '/about', '--out', join(out, 'pictures'));
  const why = cannotLook(run);
  if (why) return t.skip(why);
  assert.equal(run.code, 1, `${run.out}\n${run.err}`);
  assert.deepEqual(namesIn(run.out), ['HM-06', 'HM-02', 'about', 'HM-01', 'missing', 'HM-05', 'about-2']);
  const by = blocks(run.out);
  assert.match(by.get('HM-02')!, /responsive\/clipped-text/);
  assert.match(by.get('missing')!, /could not be opened/);
  for (const name of ['HM-06', 'about', 'HM-01', 'HM-05', 'about-2']) assert.match(by.get(name)!, /nothing above minor/, name);
  assert.match(lastLine(run.out), /^7 screens, 5 hold, 1 finding above minor in all; not holding: HM-02, missing\b/);
  assert.ok(existsSync(join(out, 'pictures', 'about-2-phone.png')), 'a name given twice is kept apart, not written over');
});

test('--json gives the same as an object: for each screen its name, address, picture and findings', async (t) => {
  const out = folder();
  const run = await sweep(url, '--hash', 'HM-01', '--hash', 'HM-03', '--path', '/missing', '--json', '--out', out);
  const why = cannotLook(run);
  if (why) return t.skip(why);
  assert.equal(run.code, 1, `${run.out}\n${run.err}`);
  const swept = JSON.parse(run.out) as { screens: { name: string; address: string; picture: string | null; error: string | null; holds: boolean; findings: { rule: string; severity: string }[] }[]; holding: number; findingsAboveMinor: number; notHolding: string[] };
  assert.deepEqual(swept.screens.map((s) => [s.name, s.address, s.holds]), [['HM-01', `${url}#HM-01`, true], ['HM-03', `${url}#HM-03`, false], ['missing', `${url}missing`, false]]);
  assert.equal(swept.screens[0]!.picture, join(out, 'HM-01-phone.png'));
  assert.ok(existsSync(swept.screens[1]!.picture!));
  assert.equal(swept.screens[2]!.picture, null);
  assert.match(swept.screens[2]!.error ?? '', /404/);
  assert.ok(swept.screens[1]!.findings.some((f) => f.rule === 'touch/target-size' && f.severity !== 'minor'), JSON.stringify(swept.screens[1]!.findings));
  assert.ok(swept.screens[0]!.findings.every((f) => f.severity === 'minor'));
  assert.deepEqual([swept.holding, swept.findingsAboveMinor, swept.notHolding], [1, 1, ['HM-03', 'missing']]);
});

// 2026-11-29: a screen left out of a prototype shows its overview, on which nothing is cut off, and the sweep counted
// it as holding. Telling the pictures apart was left to an agent, by `shasum`, and a picture of an overview is not
// the same twice.
test('a screen a prototype does not have is caught by the sweep itself, though its overview is never the same picture twice', async (t) => {
  const out = folder();
  const run = await sweep(`${url}prototype`, '--hash', 'PT-01', '--hash', 'PT-02', '--hash', 'PT-09', '--hash', 'PT-03', '--prototype', '--json', '--out', out);
  const why = cannotLook(run);
  if (why) return t.skip(why);
  assert.equal(run.code, 1, `${run.out}\n${run.err}`);
  const swept = JSON.parse(run.out) as Sweep;
  assert.deepEqual(swept.same, [{ screen: 'PT-09', of: '(overview)' }]);
  assert.deepEqual(swept.screens.map((s) => [s.name, s.holds]), [['PT-01', true], ['PT-02', true], ['PT-09', false], ['PT-03', true]]);
  assert.deepEqual(swept.screens.find((s) => s.name === 'PT-09')!.findings.filter((f) => f.severity !== 'minor'), [], 'nothing measured is wrong with an overview: only that it is one');
  assert.deepEqual([swept.holding, swept.notHolding], [3, ['PT-09']]);
  const text = renderSweep(swept);
  assert.match(blocks(text).get('PT-09')!, /^ {2}shows what the page shows where it has no screen \(its overview\): not shown alone at this address\n {2}nothing above minor/m);
  assert.match(lastLine(text), /^4 screens, 3 hold, 0 findings above minor in all; 1 screen repeats another picture; not holding: PT-09\b/);
  // The overview's own picture is not kept among the screens' pictures.
  assert.deepEqual(readdirSync(out).sort(), ['PT-01-phone.png', 'PT-02-phone.png', 'PT-03-phone.png', 'PT-09-phone.png']);

  // The overview itself is measured as the address with no hash, and repeats nothing, though a screen left out
  // was measured before it.
  const over = await sweep(`${url}prototype`, '--hash', 'PT-09', '--path', '/prototype', '--prototype', '--json', '--out', folder());
  assert.deepEqual((JSON.parse(over.out) as Sweep).screens.map((s) => [s.name, s.same]), [['PT-09', '(overview)'], ['prototype', null]]);

  // Without the word that it is a prototype the sweep knows nothing of an overview: the screen holds, as it did.
  const plain = await sweep(`${url}prototype`, '--hash', 'PT-01', '--hash', 'PT-09', '--out', folder());
  assert.equal(plain.code, 0, `${plain.out}\n${plain.err}`);
  assert.doesNotMatch(plain.out, /overview|as a prototype/);
});

test('a drawing whose address shows the screen it is a state of repeats that screen, and does not hold in a prototype', async (t) => {
  const run = await sweep(`${url}prototype`, '--hash', 'PT-02', '--hash', 'PT-02~long', '--prototype', '--out', folder());
  const why = cannotLook(run);
  if (why) return t.skip(why);
  assert.equal(run.code, 1, `${run.out}\n${run.err}`);
  assert.match(blocks(run.out).get('PT-02-long')!, /^ {2}the same picture as PT-02: one of the two is not drawn at its own address$/m);
  assert.match(blocks(run.out).get('PT-02')!, /nothing above minor/);
  assert.match(lastLine(run.out), /; 1 screen repeats another picture; not holding: PT-02-long\b/);
});

// 2026-11-27: the owner called cream and paper backgrounds what a machine draws, and the rule written that day (the
// default theme's background is white or a neutral grey, a tint is a theme to press) was held by nothing but words.
test('a prototype whose default theme has a tinted background does not hold, whichever theme is swept, and a tint that is only a theme to press is not judged', async (t) => {
  const tinted = await sweep(`${url}tinted`, '--hash', 'PT-01', '--hash', 'PT-02', '--hash', 'PT-03', '--prototype', '--out', folder());
  const why = cannotLook(tinted);
  if (why) return t.skip(why);
  assert.equal(tinted.code, 1, `${tinted.out}\n${tinted.err}`);
  // The colour is written in oklch(), as the design skill asks: read as text it would have been taken for white.
  assert.match(tinted.out.split('\n')[0]!, /measured by the universal bar as a prototype \(default theme's background #F5F2EC \(L 0\.962, C 0\.0086\)\); pictures in /);
  // Said once, on the first screen it is painted behind: PT-01 has a surface of its own.
  assert.match(blocks(tinted.out).get('PT-02')!, /^ {2}- major design\/background-tint: the default theme's background #F5F2EC \(L 0\.962, C 0\.0086\), behind 2 of 3 screens, has a hue of its own/m);
  for (const name of ['PT-01', 'PT-03']) assert.match(blocks(tinted.out).get(name)!, /nothing above minor/, name);
  assert.match(lastLine(tinted.out), /^3 screens, 2 hold, 1 finding above minor in all; not holding: PT-02\b/);

  // Swept in its plain theme, its default is still the tinted one.
  const pressed = await sweep(`${url}tinted?t=plain`, '--hash', 'PT-02', '--hash', 'PT-03', '--prototype', '--out', folder());
  assert.equal(pressed.code, 1, pressed.out);
  assert.match(blocks(pressed.out).get('PT-02')!, /design\/background-tint/);

  // Where the default is white, the cream theme is one the owner may press: swept in it, nothing is said of it.
  const chosen = await sweep(`${url}prototype?t=cream`, '--hash', 'PT-01', '--hash', 'PT-02', '--hash', 'PT-03', '--prototype', '--out', folder());
  assert.equal(chosen.code, 0, `${chosen.out}\n${chosen.err}`);
  assert.match(chosen.out.split('\n')[0]!, /as a prototype \(default theme's background #FFFFFF \(L 1\.000, C 0\.0000\)\)/);
  assert.doesNotMatch(chosen.out, /background-tint/);

  // And where the owner has chosen a theme and their yes is about to be recorded, no background is measured at
  // all: a default they passed over, tinted in a prototype drawn before the rule, does not stand in their way.
  const owners = await sweep(`${url}tinted?t=cream`, '--hash', 'PT-02', '--hash', 'PT-03', '--prototype', '--theme-by', 'owner', '--out', folder());
  assert.equal(owners.code, 0, `${owners.out}\n${owners.err}`);
  assert.match(owners.out.split('\n')[0]!, /measured by the universal bar as a prototype, in a theme its owner chose \(no background is judged\); pictures in /);

  // A game's scene is painted by the game and has no theme: the rule about a default theme is an app's. Told the
  // prototype is of a game, the sweep measures no background, and still says which screens are not there.
  // (2026-12-01: a game for a computer went through the stage that holds a prototype to this rule.)
  const game = await sweep(`${url}tinted`, '--hash', 'PT-02', '--hash', 'PT-03', '--prototype', '--theme-by', 'game', '--out', folder());
  assert.equal(game.code, 0, `${game.out}\n${game.err}`);
  assert.match(game.out.split('\n')[0]!, /measured by the universal bar as the prototype of a game \(its scene is its own: no background is judged\); pictures in /);
  assert.doesNotMatch(game.out, /background-tint/);
  const absent = await sweep(`${url}tinted`, '--hash', 'PT-02', '--hash', 'PT-99', '--prototype', '--theme-by', 'game', '--out', folder());
  assert.equal(absent.code, 1, absent.out);
  assert.match(blocks(absent.out).get('PT-99')!, /shows what the page shows where it has no screen \(its overview\)/);
  const unknown = await sweep(`${url}tinted`, '--hash', 'PT-02', '--prototype', '--theme-by', 'anyone');
  assert.match(unknown.err, /--theme-by is owner, designer or game/);

  // A gradient across the screens has no one colour: the sweep says it could not read the background, and does
  // not take the white under it for an answer.
  const gradient = await sweep(`${url}gradient`, '--hash', 'PT-02', '--hash', 'PT-03', '--prototype', '--out', folder());
  assert.equal(gradient.code, 0, `${gradient.out}\n${gradient.err}`);
  assert.match(gradient.out.split('\n')[0]!, /as a prototype \(default theme's background could not be read: a picture or a gradient is painted across its screens, or none of them opened\); pictures in /);
  const refused = await sweep(`${url}tinted`, '--hash', 'PT-02', '--theme-by', 'owner');
  assert.notEqual(refused.code, 0, refused.out);
  assert.equal(refused.out, '', 'nothing is swept');
  assert.match(refused.err, /--theme-by goes with --prototype/);
});

test('the background rule is measured in OKLab: white and a neutral grey pass, a cream does not, and a dark background may have a hue', () => {
  const near = (value: number, want: number, slack: number): boolean => Math.abs(value - want) <= slack;
  for (const [hex, L, C] of [['#FFFFFF', 1, 0], ['#F7F7F8', 0.9764, 0.00132], ['#FAF7F0', 0.9765, 0.0098], ['#171613', 0.2002, 0.00605]] as const) {
    const lab = oklabOf(hex);
    assert.ok(near(lab.L, L, 0.002) && near(lab.C, C, 0.0006), `${hex}: ${JSON.stringify(lab)}`);
  }
  const of = (hex: string) => defaultThemeFindings({ hex, ...oklabOf(hex), behind: 20, of: 24 });
  const cream = of('#FAF7F0');
  assert.deepEqual(cream.map((f) => [f.rule, f.severity]), [['design/background-tint', 'major']]);
  assert.match(cream[0]!.message, /^the default theme's background #FAF7F0 \(L 0\.977, C 0\.0098\), behind 20 of 24 screens, has a hue of its own/);
  // The greys and the white of the owner's own prototypes pass, the cream and paper ones do not; a night theme is not a tint.
  for (const hex of ['#FFFFFF', '#F7F7F8', '#F6F6F6', '#F6F5F3', '#F2F4F6']) assert.deepEqual(of(hex), [], hex);
  for (const hex of ['#F5F2EC', '#F3F1E8', '#EAE3D5']) assert.equal(of(hex).length, 1, hex);
  for (const hex of ['#171613', '#0A121C', '#19192A', '#0C2229']) assert.deepEqual(of(hex), [], `${hex} is dark`);
  // A colour of the middle is neither a neutral grey nor dark.
  assert.equal(of('#8FB8E8').length, 1);
});

test('an overview is told by its words where its picture moves, and one screen repeats another only by picture and words both', () => {
  const view = (digest: string, ...words: string[]): View => ({ digest, words: new Set(words) });
  const sheets = Array.from({ length: 30 }, (_, n) => `the words of sheet ${n}`);
  const overview = view('a', 'Every screen of the product', ...sheets, 'Steps so far', '41');
  // The same overview a moment later: another picture, and a figure that has ticked on.
  assert.ok(sameView(overview, view('b', 'Every screen of the product', ...sheets, 'Steps so far', '42')));
  assert.ok(sameView(overview, view('a')), 'the same picture is the same view, whatever was read of its words');
  // A screen that is there has its own sheet's words and none of the rest: the nearest a real one came was 0.64.
  assert.ok(!sameView(overview, view('c', ...sheets.slice(0, 20))));
  assert.ok(!sameView(overview, view('c', 'Every screen of the product', ...sheets.slice(0, 22))), 'two thirds of the words is not the overview');
  assert.ok(!sameView(view('a2'), view('b2')), 'two pages with no words are told apart by their pictures alone');

  const list = view('p', 'Friends', 'Minji', 'Jihun');
  assert.ok(repeats(list, view('p', 'Jihun', 'Friends', 'Minji')));
  // At its limits the list's long rows begin under the first screenful: the same picture, and not the same words.
  assert.ok(!repeats(list, view('p', 'Friends', 'Minji', 'Jihun', 'A name of twelve letters')));
  // The same words in another colour, or with something that moves, is another picture: not called a repeat.
  assert.ok(!repeats(list, view('q', 'Friends', 'Minji', 'Jihun')));
});

test('a sweep says in one line which screens repeat another, and of a prototype never counts them as holding', () => {
  const screen = (name: string, same: string | null, holds: boolean): Sweep['screens'][number] => ({ name, address: `file:///p/prototype.html#${name}`, picture: `/tmp/shots/${name}-phone.png`, error: null, same, holds, findings: [] });
  const sweep: Sweep = {
    address: 'file:///p/prototype.html', size: 'phone', scheme: 'light', bar: 'universal', prototype: true, themeBy: 'designer', background: { hex: '#FFFFFF', ...oklabOf('#FFFFFF'), behind: 1, of: 1 }, out: '/tmp/shots', seconds: 3,
    screens: [screen('HM-01', null, true), screen('HM-02', '(overview)', false), screen('HM-01-long', 'HM-01', false)],
    holding: 1, findingsAboveMinor: 0, same: [{ screen: 'HM-02', of: '(overview)' }, { screen: 'HM-01-long', of: 'HM-01' }], notHolding: ['HM-02', 'HM-01-long'],
  };
  const text = renderSweep(sweep);
  assert.match(text.split('\n')[0]!, /^swept file:\/\/\/p\/prototype\.html \[phone, light\], measured by the universal bar as a prototype \(default theme's background #FFFFFF \(L 1\.000, C 0\.0000\)\); pictures in \/tmp\/shots$/);
  assert.match(text, /HM-02 {2}file:\/\/\/p\/prototype\.html#HM-02\n {2}shows what the page shows where it has no screen \(its overview\): not shown alone at this address\n {2}nothing above minor/);
  assert.match(text, /HM-01-long {2}\S+\n {2}the same picture as HM-01: one of the two is not drawn at its own address\n/);
  assert.match(renderSweep({ ...sweep, background: null }).split('\n')[0]!, /as a prototype \(default theme's background could not be read: /);
  assert.match(renderSweep({ ...sweep, themeBy: 'owner', background: null }).split('\n')[0]!, /as a prototype, in a theme its owner chose \(no background is judged\); pictures in /);
  assert.match(renderSweep({ ...sweep, themeBy: 'game', background: null }).split('\n')[0]!, /as the prototype of a game \(its scene is its own: no background is judged\); pictures in /);
  assert.match(lastLine(text), /^3 screens, 1 holds, 0 findings above minor in all; 2 screens repeat another picture; not holding: HM-02, HM-01-long \(3 s\)$/);
  // Of any other page the same thing is said and nothing is made of it.
  const product = renderSweep({ ...sweep, prototype: false, background: null, screens: [screen('a', null, true), screen('b', 'a', true)], holding: 2, same: [{ screen: 'b', of: 'a' }], notHolding: [] });
  assert.match(product, /; pictures in \/tmp\/shots\n/);
  assert.match(product, /\n {2}the same picture as a\n {2}nothing above minor/);
  assert.match(lastLine(product), /^2 screens, 2 hold, 0 findings above minor in all; 1 screen repeats another picture; every screen holds/);
});

test('a file of screens is read a line each, and a line that is none of the three is refused with its number', () => {
  assert.deepEqual(screensFrom('#HM-01\n\n  /battle/3 \nhttp://localhost:5173/x#a\n#/deep/route\n'), [
    { kind: 'hash', id: 'HM-01' },
    { kind: 'path', path: '/battle/3' },
    { kind: 'address', address: 'http://localhost:5173/x#a' },
    { kind: 'hash', id: '/deep/route' },
  ]);
  assert.throws(() => screensFrom('#HM-01\nbattle/3\n'), /line 2/);
  assert.throws(() => screensFrom('# a note\n'), /line 1/);
  assert.deepEqual(
    planScreens('http://localhost:5173/app/#start', [{ kind: 'hash', id: 'HM-01' }, { kind: 'path', path: '/battle/3' }, { kind: 'path', path: '/' }, { kind: 'address', address: 'http://localhost:5173/app/#HM-09' }, { kind: 'hash', id: '/deep/route' }, { kind: 'hash', id: 'HM-01' }]),
    [
      { name: 'HM-01', address: 'http://localhost:5173/app/#HM-01' },
      { name: 'battle-3', address: 'http://localhost:5173/battle/3' },
      { name: 'root', address: 'http://localhost:5173/' },
      { name: 'HM-09', address: 'http://localhost:5173/app/#HM-09' },
      { name: 'deep-route', address: 'http://localhost:5173/app/#/deep/route' },
      { name: 'HM-01-2', address: 'http://localhost:5173/app/#HM-01' },
    ],
  );
});

test('the usage puts the sweep beside web look and says when to use it', () => {
  const help = spawnSync(process.execPath, [CLI, 'help'], { encoding: 'utf8' }).stdout;
  assert.match(help, /web look[\s\S]*sz-eyes web sweep <address> \(--hash <id>\.\.\. \| --path <path>\.\.\. \| --from <file>\)[\s\S]*before saying that no screen is cut off[\s\S]*sz-eyes web do/);
});
