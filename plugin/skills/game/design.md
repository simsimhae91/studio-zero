# A game's design: what makes a second run worth playing, written so that it can be shown

`SKILL.md` beside this file says how a game is built so that its rules can be proven. This page says what a game must have before anything of it is drawn or built, and who shows each part of it. Whoever plans a game reads it whole: the planner of a run, or the session that plans in its place.

A game planned the way an app's screens are planned comes out thin. (2026-12-01: an owner asked for a pixel auto-battler in which skill grows with the time put in, luck reaches beyond it, and growth can be seen. Planned as a frame and four screens, it held one rule, three units, three fixed days, one step of growth and a one-in-four heal: the story they had also asked for was all there, and the systems were not. What they said of its prototype that morning was about the scene each time: "스프라이트 너무 작음", "시안이 너무 구려", "이건 그냥 카피잖아..". The same day they wrote down what they hold a game to: no loop of move, hit, score, over; upgrades that change a rule, not only a number; feedback written as figures; content in tables; a counted amount to make.) That standard is below, with a check for each part that is not its writer's own opinion: a writer who audits their own design finds it sound.

## The page: `.sz/plan/game.md`

Written before the frame and before any screen, in the owner's language, cut from the dive's brief where there is one (`코어 동사` and `시간축 루프` give the loop, `승패와 밸런스` the numbers' first values, `depth` the kind of depth; what the brief filled is not decided again). Eight sections, these headings, in this order. A section may say that the game has none of it, with the owner's words or the reason ("끝나는 게임이다. 주인: …"); it is never left out. `sz-eyes game page` says which sections are missing or empty: run it until it says the page is whole.

**`## 한 줄`** The game in one or two sentences: what a player already knows (a genre, a pastime), the one thing this game bends in it, and what the player is trying to do. No adjective stands in for the bend: "덱빌딩 로그라이크" plus "흥미진진한" says nothing, "포커 족보에 규칙을 깨는 조커를 겹쳐 점수를 불린다" says the game. Then the three seconds: what a person who knows nothing sees in three seconds of play, with no words read, that tells them what is going on (a number that grows from 10 to 4,200,000, a field filling until it bursts, a danger anyone can read).

**`## 한 판의 흐름`** The loop as beats with their length (what repeats every few seconds, every few minutes, what a whole run is and how long it takes), and how a run is won and lost. Then the states by name, each with what leaves it (`TITLE → RUN_START → PLAYER_TURN → RESOLVE → REWARD → SHOP → … → RUN_END`): these are the `phase` values the game reports, and a state nobody can leave is a bug found here. A run has a beginning where the rules are learnt and a build starts, a middle where plain gains stop being enough, and an end where a finished build is let loose and then tested. Last, what is always on screen: the three or four things the next decision needs. The rest is a press away, and every word the rules use (출혈, 연쇄, 배율) answers a press with one line and the figure as it now stands.

**`## 결정과 깊이`** What the player decides each loop, between what, and why the choice is hard (each option gives up something). A loop with nothing to decide is the toy. Then where the twentieth run differs from the second: name the kind.

- *Things that change each other* (cards, relics, units, upgrades: a deckbuilder, an auto-battler, a survivors game). Each item reads "when this happens, if this holds, then that". Three kinds: one that only raises a number; one that pays for a way of playing or a risk ("체력이 30% 아래일 때"); one that takes what another part of the game puts out as what it takes in ("회복할 때마다 그 양만큼 피해"). The second and third are what a build is made of, so the first is kept to about a fifth of the pool. Name the builds, three unless the owner said otherwise: for each, the way of playing, the two or three items that complete it, and what it is weak to. Builds that share no item and meet no common enemy are three small games.
- *Places and events somebody wrote* (rooms, anomalies, encounters, customers): what there is to meet, how many, and what makes the same one different the second time.
- *The player's own hand* (a jump, an aim, a rhythm): what a better player does that a new one cannot, and what the game does to make that visible.
- *Other players*: said as that, with what it needs (servers, people on the other side), each an entry of what is not real yet.

Most games lean on one and borrow from another. End the section with the one or two feelings the game is for, each traced back to the rule that produces it: a feeling no rule produces is a wish.

**`## 내용물`** What is made, in tables: each kind of thing (item, enemy, boss, stage, event, thing to unlock), how many, and three or four rows of each written out as the table will hold them. An enemy has a move of its own; a boss has a rule that tests a build, not a larger number. How many: count the choices one run offers (a ten-minute run with a choice every forty seconds has about fifteen) and make enough that one run shows well under all of it. The owner's starting counts for a run-based game of builds: 25 to 40 items (8 to 10 a build and about 10 shared), 6 to 8 kinds of enemy, 2 or 3 bosses, 10 to 15 things to unlock. A story is a line on an item and the look of the place, unless the owner's idea is the story: then its pieces are content, counted here like the rest.

**`## 숫자와 목표`** Where each currency comes from and where it goes, with something late in a run for a surplus to go to (a reroll, removing an item, an upgrade). The two curves as formulas: what the game asks at stage n, and what a build gives at stage n when it has come together. Say where they cross: early, plain gains keep up; in the middle they stop keeping up (the build is checked); late, a finished build passes what is asked and the last fight asks for something a number cannot answer. Once a loop, a gamble: a sure gain or a larger one that can be lost. Then the targets a thousand runs without a screen must show, as figures: for each build, the share of runs a player who keeps to it finishes (neither sure nor hopeless); for a player who takes only plain numbers, the stage they fail at; for a player who presses anything, that the first encounter is passed; the middle length of a run. The values in the tables are the builder's to tune; these targets are what the tables are tuned to.

**`## 다시 하게 하는 것`** What is different after a run, win or lose, that makes the next one worth starting: things unlocked for good, a collection that fills, a harder setting earned, a daily run on one seed. Two of these unless the owner said otherwise, each with what earns it.

**`## 손맛`** Feedback as figures, a row for each event that matters (an ordinary action, a strong one or a combination going off, a number jumping, being hit or failing, a control under the pointer and pressed): what is seen, what moves, what is heard, each with its value. Written here because it is otherwise left for a polish that never comes. The values are starting values in one table of the game's, and the owner's hand settles them. Theirs to start from (2026-12-01): an ordinary hit stops the game 30 to 50 ms with a one-frame flash; a strong one about 80 ms with a shake of about 6 px fading in 0.15 s; being hit a shake of about 10 px and a red edge for 0.3 s; a control 1.05 under the pointer and 0.95 pressed; a sound's pitch about 5% higher with each step of a chain. Keep them to what the game is: a card game is not an action game. Where the reference's frames were measured, set the values against them: SANABI's trailer shook a hit's frame by 6 px for four frames (67 ms) and held movement for three frames (50 ms) before the next shot (2026-12-01, `sz-eyes film`). Nothing flashes more than three times in a second (WCAG 2.3.1), a flash is an event and never a state that repeats (of a blackout that flickered, the owner: "너무 깜빡거리는데"), and shake and flash follow the system's reduced-motion setting and a switch of the game's own.

**`## 처음 1분`** The first encounter cannot be lost and teaches the one rule by being done: what is highlighted, what the player presses, what they see at once. No block of text to read before playing. Which rule the second and third encounters add.

## What is put before the owner, and in what order

A game goes through the same order as any product drawn before it is built, and its drawing is something to play.

1. **Before the build: the play scene, played.** One whole loop with the page's real rules, in the look the game will have, with the choice the depth comes from in it (two things that change each other, picked from three). The owner plays it and says yes or no. (`sz:design`, "A game".)
2. **The first pass.** Every state from the title to the end of a run and back, every system of the page, the feedback of 손맛, what stays after a run, the command that plays a thousand runs, and enough content that each named build can be completed in a run. Not the full count.
3. **Depth.** Content up to the page's counts, a build a milestone, side by side: an item is an entry of its own, so two builders do not write the same lines. After each, the thousand runs again, and the tables tuned to the targets.
4. **Hardening.** A save that survives a new version, the switches (sound, motion), the pause and the hidden tab, the build for where it is played (a download, a store that needs the owner's account), frames kept on a slow machine.

## From the page to the contract

Each part of the page becomes a claim of the first pass, shown by someone who did not write it.

| What the page says | Shown by |
|---|---|
| A rule, with its figure | a flow with the game's time held (`SKILL.md`) |
| A run is played from its start to its end and begun again; every state is reached and left | a flow |
| Each build finishes within its target; plain numbers alone fail where the page says; anything pressed passes the first encounter; a run takes about as long as said | a command: the game's own `sim`, with the figures of 숫자와 목표 in the claim |
| The command and the page play the same rules | a flow: one seeded run of the `sim` printed move by move (`--trace`), the same moves made on the page with its time held, the same state at the end |
| The pool holds what 내용물 counts, and about a fifth of it at most only raises a number | a test that reads the tables, and whoever verifies reads the entries it counted as changing a rule |
| What stays after a run is there after the page is loaded again | a flow |
| Each event of 손맛 gives its feedback for its time; switched off it is off; the same seed ends the same with it on or off | a flow with time held, and a test |
| An item is added without touching the rules' code | a command on a commit of a depth milestone that adds one (`git show --stat`) |
| The three seconds read to a stranger; the loop is worth another run; the hand feels right | the owner, on three pictures (at 0, 1.5 and 3 seconds of a seeded run) and the address to play it. `/sz:trial` has people who never saw the code play it, when the owner asks |

A thousand runs by a bot show that the tables are not broken: no build that always wins, none that never does, a run that ends. They do not show that the game is fun or fair to a person, and no claim says so on their figures. And they show it only as far as the bot is honest: whoever builds the game also writes the command, its players and the test that counts the pool, so whoever verifies does three things no figure does for them (`SKILL.md`, "Prove a rule"): replays a traced run on the page, reads each player for what it knows and what it throws away, and reads the items the count called rule-changing.

## A reference the owner names

When the owner names a game ("슬롯바운드 같은 걸 생각했음"), it says what they want to feel, and the work is to find which one thing that is (speed, luck shown on one screen, a wait that pays off) and produce it from this game's own rule. The reference's machine is not taken: its device, the particular arrangement of one of its screens, the sequence its beats come in. Its proportions and timings, measured on its frames, are taken (`sz:design`, "A game"). (2026-12-01: told the scene was dull and given a game as what was meant, a designer rebuilt that game's reels, its near miss and its jackpot beside the battle. The owner: "이건 그냥 카피잖아..".) Watch it as play, frame by frame (`sz-eyes film`, as `sz:design` says under "A game"): what a person wants to feel from a game is in how it moves, and a store still does not show it. Write in the frame, under 본 것, what is taken as a principle and what is not taken, with the figures read off its frames.

## What is not on the page

- How it is built: field names, libraries, how events are passed. Those are the builder's, inside two constraints from `SKILL.md`: content in tables, and rules that run without a screen. A plan that fixes the code's shape is wrong in ways only the code shows.
- Whether this kind of game sells. A report about games that sold is a set of lenses in the dive (`sz:dive`), and the case for a product is `sz:worth`, which runs when the owner asks.

## What can be shown on this machine

Said to the owner as what will stay unshown (an entry of what is not real yet, reason `device` or `people`), not as what cannot be made. On 2026-11-24 a first-person game in an engine with four players was built in a day and shown as far as this Mac goes: four clients on its own network, a browser build, a Windows build that was made and never run. Not shown: two machines, a store, a real microphone, a controller in a hand. A web game with its time held is shown whole. An engine's game is shown by the engine's own headless run and what the map names. Look again when the tools change: what could not be shown last month is not a rule.
