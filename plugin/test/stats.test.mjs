// The ledger stats count what the engine said: a work counts as stalled when `sz status` said a check was running in
// place, and as held when a judge line waited for the owner. The ledgers here are written by the engine itself.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { look } from '../engine/core.mjs';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..');

function project(life) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sz-stats-')));
  const env = { ...process.env, SZ_HEARD_DIR: join(root, '.heard'), CLAUDE_CODE_SESSION_ID: 'stats' };
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const run = (file, args, input) => spawnSync(process.execPath, [join(PLUGIN, file), ...args], { cwd: root, encoding: 'utf8', env, input });
  const hook = (call) => run('hooks/gate.mjs', [], JSON.stringify({ session_id: 'stats', cwd: root, ...call }));
  const stats = () => JSON.parse(run('eval/stats.mjs', [root, '--json']).stdout)[0];
  write('shelf/life.md', life);
  hook({ hook_event_name: 'UserPromptSubmit', prompt: '만들어 줘' });
  run('bin/sz', ['start', 'shelf/life.md']);
  return { root, write, run, hook, stats, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a check that rewrites its own output and fails four times is counted as a stall, as sz status says', () => {
  const p = project(`# build\nruns: 없음\n\n## make\ngoal: out/ 이 있다\nartifact: out/**\nmust:\n- check: "${process.execPath}" make.mjs\n  on: out/**\n`);
  p.write('make.mjs', `import { writeFileSync } from 'node:fs';\nwriteFileSync(\`out/app-\${Date.now()}-\${Math.random().toString(36).slice(2, 7)}.js\`, 'bundle');\nprocess.exit(1);\n`);
  p.write('out/a.txt', 'v1');
  for (let run = 1; run <= 3; run += 1) p.run('bin/sz', ['gate', 'make.m1']);
  assert.equal(p.stats().stalls, 0, 'three failing runs are not yet a stall');
  p.run('bin/sz', ['gate', 'make.m1']);
  assert.equal(look(p.root).lines[0].stall?.fails, 4, 'the engine says the line is running in place');
  assert.equal(p.stats().stalls, 1);
  p.done();
});

test('a judge line found false of five versions in one work is counted as held once', () => {
  const p = project('# t\n## make\ngoal: 결과물이 있다\nartifact: out/**\nmust:\n- judge: 결과물을 처음 보는 사람이 쓸 수 있다\n');
  for (let n = 1; n <= 6; n += 1) {
    p.write('out/a.txt', `v${n}`);
    const at = look(p.root).lines[0].hash;
    const verdict = { sz: 'verdict', lines: [{ id: 'make.m1', at, result: 'fail', why: '봤다', findings: [{ weight: 'blocks', where: 'out/a.txt', what: `빠진 것 ${n}` }] }] };
    p.hook({ hook_event_name: 'SubagentStop', agent_id: `j${n}`, agent_type: 'sz:judge', stop_hook_active: false, last_assistant_message: `\`\`\`json\n${JSON.stringify(verdict)}\n\`\`\`` });
    if (n === 4) assert.equal(p.stats().held, 0, 'four versions are not yet held');
  }
  assert.equal(look(p.root).lines[0].capped, true);
  assert.equal(p.stats().held, 1);
  p.done();
});
