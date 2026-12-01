# Dive: a game

The idea is a game, usually from something the owner read ("성공하는 인디게임의 6가지 공통점이라는 보고서를 읽었는데"). The report is material for questions, not a law: what the owner wants to make comes first, and the report is a set of lenses to look at it through.

## The report

If the owner named a report and no file came with it, the first round asks for it and nothing else: a path, an address, or the text pasted.

Read it to the end before the first round (a PDF with the Read tool, twenty pages a call). Then:

- **Each trait it names, as a lens:** the page, the sentence as it stands there, and the trait in a line. File each so the owner can check it: `sz-eyes dive saw <id> --file "<the report>" --page <n> --quote "<the sentence as it stands>" --shows "<the trait in a line>" --line lens`. A PDF is looked for on that page; a quotation NOT SEEN is copied again from the page or left out.
- **Its method in one line:** what it looked at, how many, how they were chosen, who wrote it.
- **What it cannot show, in one line:** a report that looked only at games that succeeded and never at ones that failed has seen survivors, not causes; a handful of games is a handful of stories; a trait every game has, the failures had too.

Show the lenses and these two lines in the first round, beside the directions.

## Directions

Each direction of the first round is a game: its verb (what the player does with their hands), its first 30 seconds as beats, one existing game it is near and the one thing it does differently from that game, and which lenses it aims at and which it lets go. A direction that is that game again, with another skin, is not one. Show the directions against the lenses as a table:

```
            렌즈1 짧은 한 판  렌즈2 친구와  렌즈3 …
방향 A         ●               –
방향 B         ●               ●
```

With no report there are no lenses and no table, and a list of the kinds of game that sell is not brought in its place: such a list is a reading of games that sold, with none that failed beside them. The `lens` line is then asked as what those lists are about, the one thing a player would show somebody else: a picture, a sentence that says the game, a loop they cannot put down, an accident that makes people laugh. The owner's answer settles it.

## What can be shown here, said beside a direction

What an agent is thought unable to build is not a reason to drop a direction or to rank it lower: that changes with the tools, and it is the owner's game. What is said beside a direction, as a fact with its day, is what could not be **shown** on this machine the last time it was tried, so that they choose knowing it. A web game is shown whole, with its time held. On 2026-11-24 a first-person game in an engine, four players on this Mac's own network, was built and shown in a day; play between two machines, a store, a real microphone and a controller in a hand were not shown. Where a direction's depth comes from things that change each other, a bot can play it ten thousand times before a person does, and its balance is shown by a command (`sz:game`); a game that lives on the player's hand or on other people is judged by people only.

## The world, read in the background

For each reference game the owner warms to, start one agent in the background (the Agent tool, `subagent_type: "general-purpose"`, `model: "sonnet"`, `run_in_background: true`) to read its public Steam page (`https://store.steampowered.com/app/<id>/?l=koreana`: the review summary such as "압도적으로 긍정적" and its count, the price, the tags) and file what it finds with `sz-eyes dive saw <dive id> --url ... --quote ... --shows ... --line feel` (outside the sandbox: `dangerouslyDisableSandbox: true`). On 2026-11-24 the store page could be read without an account; the review feed (`/appreviews/<id>?json=1`) sent the reader to the store's front page instead.

## The lines of a game, and how each is asked

- `lens`: which traits they aim at head on and which they drop, each with why: a choice per lens, after the report's method and limit were shown.
- `core`: the verb and the fun in one sentence each ("카드를 내려놓는다. 마지막 한 장으로 판이 뒤집히는 맛").
- `loop`: proposed as beats (30초: …, 5분: …, 한 시간: …) for them to correct.
- `stakes`: how a run is won and lost and how long one takes, as a choice with numbers.
- `depth`: what is still new at hour one hundred. A choice between kinds, each with what it asks for: things that change each other (cards, relics, units: builds a player finds, and the amount of them to make), places and events somebody writes (each one a piece to make), the player's own hand and records (shown only by playing), other players (servers, and people on the other side).
- `moment` and `now` are about the player: when they play and what they play now. Ask the owner about their own last time playing something like it: what, where, how long, why they stopped.
- `feel`: a game they name says what they want to feel. Ask which one thing of it (its speed, its luck shown on one screen, its wait that pays off): that is what is carried, never its machine.

One of the brief's signature moments is the three seconds: ask the owner which moment of play they would record to show a friend, with no words on it.

Planning and building the game after the dive are `sz:game` (its `design.md` says what the plan of a game holds, cut from this brief) and `sz:work`.

In the brief, `## 코어 동사` gives just the verb and the feel, leaving the input open. `## sz:game 연결` names the fields `window.__game.state()` must expose for a check to show that the loop works.
