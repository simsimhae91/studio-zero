// A product that is not a game: every prompt, log and result must be what it was before the change.
import { readFileSync } from 'node:fs';
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const load = (file) => readFileSync(file, 'utf8').replace('export const meta', 'const meta');
const claim = (id) => ({ id, says: `${id} is true`, kind: 'test', ref: `test/${id}.test.mjs` });
const first = { id: 'm1', title: 't', builds: 'b', claims: [claim('one'), claim('two')], notReal: [] };
const scenarios = {
  drawn: { args: { request: '다이어트 배틀 앱', asked: 'owner', answers: '계정 필요' }, plan: () => ({ mode: 'new', summary: 's', design: 'needed', milestones: [] }) },
  mended: { args: { request: 'x', asked: 'away' }, plan: () => ({ mode: 'new', summary: 's', design: 'needed', milestones: [] }), sweep: (n) => (n === 0 ? { screens: 3, hold: 2, findings: [{ screen: 'HM-01', found: 'cut off' }] } : null) },
  again: { args: { request: 'x', asked: 'away' }, plan: () => ({ mode: 'new', summary: 's', design: 'again', said: '별로', milestones: [] }) },
  waiting: { args: { request: 'x', asked: 'away' }, plan: () => ({ mode: 'new', summary: 's', design: 'waiting', milestones: [] }) },
  go: { args: { request: 'x', asked: 'away', design: 'go', redteam: 'both' }, plan: (n) => (n === 0 ? { mode: 'new', summary: 's', design: 'needed', milestones: [] } : { mode: 'new', design: 'approved', summary: 's', milestones: [first] }) },
  built: { args: { request: 'x', asked: 'away' }, plan: () => ({ mode: 'extend', summary: 's', milestones: [first, { ...first, id: 'm2' }] }), refute: true },
};
async function trace(source, sc) {
  const out = []; const seen = {};
  const agent = async (prompt, opts) => {
    const key = opts.label.split(':')[0]; const n = seen[opts.label] ?? 0; seen[opts.label] = n + 1;
    out.push({ label: opts.label, prompt, opts: JSON.stringify({ ...opts, schema: undefined }) });
    if (key === 'facts') return { needed: false, why: 'none' };
    if (key === 'plan') return sc.plan(seen.plan - 1);
    if (key === 'screens') return { screens: ['HM-01', 'MT-01', 'RS-01'], notReal: [] };
    if (key === 'refs') return { primary: '토스', kinds: ['홈'] };
    if (key === 'design') return opts.label === 'design:again' ? { changed: ['x'] } : { drawn: 3 };
    if (key === 'sweep') return (sc.sweep && sc.sweep(n)) || { screens: 3, hold: 3, findings: [], summary: 'ok' };
    if (key === 'fix') return opts.label.startsWith('fix:design') ? { changed: 'x' } : { fixed: ['two'] };
    if (key === 'redteam') return { checks: [], fatal: [] };
    if (key === 'build') return { contractId: opts.label.split(':')[1], summary: 'built', launch: 'node server.mjs' };
    if (key === 'verify') return sc.refute && n === 0 ? { proven: ['one'], refuted: [{ id: 'two', fact: 'f' }], unchecked: [] } : { proven: ['one', 'two'], refuted: [], unchecked: [] };
    if (key === 'rule') return { disputed: [] };
    if (key === 'close') return { report: 'r.html', closed: true, line: 'l' };
    if (key === 'start') return { launch: 'node server.mjs' };
    throw new Error('no answer for ' + opts.label);
  };
  const logs = [];
  const result = await new AsyncFunction('agent', 'phase', 'log', 'args', 'milestoneAgent', source)(agent, () => {}, (l) => logs.push(l), sc.args, undefined);
  return { out, logs, result: JSON.stringify(result) };
}
const [head, now] = [load(process.argv[2]), load(process.argv[3])];
let differ = 0, prompts = 0;
for (const [name, sc] of Object.entries(scenarios)) {
  const [a, b] = [await trace(head, sc), await trace(now, sc)];
  if (a.out.length !== b.out.length) { console.log(name, 'CALLS DIFFER', a.out.map((c) => c.label), b.out.map((c) => c.label)); differ++; continue; }
  for (let i = 0; i < a.out.length; i++) {
    prompts++;
    if (a.out[i].label !== b.out[i].label || a.out[i].opts !== b.out[i].opts) { console.log(name, 'LABEL/OPTS', a.out[i].label, b.out[i].label); differ++; }
    if (a.out[i].prompt === b.out[i].prompt) continue;
    const [x, y] = [a.out[i].prompt, b.out[i].prompt];
    let s = 0; while (x[s] === y[s]) s++;
    let e = 0; while (x[x.length - 1 - e] === y[y.length - 1 - e] && e < Math.min(x.length, y.length) - s) e++;
    const removed = x.slice(s, x.length - e), added = y.slice(s, y.length - e);
    if (a.out[i].label.startsWith('plan')) console.log(`${name}/${a.out[i].label}: plan differs (expected) -${removed.length} +${added.length} chars`);
    else { console.log(`${name}/${a.out[i].label}: DIFFERS\n  - ${removed.slice(0, 200)}\n  + ${added.slice(0, 200)}`); differ++; }
  }
  if (JSON.stringify(a.logs) !== JSON.stringify(b.logs)) { console.log(name, 'LOGS DIFFER'); differ++; }
  if (a.result !== b.result) { console.log(name, 'RESULT DIFFERS'); differ++; }
}
console.log(`${prompts} prompts compared over ${Object.keys(scenarios).length} runs; unexpected differences: ${differ}`);
