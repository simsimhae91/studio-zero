---
name: dive
description: Use only when the owner asks for it, by /sz:dive or in words that ask for exactly this ("아이디어 같이 파 보자", "이거 구체화해 줘", "브레인스토밍 하자", "딥다이브 해 줘"). Asks three or four questions about whose moment it is, what they use now, and the one result, then writes one page, .sz/brief.md, in their words. Writes no plan and no code. A passing "이런 앱 있으면 좋겠다" starts nothing.
---

# Dive: one line into one page the owner agrees with

A dive ends with `.sz/brief.md`: one page the owner reads and says "그래, 이거야". Four lines, kept in their words. Nothing else: no plan, no screen, no code.

**Run only when asked.** If the request is to build or fix something, that is `sz:build`; do not dive first. If it is to see a clickable preview, that is `sz:prototype`.

## The four questions

Ask them one at a time, in the owner's language, in this order. Three is enough when the first two answers already settle the fourth. Never ask more than four, and never re-ask a question they already answered.

1. **누구의, 어떤 순간인가?** Ask for the last time it actually happened, not an opinion about the idea: "마지막으로 그랬던 게 언제였어요? 그때 뭘 하고 있었어요?"
2. **지금은 그 순간을 어떻게 넘기나?** What they use instead today: 카톡, 엑셀, 종이, 기억, 그냥 참는 것.
3. **끝나고 나면 무엇이 되어 있나?** One result a person can see or hold, and how they will know it happened. Not a feature list.
4. **무엇은 안 만드나?** One thing left out, so the first version stays small.

When it is a game, ask 1 as "누가, 어디서, 첫 3초에 무엇을 보고 무엇을 누르나" and 3 as "한 판이 어떻게 끝나고, 왜 한 판 더 하게 되나". Still four questions.

## How to ask

- One question per message. Give two or three numbered choices and add "직접 쓰셔도 됩니다".
- If they answer "모르겠다" or do not answer, propose one answer yourself, mark it `제안`, and move on. A dive that stalls is worse than a page with one guessed line.
- Their words are quoted exactly. Your summary is marked as yours (`제안` or `요약`), never mixed into their line.
- Five minutes is the budget. When the four lines stand, stop asking.

## The page

Create `.sz/` if it is not there and write `.sz/brief.md` in this shape (Korean unless they wrote in another language):

```md
# <한 줄 이름>

- 적은 날: <YYYY-MM-DD>
- 요청한 말: "<their first words, verbatim>"

## 누구의 어떤 순간
<their words, plus one sentence of scene: where they are, what is in their hand>

## 지금은
<what they use now>

## 끝나면
<the one result, and how they will know it happened>

## 안 만드는 것
<the one thing out>

## 메모
- <open question, or a guess marked 제안>
```

Then read it back in one short message: "이 네 줄로 이해했습니다. 고칠 줄이 있으면 말해 주세요." If they correct a line, change that line and say it changed. Then say the next step is `/sz:prototype` to see it, and stop. Do not start the prototype or the build yourself.

## Lines

- 한국어는 제품 팀이 쓰는 평문으로 쓴다. 서다/세우다, 짓다, 열리다, 판(첫 판) 같은 번역투를 쓰지 않고 만들다, 정하다, 완성되다, 나오다, 보이다, 버전으로 쓴다.
- The owner's words are quoted, never improved. A line they did not say is marked `제안`.
- Only `.sz/brief.md` is written. No plan, no prototype, no product code, no other document.
- Do not judge whether it is worth building. That is not this stage.
