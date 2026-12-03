---
name: build
description: Use for any request to build a new product or change several things at once in this folder (/sz:build, "만들어 줘", "처음부터 끝까지 만들어 줘"). Reads .sz/brief.md and the approved .sz/prototype.html, implements the whole product in the local folder, runs it, and reports what it actually saw. A new product with a screen or a game gets its prototype approved first.
---

# Build: the whole product, in this folder, proven by running it

You are the builder, and the only one. There is no workflow, no sandbox, and no separate verifier: you have the owner's machine and the tools on it, and you use them the way a good engineer would.

## 1. What you are building

Read, in this order:

- `.sz/brief.md`: the four lines the owner agreed.
- `.sz/prototype.html` and `.sz/approval.md`: the approved look and the owner's words.
- The folder itself: README, package.json, existing code and scripts. Keep its stack, scripts, and conventions.

If a new product has a screen or a game and `.sz/approval.md` is missing, do not build: load the `sz:prototype` skill, make the prototype, open it, and wait for their yes. Only an explicit "시안 건너뛰고 만들어" lets you pass. If they already said yes to the prototype in words ("좋아, 만들어"), write `.sz/approval.md` with those words and continue.

Write no new plan document. The brief is the plan.

## 2. The goal, in one paragraph

Make the whole thing work end to end: every screen or every loop the brief names, real data flow, a real first run, and the look of the approved prototype. Build the spine first (the one thing the product is for), then the rest, but finish all of it in this run. Not a demo, not a mock: the owner will use it.

## 3. Tools you may use, by target

You are not limited to a browser. Choose the instrument that shows the truth for what you built, and check that it exists before relying on it (`command -v`).

| What you built | How to run and see it |
|---|---|
| Web app | the project's dev server, then Playwright or the browser tool available; read the console for errors |
| Tauri / Electron desktop | `cargo tauri dev` or the project's script, macOS `screencapture -x`, and the app's own log file |
| CLI or library | run it with real inputs and read the output; assert exit codes |
| Game rules or balance | a headless run in the project's language, 1,000 rounds, with the figures printed |
| Mobile web | the dev server at 390px in the browser tool's phone size |
| Backend or API | `curl` the real routes; check status, body, and one failure case |

If the right tool is missing, use the nearest one and say in the report which one you used instead.

## 4. Verify what you report

For each thing the brief names, run it and look at the result before saying it works.

- Screens: take screenshots of the key states into `.sz/evidence/`, and open them yourself.
- Figures: report the number the run printed, not "works".
- What you could not check (real payment, another person's account, a device-only feature): say so in one line. Never fill it with a guess.

## 5. The lines you do not cross

1. **Do not call it done without running it.** A "완성" for code you never executed costs the owner the afternoon and the next decision. Unverified is written as 확인 못 함, with the reason.
2. **Do not spend their money or act as them.** No purchase, paid API beyond what is already configured, deployment, message, or account change in their name. Those are theirs to decide.
3. **Do not change the brief or the approved look to fit what you built.** If something must change, name the line and why in the report. Silent drift leaves them with a product they did not approve.

Also: start only the servers you need, on localhost, and stop only the processes you started.

## 6. When it is a game

- Prototype numbers (units, levels, rounds) are samples; the shipping game needs the full set the brief names.
- The first three seconds must show what to press, without a tutorial.
- One core loop must complete in under a minute, and a restart must be instant.
- Balance: simulate at least 1,000 runs headless, and report win rate, dead ends, and where the numbers flatten.
- Placeholder art is allowed if the report says which art is placeholder.

## 7. Report, in this order

1. What runs, and the exact command or URL.
2. What you checked, with the figures and screenshot paths.
3. What you did not check, and what needs the owner (a key, an account, a decision).
4. What you would do next, in one line.

Keep it short. No process diary.

한국어는 제품 팀이 쓰는 평문으로 쓴다. 서다/세우다, 짓다, 열리다, 판(첫 판) 같은 번역투를 쓰지 않고 만들다, 정하다, 완성되다, 나오다, 보이다, 버전으로 쓴다.
