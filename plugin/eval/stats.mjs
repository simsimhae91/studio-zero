#!/usr/bin/env node
// What the ledgers of finished and unfinished works say, read only. Nothing here writes: it opens each folder's
// .sz/ledger.jsonl, counts, and prints a table. Nothing in it is a rule or a verdict; a number is a place to look.
//
//   node plugin/eval/stats.mjs <project folder> [<project folder> ...] [--json]

import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { LOOKS, STALL_FAILS } from '../engine/core.mjs';

const nothing = (hash) => /(^|\.)none$/.test(String(hash));

function readLedger(root) {
  const file = join(root, '.sz', 'ledger.jsonl');
  if (!existsSync(file)) return null;
  const out = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    try {
      const row = JSON.parse(line);
      if (row && typeof row === 'object') out.push(row);
    } catch {
      // a row still being written, or one written by an older engine
    }
  }
  return out;
}

/** The works in one ledger, oldest first: a `start` opens one, a later `done` or next `start` bounds it. */
function works(records) {
  const out = [];
  let open = null;
  records.forEach((row, i) => {
    if (row.type === 'start') {
      if (open) out.push({ ...open, to: i - 1, closedAt: null });
      open = { from: i, to: records.length - 1, closedAt: null };
    } else if (row.type === 'done' && open) {
      open.closedAt = i;
      open.to = i;
      out.push(open);
      open = null;
    }
  });
  if (open) out.push({ ...open, to: records.length - 1 });
  return out;
}

/** How many times in a row the same version of one check line failed, at most, inside one work. */
function longestStall(rows) {
  let best = 0;
  const keys = new Set(rows.filter((r) => r.type === 'result' && r.kind === 'check').map((r) => r.key));
  for (const key of keys) {
    let fails = 0;
    let hash = null;
    for (const row of rows) {
      if (row.type === 'musts' || (row.type === 'again' && row.key === key)) {
        fails = 0;
        hash = null;
        continue;
      }
      if (row.type !== 'result' || row.key !== key) continue;
      if (row.result === 'fail') {
        if (hash !== null && row.hash === hash) fails += 1;
        else fails = 1;
        hash = row.hash ?? null;
        best = Math.max(best, fails);
      } else {
        fails = 0;
        hash = null;
      }
    }
  }
  return best;
}

/** How many times a judge line reached LOOKS distinct failed versions inside one work (same rules as core.mjs). */
function cappedCount(rows) {
  const keys = new Set(rows.filter((r) => r.type === 'result' && r.kind === 'judge').map((r) => r.key));
  let hits = 0;
  for (const key of keys) {
    const mine = rows.filter((r) => r.type === 'result' && r.key === key);
    const refuted = (hash) => mine.some((r) => r.hash === hash && r.by === 'judge' && r.result === 'fail');
    let seen = new Set();
    let hit = false;
    for (const row of rows) {
      if (row.key !== key || (row.type !== 'result' && row.type !== 'again')) continue;
      const passed = row.result === 'pass' && (row.by === 'owner' || (!row.late && !nothing(row.hash) && !refuted(row.hash)));
      if (row.type === 'again' || passed) {
        seen = new Set();
        hit = false;
      } else if (row.by === 'judge' && row.result === 'fail' && !nothing(row.hash)) {
        seen.add(row.hash);
        if (!hit && seen.size >= LOOKS) {
          hits += 1;
          hit = true;
        }
      }
    }
  }
  return hits;
}

function stats(root) {
  const records = readLedger(root);
  if (!records) return { root, missing: true };
  const ws = works(records);
  const closed = ws.filter((w) => w.closedAt !== null).length;

  const results = records.filter((r) => r.type === 'result');
  const verdicts = results.filter((r) => r.kind === 'judge' && r.by === 'judge');
  const late = verdicts.filter((r) => r.late === true).length;

  let held = 0;
  let stalls = 0;
  for (const w of ws) {
    const rows = records.slice(w.from, w.to + 1);
    held += cappedCount(rows);
    if (longestStall(rows) >= STALL_FAILS) stalls += 1;
  }

  const withRead = verdicts.filter((r) => Array.isArray(r.read));
  const withReadPass = withRead.filter((r) => r.result === 'pass');
  const blindPass = withReadPass.filter((r) => r.read.length === 0 && !(r.delegated > 0));

  return {
    root,
    works: ws.length,
    closed,
    open: ws.length - closed,
    verdicts: verdicts.length,
    checks: results.filter((r) => r.kind === 'check').length,
    late,
    held,
    stalls,
    blindPass: blindPass.length,
    withReadPass: withReadPass.length,
    withRead: withRead.length,
    readMissing: verdicts.length - withRead.length,
  };
}

/** Terminal display width: full-width (Hangul/CJK) counts as 2 columns. */
const cols = (text) => [...String(text)].reduce((sum, ch) => sum + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe6f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1), 0);
const pad = (text, width) => `${text}${' '.repeat(Math.max(0, width - cols(text)))}`;

const args = process.argv.slice(2);
const json = args.includes('--json');
const roots = args.filter((a) => !a.startsWith('--')).map((a) => resolve(a));
if (roots.length === 0) {
  process.stderr.write('쓰는 법: node plugin/eval/stats.mjs <프로젝트 폴더> [<프로젝트 폴더> ...] [--json]\n');
  process.exit(1);
}

const rows = roots.map((root) => stats(root));
if (json) {
  process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
  process.exit(0);
}

const head = ['프로젝트', '일(닫힘/열림)', '판정', 'check', 'late', 'looks≥5', '정체', '안 열고 pass'];
const cell = (r) => r.missing
  ? [basename(r.root), '장부 없음', '', '', '', '', '', '']
  : [
      basename(r.root),
      `${r.works} (${r.closed}/${r.open})`,
      r.readMissing > 0 ? `${r.verdicts} (read 기록 ${r.readMissing}건 없음)` : String(r.verdicts),
      String(r.checks),
      String(r.late),
      String(r.held),
      String(r.stalls),
      r.withReadPass === 0 ? '-' : `${r.blindPass}/${r.withReadPass}`,
    ];
const table = [head, ...rows.map(cell)];
const width = head.map((_, i) => Math.max(...table.map((row) => cols(row[i]))));
for (const row of table) {
  process.stdout.write(`${row.map((text, i) => pad(String(text), width[i])).join('  ')}\n`);
}
