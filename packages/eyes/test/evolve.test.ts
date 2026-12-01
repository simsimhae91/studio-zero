// 2026-12-01: the game rules taken that morning were decided by hand from the owner's run and their words, and what
// was taken, changed and dropped stood in one decision record and one branch's diff. The owner's brief asked for
// that way to be a stage of its own, `/sz:evolve <domain>`, with a record a command can hold to: nine sections, a
// run or the owner's words behind it, its window written out, and no harness source older than ninety days.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
import { EVOLVE_SECTIONS, pathsIn, readRecord, renderRecord, windowOf } from '../src/evolve.ts';

const root = new URL('../../../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');
const cli = fileURLToPath(new URL('packages/eyes/src/cli.ts', root));

const DAY = '2026-12-05';
const HARNESS = '| 1 | 하네스 | Treude, Baltes, How Do Coding-Agent Harnesses Self-Evolve? | 2026-10-26 | https://arxiv.org/abs/2610.34938 | 채택 1 |';
const DOMAIN = '| 2 | 도메인 | 주인이 준 게임 기획 지침서 | 날짜 없음 | https://example.org/guideline | 채택 2 |';
const BODIES: Record<string, string> = {
  '## 실패 기록': '- 주인: "다시 돌려봤고 아직도 별로예요" (2026-12-01)\n- 계획에 빌드가 하나도 없었다.',
  '## 오늘과 창': `- 오늘: ${DAY}\n- 창: 2026-09-06 ~ ${DAY} (90일)`,
  '## 자료': ['| # | 종류 | 자료 | 날짜 | 링크 | 무엇에 쓰는가 |', '|---|---|---|---|---|---|', HARNESS, DOMAIN].join('\n'),
  '## 채택': '| 지침 | 근거 | 보여 주는 검증 |\n|---|---|---|\n| 빌드 셋을 적는다 | 자료 1 | sz-eyes game page |',
  '## 기각': '| 자료나 주장 | 왜 |\n|---|---|\n| 흥행 유형 표 | 팔린 게임만 셌다 |',
  '## 덜어낸 것': '| 무엇을 | 왜 |\n|---|---|\n| JSON 스키마 | 빌더가 정할 것이다 |',
  '## 대상 아닌 것': '- same.mjs: 게임이 아닌 실행 여섯, 프롬프트 48개, 다른 것 0개',
  '## 미검증': '- 지침서에는 날짜가 없다. 다음 게임이 첫 측정이다.',
  '## 바꾼 파일': '- plugin/skills/game/SKILL.md\n- packages/eyes/src/game.ts',
};
const section = (heading: string, body = BODIES[heading]!): string => `${heading}\n\n${body}\n`;
const whole = (change: Partial<Record<string, string>> = {}): string =>
  ['# 2026-12-05 게임: 시험', ...EVOLVE_SECTIONS.map(([heading]) => section(heading, change[heading] ?? BODIES[heading]!))].join('\n');
const states = (markdown: string, day = DAY, dir?: string) =>
  readRecord(markdown, day, dir).sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state]);
const problems = (markdown: string, day = DAY, dir?: string): string[] => readRecord(markdown, day, dir).problems;

test('a record is whole when its nine sections are there in order, each saying something', () => {
  assert.equal(EVOLVE_SECTIONS.length, 9);
  const record = readRecord(whole(), DAY);
  assert.deepEqual(record.problems, []);
  assert.equal(record.whole, true);

  const without = ['# x', ...EVOLVE_SECTIONS.filter(([h]) => h !== '## 미검증').map(([h]) => section(h))].join('\n');
  assert.deepEqual(states(without), [['## 미검증', 'missing']]);
  for (const nothing of ['-', '해당 없음', 'TBD'])
    assert.deepEqual(states(whole({ '## 기각': nothing })), [['## 기각', 'empty']], nothing);
  assert.equal(readRecord(whole({ '## 기각': '없다. 이 도메인에는 해당하지 않는다.' }), DAY).whole, true);
  assert.deepEqual(states(whole() + section('## 채택')), [['## 채택', 'twice']]);
  // One section moved is one section out of its place.
  const parts = EVOLVE_SECTIONS.map(([heading]) => section(heading));
  const moved = ['# x', ...parts.slice(0, 3), parts[4], parts[3], ...parts.slice(5)].join('\n');
  assert.equal(states(moved).length, 1);
  assert.equal(states(moved)[0]![1], 'out of order');
  // A heading with a number or a word more is not the section, and the page is told which was meant.
  const renamed = readRecord(whole().replace('## 실패 기록\n', '## 1. 실패 기록\n'), DAY);
  assert.deepEqual(renamed.sections.filter((s) => s.state !== 'there').map((s) => [s.heading, s.state, s.written]), [['## 실패 기록', 'missing', '## 1. 실패 기록']]);
  assert.match(renderRecord(renamed, 'r.md'), /## 실패 기록 is not there \(the page has "## 1\. 실패 기록": write the heading exactly as here\)/);
  // The same page in decomposed Hangul and with other line ends; a heading inside a fence or a comment is not one.
  assert.equal(readRecord(whole().normalize('NFD'), DAY).whole, true);
  assert.equal(readRecord(whole().replaceAll('\n', '\r\n'), DAY).whole, true);
  const fenced = without + '\n```\n## 미검증\n\n코드 블록 안에 적은 제목은 섹션이 아니다.\n```\n<!-- ## 미검증\n주석 안에 적은 제목도 섹션이 아니다. -->\n';
  assert.deepEqual(states(fenced), [['## 미검증', 'missing']]);
});

test('a harness source is used only inside the window, or with the run that checked it again beside its own day', () => {
  const at = (date: string, dir?: string): string[] => problems(whole({ '## 자료': BODIES['## 자료']!.replace('| 2026-10-26 |', `| ${date} |`) }), DAY, dir);
  // 2026-03-24 is 256 days before 2026-12-05.
  assert.deepEqual(at('2026-03-24'), ['자료 1 (하네스, 2026-03-24) is 256 days old at 2026-12-05: a harness principle is used only inside 90 days. Name the run that checked it again beside its own date ("2026-03-24 (재확인 2026-12-05 docs/runs/<the run>/)"), or leave it out']);
  assert.deepEqual(at('2026-09-06'), [], 'the first day of the window is inside it');
  assert.match(at('2026-09-05')[0]!, /is 91 days old at 2026-12-05/);
  // A recheck counts only with the run that did it, and that run has to be there.
  assert.match(at('2026-03-24 (재확인 2026-11-30)')[0]!, /was checked again on 2026-11-30, and no run is named beside it/);
  const dir = mkdtempSync(join(tmpdir(), 'sz-evolve-'));
  mkdirSync(join(dir, 'docs/runs/2026-11-30-recheck'), { recursive: true });
  assert.deepEqual(at('2026-03-24 (재확인 2026-11-30 docs/runs/2026-11-30-recheck/)', dir), []);
  assert.match(at('2026-03-24 (재확인 2026-11-30 docs/runs/2026-11-30-nowhere/)', dir)[0]!, /names docs\/runs\/2026-11-30-nowhere\/ as the run that checked it again, and it is not there/);
  // A harness page dated after the record's own day was not read on it.
  assert.match(at('2026-12-09')[0]!, /is dated 2026-12-09, after the record's own day/);
  const counted = readRecord(whole(), DAY).sources;
  assert.deepEqual(counted, { total: 2, harness: 1, inWindow: 1 });
});

test('a record with no run or words behind it is refused', () => {
  const said = (failure: string, dir?: string): string[] => problems(whole({ '## 실패 기록': failure }), DAY, dir);
  assert.match(said('- 얕은 것 같다. 다음에는 더 좋아질 것 같다.')[0]!, /## 실패 기록 names no run and no words: a rule is taken only after a run showed it missing/);
  assert.deepEqual(said('- `docs/runs/2026-12-01-game-plan/` 계획에 빌드가 없었다.'), []);
  assert.deepEqual(said('- `.sz/contracts/design` 시안의 느낌이 거절됐다.'), []);
  assert.deepEqual(said('- 주인: “이건 그냥 카피잖아..” (2026-12-01)'), []);
  assert.match(said('- 주인: "이건 그냥 카피잖아.." 날짜 없이')[0]!, /names no run and no words/, 'words without their day are not a record');
  // Read against a folder, a path it names has to be there: a made-up run is no run.
  const dir = mkdtempSync(join(tmpdir(), 'sz-evolve-'));
  mkdirSync(join(dir, 'docs/runs/2026-12-01-game-plan'), { recursive: true });
  mkdirSync(join(dir, 'product/.sz/contracts'), { recursive: true });
  writeFileSync(join(dir, 'product/.sz/contracts/design.json'), '{}');
  assert.deepEqual(said('- `docs/runs/2026-12-01-game-plan/`', dir), []);
  assert.deepEqual(said(`- \`${dir}/product/.sz/contracts/design\``, dir), []);
  assert.match(said('- `docs/runs/2026-12-02-made-up/`', dir)[0]!, /## 실패 기록 names docs\/runs\/2026-12-02-made-up\/, and it is not there/);
  // A made-up run beside real words is still made up (found by the review in a new conversation, 2026-12-01).
  assert.deepEqual(said('- 주인: "이건 그냥 카피잖아.." (2026-12-01)\n- docs/runs/2026-12-02-made-up/', dir), ['## 실패 기록 names docs/runs/2026-12-02-made-up/, and it is not there']);
  // A path is a word: a prefix before it, a Korean particle after it, ~ for home, an address left alone.
  assert.deepEqual(pathsIn('products/x/docs/runs/a/에서 본 것, ~/p/.sz/contracts/design. https://github.com/o/r/tree/main/docs/runs/a'), ['products/x/docs/runs/a/', `${homedir()}/p/.sz/contracts/design`]);
  mkdirSync(join(dir, 'products/x/docs/runs/a'), { recursive: true });
  assert.deepEqual(said('- products/x/docs/runs/a/에서 계획에 빌드가 없었다.', dir), []);
});

test('the window is the record\'s own day minus ninety days, and a record dated in the future is refused', () => {
  assert.deepEqual(windowOf('2026-12-05'), { from: '2026-09-06', to: '2026-12-05' });
  assert.deepEqual(windowOf('2026-12-01'), { from: '2026-09-02', to: '2026-12-01' });
  assert.deepEqual(windowOf('2027-03-01'), { from: '2026-12-01', to: '2027-03-01' });
  const window = (text: string, day = DAY): string[] => problems(whole({ '## 오늘과 창': text }), day);
  assert.deepEqual(window('- 오늘: 2026-12-05\n- 창: 2026-09-06 ~ 2026-12-05'), []);
  assert.deepEqual(window('- 오늘: 2026-12-05\n- 창: 2026-09-05 ~ 2026-12-05'), ['## 오늘과 창 starts its window on 2026-09-05, and 90 days before 2026-12-05 is 2026-09-06: 창: 2026-09-06 ~ 2026-12-05']);
  assert.match(window('- 오늘: 2026-12-05\n- 창: 2026-09-06 ~ 2026-12-04')[0]!, /ends its window on 2026-12-04, not on the day it ran/);
  assert.match(window('- 오늘: 2026-12-06\n- 창: 2026-09-07 ~ 2026-12-06')[0]!, /says 오늘: 2026-12-06, after the day it is checked \(2026-12-05\)/);
  assert.match(window('- 대략 석 달 전부터 오늘까지')[0]!, /does not say the day it ran/);
  assert.match(window('- 오늘: 2026-12-05\n- 창은 대략 3개월')[0]!, /does not write its window out: 창: 2026-09-06 ~ 2026-12-05/);
});

test('a source is a page or a path, of one of two kinds, and a row without a link is refused', () => {
  const row = (cells: string, dir?: string): string[] => problems(whole({ '## 자료': `| # | 종류 | 자료 | 날짜 | 링크 | 무엇에 쓰는가 |\n|---|---|---|---|---|---|\n${cells}` }), DAY, dir);
  assert.match(row('| 1 | 논문 | 어떤 논문 | 2026-10-26 | https://arxiv.org/abs/1 | 채택 1 |')[0]!, /자료 1 is of the kind "논문": a source is 하네스 .* or 도메인/);
  assert.match(row('| 1 | 하네스 | 어떤 글 | 날짜 없음 | https://example.org/a | 채택 1 |')[0]!, /자료 1 \(하네스\) has no date of its own/);
  assert.deepEqual(row('| 1 | 도메인 | 지침서 | 날짜 없음 | https://example.org/a | 채택 1 |'), []);
  assert.match(row('| 1 | 도메인 | 지침서 | 날짜 없음 |  | 채택 1 |')[0]!, /자료 1 has no link/);
  assert.match(row('| 1 | 도메인 | 지침서 | 날짜 없음 | example.com | 채택 1 |')[0]!, /자료 1 links "example.com": a link is an https address or a path in this repository/);
  assert.match(row('| 1 | 도메인 | 지침서 | 날짜 없음 | https://example.org/a |')[0]!, /자료 1 has 5 cells, and a row of ## 자료 has six/);
  // A link written as markdown is followed; a path in the repository has to be there.
  assert.deepEqual(row('| 1 | 도메인 | 지침서 | 날짜 없음 | [지침서](https://example.org/a) | 채택 1 |'), []);
  const dir = mkdtempSync(join(tmpdir(), 'sz-evolve-'));
  mkdirSync(join(dir, 'docs/runs/x'), { recursive: true });
  writeFileSync(join(dir, 'docs/runs/x/guideline.md'), '지침');
  assert.deepEqual(row('| 1 | 도메인 | 지침서 | 날짜 없음 | `docs/runs/x/guideline.md` | 채택 1 |', dir), []);
  assert.match(row('| 1 | 도메인 | 지침서 | 날짜 없음 | docs/runs/x/missing.md | 채택 1 |', dir)[0]!, /자료 1 links docs\/runs\/x\/missing\.md, and it is not there/);
  // A source written as a line of prose is not held to the window, so it is refused; a section with no row says why.
  const prose = (body: string): string[] => problems(whole({ '## 자료': body }));
  assert.match(prose('- 하네스: 어떤 글, 2026-03-24, https://example.org/old')[0]!, /## 자료 names an address outside its table/);
  assert.match(prose('표로 정리할 자료를 아직 고르지 못했다.')[0]!, /## 자료 has no row: write the sources as a table/);
  assert.deepEqual(prose('없다. 이번 규칙은 주인의 말과 이 저장소의 실측 위에 있다.'), []);
  // A separator of single dashes is not a row, and an escaped pipe stays in its cell.
  assert.deepEqual(row('|-|-|-|-|-|-|\n| 1 | 도메인 | 지침서 \\| 2판 | 날짜 없음 | https://example.org/a | 채택 1 |'), []);
});

test('sz-eyes evolve check reads a record file, exits 1 until it is whole, and prints the counts', () => {
  const project = mkdtempSync(join(tmpdir(), 'sz-evolve-'));
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, 'evolve', ...args], { cwd: project, encoding: 'utf8' });
  const none = run('check');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no record under docs\/decisions\/: the record of an evolve is written there first/);

  mkdirSync(join(project, 'docs/decisions'), { recursive: true });
  writeFileSync(join(project, 'docs/decisions/2026-11-29-other.md'), '# 다른 결정 기록\n\n## 무엇을 했나\n\n이 페이지는 evolve 기록이 아니다.\n');
  const file = join(project, 'docs/decisions/2026-12-05-game.md');
  writeFileSync(file, section('## 실패 기록') + section('## 오늘과 창'));
  const part = run('check', '--at', DAY);
  assert.equal(part.status, 1);
  assert.match(part.stdout, /^the record is not whole: 2 of 9 sections \(.*2026-12-05-game\.md\)\n/, 'the one page with ## 오늘과 창 is found');
  assert.equal(part.stdout.split('\n').filter((line) => / is not there: /.test(line)).length, 7);
  assert.match(part.stdout, /\nthe headings are written exactly so and in this order: 실패 기록 \/ 오늘과 창 \/ 자료 \/ 채택 \/ 기각 \/ 덜어낸 것 \/ 대상 아닌 것 \/ 미검증 \/ 바꾼 파일\. record\.md of the sz:evolve skill says what each holds$/m);

  writeFileSync(file, whole());
  const done = run('check', 'docs/decisions/2026-12-05-game.md', '--at', DAY);
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /^the record is whole: 9 of 9 sections, 2 sources \(1 harness, 1 of them inside the window 2026-09-06 ~ 2026-12-05\) \(/);
  const json = JSON.parse(run('check', '--file', file, '--at', DAY, '--json').stdout);
  assert.equal(json.whole, true);
  assert.deepEqual(json.sources, { total: 2, harness: 1, inWindow: 1 });
  // Checked on a day before the record's own, it is refused as dated in the future.
  const early = run('check', '--file', file, '--at', '2026-12-04');
  assert.equal(early.status, 1);
  assert.match(early.stdout, /says 오늘: 2026-12-05, after the day it is checked \(2026-12-04\)/);
  // Two records: the command asks which.
  writeFileSync(join(project, 'docs/decisions/2026-12-06-report.md'), whole());
  const two = run('check', '--at', DAY);
  assert.equal(two.status, 1);
  assert.match(two.stderr, /more than one record has this page:\n {2}.*2026-12-05-game\.md\n {2}.*2026-12-06-report\.md\nPass one with --file/);
  assert.notEqual(run('check', 'a.md', 'b.md').status, 0);
  assert.notEqual(run('record').status, 0);
  assert.match(run('check', '--at', '5 Dec').stderr, /--at takes a day, YYYY-MM-DD/);
});

test('the skill and the record page name the sections and the gates the command checks', () => {
  const record = read('plugin/skills/evolve/record.md');
  const named = [...record.matchAll(/^\*\*`(## [^`]+)`\*\*/gm)].map((m) => m[1]);
  assert.deepEqual(named, EVOLVE_SECTIONS.map(([heading]) => heading));
  for (const rule of ['(재확인 2026-11-30 docs/runs/<the run>/)', '`날짜 없음` is allowed for a `도메인` source only', '`주인: "<as they said them>" (<the day>)`'])
    assert.ok(record.includes(rule), rule);

  const skill = read('plugin/skills/evolve/SKILL.md');
  assert.match(skill, /^description: Use only when the owner asks for it, by the command \/sz:evolve/m);
  assert.doesNotMatch(skill.split('---')[1]!, /user-invocable/, 'a stage the owner starts is on their menu');
  for (const sentence of [
    'It runs when the owner asks for it, and only then. It writes no product code and starts no build: the next build is what shows whether the rules it took are right.',
    '**A rule is taken only after a run showed it missing.** No failure record, no evolve.',
    'When the owner says a run came out shallow, that is a failure record and not a request: answer what they asked, say in one line that `/sz:evolve <domain>` is what takes it into the harness, and start nothing.',
    'The day it runs is written at the top of the record, and the window is that day minus ninety days, both dates written out.',
    'Not finding a page inside the window is a finding: the record says so under what could not be shown, and the rule it would have carried waits for the next run.',
    '**Nothing is added that a later run cannot tell helped.**',
    "What other products' prompts, logs and results were before is what they are after: the run compares them and counts the differences, and a difference outside the domain's own block is not explained away.",
    "It stops before merging, before pushing anything over what was asked, and before touching the owner's Codex copy: the branch and the record are what they look at.",
    'A domain the harness has no skill for gets a folder, not a paragraph:',
  ])
    assert.ok(skill.includes(sentence), sentence);
  // The paper's own figures, as its abstract gives them.
  assert.ok(skill.includes('(2026-10-26, Treude and Baltes: in the seven evaluations where sessions without a change met the problem it targeted, two changes eliminated the targeted action, one reduced it, four showed no reduction, and some changes added work on unrelated issues.)'));
  const filters = skill.split('## 3. The five filters')[1]!.split('\n## ')[0]!;
  for (const name of ['A rule is shown by someone else', 'Implementation is dropped', 'No absolute ban without a date', "The window, and this repository's own runs", 'Nothing else moves'])
    assert.ok(filters.includes(`| ${name} |`), name);

  // The stage is on the owner's list, after the stages that were there, which keep their order.
  const route = read('plugin/hooks/route.mjs');
  assert.match(route, /\/sz:dive[\s\S]*\/sz:trial[\s\S]*\/sz:worth[\s\S]*\/sz:ship[\s\S]*\/sz:tend[\s\S]*\/sz:build \(build a product or a large request to the end with a workflow\), \/sz:evolve <domain> \(take new research on a domain[\s\S]*\)\. Never start one because/);
  const readme = read('plugin/README.md');
  assert.match(readme, /`sz:`로 뜨는 것은 이 열 개다/);
  assert.match(readme, /\| `\/sz:evolve <도메인>` \|/);
  assert.match(readme, /\| 도메인 지침을 새로 넣는다 \(부를 때만\) \| `\/sz:evolve game`/);
});
