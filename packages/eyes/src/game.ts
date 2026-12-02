import { type FixedSection, fixedLines, readFixed } from './sections.ts';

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
  ['## 한 판의 흐름', 'the loop as beats with their length, how a run is won and lost, the states by name, the run as a line of pressure stretch by stretch with its high and its end, what is always on screen with where the player stands'],
  ['## 결정과 깊이', 'what the player decides each loop and why it is hard; where the twentieth run differs from the second; the builds'],
  ['## 내용물', 'what is made, in tables: each kind, how many, a few rows written out, each enemy with what the player does differently in front of it'],
  ['## 숫자와 목표', 'where each currency comes from and goes, what is asked against what a build gives, the gamble, and the figures a thousand runs must show, the margin of each stage among them'],
  ['## 다시 하게 하는 것', 'what is different after a run that makes the next one worth starting, and what is still open when it ends'],
  ['## 손맛', 'feedback as figures, a row an event: what is seen, what moves, what is heard'],
  ['## 처음 1분', 'the first encounter, which cannot be lost and teaches by being done'],
];

export type GameSection = FixedSection;
export type GamePage = { whole: boolean; sections: GameSection[] };

export function readGamePage(page: string): GamePage {
  const { whole, sections } = readFixed(page, GAME_SECTIONS);
  return { whole, sections };
}

/** A page as whoever writes it reads it: one line when it is whole, otherwise each section that is not. */
export function renderGamePage(page: GamePage, file: string): string {
  const count = page.sections.filter((section) => section.state === 'there').length;
  if (page.whole) return `the plan of the game is whole: ${count} of ${page.sections.length} sections (${file})`;
  return [
    `the plan of the game is not whole: ${count} of ${page.sections.length} sections (${file})`,
    ...fixedLines(page.sections, 'the game'),
    `the headings are written exactly so and in this order: ${GAME_SECTIONS.map(([heading]) => heading.slice(3)).join(' / ')}. design.md of the sz:game skill says what each holds`,
  ].join('\n');
}
