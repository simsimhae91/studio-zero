import { sections } from './sections.ts';

/** Where the plan of a game is written, before its frame and before any screen. */
export const GAME_PAGE = '.sz/plan/game.md';

/**
 * The sections of that page, in reading order, each with what it holds in a line (`design.md` of the `sz:game`
 * skill says it in full). (2026-12-01: a game planned as a frame and four screens held one rule, three units,
 * three fixed days and one step of growth; nothing asked where its twentieth run differs from its second. The owner wrote down that day what
 * they hold a game to, and these are its parts.) A section may say the game has none of it, with the reason; it
 * may not be left out, which is what is checked here. Whether what a section says is any good is not: that is
 * shown later, on the game, by the claims cut from this page.
 */
export const GAME_SECTIONS: readonly (readonly [heading: string, holds: string])[] = [
  ['## 한 줄', 'what the player already knows, the one thing bent in it, what they are trying to do; and what a stranger sees in three seconds'],
  ['## 한 판의 흐름', 'the loop as beats with their length, how a run is won and lost, the states by name, what is always on screen'],
  ['## 결정과 깊이', 'what the player decides each loop and why it is hard; where the twentieth run differs from the second; the builds'],
  ['## 내용물', 'what is made, in tables: each kind, how many, a few rows written out'],
  ['## 숫자와 목표', 'where each currency comes from and goes, what is asked against what a build gives, the gamble, and the figures a thousand runs must show'],
  ['## 다시 하게 하는 것', 'what is different after a run that makes the next one worth starting'],
  ['## 손맛', 'feedback as figures, a row an event: what is seen, what moves, what is heard'],
  ['## 처음 1분', 'the first encounter, which cannot be lost and teaches by being done'],
];

/**
 * Under this many characters that are not space a section says nothing yet: a dash, "해당 없음", "추후 작성". Korean
 * says much in few characters, and a section that has none of its part with the reason is whole: "없다. 끝나는
 * 게임이다." is eleven.
 */
const SAYS_SOMETHING = 10;

export type GameSection = {
  heading: string;
  holds: string;
  state: 'there' | 'missing' | 'empty' | 'twice' | 'out of order';
  chars: number;
  /** For a section that is missing: a heading of the page that is plainly meant to be it, written otherwise. */
  written: string | null;
};
export type GamePage = { whole: boolean; sections: GameSection[] };

/** A heading as it would read without its numbering and spacing: `## 1. 한 줄 피치` and `##한 줄` both begin with `한 줄`. */
const loosely = (heading: string): string => heading.replace(/^#+\s*/, '').replace(/^[\d.)\s]+/, '').replace(/\s+/g, ' ').trim();

/** Of positions on the page, the longest run that already stands in order: what is outside it is what was moved. */
function inOrder(positions: readonly number[]): Set<number> {
  const best = positions.map((_, i) => ({ length: 1, before: -1, at: i }));
  for (let i = 0; i < positions.length; i++)
    for (let j = 0; j < i; j++) if (positions[j]! < positions[i]! && best[j]!.length + 1 > best[i]!.length) best[i] = { length: best[j]!.length + 1, before: j, at: i };
  let last = best.reduce((a, b) => (b.length > a.length ? b : a), best[0] ?? { length: 0, before: -1, at: -1 });
  const kept = new Set<number>();
  while (last && last.at >= 0) {
    kept.add(positions[last.at]!);
    last = best[last.before]!;
  }
  return kept;
}

export function readGamePage(page: string): GamePage {
  // A page typed on a Mac may hold its Hangul decomposed: the same heading, another sequence of code points.
  const found = sections(page.normalize('NFC'));
  const headings = found.map((section) => section.heading);
  const once = GAME_SECTIONS.map(([heading]) => headings.indexOf(heading)).filter((index, n) => index >= 0 && headings.lastIndexOf(GAME_SECTIONS[n]![0]) === index);
  const placed = inOrder(once);
  const read = GAME_SECTIONS.map(([heading, holds]): GameSection => {
    const index = headings.indexOf(heading);
    if (index < 0) {
      const near = headings.find((other) => loosely(other).startsWith(loosely(heading)) && !GAME_SECTIONS.some(([known]) => known === other));
      return { heading, holds, state: 'missing', chars: 0, written: near ?? null };
    }
    const chars = found[index]!.body.replace(/\s/g, '').length;
    if (headings.lastIndexOf(heading) !== index) return { heading, holds, state: 'twice', chars, written: null };
    if (!placed.has(index)) return { heading, holds, state: 'out of order', chars, written: null };
    return { heading, holds, state: chars < SAYS_SOMETHING ? 'empty' : 'there', chars, written: null };
  });
  return { whole: read.every((section) => section.state === 'there'), sections: read };
}

const SAID: Record<Exclude<GameSection['state'], 'there'>, string> = {
  missing: 'is not there',
  empty: 'says nothing yet (a section may say the game has none of it, with the owner\'s words or the reason)',
  twice: 'is there more than once',
  'out of order': 'is not in its place among the others',
};

/** A page as whoever writes it reads it: one line when it is whole, otherwise each section that is not. */
export function renderGamePage(page: GamePage, file: string): string {
  const count = page.sections.filter((section) => section.state === 'there').length;
  if (page.whole) return `the plan of the game is whole: ${count} of ${page.sections.length} sections (${file})`;
  return [
    `the plan of the game is not whole: ${count} of ${page.sections.length} sections (${file})`,
    ...page.sections
      .filter((section) => section.state !== 'there')
      .map((section) => `  ${section.heading} ${SAID[section.state as Exclude<GameSection['state'], 'there'>]}${section.written ? ` (the page has "${section.written}": write the heading exactly as here)` : ''}: ${section.holds}`),
    `the headings are written exactly so and in this order: ${GAME_SECTIONS.map(([heading]) => heading.slice(3)).join(' / ')}. design.md of the sz:game skill says what each holds`,
  ].join('\n');
}
