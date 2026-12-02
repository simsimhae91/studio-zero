---
name: game
user-invocable: false
description: Use when planning, building or changing a game (a web game first), or anything whose screen moves by itself and means something by it (a timer, a simulation, an animation that carries a result). What a game's plan holds before anything is drawn (its loop, where its depth comes from, its content and numbers, its feedback), how its scene is drawn and what it must show before its owner sees it, how to build it so that it can be asked what it is doing and answers the same every time, how its rules and its balance are proven, and what stays the owner's to judge.
---

# Game: make it say what it is doing, and hold its clock

A picture cannot prove a game. A screenshot of a moving thing is one frame of thousands, and a model looking at it cannot tell a rule that works from one that looks as if it does. What can be proven is state: the score after three seconds, where the piece is after the key was held half a second, that the game is over when the last life is gone. So a game made here is built to be asked, and its time is held while it is asked.

**Planning a game** (a new one, or a new system in one that exists): read `design.md` beside this file first, whole. It says what a game's plan holds (`.sz/plan/game.md`) and how each part of it is shown. A request to make a game is a request for a new product: it is sized, asked about and built as `sz:work` says for its largest lane (ask the owner what only they can say, the plan of the game, the play scene put before them, nothing built before their word), and this skill is what differs for a game. Its frame is planned as `frame.md` beside this file says, and its scene is drawn, played and measured as `scene.md` says: those two take the place of `sz:design` and `sz:taste`, which are how an app's screens are drawn and are not read for a game. Where it is drawn in pixels and Aseprite is on the machine, its art is `.aseprite` files and the sheets exported from them, never pixels written in code (`scene.md`, "When it is drawn in pixels"). The rest of this page is for whoever builds and proves it.

## Build it so that it can be asked

- **It says its state.** `window.__game.state()` returns plain data about the rules, not the drawing: the phase (title, playing, paused, over), score, lives, level, time left, where the player is, what is on the board. It is in every build; it costs nothing and it is what every check reads.
- **One clock.** The loop takes time from the frame's own timestamp (`requestAnimationFrame`, `performance.now()`), and moves things by time passed (pixels a second), never by frames counted. Nothing keeps time behind the loop's back (no `setInterval` beside it that the loop does not own). Then the game's time can be held and moved from outside, and a slow phone plays the same game as a fast one. Clamp a long gap between two frames (a tab that was hidden) so that nothing jumps through a wall.
- **Chance has a seed.** The game owns its random numbers (a small generator, not `Math.random`), `window.__game.seed(n)` starts them from a number, and a player's game seeds itself from the time. A check sets the seed and gets the same board.
- **Words are in the page, not in the canvas.** Score, lives, messages and buttons are elements over the canvas: the eyes read them, a screen reader reads them, and a person can make them bigger. What is drawn on a canvas is read by nobody but the player.

## Rules that run without a screen

- **The rules are one module that knows no page.** No element, no canvas, no timer, no `Math.random`: given a seed and what the player does, it steps the state. The page draws that state and `window.__game` hands it out; a command plays the same module with no browser. A game played in real time is stepped at a fixed step.
- **A command plays a thousand runs.** `<the project's own command> sim --policy <name> --runs <n> --seed <n>` prints one line of JSON: how many runs, how many were finished, at which stage the others ended and what ended them (the enemy, the event), for each stretch of the page's line (a stage, a floor or a fight, as the page counts it) the middle margin of the fights won there (what is left when a fight is won, counted as `design.md` says under 숫자와 목표), the middle length of a run in the game's own seconds, how often each item was offered and taken. The same seed gives the same figures. A policy is a function from the state to what is done next: `random` (any move the rules allow), `plain` (takes whatever only raises a number), one for each build the plan names (takes that build's items when offered), and whatever else a claim needs. A policy is given only what a player sees on the screen (never what is still in the deck, nor more of what is ahead than the screen shows of it), and each plays to finish: one that passes over a free gain so that it fails where the plan says proves nothing. With `--runs 1 --trace` the command prints each move of that run and the state it ended in. `.sz/map.md` names the command.
- A person cannot play a thousand runs and a verifier with a browser cannot play ten. With this command a claim about balance is something anyone runs in seconds: "독 빌드를 고집하면 100판 중 30~55판을 끝낸다", "숫자만 올리는 쪽은 4번째 스테이지를 넘지 못한다". It shows that the tables are not broken. It does not show that the game is fun.
- A game in an engine gets the same from the engine's headless run (its own test runner, a batch mode that prints state).

## What the game is made of is in tables

- Every item, enemy, stage and thing to unlock is an entry in a table of its kind, with its numbers; the rules read the tables and name no entry. An item that changes a rule carries a small function for a named event of the rules ("when the player is healed"), kept with its entry. Adding an item adds an entry and touches nothing of the rules.
- What kind an item is can be read from its entry: one with no event and no condition only raises a number. A test counts the pool by kind, so the share that only raises a number is a figure and not an opinion.
- The values of the game's feedback (below) are a table too: the owner tunes them by hand, and a tuning is not a change of code.

## Feedback answers the rules

- The rules say what happened as events (hit, strong hit, a chain going off, hurt, bought), and what is seen, moved and heard listens to them. The rules wait for none of it: a run with feedback switched off ends in the same state as one with it on, and a test shows that.
- `window.__game.state().feedback` lists what is playing now, each with its kind and the milliseconds left. With the time held, a flow shows that an event gave its feedback for its time (`run:16`, `read:`, `shot:`), and `film:<name>=<ms>` takes every frame of it onto a sheet measured as a real game's film is (`sz-eyes film`). Whether it feels right is the owner's.
- A person can switch shake and flashes off, and the game follows the system's reduced-motion setting from its first frame. Nothing flashes more than three times in a second.

## Prove a rule

With `--clock` the page's own time stands still and moves only when told to, so the same steps give the same state every time (measured: a held key for 500 ms moves a 100 px/s piece exactly 50 px, on every run):

```
sz-eyes web do <address> --clock \
  --step "read:start=window.__game.state()" \
  --step "press:Space" --step "run:3000" \
  --step "expect:window.__game.state().score === 3" \
  --step "hold:ArrowRight=500" \
  --step "read:after=window.__game.state()" --step "shot:after" --json
```

`run:<ms>` lets that much of the game's time pass; `hold:<key>=<ms>` holds a key that long; `wait:<words>` passes time a frame at a time until the words are on screen and stops it there; `read:<name>=<expression>` keeps what the page says; `expect:<expression>` stops the walk when it is not so and says what it is instead. Without `--clock`, `run:` waits real time: use that only for what is about real time (below).

A claim of a game is a rule a player would state, with its figures: "세 번 맞으면 끝난다", "벽에 닿으면 멈춘다", "판을 깨면 다음 판은 0.2초 빨라진다", "새로 고쳐도 최고 점수가 남는다". Each is a flow of the project's own that sets the seed, holds the clock, does the steps and reads the state. Also the edges: both keys at once, a key held across a pause, the last life and the level's end in the same frame, starting again ten times.

What the plan says about the whole game is a claim too, each with its own kind of check (`design.md` has the table): what a build can do, by the `sim` command with the plan's figures; what the pool holds, by a test that reads the tables; what stays after a run, by a flow that loads the page again. Whoever builds the game also wrote the command, its policies and the test that counts, so whoever verifies does not stop at their figures. Run the `sim` with a seed of your own as well as the claim's: figures that hold on one seed only were fitted to it. Take one traced run (`--runs 1 --trace`), make the same moves on the page with the time held, and read the same state at the end: that is what shows the command plays the game the page plays. Read each policy: what it is handed (nothing a player cannot see) and whether it plays to finish. Read the entries the test counted as changing a rule: one whose condition always holds, or whose event only adds a number, raises a number and is counted as that. What you find is the claim's verdict.

## What a phone needs

- It is played by touch: every control a key has is also on screen, at least 48 px, where a thumb is. `sz-eyes web look --size phone` measures the controls and says if the page scrolls; a game does not scroll.
- It stops when the tab is hidden and goes on, without a jump, when it is shown again.
- Sound starts only after the first touch (a browser allows nothing else), and the mute a person chose is remembered.
- It keeps its frames: with real time (no `--clock`), `run:5000` and a `read:` of the frames it drew says how many of the 300 it kept. Say the figure; a game that drops a third of them on this machine will be worse on a phone.

## What stays the owner's

Whether it is fun, whether the jump feels right, whether the sound is pleasant: no state says that. Each is a claim shown by `owner`, with what helps them judge: the pictures of a walk, and the address to play it. Do not call a game good because its rules are proven.

## Scores other people see

A list of best scores that others see is stored data with accounts or names behind it (`sz:backend`), and a score sent by a browser is a claim, not a fact: the server takes what was played (the seed and the inputs, or at least the time played) and decides the score, or the list is the cheaters' within a day.
