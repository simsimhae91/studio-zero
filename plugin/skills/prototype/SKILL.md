---
name: prototype
description: Use when the owner asks for a clickable preview before building (/sz:prototype, "시안 만들어 줘", "눌러 볼 수 있게 보여 줘"), and from sz:build when a new product with a screen or a game has no approved prototype. Makes one self-contained .sz/prototype.html, opens it, and asks for a yes or no. Writes no product code.
---

# Prototype: one file the owner can press, before anything is built

The owner's eye arrives on time only if there is something to look at before the real build. That something is one file, `.sz/prototype.html`, opened in their browser. Not a screenshot, not a spec, not a running server.

## Before you draw

- Read `.sz/brief.md`. If it is missing, write its four lines from the request in the owner's own words first; do not ask a new round of questions.
- Read the folder: framework, existing styles, fonts, and any reference the owner kept. Follow what is there.
- Time budget: thirty minutes. The prototype has to be cheap enough to throw away.

## What goes in the file

- **One HTML file.** Inline CSS and JavaScript. No build step, no package install, no server. If a real picture is needed, put it in `.sz/prototype-assets/`.
- **App:** every screen of the one flow in order, clickable with fake data. Back buttons work, forms accept typing, the main action goes somewhere.
- **Game:** one playable scene: the first three seconds, then one full core loop (choice, result, next choice). A restart, and the score or state visible without explanation.
- **Phone-first:** 390px wide, centered on a desktop. Real Korean text from the brief, never lorem ipsum.
- Use the owner's words from the brief on the screens. The prototype is judged on what it says as much as how it looks.

## Scale it to the decision

One flow, not the whole product. If the brief names several screens, draw the one the owner will decide on: the moment the product exists for, plus the screen right before and after it. Other screens come in the build. If the brief names a game, the one scene is the whole prototype.

## Look

- Pick one direction, from the owner's existing product or one reference. Do not average two.
- Type: Pretendard, SUIT, or SUITE only. No other font.
- One accent color, one radius scale, one spacing scale, two weights. If a thing is not needed for the one flow, leave it out.
- No emoji as icons, no card inside a card, no purple gradient. Empty space is allowed.

## Open it, then ask

Open it yourself (`open .sz/prototype.html` on macOS; otherwise print the file path), and check it loads before asking. Then one message:

"지금 열었습니다: `.sz/prototype.html`. <한 줄: 무엇을 눌러 보면 되는지>. 이대로 만들까요? **네** / **아니요** + 고칠 점"

Wait for their actual answer. Silence is not a yes.

- **On 네:** write `.sz/approval.md`:

  ```md
  # 승인
  - 날짜: <YYYY-MM-DD HH:MM>
  - 주인 말: "<their words, verbatim>"
  - 시안: .sz/prototype.html
  ```

  Then say the next step is `/sz:build`, and stop. Do not start building in this stage.
- **On 아니요:** change only what they named, reopen, and ask again. Two rounds is the limit; after that ask which single thing matters most and do only that.

## Lines

- The prototype is thrown away. The build copies its look, not its file.
- Never build the product here: no package.json, no dev server, no database, no API keys.
- The code may be rough; what the owner sees may not be. A broken button is a wrong answer.
- The approved prototype is the look the build is held to. Do not redesign it during the build.
- 한국어는 제품 팀이 쓰는 평문으로 쓴다. 서다/세우다, 짓다, 열리다, 판(첫 판) 같은 번역투를 쓰지 않는다.
