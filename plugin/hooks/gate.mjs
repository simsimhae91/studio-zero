#!/usr/bin/env node
// The one hook of the engine, on four moments of a session:
//
//   UserPromptSubmit  keeps what the owner typed, word for word, before the session reads it
//   SessionStart      puts the state of an open work in front of a new or compacted session
//   SubagentStop      reads the judge's last message and writes its verdicts in the ledger
//   Stop              tells the session what still blocks, once for a list and a version of the work; never writes a pass
//
// It runs nothing of the project and takes nothing the session says as proof. Whatever goes wrong inside it,
// the session goes on: a hook that fails must not cost the owner their afternoon.

import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ASKED, DO, LATER, NOT_THE_OWNER, append, findRoot, hashOf, heardFile, look, renderLeft, renderStatus, workFiles } from '../engine/core.mjs';

const KEPT_FOR_DAYS = 30;

const reply = (object) => process.stdout.write(JSON.stringify(object));

function heard(call) {
  const text = typeof call.prompt === 'string' ? call.prompt : '';
  if (text.trim() === '' || NOT_THE_OWNER.test(text)) return;
  const at = new Date().toISOString();
  const file = heardFile(call.session_id);
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ t: at, text, cwd: call.cwd ?? null, session: call.session_id ?? null }));
    const old = Date.now() - KEPT_FOR_DAYS * 86_400_000;
    for (const name of readdirSync(dirname(file))) {
      const path = `${dirname(file)}/${name}`;
      if (name.endsWith('.json') && statSync(path).mtimeMs < old) unlinkSync(path);
    }
  } catch {
    // words that could not be kept outside the project are still kept inside it, below
  }
  const root = findRoot(call.cwd ?? process.cwd());
  if (root && look(root).open) append(root, { type: 'said', text, heardAt: at });
}

function sessionStart(call) {
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root) return;
  const view = look(root);
  if (!view.open) return;
  reply({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: `${renderStatus(view)}\n\n(sz 가 이 폴더의 진행 중인 일을 알려 준 것이다. \`sz status\` 가 같은 것을 다시 보여 준다.)` } });
}

/** The last ```json block of a message that says it is a verdict. */
export function readVerdict(message) {
  const blocks = [...String(message ?? '').matchAll(/```(?:json)?\s*\n([\s\S]*?)\n\s*```/g)].map((found) => found[1]);
  for (const block of blocks.reverse()) {
    try {
      const verdict = JSON.parse(block);
      if (verdict && verdict.sz === 'verdict') return verdict;
    } catch {
      // not this one
    }
  }
  return null;
}

const VERDICT_SHAPE = `\`\`\`json
{"sz":"verdict",
 "lines":[{"id":"<줄 id>","at":"<sz status 가 그 줄에 붙인 @ 뒤의 값>","result":"pass|fail|cannot","why":"<무엇을 했고 무엇이 보였는지 한 줄>"}],
 "asked":{"at":"<asked 줄의 @ 뒤의 값>","items":[{"item":"<주인이 맡긴 것, 주인의 말로>","result":"present|absent|unsure","where":"<어디서 봤는지>"}],"saw":["<본 파일 경로>"]}}
\`\`\``;

function subagentStop(call) {
  if (!/^sz:judge$/.test(String(call.agent_type ?? ''))) return;
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root) return;
  const view = look(root);
  if (!view.open) return;
  let message = call.last_assistant_message;
  if (typeof message !== 'string' || message.trim() === '') message = lastTextOf(call.agent_transcript_path);
  const verdict = readVerdict(message);
  if (!verdict) {
    if (call.stop_hook_active) return;
    return reply({ decision: 'block', reason: `sz: 판정을 읽지 못했다. 마지막 메시지를 아래 모양의 json 블록으로 끝낸다. 보지 않은 줄은 넣지 않는다.\n${VERDICT_SHAPE}` });
  }
  const agent = call.agent_id ?? null;
  const unknown = [];
  for (const given of Array.isArray(verdict.lines) ? verdict.lines : []) {
    const line = view.lines.find((one) => one.id === given?.id && one.kind === 'judge');
    if (!line || !['pass', 'fail', 'cannot'].includes(given.result)) {
      unknown.push(String(given?.id));
      continue;
    }
    // The verdict is of the version the judge named. If the files moved on meanwhile, it is already an old look.
    const hash = typeof given.at === 'string' && given.at.trim() !== '' ? given.at.trim().replace(/^@/, '') : line.hash;
    append(root, { type: 'result', key: line.key, id: line.id, kind: 'judge', result: given.result, hash, by: 'judge', why: String(given.why ?? ''), agent });
  }
  const asked = verdict.asked;
  if (asked && Array.isArray(asked.items)) {
    const items = asked.items
      .filter((item) => item && typeof item.item === 'string' && ['present', 'absent', 'unsure'].includes(item.result))
      .map((item) => ({ item: item.item, result: item.result, where: String(item.where ?? '') }));
    const result = items.length === 0 ? 'cannot' : items.some((item) => item.result === 'absent') ? 'fail' : items.some((item) => item.result === 'unsure') ? 'cannot' : 'pass';
    const saw = (Array.isArray(asked.saw) ? asked.saw : []).filter((path) => typeof path === 'string' && path.trim() !== '' && !path.startsWith('/') && !path.includes('..'));
    const named = typeof asked.at === 'string' && asked.at.trim() !== '' ? asked.at.trim().replace(/^@/, '') : view.asked.at;
    // Of the version the judge named. If the owner said more or the work changed while it looked, this is already
    // an old look. Otherwise the files it says it relied on become part of what the verdict covers.
    const hash = named === view.asked.at ? `${view.asked.wordsHash}.${hashOf(root, workFiles(root, view.life, saw))}` : named;
    const why = items.length === 0 ? '판정자가 맡긴 일을 하나도 적지 않았다' : items.filter((item) => item.result !== 'present').map((item) => `${item.result}: ${item.item}`).join(' / ');
    append(root, { type: 'result', key: ASKED.key, id: ASKED.id, kind: 'judge', result, hash, by: 'judge', why, items, saw, agent });
  }
  if (unknown.length > 0 && !call.stop_hook_active) reply({ decision: 'block', reason: `sz: 판정에 적힌 줄 가운데 judge 줄이 아니거나 결과가 pass|fail|cannot 이 아닌 것이 있다: ${unknown.join(', ')}. \`sz status\` 의 id 로 다시 적는다.` });
}

function lastTextOf(transcript) {
  try {
    const rows = readFileSync(transcript, 'utf8').trim().split('\n');
    for (const row of rows.reverse()) {
      const entry = JSON.parse(row);
      const content = entry?.message?.role === 'assistant' ? entry.message.content : null;
      const text = Array.isArray(content) ? content.filter((part) => part.type === 'text').map((part) => part.text).join('\n') : typeof content === 'string' ? content : '';
      if (text.trim() !== '') return text;
    }
  } catch {
    // no transcript to read
  }
  return '';
}

function stop(call) {
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root) return;
  const view = look(root);
  if (!view.open) return;
  if (view.status === 'done') {
    append(root, { type: 'done' });
    return;
  }
  if (view.status === 'going') {
    // A list is said once. A session that still stops after it is let go, and nothing is written as passed.
    const fresh = view.told?.sig !== view.sig;
    // The same list over work that has changed since: the session may have finished what a line is about with nobody
    // looking, and a hook that had already spoken would stay silent at the one stop that matters. It is asked once,
    // shortly. Not twice in a row: while something else keeps writing, a session that waits is not held each time
    // it says so. A telling that kept no version (an older engine's) is left as it was.
    const moved = !fresh && view.told.at != null && view.told.at !== view.at && !(call.stop_hook_active && view.told.again);
    if (fresh || moved) {
      append(root, { type: 'told', sig: view.sig, at: view.at, ...(moved ? { again: true } : {}) });
      const mine = view.blocking.filter((line) => line.who === DO).map((line) => (line.kind ? `${line.id}(${line.kind})` : line.id)).join(', ');
      return reply({
        decision: 'block',
        reason: fresh
          ? `sz: 아직 완료가 아니다 (${view.life.name}).\n${renderLeft(view)}\n\n지금 할 수 있는 것은 하고, 만드는 중이거나 주인을 기다리거나 할 수 없는 것이면 무엇이 남았고 왜인지를 주인에게 그대로 말하고 멈춘다. 작업물이 바뀌기 전에는 이 목록을 다시 말하지 않는다. \`sz status\` 가 전체를 보여 준다.`
          : `sz: 지난번에 말한 뒤 작업물이 바뀌었고 남은 줄은 그대로다 (${view.life.name}): ${mine}.\n그 줄이 보는 것을 다 만들었으면 지금 확인을 받는다 (judge 는 id 를 주어 \`sz:judge\`, check 는 \`sz gate\`). 만드는 중이거나 주인을 기다리는 것이면 그렇게 말하고 멈춘다. \`sz status\` 가 전체를 보여 준다.`,
      });
    }
  }
  const names = view.blocking.map((line) => `${line.id}(${line.who === DO ? '남음' : line.who === 'owner' ? '주인 답 대기' : line.who === LATER ? '끝에 봄' : '확인 못 함'})`).join(', ');
  reply({ systemMessage: `sz ${view.life.name}: ${view.status === 'stopped' ? '멈춤' : '완료 아님'} — ${names}` });
}

async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const call = JSON.parse(input);
  const event = call.hook_event_name;
  if (event === 'UserPromptSubmit') heard(call);
  else if (event === 'SessionStart') sessionStart(call);
  else if (event === 'SubagentStop') subagentStop(call);
  else if (event === 'Stop') stop(call);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  try {
    await main();
  } catch {
    // never in the way
  }
  process.exit(0);
}
