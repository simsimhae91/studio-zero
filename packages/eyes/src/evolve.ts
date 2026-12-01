import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { type FixedSection, fixedLines, readFixed, sections } from './sections.ts';

/**
 * The record an evolve leaves: one page under `docs/decisions/`, its sections fixed and in this order, each with
 * what it holds in a line (`record.md` of the `sz:evolve` skill says it in full). (2026-12-01: the game rules taken
 * that morning were decided by hand from a run and the owner's words, and what was taken, dropped and could not be
 * shown stood in one document and one branch's diff; the next domain could not walk the same way again.) A section
 * may say there is none of it, with the reason; it may not be left out.
 */
export const EVOLVE_SECTIONS: readonly (readonly [heading: string, holds: string])[] = [
  ['## 실패 기록', 'the run or the owner\'s words that showed a rule missing: a folder under docs/runs/, a contract under .sz/contracts/, or 주인: "<their words>" (<the day>)'],
  ['## 오늘과 창', 'the day it ran and its window, both written out: 오늘: <day>, 창: <day minus ninety days> ~ <day>'],
  ['## 자료', 'a row a source the decisions rest on: # | 종류 (하네스 or 도메인) | 자료 | 날짜 | 링크 | 무엇에 쓰는가'],
  ['## 채택', 'each rule taken, the source or the words it stands on, and the check that will fail if it stops being met'],
  ['## 기각', 'what was not taken, and why'],
  ['## 덜어낸 것', 'what was left out as the builder\'s to decide, or as a rule no failure has exercised, and why'],
  ['## 대상 아닌 것', 'what was compared to show that nothing outside the domain moved, and how many differed'],
  ['## 미검증', 'what could not be shown, sources not found inside the window, figures chosen and why'],
  ['## 바꾼 파일', 'the files the evolve changed'],
];

/** A harness principle older than this many days at the day the record was written is not ground. */
export const WINDOW_DAYS = 90;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const toUtc = (day: string): number => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
const fromUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string): number => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);

/** The window of a day: the calendar day ninety days before it, through the day itself. */
export function windowOf(day: string): { from: string; to: string } {
  if (!DAY.test(day)) throw new Error(`${day} is not a day: YYYY-MM-DD`);
  return { from: fromUtc(toUtc(day) - WINDOW_DAYS * 86_400_000), to: day };
}

export type EvolveRecord = {
  whole: boolean;
  sections: FixedSection[];
  /** What the record says besides its sections that keeps it from standing, a sentence each. */
  problems: string[];
  sources: { total: number; harness: number; inWindow: number };
  today: string | null;
  from: string | null;
};

/**
 * The paths a section names: each word (between spaces, quotes and brackets) that holds `docs/runs/` or
 * `.sz/contracts/`, with what trails it in a sentence taken off (punctuation, a Korean particle: `docs/runs/x/에서`),
 * `~` read as the home folder, and an address left alone.
 */
export function pathsIn(text: string): string[] {
  return text
    .split(/[\s`'"()<>|\[\]]+/)
    .filter((word) => /docs\/runs\/|\.sz\/contracts\//.test(word) && !/^[a-z]+:\/\//i.test(word))
    .map((word) => word.replace(/[가-힣.,;:!?]+$/, '').replace(/^~(?=\/)/, homedir()));
}
/** Whether a path is there, read against the repository (unknown when the record is read with no folder). */
const there = (path: string, root: string | undefined): boolean | null => {
  if (root === undefined) return null;
  const full = isAbsolute(path) ? path : resolve(root, path);
  return existsSync(full) || existsSync(full.replace(/\/$/, '') + '.json');
};
const OWNERS_WORDS = /주인\s*:\s*(?:"[^"\n]+"|“[^”\n]+”)[^\n]*?\d{4}-\d{2}-\d{2}/;

/** The rows of a table in markdown: each a list of its cells, without the header and the line under it. */
function rows(body: string): { line: number; cells: string[] }[] {
  const out: { line: number; cells: string[] }[] = [];
  let header = true;
  for (const [n, raw] of body.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line.startsWith('|')) {
      header = true;
      continue;
    }
    // A pipe written as \\| belongs to its cell.
    const cells = line.replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    if (header) {
      header = false;
      continue;
    }
    out.push({ line: n + 1, cells });
  }
  return out;
}

/** What a link cell points at: an address, a path in the repository, or nothing that can be followed. */
const linkOf = (cell: string): string => {
  const inside = /\]\(([^)\s]+)\)/.exec(cell);
  return (inside ? inside[1]! : cell).replace(/^`|`$/g, '').trim();
};

/**
 * Reads an evolve's record: its sections, its day and window, that a run or the owner's words stand behind it, and
 * that every harness source is inside the window. `day` is the day it is checked: a record dated after it is
 * refused. `root` is the repository the record's paths are read against; with none, a path is taken as written.
 */
export function readRecord(markdown: string, day: string, root?: string): EvolveRecord {
  const { sections: read, bodies } = readFixed(markdown, EVOLVE_SECTIONS);
  const problems: string[] = [];
  const body = (heading: string): string | undefined => bodies.get(heading);

  // The day and the window.
  let today: string | null = null;
  let from: string | null = null;
  const dated = body('## 오늘과 창');
  if (dated !== undefined) {
    const said = /오늘\s*:\s*(\d{4}-\d{2}-\d{2})/.exec(dated)?.[1] ?? null;
    const window = /창\s*:\s*(\d{4}-\d{2}-\d{2})(?:\s*~\s*(\d{4}-\d{2}-\d{2}))?/.exec(dated);
    if (!said) problems.push('## 오늘과 창 does not say the day it ran: 오늘: YYYY-MM-DD');
    else if (said > day) problems.push(`## 오늘과 창 says 오늘: ${said}, after the day it is checked (${day}): a record is dated the day it ran`);
    else {
      today = said;
      const want = windowOf(said);
      if (!window) problems.push(`## 오늘과 창 does not write its window out: 창: ${want.from} ~ ${want.to}`);
      else {
        from = want.from;
        if (window[1] !== want.from) problems.push(`## 오늘과 창 starts its window on ${window[1]}, and ${WINDOW_DAYS} days before ${said} is ${want.from}: 창: ${want.from} ~ ${want.to}`);
        if (window[2] && window[2] !== said) problems.push(`## 오늘과 창 ends its window on ${window[2]}, not on the day it ran (${said})`);
      }
    }
  }

  // A run or the owner's words behind it.
  const failure = body('## 실패 기록');
  if (failure !== undefined) {
    const paths = pathsIn(failure);
    // Every path named has to be there: a made-up run beside a real one is still made up.
    const missing = paths.filter((path) => there(path, root) === false);
    for (const path of missing) problems.push(`## 실패 기록 names ${path}, and it is not there`);
    if (!OWNERS_WORDS.test(failure) && paths.length === 0)
      problems.push('## 실패 기록 names no run and no words: a rule is taken only after a run showed it missing (docs/runs/..., .sz/contracts/..., or 주인: "..." (YYYY-MM-DD))');
  }

  // The sources.
  let total = 0;
  let harness = 0;
  let inWindow = 0;
  const sourcesBody = body('## 자료');
  if (sourcesBody !== undefined) {
    const table = rows(sourcesBody);
    // A source is a row of the table: one written as a line of prose is not held to the window.
    for (const line of sourcesBody.split(/\r?\n/)) if (!line.trim().startsWith('|') && /https?:\/\//.test(line)) problems.push(`## 자료 names an address outside its table ("${line.trim().slice(0, 60)}"): a source is a row of the table, so that its kind and its date are read`);
    if (table.length === 0 && !/없다|없음/.test(sourcesBody)) problems.push('## 자료 has no row: write the sources as a table (record.md), or say there is none and why');
    for (const { cells } of table) {
      total++;
      const name = `자료 ${cells[0] || total}`;
      if (cells.length !== 6) {
        problems.push(`${name} has ${cells.length} cells, and a row of ## 자료 has six: # | 종류 | 자료 | 날짜 | 링크 | 무엇에 쓰는가`);
        continue;
      }
      const [, kind, , date, link] = cells as [string, string, string, string, string, string];
      if (kind !== '하네스' && kind !== '도메인') {
        problems.push(`${name} is of the kind "${kind}": a source is 하네스 (how agents are run, prompted, checked or measured) or 도메인 (the facts and ways of the field)`);
        continue;
      }
      const target = linkOf(link);
      if (target === '') problems.push(`${name} has no link: only a page that was opened, or a path in this repository, is a source`);
      else if (/^https?:\/\//.test(target)) {
        // An address is taken as written: whether it was opened is said in the record, not here.
      } else if (/^(docs|\.sz|plugin)\//.test(target)) {
        if (there(target, root) === false) problems.push(`${name} links ${target}, and it is not there`);
      } else problems.push(`${name} links "${target}": a link is an https address or a path in this repository (docs/, .sz/, plugin/)`);
      if (kind === '도메인') continue;
      harness++;
      const own = [...date.replace(/\([^)]*\)/g, '').matchAll(/\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]);
      if (own.length === 0) {
        problems.push(`${name} (하네스) has no date of its own: a harness principle is used only from a page that says when it was written`);
        continue;
      }
      // A page checked again counts from that day only when the run that checked it is named beside it.
      const again = [...date.matchAll(/\(\s*재확인\s+(\d{4}-\d{2}-\d{2})\s*([^)]*)\)/g)];
      const checked: string[] = [];
      for (const [, when, rest] of again) {
        const run = /docs\/runs\/[^\s`'"()|<>]+/.exec(rest ?? '')?.[0]?.replace(/[.,;:]+$/, '');
        if (!run) problems.push(`${name} was checked again on ${when}, and no run is named beside it: "(재확인 ${when} docs/runs/<the run>/)"`);
        else if (there(run, root) === false) problems.push(`${name} names ${run} as the run that checked it again, and it is not there`);
        else checked.push(when!);
      }
      const latest = [...own, ...checked].sort().at(-1)!;
      if (today === null) continue;
      if (latest > today) problems.push(`${name} (하네스) is dated ${latest}, after the record's own day (${today})`);
      else if (latest < windowOf(today).from)
        problems.push(`${name} (하네스, ${latest}) is ${daysBetween(latest, today)} days old at ${today}: a harness principle is used only inside ${WINDOW_DAYS} days. Name the run that checked it again beside its own date ("${own[0]} (재확인 ${today} docs/runs/<the run>/)"), or leave it out`);
      else inWindow++;
    }
  }

  const whole = read.every((section) => section.state === 'there') && problems.length === 0;
  return { whole, sections: read, problems, sources: { total, harness, inWindow }, today, from };
}

/** The record as whoever writes it reads it: one line when it stands, otherwise what keeps it from standing. */
export function renderRecord(record: EvolveRecord, file: string): string {
  const count = record.sections.filter((section) => section.state === 'there').length;
  const { total, harness, inWindow } = record.sources;
  if (record.whole)
    return `the record is whole: ${count} of ${record.sections.length} sections, ${total} source${total === 1 ? '' : 's'} (${harness} harness, ${inWindow} of them inside the window ${record.from} ~ ${record.today}) (${file})`;
  return [
    `the record is not whole: ${count} of ${record.sections.length} sections (${file})`,
    ...fixedLines(record.sections, 'the record'),
    ...record.problems.map((problem) => `  ${problem}`),
    `the headings are written exactly so and in this order: ${EVOLVE_SECTIONS.map(([heading]) => heading.slice(3)).join(' / ')}. record.md of the sz:evolve skill says what each holds`,
  ].join('\n');
}

/** The record under `docs/decisions/` when there is one: a page with the section ## 오늘과 창. Several are refused. */
export function oneRecord(dir: string): string | undefined {
  const folder = join(dir, 'docs', 'decisions');
  if (!existsSync(folder)) return undefined;
  const found = readdirSync(folder)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => join(folder, name))
    .filter((path) => sections(readFileSync(path, 'utf8').normalize('NFC')).some((section) => section.heading === '## 오늘과 창'));
  if (found.length > 1) throw new Error(`more than one record has this page:\n${found.map((path) => `  ${path}`).join('\n')}\nPass one with --file`);
  return found[0];
}
