#!/usr/bin/env node
// The one hook of the engine, on five moments of a session:
//
//   UserPromptSubmit  keeps what the owner typed, word for word, before the session reads it
//   SessionStart      puts the state of an open work in front of a new or compacted session
//   PreToolUse        before a judge is started: a line that has had its looks waits for the owner, not for a judge
//   SubagentStop      reads the judge's last message and writes its verdicts in the ledger
//   Stop              tells the session what still blocks, once for a list and a version of the work; never writes a pass
//
// It runs nothing of the project and takes nothing the session says as proof. Whatever goes wrong inside it,
// the session goes on: a hook that fails must not cost the owner their afternoon.

import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ASKED, DO, LATER, NOT_THE_OWNER, OWNER, WEIGHTS, HEARD_KEPT, append, findRoot, hashOf, heardFile, heardOf, circlingWords, heldWords, look, openWork, placeIn, renderLeft, renderStatus, workFiles } from '../engine/core.mjs';

const KEPT_FOR_DAYS = 30;

const reply = (object) => process.stdout.write(JSON.stringify(object));

function heard(call) {
  const text = typeof call.prompt === 'string' ? call.prompt : '';
  if (text.trim() === '' || NOT_THE_OWNER.test(text)) return;
  const at = new Date().toISOString();
  const file = heardFile(call.session_id);
  try {
    mkdirSync(dirname(file), { recursive: true });
    // Kept as a list: the request for a work that has not started yet is often more than one message.
    writeFileSync(file, JSON.stringify([...heardOf(file), { t: at, text, cwd: call.cwd ?? null, session: call.session_id ?? null }].slice(-HEARD_KEPT)));
    const old = Date.now() - KEPT_FOR_DAYS * 86_400_000;
    for (const name of readdirSync(dirname(file))) {
      const path = `${dirname(file)}/${name}`;
      if (name.endsWith('.json') && statSync(path).mtimeMs < old) unlinkSync(path);
    }
  } catch {
    // words that could not be kept outside the project are still kept inside it, below
  }
  const root = findRoot(call.cwd ?? process.cwd());
  if (root && openWork(root)) append(root, { type: 'said', text, heardAt: at });
}

function sessionStart(call) {
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root || !openWork(root)) return;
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
 "lines":[{"id":"<줄 id>","at":"<sz status 가 그 줄에 붙인 @ 뒤의 값>","result":"pass|fail|cannot","why":"<무엇을 했고 무엇이 갈랐는지 한 줄>","findings":[{"weight":"blocks|noted","where":"<파일과 줄, 또는 작업물의 자리>","what":"<찾은 것 한 줄>"}]}],
 "asked":{"at":"<asked 줄의 @ 뒤의 값>","items":[{"item":"<주인이 맡긴 것, 주인의 말로>","result":"present|absent|unsure","where":"<어디서 봤는지>"}],"saw":["<본 파일 경로>"]}}
\`\`\``;

/**
 * What a judge wrote down as found, each with a weight, a place and what it is. Nothing it listed is dropped: a
 * weight nobody can read blocks, and an entry in a shape nobody can read is kept as it came, blocks, and is counted
 * as odd so the judge can be asked.
 */
function findingsOf(given) {
  if (!Array.isArray(given?.findings)) return { findings: null, odd: 0 };
  let odd = 0;
  const findings = given.findings
    .filter((one) => one != null && one !== '')
    .map((one) => {
      const weight = String(one.weight ?? '').trim().toLowerCase();
      if (typeof one === 'object' && typeof one.what === 'string' && one.what.trim() !== '') return { weight: WEIGHTS.includes(weight) ? weight : 'blocks', where: String(one.where ?? ''), what: one.what };
      odd += 1;
      return { weight: 'blocks', where: '', what: typeof one === 'string' ? one : JSON.stringify(one) };
    });
  return { findings, odd };
}

function subagentStop(call) {
  if (!/^sz:judge$/.test(String(call.agent_type ?? ''))) return;
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root || !openWork(root)) return;
  const view = look(root);
  if (!view.open) return;
  // The judge's report is its last message, or, where the harness has an agent hand its report back by a tool call
  // (it does under auto permission mode), what it handed back.
  const record = recordOf(call.agent_transcript_path);
  const { verdict, from } = reportOf(record, call.last_assistant_message);
  if (!verdict) {
    if (call.stop_hook_active) return;
    // A judge that stops while readers it started are still out has nothing to say yet, and one pushed to answer
    // then answers from what it has. It is told it may wait.
    return reply({ decision: 'block', reason: `sz: 판정을 읽지 못했다. 맡긴 읽기가 아직 돌고 있으면 그것이 다 돌아온 뒤에 판정한다. 다 봤으면 마지막 메시지를 아래 모양의 json 블록으로 끝낸다. 보지 않은 줄은 넣지 않는다.\n${VERDICT_SHAPE}` });
  }
  const agent = call.agent_id ?? null;
  // Written beside every verdict of this look, and nothing in it changes one.
  const opened = { read: [...new Set([...record.read].map((path) => placeIn(root, path, call.cwd ?? root)))], delegated: record.delegated };
  // A judge woken again after its verdict says the same of the same version. Once is enough, unless it now says
  // otherwise or lists something it had not listed. A shorter telling of the same does not take the fuller one's place.
  const said = (key, hash, result, found) => {
    const earlier = agent ? view.records.findLast((record) => record.type === 'result' && record.key === key && record.hash === hash && record.agent === agent) : null;
    if (!earlier || earlier.result !== result) return false;
    const had = new Set((earlier.findings ?? earlier.items ?? []).map((one) => JSON.stringify(one)));
    return (found ?? []).every((one) => had.has(JSON.stringify(one)));
  };
  const unknown = [];
  const nothing = [];
  // A line that has had its looks waits for the owner: what a judge sent after it came to wait says of it, in
  // whatever words that judge was sent, is not written. A look that was already under way then is.
  const held = [];
  const waits = (line) => line.capped && !(record.began && line.heldSince && record.began < line.heldSince);
  const odd = [];
  for (const given of Array.isArray(verdict.lines) ? verdict.lines : []) {
    const line = view.lines.find((one) => one.id === given?.id && one.kind === 'judge');
    if (!line || !['pass', 'fail', 'cannot'].includes(given.result)) {
      unknown.push(String(given?.id));
      continue;
    }
    if (waits(line)) {
      held.push(line.id);
      continue;
    }
    // The verdict is of the version the judge named. If the files moved on meanwhile, it is already an old look.
    const hash = typeof given.at === 'string' && given.at.trim() !== '' ? given.at.trim().replace(/^@/, '') : line.hash;
    const { findings, odd: unread } = findingsOf(given);
    if (unread > 0 && !call.stop_hook_active) {
      odd.push(line.id);
      continue;
    }
    const blocks = (findings ?? []).some((one) => one.weight === 'blocks');
    // A line passes when nothing found blocks. The judge's own list can take a pass away; it never gives one.
    const result = given.result === 'pass' && blocks ? 'fail' : given.result;
    if (given.result === 'fail' && findings !== null && !blocks && !call.stop_hook_active) {
      nothing.push(line.id);
      continue;
    }
    if (said(line.key, hash, result, findings)) continue;
    // A verdict of a version the line is no longer at is marked so: it may count as a look, never as the line passing.
    append(root, { type: 'result', key: line.key, id: line.id, kind: 'judge', result, hash, by: 'judge', why: String(given.why ?? ''), ...(findings ? { findings } : {}), ...(result !== given.result ? { gave: given.result } : {}), ...(hash !== line.hash ? { late: true } : {}), agent, from, ...opened });
  }
  const asked = verdict.asked;
  if (asked && Array.isArray(asked.items) && waits(view.asked)) held.push(ASKED.id);
  else if (asked && Array.isArray(asked.items)) {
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
    if (!said(ASKED.key, hash, result, items)) append(root, { type: 'result', key: ASKED.key, id: ASKED.id, kind: 'judge', result, hash, by: 'judge', why, items, saw, ...(named !== view.asked.at ? { late: true } : {}), agent, from, ...opened });
  }
  const wrong = [];
  if (unknown.length > 0) wrong.push(`판정에 적힌 줄 가운데 judge 줄이 아니거나 결과가 pass|fail|cannot 이 아닌 것이 있다: ${unknown.join(', ')}. \`sz status\` 의 id 로 다시 적는다.`);
  if (nothing.length > 0) wrong.push(`통과 못 함(fail)으로 적은 줄 가운데 findings 에 막는 것(weight "blocks")이 하나도 없는 것이 있다: ${nothing.join(', ')}. 막는 것이 있으면 그것을 적고, 없으면 그 줄은 pass 다. 이 줄은 아직 적지 않았다.`);
  if (odd.length > 0) wrong.push(`findings 에 읽을 수 없는 항목이 있는 줄이 있다: ${odd.join(', ')}. 항목은 {"weight":"blocks|noted","where":"…","what":"…"} 모양이고, 찾은 것이 없으면 빈 목록이다. 이 줄은 아직 적지 않았다.`);
  if (held.length > 0) wrong.push(`주인의 말을 기다리는 줄에 대한 판정은 적지 않았다: ${held.join(', ')}. 더 볼지는 주인이 정한다. 그 줄은 판정에서 뺀다.`);
  if (wrong.length > 0 && !call.stop_hook_active) reply({ decision: 'block', reason: `sz: ${wrong.join('\n')}` });
}

/**
 * Before a judge is started. A judge line that has been found false of as many versions as a line is looked at is
 * not looked at again on the session's word: whether to go on looking, or to let it through, is the owner's to say.
 * A session mends and calls the next judge without ever stopping, so this is where it is told. What holds the
 * count is that a verdict on such a line is not written; this saves the look, and reads the prompt as best it can.
 */
function launch(call) {
  if (!/^sz:judge$/.test(String(call.tool_input?.subagent_type ?? ''))) return;
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root || !openWork(root)) return;
  const view = look(root);
  if (!view.open) return;
  const prompt = String(call.tool_input?.prompt ?? '');
  const names = (line) =>
    line.key === ASKED.key
      ? /`asked`|\basked(?=\s*[가-힣(])|\basked\s+line\b|\b(line|id)\s+asked\b/i.test(prompt)
      : new RegExp(`(^|[^\\w.])${line.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w|\\.\\w)`).test(prompt);
  const named = [...view.lines, view.asked].filter((line) => line.kind === 'judge' && names(line));
  // Named: any of them that waits for the owner stops the launch, and the rest are to be named again without it.
  // Named none: the judge takes what is the session's to have looked at now, and is stopped only when all of that
  // waits for the owner.
  const open = named.length > 0 ? named : view.blocking.filter((line) => line.kind === 'judge' && line.who !== LATER);
  const held = open.filter((line) => line.capped);
  if (held.length === 0 || (named.length === 0 && held.length < open.length)) return;
  const free = open.filter((line) => !line.capped).map((line) => line.id);
  process.stderr.write(`sz: 판정자를 부르지 않았다.\n${held.map((line) => `  ${line.id}: ${heldWords(line)}`).join('\n')}${free.length > 0 ? `\n다른 줄은 그 id 만 주어 다시 부른다: ${free.join(', ')}` : ''}\n`);
  process.exit(2);
}

/**
 * What the agent's own record holds: when it began, the last text it said and the last report it handed back by a
 * tool call, each with the row it is in.
 */
function recordOf(transcript) {
  // What it opened, as its own record shows it: the files it read with the Read tool, in the order first opened, and
  // how many readers it sent. Only the Read tool: what it read by cat, sed, Grep or Glob is not here, and what a
  // reader it sent opened is in that reader's own record, so only the count of them is.
  const found = { began: null, said: '', saidAt: -1, handed: '', handedAt: -1, read: new Set(), delegated: 0, sent: new Set() };
  let rows;
  try {
    rows = readFileSync(transcript, 'utf8').trim().split('\n');
  } catch {
    return found; // no record to read
  }
  rows.forEach((row, at) => {
    let entry;
    try {
      entry = JSON.parse(row);
    } catch {
      return; // a row still being written
    }
    if (typeof entry?.timestamp === 'string') found.began ??= entry.timestamp;
    const content = entry?.message?.role === 'assistant' ? entry.message.content : null;
    if (typeof content === 'string' && content.trim() !== '') [found.said, found.saidAt] = [content, at];
    for (const part of Array.isArray(content) ? content : []) {
      if (part.type === 'text' && part.text.trim() !== '') [found.said, found.saidAt] = [part.text, at];
      else if (part.type === 'tool_use' && part.name === 'SubagentHandback' && typeof part.input?.message === 'string') [found.handed, found.handedAt] = [part.input.message, at];
      else if (part.type === 'tool_use' && part.name === 'Read' && typeof part.input?.file_path === 'string') found.read.add(part.input.file_path);
      // A call is counted once: a record also holds rows that replay earlier calls (api-request-blob).
      else if (part.type === 'tool_use' && (part.name === 'Agent' || part.name === 'Task') && !found.sent.has(part.id ?? `${at}:${found.delegated}`)) {
        found.sent.add(part.id ?? `${at}:${found.delegated}`);
        found.delegated += 1;
      }
    }
  });
  return found;
}

/**
 * The verdict a judge gave: of the report it handed back and the text it said, the one that came later (in one
 * message, the hand-back). A judge held by this hook after a hand-back answers in text, and that answer is its
 * verdict. When the later one holds no verdict, the earlier one is read. The message the harness hands this hook is
 * the agent's last; when the record does not hold it yet, it is the latest of all and is read first.
 */
function reportOf(record, message) {
  const told = { handed: record.handed, text: record.said, message };
  // The message is the agent's last; when the record does not hold it yet, it came after everything the record holds.
  const behind = typeof message === 'string' && message.trim() !== '' && ![record.said, record.handed].some((one) => one.trim() === message.trim());
  const order = behind ? ['message', 'handed', 'text'] : record.handedAt >= record.saidAt ? ['handed', 'text', 'message'] : ['text', 'message', 'handed'];
  for (const from of order) {
    const verdict = readVerdict(told[from]);
    if (verdict) return { verdict, from };
  }
  return { verdict: null, from: null };
}

function stop(call) {
  const root = findRoot(call.cwd ?? process.cwd());
  if (!root || !openWork(root)) return;
  const view = look(root);
  if (!view.open) return;
  if (view.status === 'done') {
    append(root, { type: 'done' });
    return;
  }
  // A line that has had its looks waits for the owner, and the session is the one who has to put it to them: it
  // is told so once, like a list, even when nothing else is left for it to do.
  const held = view.blocking.some((line) => line.capped && line.who === OWNER);
  if (view.status === 'going' || held) {
    // A list is said once. A session that still stops after it is let go, and nothing is written as passed.
    const fresh = view.told?.sig !== view.sig;
    // The same list over work that has changed since: the session may have finished what a line is about with nobody
    // looking, and a hook that had already spoken would stay silent at the one stop that matters. It is asked once,
    // shortly. Not twice in a row: while something else keeps writing, a session that waits is not held each time
    // it says so. A telling that kept no version (an older engine's) is left as it was.
    const moved = view.status === 'going' && !fresh && view.told.at != null && view.told.at !== view.at && !(call.stop_hook_active && view.told.again);
    if (fresh || moved) {
      append(root, { type: 'told', sig: view.sig, at: view.at, ...(moved ? { again: true } : {}) });
      const mine = view.blocking.filter((line) => line.who === DO).map((line) => (line.kind ? `${line.id}(${line.kind})` : line.id)).join(', ');
      return reply({
        decision: 'block',
        reason: fresh
          ? `sz: 아직 완료가 아니다 (${view.life.name}).\n${renderLeft(view)}\n\n지금 할 수 있는 것은 하고, 만드는 중이거나 주인을 기다리거나 할 수 없는 것이면 무엇이 남았고 왜인지를 주인에게 그대로 말하고 멈춘다. 작업물이 바뀌기 전에는 이 목록을 다시 말하지 않는다. \`sz status\` 가 전체를 보여 준다.`
          : `sz: 지난번에 말한 뒤 작업물이 바뀌었고 남은 줄은 그대로다 (${view.life.name}): ${mine}.\n그 줄이 보는 것을 다 만들었으면 지금 확인을 받는다 (judge 는 id 를 주어 \`sz:judge\`, check 는 \`sz gate\`). 만드는 중이거나 주인을 기다리는 것이면 그렇게 말하고 멈춘다. \`sz status\` 가 전체를 보여 준다.${view.circling ? `\n${circlingWords(view)}` : ''}`,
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
  else if (event === 'PreToolUse') launch(call);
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
