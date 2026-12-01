// 2026-12-01: the owner brought a guideline for planning games ("AI 에이전트 단독 개발용 상업 인디 게임 기획 지침서") and
// asked for it to be reviewed and applied to how sz makes a game. That morning their own run had shown the hole it
// is about: a pixel auto-battler asked for with skill that grows, luck beyond it and growth that shows, planned by
// the stage that plans an app's screens, came out as a frame and four screens holding one rule, three units, three
// fixed days and one step of growth beside its story, and what they said of its prototype was about the scene each
// time ("스프라이트 너무 작음", "시안이 너무 구려", "이건 그냥 카피잖아.."). The substance of the guideline
// went in (where depth comes from, items that change a rule, an economy with somewhere for a surplus to go, feedback
// as figures, a counted amount to make). Its form did not: a planner that audits its own plan, rules said as
// absolutes, one kind of game as the law, and what an agent "cannot build" as a fixed list. The record is
// docs/decisions/2026-12-01-game-design.md.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GAME_PAGE, GAME_SECTIONS, readGamePage, renderGamePage } from '../src/game.ts';

const root = new URL('../../../', import.meta.url);
const skill = (name: string): string => readFileSync(new URL('plugin/skills/' + name, root), 'utf8');
const cli = fileURLToPath(new URL('packages/eyes/src/cli.ts', root));

const section = (heading: string, body = '이 게임에서 이 부분이 무엇인지 두세 문장으로 적은 내용이다.'): string => `${heading}\n\n${body}\n`;
const whole = (): string => ['# 반송항', ...GAME_SECTIONS.map(([heading]) => section(heading))].join('\n');

test('the plan of a game is whole when its eight sections are there in order, each saying something', () => {
  assert.equal(GAME_SECTIONS.length, 8);
  const page = readGamePage(whole());
  assert.equal(page.whole, true);
  assert.match(renderGamePage(page, 'game.md'), /^the plan of the game is whole: 8 of 8 sections \(game\.md\)$/);

  const without = (heading: string): string => ['# x', ...GAME_SECTIONS.filter(([h]) => h !== heading).map(([h]) => section(h))].join('\n');
  const missing = readGamePage(without('## 결정과 깊이'));
  assert.equal(missing.whole, false);
  assert.deepEqual(missing.sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state]), [['## 결정과 깊이', 'missing']]);
  // What is said of a section that is not there is what it holds: whoever writes it need not open the skill to know.
  assert.match(renderGamePage(missing, 'game.md'), /^the plan of the game is not whole: 7 of 8 sections \(game\.md\)\n {2}## 결정과 깊이 is not there: what the player decides each loop and why it is hard; where the twentieth run differs from the second; the builds\n/);

  // A heading with a dash under it says nothing. A section that says the game has none of it, and why, does.
  for (const nothing of ['-', '해당 없음', '추후 작성 예정', 'TBD']) {
    const dash = readGamePage(whole().replace(section('## 손맛'), section('## 손맛', nothing)));
    assert.deepEqual(dash.sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state]), [['## 손맛', 'empty']], nothing);
  }
  for (const reason of ['없다. 끝나는 게임이다.', '없다. 주인: "끝나는 게임이어야 해요."']) {
    const none = readGamePage(whole().replace(section('## 다시 하게 하는 것'), section('## 다시 하게 하는 것', reason)));
    assert.equal(none.whole, true, reason);
  }

  const twice = readGamePage(whole() + section('## 내용물'));
  assert.deepEqual(twice.sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state]), [['## 내용물', 'twice']]);
  // One section moved is one section out of its place, wherever it went: the seven that kept their order are not blamed.
  const [first, second, ...others] = GAME_SECTIONS.map(([heading]) => section(heading));
  const swapped = readGamePage([second, first, ...others].join('\n'));
  assert.equal(swapped.sections.filter((s) => s.state !== 'there').length, 1);
  const moved = readGamePage([second, ...others, first].join('\n'));
  assert.deepEqual(moved.sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state]), [['## 한 줄', 'out of order']]);
  assert.match(renderGamePage(moved, 'game.md'), /## 한 줄 is not in its place among the others: /);
  assert.match(renderGamePage(moved, 'game.md'), /\nthe headings are written exactly so and in this order: 한 줄 \/ 한 판의 흐름 \/ 결정과 깊이 \/ 내용물 \/ 숫자와 목표 \/ 다시 하게 하는 것 \/ 손맛 \/ 처음 1분\. /);

  // A heading written with a number or a word more is not the section, and the page is told which heading was meant.
  for (const other of ['## 1. 한 줄 피치', '## 한 줄 피치', '##한 줄']) {
    const renamed = readGamePage(whole().replace('## 한 줄\n', other + '\n'));
    assert.equal(renamed.whole, false, other);
    const said = renderGamePage(renamed, 'game.md');
    if (other.startsWith('## ')) assert.ok(said.includes(`## 한 줄 is not there (the page has "${other}": write the heading exactly as here)`), said);
    else assert.match(said, /## 한 줄 is not there: /);
  }
  // Hangul typed on a Mac may arrive decomposed, and a file from another machine with other line ends: the same page.
  assert.equal(readGamePage(whole().normalize('NFD')).whole, true);
  assert.equal(readGamePage(whole().replaceAll('\n', '\r\n')).whole, true);
  // A smaller heading inside a section belongs to that section.
  assert.equal(readGamePage(whole().replace(section('## 내용물'), '## 내용물\n\n### 아이템\n\n| 이름 | 효과 |\n|---|---|\n| 젖은 종표 | 회복할 때마다 피해 |\n')).whole, true);

  // A heading shown as an example inside a code fence, or left in a comment, is not a section of the page.
  const fenced = readGamePage(without('## 손맛') + '\n```\n## 손맛\n\n예시로 적어 둔 것이라 이 문서의 섹션이 아니다.\n```\n<!-- ## 손맛\n주석 안에 남긴 것도 아니다. 충분히 긴 문장으로 적었다. -->\n');
  assert.deepEqual(fenced.sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state]), [['## 손맛', 'missing']]);
});

test('sz-eyes game page reads the page of the project it is run in, and exits 1 until the page is whole', () => {
  const project = mkdtempSync(join(tmpdir(), 'sz-game-'));
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, 'game', ...args], { cwd: project, encoding: 'utf8' });
  const none = run('page');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no page at .*\.sz\/plan\/game\.md: the plan of a game is written there first/);

  mkdirSync(join(project, '.sz/plan'), { recursive: true });
  writeFileSync(join(project, GAME_PAGE), section('## 한 줄'));
  const part = run('page');
  assert.equal(part.status, 1);
  assert.match(part.stdout, /^the plan of the game is not whole: 1 of 8 sections/);
  assert.equal(part.stdout.split('\n').filter((line) => / is not there: /.test(line)).length, 7);

  writeFileSync(join(project, GAME_PAGE), whole());
  const done = run('page');
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /^the plan of the game is whole: 8 of 8 sections/);
  assert.equal(JSON.parse(run('page', '--json').stdout).whole, true);
  // Another file can be asked about (a draft), and nothing but `page` is a command here.
  writeFileSync(join(project, 'draft.md'), section('## 한 줄'));
  assert.equal(run('page', '--file', 'draft.md').status, 1);
  assert.notEqual(run('sim').status, 0);
});

test('the skill names the sections the command checks, and gives each part of the page a check that is not its writer\'s', () => {
  const design = skill('game/design.md');
  // The headings are written once in the tool and once in the skill: a planner told one set and checked against another cannot finish.
  const named = [...design.matchAll(/^\*\*`(## [^`]+)`\*\*/gm)].map((m) => m[1]);
  assert.deepEqual(named, GAME_SECTIONS.map(([heading]) => heading));
  assert.match(design, /`sz-eyes game page` says which sections are missing or empty: run it until it says the page is whole/);
  assert.match(design, /a writer who audits their own design finds it sound/);

  // The guideline's audit list, each item now shown by something other than the planner's own answer.
  const table = design.split('## From the page to the contract')[1]!.split('\n## ')[0]!;
  for (const shown of [/\| A rule, with its figure \| a flow with the game's time held/, /a command: the game's own `sim`/, /\| The command and the page play the same rules \| a flow: one seeded run of the `sim` printed move by move \(`--trace`\)/, /a test that reads the tables, and whoever verifies reads the entries it counted as changing a rule/, /a flow with time held, and a test/, /`git show --stat`/, /\| the owner, on three pictures/])
    assert.match(table, shown);
  assert.match(table, /They do not show that the game is fun or fair to a person, and no claim says so on their figures/);
  assert.match(table, /whoever builds the game also writes the command, its players and the test that counts the pool, so whoever verifies does three things no figure does for them/);

  // What it does not carry over. One kind of game is not the law: the page asks which kind of depth, and a game
  // that ends, or has no builds, says so. What an agent cannot build is not listed: what could not be shown is, with its day.
  assert.match(design, /A section may say that the game has none of it, with the owner's words or the reason/);
  for (const kind of ['*Things that change each other*', '*Places and events somebody wrote*', "*The player's own hand*", '*Other players*']) assert.ok(design.includes(kind), kind);
  assert.match(design, /Said to the owner as what will stay unshown[^\n]+not as what cannot be made/);
  assert.match(design, /what could not be shown last month is not a rule/);
  assert.doesNotMatch(design, /Tier [123ABC]|원칙적 금지|절대 규칙|즉시 반려|80%/);
  // A named game says what the owner wants to feel; its machine is not rebuilt.
  assert.match(design, /The reference's machine is not taken: its device, the particular arrangement of one of its screens, the sequence its beats come in\. Its proportions and timings, measured on its frames, are taken/);
  // The figures the owner gave are starting values with their day, and feedback has limits a person's eyes set.
  assert.match(design, /Theirs to start from \(2026-12-01\): an ordinary hit stops the game 30 to 50 ms/);
  assert.match(design, /Nothing flashes more than three times in a second \(WCAG 2\.3\.1\)/);
  // The plan does not fix how the code is shaped.
  assert.match(design, /How it is built: field names, libraries, how events are passed\. Those are the builder's/);
});

test('a game is built so that a thousand runs are played without a screen, and its content is counted from its tables', () => {
  const game = skill('game/SKILL.md');
  assert.match(game, /^description: Use when planning, building or changing a game/m);
  assert.match(game, /\*\*Planning a game\*\*[^\n]+read `design\.md` beside this file first, whole/);
  assert.match(game, /\*\*The rules are one module that knows no page\.\*\* No element, no canvas, no timer, no `Math\.random`/);
  assert.match(game, /`<the project's own command> sim --policy <name> --runs <n> --seed <n>` prints one line of JSON/);
  assert.match(game, /It shows that the tables are not broken\. It does not show that the game is fun\./);
  assert.match(game, /Adding an item adds an entry and touches nothing of the rules/);
  assert.match(game, /one with no event and no condition only raises a number\. A test counts the pool by kind/);
  assert.match(game, /a run with feedback switched off ends in the same state as one with it on, and a test shows that/);
  assert.match(game, /`window\.__game\.state\(\)\.feedback` lists what is playing now/);
  // Whoever builds the game also writes the command, its players and the count: what shows they are honest is
  // not their figures. (Found by the review of this work in a new conversation, 2026-12-01.)
  assert.match(game, /A policy is given only what a player sees on the screen[^\n]+one that passes over a free gain so that it fails where the plan says proves nothing/);
  assert.match(game, /With `--runs 1 --trace` the command prints each move of that run and the state it ended in/);
  assert.match(game, /Run the `sim` with a seed of your own as well as the claim's: figures that hold on one seed only were fitted to it/);
  assert.match(game, /make the same moves on the page with the time held, and read the same state at the end: that is what shows the command plays the game the page plays/);
  assert.match(game, /one whose condition always holds, or whose event only adds a number, raises a number and is counted as that/);
  // What only a person can say stays theirs.
  assert.match(game, /Whether it is fun, whether the jump feels right, whether the sound is pleasant: no state says that/);
});

test('the dive, the plan of the screens and the drawing each know what differs for a game', () => {
  const dive = skill('dive/game.md');
  assert.match(dive, /one existing game it is near and the one thing it does differently from that game/);
  assert.match(dive, /a list of the kinds of game that sell is not brought in its place: such a list is a reading of games that sold, with none that failed beside them/);
  assert.match(dive, /What an agent is thought unable to build is not a reason to drop a direction or to rank it lower/);
  assert.match(dive, /what could not be \*\*shown\*\* on this machine the last time it was tried/);
  assert.match(dive, /that is what is carried, never its machine/);

  const handoff = skill('design/references/handoff.md');
  const game = handoff.split('## A game: its rules before its screens')[1]!.split('\n## ')[0]!;
  assert.ok(handoff.indexOf('## A game: its rules before its screens') < handoff.indexOf('## `.sz/plan/frame.md`'), 'a planner reads it before the frame');
  assert.match(game, /write `\.sz\/plan\/game\.md` as it says[^\n]+Run `sz-eyes game page` until it says the page is whole/);
  assert.match(game, /Section 1 ends with a line `플레이: desktop` or `플레이: phone`/);
  assert.match(game, /Section 7 lists the play scene first/);
  assert.match(game, /what that loop must have changed in what the game reports \(a figure of `window\.__game\.state\(\)`, with its value: whoever measures the prototype asks for exactly that\)/);

  const design = skill('design/SKILL.md');
  const drawn = design.split('\n## A game\n')[1]!.split('\n## ')[0]!;
  assert.match(drawn, /what its owner decides on is the play scene, played/);
  assert.match(drawn, /where the two compete for your time, the rules come first/);
  assert.match(drawn, /it is not also drawn for a phone, and each screen is shown alone at its address at that width/);
  assert.match(drawn, /No row of themes and no main-button colour to press, and the rule about a white or grey default background is not asked of a game/);
  assert.match(drawn, /--size <desktop\|phone> --out \.sz\/design\/shots --prototype --theme-by game`/);
  assert.match(drawn, /--clock --step "read:seeded=window\.__game\.seed\(1\)" --step "read:start=window\.__game\.state\(\)" --step "shot:at-0"/);
  // References are watched as play, frame by frame, and the prototype's core action is filmed the same way beside them.
  assert.match(drawn, /\*\*References are watched as play, frame by frame\.\*\* A still from a store page shows a palette, and nothing of how a game moves/);
  assert.match(drawn, /`sz-eyes film steam:<app id>` keeps the store's first film/);
  assert.match(drawn, /`sz-eyes film steam:<id>\[#<n>\] --at <seconds>` cuts each into frames in order/);
  assert.match(drawn, /how tall the player's figure stands as a share of the screen's height; how much of the screen the game's words and controls take, and where/);
  assert.match(drawn, /`sz-eyes refs add --file <sheet> --kind "<kind of game> <moment> \(프레임\)" --link "https:\/\/store\.steampowered\.com\/app\/<id>\/#film-<n>-<seconds>s" …`\. Each moment gets an address of its own/);
  assert.match(drawn, /\*\*The screen is the field\.\*\* No app bar, no page title, no panel of cards under the scene/);
  assert.match(drawn, /in a walk of its own so that the timings above stay as they are: `sz-eyes web do "<the play scene's address>" --size <size> --clock --step "read:seeded=window\.__game\.seed\(1\)" --step "<the first decision>" --step "film:core=1000"/);
  // For a game, measured proportions and timings are values taken: the rule of step 2 is said not to hold for them.
  assert.match(drawn, /What is measured on its frames is taken as values, and this is where a game parts from step 2's rule that a value never comes from the reference/);
  assert.match(drawn, /under 레퍼런스와 프레임으로 견준 것, each difference as two figures/);
  // The size of figures is read off the reference, not taken from one owner's word about another game.
  assert.doesNotMatch(drawn, /What the eye lands on first is the figures and the field, at the size the owner will see them/);
  assert.match(drawn, /How tall the figures stand against the screen is read off the reference's frames \(below\), not chosen/);
  assert.match(drawn, /--step "expect:<what the play scene's file says the loop must have changed>"/);

  // Whoever plans in a session, and whoever verifies, are pointed at the same pages.
  assert.match(skill('work/SKILL.md'), /\*\*A game is planned from its rules\.\*\*[^\n]+`\.sz\/plan\/game\.md`[^\n]+`sz-eyes game page`/);
  assert.match(skill('verify/SKILL.md'), /a claim about its balance is shown by the game's own `sim` command/);
});
