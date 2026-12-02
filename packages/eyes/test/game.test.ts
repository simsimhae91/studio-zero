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
import { copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GAME_PAGE, GAME_SECTIONS, readGamePage, renderGamePage } from '../src/game.ts';
import { IMAGE_SIZES } from '../src/image.ts';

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

// 2026-12-01 evening, the owner's auto-battler of six matches planned to the eight sections: "스테이지 진행을
// 안보여줘서 그런가? 그냥 다음 적 다음적 이런식이라 도전욕구가 없나. 적이너무 적어서그런가." The page said nothing of
// how a run rises and falls, where the player stands in it, or what is open when it ends; the prototype stopped at the
// first time two parts went off together. Taken from 쉬웨이훙, 『몰입을 설계하는 게임 기획』 (2nd ed., 2026), ch. 2–4,
// as decided in docs/decisions/2026-12-02-game-curve.md.
test('a run is planned as a line of pressure, shown stage by stage, with where the player stands on screen and something open at its end', () => {
  const design = skill('game/design.md');
  const flow = design.split('**`## 한 판의 흐름`**')[1]!.split('**`## ')[0]!;
  assert.match(flow, /give each two words, each against the stretches beside it and not on a fixed scale[^\n]+how hard it presses \(light or heavy\) and how often the player acts \(slow or fast/);
  assert.match(flow, /name the run's highest point, the squeeze just before it/);
  assert.match(flow, /Two stretches in a row with the same two words read as one/);
  // Not a rule without a way out: a game whose low is its point says so.
  assert.match(flow, /end on a high or on something left open, not on a low, unless that low is what the game is for and is written so/);
  // As much of what is ahead as the choice needs: a game whose fun is the unknown room is not told to show it.
  assert.match(flow, /what lies ahead as far as the next choice needs it \(the next opponent's face, the kind of room behind a door\), shown before the choice it bears on/);
  assert.match(design, /its row says what the player does differently in front of it/);
  // The line has figures, and the figures stop short of a feeling.
  const figures = design.split('**`## 숫자와 목표`**')[1]!.split('**`## ')[0]!;
  assert.match(figures, /for each stretch of that line, in the unit it was written in, how close the fights a build wins there are/);
  assert.match(figures, /A run whose every stage is won by the same margin is flat whatever share of runs finishes/);
  assert.match(figures, /whether that moves anyone is the owner's to say when they play it/);
  assert.match(design, /Then what is open at the moment a run ends[^\n]+A lost run leaves something too/);
  assert.match(design, /It does not stop where that choice first pays off: the player sees what the pair does, makes the next choice because of what they saw, and sees what that choice does/);
  const table = design.split('## From the page to the contract')[1]!.split('\n## ')[0]!;
  assert.match(table, /\| The run presses and lets go where 한 판의 흐름 says[^\n]+\| a command: the game's own `sim`, its figures stage by stage/);
  assert.match(table, /\| Where the player stands in the run and what comes next are on screen before each choice \| a flow with the game's time held/);
  // The command prints the figures the page asks for, and each place that plans or draws a game says the same.
  assert.match(skill('game/SKILL.md'), /at which stage the others ended and what ended them \(the enemy, the event\), for each stretch of the page's line \(a stage, a floor or a fight, as the page counts it\) the middle margin of the fights won there/);
  assert.match(skill('game/scene.md'), /carried on to the next choice made because of what the first showed and to what that one does/);
  assert.match(skill('game/frame.md'), /the second choice made because of what the first showed/);
  assert.match(skill('work/SKILL.md'), /how a run rises and falls and where the player stands in it[^\n]+carried on to the next choice made because of what the first showed/);
  const build = readFileSync(new URL('plugin/workflows/build.js', root), 'utf8');
  assert.match(build, /that a run presses and lets go where the page's line of 한 판의 흐름 says[^\n]+by the \\`sim\\` command's figures stage by stage; that where the player stands in the run and what comes next are on screen before each choice, by a flow with the time held;/);
  assert.match(build, /how a run rises and falls and what is still open when it ends/);
  // What the book sells with is not brought in: none of its ways of making a player pay or stay is a rule here.
  assert.doesNotMatch(design, /VIP|가챠|뽑기|stamina|스태미나|loss aversion|손실 회피|decoy|미끼/i);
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

  // A game's frame and scene are planned and drawn by pages of sz:game, not by sections inside the web's skills.
  const game = skill('game/frame.md');
  assert.match(game, /in the format of `\.\.\/design\/references\/handoff\.md` \(from this skill's folder\): its sections `\.sz\/plan\/frame\.md`, `\.sz\/plan\/screens\/<NN>-<id>\.md` and "What is not written", and nothing above them/);
  assert.match(skill('design/references/handoff.md'), /^## `\.sz\/plan\/frame\.md`: written first[\s\S]+^## `\.sz\/plan\/screens\/<NN>-<id>\.md`[\s\S]+^## What is not written$/m);
  assert.match(game, /write `\.sz\/plan\/game\.md` as it says[^\n]+Run `sz-eyes game page` until it says the page is whole/);
  assert.match(game, /Section 1 ends with a line `플레이: desktop` or `플레이: phone`/);
  assert.match(game, /Section 7 lists the play scene first/);
  assert.match(game, /what that loop must have changed in what the game reports \(a figure of `window\.__game\.state\(\)`, with its value: whoever measures the prototype asks for exactly that\)/);

  const drawn = skill('game/scene.md');
  assert.match(drawn, /It is a game's whole drawing stage: `sz:design` and `sz:taste` are how an app's screens are drawn \(their parts, their themes, their handbooks\), and nothing of them is read for a game\./);
  assert.match(drawn, /The play scene first: one whole loop on the page's real rules/);
  assert.match(drawn, /Where the rules and the look compete for your time, the rules come first/);
  assert.match(drawn, /Each state has its id as an address \(`prototype\.html#PL-01`\) that shows it alone, at the game's size/);
  assert.match(drawn, /the game is not also drawn for the other one, and it does not scroll/);
  assert.doesNotMatch(drawn, /주 버튼 색|data-theme|\?t=|handbook-/, 'nothing of an app\'s themes or handbooks is restated to be set aside');
  assert.match(drawn, /--size <desktop\|phone> --out \.sz\/design\/shots --prototype --theme-by game/);
  assert.match(drawn, /--clock --step "read:seeded=window\.__game\.seed\(1\)" --step "read:start=window\.__game\.state\(\)" --step "shot:at-0"/);
  // References are watched as play, frame by frame, and the prototype's core action is filmed the same way beside them.
  assert.match(drawn, /## The board of scenes, watched as play\n\n[^\n]+A still from a store page shows a palette, and nothing of how a game moves/);
  assert.match(drawn, /`sz-eyes film steam:<app id>` keeps the store's first film/);
  assert.match(drawn, /`sz-eyes film steam:<id>\[#<n>\] --at <seconds>` cuts each into frames in order/);
  assert.match(drawn, /how tall the player's figure stands as a share of the screen's height; how much of the screen the game's words and controls take, and where/);
  assert.match(drawn, /write what its frames show and the figures you measured to a file, then `sz-eyes refs add --file <sheet> --kind "<kind of game> <moment> \(프레임\)" --product "<the game>" --what "<the moment, in one line>" --link "https:\/\/store\.steampowered\.com\/app\/<id>\/#film-<n>-<seconds>s" --notes <that file>`\. Each moment gets an address of its own/);
  // What the page gives `refs add` and `image make` is what the commands take: every flag `refs add` refuses to go
  // without, and a size from the list `image make` holds.
  const filed = /`(sz-eyes refs add --file [^`]+)`/.exec(drawn)![1]!;
  for (const flag of ['--kind', '--product', '--what', '--link', '--notes']) assert.ok(filed.includes(`${flag} `), flag);
  const made = /`sz-eyes image make [^`]+ --size (\S+)` \(it takes ([^;]+);/.exec(drawn)!;
  assert.ok((IMAGE_SIZES as readonly string[]).includes(made[1]!), made[1]);
  assert.deepEqual(made[2]!.split(/, | or /), [...IMAGE_SIZES]);
  assert.match(drawn, /\*\*The screen is the field, and the choice is in it\.\*\*[^\n]+No app bar, no page title, no row of cards or panel under the scene/);
  assert.match(drawn, /in a walk of its own so that the timings above stay as they are[^\n]+\n\n```\nsz-eyes web do "<the play scene's address>" --size <size> --clock --step "read:seeded=window\.__game\.seed\(1\)" --step "shot:rest-0" --step "run:1500" --step "shot:rest-1500" --step "film:rest=1000" --step "<the first decision>" --step "film:core=1000"/);
  assert.match(drawn, /The two pictures at rest being the same file \(`cmp -s`\) is a still scene\. The rest film is for a figure beside the reference's at rest, measured the same way, and not the test of stillness/);
  // A designer whose plan stops coming says so, as one drawing an app's screens does.
  assert.match(drawn, /If nothing new has come for twenty minutes, planning has failed: stop waiting, and say in what you return which states of the frame never came\./);
  assert.match(drawn, /What is measured on its frames is taken as values: how tall its figures stand/);
  assert.match(drawn, /under 레퍼런스와 프레임으로 견준 것, each difference as two figures/);
  // The size of figures is read off the reference, not taken from one owner's word about another game.
  assert.doesNotMatch(drawn, /What the eye lands on first is the figures and the field, at the size the owner will see them|a sixth of the field/);
  assert.match(drawn, /How tall the figures stand is read off the primary reference's frames \(below\) or is the size the owner gave, and is written beside that figure in `direction\.md`; it is not chosen/);
  assert.match(drawn, /--step "expect:<what the play scene's file says the loop must have changed>"/);
  // Five things a scene must show, each one looked for by whoever measures after the designer.
  const five = [...drawn.matchAll(/^(\d)\. \*\*([^*]+)\*\*/gm)].filter((m) => drawn.indexOf(m[0]) < drawn.indexOf('## The board of scenes')).map((m) => m[2]);
  assert.deepEqual(five, ['The screen is the field, and the choice is in it.', 'The cast is told apart before it is coloured.', 'One scale, read off the reference.', 'Every state stands in the world.', 'It moves, and the loop moves it.']);
  assert.match(drawn, /Where the game has figures, one drawing, `#CAST`, at the game's size: every figure of the plan side by side at one scale, with the colour taken out \(`filter: grayscale\(1\)`\)/);

  // Whoever plans in a session, and whoever verifies, are pointed at the same pages.
  assert.match(skill('work/SKILL.md'), /\*\*A game is planned from its rules\.\*\*[^\n]+`\.sz\/plan\/game\.md`[^\n]+`sz-eyes game page`/);
  assert.match(skill('verify/SKILL.md'), /a claim about its balance is shown by the game's own `sim` command/);
});

// 2026-12-01, the harbour game of the owner's own run: given `$sz:game` in a session (on Codex, with no workflow), its
// designer went from `sz:work` to `sz:design`, `sz:taste` and the web handbook, and drew an app bar over the sea,
// three cards under it and a receipt alone on an empty harbour. The routing is in the skills themselves, so a session
// that reads them is sent where the workflow's agents are: a game's scene by `scene.md`, nothing of a game in the web's.
test('a game is sent to its own pages by the skills themselves, and the web\'s drawing skills hold no rule of a game', () => {
  const body = (text: string): string => text.replace(/^---\n[\s\S]*?\n---\n/, '');
  for (const name of ['design/SKILL.md', 'design/references/handoff.md', 'taste/SKILL.md', 'taste/references/handbook-phone.md', 'taste/references/handbook-web.md'])
    assert.doesNotMatch(body(skill(name)), /^#+ [^\n]*game|^- \*\*A game|sz:game|game\.md|play scene|플레이:|window\.__game/im, name);
  // Their descriptions are what a session chooses a skill by: each sends a game away.
  assert.match(skill('design/SKILL.md'), /^description: [^\n]+, and not for a game \(its frame and its scene are sz:game's\)\.$/m);
  assert.match(skill('taste/SKILL.md'), /^description: Use when building or changing anything a person looks at \(a screen, a page\) [^\n]+Not for a game \(its scene is sz:game's\)/m);
  assert.match(skill('game/SKILL.md'), /^description: [^\n]+how its scene is drawn and what it must show before its owner sees it/m);
  assert.match(skill('game/SKILL.md'), /Its frame is planned as `frame\.md` beside this file says, and its scene is drawn, played and measured as `scene\.md` says: those two take the place of `sz:design` and `sz:taste`, which are how an app's screens are drawn and are not read for a game\./);
  const work = skill('work/SKILL.md');
  assert.match(work, /The paragraph above holds for a game with its own pages: its frame and screens are planned as `frame\.md` of `sz:game` says, and its board, its drawing and their measure are as its `scene\.md` says; `sz:design` and `sz:taste` are how an app's screens are drawn, and are not read for a game\./);
  assert.match(work, /for a game, `scene\.md` of `sz:game` where these say `sz:taste`\)/);
  // No page still points a game at a section that is no longer there.
  for (const name of globSync('plugin/skills/**/*.md', { cwd: fileURLToPath(root) }))
    assert.doesNotMatch(readFileSync(new URL(name, root), 'utf8'), /"A game"|section "A game|A game: its rules before its screens/, name);
});

// The owner bought Aseprite and asked for the figures to go through it ("aseprite도 안쓴거같고"). What `scene.md` tells
// a designer to run is run here as written, on a cast Aseprite draws itself on an opaque ground, as a picture made
// for a scene comes. Found only by running it: `sprite:resize{ size = …, method = … }` leaves a sprite of 1 by 1; a
// `--script-param` given after `--script` reaches the script as nothing; and an opaque picture indexed before its
// ground is cleared maps the ground to a colour of the figure, which trimming then cuts into. Aseprite answers 0 even
// when it found no file, so each line is held to the file it writes.
const ASEPRITE = [process.env.ASEPRITE, '/Applications/Aseprite.app/Contents/MacOS/aseprite', spawnSync('sh', ['-c', 'command -v aseprite'], { encoding: 'utf8' }).stdout.trim()].find((path) => path && existsSync(path));
test('the Aseprite lines of scene.md run as written: a flat ground cleared, one shared palette, trimmed, brought to its pixel height, its poses as frames, its sheet and its gif', { skip: ASEPRITE ? false : 'Aseprite is not on this machine' }, () => {
  const ase = ASEPRITE!;
  const dir = mkdtempSync(join(tmpdir(), 'sz-aseprite-'));
  for (const folder of ['assets/raw', 'assets/sheets', 'tools']) mkdirSync(join(dir, folder), { recursive: true });
  copyFileSync(new URL('plugin/skills/game/pack.lua', root), join(dir, 'tools/pack.lua'));
  writeFileSync(join(dir, 'assets/palette.gpl'), 'GIMP Palette\nName: harbour\n#\n  0   0   0\tclear\n 25  24  39\tink\n207  88  69\tcoat\n128 171 164\tmint\n230 210 170\tsand\n');
  // The cast as one picture, 80 by 30 on a sand ground: one figure in two poses, a body and a head of its own colour.
  writeFileSync(join(dir, 'cast.lua'), [
    'local s = Sprite(80, 30, ColorMode.RGB)',
    'local img = s.cels[1].image',
    'local function box(x0, y0, x1, y1, r, g, b) for y = y0, y1 do for x = x0, x1 do img:drawPixel(x, y, app.pixelColor.rgba(r, g, b, 255)) end end end',
    'box(0, 0, 79, 29, 232, 208, 168)',
    'box(10, 8, 21, 27, 200, 90, 70); box(13, 3, 18, 9, 120, 170, 160)',
    'box(51, 8, 62, 27, 200, 90, 70); box(55, 3, 60, 9, 120, 170, 160)',
    's:saveAs(app.params.out)',
  ].join('\n'));
  const ran = (argv: string[], writes: string): void => {
    const done = spawnSync(ase, argv, { cwd: dir, encoding: 'utf8', timeout: 60_000 });
    assert.ok(done.status === 0 && existsSync(join(dir, writes)), `${argv.join(' ')}\n${done.stdout}${done.stderr}`);
  };
  ran(['-b', '--script-param', 'out=cast.png', '--script', 'cast.lua'], 'cast.png');
  const scene = skill('game/scene.md');
  const words = (line: string): string[] => line.replace('$ASE ', '').replaceAll('<name>', 'crew').replace('<pixel height>', '8').replace('<ms a frame>', '120').split(' ');
  // Step 1: the two poses cut from the cast to numbered files.
  const crop = /`(\$ASE -b cast\.png --crop <x>,<y>,<width>,<height> --save-as assets\/raw\/<name>\.png)`/.exec(scene)![1]!;
  ran(words(crop.replace('<x>,<y>,<width>,<height>', '0,0,40,30').replace('<name>.png', '<name>1.png')), 'assets/raw/crew1.png');
  ran(words(crop.replace('<x>,<y>,<width>,<height>', '41,0,39,30').replace('<name>.png', '<name>2.png')), 'assets/raw/crew2.png');
  // Step 2: the three lines of its block, in order, the first given the first numbered picture.
  const lines = scene.split('\n').map((line) => line.trim()).filter((line) => /^\$ASE -b (assets\/raw\/|--script-param)/.test(line));
  assert.equal(lines.length, 3);
  const writes = ['assets/raw/crew.aseprite', 'assets/sheets/crew.json', 'assets/sheets/crew.gif'];
  lines.forEach((line, n) => ran(words(line.replace('in=assets/raw/<name>.png', 'in=assets/raw/<name>1.png')), writes[n]!));
  const data = JSON.parse(readFileSync(join(dir, 'assets/sheets/crew.json'), 'utf8'));
  assert.equal(data.meta.format, 'I8', 'indexed to the shared palette');
  // Both poses are frames of one sprite, each at the step given.
  assert.deepEqual(data.frames.map((f: { duration: number }) => f.duration), [120, 120]);
  // The ground is cleared before the trim: the figure, head and body, is 12 by 25 and comes to 4 by 8.
  assert.deepEqual(data.frames[0].sourceSize, { w: 4, h: 8 });
  assert.ok(existsSync(join(dir, 'assets/sheets/crew.png')));
});
