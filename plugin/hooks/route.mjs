#!/usr/bin/env node
// Before the session reads what the owner said: one line that says which of the three ways it goes. Loading this
// plugin is the owner choosing them, so a request to build is not left to a bare session. A stage of its own
// starts only when the owner asks for it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

let input = '';
for await (const chunk of process.stdin) input += chunk;
let call;
try {
  call = JSON.parse(input);
} catch {
  process.exit(0);
}
const said = String(call?.prompt ?? '').trim();
if (said === '' || said.startsWith('/') || said.length < 6) process.exit(0);
const root = call?.cwd ?? process.cwd();
const brief = existsSync(join(root, '.sz', 'brief.md'));
const approved = existsSync(join(root, '.sz', 'approval.md'));
const KOREAN = /[가-힣]/.test(said)
  ? " The Korean you write (to the owner, in files, on a product's screens) is the plain Korean a product team uses at work. Do not write 서다/세우다, 짓다, 열리다 or 판 (첫 판). Write 만들다, 정하다, 완성되다, 나오다, 보이다, 버전. The owner's words are quoted as they said them."
  : '';
process.stdout.write(
  `sz: if this asks to build, change or fix something: load the sz:build skill and follow it (${approved ? 'an approved prototype is here' : 'a new product with a screen or a game stops at sz:prototype until the owner says yes to it'}). ${brief ? 'The brief is at .sz/brief.md.' : 'There is no .sz/brief.md yet; write its four lines from what they said before building, or offer /sz:dive if they want to dig the idea out.'} /sz:dive and /sz:prototype start only when the owner asks for that stage, by its command or in words that ask for exactly it: never because the request is related. A question is answered as a question.${KOREAN}\n`,
);
