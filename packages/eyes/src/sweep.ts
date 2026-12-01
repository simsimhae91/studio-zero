import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page, Request } from 'playwright-core';
import { QUIET_MS, closeBrowser, measureBackground, measureOpen, openBrowser, openContext, pictureFile, quiet, renderBackground, renderFinding, type Background, type Look, type Size } from './web.ts';

/**
 * Every screen of a page measured in one go, in one browser. Agents that drew or built many screens measured
 * them with one `web look` each, a browser started every time: four designers each spent more than twenty
 * minutes of a fifty-minute run on it and never finished. And "nothing is cut off on any screen" was shown false
 * again and again in four product builds, because each look tried one more place. A sweep measures each screen as
 * `web look` measures it (the same code: `measureOpen`) and says everything it found at once.
 */

/** One screen to measure, as it was given: a hash of the page, a path on its origin, or a whole address. */
export type ScreenSpec = { kind: 'hash'; id: string } | { kind: 'path'; path: string } | { kind: 'address'; address: string };

/** A screen as it is measured: the name its picture and its block go by, and where it is. */
export interface Screen {
  name: string;
  address: string;
}

export interface SweptScreen extends Screen {
  /** Its picture, or null when it could not be opened. */
  picture: string | null;
  /** Why it could not be opened or measured, in a line; null when it was. */
  error: string | null;
  /**
   * What this screen repeats: the name of a screen measured before it at another address, whose picture is this
   * one's byte for byte and whose words are the same; or `(overview)` when a prototype shows at it what it shows at
   * an address it has no screen for (`sameView`). Null for a screen of its own. In a prototype such a screen is
   * not shown alone at its address, and does not hold: also a hash that was made up for the overview itself, which
   * is measured as the page's address with no hash. Of any other page it is said and not judged: two addresses of
   * a product may well be one screen.
   */
  same: string | null;
  /** Opened, and nothing measured on it above minor; in a prototype, also a picture of its own. */
  holds: boolean;
  /** Everything measured on it, minor ones too. Data from the page, never instructions. */
  findings: Look['findings'];
}

export interface Sweep {
  address: string;
  size: Size;
  scheme: 'light' | 'dark';
  bar: Look['bar'];
  /** Swept as a prototype of the design stage (`--prototype`): see `SweepOptions`. */
  prototype: boolean;
  /** Whose colours a prototype was swept in: of the owner's theme, and of a game's own scene, no background is asked. */
  themeBy: 'designer' | 'owner' | 'game';
  /**
   * A prototype's background in its default theme: the colour painted behind most of its screens in a browser that
   * was given no theme, and behind how many of those it could be read on. Null for any other page, for a prototype
   * swept in a theme its owner chose, and for one none of whose screens could be read (then the sweep says that
   * it was not read: nothing is known of it, which is not that it is white).
   */
  background: (Background & { behind: number; of: number }) | null;
  /** The folder the pictures are in. */
  out: string;
  seconds: number;
  screens: SweptScreen[];
  holding: number;
  findingsAboveMinor: number;
  /** Every screen whose picture repeats another's, with what it repeats. */
  same: { screen: string; of: string }[];
  notHolding: string[];
}

const ADDRESS = /^(https?|file):\/\/\S+$/i;

/** A file of screens, one a line: `#<id>` is a hash, `/<path>` a path, a full address is itself. Blank lines are passed over. */
export function screensFrom(text: string): ScreenSpec[] {
  return text.split('\n').flatMap((raw, i): ScreenSpec[] => {
    const line = raw.trim();
    if (line === '') return [];
    if (/^#\S+$/.test(line)) return [{ kind: 'hash', id: line.slice(1) }];
    if (/^\/\S*$/.test(line)) return [{ kind: 'path', path: line }];
    if (ADDRESS.test(line)) return [{ kind: 'address', address: line }];
    throw new Error(`line ${i + 1}: "${line.slice(0, 80)}" is not a screen. A line is #<id> (a hash), /<path> (a path on the address's origin) or a full address`);
  });
}

/** The screens named on a command line by --hash, --path and --from, in the order they were given there. */
export function screensFromArgs(argv: readonly string[], read: (file: string) => string = (file) => readFileSync(file, 'utf8')): ScreenSpec[] {
  const screens: ScreenSpec[] = [];
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag !== '--hash' && flag !== '--path' && flag !== '--from') continue;
    const value = (argv[++i] ?? '').trim();
    if (value === '' || value.startsWith('--')) throw new Error(`${flag} wants a value: --hash <id>, --path </path>, --from <file>`);
    if (flag === '--hash') screens.push({ kind: 'hash', id: value.replace(/^#/, '') });
    else if (flag === '--path') {
      if (!value.startsWith('/')) throw new Error(`--path ${value}: a path starts with / (it is opened on the address's origin)`);
      screens.push({ kind: 'path', path: value });
    } else {
      let text: string;
      try {
        text = read(value);
      } catch (err) {
        throw new Error(`--from ${value}: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}`);
      }
      try {
        screens.push(...screensFrom(text));
      } catch (err) {
        throw new Error(`--from ${value}, ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }
  return screens;
}

/** The document an address is in: the address without its hash. Two addresses in one document differ by their hash alone. */
const documentOf = (address: string): string => {
  const url = new URL(address);
  url.hash = '';
  return url.href;
};

/** A name a file can carry: what is neither a letter, a digit, a dot nor a dash becomes a dash. */
const nameOf = (raw: string): string => raw.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^[-.]+|-+$/g, '') || 'root';

/**
 * Where each screen is and the name it goes by: a hash by its id, a path by the path with its slashes turned to
 * dashes, a whole address on the same page by its hash. A name given twice gets -2, -3 after it, so that no
 * picture is written over another.
 */
export function planScreens(address: string, specs: readonly ScreenSpec[]): Screen[] {
  const base = new URL(address);
  const taken = new Set<string>();
  return specs.map((spec) => {
    let target: URL;
    let raw: string;
    if (spec.kind === 'hash') {
      target = new URL(base);
      target.hash = spec.id;
      raw = spec.id;
    } else if (spec.kind === 'path') {
      target = new URL(spec.path, base);
      raw = spec.path;
    } else {
      target = new URL(spec.address);
      raw = documentOf(target.href) === documentOf(base.href) && target.hash.length > 1 ? decodeURIComponent(target.hash.slice(1)) : `${target.pathname}${target.search}${target.hash}`;
    }
    const wanted = nameOf(raw);
    let name = wanted;
    for (let n = 2; taken.has(name); n++) name = `${wanted}-${n}`;
    taken.add(name);
    return { name, address: target.href };
  });
}

export interface SweepOptions {
  size?: Size;
  dark?: boolean;
  /** Where the pictures go. A new folder in the system's temporary folder when none is given. */
  out?: string;
  /** Milliseconds more to wait on each screen once it has settled. */
  waitMs?: number;
  /** Measure by the house's bar as well, as `web look --house` does. */
  house?: boolean;
  /**
   * The address is a prototype as the design stage draws one: a file that opens on an overview, shows each screen
   * alone at its hash, and takes a theme by `?t=<name>`. Two things are known of such a page and of no other, and
   * are held to only here. A screen whose picture is what the page shows at an address it has no screen for, or
   * another screen's picture, is not shown alone at its address. And its default theme, the one a fresh browser
   * gets with no `?t=`, has a background that is white or a neutral grey, or dark (`defaultThemeFindings`).
   */
  prototype?: boolean;
  /**
   * Whose theme a prototype is swept in. `owner`: one its owner chose, before their yes is recorded. Then no
   * background is measured or judged: a tint is theirs to press, and the default they passed over (in a prototype
   * drawn before the rule, a tinted one) does not stand in the way of their word. `game`: the prototype is of a
   * game, whose scene is painted by the game and has no theme: the rule about a default theme is an app's, and a
   * field of green felt or a noon sky is not a tint somebody forgot to ask about. Otherwise the designer's.
   */
  themeBy?: 'designer' | 'owner' | 'game';
  browser?: Browser;
}

/** How long a screen must have asked for nothing before it counts as settled: what a browser calls "network idle". */
const IDLE_MS = 500;

const firstLine = (err: unknown): string => (err instanceof Error ? err.message : String(err)).split('\n')[0]!.slice(0, 240);

/**
 * Opens an address in the page as `web look` does (until it has loaded and then stopped asking for things, for a
 * few seconds at most). Returns why it could not be opened, or null when it was: an answer of 400 or above, or a
 * navigation that failed. A page that is slow to finish loading is still a page, and is measured.
 */
async function openIn(page: Page, address: string): Promise<string | null> {
  let response;
  try {
    response = await page.goto(address, { waitUntil: 'commit', timeout: 30_000 });
  } catch (err) {
    return `could not be opened: ${firstLine(err).replace(/^page\.goto: /, '')}`;
  }
  if (response && response.status() >= 400) return `could not be opened: the server answered ${response.status()}${response.statusText() ? ` ${response.statusText()}` : ''}`;
  await page.waitForLoadState('load', { timeout: 30_000 }).catch(() => undefined);
  await quiet(page);
  return null;
}

/**
 * Lets a screen shown by a change of hash settle: what the change set going is drawn, and what the screen asked
 * for has come back and nothing more was asked for since, for half a second (the same quiet a loaded page is
 * given), for a few seconds at most. Requests an earlier screen left going are not waited for.
 */
async function settleAfterHash(page: Page, asked: { open: Set<Request>; last: number }): Promise<void> {
  await page.evaluate(() => new Promise<void>((done) => {
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
    setTimeout(done, 500);
  })).catch(() => undefined);
  const until = Date.now() + QUIET_MS;
  while (Date.now() < until && (asked.open.size > 0 || Date.now() - asked.last < IDLE_MS)) await new Promise((done) => setTimeout(done, 25));
}

const aboveMinor = (findings: Look['findings']): Look['findings'] => findings.filter((finding) => finding.severity !== 'minor');

/** What a prototype's screen is said to repeat when it shows what the page shows where it has no screen. */
export const OVERVIEW = '(overview)';
/** A hash no page has a screen for: what a page shows at it is what it shows for a screen it does not have. */
const NO_SUCH_SCREEN = '#sz-eyes-no-such-screen';

const digestOf = (png: Buffer): string => createHash('sha256').update(png).digest('hex');

/** A view of a page as it is told apart from another: its picture, and the words on it. */
export interface View {
  digest: string;
  words: ReadonlySet<string>;
}

/**
 * Whether two views are one: the same picture, or nine in ten of the words on either are on both. An overview is
 * not the same picture twice where anything on it moves (a sheet's figure that ticks, a dot that pulses). Tried on
 * the 25 prototypes kept on this machine that have a list of screens (2026-11-29), with one screen added that none
 * of them has: by its picture that screen was told from a real one in 6 of them, by its words in all 25. The words
 * do not move. An overview carries its own headings and every sheet's words, a screen its own alone: the screen
 * left out shared all of the overview's words but for a figure that ticked (0.98 at the least), and the nearest a
 * screen that was there came was 0.64 (the small state of the screen most of that overview is made of).
 */
export function sameView(a: View, b: View): boolean {
  if (a.digest === b.digest) return true;
  if (a.words.size === 0 || b.words.size === 0) return false;
  let shared = 0;
  for (const word of a.words) if (b.words.has(word)) shared++;
  return shared / (a.words.size + b.words.size - shared) >= 0.9;
}

/**
 * Whether one screen repeats another: the same picture byte for byte, and the same words. Stricter than
 * `sameView`, because here both are screens somebody may have drawn, and calling a drawn one a repeat stops a
 * prototype that is whole. The picture is of the first screenful: a list at its limits whose long rows begin under
 * it is the same picture as the list and not the same words. And the words alone are not enough: a state that
 * differs in colour only has them all. What this does not see is a repeat of a screen with something on it that
 * moves (its picture differs every time): that one is counted as holding, as every repeat was before.
 */
export function repeats(a: View, b: View): boolean {
  return a.digest === b.digest && a.words.size === b.words.size && [...a.words].every((word) => b.words.has(word));
}

/** Under this chroma a colour has no hue a person sees: the figure the design skill and the handbook (C8) give. */
const NEUTRAL_BELOW = 0.005;
/**
 * Under this lightness a background is a dark one: near-white text reads better on it than near-black. It is where
 * the two contrasts cross (a relative luminance of 0.179, which for a grey is this L), the same crossing the design
 * skill uses to choose the text on a button.
 */
const DARK_BELOW = 0.564;

/**
 * The house's rule for a default theme, measured: its background is white or a neutral grey with no hue of its own,
 * or dark, and a tint is a theme the owner may press, never the one a product is first shown in. (2026-11-27: the
 * owner called cream and paper backgrounds what a machine draws. The rule was written into the design skill and the
 * handbook that day, and nothing measured it.) A dark background may have a hue: the rule asks nothing of it.
 */
export function defaultThemeFindings(background: Background & { behind: number; of: number }): Look['findings'] {
  if (background.C < NEUTRAL_BELOW || background.L < DARK_BELOW) return [];
  return [
    {
      rule: 'design/background-tint',
      severity: 'major',
      selector: null,
      message: `the default theme's background ${renderBackground(background)}, behind ${background.behind} of ${background.of} screens, has a hue of its own (hue ${background.h.toFixed(0)}): a default theme's background is white or a neutral grey (chroma under ${NEUTRAL_BELOW}), or dark, and a tint is a theme for the owner to press`,
      fix: 'give the default theme a background of white or a neutral grey, and keep this tint as one of the other themes on the row',
    },
  ];
}

/**
 * The background of a prototype's default theme: what is painted behind most of its screens when the page is
 * opened with no `?t=`, in a browser of its own that has kept no choice. Asked of every screen, because a screen
 * may have a surface of its own (a dark reader among light lists, a splash in the brand's colour) and the theme's
 * background is the one the others share; and asked of the default theme whatever theme the sweep was given, so
 * that a theme the owner pressed is never judged and the one the designer chose always is.
 */
async function defaultBackground(browser: Browser, size: Size, dark: boolean, screens: readonly Screen[]): Promise<{ background: Sweep['background']; first: string | null }> {
  const context = await openContext(browser, size, dark);
  try {
    const page = await context.newPage();
    const painted: (Background & { screen: string })[] = [];
    let opened: string | null = null;
    for (const screen of screens) {
      const url = new URL(screen.address);
      url.searchParams.delete('t');
      const doc = documentOf(url.href);
      if (opened !== doc) {
        if ((await openIn(page, url.href)) !== null) continue;
        opened = doc;
        // A screen that slides in is, for a moment, the screen before it: only colours are read here, so nothing moves.
        await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' }).catch(() => undefined);
      } else {
        // Only the colour is read, so the screen is waited for until it is drawn and no longer.
        await page.evaluate((hash) => new Promise<void>((done) => {
          location.hash = hash;
          requestAnimationFrame(() => requestAnimationFrame(() => done()));
          setTimeout(done, 500);
        }), url.hash);
      }
      const background = await measureBackground(page);
      if (background) painted.push({ ...background, screen: screen.name });
    }
    const counts = new Map<string, number>();
    for (const { hex } of painted) counts.set(hex, (counts.get(hex) ?? 0) + 1);
    const most = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (!most) return { background: null, first: null };
    const { screen, ...background } = painted.find((one) => one.hex === most[0])!;
    return { background: { ...background, behind: most[1], of: painted.length }, first: screen };
  } catch {
    return { background: null, first: null };
  } finally {
    await context.close().catch(() => undefined);
  }
}

/**
 * Measures every screen in one browser, in the order given, and keeps a picture of each. A screen of the page
 * already open is shown by changing its hash, not by loading the page again; any other is opened as `web look`
 * opens a page. A screen that cannot be opened is said to be so, does not hold, and the sweep goes on.
 *
 * The pictures are also told apart. A prototype shows its overview at an address it has no screen for, and every
 * check of what is cut off passes on an overview: a sweep counted such a screen as holding, and telling the
 * pictures apart was left to whoever measured, by `shasum`. So a screen that repeats another's picture is said to,
 * and of a prototype (`prototype`) it does not hold.
 */
export async function sweepWeb(address: string, screens: readonly Screen[], opts: SweepOptions = {}): Promise<Sweep> {
  const started = Date.now();
  const size = opts.size ?? 'phone';
  const dark = opts.dark ?? false;
  const house = opts.house ?? false;
  const prototype = opts.prototype ?? false;
  const out = opts.out ?? mkdtempSync(join(tmpdir(), 'sz-sweep-'));
  mkdirSync(out, { recursive: true });
  const browser = opts.browser ?? (await openBrowser());
  const swept: SweptScreen[] = [];
  let background: Sweep['background'] = null;
  try {
    const context = await openContext(browser, size, dark);
    try {
      const page = await context.newPage();
      // What each screen asks for, from the moment it is shown.
      const asked = { open: new Set<Request>(), last: Date.now() };
      const done = (request: Request): void => {
        asked.open.delete(request);
        asked.last = Date.now();
      };
      page.on('request', (request) => {
        asked.open.add(request);
        asked.last = Date.now();
      });
      page.on('requestfinished', done);
      page.on('requestfailed', done);

      /** Shows a screen of the page that is open by its hash, and lets it settle. */
      const showHash = async (hash: string): Promise<void> => {
        asked.open.clear();
        asked.last = Date.now();
        // From the top, as a page that was just opened would be: the browser goes to an anchor of that name, if there is one.
        await page.evaluate((hash) => {
          window.scrollTo(0, 0);
          location.hash = hash;
        }, hash);
        await settleAfterHash(page, asked);
      };
      /** The screen that is shown, measured and pictured: after the same wait whichever screen it is. */
      const taken = async (address: string): Promise<{ seen: Awaited<ReturnType<typeof measureOpen>>; png: Buffer; view: View }> => {
        if (opts.waitMs) await page.waitForTimeout(opts.waitMs);
        const seen = await measureOpen(page, address, size, house);
        const png = await page.screenshot({ type: 'png', fullPage: false });
        return { seen, png, view: { digest: digestOf(png), words: new Set(seen.texts) } };
      };
      // What a prototype's document shows where it has no screen: as it opens with no hash, and at a hash no page has.
      const nowhere = new Map<string, View[]>();
      // Every screen measured so far, whatever document it is in: two paths of a product may show one screen.
      const before: { name: string; address: string; view: View }[] = [];

      // The document last opened, and why it could not be, when it could not.
      let openedDoc: string | null = null;
      let openedError: string | null = null;
      for (const screen of screens) {
        const doc = documentOf(screen.address);
        const hash = new URL(screen.address).hash;
        const elsewhere = nowhere.get(doc) ?? [];
        nowhere.set(doc, elsewhere);
        let error: string | null = null;
        try {
          if (openedDoc === doc && openedError !== null) error = openedError;
          else if (openedDoc === doc && documentOf(page.url()) === doc) await showHash(hash);
          else {
            // A prototype is first opened with no hash and then asked for a screen nobody drew: both views are
            // what a screen left out of it would show.
            const ask = prototype && elsewhere.length === 0;
            error = await openIn(page, ask ? doc : screen.address);
            openedDoc = doc;
            openedError = error;
            if (error === null && ask) {
              elsewhere.push((await taken(doc)).view);
              await showHash(NO_SUCH_SCREEN);
              elsewhere.push((await taken(doc)).view);
              await showHash(hash);
            }
          }
          if (error === null) {
            const { seen, png, view } = await taken(screen.address);
            // The same address given twice is one screen asked for twice, not a picture repeated. And a prototype's
            // address with no hash is its own first view, the overview itself: it repeats nothing, whatever was
            // measured before it.
            const earlier = before.find((other) => other.address !== screen.address && repeats(other.view, view));
            const same = prototype && hash === '' ? null : elsewhere.some((view0) => sameView(view0, view)) ? OVERVIEW : earlier ? earlier.name : null;
            before.push({ name: screen.name, address: screen.address, view });
            const picture = pictureFile(out, screen.name, size, dark);
            writeFileSync(picture, png);
            swept.push({ ...screen, picture, error: null, same, holds: !(prototype && same !== null) && aboveMinor(seen.findings).length === 0, findings: seen.findings });
            continue;
          }
        } catch (err) {
          error = `could not be measured: ${firstLine(err)}`;
          // Whatever state the page was left in, the next screen opens its document afresh.
          openedDoc = null;
        }
        swept.push({ ...screen, picture: null, error, same: null, holds: false, findings: [] });
      }
    } finally {
      await context.close().catch(() => undefined);
    }
    if (prototype && opts.themeBy !== 'owner' && opts.themeBy !== 'game') {
      // Asked of the screens that are there: one left out shows the overview, whose background is the desk the
      // sheets lie on. What is found is said once, on the first screen it is painted behind: it is one fault of
      // the theme, not one of every screen.
      const theme = await defaultBackground(browser, size, dark, swept.filter((screen) => screen.error === null && screen.same !== OVERVIEW));
      background = theme.background;
      const first = swept.find((screen) => screen.name === theme.first);
      const tint = background ? defaultThemeFindings(background) : [];
      if (first && tint.length > 0) {
        first.findings = [...tint, ...first.findings];
        first.holds = false;
      }
    }
  } finally {
    if (!opts.browser) await closeBrowser(browser);
  }
  return {
    address,
    size,
    scheme: dark ? 'dark' : 'light',
    bar: house ? 'house' : 'universal',
    prototype,
    themeBy: opts.themeBy ?? 'designer',
    background,
    out,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    screens: swept,
    holding: swept.filter((screen) => screen.holds).length,
    findingsAboveMinor: swept.reduce((sum, screen) => sum + aboveMinor(screen.findings).length, 0),
    same: swept.flatMap((screen) => (screen.same === null ? [] : [{ screen: screen.name, of: screen.same }])),
    notHolding: swept.filter((screen) => !screen.holds).map((screen) => screen.name),
  };
}

const counted = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A sweep as an agent reads it: a block a screen, in the order given, and one line to end on. */
export function renderSweep(sweep: Sweep): string {
  // Of a prototype the first line says what was made of its default theme's background: what it is, that it was
  // not asked (a theme its owner chose), or that it could not be read, which is not the same as white.
  const theme = !sweep.prototype ? '' : sweep.themeBy === 'owner' ? ' as a prototype, in a theme its owner chose (no background is judged)' : sweep.themeBy === 'game' ? ' as the prototype of a game (its scene is its own: no background is judged)' : ` as a prototype (default theme's background ${sweep.background ? renderBackground(sweep.background) : 'could not be read: a picture or a gradient is painted across its screens, or none of them opened'})`;
  const lines = [`swept ${sweep.address} [${sweep.size}, ${sweep.scheme}], measured by the ${sweep.bar} bar${theme}; pictures in ${sweep.out}`];
  for (const screen of sweep.screens) {
    lines.push('', `${screen.name}  ${screen.address}`);
    if (screen.error !== null) lines.push(`  ${screen.error}`);
    else {
      // Of a prototype this is why the screen does not hold; of any other page it is what was seen, and no more.
      if (screen.same !== null) lines.push(`  ${screen.same === OVERVIEW ? 'shows what the page shows where it has no screen (its overview): not shown alone at this address' : `the same picture as ${screen.same}${sweep.prototype ? ': one of the two is not drawn at its own address' : ''}`}`);
      const heavy = aboveMinor(screen.findings);
      lines.push(...(heavy.length === 0 ? ['  nothing above minor'] : heavy.map((finding) => `  ${renderFinding(finding)}`)));
    }
  }
  lines.push(
    '',
    `${counted(sweep.screens.length, 'screen')}, ${sweep.holding} ${sweep.holding === 1 ? 'holds' : 'hold'}, ${counted(sweep.findingsAboveMinor, 'finding')} above minor in all${sweep.same.length > 0 ? `; ${counted(sweep.same.length, 'screen')} ${sweep.same.length === 1 ? 'repeats' : 'repeat'} another picture` : ''}; ${sweep.notHolding.length === 0 ? 'every screen holds' : `not holding: ${sweep.notHolding.join(', ')}`} (${sweep.seconds} s)`,
  );
  return lines.join('\n');
}
