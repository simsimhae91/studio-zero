// The saved workflow `sz:build` is a script the Workflow tool runs. Here its own logic (what it does with what
// the agents return) is run with agents that answer from a table, so no model is called.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TAKES } from '../src/room.ts';
import { Claim, Contract } from '../src/contract.ts';

type Call = { prompt: string; label: string; effort?: string; model?: string; contractId?: string; claims?: string[] };
type WorkerOptions = Omit<Call, 'prompt'>;
type MilestoneCall = (where: string | null, contract: string, prompt: string, options: WorkerOptions) => void;
type Answer = (call: Call, nth: number) => unknown;

const SOURCE = readFileSync(fileURLToPath(new URL('../../../plugin/workflows/build.js', import.meta.url)), 'utf8').replace('export const meta', 'const meta');
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...names: string[]) => (...values: unknown[]) => Promise<any>;

/** Runs the script with agents answered by the first table entry whose key starts the agent's label. */
async function run(args: unknown, answers: Record<string, Answer>, observeMilestone?: MilestoneCall): Promise<{ result: any; calls: Call[]; allCalls: Call[]; logs: string[] }> {
  const calls: Call[] = [];
  const logs: string[] = [];
  const seen = new Map<string, number>();
  const agent = async (prompt: string, opts: WorkerOptions): Promise<unknown> => {
    const call = { prompt, ...opts };
    calls.push(call);
    const key = Object.keys(answers).find((k) => opts.label.startsWith(k));
    // Most fixtures have no published criterion. The facts stage still runs once before their plan.
    if (!key && opts.label === 'facts') return { needed: false, why: 'no published criterion' };
    // Nobody set a claim aside unless the test says so: the ruling on claims still false finds the product wrong.
    if (!key && opts.label.startsWith('rule:')) return { disputed: [] };
    if (!key) throw new Error(`no answer for ${opts.label}`);
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    return answers[key]!(call, nth);
  };
  // Every run says whether the owner was asked beforehand; the tests that are not about that run as "away".
  const given = args && typeof args === 'object' && !('asked' in args) ? { asked: 'away', ...args } : args;
  const milestoneAgent = observeMilestone && ((where: string | null, contract: string, prompt: string, options: WorkerOptions) => {
    observeMilestone(where, contract, prompt, options);
    return agent(prompt, options);
  });
  const result = await new AsyncFunction('agent', 'phase', 'log', 'args', 'milestoneAgent', SOURCE)(agent, () => {}, (line: string) => logs.push(line), given, milestoneAgent);
  // Existing assertions compare the order and settings of the build stages; keep the complete trace for the pre-plan check.
  return { result, calls: calls.filter((c) => c.label !== 'facts'), allCalls: calls, logs };
}

const claim = (id: string) => ({ id, says: `${id} is true`, kind: 'test', ref: `test/${id}.test.mjs` });
const plan = (...ids: string[]) => () => ({ mode: 'extend', summary: 's', milestones: ids.map((id) => ({ id, title: `title ${id}`, builds: 'b', claims: [claim('one'), claim('two')] })) });
const built = ({ label }: Call) => ({ contractId: label.split(':')[1], summary: 'built', launch: 'PORT=$(sz-eyes port) node server.mjs' });
const closed = () => ({ report: 'r.html', closed: true, line: 'l' });

test('one fact check precedes the plan unless switched off, and unread rules are never planned as facts', async () => {
  const steps = { plan: plan('m1'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed };
  const args = { request: '요금 계산', asked: 'owner', answers: '공시 요금을 써요' };
  const ordinary = await run(args, steps);
  assert.deepEqual(ordinary.allCalls.map((c) => c.label), ['facts', 'plan', 'build:m1', 'verify:m1', 'close:m1']);
  const facts = ordinary.allCalls[0]!.prompt;
  assert.ok(facts.includes(args.request) && facts.includes(args.answers));
  assert.match(facts, /## 무엇을 정하는가[\s\S]+## 기준[\s\S]+## 예외[\s\S]+## 숫자[\s\S]+## 우리 제품에 걸리는 것[\s\S]+## 아직 못 읽은 것/);
  assert.match(ordinary.allCalls[1]!.prompt, /If `\.sz\/facts\.md` is there[\s\S]*?notReal/);
  const found = await run({ ...args, facts: 'on' }, { ...steps, facts: () => ({ needed: true, why: 'tariff', page: '.sz/facts.md' }) });
  assert.ok(found.logs.some((line) => line.includes('the fact page .sz/facts.md')));
  const silent = await run(args, { ...steps, facts: () => null });
  assert.ok(silent.logs.includes('the fact check did not answer: the plan is made without it'));
  assert.equal(silent.result.stopped, null);
  const off = await run({ ...args, facts: 'off' }, steps);
  assert.equal(off.allCalls[0]!.label, 'plan');
  assert.ok(!off.allCalls.some((c) => c.label === 'facts'));

  // What an earlier run wrote is read first, and a page that stands is used without paying for it again.
  const asked = ordinary.allCalls[0]!.prompt;
  assert.match(asked, /STEP 1 — does what an earlier run wrote still stand\?/);
  assert.match(asked, /30 days ago or less[\s\S]+?open no publisher and write nothing, not one character/);
  assert.match(asked, /write `\.sz\/facts\.none` as that one line, `<today> <the reason>`/);
  assert.match(asked, /`date \+%F`/);
  assert.match(asked, /Every quotation on it stays word for word[\s\S]+?the old one is marked as replaced, not deleted/);
  assert.match(asked, /`읽은 날` is the day of the oldest reading the page rests on: change it only when you\s+have opened again, in this run, the publisher of every quotation on the page/);
  // `on` differs from `auto` by this one block, and only by it.
  assert.ok(found.allCalls[0]!.prompt.startsWith('This run was started with facts "on"'));
  assert.ok(!asked.includes('started with facts "on"'));
  assert.equal(found.allCalls[0]!.prompt.slice(found.allCalls[0]!.prompt.indexOf('You keep the one page')), asked.slice(asked.indexOf('You keep the one page')));
  const page = { needed: true, why: 'tariff', page: '.sz/facts.md', stands: true, readOn: '2026-11-20', fixed: ['요금은 공시표를 따른다'] };
  const stood = await run(args, { ...steps, facts: () => page });
  assert.ok(stood.logs.includes('the fact page .sz/facts.md stands as it was read on 2026-11-20: not read again'), stood.logs.join('\n'));
  assert.match(stood.calls.find((c) => c.label === 'plan')!.prompt, /If `\.sz\/facts\.md` is there/);
  const none = await run(args, { ...steps, facts: () => ({ needed: false, why: '공표 기준 없음', stands: true, readOn: '2026-11-19' }) });
  assert.ok(none.logs.includes('no published rule bears on this product (settled on 2026-11-19): not looked into again'), none.logs.join('\n'));
  // Asked to read again, a check that read nothing is said to have done so.
  const ignored = await run({ ...args, facts: 'on' }, { ...steps, facts: () => page });
  assert.ok(ignored.logs.some((line) => line.startsWith('facts: "on" asked for the publishers to be read again, and the fact check read nothing')), ignored.logs.join('\n'));
});

test('a run that only waits at the drawing and a run whose milestones are all closed do not buy the same facts twice', async () => {
  const stands = { needed: true, why: '요금표', page: '.sz/facts.md', stands: true, readOn: '2026-11-20' };
  const waiting = await run({ request: '요금 계산기' }, { facts: () => stands, plan: () => ({ mode: 'new', summary: 's', design: 'waiting', milestones: [] }) });
  assert.deepEqual(waiting.allCalls.map((c) => c.label), ['facts', 'plan']);
  assert.ok(waiting.logs.some((line) => line.includes('not read again')));
  assert.match(waiting.result.stopped, /^the prototype waits for the owner/);
  const resume = await run({ request: '이어서' }, {
    facts: () => stands,
    plan: () => ({ mode: 'continue', summary: 's', milestones: [{ id: 'm1', title: 't', builds: 'b', claims: [claim('one'), claim('two')], notReal: [], state: 'closed', contractId: 'm1' }] }),
  });
  assert.deepEqual(resume.allCalls.map((c) => c.label), ['facts', 'plan']);
  assert.ok(resume.logs.some((line) => line.includes('not read again')));
  assert.equal(resume.result.stopped, null);
});

test('a milestone an earlier run built is taken up without the plan saying how it starts', async () => {
  const ran = await run({ request: '이어서' }, {
    plan: () => ({ mode: 'continue', summary: 's', milestones: [{ id: 'm1', title: 'M1 계정', builds: 'b', claims: [claim('one'), claim('two')], notReal: [], state: 'built', contractId: 'm1-accounts' }] }),
    start: () => ({ launch: 'PORT=$(sz-eyes port) node server.mjs' }),
    build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed,
  });
  assert.deepEqual(ran.calls.map((c) => c.label), ['plan', 'start:m1', 'verify:m1', 'close:m1'], 'what was built is not built again');
  const start = ran.calls.find((c) => c.label === 'start:m1')!.prompt;
  assert.match(start, /The plan did not say how it is launched: `sz-eyes contract show m1-accounts` gives it on the line 띄우는 법/);
  assert.doesNotMatch(start, /launched like this: undefined/);
  assert.match(ran.calls.find((c) => c.label === 'verify:m1')!.prompt, /launched like this: PORT=\$\(sz-eyes port\) node server\.mjs/);
  assert.equal(ran.result.stopped, null);
});

test('the workflow does not start until it is told whether the owner was asked', async () => {
  const table = { plan: plan('m1', 'm2'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed };

  const silent = await run({ request: '택배 비교', asked: undefined }, table);
  assert.match(silent.result.error, /not started: say whether the owner was asked/);
  assert.match(silent.result.error, /AskUserQuestion/);
  assert.equal(silent.allCalls.length, 0, 'no agent runs before that is said');

  const own = await run({ request: '택배 비교', asked: 'owner' }, table);
  assert.match(own.result.error, /needs answers/, 'the session\'s own answers cannot pass as the owner\'s by being left out');

  const chose = await run({ request: '택배 비교', asked: 'owner', answers: '계정: 필요 (거래 내역 저장)' }, table);
  const planned = chose.calls.find((c) => c.label === 'plan')!.prompt;
  assert.match(planned, /What the owner answered when asked beforehand, in their words:\n계정: 필요/);
  assert.ok(chose.logs.some((l) => /planned from what the owner answered; 2 milestone\(s\) to go, expect about 40 to 60 minutes/.test(l)), chose.logs.join('\n'));

  const away = await run({ request: '택배 비교', asked: 'away', answers: '계정 없음으로 정함' }, table);
  const alone = away.calls.find((c) => c.label === 'plan')!.prompt;
  assert.match(alone, /The owner was not asked anything beforehand/);
  assert.match(alone, /its own words, not the owner's\):\n계정 없음으로 정함/, 'what the session decided is passed on as the session\'s, never as the owner\'s');
  assert.ok(away.logs.some((l) => /the owner was not asked beforehand/.test(l)));
});

test('a milestone an earlier run built is started before anyone looks at it, and a run does not go on past one that was not looked at', async () => {
  const resumedPlan = () => ({
    mode: 'continue',
    summary: 's',
    milestones: [
      { id: 'm1', title: 'M1 계정', builds: 'b', claims: [claim('one'), claim('two')], state: 'built', contractId: 'm1-accounts', launch: 'npx expo run:ios (never run yet)' },
      { id: 'm2', title: 'M2 대결', builds: 'b', claims: [claim('one'), claim('two')] },
    ],
  });
  const proven = () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] });

  // It starts: the verifier is given the command that was seen to work, not the one that was only written down.
  const ran = await run({ request: '이어서' }, { plan: resumedPlan, start: () => ({ launch: 'sz-eyes ios install $udid ios/build/app.app', summary: 'auth 라우트의 무한 루프를 고쳤다' }), build: built, verify: proven, close: closed });
  const labels = ran.calls.map((c) => c.label);
  assert.deepEqual(labels.slice(0, 4), ['plan', 'start:m1', 'verify:m1', 'close:m1']);
  assert.ok(!labels.includes('build:m1'), 'what was built is not built again');
  assert.match(ran.calls.find((c) => c.label === 'start:m1')!.prompt, /If it does not start, the cause is yours to find and to fix in the product/);
  assert.match(ran.calls.find((c) => c.label === 'verify:m1')!.prompt, /launched like this: sz-eyes ios install \$udid ios\/build\/app\.app/);
  assert.ok(labels.includes('build:m2'));

  // It cannot be started for a reason outside it: nobody waits, nobody verifies, nothing is built on top.
  const stuck = await run({ request: '이어서' }, { plan: resumedPlan, start: () => ({ launch: '', blocked: 'pod install이 2KB/s로 받다 멈춤' }), build: built, verify: proven, close: closed });
  assert.deepEqual(stuck.calls.map((c) => c.label), ['plan', 'start:m1']);
  assert.match(stuck.result.stopped, /was built by an earlier run and could not be started: pod install이 2KB\/s로 받다 멈춤.*tell the owner what it is and ask/);

  // The contract tool refuses to close a milestone most of which was not looked at: the run stops there.
  const unseen = await run(
    { request: '이어서' },
    { plan: resumedPlan, start: () => ({ launch: 'x' }), build: built, verify: () => ({ proven: ['one'], refuted: [], unchecked: [{ id: 'two', why: '앱 빌드가 없음' }] }), close: () => ({ report: 'r.html', closed: false, why: 'contract m1-accounts was not looked at: 6 of its 7 claims are unchecked' }) },
  );
  assert.ok(!unseen.calls.some((c) => c.label === 'build:m2'), 'the next milestone is not built on one that was not looked at');
  assert.match(unseen.result.stopped, /did not close: contract m1-accounts was not looked at/);
  assert.match(unseen.calls.find((c) => c.label === 'close:m1')!.prompt, /do not pass `--accepted` \(that is the owner's to say\)/);
});

test('a claim whose own words are wrong is set aside for the owner, and the run goes on', async () => {
  const table = (extra: Record<string, Answer>) => ({
    plan: plan('m1', 'm2'),
    build: built,
    close: closed,
    ...extra,
  });
  // The fixer says one claim cannot be made true; someone who built nothing reads the source and sets it aside.
  const ran = await run(
    { request: 'x' },
    table({
      verify: ({ label }: Call, nth: number) => (label === 'verify:m1' ? { proven: [], refuted: [{ id: 'one', fact: '착한택배가 X로 나옴' }, { id: 'two', fact: '합계가 0' }], unchecked: [] } : label === 'verify:m1:again' ? { proven: ['two'], refuted: [], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [], nth }),
      fix: () => ({ fixed: ['two'], notFixed: ['one: 공식 안내는 80cm라 약속대로는 만들 수 없음'] }),
      rule: () => ({ disputed: [{ id: 'one', ruling: '약속은 100cm, 세븐일레븐 안내는 80cm' }], productWrong: [] }),
    }),
  );
  assert.deepEqual(ran.calls.map((c) => c.label).slice(0, 8), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'close:m1', 'build:m2']);
  const ruling = ran.calls.find((c) => c.label === 'rule:m1')!.prompt;
  assert.match(ruling, /one: 착한택배가 X로 나옴[\s\S]*one: 공식 안내는 80cm라 약속대로는 만들 수 없음/);
  assert.match(ruling, /when in doubt it is this one[\s\S]*sz-eyes contract dispute m1 <claim id> --ruling/);
  // Only what the fixer says cannot be made true is ruled on: the claim it mended is looked at again in any case.
  // (2026-11-18: handed all three refuted claims, the arbiter ran the flows of the two just mended, 8 of its 16 minutes.)
  assert.doesNotMatch(ruling, /two: 합계가 0/, 'a claim that was mended is not handed to whoever rules');
  assert.match(ruling, /The other claims shown false at that look were mended and are looked at again after you/);
  assert.match(ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /each line of "notFixed" starts with the id of its claim and a colon/);
  // 2026-11-22: a rule test frozen with its contract expected an answer the cited source refuses. Two fixers kept it
  // passing, each look found the product wrong by the source in another case, and the milestone stayed open after
  // 304 minutes with nobody having ruled on the test. Whoever fixes says so instead, and whoever rules settles it.
  assert.match(ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /Where the claim's own figure, or a frozen test or flow it is shown by, asks for an answer that the claim's source refuses[\s\S]*no fix makes both true: do not bend the product to the figure or the check against its source, and do not leave it wrong by the source to keep a check passing[\s\S]*put it under "notFixed": the file and the case, what is expected there, and the source's sentence with its address/);
  assert.match(ruling, /Or the claim's own figure, or a frozen test or flow it is shown by, asks for an answer its source refuses and the product gives that answer: then no product is right by both, and which reading holds is the owner's to say\. Record it the same way, with the file and the case beside the source's sentence/);
  // A line that names no claim leaves every claim shown false to be ruled on, as before.
  const unnamed = await run(
    { request: 'x' },
    table({
      verify: ({ label }: Call) => (label === 'verify:m1' ? { proven: [], refuted: [{ id: 'one', fact: '착한택배가 X로 나옴' }, { id: 'two', fact: '합계가 0' }], unchecked: [] } : label === 'verify:m1:again' ? { proven: ['two'], refuted: [], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }),
      fix: () => ({ fixed: ['two'], notFixed: ['one: 공식 안내는 80cm', '약속대로는 만들 수 없는 것이 하나 더 있음'] }),
      rule: () => ({ disputed: [{ id: 'one', ruling: '약속은 100cm, 세븐일레븐 안내는 80cm' }], productWrong: [] }),
    }),
  );
  const whole = unnamed.calls.find((c) => c.label === 'rule:m1')!.prompt;
  assert.match(whole, /- one: 착한택배가 X로 나옴\n- two: 합계가 0/);
  assert.doesNotMatch(whole, /The other claims shown false at that look were mended/);
  assert.match(ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /take those pictures again from the product as you leave it/);
  assert.doesNotMatch(ran.calls.find((c) => c.label === 'verify:m1:again')!.prompt, /shown false before: one/, 'what was set aside is not looked at again');
  assert.match(ran.calls.find((c) => c.label === 'verify:m1:again')!.prompt, /These claims of the contract were shown false before: two\./);
  assert.equal(ran.result.stopped, null);
  assert.deepEqual(ran.result.forOwner, ['m1/one: 약속은 100cm, 세븐일레븐 안내는 80cm']);
  assert.deepEqual(ran.result.milestones[0].proven, ['two']);
  assert.ok(ran.logs.some((l) => /claim "one" is set aside for the owner/.test(l)));

  // Two fixes and still false, the fixer said nothing: it is ruled on once at the end, and when the product is wrong the run stops as before.
  const wrong = await run(
    { request: 'x', model: 'sonnet' },
    table({ verify: () => ({ proven: ['one'], refuted: [{ id: 'two', fact: '합계가 0' }], unchecked: [] }), fix: () => ({ fixed: [] }), close: () => ({ report: 'r.html', closed: false, line: 'l' }) }),
  );
  assert.deepEqual(wrong.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'verify:m1:again', 'fix:m1:2', 'verify:m1:again', 'rule:m1:last', 'close:m1']);
  // Whoever mends a milestone runs on the model that built it; those who verify and rule are not given one.
  assert.deepEqual(wrong.calls.map((c) => c.model), [undefined, 'sonnet', undefined, 'sonnet', undefined, 'sonnet', undefined, undefined, undefined]);
  assert.match(wrong.result.stopped, /still has 1 claim\(s\) shown false/);
  assert.deepEqual(wrong.result.forOwner, []);

  // The only false claim is set aside by the last ruling: the milestone closes and the next is built.
  const freed = await run(
    { request: 'x' },
    table({ verify: ({ label }: Call) => (label.startsWith('verify:m1') ? { proven: ['one'], refuted: [{ id: 'two', fact: '액체가 확인 필요로 나옴' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }), fix: () => ({ fixed: [] }), rule: () => ({ disputed: [{ id: 'two', ruling: '출처가 없는 기준' }] }) }),
  );
  assert.ok(freed.calls.some((c) => c.label === 'build:m2'));
  assert.equal(freed.result.stopped, null);
});

test('a builder is told to start what it built, and a phone app is shown in a browser until the pass that puts it on the phone', async () => {
  const { calls } = await run({ request: '다이어트 배틀 앱' }, { plan: plan('m1'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed });
  assert.match(calls.find((c) => c.label === 'build:m1')!.prompt, /Start the product yourself with one command and see it running before you return/);
  assert.match(calls.find((c) => c.label === 'build:m1')!.prompt, /A milestone that has never run is not built/);
  const planned = calls.find((c) => c.label === 'plan')!.prompt;
  assert.match(planned, /it is built so that the same app runs in a browser, and until the last pass it is shown there, at phone size/);
  assert.match(planned, /Only when the toolkit cannot run in a browser does the first pass begin with the empty app running on a simulator/);
});

test('a new product is planned twice: its first pass alone, and what comes after it once that stands', async () => {
  const cut = { id: 'm1', title: '첫 판', builds: '온 제품을 가장 얇게', claims: [claim('one'), claim('two')] };
  const deep = (id: string) => ({ id, title: `깊이 ${id}`, builds: 'b', claims: [claim('one'), claim('two')] });
  const proven = () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] });
  const twice = (second: unknown) => (_call: Call, nth: number) =>
    nth === 0 ? { mode: 'new', summary: 's', milestones: [cut], later: [{ title: '대결 깊이', what: '빈 상태와 실패' }, { title: '폰에서', what: '네이티브 빌드' }] } : second;

  const ran = await run({ request: '다이어트 배틀 앱' }, { plan: twice({ mode: 'continue', summary: 's', milestones: [{ ...cut, state: 'closed' }, deep('m2'), deep('m3')] }), build: built, verify: proven, close: closed });
  assert.deepEqual(ran.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'close:m1', 'plan:after', 'build:m2', 'verify:m2', 'close:m2', 'build:m3', 'verify:m3', 'close:m3']);
  const first = ran.calls.find((c) => c.label === 'plan')!.prompt;
  assert.match(first, /\*\*The first pass\*\* is the one milestone you return: the whole product, at the quality it will be used at, built in one stretch/);
  assert.match(first, /a flow \(name the file it will be kept in: whoever verifies writes it\), a test of what is pure rule \(written before the code\)/);
  assert.match(first, /Nothing pretends/);
  assert.doesNotMatch(first, /This run has just built and closed the product's first pass/);
  const firstBuild = ran.calls.find((c) => c.label === 'build:m1')!.prompt;
  assert.match(firstBuild, /This milestone is the product's first pass: all of it, in one stretch, by you/);
  assert.match(firstBuild, /commit with a message that begins \\?"look:\\?"/);
  assert.match(firstBuild, /Do not write the flows: whoever verifies writes each of them on the product as it stands/);
  // The builder says when it stands, so that the owner can be shown it while it is verified, and the run says so too.
  assert.match(firstBuild, /Then say that it stands: `sz-eyes contract built m1 --launch "<that command, and where it is seen>"`/);
  assert.ok(ran.logs.some((l) => /^BUILT: "첫 판" stands and is being verified\. It can be looked at now: PORT=\$\(sz-eyes port\) node server\.mjs/.test(l)), ran.logs.join('\n'));
  assert.doesNotMatch(firstBuild, /Write the oracle first/);
  const laterBuild = ran.calls.find((c) => c.label === 'build:m2')!.prompt;
  assert.doesNotMatch(laterBuild, /This milestone is the product's first pass/);
  // Work on a product that stands is checked the same way: its builder writes the tests of pure rule first and
  // leaves the flows to whoever verifies. (2026-11-18: a phone milestone's builder wrote its flows before the
  // code, drove a simulator against them for 92 minutes, and ten of them were then ruled wrong one by one.)
  assert.doesNotMatch(laterBuild, /Write the oracle first/);
  assert.match(laterBuild, /Write first only the tests of what is pure rule[\s\S]*Do not write the flows: whoever verifies writes each of them on the product as it stands/);
  assert.match(laterBuild, /where the product's screens were drawn before it was built \(`\.sz\/design\/direction\.md` is there\), the look is the one drawn/, 'a later milestone keeps to the drawing');
  assert.match(ran.calls.find((c) => c.label === 'verify:m1')!.prompt, /The flows of this contract have not been written[\s\S]*sz-eyes contract add-check m1 --frozen/);
  assert.match(ran.calls.find((c) => c.label === 'verify:m2')!.prompt, /The flows of this contract have not been written[\s\S]*sz-eyes contract add-check m2 --frozen/);
  assert.match(ran.calls.find((c) => c.label === 'plan:after')!.prompt, /This run has just built and closed the product's first pass[\s\S]*go through the pictures of every area and what its verifiers noticed[\s\S]*what the owner has said since the first pass comes before the spec/);
  assert.ok(ran.logs.some((l) => /After it, planned when it stands: 대결 깊이 \/ 폰에서/.test(l)), ran.logs.join('\n'));
  assert.ok(ran.logs.some((l) => /^FIRST PASS READY\. The whole product can be looked at now: PORT=\$\(sz-eyes port\) node server\.mjs\. Every screen: r\.html/.test(l)), ran.logs.join('\n'));
  assert.ok(ran.logs.some((l) => /planned after the first pass: 2 milestone\(s\): 깊이 m2 \/ 깊이 m3/.test(l)));
  assert.equal(ran.result.stopped, null);
  assert.deepEqual(ran.result.milestones.map((m: { id: string }) => m.id), ['m1', 'm2', 'm3']);
  assert.deepEqual(ran.result.notBuilt, []);

  // A run asked to end with its first pass does not plan what comes after: the run that builds it plans it.
  const capped = await run({ request: 'x', maxMilestones: 1 }, { plan: twice({ mode: 'continue', summary: 's', milestones: [{ ...cut, state: 'closed' }, deep('m2')] }), build: built, verify: proven, close: closed });
  assert.deepEqual(capped.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.equal(capped.result.stopped, null);
  assert.deepEqual(capped.result.notBuilt, ['대결 깊이', '폰에서']);

  // A planner that returns the later work as milestones at once: only the first pass is built from that plan.
  const eager = await run({ request: 'x' }, { plan: (_c: Call, nth: number) => (nth === 0 ? { mode: 'new', summary: 's', milestones: [cut, deep('m2'), deep('m3')] } : { mode: 'continue', summary: 's', milestones: [deep('m9')] }), build: built, verify: proven, close: closed });
  assert.deepEqual(eager.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'close:m1', 'plan:after', 'build:m9', 'verify:m9', 'close:m9']);

  // Nothing comes back from the second plan: the first pass stands, the run says what is still listed.
  const alone = await run({ request: 'x' }, { plan: twice({ mode: 'continue', summary: 's', milestones: [{ ...cut, state: 'closed' }] }), build: built, verify: proven, close: closed });
  assert.match(alone.result.stopped, /the first pass is closed, and what comes after it was not planned[\s\S]*Still listed: 대결 깊이 \/ 폰에서/);
  assert.deepEqual(alone.result.milestones.map((m: { id: string }) => m.id), ['m1']);

  // The first pass does not close: nothing after it is planned, and what was listed is reported as not built.
  const broke = await run({ request: 'x' }, { plan: twice(null), build: built, fix: () => ({ fixed: [] }), verify: () => ({ proven: ['one'], refuted: [{ id: 'two', fact: '합계가 0' }], unchecked: [] }), close: () => ({ report: 'r.html', closed: false, line: 'l' }) });
  assert.ok(!broke.calls.some((c) => c.label === 'plan:after'));
  assert.deepEqual(broke.result.notBuilt, ['대결 깊이', '폰에서']);

  // A run that takes up a product whose first pass never closed: the first pass again, then the plan after it.
  const resumed = await run(
    { request: '이어서' },
    { plan: (_c: Call, nth: number) => (nth === 0 ? { mode: 'continue', summary: 's', milestones: [{ ...cut, first: true }], later: [{ title: '대결 깊이', what: 'w' }] } : { mode: 'continue', summary: 's', milestones: [{ ...cut, state: 'closed' }, deep('m2')] }), build: built, verify: proven, close: closed },
  );
  assert.deepEqual(resumed.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'close:m1', 'plan:after', 'build:m2', 'verify:m2', 'close:m2']);
  assert.match(resumed.calls.find((c) => c.label === 'build:m1')!.prompt, /This milestone is the product's first pass/);
  assert.ok(resumed.logs.some((l) => /^continuing\. First pass: 첫 판\. After it, planned when it stands: 대결 깊이/.test(l)), resumed.logs.join('\n'));

  // A milestone with much to show is looked at by several verifiers at once, each with claims and a copy of the
  // product of its own. How many, and which claims each has, goes by what the claims cost to show: a flow or a
  // look is three tests' worth. (2026-11-17: twenty claims cut in three by their order gave one verifier seven
  // flows and 74 minutes, the others 45 and 61; the fix waited for the slowest.)
  const many = Array.from({ length: 10 }, (_, k) => ({ ...claim(`c${k + 1}`), kind: 'flow', ref: `flows/c${k + 1}.flow` }));
  const big = await run(
    { request: 'x' },
    {
      plan: () => ({ mode: 'new', summary: 's', milestones: [{ id: 'm1', title: '첫 판', builds: 'b', claims: many }] }),
      build: built,
      verify: ({ label, prompt }: Call) => {
        if (label === 'verify:m1:1of3') return { proven: ['c1', 'c2', 'c3', 'c9'], refuted: [], unchecked: [], stood: 0, noticed: ['첫째가 본 것'] };
        if (label === 'verify:m1:2of3') return { proven: ['c5', 'c6'], refuted: [{ id: 'c7', fact: '합계가 0' }], unchecked: [{ id: 'c8', why: '키가 없음' }] };
        if (label === 'verify:m1:3of3') return { proven: ['c9'], refuted: [], unchecked: [] };
        return { proven: ['c7'], refuted: [], unchecked: [], prompt };
      },
      fix: () => ({ fixed: ['c7'] }),
      close: closed,
    },
  );
  // After the fix the look is shared too, by fewer: the flows are written, and each verifier shows its own claims
  // again. (2026-11-18: one verifier took 33 minutes over 17 claims at the second look, the fix behind it.)
  assert.deepEqual(big.calls.filter((c) => c.label.startsWith('verify')).map((c) => c.label), ['verify:m1:1of3', 'verify:m1:2of3', 'verify:m1:3of3', 'verify:m1:again:1of2', 'verify:m1:again:2of2']);
  assert.deepEqual(big.calls.filter((c) => c.label.startsWith('verify:')).map((c) => c.claims), [
    ['c1', 'c2', 'c3'], ['c4', 'c5', 'c6', 'c7'], ['c8', 'c9', 'c10'],
    ['c1', 'c2', 'c3', 'c4', 'c5'], ['c6', 'c7', 'c8', 'c9', 'c10'],
  ], 'without a milestone agent each verifier receives exactly its own claims, including after a fix');
  const [againFirst, againSecond] = ['verify:m1:again:1of2', 'verify:m1:again:2of2'].map((label) => big.calls.find((c) => c.label === label)!.prompt);
  assert.match(againSecond!, /This is a second look, after a fix\. These claims of the contract were shown false before: c7\. Check each from the start/);
  // Where new cases are tried is said to both; a verifier whose share holds nothing shown false is not pointed at claims "named above".
  assert.match(againSecond!, /only where the fix reached: on the claims named above as shown false before, and on any other claim of yours whose screens or rules the fix changed/);
  assert.match(againFirst!, /only where the fix reached: on any claim of yours whose screens or rules the fix changed/);
  assert.doesNotMatch(againFirst!, /named above as shown false before/);
  assert.match(againSecond!, /You are one of 2 verifiers[\s\S]*Yours are these claims: c6, c7, c8, c9, c10\. Give a verdict to these and to no other\. Do not show again what stood before this work/);
  assert.match(againSecond!, /show again your other claims, each by its own flow, test or command; flows that would get in each other's way/);
  assert.doesNotMatch(againSecond!, /whole check command|noticed outside the claims/, 'the whole check and what was noticed before are the first verifier\'s');
  assert.match(againSecond!, /Under "noticed" return only what you notice that is new/);
  assert.doesNotMatch(againFirst!, /were shown false before/, 'a verifier with no mended claim of its own only shows its claims again');
  assert.match(againFirst!, /Yours are these claims: c1, c2, c3, c4, c5\./);
  assert.match(againFirst!, /show again your other claims, each by its own flow, test or command, and what stood before this work \(`sz-eyes standing`\) with the project's quick checks/);
  assert.match(againFirst!, /this was noticed outside the claims: \[첫째가 본 것\]/);
  // What was noticed where the fix did not reach is returned as it is, not walked to again.
  assert.match(againFirst!, /One that lies where the fix did not reach is still so: return it as it is, without walking to it again\. Walk again only to those on a screen or in a rule the fix changed, and drop one the fix has ended\. Under "noticed" return those that are still so and whatever you notice that is new/);
  assert.match(againFirst!, /Start a copy of the product of your own/);
  const second = big.calls.find((c) => c.label === 'verify:m1:2of3')!.prompt;
  assert.match(second, /You are one of 3 verifiers[\s\S]*Yours are these claims: c4, c5, c6, c7\. Give a verdict to these and to no other\. Do not show again what stood before this work/);
  assert.match(second, /Start a copy of the product of your own, on a port of your own and with a place of its own for what it stores/);
  assert.match(second, /if it runs on a simulator, a simulator of your own/);
  assert.match(second, /`sz-eyes copy <a folder outside the project>` makes one from what is committed/);
  // Ten tests are one verifier's work; thirteen flows, two looks over every screen and four small checks are five's.
  const shares = async (claims: unknown[]): Promise<string[][]> => {
    const looked = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', milestones: [{ id: 'm1', title: '첫 판', builds: 'b', claims }] }), build: built, verify: () => ({ proven: [], refuted: [], unchecked: [] }), close: closed });
    return looked.calls.filter((c) => c.label.startsWith('verify')).map((c) => (/Yours are these claims: ([^.]*)\./.exec(c.prompt)?.[1] ?? 'all').split(', '));
  };
  assert.deepEqual(await shares(Array.from({ length: 10 }, (_, k) => claim(`t${k + 1}`))), [['all']]);
  const flow = (id: string, says = `${id} is true`) => ({ id, says, kind: 'flow', ref: `e2e/${id}.sh` });
  const diet = [claim('rules'), claim('tips'), flow('signin'), { id: 'kakao', says: 'the owner signs in', kind: 'owner', ref: 'the app' }, ...['weigh', 'edge', 'random', 'invite', 'ai', 'battle', 'result', 'rank', 'collect', 'log', 'kept'].map((id) => flow(id)), { id: 'strangers', says: 's', kind: 'command', ref: 'c' }, { id: 'ops', says: 'o', kind: 'command', ref: 'c' }, { id: 'as-drawn', says: 'every screen is built as drawn', kind: 'look', ref: 'pairs' }, flow('limits', 'every screen holds at its limits'), { id: 'feel', says: 'the owner says it is the app', kind: 'owner', ref: 'the app' }];
  assert.deepEqual(await shares(diet), [['rules', 'tips', 'signin', 'kakao', 'weigh', 'edge'], ['random', 'invite', 'ai'], ['battle', 'result', 'rank', 'collect'], ['log', 'kept', 'strangers', 'ops'], ['as-drawn', 'limits', 'feel']]);
  assert.match(big.calls.find((c) => c.label === 'verify:m1:1of3')!.prompt, /You are also the one who shows again what stood before this work/);
  const entry = big.result.milestones[0];
  assert.deepEqual([...entry.proven].sort(), ['c1', 'c2', 'c3', 'c5', 'c6', 'c7', 'c9'], 'a verdict counts only from the verifier that was given the claim (c9 from the first is not taken), and c7 is proven after its fix');
  assert.deepEqual(entry.unchecked.map((u: { id: string }) => u.id).sort(), ['c10', 'c4', 'c8'], 'a claim its verifier said nothing about has not been looked at');

  // A product with nothing after its first pass is built from one plan.
  const small = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', milestones: [cut] }), build: built, verify: proven, close: closed });
  assert.deepEqual(small.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
});

test('a claim about every screen is shown once at the product\'s limits, mended wherever the same thing is shown, and a second look runs the whole check once', async () => {
  const cut = { id: 'm1', title: '첫 판', builds: '온 제품', claims: [claim('one'), claim('two')] };
  const first = { proven: ['one'], refuted: [{ id: 'two', fact: '12자 닉네임이 대결 화면과 피드에서 잘린다' }], unchecked: [] };
  const ran = await run({ request: '다이어트 배틀 앱' }, {
    plan: (_call, nth) => (nth === 0 ? { mode: 'new', summary: 's', milestones: [cut], later: [] } : { mode: 'continue', summary: 's', milestones: [{ ...cut, state: 'closed' }] }),
    build: built, fix: () => ({ fixed: ['two'] }), verify: (_call, nth) => (nth === 0 ? first : { proven: ['two'], refuted: [], unchecked: [] }), close: closed,
  });
  const planned = ran.calls.find((c) => c.label === 'plan')!.prompt;
  assert.match(planned, /A claim about every screen \(nothing cut off, nothing that scrolls sideways, nothing to press smaller than 44px\) is a claim at the product's limits/);
  assert.match(planned, /the spec states each limit[\s\S]*shown by a flow that fills every field with its longest value and measures every screen in every state/);
  assert.match(ran.calls.find((c) => c.label === 'build:m1')!.prompt, /Before you return, fill every field with the longest value the spec allows and look at every screen at phone size[\s\S]*mend it wherever the same thing is shown/);
  const look = ran.calls.find((c) => c.label === 'verify:m1')!.prompt;
  assert.match(look, /A claim about every screen at the product's limits is one flow too: it fills every field a person can type into[\s\S]*prints every finding above minor with its screen, and fails when there is one/);
  assert.match(look, /Report every finding it prints, not the first/);
  const mend = ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt;
  assert.match(mend, /mend the cause wherever the same thing is shown, not only in the place named, and run that claim's flow over the whole product until it reports nothing before you return/);
  // Whoever mends runs the checks of what it mended and the quick ones; the rest is run once, by whoever looks
  // again. (2026-11-17: a fixer ran sixteen flows one after another and waited 48 of its 74 minutes on them; the
  // verifier then ran them all again.)
  assert.match(mend, /Run the check of each claim you were handed until it passes[\s\S]*the project's quick checks \(its type check and its tests of pure rule\)\. Do not run the other flows/);
  assert.doesNotMatch(mend, /Check that what was already true still is/);
  const again = ran.calls.find((c) => c.label === 'verify:m1:again')!.prompt;
  assert.match(again, /by the project's whole check command run once where it has one, and a flow, test or command by itself only where that run failed or says nothing of a claim/);
  assert.match(again, /each on a copy of the product of its own \(`sz-eyes copy`\), at the same time and not one after another/);
  assert.doesNotMatch(again, /run once more every flow, test and command/, 'the second look is no longer told to run each check by itself');
  assert.match(again, /judged by its flow, at the limits the spec states: an input the product does not accept shows nothing about it/);
  assert.doesNotMatch(again, /The flows of this contract have not been written/, 'flows are written at the first look only');
  assert.deepEqual(ran.result.milestones[0].proven, ['one', 'two']);
});

// ---- a new product's screens, designed and shown to the owner before anything is built
const planned = { screens: ['HM-01', 'MT-01', 'RS-01'], decided: [] };
const holding = () => ({ screens: 3, hold: 3, findings: [], summary: '3 screens, 3 hold, 0 findings above minor in all; every screen holds (4 s)' });
const needed = () => ({ mode: 'new', summary: 's', design: 'needed', milestones: [] });
const drawing = (extra: Record<string, Answer> = {}): Record<string, Answer> => ({
  screens: () => planned,
  refs: () => ({ primary: '토스 (홈의 큰 숫자 하나)', kinds: ['홈', '대결'] }),
  design: () => ({ drawn: 3, idea: 'i' }),
  sweep: holding,
  ...extra,
});
const firstPass = { id: 'm1', title: '첫 판', builds: '온 제품', claims: [claim('one'), claim('two')] };
const allProven = () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] });

test("the drawing and the plan are cut from the dive brief, and what it left open is the builder's", async () => {
  const ran = await run({ request: '황천편의점', design: 'go' }, drawing({
    plan: (_call, nth) => nth === 0 ? needed() : { mode: 'new', design: 'approved', milestones: [firstPass] },
    build: built, verify: allProven, close: closed,
  }));
  const prompt = (label: string) => ran.calls.find((call) => call.label === label)!.prompt;
  for (const label of ['plan', 'screens', 'refs', 'design', 'sweep:design', 'build:m1']) {
    assert.match(prompt(label), /newest relevant dive folder[^\n]+idea\.md[^\n]+brief\.md[^\n]+same folder/);
    // A dive dug out before the product had a folder is found with the command, and is this product's only when named.
    assert.match(prompt(label), /`sz-eyes dive show`[^\n]+`~\/\.studio-zero\/dives`[^\n]+only when the request or the owner’s answers name it or its seed is plainly this product/);
    assert.doesNotMatch(prompt(label), /dive folder under `\.sz\/dive\/`/);
  }
  for (const label of ['screens', 'refs', 'sweep:design']) {
    assert.match(prompt(label), /비워 둘 것 stays open in the frame/);
    assert.doesNotMatch(prompt(label), /record the choice and a one-line reason/);
  }
  assert.match(prompt('design'), /record the choice and a one-line reason under 비워 둔 것과 정한 것/);
  assert.match(prompt('plan'), /채울 것[^\n]+비워 둘 것[^\n]+빌더가 정한다[^\n]+no claim fixes the mechanism/);
  const later = await run({ request: '이어서' }, { plan: plan('m2'), build: built, verify: allProven, close: closed });
  for (const builder of [prompt('build:m1'), later.calls.find((c) => c.label === 'build:m2')!.prompt])
    assert.match(builder, /비워 둘 것[^\n]+input, timing and implementation[^\n]+`\.sz\/map\.md`[^\n]+"blocked"/);
  const skill = (file: string) => readFileSync(new URL('../../../plugin/skills/' + file, import.meta.url), 'utf8');
  assert.match(skill('design/references/handoff.md'), /11\. \*\*비워 둔 것\.\*\*/);
  assert.match(skill('dive/SKILL.md'), /sz-eyes dive brief/);
});

test('a new product with screens is planned, drawn and measured first, and the run stops there: nothing is built before the owner has seen it', async () => {
  // The three start together: each answers only after a turn of the clock, and says which had been started by then.
  const begun: string[] = [];
  const startedWith: Record<string, string[]> = {};
  const late = (label: string, value: unknown) => {
    begun.push(label);
    return new Promise((resolve) => setTimeout(() => { startedWith[label] = [...begun]; resolve(value); }, 0));
  };
  const ran = await run(
    { request: '다이어트 배틀 앱', asked: 'owner', answers: '계정: 필요 (기록 저장)' },
    drawing({ plan: needed, screens: () => late('screens', planned), refs: () => late('refs', { primary: '토스', kinds: ['홈'] }), design: () => late('design', { drawn: 3 }) }),
  );
  assert.deepEqual(labels(ran.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design']);
  assert.equal(ran.calls.find((c) => c.label === 'sweep:design')!.contractId, 'design', 'the sweep receives its contract even without a milestone agent');
  for (const label of ['screens', 'refs', 'design']) assert.deepEqual(startedWith[label], ['screens', 'refs', 'design'], `${label} was started beside the other two, not after them`);
  assert.deepEqual(ran.calls.map((c) => [c.label, c.effort]), [['plan', undefined], ['screens', undefined], ['refs', 'high'], ['design', 'high'], ['sweep:design', 'low']]);
  // The builders' word does not move the drawing: the board and the drawing have a name of their own, and the
  // screens are planned on the plan's model.
  const drawnBy = async (model: unknown): Promise<(string | undefined)[][]> =>
    (await run({ request: 'x', model }, drawing({ plan: needed }))).calls.map((c) => [c.label, c.model]);
  assert.deepEqual(await drawnBy('sonnet'), [['plan', undefined], ['screens', undefined], ['refs', undefined], ['design', undefined], ['sweep:design', undefined]]);
  assert.deepEqual(await drawnBy({ plan: 'opus', design: 'sonnet' }), [['plan', 'opus'], ['screens', 'opus'], ['refs', 'sonnet'], ['design', 'sonnet'], ['sweep:design', undefined]]);
  const prompt = (label: string): string => ran.calls.find((c) => c.label === label)!.prompt;

  assert.match(prompt('plan'), /^Before anything else, find out where this product's design stands[\s\S]*`ls \.sz \.sz\/design` and `sz-eyes contract show design`/);
  assert.match(prompt('plan'), /"needed": `\.sz\/design\/prototype\.html` is not there[\s\S]*Return at once: mode "new"[\s\S]*no milestones\. Write no spec/);
  const screens = prompt('screens');
  assert.match(screens, /read its `references\/handoff\.md` whole/);
  assert.match(screens, /A designer starts drawing the moment `\.sz\/plan\/frame\.md` exists/);
  assert.match(screens, /What the owner answered when asked beforehand, in their words:\n계정: 필요 \(기록 저장\)/, 'the screens are planned from what the owner answered, as the spec is');
  assert.match(prompt('refs'), /do its step 1[\s\S]*and only that[\s\S]*Do not wait for the plan of the screens/);
  assert.match(prompt('refs'), /Write `\.sz\/design\/refs\.md` last/);
  // What the board was made with is said where the owner sees the run, and only when the board says it.
  assert.match(prompt('refs'), /which reference tools answered a search \(Mobbin, Refero, or the library only\)/);
  assert.ok(!ran.logs.some((line) => line.startsWith('references:')), 'a board that names no tool adds no line');
  const withTools = await run({ request: 'x' }, drawing({ plan: needed, refs: () => ({ primary: '토스', kinds: ['홈'], tools: 'library only' }) }));
  assert.ok(withTools.logs.includes('references: the board was made with library only'), withTools.logs.join('\n'));
  const designer = prompt('design');
  assert.match(designer, /until \[ -e \.sz\/plan\/frame\.md \] && \[ -e \.sz\/design\/refs\.md \]; do sleep 10; done/);
  assert.match(designer, /by yourself: start no other agent/);
  // The designer waits about ten minutes for the plan's frame and the board (9.4 of its 43 on 2026-11-17), and read the
  // handbook and looked through the picture stock only afterwards: that needs neither. The screens stay one hand's:
  // drawing them was 9 of those 43 minutes, so several hands would save four or five and cost what makes them read as one product.
  assert.match(designer, /Use the wait for what needs neither: read `sz:taste` and its handbook[^.]*and see what the owner's stock of pictures holds/);
  assert.match(designer, /you decide nothing before both are there/);
  const sweep = prompt('sweep:design');
  assert.match(sweep, /You did not draw it and you take nobody's word for it/);
  // A fresh browser measures the theme written in direction.md. Screen list, size and canonical destination stay fixed.
  assert.match(sweep, /file:\/\/\$PWD\/\.sz\/design\/prototype\.html\?t=<name>[^\n]+sz-eyes web sweep "\$drawing_url" --from \.sz\/design\/sweep\.txt --size phone --out \.sz\/design\/shots --prototype`/);
  // The sweep says itself which screens are not there. Until 2026-11-29 it counted one as holding, and whoever
  // measured was told to tell the pictures apart by `shasum`: an overview is not the same picture twice.
  assert.match(sweep, /A screen the prototype does not have shows the overview, on which nothing is cut off: the sweep says of it that it shows the overview/);
  assert.match(sweep, /Neither is shown alone at its address and neither holds/);
  assert.match(sweep, /under "same", every screen the sweep says shows the overview or the same picture as another/);
  assert.doesNotMatch(sweep, /shasum|counts it as holding/);
  assert.match(sweep, /sz-eyes contract new design --lane M --request "[^"]+" --claim "screens\|[^"]+\|command:[^"]+" --claim "feel\|[^"]+\|owner:\.sz\/design\/prototype\.html"/);
  assert.match(sweep, /`sz-eyes contract freeze design`, with no files/);
  assert.match(sweep, /sz-eyes contract claim design screens --status proven\|refuted --note "<the sweep's summary line>"/);

  assert.equal(ran.calls.some((c) => c.label.startsWith('build:')), false, 'nothing is built in this run');
  assert.match(ran.result.stopped, /^the prototype waits for the owner: nothing is built until they have seen it/);
  assert.match(ran.result.stopped, /sz-eyes contract judged design feel --verdict yes\|no --said "<their words>"[\s\S]*Then run this workflow again/);
  assert.ok(ran.logs.some((l) => /^DESIGN READY: open \.sz\/design\/prototype\.html\. 3 screen\(s\) of the plan drawn, all 3 hold/.test(l)), ran.logs.join('\n'));
  assert.deepEqual(ran.result.milestones, []);
});

test('a selected theme is measured before approval and is the reference for building and verifying', async () => {
  const waiting = await run({ request: 'r' }, drawing({ plan: needed }));
  assert.match(waiting.result.stopped, /Before recording yes[^\n]+prototype\.html\?t=<name>[^\n]+fresh temporary shots folder/);
  // The background of a theme the owner chose is theirs: the sweep before their yes judges none.
  assert.match(waiting.result.stopped, /--out <fresh temporary shots folder> --prototype --theme-by owner`[^\n]+one the sweep says shows the overview, or the same picture as another screen, is not there/);
  assert.doesNotMatch(waiting.result.stopped, /open duplicate pictures/);
  assert.match(waiting.result.stopped, /If the sweep fails[^\n]+keep the canonical pictures and direction unchanged[^\n]+stop before recording yes/);
  assert.match(waiting.result.stopped, /Only after the whole set holds[^\n]+주인이 고른 테마[^\n]+sz-eyes contract judged design feel/);
  const approved = await run({ request: 'r', design: 'go' }, {
    plan: () => ({ mode: 'new', design: 'approved', milestones: [firstPass] }),
    build: built, verify: allProven, close: closed,
  });
  assert.match(approved.calls.find((call) => call.label === 'plan')!.prompt, /designer’s measured theme if there is no owner choice/);
  for (const label of ['build:m1', 'verify:m1']) {
    const prompt = approved.calls.find((call) => call.label === label)!.prompt;
    assert.match(prompt, /direction\.md[^\n]+prototype\.html\?t=<name>[^\n]+아직 없음/);
    assert.match(prompt, /canonical (pictures|set) for that address/);
  }
  // A sweep of the built product is not one of a prototype: what repeats is said and not judged, and whoever verifies makes of it what the drawing says.
  const verifying = approved.calls.find((call) => call.label === 'verify:m1')!.prompt;
  assert.match(verifying, /Where the sweep says a built screen is the same picture as another and their drawings differ, the product does not show that screen at its address: name it with the one it repeats/);
  assert.doesNotMatch(verifying, /--prototype/);
});

test('a design stage run again takes up what an earlier run left: a whole plan and a board stand, and a drawing begun is gone on with', async () => {
  const ran = await run({ request: 'r', asked: 'away' }, drawing({ plan: needed, screens: () => planned, refs: () => ({ primary: '토스', kinds: ['홈'] }), design: () => ({ drawn: 3 }) }));
  const prompt = (label: string): string => ran.calls.find((c) => c.label === label)!.prompt;
  assert.match(prompt('screens'), /If `\.sz\/plan\/screens\/DONE` is there, the plan is whole: write nothing/);
  assert.match(prompt('screens'), /every screen already written stand as they are[^.]*: write only the screens that are missing/);
  assert.match(prompt('refs'), /if `\.sz\/design\/refs\.md` is there, an earlier run made the board and it stands: search nothing/);
  assert.match(prompt('design'), /if `\.sz\/design\/prototype\.html` is there when you start[^]*keep its direction, its tokens, its parts and every screen it has, and draw only what is missing/);
});

test('screens the measurement finds wanting are mended by the part, twice at most, and the run stops naming those that still do not hold', async () => {
  const wanting = { screens: 3, hold: 1, findings: [{ screen: 'HM-01', found: '12자 닉네임이 잘린다' }, { screen: 'RS-01', found: '시안에 없는 화면: 개요가 보인다' }], summary: '3 screens, 1 holds' };
  const mended = await run({ request: 'x' }, drawing({ plan: needed, sweep: (_c, nth) => (nth === 0 ? wanting : holding()), fix: () => ({ changed: '행 부품의 이름 칸' }) }));
  assert.deepEqual(labels(mended.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design', 'fix:design:1', 'sweep:design']);
  const fix = mended.calls.find((c) => c.label === 'fix:design:1')!;
  assert.match(fix.prompt, /- HM-01: 12자 닉네임이 잘린다\n- RS-01: 시안에 없는 화면: 개요가 보인다/);
  assert.match(fix.prompt, /Mend the part, not the screen/);
  assert.match(fix.prompt, /run the same sweep yourself[\s\S]*until it reports nothing/);
  assert.equal(fix.effort, 'high');
  assert.equal(fix.model, undefined);
  const mendedBy = await run({ request: 'x', model: { design: 'sonnet' } }, drawing({ plan: needed, sweep: (_c, nth) => (nth === 0 ? wanting : holding()), fix: () => ({ changed: '행 부품의 이름 칸' }) }));
  assert.equal(mendedBy.calls.find((c) => c.label === 'fix:design:1')!.model, 'sonnet');
  assert.match(mended.result.stopped, /^the prototype waits for the owner/);
  assert.ok(mended.logs.some((l) => /^DESIGN READY/.test(l)));

  const still = await run({ request: 'x' }, drawing({ plan: needed, sweep: () => wanting, fix: () => ({ changed: '' }) }));
  assert.deepEqual(labels(still.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design', 'fix:design:1', 'sweep:design', 'fix:design:2', 'sweep:design']);
  assert.match(still.result.stopped, /still does not hold after two rounds of mending: 2 of the plan's 3 screen\(s\) do not hold: HM-01 \(12자 닉네임이 잘린다\); RS-01 \(시안에 없는 화면/);
  assert.ok(!still.logs.some((l) => /^DESIGN READY/.test(l)), 'a prototype that does not hold is not called ready');
  assert.equal(still.calls.some((c) => c.label.startsWith('build:')), false);
});

test('a screen the sweep says is not there does not hold, whatever count came back with it, and whoever mends is told which', async () => {
  // The count says every screen holds: whoever measured copied a line. What the sweep named still stands.
  const absent = { screens: 3, hold: 3, findings: [], same: [{ screen: 'RS-01', of: '(overview)' }, { screen: 'HM-01-long', of: 'HM-01' }], summary: '4 screens, 2 hold, 0 findings above minor in all; 2 screens repeat another picture; not holding: RS-01, HM-01-long (5 s)' };
  const mended = await run({ request: 'x' }, drawing({ plan: needed, sweep: (_c, nth) => (nth === 0 ? absent : holding()), fix: () => ({ changed: 'RS-01을 그렸다' }) }));
  assert.deepEqual(labels(mended.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design', 'fix:design:1', 'sweep:design']);
  const fix = mended.calls.find((c) => c.label === 'fix:design:1')!.prompt;
  assert.match(fix, /- RS-01: shows the overview, as an address the prototype has no screen for does: it is not drawn, or the file opens on this screen and not on an overview\n- HM-01-long: shows the same picture as HM-01: one of the two is not drawn at its own address/);
  assert.match(fix, /sz-eyes web sweep "\$drawing_url" --from \.sz\/design\/sweep\.txt --size phone --out \.sz\/design\/shots --prototype`/);
  assert.match(fix, /A screen of the plan that the prototype does not have is drawn now/);
  assert.deepEqual(mended.result.design.same, []);

  const still = await run({ request: 'x' }, drawing({ plan: needed, sweep: () => absent, fix: () => ({ changed: '' }) }));
  // The count that came back says every screen holds: it is not said beside the two that do not.
  assert.match(still.result.stopped, /still does not hold after two rounds of mending: RS-01 \(shows the overview, as an address the prototype has no screen for does[^)]*\); HM-01-long \(shows the same picture as HM-01: one of the two is not drawn at its own address\)\. Nothing is put before the owner/);
  assert.doesNotMatch(still.result.stopped, /0 of the plan's/);
  assert.deepEqual(still.result.design.same, absent.same);
  assert.ok(!still.logs.some((l) => /^DESIGN READY/.test(l)));
});

test('a prototype the owner has not judged yet: nothing runs, and the run says it waits for them', async () => {
  const ran = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', design: 'waiting', milestones: [] }) });
  assert.deepEqual(labels(ran.calls), ['plan']);
  assert.match(ran.result.stopped, /^the prototype waits for the owner[\s\S]*sz-eyes contract judged design feel --verdict yes\|no --said "<their words>"/);
});

test('a prototype the owner said yes to is what the first pass is planned from, built to, and held to at its first look', async () => {
  const ran = await run({ request: '다이어트 배틀 앱' }, { plan: () => ({ mode: 'new', summary: 's', design: 'approved', milestones: [firstPass] }), build: built, verify: allProven, close: closed });
  assert.deepEqual(labels(ran.calls), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
  const prompt = (label: string): string => ran.calls.find((c) => c.label === label)!.prompt;
  const planned = prompt('plan');
  assert.match(planned, /the screens are planned \(`\.sz\/plan\/frame\.md` and one file a screen under `\.sz\/plan\/screens\/`\) and drawn \(`\.sz\/design\/prototype\.html`; `\.sz\/design\/direction\.md` ends with what the builder needs: tokens, parts, each screen's parts and address\)/);
  assert.match(planned, /The spec is cut from them and does not decide again what they decided/);
  assert.match(planned, /every screen of the plan built as drawn, one claim shown by a look \(each built screen beside its picture under `\.sz\/design\/shots\/`: the same content in the same order, made of the same parts, in the same tokens\)/);
  // 2026-11-22: worded without its exception, the claim was shown false in three first passes of one product, could
  // not be made true by a fixer, and was set aside for the owner by a ruling; what no claim required stayed unlike.
  assert.match(planned, /in the same tokens\), worded with its one exception, "except where another claim of this contract requires otherwise": said of every screen and nothing more, it cannot be true beside a claim that asks for what the drawing does not have \(the words of a form the law gives, a figure its source gives\); and the claim about every screen at its limits/);
  const builder = prompt('build:m1');
  assert.match(builder, /The look first, and it is settled[\s\S]*do not settle it again/);
  assert.match(builder, /`\.sz\/design\/direction\.md` ends with what you need \(빌더에게: the tokens, the parts, each screen's parts and its address in the prototype\)/, 'the first builder is handed the design\'s direction');
  assert.match(builder, /Carry the prototype's tokens and parts: for a web product its markup and CSS as they are; for a phone app the tokens, the parts and each screen's order, written again in the toolkit/);
  assert.match(builder, /`sz:taste` is for what the design leaves open/);
  assert.doesNotMatch(builder, /The look first \(load `sz:taste`/);
  const look = prompt('verify:m1');
  assert.match(look, /take a picture of each built screen the way `sz-eyes web sweep` does[\s\S]*set it beside its drawing/);
  // What another claim requires stands, and is listed for the owner, who said yes to the drawing.
  assert.match(look, /For every difference in content, order, parts or tokens, read the contract's other claims\. Where one of them requires what the built screen has[\s\S]*the difference stands: write each, with its screen and the claim that requires it, into a file under the contract's evidence folder and name that file as this claim's evidence/);
  // What no claim requires is the claim shown false, every one of them named: that list is what gets mended.
  assert.match(look, /A difference that no claim requires is this claim shown false: name every one with its screen, not the first, because whoever mends them is handed the whole list/);
  assert.doesNotMatch(look, /A difference in content, order, parts or tokens is that claim shown false, with the screen named/);
  // The look after a fix judges the drawing the same way: the claim is mended and looked at again now, not set aside
  // with the flows that held four screens away from it (2026-11-23), and whoever looks again needs the two kinds.
  let n = 0;
  const mended = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', design: 'approved', milestones: [firstPass] }), build: built, verify: () => (n++ === 0 ? { proven: [], refuted: [{ id: 'one', fact: '네 화면이 그림과 다름' }], unchecked: [] } : allProven()), fix: () => ({ fixed: ['one'] }), close: closed });
  assert.match(mended.calls.find((c) => c.label === 'verify:m1:again')!.prompt, /For the claim that every screen is built as drawn, where it is yours[\s\S]*A difference that no claim requires is this claim shown false: name every one with its screen/);

  // A plan with no word on the design is built as before: no drawing to carry, and none to be held to.
  const plain = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', milestones: [firstPass] }), build: built, verify: allProven, close: closed });
  assert.match(plain.calls.find((c) => c.label === 'build:m1')!.prompt, /The look first \(load `sz:taste`: colour, type and spacing settled once/);
  assert.doesNotMatch(plain.calls.find((c) => c.label === 'build:m1')!.prompt, /it is settled/);
  assert.doesNotMatch(plain.calls.find((c) => c.label === 'verify:m1')!.prompt, /beside its drawing/);
});

test('a first pass built to a drawing is set beside it once by its builder, and what another claim requires stays and is said', async () => {
  const drawn = { plan: () => ({ mode: 'new', summary: 's', design: 'approved', milestones: [firstPass] }), verify: allProven, close: closed };
  const ran = await run({ request: '퇴사 점검' }, { ...drawn, build: built });
  const builder = ran.calls.find((c) => c.label === 'build:m1')!.prompt;
  // The pictures compared are taken at the end, of every state the drawing has: the early ones show the one path only.
  assert.match(builder, /Then, once, set what you built beside its drawing[\s\S]*every state the drawing has \(`\.sz\/design\/sweep\.txt` lists them, a picture of each is under `\.sz\/design\/shots\/`; a sheet of the drawing's own parts is not a screen of the product\) on the product as it now stands, at phone size[\s\S]*under `built\/`/);
  assert.match(builder, /Write down every difference in content, order, parts or tokens, with its screen/);
  assert.match(builder, /mended at the part, so that it is right on every screen made of it/);
  // The drawing is not followed against another claim: the screen stays as the claim needs it, and the owner is told.
  assert.match(builder, /A difference that another claim requires[\s\S]*is not mended toward the drawing: it stays, and you return it under "unlike"/);
  assert.match(builder, /Do not set them beside the drawing a second time: whoever verifies does[\s\S]*not to prove the claim/);
  assert.ok(builder.indexOf('Then, once, set what you built beside its drawing') > builder.indexOf('fill every field with the longest value'), 'after the look at the product\'s limits');
  assert.ok(builder.indexOf('Then, once, set what you built beside its drawing') < builder.indexOf('Do not stop to report in between'), 'and before the builder is told when it is done');
  assert.equal(ran.result.milestones[0].unlike, undefined, 'nothing is said of it when the builder returned none');

  // What the builder left unlike its drawing reaches the log and the run's result, for the owner.
  const left = [{ screen: 'DC-02', differs: 'the form has 12 fields; the drawing has 9', claim: 'form' }, { screen: '', differs: 'x', claim: 'y' }];
  const said = await run({ request: '퇴사 점검' }, { ...drawn, build: (c: Call) => ({ ...built(c), unlike: left }) });
  assert.ok(said.logs.some((l) => /1 screen\(s\) left unlike the drawing because another claim requires it: \[DC-02 \(form\): the form has 12 fields; the drawing has 9\]/.test(l)), said.logs.join('\n'));
  assert.deepEqual(said.result.milestones[0].unlike, [left[0]]);

  // Nothing was drawn: nothing to set beside. And a later milestone is not a first pass.
  const plain = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', milestones: [firstPass] }), build: built, verify: allProven, close: closed });
  assert.doesNotMatch(plain.calls.find((c) => c.label === 'build:m1')!.prompt, /beside its drawing/);
  const later = await run({ request: 'x' }, { plan: () => ({ mode: 'extend', summary: 's', design: 'approved', milestones: [{ ...firstPass, id: 'm2' }] }), build: built, verify: allProven, close: closed });
  assert.doesNotMatch(later.calls.find((c) => c.label === 'build:m2')!.prompt, /set what you built beside its drawing/);
});

test('a prototype the owner said no to is drawn again from their words alone, measured, and put before them again', async () => {
  const said = '너무 어두워요. 홈에서 내 점수가 제일 크게 보였으면 해요';
  const ran = await run({ request: 'x' }, { plan: () => ({ mode: 'new', summary: 's', design: 'again', said, milestones: [] }), design: () => ({ changed: ['색'] }), sweep: holding });
  assert.deepEqual(labels(ran.calls), ['plan', 'design:again', 'sweep:design']);
  const again = ran.calls.find((c) => c.label === 'design:again')!;
  assert.ok(again.prompt.includes(`What the owner said, in their words:\n${said}`), again.prompt);
  assert.match(again.prompt, /Change what they said and nothing they did not/);
  assert.match(again.prompt, /The plan of the screens \(`\.sz\/plan\/`\) and the reference board \(`\.sz\/design\/refs\.md`\) stand/);
  const sweep = ran.calls.find((c) => c.label === 'sweep:design')!.prompt;
  assert.match(sweep, /sz-eyes contract claim design screens --status proven\|refuted/);
  assert.match(sweep, /sz-eyes contract claim design feel --status unchecked --note/);
  assert.doesNotMatch(sweep, /sz-eyes contract new design/, 'the contract is there: it is recorded on, not made again');
  assert.match(ran.result.stopped, /^the prototype waits for the owner/);
});

test('only an owner who said to go on without seeing it lets a run go from the measured prototype into the first pass', async () => {
  const thenApproved = (_c: Call, nth: number) => (nth === 0 ? needed() : { mode: 'new', summary: 's', design: 'approved', milestones: [firstPass] });
  const ran = await run({ request: 'x', design: 'go' }, drawing({ plan: thenApproved, build: built, verify: allProven, close: closed }));
  assert.deepEqual(labels(ran.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design', 'plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.match(ran.calls[0]!.prompt, /This run was started with design "go"[\s\S]*Where you would return "waiting", return "approved"/);
  assert.match(ran.calls.find((c) => c.label === 'build:m1')!.prompt, /The look first, and it is settled/);
  assert.ok(ran.logs.some((l) => /^DESIGN READY/.test(l)));
  assert.equal(ran.result.stopped, null);

  // Without it the run stops at the prototype, the owner away or not.
  const away = await run({ request: 'x', asked: 'away' }, drawing({ plan: thenApproved, build: built, verify: allProven, close: closed }));
  assert.deepEqual(labels(away.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design']);
  assert.doesNotMatch(away.calls[0]!.prompt, /design "go"/);
  assert.match(away.result.stopped, /^the prototype waits for the owner/);
});

test('the workflow tells every agent how to launch and end things on a machine it shares', async () => {
  const { calls, result } = await run({ request: '운영 준비' }, { plan: plan('m5'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [], stood: 25, noticed: [] }), close: closed });
  assert.equal(result.stopped, null);
  for (const label of ['plan', 'build:m5']) {
    const prompt = calls.find((c) => c.label === label)!.prompt;
    assert.match(prompt, /PORT=\$\(sz-eyes port\)/, label);
    assert.match(prompt, /never by its port and never by its name/, label);
  }
  const close = calls.find((c) => c.label === 'close:m5')!.prompt;
  assert.match(close, /sz-eyes backlog done/);
  assert.match(close, /2 proven, 0 refuted, 0 unchecked; of what stood before this milestone, 25 hold, 0 broken, 0 replaced/);
});

test('after a fix, the second look decides which earlier notices are still so, and a claim it skipped stays false', async () => {
  const first = { proven: ['one'], refuted: [{ id: 'two', fact: '되살리기가 떠 있는 서버 밑의 DB를 갈아 끼운다' }], unchecked: [], stood: 31, noticed: ['서버 둘이 표시 하나를 나눠 쓴다', '대비 5.37:1'] };
  const mended = await run({ request: 'x' }, { plan: plan('m6'), build: built, fix: () => ({ fixed: ['two'] }), verify: (_call, nth) => (nth === 0 ? first : { proven: ['two'], refuted: [], unchecked: [], stood: 31, noticed: ['대비 5.37:1', '세기가 느리다'] }), close: closed });
  const second = mended.calls.find((c) => c.label === 'verify:m6:again')!.prompt;
  assert.match(second, /\[서버 둘이 표시 하나를 나눠 쓴다\] \[대비 5\.37:1\]/, 'the second look is handed what the first noticed');
  assert.deepEqual(mended.result.milestones[0].noticed, ['대비 5.37:1', '세기가 느리다'], 'what the fix ended is not reported as still there');
  assert.deepEqual(mended.result.milestones[0].proven, ['one', 'two']);
  assert.equal(mended.result.stopped, null);

  // The second look says nothing of the claim that was false: it is still false, and nothing is built on it.
  const skipped = await run({ request: 'x' }, { plan: plan('m6', 'm7'), build: built, fix: () => ({ fixed: [] }), verify: (_call, nth) => (nth === 0 ? first : { proven: [], refuted: [], unchecked: [] }), close: () => ({ report: 'r.html', closed: false, line: 'l' }) });
  assert.deepEqual(skipped.result.milestones[0].refuted.map((r: { id: string }) => r.id), ['two']);
  assert.deepEqual(skipped.result.milestones[0].noticed, first.noticed, 'a look that returned no notices leaves the earlier ones');
  assert.match(skipped.result.stopped, /still has 1 claim\(s\) shown false/);
  assert.deepEqual(skipped.result.notBuilt, ['title m7']);
  assert.equal(skipped.calls.some((c) => c.label === 'build:m7'), false);
});

test('a case a verifier tried in which the product is wrong refutes the claim it is about, and the fixer and the next look are handed the case', async () => {
  // 2026-11-22: a first pass closed, 18 proven and none false, while its verifiers had recorded as noticed that the
  // product answered "looks eligible" at 40 days of the 60 its law asks, counted days after the person had left, and
  // gave the same answer with a required date empty. Each claim was recorded proven by its own flow, which walks one
  // case; three looks carried the notices along and nobody mended them.
  const fact = '8월분을 5일 늦게 받고 9월분만 못 받았는데 40일 / 60일에서 "요건에 맞아 보여요"가 나온다';
  const first = { proven: ['one'], refuted: [{ id: 'two', fact }], unchecked: [] };
  const ran = await run({ request: 'x' }, { plan: plan('m1'), build: built, fix: () => ({ fixed: ['two'] }), verify: (_call, nth) => (nth === 0 ? first : { proven: ['two'], refuted: [], unchecked: [] }), close: closed });
  const look = ran.calls.find((c) => c.label === 'verify:m1')!.prompt;
  assert.match(look, /when you try another case and the product is wrong about the same thing[^.]*, that claim is `refuted` with your case as the fact, though its own check passes; it is not something noticed, which nobody mends before this work closes/);
  assert.match(SOURCE, /noticed: \{ type: 'array'[^\n]*a case in which the product is wrong about what a claim is about is that claim under "refuted", never here/);
  // The claim's frozen check passed all along: whoever mends it and whoever looks again need the case itself.
  const mend = ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt;
  assert.match(mend, /Where what was found is a case the claim's own check does not walk[^.]*, the check shows nothing of your fix: bring the product to that case and see it right/);
  assert.match(mend, /add the case as a test of its own, in a file no contract froze/);
  assert.match(mend, /Where a claim says something of all of a kind[^.]*: look for the others the way it found that one/);
  const again = ran.calls.find((c) => c.label === 'verify:m1:again')!.prompt;
  assert.ok(again.includes(`These claims of the contract were shown false before: two. Check each from the start, on the product as it is now, and record it with \`sz-eyes contract claim\`. What was found then: [two: ${fact}]. Where that is a case the claim's own check does not walk, the check passing shows nothing of the fix: bring the product to that case again.`), 'the next look is handed the case');
  const rules = readFileSync(fileURLToPath(new URL('../../../plugin/agents/verifier.md', import.meta.url)), 'utf8');
  assert.match(rules, /\*\*A claim you broke is refuted, though its check passes\.\*\*[^\n]*the claim is `refuted`, with your case and its figure as the fact/);
  assert.match(rules, /what shows the product wrong about the thing a claim is about is not recorded here but as that claim's verdict/);
});

test('a case the running product could not be brought to is not that claim shown false, and what is noticed keeps nothing open', async () => {
  // 2026-11-26: three looks showed one claim false by cases made in the product's engine with its speech detector
  // lagging as it never does on that machine (slowed 150 times at two of them). The verifier wrote each time that
  // the running app could not be brought there. Two fixes and 138 minutes later the milestone was open.
  const outside = 'split-tail 곁: VAD를 150배 늦춘 엔진에서 전원을 빼면 말 512ms 청크가 남는다 (엔진 코드에서 만들었고, 실행 중인 앱은 Silero가 한 프레임 0.4ms라 그 밀림에 닿지 못함)';
  const ran = await run({ request: 'x' }, { plan: plan('m1'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [], noticed: [outside] }), close: closed });
  const look = ran.calls.find((c) => c.label === 'verify:m1')!.prompt;
  assert.match(look, /A claim is shown false on the product: running with its own parts, on the machines the spec says it is for\./);
  // What a person or the world around the product brings about stays the claim's: a forced quit and the power going are named as such.
  assert.match(look, /or by what happens around it \(the clock reaching a day, load, a network that drops, a forced quit, the power going\)/);
  assert.match(look, /whatever can be sent to the product from outside is what a person puts in, though its own screens never send it: a request made straight to its server, an address typed by hand, a file handed to it/);
  assert.match(look, /This machine is one of them only if the spec says so/);
  assert.match(look, /It is not the claim's when you could make it only by giving a part of the product a behaviour it does not have there/);
  assert.match(look, /the case is outside the contract: worth knowing, and not a claim shown false\. Record it with `sz-eyes contract notice m1 "/);
  assert.match(look, /This is not a way to pass a claim: when in doubt, the case is the claim's and the claim is `refuted`\./);
  assert.equal(ran.result.stopped, null, 'what was noticed outside the claims keeps nothing open');
  assert.deepEqual(ran.result.milestones[0].noticed, [outside]);
  assert.equal(ran.calls.some((c) => c.label.startsWith('fix:')), false, 'nothing is mended for a case outside the contract');
  assert.match(SOURCE, /noticed: \{ type: 'array'[^\n]*a case you could make only with a part of the product given a behaviour it does not have, and could not bring the running product to, is here/);
  const rules = readFileSync(fileURLToPath(new URL('../../../plugin/agents/verifier.md', import.meta.url)), 'utf8');
  assert.match(rules, /It is a case outside the contract, not a claim shown false: it keeps nothing open/);
  assert.match(rules, /Where you could make the case only with a part given a behaviour it does not have, and could not bring the running product there, step 4 says how it is recorded\. When in doubt it is the claim's\./);
  const skill = readFileSync(fileURLToPath(new URL('../../../plugin/skills/verify/SKILL.md', import.meta.url)), 'utf8');
  assert.match(skill, /## What is outside the contract/);
  assert.match(skill, /What this is not: a way to pass\./);
});

test('a verdict given over a case the product does not come to is given back by whoever rules, and the milestone closes', async () => {
  const fact = 'VAD를 150배 늦춘 엔진에서 전원을 빼면 말 512ms 청크가 남는다. 앱을 이 밀림까지 몰아가지는 못했음';
  const table = {
    plan: plan('m1'), build: built, close: closed,
    verify: () => ({ proven: ['one'], refuted: [{ id: 'two', fact }], unchecked: [], noticed: ['대비 5.37:1'] }),
    fix: () => ({ fixed: [], notFixed: ['two: 실행 중인 앱은 그 밀림에 닿지 못한다(Silero 한 프레임 0.4ms, 그 경우는 60ms가 있어야 함)'] }),
  };
  const why = '그 경우는 VAD를 스텁으로 늦춰야만 나오고, 이 맥의 Silero는 한 프레임 0.4ms라 제품은 거기 닿지 않는다';
  const ran = await run({ request: 'x' }, { ...table, rule: () => ({ disputed: [], notTheClaim: [{ id: 'two', why }] }) });
  // Whoever fixes does not bend the product to such a case: it names it, and whoever rules decides.
  const mend = ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt;
  assert.match(mend, /What a verifier recorded under "noticed" is not yours to mend and is not handed to you here\./);
  assert.match(mend, /do not bend the product to that case: change nothing for it, and put one line under "notFixed" with the case and what shows the product does not get there/);
  assert.match(mend, /Whatever you change in the product, name its claim under "fixed", also when a line of "notFixed" names the same claim: a product that was changed is looked at again before anything closes/);
  const judge = ran.calls.find((c) => c.label.startsWith('rule:'))!.prompt;
  assert.match(judge, /- \*\*The case was not the claim's\.\*\*/);
  assert.match(judge, /See for yourself that the product does not get there/);
  assert.match(judge, /`sz-eyes contract claim m1 <claim id> --status proven --note "/);
  assert.match(judge, /This is not a way to pass a claim:[^\n]*When in doubt, the product is wrong\./);
  assert.match(judge, /A request anyone can send to the product from outside \(to its server, by an address, in a file\) is not inner code/);
  assert.match(judge, /the machines it is for are the ones the spec names, not this one/);
  assert.match(judge, /One ruling a claim: a claim you set aside for the owner is not given back as well\./);
  assert.doesNotMatch(judge, /an answer its source never gives/, 'a source that answers otherwise is the world around the product, not a part given a behaviour it lacks');
  assert.ok(ran.logs.some((l) => /claim "two" stands by its own check: the case it was shown false by is one the running product does not come to/.test(l)), ran.logs.join('\n'));
  assert.deepEqual(ran.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'rule:m1', 'close:m1'], 'the fix loop ends at the ruling: no second fix, and no look at a product nobody changed');
  assert.equal(ran.result.stopped, null, 'the claim is not false any more, and the contract can close');
  assert.deepEqual(ran.result.milestones[0].proven, ['one', 'two']);
  assert.deepEqual(ran.result.milestones[0].refuted, []);
  assert.deepEqual(ran.result.milestones[0].noticed, ['대비 5.37:1', `two: ${why}`], 'the case is carried as noticed, not dropped');

  // A fixer that changed the product in the same round: what was changed is looked at again, whatever was ruled.
  // (A review of this change found the hole: a mend, a line of "notFixed" for the same claim, a ruling that gave
  // the claim back, and the milestone closed on a commit no verifier had run.)
  const first = { proven: ['one'], refuted: [{ id: 'two', fact }], unchecked: [] };
  const both2 = { fixed: ['two'], notFixed: ['two: 스텁으로만 나오는 경우는 그대로 뒀다'] };
  const mendedToo = await run({ request: 'x' }, { ...table, fix: () => both2, verify: (_: Call, nth: number) => (nth === 0 ? first : { proven: ['one', 'two'], refuted: [], unchecked: [] }), rule: () => ({ disputed: [], notTheClaim: [{ id: 'two', why }] }) });
  assert.deepEqual(mendedToo.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'close:m1']);
  assert.equal(mendedToo.result.stopped, null);
  // The look after it can still find the claim false: then it is false, and goes round again.
  const stillFalse = await run({ request: 'x' }, { ...table, close: () => ({ report: 'r.html', closed: false, line: 'l' }), fix: () => both2, verify: () => first, rule: () => ({ disputed: [], notTheClaim: [{ id: 'two', why }] }) });
  assert.ok(stillFalse.calls.filter((c) => c.label === 'verify:m1:again').length >= 1);
  // When nobody answers at that look, nothing closes on a product no one has looked at since its fix.
  const unseen = await run({ request: 'x' }, { ...table, fix: () => both2, verify: (_: Call, nth: number) => (nth === 0 ? first : null), rule: () => ({ disputed: [], notTheClaim: [{ id: 'two', why }] }) });
  assert.match(unseen.result.stopped, /was mended and nobody looked at it again \(the verifier did not answer\): nothing closes on a product no one has looked at since its last fix/);
  assert.equal(unseen.calls.some((c) => c.label.startsWith('close:')), false, 'and nobody is asked to close it');
  // The same when whoever ruled corrected a frozen check: the check as corrected is run by a verifier before the close.
  const correctedToo = await run({ request: 'x' }, { ...table, verify: (_: Call, nth: number) => (nth === 0 ? first : { proven: ['one', 'two'], refuted: [], unchecked: [] }), rule: () => ({ disputed: [], notTheClaim: [{ id: 'two', why }], corrected: [{ id: 'one', file: 'flows/one.sh', changed: '누르는 말' }] }) });
  assert.deepEqual(correctedToo.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'close:m1']);

  // Whoever rules gives back only what it was handed: a claim it did not look at stays false.
  const stray = await run({ request: 'x' }, { ...table, close: () => ({ report: 'r.html', closed: false, line: 'l' }), verify: (_: Call, nth: number) => ({ proven: ['one'], refuted: [{ id: 'two', fact }], unchecked: [] }), rule: () => ({ disputed: [], notTheClaim: [{ id: 'one', why }, { id: 'nine', why }] }) });
  assert.match(stray.result.stopped, /still has 1 claim\(s\) shown false/);
  assert.deepEqual(stray.result.milestones[0].refuted.map((r: { id: string }) => r.id), ['two']);
  // A claim it both set aside for the owner and gave back waits for the owner: the careful reading wins.
  const both = await run({ request: 'x' }, { ...table, rule: () => ({ disputed: [{ id: 'two', ruling: '약속은 700ms라 하고 스펙은 500ms라 한다' }], notTheClaim: [{ id: 'two', why }] }) });
  assert.deepEqual(both.result.milestones[0].proven, ['one']);
  assert.deepEqual(both.result.milestones[0].setAside.map((d: { id: string }) => d.id), ['two']);

  const arbiter = readFileSync(fileURLToPath(new URL('../../../plugin/agents/arbiter.md', import.meta.url)), 'utf8');
  assert.match(arbiter, /\*\*The case was not the claim's\*\*/);
  assert.match(arbiter, /you do not add a claim, widen a contract or change what any check expects/);
  assert.match(arbiter, /record no verdict on a claim but the one the fifth case names/);
  assert.doesNotMatch(arbiter, /judges no claim|you do not judge its claims\./, 'the file no longer says in one place what its fifth case does in another');
  assert.match(SOURCE, /Change no product code and no claim's words, and no flow or test except as the third case says/);
});

test('what a verifier noticed that the product does not come to is planned as a claim where the request reaches it, or left for the owner', async () => {
  assert.match(SOURCE, /is a gap in what was agreed, not a fault left lying/);
  assert.match(SOURCE, /leave its line in \\`\.sz\/backlog\.md\\` for the owner to choose/);
});

test('a milestone whose contract would not close is where the run stops, whatever the agents said', async () => {
  const { result, calls } = await run({ request: 'x' }, { plan: plan('m1', 'm2'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: () => ({ report: 'r.html', closed: false, why: 'a frozen file changed', line: 'l' }) });
  assert.match(result.stopped, /did not close: a frozen file changed/);
  assert.equal(calls.some((c) => c.label === 'build:m2'), false);
});

// ---- milestones side by side
const graph = (...ms: { id: string; after?: string[]; alone?: boolean }[]) => () => ({ mode: 'continue', summary: 's', milestones: ms.map((m) => ({ id: m.id, title: `title ${m.id}`, builds: 'b', claims: [claim('one'), claim('two')], ...(m.after ? { after: m.after } : {}), ...(m.alone ? { alone: true } : {}) })) });
const proven = () => ({ proven: ['one', 'two'], refuted: [], unchecked: [], stood: 4, noticed: [] });
const staged = ({ label }: Call) => ({ folders: label.split(':')[1]!.split('+').map((id) => ({ id, where: `/p/.sz/trees/${id}` })) });
const joinedAll = ({ label }: Call) => ({ merged: label.split(':')[1]!.split('+'), conflicted: [] });
const held = (stood: number) => () => ({ proven: [], refuted: [], unchecked: [], broken: [], held: [], stood });
const labels = (calls: Call[]): string[] => calls.map((c) => c.label);

// 2026-11-27: the owner found no place to ask for the review ("redteam flag를 어디에 넣어야하는지 안내가 없습니다"):
// it is an argument only the session writes, no run of theirs had ever carried it, and a word the run did not know
// (`redteam: "on"`) ran with no review and said nothing.
test('the review is asked about before a start, a word the run does not know stops it, and a run says what it started with', async () => {
  const steps = { plan: plan('m1'), build: built, verify: proven, close: closed, redteam: () => ({ checks: [], fatal: [] }) };
  for (const word of ['on', 'true', true, 'all', 'Plan']) {
    const refused = await run({ request: '요금 계산', redteam: word }, steps);
    assert.match(refused.result.error, /^not started: redteam is "plan", "close" or "both" \(or left out for no review\), and this run was given "/, String(word));
    assert.deepEqual(refused.allCalls, [], 'nothing is started on a word the run does not know');
  }
  for (const none of [undefined, null, '', 'off']) {
    const plain = await run({ request: '요금 계산', redteam: none }, steps);
    assert.equal(plain.result.error, undefined);
    assert.equal(plain.logs[0], 'options: redteam off, facts auto, design waits for the owner');
    assert.ok(!plain.calls.some((c) => c.label.startsWith('redteam')));
  }
  const both = await run({ request: '요금 계산', redteam: 'both', redteamModel: 'sonnet', facts: 'off', design: 'go', side: 1, maxMilestones: 2 }, steps);
  assert.equal(both.logs[0], 'options: redteam both (sonnet), facts off, design go (built without waiting for the owner), side 1, at most 2 milestone(s)');
  assert.deepEqual(labels(both.calls), ['plan', 'redteam:plan', 'build:m1', 'verify:m1', 'redteam:m1', 'close:m1']);

  const when = /whenToUse: '([^\n]*)',\n/.exec(SOURCE)![1]!;
  assert.match(when, /One of those questions is always whether a red team review is added[^.]*: "레드팀 검토를 붙일까요\?" \(안 함 \/ 계획만 \/ 마감만 \/ 둘 다\)/);
  assert.match(when, /Every later start of the same request[^.]*passes the same options again/);
  const read = (path: string): string => readFileSync(fileURLToPath(new URL('../../../plugin/' + path, import.meta.url)), 'utf8');
  for (const path of ['skills/work/SKILL.md', 'codex/skills/build/SKILL.md', 'README.md'])
    assert.ok(read(path).includes('레드팀 검토를 붙일까요?'), path);
  for (const value of ['"plan"', '"close"', '"both"']) assert.ok(read('README.md').includes(value), `the README names ${value}`);
  assert.match(read('codex/run.mjs'), /optional: "redteam": "plan" \| "close" \| "both"/);
});

test('the plan review is opt-in, runs once in order and stops building on a fatal finding', async () => {
  const steps = { plan: plan('m1'), build: built, verify: proven, close: closed };
  const args = { request: '요금 계산', redteam: 'plan', redteamModel: 'sonnet' };
  const off = await run({ request: args.request }, steps);
  assert.deepEqual(off.result.redteam, []);
  const clear = await run(args, { ...steps, redteam: () => ({ checks: [], fatal: [] }) });
  assert.deepEqual(clear.allCalls.map((c) => c.label), ['facts', 'plan', 'redteam:plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.equal(clear.allCalls[2]!.model, 'sonnet');
  assert.deepEqual(clear.result.redteam, [{ at: 'plan', checks: [], fatal: [], held: [] }]);
  assert.equal(clear.result.stopped, null);
  const fatal = await run({ ...args, facts: 'off' }, { ...steps, redteam: () => ({ checks: [], fatal: ['공시 요율을 읽을 수 없음'] }) });
  assert.deepEqual(fatal.allCalls.map((c) => c.label), ['plan', 'redteam:plan']);
  assert.match(fatal.result.stopped, /공시 요율을 읽을 수 없음/);
  assert.deepEqual(fatal.result.notBuilt, ['title m1']);
  assert.match(fatal.result.stopped, /^nothing was built: 공시 요율을 읽을 수 없음\. The findings are in \.sz\/backlog\.md\. The plan stands at \.sz\/spec\.md/);
  assert.deepEqual(fatal.result.redteam, [{ at: 'plan', checks: [], fatal: ['공시 요율을 읽을 수 없음'], held: [] }]);
});

// Until 2026-11-29 a review that did not answer left one line of the log: the plan was built unread though its
// owner had asked for it to be read, and at a close its first findings were reported as "still hold" with nobody
// having looked again.
test('a plan review that was asked for and did not answer stops the run before anything is built', async () => {
  const steps = { plan: plan('m1'), build: built, verify: proven, close: closed, redteam: () => null };
  const ran = await run({ request: '요금 계산', redteam: 'plan' }, steps);
  assert.deepEqual(ran.allCalls.map((c) => c.label), ['facts', 'plan', 'redteam:plan']);
  assert.match(ran.result.stopped, /^nothing was built in this run: a review of the plan was asked for \(redteam "plan"\) and it did not answer, so nobody has read the plan as it stands\. The plan is at \.sz\/spec\.md\. Start the run again to have it reviewed\. Building without that review is the owner's to say: then start it with no redteam\.$/);
  assert.deepEqual(ran.result.notBuilt, ['title m1']);
  assert.deepEqual(ran.result.redteam, [{ at: 'plan', unanswered: true }]);
  assert.ok(ran.logs.some((line) => line.includes('the review did not answer')));
  // With the close review asked for as well, going on without the plan's is said so that the other is kept.
  const both = await run({ request: '요금 계산', redteam: 'both' }, steps);
  assert.match(both.result.stopped, /\(redteam "both"\)[\s\S]*then start it with redteam "close"\.$/);
  // The plan is reviewed at every start: where an earlier run closed a milestone, that one is not called unbuilt.
  const resumed = await run({ request: '요금 계산', redteam: 'plan' }, { ...steps, plan: () => ({ mode: 'continue', summary: 's', milestones: [{ id: 'm1', title: 'title m1', builds: 'b', claims: [claim('one'), claim('two')], state: 'closed', contractId: 'm1' }, { id: 'm2', title: 'title m2', builds: 'b', claims: [claim('one'), claim('two')] }] }) });
  assert.match(resumed.result.stopped, /^nothing was built in this run: /);
  assert.deepEqual(resumed.result.notBuilt, ['title m2']);
});

test('a second look that did not answer says the fault is not known to hold, not that it still holds', async () => {
  const finding = '요금표와 맞지 않음';
  const fatal = { checks: [{ what: finding, why: '옛 요율', weight: 'fatal', where: '2번 화면' }], fatal: [finding] };
  const steps = { plan: plan('m1'), build: built, verify: proven, close: closed, redteam: (call: Call) => (call.label.endsWith(':again') ? null : fatal) };
  const ran = await run({ request: '검토', redteam: 'close' }, { ...steps, fix: () => ({ fixed: ['요율을 요금표에서 다시 읽었다'] }) });
  assert.deepEqual(labels(ran.calls), ['plan', 'build:m1', 'verify:m1', 'redteam:m1', 'fix:m1:review', 'verify:m1:again', 'redteam:m1:again']);
  assert.match(ran.result.stopped, /mended once where its close review found a fault, and the second look at what the review found did not answer: whether 1 fault\(s\) still hold is not known: 요금표와 맞지 않음\. Its contract stays open/);
  assert.doesNotMatch(ran.result.stopped, /fault\(s\) still hold: /);
  assert.deepEqual(ran.result.redteam.map((r: { again?: boolean; unanswered?: boolean }) => [r.again === true, r.unanswered === true]), [[false, false], [true, true]]);
  assert.equal(ran.result.milestones[0].report, null);
  // What the mend itself says it could not make true is said beside it, as the mend's word.
  const unmade = await run({ request: '검토', redteam: 'close' }, { ...steps, fix: () => ({ fixed: [], notFixed: ['요율표가 로그인 뒤에만 열린다'] }) });
  assert.match(unmade.result.stopped, /is not known: 요금표와 맞지 않음\. The mend itself says it could not make this true: 요율표가 로그인 뒤에만 열린다\. Its contract stays open/);
});

test('a mend that did not answer is not a mend that changed nothing', async () => {
  const finding = '요금표와 맞지 않음';
  const ran = await run({ request: '검토', redteam: 'close' }, {
    plan: plan('m1'), build: built, verify: proven, close: closed,
    redteam: () => ({ checks: [], fatal: [finding] }),
    fix: () => null,
  });
  assert.deepEqual(labels(ran.calls), ['plan', 'build:m1', 'verify:m1', 'redteam:m1', 'fix:m1:review']);
  assert.match(ran.result.stopped, /its close review found 1 fault\(s\): 요금표와 맞지 않음\. The mend did not answer: nothing is known to have been changed, and nobody has looked again\. Its contract stays open/);
  assert.doesNotMatch(ran.result.stopped, /mended once|still hold/);
});

// A fatal finding at the close used to stop the run there (labels ending at redteam:m1), with no way to mend it.
test('a closing review found wrong is mended once, every claim is shown again, and only what still holds stops the run', async () => {
  const finding = '요금표와 맞지 않음';
  const fatalAnswer = { checks: [{ what: finding, why: '두 번째 화면이 옛 요율을 쓴다', weight: 'fatal', where: '2번 화면' }], fatal: [finding] };
  const steps = { plan: plan('m1'), build: built, verify: proven, close: closed };
  // No answer: every claim was shown by someone who did not build it, so the milestone closes, and the run says
  // in its log and in what it returns that the review asked for did not answer.
  const silent = await run({ request: '검토', redteam: 'close' }, { ...steps, redteam: () => null });
  assert.deepEqual(labels(silent.calls), ['plan', 'build:m1', 'verify:m1', 'redteam:m1', 'close:m1']);
  assert.equal(silent.result.stopped, null);
  assert.ok(silent.logs.some((line) => line.includes('the review did not answer')));
  assert.ok(silent.logs.includes('title m1: closes without the close review that was asked for: the review did not answer'));
  assert.deepEqual(silent.result.redteam, [{ at: 'close', milestone: 'm1', unanswered: true }]);

  // Mended, shown again, looked at again: none of it holds, and the milestone closes.
  const mended = await run({ request: '검토', redteam: 'close' }, {
    ...steps,
    redteam: (call: Call) => (call.label.endsWith(':again') ? { checks: [], fatal: [], held: [finding] } : fatalAnswer),
    fix: () => ({ fixed: ['2번 화면의 요율을 요금표에서 다시 읽었다'] }),
  });
  assert.deepEqual(labels(mended.calls), ['plan', 'build:m1', 'verify:m1', 'redteam:m1', 'fix:m1:review', 'verify:m1:again', 'redteam:m1:again', 'close:m1']);
  assert.equal(mended.result.stopped, null);
  const prompt = (label: string) => mended.calls.find((c) => c.label === label)!.prompt;
  assert.match(prompt('fix:m1:review'), /요금표와 맞지 않음[\s\S]*2번 화면[\s\S]*두 번째 화면이 옛 요율을 쓴다/);
  assert.match(prompt('fix:m1:review'), /Do not edit the contract, the flows or tests it froze/);
  assert.match(prompt('verify:m1:again'), /This is a second look, after a fix\. A fix can break a neighbour/);
  assert.match(prompt('redteam:m1:again'), /What you found before[\s\S]*- 요금표와 맞지 않음[\s\S]*Look for\s+nothing new/);
  assert.deepEqual(mended.result.redteam.map((r: { again?: boolean; fatal: string[] }) => [r.again === true, r.fatal]), [[false, [finding]], [true, []]]);
  assert.ok(mended.logs.some((line) => line.includes('they were mended, every claim was shown again, and none of the faults holds now')));

  // Still there after the mend: the run stops, the contract stays open, and nothing pretends the next run mends it.
  const survived = await run({ request: '검토', redteam: 'close' }, { ...steps, redteam: () => fatalAnswer, fix: () => ({ fixed: [] }) });
  assert.deepEqual(labels(survived.calls), ['plan', 'build:m1', 'verify:m1', 'redteam:m1', 'fix:m1:review', 'verify:m1:again', 'redteam:m1:again']);
  assert.match(survived.result.stopped, /mended once where its close review found a fault, and 1 fault\(s\) still hold: 요금표와 맞지 않음\. Its contract stays open, and the findings are in \.sz\/backlog\.md\. Started again, the run verifies this milestone and reviews it again from the start/);
  assert.equal(survived.result.milestones[0].report, null);

  // What the mend could not make true holds as well, though the second look did not find it.
  const unmade = await run({ request: '검토', redteam: 'close' }, {
    ...steps,
    redteam: (call: Call) => (call.label.endsWith(':again') ? { checks: [], fatal: [], held: [finding] } : fatalAnswer),
    fix: () => ({ fixed: [], notFixed: ['요율표가 로그인 뒤에만 열린다: 주인의 계정이 필요하다'] }),
  });
  assert.match(unmade.result.stopped, /1 fault\(s\) still hold: 요율표가 로그인 뒤에만 열린다/);

  // A mend that breaks a claim stops before the review looks again, and the next run takes it up at the fix.
  const broke = await run({ request: '검토', redteam: 'close' }, {
    ...steps,
    verify: (call: Call) => (call.label.includes(':again') ? { proven: ['one'], refuted: [{ id: 'two', fact: '합계가 0으로 나온다' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }),
    redteam: () => fatalAnswer,
    fix: () => ({ fixed: ['요율을 고쳤다'] }),
  });
  assert.deepEqual(labels(broke.calls), ['plan', 'build:m1', 'verify:m1', 'redteam:m1', 'fix:m1:review', 'verify:m1:again']);
  assert.match(broke.result.stopped, /the mend left 1 claim\(s\) shown false and 0 promise\(s\) of earlier work broken: two \(합계가 0으로 나온다\)\. Its contract stays open: started again, the run takes it up at the fix/);
  assert.deepEqual(broke.result.milestones[0].refuted, [{ id: 'two', fact: '합계가 0으로 나온다' }]);
});

test('a milestone that cannot close after its fixes is not reviewed', async () => {
  const ran = await run({ request: '검토', redteam: 'close' }, {
    plan: plan('m1'), build: built,
    verify: () => ({ proven: ['two'], refuted: [{ id: 'one', fact: '여전히 틀렸다' }], unchecked: [] }),
    fix: () => ({ fixed: [] }),
    redteam: () => ({ checks: [], fatal: [] }),
    close: closed,
  });
  assert.equal(ran.calls.some((c) => c.label.startsWith('redteam')), false);
  assert.ok(ran.logs.some((line) => line.includes('the close review is skipped: the milestone cannot close (1 claim(s) shown false, 0 promise(s) of earlier work broken)')));
  assert.match(ran.result.stopped, /still has 1 claim\(s\) shown false/);
});

test('a closing review reads the product and files its finding in the worktree of its own milestone', async () => {
  const roots: [string | null, string, string][] = [];
  const ran = await run({ request: '검토', redteam: 'both' }, {
    plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }),
    stage: staged, build: built, verify: proven, close: closed, join: joinedAll, gate: held(4),
    redteam: () => ({ checks: [], fatal: [], held: ['빈 상태에서 다시 열기'] }),
  }, (where, contract, _prompt, options) => {
    if (options.label.startsWith('redteam:')) roots.push([where, contract, options.label]);
  });
  assert.equal(ran.result.stopped, null);
  assert.deepEqual(roots, [[null, 'm1', 'redteam:m1'], ['/p/.sz/trees/m2', 'm2', 'redteam:m2'], ['/p/.sz/trees/m3', 'm3', 'redteam:m3']]);
  const prompt = ran.calls.find((c) => c.label === 'redteam:m2')!.prompt;
  assert.match(prompt, /its folder is \`\/p\/\.sz\/trees\/m2\`/);
  assert.ok(prompt.includes('cd /p/.sz/trees/m2 &&') && prompt.includes('.sz/evidence/m2/'));
  assert.match(prompt, /\$TMPDIR\/[\s\S]+?sz-eyes copy "\$copy"[\s\S]+?sz-eyes copy "\$copy" --end/);
  assert.equal(ran.result.redteam.length, 4);
  assert.ok(ran.result.redteam.every((r: { held: string[] }) => r.held.includes('빈 상태에서 다시 열기')));
});

test('milestones the plan puts side by side are built in folders of their own, brought together, and everything that stands is shown again before anything is built on them', async () => {
  const { result, calls, logs } = await run(
    { request: '택배 비교', side: 3 },
    {
      plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }, { id: 'm4', after: ['m2', 'm3'] }),
      stage: staged,
      build: built,
      verify: proven,
      close: ({ label }) => ({ report: 'r.html', closed: true, line: 'l', ...(label === 'close:m2' ? { corrections: ['지도: 띄우는 명령이 npm start에서 npm run serve로'] } : {}) }),
      join: joinedAll,
      gate: held(12),
    },
  );
  assert.equal(result.stopped, null);
  const order = labels(calls);
  // The first has nothing beside it; the two after it start together; the last waits for both and for the look at them joined.
  assert.deepEqual(order.slice(0, 5), ['plan', 'build:m1', 'verify:m1', 'close:m1', 'stage:m2+m3']);
  assert.ok(order.indexOf('build:m3') < order.indexOf('verify:m2'), 'both are being built before either is verified');
  assert.ok(order.indexOf('join:m2+m3') > Math.max(order.indexOf('close:m2'), order.indexOf('close:m3')));
  assert.deepEqual(order.slice(order.indexOf('join:m2+m3')), ['join:m2+m3', 'gate:m2+m3', 'build:m4', 'verify:m4', 'close:m4']);
  const prompt = (label: string): string => calls.find((c) => c.label === label)!.prompt;
  for (const label of ['build:m2', 'verify:m3', 'close:m2']) assert.match(prompt(label), /Yours is `\/p\/\.sz\/trees\/m[23]`: a git worktree[\s\S]*cd \/p\/\.sz\/trees\/m[23] &&[\s\S]*Do not edit `\.sz\/map\.md` or `\.sz\/spec\.md`/, label);
  for (const label of ['build:m1', 'verify:m1', 'build:m4']) assert.doesNotMatch(prompt(label), /\.sz\/trees/, `${label} is built in the project's own folder`);
  assert.match(prompt('stage:m2+m3'), /\.git\/info\/exclude[\s\S]*merge=union[\s\S]*git worktree add \.sz\/trees\/<id> -b sz\/<id>[\s\S]*Never copy what the product stored/);
  assert.match(prompt('join:m2+m3'), /git merge --no-ff sz\/<id>[\s\S]*sz-eyes standing mend[\s\S]*git merge --abort[\s\S]*\[지도: 띄우는 명령이 npm start에서 npm run serve로\]/);
  assert.match(prompt('gate:m2+m3'), /Nobody has seen them together\. There is no new claim to prove\.[\s\S]*Show again every claim that stands[\s\S]*--during m3/);
  assert.deepEqual(result.milestones.map((m: { id: string }) => m.id), ['m1', 'm2', 'm3', 'm4']);
  assert.deepEqual(result.joins, [{ ids: ['m2', 'm3'], merged: ['m2', 'm3'], notMerged: [], stood: 12, broken: [], noticed: [] }]);
  assert.ok(logs.some((line) => /side by side: title m2 \/ title m3/.test(line)) && logs.some((line) => /brought together: m2, m3; 12 promise\(s\) hold/.test(line)));
});

test('a line stays a line: with no order given, with one milestone ready at a time, when one is marked alone, and when the owner asks for a line', async () => {
  const answers = { stage: staged, build: built, verify: proven, close: closed, join: joinedAll, gate: held(6) };
  const line = await run({ request: 'x' }, { ...answers, plan: graph({ id: 'm1' }, { id: 'm2' }, { id: 'm3' }) });
  assert.deepEqual(labels(line.calls).filter((l) => /^(stage|join|gate)/.test(l)), []);
  assert.deepEqual(labels(line.calls).filter((l) => l.startsWith('build')), ['build:m1', 'build:m2', 'build:m3']);
  // Nothing is built beside the first milestone of a product, whatever the plan says.
  const eager = await run({ request: 'x', side: 3 }, { ...answers, plan: graph({ id: 'm1', after: [] }, { id: 'm2', after: [] }, { id: 'm3', after: [] }) });
  assert.deepEqual(labels(eager.calls).slice(0, 5), ['plan', 'build:m1', 'verify:m1', 'close:m1', 'stage:m2+m3']);
  // One that changes what everything stands on goes first and alone; the others then go together.
  const alone = await run({ request: 'x', side: 3 }, { ...answers, plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'], alone: true }, { id: 'm4', after: ['m1'] }) });
  const order = labels(alone.calls).filter((l) => /^(stage|build)/.test(l));
  assert.deepEqual(order.slice(0, 2), ['build:m1', 'stage:m2+m4']);
  assert.ok(order.indexOf('build:m3') > order.indexOf('build:m4'), 'the one that must be alone waits for the group and is then built in the project\'s folder');
  assert.doesNotMatch(alone.calls.find((c) => c.label === 'build:m3')!.prompt, /\.sz\/trees/);
  assert.equal(alone.result.stopped, null);
  // What the plan puts side by side is built side by side unless the owner asks for a line.
  const together = await run({ request: 'x' }, { ...answers, plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }) });
  assert.deepEqual(labels(together.calls).filter((l) => /^stage/.test(l)), ['stage:m2+m3']);
  const forced = await run({ request: 'x', side: 1 }, { ...answers, plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }) });
  assert.deepEqual(labels(forced.calls).filter((l) => /^(stage|join|gate)/.test(l)), []);
  // Folders of their own could not be made: they are built one after another, and nothing is lost.
  const nofolders = await run({ request: 'x', side: 3 }, { ...answers, plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }), stage: () => ({ folders: [], problem: 'a branch sz/m2 is left from an earlier run' }) });
  assert.equal(nofolders.result.stopped, null);
  assert.deepEqual(labels(nofolders.calls).filter((l) => /^(join|gate)/.test(l)), []);
  assert.ok(nofolders.logs.some((l) => /built in a line after all: a branch sz\/m2 is left/.test(l)));
  assert.deepEqual(nofolders.result.milestones.map((m: { id: string }) => m.id), ['m1', 'm2', 'm3']);
});

test('what does not merge is brought up to date by a builder and then shown again with the rest; what breaks when joined is fixed or stops the run', async () => {
  const base = { plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }, { id: 'm4', after: ['m2', 'm3'] }), stage: staged, build: built, verify: proven, close: closed };
  // A conflict in the product's own files: nobody settles it in passing.
  const conflict = await run({ request: 'x', side: 3 }, { ...base, join: ({ label }) => (label === 'join:m2+m3' ? { merged: ['m2'], conflicted: [{ id: 'm3', files: ['src/routes.js'] }] } : { merged: ['m3'], conflicted: [] }), resolve: () => ({ settled: '두 경로를 모두 남김' }), gate: held(12) });
  const order = labels(conflict.calls);
  assert.deepEqual(order.slice(order.indexOf('join:m2+m3'), order.indexOf('build:m4')), ['join:m2+m3', 'resolve:m3', 'join:m3:again', 'gate:m2+m3']);
  assert.match(conflict.calls.find((c) => c.label === 'resolve:m3')!.prompt, /no longer merges into it: src\/routes\.js[\s\S]*cd \/p\/\.sz\/trees\/m3 &&[\s\S]*Do not change a flow or a test that a contract froze/);
  assert.equal(conflict.result.stopped, null);
  assert.deepEqual(conflict.result.joins[0].merged, ['m2', 'm3']);
  // It still does not merge: the run stops and says where the work is. Nothing is built on half a product.
  const stuck = await run({ request: 'x', side: 3 }, { ...base, join: ({ label }) => (label === 'join:m2+m3' ? { merged: ['m2'], conflicted: [{ id: 'm3', files: ['src/routes.js'] }] } : { merged: [], conflicted: [{ id: 'm3', files: ['src/routes.js'] }] }), resolve: () => ({ settled: '', cannot: '둘이 같은 주소를 다르게 쓴다' }), gate: held(8) });
  assert.match(stuck.result.stopped, /"title m3" were built and closed on their own branch and could not be brought into the project's folder[\s\S]*\/p\/\.sz\/trees\/m3/);
  assert.deepEqual(stuck.result.notBuilt, ['title m4']);
  assert.ok(labels(stuck.calls).includes('gate:m2+m3'), 'what did come in is still shown again');

  // Proven apart, broken together: fixed, looked at again, and only then built on.
  const broke = { proven: [], refuted: [], unchecked: [], broken: [{ key: 'm2/one', fact: '메뉴에 m3의 항목이 m2의 항목을 덮는다' }], held: [], stood: 11 };
  const mended = await run({ request: 'x', side: 3 }, { ...base, join: joinedAll, mend: () => ({ fixed: ['m2/one'] }), gate: (_c, nth) => (nth === 0 ? broke : held(12)()) });
  const after = labels(mended.calls);
  assert.deepEqual(after.slice(after.indexOf('gate:m2+m3'), after.indexOf('build:m4')), ['gate:m2+m3', 'mend:m2+m3:1', 'gate:m2+m3:again']);
  assert.match(mended.calls.find((c) => c.label === 'mend:m2+m3:1')!.prompt, /Each was proven alone\. Together, these promises do not hold[\s\S]*m2\/one: 메뉴에 m3의 항목이/);
  assert.match(mended.calls.find((c) => c.label === 'gate:m2+m3:again')!.prompt, /second look, after a fix\. These promises did not hold when the milestones were brought together: m2\/one/);
  assert.equal(mended.result.stopped, null);
  const still = await run({ request: 'x', side: 3 }, { ...base, join: joinedAll, mend: () => ({ fixed: [] }), gate: () => broke });
  assert.match(still.result.stopped, /each proven alone and, brought together, 1 promise\(s\) do not hold after two fixes: m2\/one/);
  assert.deepEqual(still.result.notBuilt, ['title m4']);
  assert.deepEqual(labels(still.calls).filter((l) => l.startsWith('mend')), ['mend:m2+m3:1', 'mend:m2+m3:2']);

  // One of the group does not come through: the other is still brought in and shown again, then the run stops.
  const refuted = { proven: ['one'], refuted: [{ id: 'two', fact: '링크를 열면 빈 화면' }], unchecked: [] };
  const half = await run({ request: 'x', side: 3 }, { ...base, verify: ({ label }) => (label.startsWith('verify:m3') ? refuted : proven()), fix: () => ({ fixed: [] }), join: joinedAll, gate: held(8) });
  assert.match(half.result.stopped, /"title m3" still has 1 claim\(s\) shown false/);
  assert.ok(labels(half.calls).includes('join:m2') && labels(half.calls).includes('gate:m2'), 'the one that came through is not left on a branch');
  assert.deepEqual(half.result.notBuilt, ['title m4']);
  assert.deepEqual(half.result.milestones.map((m: { id: string; refuted: unknown[] }) => [m.id, m.refuted.length]), [['m1', 0], ['m2', 0], ['m3', 1]]);
  // The sandbox stopped the look at the joined product: said as that.
  const sand = await run({ request: 'x', side: 3 }, { ...base, join: joinedAll, gate: () => ({ proven: [], refuted: [], unchecked: [], sandbox: 'Run outside of the sandbox' }) });
  assert.match(sand.result.stopped, /brought together and could not be looked at: the session's command sandbox/);
});

test('the stages that run at low effort are told to do every step before they return, and the others are not', async () => {
  const ran = await run({ request: 'x' }, { plan: plan('m1'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed });
  const closer = ran.calls.find((c) => c.label === 'close:m1')!;
  assert.equal(closer.effort, 'low');
  assert.match(closer.prompt, /Change no product code\. Do every step you were given before you return: nobody is watching to say "go on"/);
  // An ordinary obstacle is worked through; what was decided as a stop is not.
  assert.match(closer.prompt, /An ordinary obstacle \(a command that times out, a file that is locked, an answer that comes back empty\) is looked into and worked through/);
  assert.match(closer.prompt, /What was decided as a stop is not worked past \(a command the plugin refuses, a call outside the sandbox that is refused, a merge that conflicts, a contract that will not close\): say what you found in what you return/);
  assert.match(closer.prompt, /This lifts none of the limits above on what you may change or run\.$/);
  // Whoever plans, builds and verifies runs at high or as the session, and is not told so: a builder that returns
  // early costs a fix round, and its own steps say when to stop waiting.
  for (const label of ['plan', 'build:m1', 'verify:m1']) assert.doesNotMatch(ran.calls.find((c) => c.label === label)!.prompt, /Do every step you were given before you return/, label);
  // Every agent the script runs at low effort ends on it, and no other: the prototype's sweep, the close, bringing
  // milestones together, and making their folders.
  const low = [...SOURCE.matchAll(/\$\{FINISH\}`,\n\s*\{ label: [`']([a-z]+)[:`'][^\n]*effort\('(?:close|join)'\)/g)].map((m) => m[1]!);
  assert.deepEqual(low.sort(), ['close', 'join', 'stage', 'sweep']);
  assert.equal([...SOURCE.matchAll(/\$\{FINISH\}/g)].length, 4);
  assert.equal([...SOURCE.matchAll(/effort\('(?:close|join)'\)/g)].length, 4);
});

test('a look after a fix tries new cases only where the fix reached, and a frozen check that only presses old words is corrected, not set aside', async () => {
  // 2026-11-23: a first pass's third look left one claim false. Its fourth found three: a claim the third had
  // proven, broken by a new case; another new case; a fault the third fix put in. 297 minutes, left open. And a
  // frozen flow that pressed "30일 넘게" after the product was mended to the law's "30일 이상" sent its claim to the
  // owner, because whoever ruled after a fix could change no flow.
  let looks = 0;
  const ran = await run(
    { request: 'x' },
    {
      plan: plan('m1'),
      build: built,
      verify: () => (looks++ === 0 ? { proven: ['two'], refuted: [{ id: 'one', fact: '흐름이 151걸음에서 멈춤' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }),
      fix: () => ({ fixed: [], notFixed: ['one: flows/one.sh:96 presses "30일 넘게"; the screen says "30일 이상" as the law does', 'two: flows/two.sh:12 reads the old label "받았어요"; the drawing has "늦게 받았어요"'] }),
      rule: () => ({ disputed: [], productWrong: [], corrected: [{ id: 'one', file: 'flows/one.sh', changed: 'line 96 presses "30일 이상"' }, { id: 'two', file: 'flows/two.sh', changed: 'line 12 reads "늦게 받았어요"' }, { id: 'nobody', file: 'x', changed: 'y' }] }),
      close: closed,
    },
  );
  assert.deepEqual(ran.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'close:m1']);
  const first = ran.calls.find((c) => c.label === 'verify:m1')!.prompt;
  const again = ran.calls.find((c) => c.label === 'verify:m1:again')!.prompt;
  // The first look tries every claim; a look after a fix says where new cases are tried and where they are not.
  assert.match(first, /A claim's figures are one case of what it is about: when you try another case/);
  assert.doesNotMatch(first, /New cases are tried at this look only where the fix reached/);
  assert.match(again, /These claims of the contract were shown false before: one\./);
  assert.match(again, /What was found then: \[one: 흐름이 151걸음에서 멈춤\]/);
  assert.match(again, /New cases are tried at this look only where the fix reached: on the claims named above as shown false before, and on any other claim of yours whose screens or rules the fix changed \(`git log --stat` shows on top what the fix just made changed\)/);
  assert.match(again, /A claim that an earlier look proved and that the fix did not reach is shown again by its own check and is not tried with new cases: it had that at the first look/);
  assert.match(again, /What its own check, or the screen in front of you as you run it, shows wrong is still that claim shown false/);

  // Whoever fixes mends to the source or the drawing, says which frozen checks now press the old form, and leaves no server.
  const fixer = ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt;
  assert.match(fixer, /keep what it reads as it was unless the claim you were handed says otherwise\. Where it does \(its source, or the drawing the product is held to, asks for the new form\), mend the product and do not bend it back to keep that check passing: put one line under "notFixed" for each frozen check that now presses or reads the old form, beginning with the id of the claim that check shows, with the file, the line, the old words and the new\. Whoever rules next corrects how such a check presses or reads; it is not yours to edit/);
  assert.match(fixer, /Do not leave a server running\.$/);

  // Whoever rules may correct how such a check presses or reads, and nothing it expects; product code and claims stay closed to it.
  const ruling = ran.calls.find((c) => c.label === 'rule:m1')!.prompt;
  assert.match(ruling, /when in doubt it is this one[\s\S]*sz-eyes contract dispute m1 <claim id> --ruling/);
  assert.match(ruling, /\*\*A frozen flow or test stops for a reason that is not its claim's\.\*\* The product was mended to follow a claim's source or the drawing it is held to, and the check still presses, reads or waits for the old words, an old label or an old selector, or asserts text its claim never mentions\. Such a check asks the product for no answer/);
  assert.match(ruling, /correct how it presses or reads, by the smallest change and as your own rules say \(never a figure or an outcome it expects, a condition, a step its claim requires, or a failure into a pass\), record it \(`sz-eyes contract amend m1 --file <the file> --why "<what the mend changed in the product, by which source or drawing, and what you changed in the check>"`\), which also commits that check and the contract together and nothing else \(read what it says: where it says the commit did not happen, that is yours to settle here\), and run it once\./);
  assert.match(ruling, /A claim whose check you corrected is not set aside: return it under "corrected"/);
  // "no claim" became "no claim's words" on 2026-11-26: a fourth case now records one verdict (a claim put back to
  // what its own check showed), and the sentence must not forbid what the case above it asks for.
  assert.match(ruling, /Change no product code and no claim's words, and no flow or test except as the third case says\./);
  // A line about a check of a claim that was not shown false does not hand every false claim to whoever rules.
  assert.match(ruling, /- one: 흐름이 151걸음에서 멈춤/);
  assert.match(ruling, /two: flows\/two\.sh:12 reads the old label/);
  // A corrected claim is not the owner's: it is looked at again, and the run says what was corrected.
  assert.deepEqual(ran.result.forOwner, []);
  assert.ok(ran.logs.some((l) => /the check flows\/one\.sh of claim "one" was corrected in how it presses or reads, not in what it expects: line 96 presses "30일 이상"/.test(l)), ran.logs.join('\n'));
  assert.ok(ran.logs.some((l) => /the check flows\/two\.sh of claim "two" was corrected/.test(l)));
  assert.ok(!ran.logs.some((l) => /claim "nobody"/.test(l)), 'a claim the contract does not have is not reported');
  assert.deepEqual(ran.result.milestones[0].proven.sort(), ['one', 'two']);
  assert.equal(ran.result.stopped, null);

  // Only stale checks, nothing that cannot be made true: whoever rules is handed no claim to decide, only the checks.
  let looks2 = 0;
  const stale = await run(
    { request: 'x' },
    {
      plan: plan('m1'),
      build: built,
      verify: () => (looks2++ === 0 ? { proven: ['two'], refuted: [{ id: 'one', fact: '합계가 0' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }),
      fix: () => ({ fixed: ['one'], notFixed: ['two: flows/two.sh:12 reads the old label'] }),
      rule: () => ({ disputed: [], productWrong: [], corrected: [{ id: 'two', file: 'flows/two.sh', changed: 'line 12' }] }),
      close: closed,
    },
  );
  const only = stale.calls.find((c) => c.label === 'rule:m1')!.prompt;
  assert.doesNotMatch(only, /- one: 합계가 0/, 'the claim that was mended is not handed to whoever rules');
  assert.match(only, /None of the claims shown false is yours to decide this time: what follows is about frozen checks that now press or read an old form/);
  assert.match(only, /two: flows\/two\.sh:12 reads the old label/);

});

test('every agent is told from its first line when the session is sandboxed, an earlier milestone\'s verdicts are not made up, and how hard each stage thinks can be said', async () => {
  const answers = { build: built, verify: proven, close: closed };
  const earlier = (sandboxed: boolean) => () => ({ mode: 'continue', summary: 's', sandboxed, milestones: [{ id: 'm1', title: 'title m1', builds: 'b', claims: [claim('one'), claim('owner')], state: 'closed', contractId: 'm1' }, { id: 'm2', title: 'title m2', builds: 'b', claims: [claim('one'), claim('two')] }] });
  const inside = await run({ request: 'x' }, { ...answers, plan: earlier(true) });
  assert.match(inside.calls.find((c) => c.label === 'plan')!.prompt, /run `sz-eyes sandbox` once, as an ordinary command[\s\S]*return under "sandboxed"/);
  for (const label of ['build:m2', 'verify:m2']) assert.match(inside.calls.find((c) => c.label === label)!.prompt, /This session runs its commands inside a sandbox[\s\S]*outside it from the first try/, label);
  // 2026-11-22: eight times in one run an agent's `kill` or `ps` of a server an earlier command had started was refused inside the sandbox and run again outside.
  assert.match(inside.calls.find((c) => c.label === 'verify:m2')!.prompt, /So is ending or listing a process that an earlier command started \(`kill`, `ps`\): inside, the sandbox refuses it/);
  const outside = await run({ request: 'x' }, { ...answers, plan: earlier(false) });
  assert.doesNotMatch(outside.calls.find((c) => c.label === 'build:m2')!.prompt, /This session runs its commands inside a sandbox/);
  assert.match(outside.calls.find((c) => c.label === 'build:m2')!.prompt, /If `sz-eyes` says the session's command sandbox stopped it/);
  // Where nobody could say whether the session is sandboxed, the line names the same commands as where it is known.
  assert.match(outside.calls.find((c) => c.label === 'build:m2')!.prompt, /a simulator or Docker outside the sandbox from the first try[\s\S]*and likewise ending or listing a process that an earlier command started \(`kill`, `ps`\)/);
  // The first milestone was closed by an earlier run; one of its claims is the owner's to judge and still open.
  // What this run knows of it is that it is closed, and where its verdicts are: it does not call its claims proven.
  assert.deepEqual(inside.result.milestones[0], { id: 'm1', title: 'title m1', contractId: 'm1', earlier: true, verdicts: 'closed in an earlier run: sz-eyes contract show m1', proven: [], refuted: [], unchecked: [], noticed: [], report: null });
  assert.match(inside.calls.find((c) => c.label === 'build:m2')!.prompt, /- title m1: closed in an earlier run/);

  // The plan and the verification think as hard as the session; building at "high"; closing at "low".
  assert.deepEqual(inside.calls.map((c) => [c.label, c.effort]), [['plan', undefined], ['build:m2', 'high'], ['verify:m2', undefined], ['close:m2', 'low']]);
  // One word is for the builders; each stage can be named; "session" gives a stage back to the session's setting.
  const word = await run({ request: 'x', effort: 'xhigh' }, { ...answers, plan: earlier(false) });
  assert.deepEqual(word.calls.map((c) => [c.label, c.effort]), [['plan', undefined], ['build:m2', 'xhigh'], ['verify:m2', undefined], ['close:m2', 'low']]);
  const each = await run({ request: 'x', effort: { build: 'session', verify: 'high', close: 'nonsense' } }, { ...answers, plan: earlier(false) });
  assert.deepEqual(each.calls.map((c) => [c.label, c.effort]), [['plan', undefined], ['build:m2', undefined], ['verify:m2', 'high'], ['close:m2', 'low']]);
  // Staging and joining are mechanical too; the look at the joined product is a verification.
  const sideways = await run({ request: 'x', side: 2 }, { ...answers, plan: graph({ id: 'm1' }, { id: 'm2', after: ['m1'] }, { id: 'm3', after: ['m1'] }), stage: staged, join: joinedAll, gate: held(6) });
  assert.deepEqual(sideways.calls.filter((c) => /^(stage|join|gate)/.test(c.label)).map((c) => [c.label, c.effort]), [['stage:m2+m3', 'low'], ['join:m2+m3', 'low'], ['gate:m2+m3', undefined]]);

  // Unsaid, no agent is given a model: each runs on the session's, the verifier on the one its definition names.
  assert.deepEqual(inside.calls.map((c) => c.model), [undefined, undefined, undefined, undefined]);
  // One word puts the builders on another model and nothing else. The plan can be named. Verification is not
  // moved from here, and a word that is no model of ours is not passed on.
  const sonnet = await run({ request: 'x', model: 'sonnet' }, { ...answers, plan: earlier(false) });
  assert.deepEqual(sonnet.calls.map((c) => [c.label, c.model]), [['plan', undefined], ['build:m2', 'sonnet'], ['verify:m2', undefined], ['close:m2', undefined]]);
  const named = await run({ request: 'x', model: { plan: 'opus', build: 'sonnet', verify: 'sonnet', close: 'sonnet' } }, { ...answers, plan: earlier(false) });
  assert.deepEqual(named.calls.map((c) => [c.label, c.model]), [['plan', 'opus'], ['build:m2', 'sonnet'], ['verify:m2', undefined], ['close:m2', undefined]]);
  const unknown = await run({ request: 'x', model: 'fable' }, { ...answers, plan: earlier(false) });
  assert.deepEqual(unknown.calls.map((c) => c.model), [undefined, undefined, undefined, undefined]);
});

// ---- what may be left not real, and who says so
// The product that showed it: a photographed dental estimate set item by item against the neighbourhood's published
// prices. Its plan had the prices as examples, "not connected yet", and the photograph was said to be unread: its one
// thing would have run on made-up figures, every claim proven. The prices were an open API for a free key; reading the
// photograph needed a model key of the owner's. Nobody had asked them for either.
type Entry = { what: string; reason: string; tried: string; needs: string; vault?: string; arm?: string; onPath: boolean; named: boolean; said?: string };
const ESTIMATE = '치과 견적서를 찍으면 항목마다 우리 동네 평균 가격과 비교해 줘. 보험이 안 되는 항목은 경고해 주고';
const reading: Entry = { what: '견적서 사진 읽기', reason: 'owner', tried: 'sz-eyes secret has model/anthropic/api-key: MISSING', needs: '사진을 읽는 모델의 키, 사장님 것', vault: 'model/anthropic/api-key', onPath: true, named: false };
const prices: Entry = { what: '동네 평균 가격', reason: 'owner', tried: '심평원 비급여 진료비 공개: 공공데이터포털 오픈 API, 무료 키. sz-eyes secret has data/hira/service-key: MISSING', needs: '공공데이터포털에서 사장님이 활용 신청해 받는 무료 키', vault: 'data/hira/service-key', onPath: true, named: true };
const warnings: Entry = { what: '보험이 안 되는 항목 경고', reason: 'owner', tried: '심평원 급여 기준 고시', needs: '급여 기준을 읽어 규칙으로', onPath: false, named: true };
const reviews: Entry = { what: '병원 후기', reason: 'people', tried: '후기를 쓸 사람이 아직 없다', needs: '쓰는 사람들', onPath: false, named: false };
const passWith = (...notReal: Entry[]) => () => ({ mode: 'new', summary: 's', milestones: [{ ...firstPass, notReal }] });
const goes = (...notReal: Entry[]): Record<string, Answer> => ({ plan: passWith(...notReal), build: built, verify: allProven, close: closed });

test('a plan that leaves the one thing\'s path not real builds nothing, and says what is needed from the owner and how it is given', async () => {
  const ran = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이 (이 기기에만)' }, goes(reading, reviews));
  assert.deepEqual(labels(ran.calls), ['plan'], 'no builder starts');
  const planned = ran.calls[0]!.prompt;
  assert.match(planned, /On the path of the one thing the product is for \(what a person gives it, what is done with it, what they get back\), everything is real, or nothing is built/);
  assert.match(planned, /"Not connected yet" and "nobody has read it yet" are not reasons: finding the source and reading it is the work/);
  assert.match(planned, /`sz-eyes secret has <vault id>`/);
  assert.match(planned, /The claim of the one thing is worded on real input and real data/);
  assert.match(planned, /Nothing pretends/);
  assert.match(ran.result.stopped, /^nothing was built/);
  assert.match(ran.result.stopped, /견적서 사진 읽기: it is on the path of the one thing[\s\S]*사진을 읽는 모델의 키, 사장님 것[\s\S]*run `sz-eyes secret has model\/anthropic\/api-key` and put the line it prints to the owner as it stands/);
  assert.match(ran.result.stopped, /start this workflow again with asked: "owner" and their words, word for word, in answers/);
  assert.doesNotMatch(ran.result.stopped, /병원 후기/, 'what may stand off the path is not asked for');
  assert.deepEqual(ran.result.needed.map((n: { what: string; give: string }) => [n.what, n.give]), [['견적서 사진 읽기', 'sz-eyes secret has model/anthropic/api-key']]);
  assert.ok(ran.logs.includes(ran.result.stopped), 'the log says it as the return does');
  assert.deepEqual(ran.result.milestones, []);
  assert.deepEqual(ran.result.notBuilt, ['첫 판']);
});

test('a key that is an arm\'s is asked for with the arm\'s own guide, and a name that is not an arm\'s is never put in a command', async () => {
  const ran = await run({ request: ESTIMATE, asked: 'away' }, goes({ ...reading, arm: 'read' }, { ...prices, arm: 'public-data; rm -rf ~' }));
  assert.deepEqual(labels(ran.calls), ['plan'], 'no builder starts');
  assert.match(ran.calls[0]!.prompt, /the arms \(`sz-eyes arm list`\), and `sz-eyes arm need <name>` says whether an arm's keys are in the vault, with the owner's steps when they are not/);
  assert.match(ran.result.stopped, /견적서 사진 읽기[^\]]*run `sz-eyes arm need read` and put what it prints to the owner as it stands/);
  assert.doesNotMatch(ran.result.stopped, /rm -rf/);
  assert.deepEqual(ran.result.needed.map((n: { steps: string }) => n.steps), ['sz-eyes arm need read', '']);
});

test('what the owner\'s request names, or puts off as later, is not left out or made an example without their words, found in what they said', async () => {
  const named = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이' }, goes(warnings));
  assert.deepEqual(labels(named.calls), ['plan']);
  assert.match(named.result.stopped, /보험이 안 되는 항목 경고: the owner's request names it/);
  // Words the plan gives as the owner's that are not in what they said are not their word.
  const made = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이' }, goes({ ...warnings, said: '경고는 나중에 해도 돼요' }));
  assert.deepEqual(labels(made.calls), ['plan']);
  assert.match(made.result.stopped, /the words given as theirs, "경고는 나중에 해도 돼요", are not in their request or their answers/);
  // With the owner away, what the session wrote is not their word.
  const away = await run({ request: ESTIMATE, asked: 'away', answers: '경고는 나중에 해도 돼요' }, goes({ ...warnings, said: '경고는 나중에 해도 돼요' }));
  assert.deepEqual(labels(away.calls), ['plan']);
  // "Later" is the owner's to say.
  const later = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이' }, goes({ ...reviews, reason: 'later' }));
  assert.deepEqual(labels(later.calls), ['plan']);
  assert.match(later.result.stopped, /병원 후기: it is put off as later/);
  // Listed without saying where it was looked for: nothing is built on a list nobody looked behind.
  const unlooked = await run({ request: ESTIMATE }, goes({ ...reviews, tried: ' ' }));
  assert.deepEqual(labels(unlooked.calls), ['plan']);
  assert.match(unlooked.result.stopped, /병원 후기: it is listed without looking/);
});

test('with the owner\'s words the same entries go on, the builder is handed the list and adds nothing to it, and the one thing is shown from a real input', async () => {
  const answers = '계정: 없이 (이 기기에만)\n가격 데이터: 키 받기 전에는 일단 예시로 지어\n경고: 나중에';
  const ran = await run({ request: ESTIMATE, asked: 'owner', answers }, goes({ ...prices, said: '“키 받기 전에는  일단 예시로 지어”' }, { ...warnings, reason: 'later', said: '경고: 나중에' }, reviews));
  assert.deepEqual(labels(ran.calls), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.equal(ran.result.stopped, null);
  assert.deepEqual(ran.result.needed, []);
  const builder = ran.calls.find((c) => c.label === 'build:m1')!.prompt;
  assert.match(builder, /What is not real yet in this milestone, as the plan lists it[^\n]*\n- 동네 평균 가격 \| owner \| [^\n]*\| the owner allowed it for now: "키 받기 전에는 일단 예시로 지어"\n- 보험이 안 되는 항목 경고 \| later \| [^\n]*\n- 병원 후기 \| people \| 쓰는 사람들\n/);
  assert.match(builder, /Whoever builds adds nothing to this list[\s\S]*do not put an example and a line on the screen in its place: stop, commit what you built, and return it under "notReal"/);
  const look = ran.calls.find((c) => c.label === 'verify:m1')!.prompt;
  assert.match(look, /The claim of the one thing the product is for \(the spec names it\) is shown from a real input to a real result[\s\S]*Shown on an example, a fixture or figures the product made up, it is refuted, whatever the screen says about itself/);
  assert.match(look, /except what the owner allowed to be an example for now: 동네 평균 가격/);
  assert.ok(ran.logs.some((l) => /^not real yet in "첫 판": 동네 평균 가격 \(owner; the owner: "키 받기 전에는 일단 예시로 지어"\); 보험이 안 되는 항목 경고 \(later; the owner: "경고: 나중에"\); 병원 후기 \(people\)$/.test(l)), ran.logs.join('\n'));
});

test('an entry off the path with one of the four reasons goes on; a builder that finds something cannot be made real stops the run, and so does a plan after the first pass', async () => {
  const off = await run({ request: ESTIMATE }, goes(reviews));
  assert.deepEqual(labels(off.calls), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.equal(off.result.stopped, null);
  // A plan with nothing listed: the builder is told so, and still that it adds nothing; the fixer puts in no example either.
  const plain = await run({ request: 'x' }, { plan: plan('m1'), build: built, fix: () => ({ fixed: ['two'] }), verify: (_c: Call, nth: number) => (nth === 0 ? { proven: ['one'], refuted: [{ id: 'two', fact: '예시 가격으로 나온다' }], unchecked: [] } : allProven()), close: closed });
  assert.match(plain.calls.find((c) => c.label === 'build:m1')!.prompt, /Nothing in this milestone is listed as not real: all of it is real\. Whoever builds adds nothing to this list/);
  assert.match(plain.calls.find((c) => c.label === 'verify:m1')!.prompt, /shown from a real input to a real result/);
  assert.match(plain.calls.find((c) => c.label === 'verify:m1:again')!.prompt, /shown from a real input to a real result/);
  assert.match(plain.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /Nothing is put in as an example to make a claim true/);

  // The builder found it cannot be made real: it stops and brings it back, and nobody verifies an example.
  const found = await run({ request: ESTIMATE }, { plan: plan('m1', 'm2'), build: (c: Call) => ({ ...built(c), notReal: [{ what: '동네 평균 가격', tried: '오픈 API가 키 없이 401', needs: '사장님이 받는 무료 키', vault: 'data/hira/service-key' }] }), verify: allProven, close: closed });
  assert.deepEqual(labels(found.calls), ['plan', 'build:m1']);
  assert.match(found.result.stopped, /^milestone "title m1" stopped on what cannot be made real with what is at hand[\s\S]*동네 평균 가격: 사장님이 받는 무료 키[\s\S]*run `sz-eyes secret has data\/hira\/service-key` and put the line it prints to the owner as it stands/);
  assert.deepEqual(found.result.needed.map((n: { what: string }) => n.what), ['동네 평균 가격']);
  assert.deepEqual(found.result.notBuilt, ['title m1', 'title m2']);

  // A vault id that is not one is never put in a command the owner pastes.
  const odd = await run({ request: ESTIMATE }, goes({ ...reading, vault: 'key; rm -rf ~' }));
  assert.doesNotMatch(odd.result.stopped, /secret (set|has) key; rm/);
  assert.match(odd.result.stopped, /"key; rm -rf ~" is not a vault id/);

  // What comes after the first pass is held to the same list before its builders start.
  const cut = { ...firstPass, notReal: [reviews] };
  const after = await run({ request: ESTIMATE }, { plan: (_c: Call, nth: number) => (nth === 0 ? { mode: 'new', summary: 's', milestones: [cut], later: [{ title: '가격 깊이', what: 'w' }] } : { mode: 'continue', summary: 's', milestones: [{ ...cut, state: 'closed' }, { id: 'm2', title: '가격 깊이', builds: 'b', claims: [claim('one')], notReal: [prices] }] }), build: built, verify: allProven, close: closed });
  assert.deepEqual(labels(after.calls), ['plan', 'build:m1', 'verify:m1', 'close:m1', 'plan:after']);
  assert.match(after.result.stopped, /^the first pass stands; nothing after it was built[\s\S]*동네 평균 가격: it is on the path of the one thing/);
  assert.deepEqual(after.result.milestones.map((m: { id: string }) => m.id), ['m1']);
});

test('the stop at the drawing says what the build needs from the owner and how each is given, and the screens are planned by the same rule', async () => {
  const ran = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이' }, drawing({ plan: needed, screens: () => ({ ...planned, notReal: [reading, reviews] }) }));
  assert.deepEqual(labels(ran.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design']);
  const ready = ran.logs.find((l) => /^DESIGN READY/.test(l))!;
  assert.match(ready, /all 3 hold at phone size and at their limits\. Before the build, from the owner: 견적서 사진 읽기: 사진을 읽는 모델의 키, 사장님 것 \(`sz-eyes secret has model\/anthropic\/api-key`\)\. Not real yet in the first pass, each said on its screen: 병원 후기 \(people\)\.$/);
  assert.match(ran.result.stopped, /^the prototype waits for the owner[\s\S]*Before the build, from the owner: 견적서 사진 읽기[\s\S]*a key they put in the vault themselves, in their own terminal \(run the command in brackets and put what it prints to them as it stands: their steps and the line that stores the key\), or their words that it may be an example for now, which go word for word into answers \(asked: "owner"\) when this workflow is started again/);
  assert.deepEqual(ran.result.needed.map((n: { what: string }) => n.what), ['견적서 사진 읽기']);
  // No stop carries a storing line of its own: `sz-eyes` is not on the PATH of the owner's shell, and only the tool
  // can print the line whole. Where the key is an arm's, the bracket names the arm's guide.
  assert.doesNotMatch(`${ready} ${ran.result.stopped}`, /pbpaste/);
  const armed = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이' }, drawing({ plan: needed, screens: () => ({ ...planned, notReal: [{ ...reading, arm: 'read' }] }) }));
  assert.match(armed.logs.find((l) => /^DESIGN READY/.test(l))!, /사진을 읽는 모델의 키, 사장님 것 \(`sz-eyes arm need read`\)\.$/);
  // The sweep's line counts every drawing (states and limits too) and calls each a screen: the stop says both
  // numbers, so 3 screens beside "7 screens" is not read as a disagreement (the first real run: 24 and 44).
  const many = await run({ request: ESTIMATE, asked: 'owner', answers: '계정: 없이' }, drawing({ plan: needed, sweep: () => ({ ...holding(), drawings: 7, summary: '7 screens, 7 hold, 0 findings above minor in all; every screen holds (4 s)' }) }));
  assert.match(many.logs.find((l) => /^DESIGN READY/.test(l))!, /^DESIGN READY: open \.sz\/design\/prototype\.html\. 3 screen\(s\) of the plan drawn \(7 drawings with their states and limits\), all 3 hold at phone size and at their limits/);
  assert.match(many.calls.find((c) => c.label === 'sweep:design')!.prompt, /how many drawings the sweep measured/);
  const screens = ran.calls.find((c) => c.label === 'screens')!.prompt;
  assert.match(screens, /everything is real, or nothing is built[\s\S]*"Not connected yet" and "nobody has read it yet" are not reasons/);
  assert.match(screens, /Return that list under "notReal"/);
  // Nothing asked of the owner: the stop reads as before.
  const plainStop = await run({ request: 'x' }, drawing({ plan: needed }));
  assert.match(plainStop.logs.find((l) => /^DESIGN READY/.test(l))!, /hold at phone size and at their limits$/);
  assert.doesNotMatch(plainStop.result.stopped, /Before the build, from the owner/);
});

test('an agent the workflow starts by type and tells to load skills has the Skill tool, and a verifier counts only a check that passes in front of it', () => {
  // Every prompt carries "Load the skills you need with the Skill tool", and the verifier's own file says to read
  // `sz:verify`. With `tools: Read, Grep, Glob, Bash` it could not: in two whole runs (2026-11-17, 2026-11-18) each
  // verifier searched the disk for the file (`find / ... SKILL.md`, two minutes each), and two of five read the
  // copy in another checkout of the repository, not the one of the plugin that was running.
  const file = (name: string): string => readFileSync(fileURLToPath(new URL(`../../../plugin/agents/${name}.md`, import.meta.url)), 'utf8');
  const types = [...new Set([...SOURCE.matchAll(/agentType: 'sz:([a-z-]+)'/g)].map((m) => m[1]!))];
  assert.deepEqual(types.sort(), ['arbiter', 'facts', 'redteam', 'verifier']);
  assert.match(SOURCE, /Load the skills you need with the Skill tool/);
  for (const type of types) {
    const tools = /^tools:\s*(.+)$/m.exec(file(type))?.[1]?.split(',').map((t) => t.trim()) ?? [];
    // The two readers get their entire assignments in the prompt. Only adjudication and verification load skills.
    if (type === 'facts' || type === 'redteam') assert.deepEqual(tools, ['Read', 'Bash', 'WebSearch', 'WebFetch']);
    else assert.ok(tools.includes('Skill'), `${type}: told to load skills, and has no Skill tool (${tools.join(', ')})`);
    assert.ok(!tools.includes('Write'), `${type}: writes with commands under the evidence folder, and is given no tool that edits the product by hand`);
  }
  // 2026-11-18: a flow that did not walk to its end in any of ten runs at the second look, and its claim left proven
  // on the run of the first look.
  assert.match(file('verifier'), /\*\*A check proves a claim only when it passes in front of you\.\*\*[^\n]*never left `proven` on an earlier run/);
});

test('the frozen checks a builder disputes go to one arbiter in one sitting, and a fault other checks share is corrected in them too', async () => {
  // 2026-11-18, the phone milestone: eleven disputes, eleven arbiters one after another for 75 minutes, each
  // starting the product again, three in a row stopped by the same Safari tip. One of them corrected a helper's
  // call in one flow (`r=$(api ...)` loses the status the helper keeps); another flow called it the same way,
  // passed by chance on the status of an earlier call, and was left as it was.
  const proven = () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] });
  const disputing = (disputes: { file: string; problem: string }[]) => ({
    plan: plan('m1'),
    build: (call: Call) => ({ ...built(call), disputes }),
    arbiter: () => ({ rulings: disputes.map((d) => ({ file: d.file, which: 'check', now: 'passes' })) }),
    verify: proven,
    close: closed,
  });

  const three = await run({ request: 'x' }, disputing([
    { file: 'e2e/ios/01-signin.sh', problem: '따옴표가 잘못되어 셸이 다르게 읽음' },
    { file: 'e2e/ios/02-weigh.sh', problem: '대기 시간이 10초라 스택이 깨기 전에 끝남' },
    { file: 'e2e/ios/03-steps.sh', problem: 'r=$(api ...) 뒤에 $CODE가 비어 있음' },
  ]));
  const rulings = three.calls.filter((c) => c.label.startsWith('arbiter:'));
  assert.equal(rulings.length, 1, `one arbiter for the three: ${three.calls.map((c) => c.label).join(', ')}`);
  const prompt = rulings[0]!.prompt;
  for (const part of ['`e2e/ios/01-signin.sh`: 따옴표가 잘못되어 셸이 다르게 읽음', '`e2e/ios/02-weigh.sh`: 대기 시간이 10초라', '`e2e/ios/03-steps.sh`: r=$(api ...) 뒤에 $CODE가 비어 있음']) assert.ok(prompt.includes(part), `the arbiter is handed: ${part}`);
  assert.match(prompt, /Settle 3 disputes about frozen checks/);
  assert.match(prompt, /Start what they need once[^.]*and settle them one after another on it/);
  assert.match(prompt, /return what you decided for each/);
  // Said in the request itself, not only in the arbiter's own file: on a real session (2026-11-18) the arbiter
  // found the fault in a third check and corrected it, and the command that records the correction was refused
  // as something nobody had asked for, because the request named two files.
  assert.match(prompt, /other frozen checks share[^.]*those are yours to correct too, though nobody disputed them[^.]*`sz-eyes contract amend`/);
  assert.ok(three.calls.findIndex((c) => c.label.startsWith('arbiter:')) < three.calls.findIndex((c) => c.label.startsWith('verify:')), 'settled before anyone verifies');

  const single = await run({ request: 'x' }, disputing([{ file: 'test/rule.test.mjs', problem: '기대값을 잘못 옮겨 적음' }]));
  const only = single.calls.filter((c) => c.label.startsWith('arbiter:'));
  assert.equal(only.length, 1);
  assert.match(only[0]!.prompt, /Settle a dispute about a frozen check/);
  assert.ok(only[0]!.prompt.includes('`test/rule.test.mjs`: 기대값을 잘못 옮겨 적음'));
  assert.doesNotMatch(only[0]!.prompt, /one after another/);

  const none = await run({ request: 'x' }, disputing([]));
  assert.ok(!none.calls.some((c) => c.label.startsWith('arbiter:')), 'nobody is started when nothing is disputed');

  // The arbiter's own instructions: several files in one sitting, and the same fault wherever it is.
  const arbiter = readFileSync(fileURLToPath(new URL('../../../plugin/agents/arbiter.md', import.meta.url)), 'utf8');
  assert.match(arbiter, /one or more frozen files/);
  assert.match(arbiter, /\*\*The same fault in other checks\.\*\*[^\n]*passes by chance[^\n]*`sz-eyes contract amend`/);
  // (2026-11-21: a run that went on from a built milestone was handed, as disputes, four checks an arbiter had
  // corrected two days before, and an arbiter spent ten minutes finding each of them right.)
  assert.match(SOURCE, /under "disputes" any frozen check the earlier run reported as wrong about how it checks and nobody has corrected since: one the contract lists as corrected[^.]*is settled, and is not listed again/);
  // (2026-11-19: three corrected flows stayed uncommitted to the end of the run, while every verifier's copy is
  // made from what is committed.)
  // Until 2026-11-26 the arbiter was told to commit the check itself, and a session that told it otherwise left a
  // correction in the working folder. The command that records a correction now commits it, and this says so.
  assert.match(arbiter, /That command records the correction and commits the check and the contract together, and nothing else/);
  assert.match(arbiter, /Where it says the commit did not happen and ends with an error, settle what stopped it and commit those two paths yourself, and no other/);
});

test('a milestone an earlier run looked at whole and left with claims shown false is taken up at the fix', async () => {
  // (2026-11-19: a first pass stopped with two of twenty claims shown false. Going on meant five verifiers looking
  // at all twenty again, three quarters of an hour, before anyone mended the two.)
  const left = (looked: unknown) => ({
    plan: () => ({ mode: 'continue', summary: 's', milestones: [{ id: 'm1', title: '첫 판', builds: 'b', claims: [claim('one'), claim('two'), claim('three'), { id: 'feel', says: 'the owner says so', kind: 'owner', ref: 'the app' }], state: 'built', contractId: 'm1', launch: 'node server.mjs' }] }),
    start: () => ({ launch: 'PORT=$(sz-eyes port) node server.mjs', ...(looked ? { looked } : {}) }),
    build: built,
    fix: () => ({ fixed: ['two'] }),
    verify: ({ label }: Call) => (label === 'verify:m1:again' ? { proven: ['one', 'two', 'three'], refuted: [], unchecked: [{ id: 'feel', why: '주인이 볼 것' }], noticed: ['새로 본 것'] } : { proven: ['one', 'two', 'three'], refuted: [], unchecked: [{ id: 'feel', why: '주인이 볼 것' }] }),
    close: closed,
  });
  const looked = { proven: ['one', 'three'], refuted: [{ id: 'two', fact: '2주 탭이 0.0kg으로 나옴' }], unchecked: [{ id: 'feel', why: '주인이 볼 것' }] };
  const ran = await run({ request: '이어서' }, left(looked));
  assert.deepEqual(ran.calls.map((c) => c.label), ['plan', 'start:m1', 'fix:m1:1', 'verify:m1:again', 'close:m1'], 'nobody looks at all of it again before the fix');
  assert.match(ran.calls.find((c) => c.label === 'start:m1')!.prompt, /Say what the contract records of an earlier look[\s\S]*\[아직\] nobody has looked[\s\S]*If any claim is still \[아직\], leave "looked" out\. You only read them/);
  assert.match(ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /found these claims false:\n- two: 2주 탭이 0\.0kg으로 나옴/);
  // (2026-11-21: taken up after a fix that nobody had looked at, a fixer ran the checks of three claims that were
  // mended already, 21 of its 27 minutes, and the look after it ran them again.)
  assert.match(ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /An earlier run found these and stopped; it, or someone since, may have mended some of them already[^\n]*For each that a commit has mended, say which commit and what it changed, and do not run its check/);
  // The run that stopped may have handed the claim to a fixer twice already: this run does not know, and the log does.
  assert.match(ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /One that was mended before and shown false again by another case of the same kind \(the log shows each earlier mend\) is not mended by one more patch for the case named: mend the kind/);
  const again = ran.calls.find((c) => c.label === 'verify:m1:again')!.prompt;
  assert.match(again, /These claims of the contract were shown false before: two\. Check each from the start/);
  assert.match(again, /show again this contract's other claims and what stood before/, 'every claim is shown again after the fix, as after any fix');
  assert.match(again, /Under "noticed" return only what you notice that is new/, 'what the earlier look noticed is in the contract, and is not called nothing');
  assert.ok(ran.logs.some((l) => /첫 판: an earlier run looked at all of it and left 1 claim\(s\) shown false \(two\): those are mended first/.test(l)), ran.logs.join('\n'));
  assert.equal(ran.result.stopped, null);
  assert.deepEqual([...ran.result.milestones[0].proven].sort(), ['one', 'three', 'two']);
  assert.deepEqual(ran.result.milestones[0].noticed, ['새로 본 것']);

  // A look that was cut (a claim nobody has looked at), or that left nothing to mend, is not taken up: all of it is looked at.
  const cut = await run({ request: '이어서' }, left({ proven: ['one'], refuted: [{ id: 'two', fact: 'x' }], unchecked: [] }));
  assert.deepEqual(cut.calls.map((c) => c.label), ['plan', 'start:m1', 'verify:m1', 'close:m1']);
  const whole = await run({ request: '이어서' }, left({ proven: ['one', 'two', 'three'], refuted: [], unchecked: [{ id: 'feel', why: '주인이 볼 것' }] }));
  assert.deepEqual(whole.calls.map((c) => c.label), ['plan', 'start:m1', 'verify:m1', 'close:m1']);
  const silent = await run({ request: '이어서' }, left(null));
  assert.deepEqual(silent.calls.map((c) => c.label), ['plan', 'start:m1', 'verify:m1', 'close:m1']);

  // A claim set aside for the owner then is still theirs, and a promise of earlier work found broken is mended too.
  const more = await run({ request: '이어서' }, { ...left({ proven: ['one'], refuted: [], unchecked: [{ id: 'feel', why: '주인이 볼 것' }], aside: ['two', 'three'], broken: [{ key: 'm0/keeps', fact: '닫았다 열면 기록이 없음' }] }), verify: () => ({ proven: ['one'], refuted: [], unchecked: [], held: ['m0/keeps'] }) });
  assert.deepEqual(more.calls.map((c) => c.label), ['plan', 'start:m1', 'fix:m1:1', 'verify:m1:again', 'close:m1']);
  assert.match(more.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /true before this work and are not now[\s\S]*- m0\/keeps: 닫았다 열면 기록이 없음/);
  assert.deepEqual(more.result.forOwner.map((line: string) => line.split(':')[0]), ['m1/two', 'm1/three']);
});

test('a claim is handed to a fixer twice at most, and what a later look shows false for the first time still gets its fix', async () => {
  // (2026-11-19: stopped "after two fixes" with two claims shown false, one found only at the third look and one
  // mended once. Each fix had made true what it was handed; each look had found something the one before had not.)
  const three = { plan: () => ({ mode: 'extend', summary: 's', milestones: [{ id: 'm1', title: 'title m1', builds: 'b', claims: [claim('one'), claim('two'), claim('three')] }] }), build: built, fix: () => ({ fixed: [] }), close: closed };
  const looks = (...each: { id: string; fact: string }[][]) => (_: Call, nth: number) => {
    const refuted = each[Math.min(nth, each.length - 1)]!;
    return { proven: ['one', 'two', 'three'].filter((id) => !refuted.some((r) => r.id === id)), refuted, unchecked: [] };
  };
  const f = (id: string) => ({ id, fact: `${id} is not so` });

  // Look 1 finds one; look 2 finds two; look 3 finds two still false and three for the first time: a third fix, and it closes.
  const late = await run({ request: 'x' }, { ...three, verify: looks([f('one')], [f('two')], [f('two'), f('three')], []) });
  assert.deepEqual(late.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'verify:m1:again', 'fix:m1:2', 'verify:m1:again', 'fix:m1:3', 'verify:m1:again', 'close:m1']);
  assert.match(late.calls.find((c) => c.label === 'fix:m1:3')!.prompt, /- two: two is not so\n- three: three is not so/);
  assert.equal(late.result.stopped, null);
  // A claim handed over a second time comes with what was found the first time, and its fixer is told to mend the
  // kind or say it cannot be made true. (2026-11-22: three looks showed one claim false by three sets of cases of
  // one kind; two fixers each patched the cases they were shown, and the milestone stayed open.)
  const moved = await run({ request: 'x' }, { ...three, verify: looks([{ id: 'one', fact: '"박서연"이 기록에 남는다' }], [{ id: 'one', fact: '"김구"가 기록에 남는다' }, f('two')], []) });
  const second = moved.calls.find((c) => c.label === 'fix:m1:2')!.prompt;
  assert.ok(second.includes('- one: "김구"가 기록에 남는다\n- two: two is not so'), 'what was found now');
  assert.ok(second.includes('This one was mended once already and shown false again. What was found the time before:\n- one: "박서연"이 기록에 남는다\nA claim is handed to a fixer twice: this is the last time.'), 'what was found before, for the claim handed over again and not for the new one');
  assert.match(second, /Mend the kind: change what makes such cases possible, so that none of the kind is left[^.]*, and say under "fixed" why no further case of the kind can come\. If that cannot be done, the claim cannot be made true as it is worded: put it under "notFixed" and say why\./);
  assert.doesNotMatch(moved.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /mended once already/);

  // The same claim false after two fixes: the run stops there, as it always did, though another claim is new.
  const stuck = await run({ request: 'x' }, { ...three, verify: looks([f('one')], [f('one')], [f('one'), f('three')]), close: () => ({ report: 'r.html', closed: false, line: 'l' }) });
  assert.deepEqual(stuck.calls.map((c) => c.label), ['plan', 'build:m1', 'verify:m1', 'fix:m1:1', 'verify:m1:again', 'fix:m1:2', 'verify:m1:again', 'rule:m1:last', 'close:m1']);
  assert.match(stuck.result.stopped, /still has 2 claim\(s\) shown false and 0 promise\(s\) of earlier work broken after two fixes \(a claim is handed to a fixer twice at most, and a milestone is mended four times at most\): one \(one is not so\); three \(three is not so\)/);

  // Something new at every look: four fixes, and then it stops.
  const rolling = (_: Call, nth: number) => { const id = ['one', 'two', 'three'][nth % 3]!; return { proven: ['one', 'two', 'three'].filter((other) => other !== id), refuted: [f(id)], unchecked: [] }; };
  const endless = await run({ request: 'x' }, { ...three, verify: rolling, close: () => ({ report: 'r.html', closed: false, line: 'l' }) });
  assert.deepEqual(endless.calls.filter((c) => c.label.startsWith('fix:')).map((c) => c.label), ['fix:m1:1', 'fix:m1:2', 'fix:m1:3', 'fix:m1:4']);
  assert.match(endless.result.stopped, /still has 1 claim\(s\) shown false and 0 promise\(s\) of earlier work broken after four fixes \(a claim is handed/);
});

test('a milestone stopped with a claim still false names the ways on, and what is known is written where the owner looks', async () => {
  // (2026-11-26: a run stopped with one claim of seven still false. The stop said how often it had been mended and
  // nothing of what could be done. The session offered the owner "leave it in the backlog and go on", twice; the
  // owner chose it; `sz-eyes contract close` refused with "still owes".)
  const open = () => ({ report: 'r.html', closed: false, line: 'l' });
  const stuck = await run({ request: 'x' }, { plan: plan('m1'), build: built, fix: () => ({ fixed: [] }), close: open, verify: () => ({ proven: ['one'], refuted: [{ id: 'two', fact: '창 밖 소리가 들어간다' }], unchecked: [] }) });
  assert.match(stuck.result.stopped, /still has 1 claim\(s\) shown false and 0 promise\(s\) of earlier work broken after two fixes \(a claim is handed to a fixer twice at most, and a milestone is mended four times at most\): two \(창 밖 소리가 들어간다\)\. Its contract stays open and nothing is built on it\. There are three ways on, and no other: start the run again/);
  assert.match(stuck.result.stopped, /where it is the claim's own words that are wrong, they are ruled so and the claim waits for the owner \(`sz:arbiter` records `sz-eyes contract dispute`; whoever ruled at the end of this run found the product wrong, and a run started again asks again after its fix\)/);
  // A ruling that did not answer is not said to have found anything.
  const mute = await run({ request: 'x' }, { plan: plan('m1'), build: built, fix: () => ({ fixed: [] }), close: open, rule: () => null, verify: () => ({ proven: ['one'], refuted: [{ id: 'two', fact: '창 밖 소리가 들어간다' }], unchecked: [] }) });
  assert.match(mute.result.stopped, /nobody ruled at the end of this run \(no answer\), and a run started again asks again after its fix/);
  // A milestone built in a folder of its own has its contract there: the command says where.
  assert.match(SOURCE, /sz-eyes contract close \$\{built\.contractId\}\$\{where \? ` --dir \$\{where\}` : ''\} --accepted/);
  assert.match(stuck.result.stopped, /close it on their words \(`sz-eyes contract close m1 --accepted "<their words>"`: it is written down as a known limit, and does not stand\)/);
  assert.match(stuck.result.stopped, /A line in \.sz\/backlog\.md closes no contract, and no agent writes the owner's words for them\.$/);
  const closer = stuck.calls.find((c) => c.label === 'close:m1')!.prompt;
  assert.match(closer, /`sz-eyes contract close` refuses with "still owes" while a claim is shown false, no line of `\.sz\/backlog\.md` changes that, and you do not pass `--accepted` \(those words are the owner's alone\)/);
  assert.match(closer, /`sz-eyes backlog add "<one line>" --from "계약 m1"`: one line for each claim shown false/);
  assert.match(closer, /one for each line that command lists as noticed, word for word/);
  assert.match(closer, /A backlog line is how the next work finds this, never a way to close the contract\./);
  // A milestone that closes is told none of that.
  const fine = await run({ request: 'x' }, { plan: plan('m1'), build: built, close: closed, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }) });
  assert.doesNotMatch(fine.calls.find((c) => c.label === 'close:m1')!.prompt, /backlog add/);

  // What stood before and broke is not closed over on anyone's word: the stop does not offer it.
  const broke = await run({ request: 'x' }, { plan: plan('m1'), build: built, fix: () => ({ fixed: [] }), close: open, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [], broken: [{ key: 'first/keeps', fact: '다시 오면 기록이 없다' }] }) });
  assert.match(broke.result.stopped, /still has 0 claim\(s\) shown false and 1 promise\(s\) of earlier work broken/);
  assert.match(broke.result.stopped, /Its contract stays open and nothing is built on it\. A promise of earlier work found broken is not closed over on anyone's word/);
  assert.doesNotMatch(broke.result.stopped, /--accepted|three ways/);

  const work = readFileSync(fileURLToPath(new URL('../../../plugin/skills/work/SKILL.md', import.meta.url)), 'utf8');
  assert.match(work, /`sz-eyes contract close` refuses while a claim is shown false \(`still owes`\), and a line in `\.sz\/backlog\.md` never closes it/);
  assert.match(work, /Say these three to the owner, not a guess, and never write their words for them/);
  assert.match(work, /Do not tell them a claim shown false can be left in the backlog and the work go on: it cannot/);
  const when = /whenToUse: '([^\n]*)',\n/.exec(SOURCE)![1]!;
  assert.match(when, /put those to the owner as it names them\. A line in the backlog closes no contract, so do not offer one\.$/);
  assert.match(readFileSync(fileURLToPath(new URL('../../../plugin/README.md', import.meta.url)), 'utf8'), /`\.sz\/backlog\.md` 한 줄은 계약을 닫지 못한다/);
});

test('a look, each fix and each ruling say where they stand while the run goes on, and the script asks no clock', async () => {
  // (2026-11-26: two looks ran 39 and 43 minutes with nothing said. The owner, watching the run, asked what
  // "day-true again" was; the session, which is woken only when the run ends, had said nothing for 59 minutes.)
  const ran = await run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed,
    fix: () => ({ fixed: ['two'], notFixed: [] }),
    verify: (_: Call, nth: number) => (nth === 0
      ? { proven: ['one'], refuted: [{ id: 'two', fact: 'f' }], unchecked: [], noticed: ['본 것'] }
      : { proven: ['two'], refuted: [], unchecked: [], noticed: ['본 것'] }),
  });
  const lines = [
    'title m1: the first look begins: 2 claim(s), shown on the running product by one verifier who did not build it',
    'title m1: the first look is back: 1 proven, 1 refuted, 0 unchecked, 1 noticed outside the claims',
    'title m1: fix 1 begins (a claim is mended twice at most, a milestone four times): two',
    'title m1: fix 1 is back: 1 mended',
    'title m1: every claim is shown again on the product as the fix leaves it (from the start: two)',
    'title m1: the look after fix 1 is back: 2 proven, 0 refuted, 0 unchecked, 1 noticed outside the claims',
  ];
  const at = lines.map((l) => ran.logs.indexOf(l));
  assert.ok(at.every((i) => i >= 0), `${JSON.stringify(at)}\n${ran.logs.join('\n')}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b), 'in the order things happened');

  // A look shared among several says when each of them is back, not only the sum; and what a fixer could not mend,
  // and what a ruling leaves false, are said as they come.
  const many = Array.from({ length: 10 }, (_, k) => ({ ...claim(`c${k + 1}`), kind: 'flow', ref: `flows/c${k + 1}.flow` }));
  const big = await run({ request: 'x' }, {
    plan: () => ({ mode: 'new', summary: 's', milestones: [{ id: 'm1', title: '첫 판', builds: 'b', claims: many }] }),
    build: built, close: closed,
    fix: (_: Call, nth: number) => (nth === 0 ? { fixed: [], notFixed: ['c7: 합계를 내는 길이 둘이다'] } : { fixed: ['c7'] }),
    verify: ({ label, claims }: Call) => {
      if (label.includes(':again')) return { proven: (claims ?? []).filter((id) => id !== 'c7'), refuted: label.endsWith('1of2') ? [] : [], unchecked: [], ...(label.endsWith('1of2') ? { noticed: [] } : {}) };
      // The first verifier also answers for a claim that is another's: its line counts its own three.
      if (label === 'verify:m1:1of3') return { proven: [...(claims ?? []), 'c9'], refuted: [], unchecked: [] };
      return label === 'verify:m1:2of3' ? { proven: ['c4', 'c5', 'c6'], refuted: [{ id: 'c7', fact: '합계가 0' }], unchecked: [] } : { proven: claims ?? [], refuted: [], unchecked: [] };
    },
  });
  const said = big.logs.filter((l) => l.startsWith('첫 판: '));
  assert.ok(said.includes('첫 판: the first look begins: 10 claim(s), shown on the running product by 3 verifiers side by side who did not build it'), said.join('\n'));
  assert.ok(said.includes('첫 판: verifier 2 of 3 is back: 3 proven, 1 refuted, 0 unchecked'), said.join('\n'));
  assert.ok(said.includes('첫 판: verifier 1 of 3 is back: 3 proven, 0 refuted, 0 unchecked'), said.join('\n'));
  assert.equal(said.filter((l) => /^첫 판: verifier \d of 3 is back: /.test(l)).length, 3);
  assert.ok(said.includes('첫 판: the first look is back: 9 proven, 1 refuted, 0 unchecked'), said.join('\n'));
  assert.ok(said.includes('첫 판: fix 1 is back: 0 mended, 1 it says it could not mend: a ruling follows'), said.join('\n'));
  assert.ok(said.includes('첫 판: the ruling leaves 1 claim(s) shown false: c7'), said.join('\n'));
  assert.ok(said.includes('첫 판: every claim is shown again on the product as the fix leaves it, by 2 verifiers side by side (from the start: c7)'), said.join('\n'));
  assert.equal(said.filter((l) => /^첫 판: after the fix, verifier \d of 2 is back: /.test(l)).length, 4, said.join('\n'));
  assert.ok(said.includes('첫 판: fix 2 begins (a claim is mended twice at most, a milestone four times): c7'), said.join('\n'));

  // A workflow script has no clock and no timers: asking for the time throws in the Workflow runtime, so that a
  // run started again comes out the same, and a table of answers like this one would never show it. (A brief of
  // 2026-11-26 gave each of these lines its minutes from the clock; every run would have ended at its first look.)
  assert.doesNotMatch(SOURCE, /\bDate\b|\bMath\.random\b|\bset(?:Interval|Timeout|Immediate)\b|\bperformance\b/);

  // The session is not woken by those lines: it is told how to hear of them, and to pass them on.
  const work = readFileSync(fileURLToPath(new URL('../../../plugin/skills/work/SKILL.md', import.meta.url)), 'utf8');
  assert.match(work, /\*\*While a run goes on, say where it is\.\*\*/);
  // The count is 0 both before the journal is there and while it has no answer yet: the wait holds through both.
  assert.match(work, /c\(\) \{ cat "\$J" 2>\/dev\/null \| grep -c '"type":"result"'; \}; n=\$\(c\); until \[ "\$\(c\)" != "\$n" \]; do sleep 30; done/);
  const when = /whenToUse: '([^\n]*)',\n/.exec(SOURCE)![1]!;
  assert.match(when, /you are woken only when it ends, so keep a background wait on its journal/);
});

test('a look after a fix does not run what the fix did not reach, and says which commits it compared', async () => {
  // (2026-11-26: 21 looks after fixes, each walking every claim of its verifier: one claim's whole check command,
  // a type check and 1204 tests, ran three times, and 66 screens were photographed again, with nothing changed near them.)
  const ran = await run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed,
    fix: () => ({ fixed: ['two'], notFixed: [] }),
    verify: (_: Call, nth: number) => (nth === 0
      ? { proven: ['one'], refuted: [{ id: 'two', fact: 'f' }], unchecked: [] }
      : { proven: ['two'], refuted: [], unchecked: [], carried: [{ id: 'one', range: 'a3df4b7..e8b7a0d', why: 'the diff named only e2e/two.sh' }, { id: 'two', range: 'a3df4b7..e8b7a0d', why: 'x' }, { id: 'nine', range: 'x..y', why: 'x' }] }),
  });
  const [first, second] = ran.calls.filter((c) => c.label.startsWith('verify:')).map((c) => c.prompt);
  assert.doesNotMatch(first!, /"carried"/, 'a first look runs everything: there is no earlier verdict to stand on');
  assert.match(second!, /Not every such claim needs even its own check, and this goes before what is said above about showing your other claims again/);
  assert.match(second!, /or is listed in the contract as corrected and not committed \(얼린 뒤 고친 검사, 커밋되지 않음: a diff of commits does not see it\)/);
  assert.match(second!, /one whose check is the command that runs all of the project's checks \(any change to the product or to its tests is a change to what that command runs\)/);
  assert.match(second!, /`git diff --name-only <that commit>\.\.HEAD`, run in the project's folder \(a copy is not a repository\)/);
  assert.match(second!, /return it under "carried" with its id, the two commits and what the diff named, and its verdict stands as it was/);
  assert.match(second!, /a module more than one screen uses \(anything the map calls shared\)/);
  assert.match(second!, /Never carried: a claim with no commit on its verdict, a claim shown false before/);
  assert.match(second!, /say which \(`--at <that commit>`\)/);
  assert.match(second!, /Where you cannot tell whether the diff stands near a claim's words, run it\./);
  assert.ok(ran.logs.includes('title m1: 1 claim(s) not run again, the fix did not reach them: one (a3df4b7..e8b7a0d)'), ran.logs.join('\n'));
  // Only a claim an earlier look proved, and that this look gave no verdict to, is carried: a claim just shown
  // again is not, and neither is one the contract does not have.
  assert.deepEqual(ran.result.milestones[0].carried.map((c: { id: string }) => c.id), ['one']);
  assert.deepEqual([...ran.result.milestones[0].proven].sort(), ['one', 'two'], 'a carried claim keeps the verdict it had');
  assert.match(ran.calls.find((c) => c.label === 'close:m1')!.prompt, /2 proven, 0 refuted, 0 unchecked \(1 of those proven were not run again at the last look, because the fix did not reach them: one\)/);
  // Carrying never gives a verdict: a claim shown false and "carried" is still false.
  const dodge = await run({ request: 'x' }, { plan: plan('m1'), build: built, close: () => ({ report: 'r.html', closed: false, line: 'l' }), fix: () => ({ fixed: ['two'] }), verify: (_: Call, nth: number) => (nth === 0 ? { proven: ['one'], refuted: [{ id: 'two', fact: 'f' }], unchecked: [] } : { proven: [], refuted: [], unchecked: [], carried: [{ id: 'two', range: 'a..b', why: 'x' }] }) });
  assert.deepEqual(dodge.result.milestones[0].refuted.map((r: { id: string }) => r.id), ['two']);
  assert.deepEqual(dodge.result.milestones[0].carried, []);
  const verifier = readFileSync(fileURLToPath(new URL('../../../plugin/agents/verifier.md', import.meta.url)), 'utf8');
  assert.match(verifier, /\*\*A claim the change did not reach is not run again, and that is the one way a verdict stands without a look\.\*\*/);
  const skill = readFileSync(fileURLToPath(new URL('../../../plugin/skills/verify/SKILL.md', import.meta.url)), 'utf8');
  assert.match(skill, /## What the change did not reach/);
  assert.match(skill, /A change to one of these reaches every claim/);
  assert.match(SOURCE, /carried: \{ type: 'array', description: 'claims of this contract an earlier look proved/);
  // What the contract and the commits can answer is asked of them, in one command that takes the commit from the
  // verdict; what they cannot (the claim's screen, its rule, a shared file) stays with whoever looks.
  assert.match(second!, /`sz-eyes contract carried m1 <claim>` asks both in one command: it refuses a claim that has to be run \(no commit on its verdict, shown false before, its own check changed or corrected since\)[^.]*\. Where it refuses, run the claim\./);
  assert.match(verifier, /`sz-eyes contract carried <id> <claim>` refuses one that has to be run, and for the rest prints the diff that you then read/);
  assert.match(skill, /`sz-eyes contract carried <id> <claim>`, in the project's folder\. It exits 1 and says why when the claim has to be run[^]*When it exits 0 it has refused nothing and decided nothing/);
  assert.doesNotMatch(`${second}${verifier}${skill}`, /carried[^.\n]*--from/, 'nobody is told to name the commit to compare from');
});

test('a check a ruling corrected is run by a look before the milestone closes: carrying its claim is not taken', async () => {
  // (2026-11-27, shown on a mock run: `rule:m1 -> verify:m1:again -> close:m1` with stopped null. The look after
  // the fix was told nothing of the correction and returned the claim under "carried" over a range that named no
  // commit, and the log said the fix had not reached it.)
  const corrected = { disputed: [], corrected: [{ id: 'two', file: 'flows/two.sh', changed: 'pressed "합계" where the screen now says "총액"' }] };
  const mend = () => ({ fixed: ['one'], notFixed: ['two: the frozen flow flows/two.sh presses the old label'] });
  const first = { proven: ['two'], refuted: [{ id: 'one', fact: '총액이 틀린다' }], unchecked: [], noticed: ['콘솔에 경고 하나', '버튼이 작다'] };
  const carrying = { proven: ['one'], refuted: [], unchecked: [], noticed: ['콘솔에 경고 하나', '버튼이 작다'], stood: 3, carried: [{ id: 'two', range: 'aaaaaaa..bbbbbbb', why: 'the diff named nothing of it' }] };
  const ran = await run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed, fix: mend, rule: () => corrected,
    verify: (_: Call, nth: number) => (nth === 0 ? first : nth === 1 ? carrying : { proven: ['two'], refuted: [], unchecked: [], noticed: ['고친 흐름이 3초 걸린다'] }),
  });
  const looks = ran.calls.filter((c) => c.label.startsWith('verify:'));
  assert.deepEqual(looks.map((c) => c.label), ['verify:m1', 'verify:m1:again', 'verify:m1:again:corrected']);
  // The look after the fix is told which check was corrected and what changed in it, and to record the claim again.
  assert.match(looks[1]!.prompt, /Since their last verdict, a ruling corrected how the frozen checks of these claims press or read \(not what they expect\): two \(flows\/two\.sh: pressed "합계" where the screen now says "총액"\)\. Whoever ruled ran each once and gave no verdict\. Run each by its check as corrected and record it with `sz-eyes contract claim`, also where it holds/);
  assert.match(looks[1]!.prompt, /and one whose check a ruling corrected since its verdict\. When you record a verdict/);
  assert.doesNotMatch(looks[0]!.prompt, /a ruling corrected/, 'a first look is told of no correction: it runs everything');
  // It carried the claim all the same: that is not taken, and one verifier shows it once more by that check alone.
  const narrow = looks[2]!;
  assert.deepEqual(narrow.claims, ['two'], 'the claims it answers for are these and no other');
  assert.match(narrow.prompt, /This look is about these claims and nothing else: two\. Since the last verdict on each, a ruling corrected how its frozen check presses or reads \(not what it expects\), and the look after the fix gave it no verdict: two \(flows\/two\.sh: pressed "합계" where the screen now says "총액"\)\./);
  assert.match(narrow.prompt, /Run no other claim's check, show nothing again of what stood before this work, and look for no new cases/);
  // It is told nothing a look after a fix is told: not that its claim was shown false, not to show the others again.
  for (const said of [/This is a second look, after a fix/, /were shown false before/, /A fix can break a neighbour/, /New cases are tried at this look/, /You are one of \d+ verifiers/, /The flows of this contract have not been written/])
    assert.doesNotMatch(narrow.prompt, said);
  // What every look is told stays: how the product is launched, and that nothing is said of whether a claim is true.
  assert.match(narrow.prompt, /^Verify contract `m1` of the project in the current folder\.[^]*The product is launched like this: PORT=\$\(sz-eyes port\) node server\.mjs\. This look is about these claims/);
  assert.match(narrow.prompt, /I am telling you nothing about whether any claim is true\. Record what you notice that no claim is about with `sz-eyes contract notice`, stop any server you start, and return the verdicts\.$/);
  // And it ends there. What a whole look is told after that (how another case shows a claim false, cases outside
  // the contract, what to return of earlier work) says to do what this one was just told not to. (Found by a
  // reviewer reading the prompt as built: "look for no new cases", then "when you try another case".)
  for (const said of [/when you try another case/, /Try to bring the running product there/, /under "broken" every promise of earlier work/, /"sameAs" names another claim/])
    assert.doesNotMatch(narrow.prompt, said);
  assert.ok(narrow.prompt.length < looks[1]!.prompt.length / 4, `a look at one check is a quarter of a look after a fix at most (${narrow.prompt.length} against ${looks[1]!.prompt.length} characters)`);
  const m1 = ran.result.milestones[0];
  assert.deepEqual(m1.carried, [], 'the corrected claim is not among those the fix did not reach');
  assert.deepEqual([...m1.proven].sort(), ['one', 'two']);
  assert.deepEqual(m1.noticed, ['콘솔에 경고 하나', '버튼이 작다', '고친 흐름이 3초 걸린다'], 'what was noticed before stays, and what the narrow look noticed is added');
  assert.equal(m1.stood, 3, 'what the look after the fix counted of earlier work stays');
  assert.equal(ran.result.stopped, null, 'it was run, so the milestone closes');
  assert.ok(ran.logs.includes('title m1: the look after fix 1 gave no verdict to 1 claim(s) whose check a ruling had corrected (two): shown once more, by the corrected check and nothing else'), ran.logs.join('\n'));
  assert.ok(ran.logs.includes('title m1: the look at the corrected check(s) is back: 1 proven, 0 refuted, 0 unchecked, 1 noticed outside the claims'), ran.logs.join('\n'));
  assert.doesNotMatch(ran.logs.join('\n'), /not run again, the fix did not reach them/, 'nothing says the fix did not reach a corrected check');

  // A look that runs the corrected check and answers for it needs nothing more.
  const straight = await run({ request: 'x' }, { plan: plan('m1'), build: built, close: closed, fix: mend, rule: () => corrected, verify: (_: Call, nth: number) => (nth === 0 ? first : { proven: ['one', 'two'], refuted: [], unchecked: [] }) });
  assert.deepEqual(straight.calls.filter((c) => c.label.startsWith('verify:')).map((c) => c.label), ['verify:m1', 'verify:m1:again']);
  assert.equal(straight.result.stopped, null);

  // Asked once more and left out again (or nobody answers): nothing closes, and the stop says which check.
  for (const third of [carrying, null]) {
    const open = await run({ request: 'x' }, { plan: plan('m1'), build: built, close: closed, fix: mend, rule: () => corrected, verify: (_: Call, nth: number) => (nth === 0 ? first : nth === 1 ? carrying : third) });
    assert.deepEqual(open.calls.filter((c) => c.label.startsWith('verify:')).map((c) => c.label), ['verify:m1', 'verify:m1:again', 'verify:m1:again:corrected'], 'it is asked once, not until it answers');
    assert.match(open.result.stopped, /^milestone "title m1" would close on a claim \(two: flows\/two\.sh\) whose frozen check a ruling corrected and no look has run since: whoever ruled ran the check once and gave no verdict/);
    assert.match(open.result.stopped, /Its contract stays open; started again, the run shows every claim again\.$/);
    assert.equal(open.calls.some((c) => c.label.startsWith('close:')), false, 'nothing closes');
    const left = open.result.milestones[0];
    assert.deepEqual(left.proven, ['one'], 'and the claim is not returned as proven');
    assert.match(left.unchecked.find((u: { id: string }) => u.id === 'two').why, /its check flows\/two\.sh was corrected by a ruling and no look has run it since/);
  }

  // Shown false by its corrected check, it is mended like any claim shown false: the run goes on to the next fix.
  const falseNow = await run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed, rule: (_: Call, nth: number) => (nth === 0 ? corrected : { disputed: [] }),
    fix: (_: Call, nth: number) => (nth === 0 ? mend() : { fixed: ['two'], notFixed: [] }),
    verify: (_: Call, nth: number) => (nth === 0 ? first : nth === 1 ? carrying : nth === 2 ? { proven: [], refuted: [{ id: 'two', fact: '합계가 0으로 나온다' }], unchecked: [] } : { proven: ['two'], refuted: [], unchecked: [] }),
  });
  assert.deepEqual(falseNow.calls.filter((c) => /^(verify|fix|rule):/.test(c.label)).map((c) => c.label), ['verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'verify:m1:again:corrected', 'fix:m1:2', 'verify:m1:again']);
  assert.match(falseNow.calls.find((c) => c.label === 'fix:m1:2')!.prompt, /- two: 합계가 0으로 나온다/);
  assert.equal(falseNow.result.stopped, null);
});

test('a corrected check left out does not end the fixes a claim shown false has left, and one the last ruling corrected is shown before anything stops', async () => {
  // (Found by a reviewer running the first form of this: a narrow look that did not answer ended the fix loop, and a
  // claim with a fix left stopped the run "after one fix"; the corrected claim was returned as proven.)
  const corrected = { disputed: [], corrected: [{ id: 'two', file: 'flows/two.sh', changed: 'pressed "합계"' }] };
  const stillFalse = { proven: [], refuted: [{ id: 'one', fact: '아직 틀린다' }], unchecked: [], carried: [{ id: 'two', range: 'a3df4b7..e8b7a0d', why: 'x' }] };
  const table = (after: (label: string, nth: number) => unknown) => ({
    plan: plan('m1'), build: built, close: closed,
    fix: (_: Call, nth: number) => (nth === 0 ? { fixed: ['one'], notFixed: ['two: flows/two.sh presses the old label'] } : { fixed: ['one'], notFixed: [] }),
    rule: (call: Call) => (call.label === 'rule:m1' ? corrected : { disputed: [] }),
    verify: (call: Call, nth: number) => (nth === 0 ? { proven: ['two'], refuted: [{ id: 'one', fact: '틀린다' }], unchecked: [] } : after(call.label, nth)),
  });
  const steps = (ran: { calls: Call[] }) => ran.calls.filter((c) => /^(verify|fix|rule|close):/.test(c.label)).map((c) => c.label);

  // The narrow look does not answer, and "one" is still false with a fix left: the second fix is made, and the
  // look after it is told of the corrected check again.
  const goesOn = await run({ request: 'x' }, table((label, nth) => (label === 'verify:m1:again:corrected' ? null : nth === 1 ? stillFalse : { proven: ['one', 'two'], refuted: [], unchecked: [] })));
  assert.deepEqual(steps(goesOn), ['verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'verify:m1:again:corrected', 'fix:m1:2', 'verify:m1:again', 'close:m1']);
  assert.match(goesOn.calls.filter((c) => c.label === 'verify:m1:again')[1]!.prompt, /a ruling corrected how the frozen checks of these claims press or read \(not what they expect\): two \(flows\/two\.sh/);
  assert.equal(goesOn.result.stopped, null);

  // Both fixes are used up, "one" is still false and nobody ran the corrected check of "two": the stop is about the
  // claim shown false, says the other beside it, and "two" is not returned as proven.
  const bothOwed = await run({ request: 'x' }, table((label) => (label === 'verify:m1:again:corrected' ? null : stillFalse)));
  assert.deepEqual(steps(bothOwed), ['verify:m1', 'fix:m1:1', 'rule:m1', 'verify:m1:again', 'verify:m1:again:corrected', 'fix:m1:2', 'verify:m1:again', 'verify:m1:again:corrected', 'rule:m1:last', 'close:m1'], 'asked once after each look, and no more');
  assert.match(bothOwed.result.stopped, /^milestone "title m1" still has 1 claim\(s\) shown false and 0 promise\(s\) of earlier work broken after two fixes/);
  assert.match(bothOwed.result.stopped, / Nor has any look run the check of two: flows\/two\.sh since a ruling corrected it: that claim is returned as not checked, and a run started again shows every claim after its fix\.$/);
  const left = bothOwed.result.milestones[0];
  assert.deepEqual(left.proven, []);
  assert.deepEqual(left.unchecked.map((u: { id: string }) => u.id), ['two']);
  assert.match(bothOwed.calls.find((c) => c.label === 'close:m1')!.prompt, /0 proven, 1 refuted, 1 unchecked/, 'and whoever writes the progress line is given the same figures');

  // The last ruling, after the fixes are used up, sets the false claim aside and corrects the check of another:
  // that check is shown once before anything stops, and the milestone closes on it.
  const lastRuling = { disputed: [{ id: 'one', ruling: '약속의 문구가 틀렸다: 출처는 80이라고 한다' }], corrected: [{ id: 'two', file: 'flows/two.sh', changed: 'pressed "합계"' }] };
  const late = (third: unknown) => run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed, fix: () => ({ fixed: ['one'], notFixed: [] }),
    rule: () => lastRuling,
    verify: (call: Call, nth: number) => (call.label === 'verify:m1:again:corrected' ? third : nth === 0 ? { proven: ['two'], refuted: [{ id: 'one', fact: '틀린다' }], unchecked: [] } : { proven: [], refuted: [{ id: 'one', fact: '아직 틀린다' }], unchecked: [] }),
  });
  const shown = await late({ proven: ['two'], refuted: [], unchecked: [] });
  assert.deepEqual(steps(shown), ['verify:m1', 'fix:m1:1', 'verify:m1:again', 'fix:m1:2', 'verify:m1:again', 'rule:m1:last', 'verify:m1:again:corrected', 'close:m1']);
  assert.ok(shown.logs.includes('title m1: no look has been made since the last ruling, so none gave a verdict to 1 claim(s) whose check a ruling had corrected (two): shown once more, by the corrected check and nothing else'), shown.logs.join('\n'));
  assert.equal(shown.result.stopped, null);
  const unshown = await late(null);
  assert.match(unshown.result.stopped, /^milestone "title m1" would close on a claim \(two: flows\/two\.sh\) whose frozen check a ruling corrected and no look has run since/);
  assert.equal(unshown.calls.some((c) => c.label.startsWith('close:')), false);

  // A ruling that corrects two files for one claim (its flow, and a helper the flow calls) has both named.
  const twoFiles = await run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed,
    fix: () => ({ fixed: ['one'], notFixed: ['two: flows/two.sh and its helper press the old label'] }),
    rule: () => ({ disputed: [], corrected: [{ id: 'two', file: 'flows/two.sh', changed: 'pressed "합계"' }, { id: 'two', file: 'flows/helper.sh', changed: 'waited for "합계"' }] }),
    verify: (_: Call, nth: number) => (nth === 0 ? { proven: ['two'], refuted: [{ id: 'one', fact: '틀린다' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }),
  });
  assert.match(twoFiles.calls.find((c) => c.label === 'verify:m1:again')!.prompt, /two \(flows\/two\.sh, flows\/helper\.sh: pressed "합계"; waited for "합계"\)/);

  // Whoever closes is told that such a refusal is not theirs to settle with a verdict.
  assert.match(goesOn.calls.find((c) => c.label === 'close:m1')!.prompt, /It refuses as well for a claim proven before its check was corrected and not shown since: that claim is a verifier's to show, so record no verdict yourself, leave the contract open/);
});

test('with the look after a fix shared between verifiers, each is told of the corrected checks among its own claims, and one verifier shows what was left out', async () => {
  // A first pass has twenty claims and more: the look after a fix is shared, and a narrow look is not.
  const ids = Array.from({ length: 24 }, (_, i) => `c${i + 1}`);
  const ran = await run({ request: 'x' }, {
    plan: () => ({ mode: 'extend', summary: 's', milestones: [{ id: 'm1', title: 'title m1', builds: 'b', claims: ids.map((id) => claim(id)) }] }),
    build: built, close: closed,
    fix: () => ({ fixed: ['c1'], notFixed: ['c2: the frozen flow presses the old label'] }),
    rule: () => ({ disputed: [], corrected: [{ id: 'c2', file: 'flows/c2.sh', changed: 'pressed the old label' }] }),
    verify: (call: Call) => {
      const mine = call.claims ?? ids;
      if (call.label === 'verify:m1:again:corrected') return { proven: ['c2'], refuted: [], unchecked: [] };
      if (call.label.startsWith('verify:m1:again')) return { proven: mine.filter((id) => id === 'c1'), refuted: [], unchecked: [], carried: mine.filter((id) => id !== 'c1').map((id) => ({ id, range: 'a3df4b7..e8b7a0d', why: 'x' })) };
      return { proven: mine.filter((id) => id !== 'c1'), refuted: mine.includes('c1') ? [{ id: 'c1', fact: 'f' }] : [], unchecked: [] };
    },
  });
  const again = ran.calls.filter((c) => c.label.startsWith('verify:m1:again'));
  assert.deepEqual(again.map((c) => c.label), ['verify:m1:again:1of2', 'verify:m1:again:2of2', 'verify:m1:again:corrected'], 'the narrow look is one verifier, whatever the milestone\'s size');
  const told = again.slice(0, 2).filter((c) => /a ruling corrected how the frozen checks of these claims press or read/.test(c.prompt));
  assert.equal(told.length, 1, 'only the verifier whose claim it is hears of the correction');
  assert.ok(told[0]!.claims!.includes('c2'));
  assert.deepEqual(again[2]!.claims, ['c2']);
  const m1 = ran.result.milestones[0];
  assert.equal(m1.carried.length, 22, 'what the look after the fix did not run stays said: the narrow look takes none of it away');
  assert.equal(m1.carried.some((c: { id: string }) => c.id === 'c2'), false);
  assert.match(ran.calls.find((c) => c.label === 'close:m1')!.prompt, /\(22 of those proven were not run again at the last look, because the fix did not reach them: /);
  assert.equal(ran.result.stopped, null);
});

test('a fix runs the checks its own change reaches and says which', async () => {
  // (2026-11-26: a fix for one claim broke two others, another brought back a way for a tab's address to go out,
  // and a third opened a new crack: each found by the look after it, never by the fix before it.)
  const ran = await run({ request: 'x' }, {
    plan: plan('m1'), build: built, close: closed,
    fix: () => ({ fixed: ['two'], notFixed: [], ranAlso: ['one: its flow passed', 'other-m/split: its test passed', '  '] }),
    verify: (_: Call, nth: number) => (nth === 0 ? { proven: ['one'], refuted: [{ id: 'two', fact: 'f' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] }),
  });
  const fixer = ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt;
  assert.match(fixer, /they are most of an hour in which nothing is learned\. One exception: the few checks your own change reaches\./);
  assert.match(fixer, /git show --stat --oneline HEAD/);
  assert.match(fixer, /put one line each under "ranAlso"/);
  assert.match(fixer, /Where one of them fails now, find out why before you return\. Where your change broke what that claim says, mend it here/);
  // A check that only reads an old form is not bent back to: the rule that follows it in the same request still holds.
  assert.match(fixer, /Where the check only reads the old form of something your claim's source or the drawing changed, it is the case the next sentences settle \(a line under "notFixed"\), not a thing to bend back\./);
  assert.match(SOURCE, /the mend after the join also ran \$\{joinAlso\.length\} check\(s\) its change reached/);
  assert.ok(ran.logs.includes('title m1: fix 1 also ran 2 check(s) its change reached: one: its flow passed | other-m/split: its test passed'), ran.logs.join('\n'));
  assert.match(SOURCE, /ranAlso: \{ type: 'array', items: \{ type: 'string' \}, description: 'one line each for the checks of other claims/);
  assert.match(SOURCE, /Run the project's checks, and the checks of the promises your change reaches/, 'whoever mends what broke when milestones were joined does the same');
});

test('claims shown false by one cause are one mend, one ruling and one count, and the log names the cause', async () => {
  // (2026-11-26: one cause, a tab's address going to the server, was claimed by four claims of one contract: more
  // than ten fix commits and nineteen looks, each mend made for one claim at a time.)
  const three = () => ({ mode: 'extend', summary: 's', milestones: [{ id: 'm1', title: 'title m1', builds: 'b', claims: [claim('one'), claim('two'), claim('three')] }] });
  const ran = await run({ request: 'x' }, {
    plan: three, build: built, close: closed,
    fix: () => ({ fixed: ['one'], notFixed: ['three: 같은 원인이라 한 번에 고쳐야 한다'] }),
    verify: (_: Call, nth: number) => (nth === 0
      ? { proven: ['two'], refuted: [{ id: 'one', fact: '탭 주소가 이름으로 나간다' }, { id: 'three', fact: '같은 곳으로 나간다', sameAs: 'one' }], unchecked: [] }
      : { proven: ['one', 'three'], refuted: [], unchecked: [] }),
  });
  const look = ran.calls.find((c) => c.label === 'verify:m1')!.prompt;
  assert.match(look, /"sameAs" names another claim of this contract shown false by the same cause/);
  assert.match(look, /A claim is still shown false either way\./);
  const fixer = ran.calls.find((c) => c.label === 'fix:m1:1')!.prompt;
  assert.match(fixer, /- three: 같은 곳으로 나간다 \(the same cause as one: one change mends both, and say under "fixed" what it covered\)/);
  assert.ok(ran.logs.includes('title m1: fix 1: one cause is one mend: one = three'), ran.logs.join('\n'));
  const judge = ran.calls.find((c) => c.label.startsWith('rule:'))!.prompt;
  assert.match(judge, /- three: 같은 곳으로 나간다 \(the same cause as one: rule the cause once, and say for each claim which it is\)/);
  assert.match(judge, /Claims shown false by one cause are one question about the product and one mend: rule the cause[^\n]*A ruling that calls it three faults is how one crack is mended three times\./);
  assert.match(SOURCE, /sameAs: \{ type: 'string', description: 'when this claim is shown false by the same cause/);
  assert.match(SOURCE, /Two claims do not each claim one cause/);

  // The two fixes a claim gets are the cause's: a second claim of a cause already mended once does not start a new count.
  const f = (id: string, sameAs?: string) => ({ id, fact: `${id} is not so`, ...(sameAs ? { sameAs } : {}) });
  const looks = (...each: ReturnType<typeof f>[][]) => (_: Call, nth: number) => {
    const refuted = each[Math.min(nth, each.length - 1)]!;
    return { proven: ['one', 'two', 'three'].filter((id) => !refuted.some((r) => r.id === id)), refuted, unchecked: [] };
  };
  const open = () => ({ report: 'r.html', closed: false, line: 'l' });
  const sameCause = await run({ request: 'x' }, { plan: three, build: built, close: open, fix: () => ({ fixed: ['x'] }), verify: looks([f('one')], [f('three', 'one')], [f('three', 'one')]) });
  assert.deepEqual(sameCause.calls.filter((c) => c.label.startsWith('fix:')).map((c) => c.label), ['fix:m1:1', 'fix:m1:2'], 'one cause, two fixes');
  assert.match(sameCause.calls.find((c) => c.label === 'fix:m1:2')!.prompt, /mended once already and shown false again\. What was found the time before:\n- three \(the cause it shares with one, which was mended\): one is not so/);
  const ownCause = await run({ request: 'x' }, { plan: three, build: built, close: open, fix: () => ({ fixed: ['x'] }), verify: looks([f('one')], [f('three')], [f('three')], [f('three')]) });
  assert.deepEqual(ownCause.calls.filter((c) => c.label.startsWith('fix:')).map((c) => c.label), ['fix:m1:1', 'fix:m1:2', 'fix:m1:3'], 'a cause of its own has its own two');
  // Each naming the other, as the skill tells a verifier to write it, is still one cause: one count, one log line.
  // (A review of this change found that two claims naming each other came out as two causes, so nothing was grouped.)
  const mutual = await run({ request: 'x' }, { plan: three, build: built, close: open, fix: () => ({ fixed: ['x'] }), verify: looks([f('one', 'three'), f('three', 'one')], [f('three', 'one')], [f('one', 'three')]) });
  assert.ok(mutual.logs.includes('title m1: fix 1: one cause is one mend: one = three'), mutual.logs.join('\n'));
  assert.deepEqual(mutual.calls.filter((c) => c.label.startsWith('fix:')).map((c) => c.label), ['fix:m1:1', 'fix:m1:2'], 'whichever of the two is false now, it is the same cause');
  assert.match(mutual.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /- one: one is not so \(the same cause as three: one change mends both/);
  // What was tied at one look stays tied when a later look names the claim alone: a cause is not counted afresh.
  const untied = await run({ request: 'x' }, { plan: three, build: built, close: open, fix: () => ({ fixed: ['x'] }), verify: looks([f('one'), f('three', 'one')], [f('three')], [f('three')]) });
  assert.deepEqual(untied.calls.filter((c) => c.label.startsWith('fix:')).map((c) => c.label), ['fix:m1:1', 'fix:m1:2']);
  // A name that is no claim of the contract, or the claim itself, names no cause.
  const stray = await run({ request: 'x' }, { plan: three, build: built, close: closed, fix: () => ({ fixed: ['x'] }), verify: looks([f('one', 'nine'), f('two', 'two')], []) });
  assert.doesNotMatch(stray.calls.find((c) => c.label === 'fix:m1:1')!.prompt, /the same cause as/);
  assert.equal(stray.logs.some((l) => l.includes('one cause is one mend')), false);

  const work = readFileSync(fileURLToPath(new URL('../../../plugin/skills/work/SKILL.md', import.meta.url)), 'utf8');
  assert.match(work, /\*\*A claim shown false a third time is not handed to another fix without the owner\.\*\*/);
  assert.match(work, /They choose; you do not\./);
  assert.doesNotMatch(work, /the work on it stops and the rest goes on/, 'nothing is built on a contract left open: that road does not exist, and is not offered');
  const skill = readFileSync(fileURLToPath(new URL('../../../plugin/skills/verify/SKILL.md', import.meta.url)), 'utf8');
  assert.match(skill, /\*\*One cause, one mend\.\*\*/);
});

test('a session waits for the product on the signal its builder gives, and a look at every screen is weighed as one whatever its wording', async () => {
  // (2026-11-19: the workflow's own description still named the wait from before there was a signal. The session
  // waited on it for two hours, until the wait was ended, while the product had stood since minute 72.)
  const when = /whenToUse: '([^\n]*)',\n/.exec(SOURCE)![1]!;
  assert.match(when, /until sz-eyes contract built > \/dev\/null 2>&1; do sleep 20; done/);
  assert.doesNotMatch(when, /standing --summary/, 'what stands is listed only once a contract is closed');
  const work = readFileSync(fileURLToPath(new URL('../../../plugin/skills/work/SKILL.md', import.meta.url)), 'utf8');
  assert.match(work, /until sz-eyes contract built > \/dev\/null 2>&1; do sleep 20; done/, 'the skill and the workflow name the same wait');
  // (2026-11-19: the session copied the workflow's script, changed it and resumed the run on the copy to get past a
  // stop. The stop was wrong and the run was saved; the first resume started a ruling on a closed contract.)
  assert.match(work, /Where it stops, tell the owner what it returned as it is, and stop there: do not edit the workflow's script, run a changed copy of it, or resume the run on one/);
  const first = await run({ request: 'x', asked: 'owner', answers: 'a' }, { plan: () => ({ mode: 'new', summary: 's', milestones: [{ id: 'm1', title: '첫 판', builds: 'b', first: true, claims: [claim('one')] }] }), build: built, verify: () => ({ proven: ['one'], refuted: [], unchecked: [] }), close: closed });
  assert.ok(first.logs.some((l) => /the whole product can be looked at when its first pass stands \(this run logs BUILT then\)/.test(l)), first.logs.join('\n'));

  // (The same night a look at "24화면 각 상태" was weighed as one flow and shared a verifier with the every-screen
  // flow and the motion flow: 47 minutes, the others 21 to 33.)
  const flow = (id: string, says = `${id} is true`) => ({ id, says, kind: 'flow', ref: `flows/${id}.sh` });
  const shares = async (says: string): Promise<string[][]> => {
    const claims = [flow('a'), flow('b'), flow('c'), { id: 'drawn', says, kind: 'look', ref: 'screens/' }, flow('e'), flow('f')];
    const looked = await run({ request: 'x' }, { plan: () => ({ mode: 'extend', summary: 's', milestones: [{ id: 'm1', title: 't', builds: 'b', claims }] }), build: built, verify: () => ({ proven: [], refuted: [], unchecked: [] }), close: closed });
    return looked.calls.filter((c) => c.label.startsWith('verify')).map((c) => (/Yours are these claims: ([^.]*)\./.exec(c.prompt)?.[1] ?? 'all').split(', '));
  };
  assert.deepEqual(await shares('a picture of the home screen is in the folder'), [['a', 'b', 'c'], ['drawn', 'e', 'f']]);
  for (const says of ['24화면 각 상태의 휴대폰 크기 그림이 증거 폴더에 있다', '각 화면이 그림과 같다', 'each of the 24 screens is as drawn']) assert.deepEqual(await shares(says), [['a', 'b'], ['c', 'drawn'], ['e', 'f']], says);
});

test('a plan writes only what the contract can record, and a builder\'s remark is not a stop', async () => {
  // (2026-11-19: a plan wrote claims of up to 829 characters for a phone milestone. The contract takes 400, so
  // the builder recorded them in parts under ids of its own (ios-path, ios-path-2, ios-path-3), said so under
  // "blocked", and the run stopped as "could not be built" with an hour's build standing and nothing verified.)
  const most = Number(/const CLAIM_MOST = (\d+)\n/.exec(SOURCE)![1]);
  const line = Number(/const LINE_MOST = (\d+)\n/.exec(SOURCE)![1]);
  assert.equal(Claim.shape.says.safeParse('가'.repeat(most)).success, true, 'the longest claim a plan may write is one the contract records');
  assert.equal(Claim.shape.says.safeParse('가'.repeat(most + 1)).success, false, 'and the plan may write the longest the contract records');
  for (const field of ['risks', 'notDoing'] as const) {
    assert.equal(Contract.shape[field].safeParse(['가'.repeat(line)]).success, true, field);
    assert.equal(Contract.shape[field].safeParse(['가'.repeat(line + 1)]).success, false, field);
    assert.ok(SOURCE.includes(`${field}: { type: 'array', items: { type: 'string', maxLength: LINE_MOST } }`), `the plan's ${field} are held to the contract's length`);
  }
  assert.match(SOURCE, /says: \{ type: 'string', maxLength: CLAIM_MOST, description: `[^`]*What needs more words is more than one claim: cut it into claims with an id and a check each` \}/);
  assert.match(SOURCE, /blocked: \{ type: 'string', description: '[^']*Anything written here stops the run before anyone verifies: where the milestone stands, leave it empty[^']*in the summary' \}/);
});

test('what is shown on a simulator goes to as many verifiers as the machine holds simulators, and a fixer searches the checks of earlier work for what it changes', async () => {
  // (2026-11-19: three flows on a simulator were weighed as three in a browser and went to one verifier, who took
  // 144 minutes, while the other, with two browser flows and a command, took 40. 2026-11-21: shared out one a
  // verifier, three verifiers had four simulators up beside nine stacks on 24 GB; the swap filled, and the look
  // after a fix took 91 minutes where one verifier had taken 37.)
  const claims = [
    { id: 'ios-path', says: 'eyes의 iOS 시뮬레이터에 깐 Release 빌드를 열면 ON-01이 뜬다', kind: 'flow', ref: 'flows/ios/path.sh' },
    { id: 'ios-steps', says: '걸음 연결하기를 누르면 건강 접근 시트가 걸음 하나만 묻는다', kind: 'flow', ref: 'flows/ios/steps.sh (Maestro flows/ios/steps.yaml)' },
    { id: 'ios-fit', says: '시뮬레이터에서 24화면 각 한 상태를 열어 찍은 그림이 있다', kind: 'flow', ref: 'flows/ios/fit.sh (Maestro)' },
    { id: 'mends-play', says: '첫 판 검증이 본 놀이의 틈이 막혀 있다', kind: 'flow', ref: 'flows/mends-play.sh' },
    { id: 'mends-read', says: '첫 판 검증이 본 말과 손잡이가 바르다', kind: 'flow', ref: 'flows/mends-read.sh' },
    { id: 'keeps', says: 'iOS 앱 번들에는 서비스 키도 이 Mac의 주소도 없다', kind: 'command', ref: 'npm test' },
    { id: 'feel-phone', says: '주인이 시뮬레이터 그림을 보고 판단한다', kind: 'owner', ref: '.sz/evidence/phone/ios/' },
  ];
  const yours = (c: Call): string[] => (/Yours are these claims: ([^.]*)\./.exec(c.prompt)?.[1] ?? 'all').split(', ');
  const all = claims.filter((c) => c.kind !== 'owner').map((c) => c.id);
  const WEB = ['mends-play', 'mends-read', 'keeps', 'feel-phone'];
  const looked = (simulators: number | undefined, list = claims) =>
    run({ request: 'x' }, {
      plan: () => ({ mode: 'extend', summary: 's', ...(simulators ? { simulators } : {}), milestones: [{ id: 'phone', title: '휴대폰에서', builds: 'b', claims: list }] }),
      build: built,
      // Each verifier answers for its own share; at the first look one claim of the browser part is shown false.
      verify: (c) => {
        const mine = yours(c)[0] === 'all' ? list.map((x) => x.id) : yours(c);
        const first = !c.label.includes(':again');
        return { proven: mine.filter((id) => id !== 'feel-phone' && !(first && id === 'mends-read')), refuted: first && mine.includes('mends-read') ? [{ id: 'mends-read', fact: 'BT-03 writes an ASCII minus' }] : [], unchecked: mine.includes('feel-phone') ? [{ id: 'feel-phone', why: 'the owner judges it' }] : [] };
      },
      fix: () => ({ fixed: ['mends-read: mended'] }),
      close: closed,
    });
  const first = (calls: Call[]): Call[] => calls.filter((c) => /^verify:phone:\dof\d$/.test(c.label));

  // A machine that holds two: the browser part first (its verifier also shows again what stood before), then the
  // simulator's flows between two verifiers, cut by what they cost to write.
  const { calls } = await looked(2);
  assert.deepEqual(first(calls).map(yours), [WEB, ['ios-path', 'ios-steps'], ['ios-fit']]);
  const [web, pathAndSteps, fit] = first(calls).map((c) => c.prompt);
  assert.match(web!, /None of your claims is shown on a simulator: take none \(this machine holds 2 at once, and they are the other verifiers'\)/);
  assert.match(web!, /You are also the one who shows again what stood before this work/);
  assert.match(pathAndSteps!, /for your claims that are shown on a simulator, one simulator of your own \(`sz-eyes ios spare --name sz-phone-2`; rest it when you are done[^)]*\)\. One and no more: this machine holds 2 at once/);
  assert.match(fit!, /`sz-eyes ios spare --name sz-phone-3`/);
  // Three: one each. One (or a plan that does not say): all of the simulator's with one verifier.
  assert.deepEqual(first((await looked(3)).calls).map(yours), [WEB, ['ios-path'], ['ios-steps'], ['ios-fit']]);
  assert.deepEqual(first((await looked(1)).calls).map(yours), [WEB, ['ios-path', 'ios-steps', 'ios-fit']]);
  assert.deepEqual(first((await looked(undefined)).calls).map(yours), [WEB, ['ios-path', 'ios-steps', 'ios-fit']]);
  // Whoever plans reads the number from the eyes, at the start and after the first pass.
  assert.match(SOURCE, /simulators: \{ type: 'integer', description: '[^']*the number on the first line of what `sz-eyes ios room` printed/);
  assert.equal(SOURCE.split('return the number on its first line under "simulators"').length - 1, 2);
  // After a fix the flows are written, and running three on one simulator is one verifier's work.
  assert.deepEqual(calls.filter((c) => c.label.startsWith('verify:phone:again')).map((c) => c.label), ['verify:phone:again']);
  assert.ok(all.length === 6);

  // Claims shown by one check are one verifier's, and the check is weighed once: the path's three claims name one
  // flow, as do the two of the steps and the two of the fit. (The builder of that night had recorded them so.)
  const parted = [
    ...['ios-path', 'ios-path-2', 'ios-path-3'].map((id) => ({ ...claims[0]!, id })),
    ...['ios-steps', 'ios-steps-2'].map((id) => ({ ...claims[1]!, id })),
    ...['ios-fit', 'ios-fit-2'].map((id) => ({ ...claims[2]!, id })),
    ...claims.slice(3),
  ];
  assert.deepEqual(first((await looked(2, parted)).calls).map(yours), [WEB, ['ios-path', 'ios-path-2', 'ios-path-3', 'ios-steps', 'ios-steps-2'], ['ios-fit', 'ios-fit-2']]);

  // (No field of that app had an id. The flow pressed each by its words, Maestro pressed the label beside it, and
  // what was typed went nowhere in five fields of six.)
  const builder = calls.find((c) => c.label === 'build:phone')!.prompt;
  assert.match(builder, /This milestone is shown on a simulator, by flows that whoever verifies writes: give every field a person types into a `testID`/);
  assert.match(builder, /`sz-eyes ios look <the simulator's id>` on a screen lists its fields and says which have no id/);
  const inBrowser = await run({ request: 'x' }, { plan: plan('m1'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed });
  assert.doesNotMatch(inBrowser.calls.find((c) => c.label === 'build:m1')!.prompt, /testID/, 'a milestone shown in a browser is not told about a simulator');

  // (The same night a fix signed a percent that two frozen flows of the first pass read unsigned. Nobody ran them
  // until the next look: 37 minutes to learn it, a second fix, and a third look.)
  const fix = calls.find((c) => c.label === 'fix:phone:1')!.prompt;
  assert.match(fix, /before you commit, search the flows and tests of this contract and of earlier work for the words, figures and names your fix changes on a screen or in an answer \(the old form, as it stood\)/);
  assert.match(fix, /Run each one that does, by itself, and keep what it reads as it was unless the claim you were handed says otherwise/);
  assert.match(fix, /Do not run the other flows, of this contract or of earlier work/, 'the other flows are still left to whoever looks again');
  assert.doesNotMatch(fix, /An earlier run found these and stopped/, 'a fixer of this run\'s own look is not told of an earlier run');
});


test('a harness whose eyes do not run starts nothing: the plan says so in its first minute and the run stops there', async () => {
  // 2026-11-21: a copy of the plugin was made without its dependencies. The plan saw sz-eyes fail and ran another
  // copy's instead; the designer did the same; the measurer would not, three times; a fixer built a shim. Forty
  // minutes, a drawing nobody had measured, and no contract.
  const down = await run({ request: '퇴사점검' }, { plan: () => ({ mode: 'new', design: 'needed', summary: 's', milestones: [], eyesDown: "sz-eyes: this copy of the harness has no dependencies installed (/x/packages/eyes has no node_modules): run 'pnpm install' in /x" }) });
  assert.deepEqual(down.calls.map((c) => c.label), ['plan'], 'nobody plans screens, draws or measures');
  assert.match(down.result.stopped, /nothing was started: sz-eyes does not run[\s\S]*no dependencies installed[\s\S]*pnpm install/);
  assert.deepEqual([down.result.milestones, down.result.design], [[], null]);
  const asked = down.calls[0]!.prompt;
  assert.match(asked, /If `sz-eyes` itself does not run[\s\S]*"eyesDown"[\s\S]*Do not run another copy of it/);
  // A plan that says nothing of it goes on as before.
  const up = await run({ request: '택배 비교' }, { plan: plan('m1'), build: built, verify: () => ({ proven: ['one', 'two'], refuted: [], unchecked: [] }), close: closed });
  assert.equal(up.result.stopped, null);
});

test('nothing is built on a disk a milestone would not fit on; on a tight one the builder is told to ask first; a closed milestone is pruned before it is committed', async () => {
  // 2026-11-21: a build left 145 MB of 460 GB free an hour in, and the machine's containers stopped, the owner's own
  // among them. 2026-11-22: three runs on a web product took the disk from 14 GB free to 7.9, most of it pictures
  // that every look had taken again and no verdict pointed at.
  const one = { id: 'm1', title: 'title m1', builds: 'b', claims: [claim('one'), claim('two')] };
  const asked = (room: number | undefined, ...milestones: unknown[]) => () => ({ mode: 'extend', summary: 's', ...(room === undefined ? {} : { room }), milestones });
  const goes = { build: built, verify: allProven, close: closed };

  const short = await run({ request: 'x' }, { ...goes, plan: asked(2, one) });
  assert.match(short.result.stopped, /^nothing of milestone "title m1" was started: the disk the project is on has 2 GB free, and a milestone like this one has taken about 3 GB[^.]*\. A disk that fills stops everything else on this machine too\. Free room and ask to continue: `sz-eyes evidence prune <a closed contract>`/);
  assert.deepEqual(labels(short.calls), ['plan'], 'nothing is started');

  const tight = await run({ request: 'x' }, { ...goes, plan: asked(5, one) });
  assert.equal(tight.result.stopped, null);
  assert.match(tight.calls.find((c) => c.label === 'build:m1')!.prompt, /The disk this project is on had 5 GB free when this run last asked, and a milestone like this one has taken about 3\. Before a step that writes gigabytes[^.]*, run `sz-eyes room`; if the step would not fit, do not start it: say so under "blocked", with both figures\./);
  assert.ok(tight.logs.some((line) => /title m1: the disk has 5 GB free and a milestone like this one has taken about 3: it is started/.test(line)));

  // With room to spare, and when nobody said how much there is, nothing is said of it.
  for (const plan of [asked(20, one), asked(undefined, one)]) {
    const ran = await run({ request: 'x' }, { ...goes, plan });
    assert.equal(ran.result.stopped, null);
    assert.doesNotMatch(ran.calls.find((c) => c.label === 'build:m1')!.prompt, /The disk this project is on had/);
  }

  // An app built for a phone takes far more: what fits a web milestone four times over does not fit it.
  const phone = { id: 'm1', title: 'title m1', builds: 'b', claims: [{ id: 'one', says: 'the weigh-in is saved on the simulator', kind: 'flow', ref: 'flows/ios/weigh.yaml (maestro)' }, claim('two')] };
  const tooBig = await run({ request: 'x' }, { ...goes, plan: asked(12, phone) });
  assert.match(tooBig.result.stopped, /the disk the project is on has 12 GB free, and a milestone that builds an app for a phone has taken about 16 GB/);
  assert.deepEqual(labels(tooBig.calls), ['plan']);
  // The figures are the ones `sz-eyes room` prints.
  assert.match(SOURCE, new RegExp(`const TAKES = \\(m, resumed\\) => \\(resumed \\? 1 : onDevice\\(m\\) \\? ${TAKES.phone} : ${TAKES.other}\\)`));

  // The disk is asked again when a milestone closes: the next one is judged by what is left then.
  const two = await run({ request: 'x' }, { ...goes, plan: asked(20, one, { ...one, id: 'm2', title: 'title m2' }), close: () => ({ report: 'r.html', closed: true, line: 'l', room: 2 }) });
  assert.deepEqual(labels(two.calls), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.match(two.result.stopped, /^nothing of milestone "title m2" was started: the disk the project is on has 2 GB free/);

  assert.match(short.calls[0]!.prompt, /Run `sz-eyes room` as well and return the number on its first line under "room": the gigabytes free on the disk this project is on, by which the run judges whether a milestone fits before it builds one/);
  const closing = tight.calls.find((c) => c.label === 'close:m1')!.prompt;
  for (const operation of ['["evidence", "m1"]', '["contract", "close", "m1"]', '["evidence", "prune", "m1"]'])
    assert.ok(closing.includes(operation), operation);
  assert.match(closing, /When it said closed, run `sz-eyes evidence prune m1` before anything is committed: every look took its pictures again, and this removes from the milestone's evidence folder those that no verdict, notice or record names \(the page and what they name stay\)\./);
  assert.match(closing, /7\. Run `sz-eyes room` and return the number on its first line under "room"\./);
  // A milestone left with a claim shown false keeps all of its evidence: nobody is told to prune it.
  const wrong = await run({ request: 'x' }, { ...goes, plan: asked(20, one), fix: () => ({ fixed: [] }), verify: () => ({ proven: ['one'], refuted: [{ id: 'two', fact: 'two is not so' }], unchecked: [] }), close: () => ({ report: 'r.html', closed: false, line: 'l' }) });
  const left = wrong.calls.find((c) => c.label === 'close:m1')!.prompt;
  assert.doesNotMatch(left, /sz-eyes evidence prune/);
  assert.match(left, /Its evidence stays as it is: it is what the fix is worked from\./);
});

// 2026-12-01: a pixel auto-battler for a computer ("PC중심 다운로드 게임"), asked for with skill that grows, luck
// beyond it and growth that shows, went through the stage that draws an app's screens. Its plan was a frame and
// four screens holding one rule, three units, three fixed days and one step of growth beside its story;
// its scene was drawn for a phone as well as for a computer; and the three things its owner said that morning were
// about the scene ("스프라이트 너무 작음", "시안이 너무 구려", "이건 그냥 카피잖아.."). The same day they wrote down
// what they hold a game to. So whoever plans says that the product is a game and where it is played, and everyone
// after is told: the rules are planned first on a page a command checks, the drawing is a scene to play, it is
// measured at the size it is played at, and the first pass begins with rules that run without a screen.
test('a game is planned from its rules, drawn as a scene to play, and measured at the size it is played at', async () => {
  const game = () => ({ ...needed(), game: 'desktop' });
  const args = { request: '도트 오토배틀러', asked: 'owner', answers: 'PC중심 다운로드 게임' };
  const ran = await run(args, drawing({ plan: game }));
  assert.deepEqual(labels(ran.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design']);
  const prompt = (label: string): string => ran.calls.find((c) => c.label === label)!.prompt;

  // Whoever plans is asked, before anyone knows, and is told how a game is planned.
  const plan = prompt('plan');
  assert.match(plan, /If what was asked for is a game, return under "game" where it is played \("desktop" for a computer, "phone"\), whichever of the cases below holds/);
  assert.match(plan, /- \*\*A game\*\* is planned from its rules\. Load `sz:game` and read `design\.md` beside it whole\. The plan of the game is `\.sz\/plan\/game\.md`/);
  assert.match(plan, /run `sz-eyes game page` until it says the page is whole/);
  assert.match(plan, /enough content that each build the page names can be completed in a run\. The page's full counts are depth: a build a milestone/);
  assert.match(plan, /what each build and a player of plain numbers can do, and that anything pressed passes the first encounter, by the `sim` command/);
  assert.match(plan, /the share of it that only raises a number, by a test that reads the tables/);
  assert.match(plan, /are the owner's \(owner\), on three pictures of a seeded run and the address to play it\. No claim says the game is fun or fair on the figures of a bot\./);
  // The claims a plan writes are frozen, so the size is in the plan's own words: a run that starts again on the
  // owner's yes plans the first pass with one call, before anyone has been told. (Found by the review of this work:
  // the claims said phone size and whoever verified was told desktop.)
  assert.match(plan, /A game played on a computer is looked at and measured at the size it is played at \(`sz-eyes web look`, `web do` and `web sweep` take `--size desktop`\): wherever this plan says phone size, its claims say that size, and it is not also planned for a phone unless the owner asked for one\./);
  const approved = await run(args, { plan: () => ({ mode: 'new', design: 'approved', game: 'desktop', milestones: [firstPass] }), build: built, verify: allProven, close: closed });
  assert.deepEqual(labels(approved.calls), ['plan', 'build:m1', 'verify:m1', 'close:m1']);
  assert.match(approved.calls[0]!.prompt, /A game played on a computer is looked at and measured at the size it is played at/);
  assert.match(approved.calls[1]!.prompt, /This product is a game, played on a computer/);

  // Everyone after the plan is told, with the size.
  const told = /This product is a game, played on a computer: wherever you are told to look or measure at phone size, look and measure at the size it is played at \(`--size desktop`\)\. Load the `sz:game` skill: [^\n]+`design\.md` beside it says what the plan of a game holds \(`\.sz\/plan\/game\.md`\)/;
  for (const label of ['screens', 'refs', 'design', 'sweep:design']) assert.match(prompt(label), told, label);
  assert.match(prompt('screens'), /Load the `sz:game` skill with the Skill tool to learn where its folder is, and read `frame\.md` there whole: that file is what you follow, and it says which sections of `\.\.\/design\/references\/handoff\.md` \(from that folder\) give the format of the frame and of a screen's file/);
  assert.match(prompt('screens'), /The product is a game: write `\.sz\/plan\/game\.md` first, as `design\.md` of the `sz:game` skill says, and run `sz-eyes game page` until it says the page is whole; then the frame as `frame\.md` beside it says, then the screens, the play scene first/);
  // References are watched as play, frame by frame (2026-12-01: a board of five store stills, and the owner: "실제 게임
  // 레퍼런스를 프레임단위로 확인해보는게 필요하겠어요").
  assert.match(prompt('refs'), /Load the `sz:game` skill to learn where its folder is, and do “The board of scenes” of `scene\.md` there, and only that: a designer beside you does the rest/);
  // It says where its references came from, and is not asked which app libraries answered.
  assert.match(prompt('refs'), /Return the primary reference, the kinds of scene the board covers, and where its references came from \(the games' films through `sz-eyes film`, the library, and Mobbin or Refero only for a phone app's own page\)\.$/);
  assert.doesNotMatch(prompt('refs'), /Mobbin, Refero, or the library only/);
  const board = ran.calls.find((c) => c.label === 'refs') as unknown as { schema: { properties: { tools: { description: string } } } };
  assert.match(board.schema.properties.tools.description, /^where the references came from: "film"/);
  assert.match(prompt('refs'), /The product is a game: the board is of games watched as play, frame by frame, as `scene\.md` of the `sz:game` skill says under “The board of scenes” \(`sz-eyes film steam:<app id>`, three moments of play cut with `--at`, each sheet filed into the library and its path and measured figures written in `refs\.md`; a store still is a palette only\)/);
  assert.match(prompt('design'), /Load the `sz:game` skill and read `scene\.md` beside it whole: that is the whole stage\. Follow it by yourself: start no other agent/);
  assert.match(prompt('design'), /The product is a game: `scene\.md` of the `sz:game` skill is its whole drawing stage\.[^\n]+What the owner decides on is the play scene, played: one whole loop on the page’s real rules[^\n]+and showing the five things `scene\.md` says a scene must show/);
  assert.match(prompt('design'), /The screen is the field \(no app bar, no page title, no panel of cards\), its figures as tall and its words as much of the screen as the reference’s frames measured \(or as the owner said\)\. Film its core action \(`film:core=1000`, in a walk of its own from the same seed\)/);
  assert.match(prompt('refs'), /Where `sz-eyes film` cannot reach the store or the library from where you run, write in `refs\.md` that the films could not be fetched and why/);

  // Measured as a game: at its size, no background asked, and played once with the time held.
  const sweep = prompt('sweep:design');
  assert.match(sweep, /A game has no theme to choose: the drawing is at `file:\/\/\$PWD\/\.sz\/design\/prototype\.html`[^\n]+`sz-eyes web sweep "\$drawing_url" --from \.sz\/design\/sweep\.txt --size desktop --out \.sz\/design\/shots --prototype --theme-by game`/);
  assert.match(sweep, /Told that the prototype is of a game, it measures no background/);
  assert.doesNotMatch(sweep, /--size phone|\?t=<name>|measures the background of the default theme/);
  // It is played before the contract is written: the claim is worded once, for a game, and its verdict covers the play.
  assert.match(sweep, /\n4\. The product is a game, and its prototype is played, not only looked at\. Run `sz-eyes game page`: a plan that is not whole is a finding on the play scene/);
  assert.match(sweep, /`sz-eyes web do "<that address>" --size desktop --clock --step "read:seeded=window\.__game\.seed\(1\)" --step "read:start=window\.__game\.state\(\)"[^\n]+--step "run:3000" --step "read:after=window\.__game\.state\(\)" --step "expect:<what the file says the loop must have changed, read from window\.__game\.state\(\)>" --json`/);
  // A state with a clock in it differs after three seconds whatever was pressed.
  assert.match(sweep, /walk it a second time from the same seed without the decision and compare the two states at the end: a clock that ticks is not a loop that was played/);
  assert.match(sweep, /Where `window\.__game` does not answer, the `expect:` fails, or the decision changed nothing, the prototype cannot be played: return that as a finding on the play scene/);
  // Whoever measures films the loop too, and a board made of stills is a finding.
  assert.match(sweep, /Then, in a walk of its own from the same seed so that the walk above keeps its timings, two pictures at rest and a film of the core action: `sz-eyes web do "<that address>" --size desktop --clock --step "read:seeded=window\.__game\.seed\(1\)" --step "shot:rest-0" --step "run:1500" --step "shot:rest-1500" --step "<the first decision>" --step "film:core=1000" --out <a fresh temporary folder> --json`/);
  // Whoever measures, who drew nothing, looks for the five things a scene must show: each failure is a finding.
  assert.match(sweep, /Then look at the pictures as a player would, against the five things `scene\.md` of `sz:game` says a scene must show, and return each that fails as a finding on its screen, with what you saw and on which picture: a bar, a panel or a row of flat boxes laid over or under the field[^\n]+\(1; a card dealt to a hand on the table is a thing of the game\); where the plan has figures, two on `#CAST` you cannot tell apart without their colour, no `#CAST` at all, or two figures in one spot in the picture at rest \(2\)[^\n]+the two pictures at rest the same file, by `cmp -s` \(5\)\. Return the path/);
  // Stillness is not read off the film's figures: measured at 160 by 90, a breath or a lamp hardly shows there.
  assert.doesNotMatch(sweep, /hardly changes|film:rest/);
  // The cast's sheet is measured with the rest of the drawing.
  assert.match(sweep, /Then add the lines of the drawings at their limits that `\.sz\/design\/screens\.txt` has beyond those, and the cast's sheet `#CAST` where it has one\./);
  assert.match(sweep, /Read `\.sz\/design\/refs\.md`: where it names no sheet of a reference's frames that is there on disk \(the board was made from stills\), that is a finding on the play scene too, "the references were not watched as play"/);
  assert.match(sweep, /Return the path of the prototype's film sheet and of the reference's beside it/);
  assert.match(sweep, /\n5\. If there is no contract `design` yet[\s\S]+--claim "screens\|<every screen of the plan is in the prototype, none is cut off at the size the game is played at, and the play scene plays one loop>\|command:<the sweep command as you ran it>"/);
  assert.match(sweep, /proven only when every screen of the plan is there and holds, and the play scene played its loop\. Leave \*\*feel\*\* to the owner\./);
  assert.doesNotMatch(sweep, /at phone size and at its limits>/);
  // The plan of a game is written before its frame: those who wait for the frame wait longer.
  for (const label of ['refs', 'design']) assert.match(prompt(label), /forty minutes, not twenty/, label);
  assert.match(ran.logs.find((l) => /^DESIGN READY/.test(l))!, /3 screen\(s\) of the plan drawn, all 3 hold at desktop size, and the play scene plays one loop$/);

  // It stops for the owner to play it, with the page its rules are on, and with nothing about a theme.
  assert.match(ran.result.stopped, /^the prototype waits for the owner: nothing is built until they have played it and said\. Open \.sz\/design\/prototype\.html for them: its first screen is the play scene/);
  assert.match(ran.result.stopped, /Show them, beside it, the reference's frames and the prototype's own, cut the same way \(their paths are in \.sz\/design\/direction\.md and refs\.md\): what they look at is how it moves, not a still\./);
  assert.match(ran.result.stopped, /The plan of the game is one page, \.sz\/plan\/game\.md: tell them in a few lines what it says the player decides, where the depth comes from, how a run rises and falls and what is still open when it ends, and how much is to be made/);
  assert.match(ran.result.stopped, /sz-eyes contract judged design feel --verdict yes\|no --said "<their words>"/);
  assert.doesNotMatch(ran.result.stopped, /theme/);
  const waiting = await run(args, { plan: () => ({ ...game(), design: 'waiting' }) });
  assert.match(waiting.result.stopped, /^the prototype waits for the owner: nothing is built until they have played it and said/);

  // What does not play is mended by whoever drew it, in its rules, and measured again as a game.
  const stuck = { screens: 3, hold: 2, findings: [{ screen: 'HM-01', found: 'cannot be played: pressed 출항, ran 3000 ms, the state after is the state at the start' }] };
  const mended = await run(args, drawing({ plan: game, sweep: (_c, nth) => (nth === 0 ? stuck : holding()), fix: () => ({ changed: '교전 규칙' }) }));
  assert.deepEqual(labels(mended.calls), ['plan', 'screens', 'refs', 'design', 'sweep:design', 'fix:design:1', 'sweep:design']);
  const fix = mended.calls.find((c) => c.label === 'fix:design:1')!.prompt;
  assert.match(fix, told);
  assert.match(fix, /measured `\.sz\/design\/prototype\.html` at the size the game is played at \(desktop\) \(`sz-eyes web sweep "\$drawing_url" --from \.sz\/design\/sweep\.txt --size desktop --out \.sz\/design\/shots --prototype --theme-by game`/);
  assert.match(fix, /- HM-01: cannot be played: pressed 출항/);
  assert.match(fix, /A play scene found not to play is mended in its rules, as `sz:game` says a game is built, until one loop runs with the time held/);
  // What whoever measured found missing in the plan of the game is not left with nobody allowed to write it.
  assert.match(fix, /Where a finding says the plan of the game is not whole, the sections `sz-eyes game page` names are yours to write into `\.sz\/plan\/game\.md`/);
  assert.match(fix, /Change nothing else in the plan, and start no other agent\./);
  // On the owner's no, what they said of the scene does not rewrite the rules, and a game they named is not rebuilt.
  const again = await run(args, drawing({ plan: () => ({ ...game(), design: 'again', said: '구리네용 시안이 너무 구려. 나는 슬롯바운드가튼걸 생각했음' }), 'design:again': () => ({ changed: ['장면'] }) }));
  const redraw = again.calls.find((c) => c.label === 'design:again')!.prompt;
  assert.match(redraw, /구리네용 시안이 너무 구려\. 나는 슬롯바운드가튼걸 생각했음/);
  assert.match(redraw, /what they said of the scene is mended in the scene, and the rules of `\.sz\/plan\/game\.md` change only where their words are about the rules\. A game they named says what they want to feel, and its machine is not rebuilt here\./);
  const measuredAgain = again.calls.filter((c) => c.label === 'sweep:design').at(-1)!.prompt;
  assert.match(measuredAgain, /\n4\. The product is a game[\s\S]+\n5\. Contract `design` is there: record on it\.[^\n]+proven only when every screen of the plan is there and holds, and the play scene played its loop\./);
  assert.doesNotMatch(measuredAgain, /--claim "screens\|/, 'on a second drawing the contract is there, and its claim is not worded again');

  // Its first pass begins with what makes it provable, and whoever verifies is told it is a game too.
  const first = await run({ ...args, design: 'go' }, drawing({
    plan: (_call, nth) => (nth === 0 ? game() : { mode: 'new', design: 'approved', game: 'desktop', milestones: [firstPass] }),
    build: built, verify: allProven, close: closed,
  }));
  const builder = first.calls.find((c) => c.label === 'build:m1')!.prompt;
  assert.match(builder, told);
  assert.match(builder, /This product is a game, and its first pass begins before the look, as `sz:game` says: the rules as one module that knows no page, the tables of what the game is made of \(`\.sz\/plan\/game\.md`, 내용물\), and the `sim` command that plays a thousand runs without a screen, named in `\.sz\/map\.md`/);
  assert.match(builder, /a build that cannot be finished is found in seconds here and in an hour by whoever verifies\. The prototype's play scene ran its loop on rules written into its page: here those rules are the module, and the scene is drawn on it as it was drawn there\. Then the order below\. Work in this order\. The look first/);
  assert.match(builder, /A game has no theme to choose: the drawing is at `file:\/\/\$PWD\/\.sz\/design\/prototype\.html`/);
  assert.doesNotMatch(builder, /Carry the background, text colour and brand of that theme/);
  assert.match(first.calls.find((c) => c.label === 'verify:m1')!.prompt, told);
  assert.match(builder, /a sheet of the drawing's own parts is not a screen of the product, and neither is the sheet of the cast, `#CAST`\)/);
  const verifiers = first.calls.filter((c) => c.label.startsWith('verify:m1')).map((c) => c.prompt).join('\n');
  assert.match(verifiers, /Its pictures are the canonical set for that address\. The sheet of the cast \(`#CAST`\) is the drawing's own, not a screen of the product: it is not looked for in what was built\./);

  // A claim shown false is mended, and a second milestone is built, both as a game.
  const later = await run(args, {
    plan: () => ({ mode: 'extend', summary: 's', game: 'desktop', milestones: [{ id: 'm1', title: 't1', builds: 'b', claims: [claim('one'), claim('two')] }, { id: 'm2', title: 't2', builds: 'b', claims: [claim('one'), claim('two')] }] }),
    build: built,
    verify: ({ label }: Call) => (label === 'verify:m1' ? { proven: ['one'], refuted: [{ id: 'two', fact: '합계가 0' }], unchecked: [] } : allProven()),
    fix: () => ({ fixed: ['two'] }),
    close: closed,
  });
  assert.ok(['fix:m1:1', 'build:m2'].every((label) => later.calls.some((c) => c.label === label)), labels(later.calls).join(' '));
  assert.match(later.calls.find((c) => c.label === 'build:m2')!.prompt, /4\. Build the milestone\. For anything a person looks at, read `scene\.md` of `sz:game` first; and where the scene was drawn before it was built/);

  // A game for a phone is measured at a phone's size, and is still a game.
  const phone = await run(args, drawing({ plan: () => ({ ...needed(), game: 'phone' }) }));
  const phoneSweep = phone.calls.find((c) => c.label === 'sweep:design')!.prompt;
  assert.match(phoneSweep, /This product is a game, played on a phone\. Load the `sz:game` skill/);
  assert.match(phoneSweep, /--size phone --out \.sz\/design\/shots --prototype --theme-by game`/);
  assert.match(phone.logs.find((l) => /^DESIGN READY/.test(l))!, /all 3 hold at phone size, and the play scene plays one loop$/);

  // A game's agents are not sent to the web's drawing skills. Past the plan's first call, which does not know yet
  // that the product is a game, every prompt names `sz:design`, `sz:taste` or a handbook only in the one sentence that
  // says they are not read. (2026-12-01: the designer of a flooded harbour read both and the web handbook, and drew an
  // app bar over the sea, three cards under it and a receipt alone on an empty harbour.)
  const NOT_READ = "`sz:design` and `sz:taste` are how an app's screens are drawn, and are not read for this product.";
  for (const label of ['screens', 'refs', 'design', 'sweep:design']) assert.ok(prompt(label).includes(NOT_READ), label);
  const afterPlan = (calls: { label: string; prompt: string }[]) => calls.filter((call, n) => !(call.label === 'plan' && !calls.slice(0, n).some((c) => c.label !== 'plan')));
  let looked = 0;
  for (const r of [ran, approved, mended, again, first, phone, later])
    for (const call of afterPlan(r.calls)) {
      looked++;
      assert.doesNotMatch(call.prompt.replaceAll(NOT_READ, ''), /sz:design|sz:taste|handbook/, call.label);
      // A game on a computer is looked at at its own size by its builders and verifiers too, in the commands they copy.
      // (Whoever plans is told to turn the plan's "phone size" into the game's own in the claims it writes.)
      if (r !== phone && call.label !== 'plan') assert.doesNotMatch(call.prompt, /--size phone|(?<!measure )at phone size/, call.label);
    }
  assert.ok(looked >= 20, `${looked} prompts looked at`);

  // Anything else is told none of it and measured as before; a word the run does not know is not a game.
  for (const plan of [needed, () => ({ ...needed(), game: 'console' })]) {
    const app = await run({ request: '다이어트 배틀 앱' }, drawing({ plan }));
    for (const call of app.calls) assert.doesNotMatch(call.prompt, /This product is a game|The product is a game|--theme-by game|forty minutes|Change nothing else in the plan|film:core|film:rest|sz-eyes film|scene\.md|#CAST|[Aa]seprite/, call.label);
    const measured = app.calls.find((c) => c.label === 'sweep:design')!.prompt;
    assert.match(measured, /\n4\. If there is no contract `design` yet[\s\S]+at phone size and at its limits>\|command:/);
    assert.doesNotMatch(measured, /\n5\. /);
    assert.match(app.calls.find((c) => c.label === 'sweep:design')!.prompt, /--size phone --out \.sz\/design\/shots --prototype`/);
    assert.match(app.result.stopped, /^the prototype waits for the owner: nothing is built until they have seen it and said/);
    assert.match(app.logs.find((l) => /^DESIGN READY/.test(l))!, /hold at phone size and at their limits$/);
  }
});
