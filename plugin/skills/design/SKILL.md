---
name: design
user-invocable: false
description: Use when a product's screens are to be designed before they are built, a new product whose plan is written, or an ask to draw, prototype or redesign its screens. From the plan to one clickable prototype of every screen in its final look, grounded in the screens of shipped products, made from one set of parts that the build then uses. Not for building the product, and not for one small visual fix on a product that exists (that is sz:taste).
---

# Design: every screen in its final look, before anything is built

A product that does not look like one never gets a user, and a look judged after two hours of building is judged too late. A whole product built first and shown after was called "an old flash game". One hand drawing eighteen screens into one file from one set of parts, in twelve minutes, read as an app. So the screens are drawn first, all of them, by one designer, and the owner's eye decides on the prototype. What is built afterwards is held to it.

It has to be quick to be worth doing first. Four designers given this stage each had all twenty-five screens drawn within half an hour and then spent the rest of fifty minutes drawing every state of every screen and measuring them one command at a time, and none finished. What is below is cut to what the owner needs to see to decide.

You are that designer. You draw; you do not build the product and you do not rewrite the plan.

## What you are given, and what you make

Given: the plan, as `.sz/plan/frame.md` and one file a screen under `.sz/plan/screens/` (`references/handoff.md` says what each holds). If `.sz/plan/screens/DONE` is not there, planning is still writing: draw the screens that are there in their order, then wait for the next (`until [ -e .sz/plan/screens/DONE ] || [ "$(ls .sz/plan/screens | wc -l)" -gt <how many you have> ]; do sleep 5; done`). If nothing new has come for twenty minutes, planning has failed: stop waiting, and say in what you return which screens of the frame never came.

You make, under `.sz/design/`:

- `refs.md`: the reference board (step 1), unless it is already there.
- `direction.md`: the idea, the fixed table, the tokens and parts, and what the builder needs (steps 2, 3 and 7).
- `prototype.html`: every screen of the plan in its final look, in each of its states, pressed through along the plan's flows. One file, with `assets/` beside it for pictures.
- `shots/`: a picture of each screen at phone size, taken at the end.

No other document. The plan is the specification; do not write another.

## A game

Where the plan has `.sz/plan/game.md`, the product is a game, and what its owner decides on is the play scene, played. Read that page and `sz:game` first. The steps below hold, with these differences.

- **The play scene first, and it runs.** One whole loop with the page's real rules: the player decides, it resolves, something is gained, the next round begins, and the choice the depth comes from is in it (two things that change each other, picked from three). Built as `sz:game` says: `window.__game.state()`, a seed, one clock. A scene that looks finished and cannot be played shows nothing about a game; where the two compete for your time, the rules come first. Then the other states of the plan as screens, of the same parts.
- **In the look the game will have, at the size it is played at.** The frame's first section says `플레이: desktop` or `phone`. A game on a computer is drawn for a wide window and measured with `--size desktop`; it is not also drawn for a phone, and each screen is shown alone at its address at that width (step 5 says a phone's width: for a game it is the game's). A game does not scroll. How tall the figures stand against the screen is read off the reference's frames (below), not chosen: one owner asked for figures half as tall as Dungeon Fighter's ("스프라이트 너무 작음"), and the same day another prototype drew figures at a fifth to a quarter of the screen's height for "산나비 스타일", whose player stands about 9% of it.
- **References are watched as play, frame by frame.** A still from a store page shows a palette, and nothing of how a game moves, how tall its figures stand against the screen, or how much of the screen is its own words. (2026-12-01: given "산나비 스타일", a designer looked at five store stills of 600 by 338 and drew a harbour at sunset, its figures a fifth to a quarter of the screen tall, with an app's bar over it. The owner: "실제 게임 레퍼런스를 프레임단위로 확인해보는게 필요하겠어요".) For the primary reference and one more game of the same kind:
  - `sz-eyes film steam:<app id>` keeps the store's first film with every frame measured, and draws a sheet of the whole film (`overview.png`). It lists the game's other films; a trailer is edited and has title cards, so where the first is not play, take the one that is (`steam:<id>#<n>`).
  - From that sheet, choose three moments inside play: the field at rest with what is always on screen, the core action (a hit, a choice resolving), and a reward or a turn of luck. `sz-eyes film steam:<id>[#<n>] --at <seconds>` cuts each into frames in order, each frame with its number, its time, how much changed and how far the picture moved, over a line every tenth of its width and height.
  - Measure on those frames, and write under each reference in `refs.md`, with the sheet's path: how tall the player's figure stands as a share of the screen's height; how much of the screen the game's words and controls take, and where; the brightness and colour of play (the figures the command prints); the core action's beats in frames (wind-up, impact, any hold or drop in movement, the shake in px, the frames of a flash, recovery); and what moves when nothing is pressed.
  - File each sheet into the house library: `sz-eyes refs add --file <sheet> --kind "<kind of game> <moment> (프레임)" --link "https://store.steampowered.com/app/<id>/#film-<n>-<seconds>s" …`. Each moment gets an address of its own: the library keeps an address once, and a second sheet under the store page's bare address replaces the notes of the first instead of being kept (2026-12-01, five sheets were lost that way and put back). The next game has them without fetching the film again: the library held three kinds of them that day (게임 트레일러 한눈에, 게임 타격과 큰 동작, 오토배틀러 전투와 상점, each with (프레임)).
  - The board's kinds are moments of play (the field at rest, the core action, the choice between rounds, the result). A game the owner named is the primary reference. Its measured figures are the frame the direction is set in, and the direction says where it departs from them and why. It also says what the owner wants to feel: find which one thing that is and produce it from this game's own rule. What is measured on its frames is taken as values, and this is where a game parts from step 2's rule that a value never comes from the reference: how tall its figures stand, how much of its screen is not the field, how dark and how coloured its play is, and how many frames each beat of an action lasts are what a style is made of. What is not taken is its machine: its device (reels, a chain arm), the particular arrangement of one of its screens (reels beside the battle), its characters, and the sequence its beats come in (a near miss, then a jackpot). A scene rebuilt from a named game's reels and jackpot was answered with "이건 그냥 카피잖아..".
- **The screen is the field.** No app bar, no page title, no panel of cards under the scene: a game is not an app with a picture in it. What is read sits where the reference's frames put it, at about the share of the screen they give it, drawn in the game's own material. (2026-12-01: that prototype gave 37% of its screen's height to a bar with a logo and a panel of three cards. In SANABI's play frames, almost nothing on screen is not the field.)
- **Its colours are the scene's own.** No row of themes and no main-button colour to press, and the rule about a white or grey default background is not asked of a game. `direction.md` keeps its table; the rows 볼거리 and 눌렀을 때와 쉴 때 are filled from the page's 손맛, each value written as a starting value the owner will tune. The handbook's rules about type and text hold for what is read (the figures always on screen, menus, results); the field is the game's, and its brightness and colour are set against the reference's measured ones.
- **Measured as a game.** The sweep takes the game's size and is told it is one: `sz-eyes web sweep "file://$PWD/.sz/design/prototype.html" --from .sz/design/screens.txt --size <desktop|phone> --out .sz/design/shots --prototype --theme-by game`. Then play the loop once with the time held, and keep the three pictures a stranger would see: `sz-eyes web do "<the play scene's address>" --size <size> --clock --step "read:seeded=window.__game.seed(1)" --step "read:start=window.__game.state()" --step "shot:at-0" --step "<the first decision>" --step "run:1500" --step "shot:at-1500" --step "run:1500" --step "shot:at-3000" --step "expect:<what the play scene's file says the loop must have changed>" --out .sz/design/shots`. A loop that does not reach its `expect:` is a prototype that cannot be played: mend it before the owner meets it. Whoever measures after you plays the same loop and asks for the same change.
  Then film the core action as the reference's was cut, in a walk of its own so that the timings above stay as they are: `sz-eyes web do "<the play scene's address>" --size <size> --clock --step "read:seeded=window.__game.seed(1)" --step "<the first decision>" --step "film:core=1000" --out .sz/design/shots` (a second of the page's time, 60 frames, CSS animations moved with it; its sheet is the first 24 frames, as a moment of a film is cut). Set that sheet beside the reference's sheet of the same moment. Write in `direction.md`, under 레퍼런스와 프레임으로 견준 것, each difference as two figures: how tall the figures stand, how much of the screen is not the field, brightness and colour, frames for each beat of the action, and how much the field changes at rest. Mend the three largest, film again, and keep both sheets where the owner will see them: their paths go in `direction.md`.

## 1. Look at how shipped products do these screens

If `.sz/design/refs.md` is there, read it and open every picture it names, then go to step 2.

Otherwise make it. From the frame, name the three to five kinds of screen this product stands on: the screen of its one thing, the screen a person opens every day, the first run, the moment something is won or finished.

**The house library first.** The owner keeps what earlier work pulled: `sz-eyes refs kinds` lists the kinds of screen it holds, `sz-eyes refs kind "<kind>"` gives that kind's page (what its references teach) and its pictures. Where a kind is there with three or more references, use them and search for nothing more.

For a kind it does not hold, look at eight to twelve screens of shipped products of the same kind. With Refero connected (`mcp__refero__*`): `refero_search_screens` (`platform` `ios` for a phone app, `web` for a web product; search by what is literally on the screen), `refero_get_screen` for a screen's details and `refero_get_screen_image` to look at it; `refero_search_styles` first when the question is the look as a whole (palette, type, feel), `refero_get_similar_screens` once one screen is right. Refero and Mobbin are used together where both are connected: the primary reference is chosen from the two, and a kept screen from Refero goes into the library like any other (its Refero screen id stands in `--link` when it has no address; `--image` is the image `refero_get_screen_image` gave). The rules below hold for both: a query carries only generic words, and Korean products are preferred where the product's people are Korean. With Mobbin connected: `search_screens` (a phone app searches `ios`), one kind of screen a query; load the `mobbin:search` skill first and follow its rules. Search by the kind of screen and the kind of app. Naming one app often returns nothing: do it only as a second try, and check `app_name` on what comes back. Where the product's people are Korean, look for Korean products among the results and prefer them as the primary reference. A query carries only generic words: never the owner's product name, texts or data.

Look at the pictures themselves, not their labels. Keep five to eight in all. **Every picture you keep goes into the house library**, so that the next product has it without searching: write what you see in it to a file, then `sz-eyes refs add --kind "<kind>" --product "<product>" --what "<which screen>" --link <its mobbin_url> --image <its image_url> --notes <that file> --platform ios --lang <its language>`, and when a kind has gained references, rewrite its page from all of them (`sz-eyes refs kind "<kind>" --write <file>`): what they share, what only one does, what would not travel. Use the kind names the library already has. A reference kept wrongly (a line that overstates the screen, the wrong picture, the wrong kind) is put right with `sz-eyes refs edit <id> …` or taken out with `sz-eyes refs remove <id>`, never by editing the library's files: other agents are writing them at the same moment. The library is the owner's own, on this machine: other products' screens, to look at, never copied into the product and never committed.

`refs.md`, for each kept screen: the product and its link, the picture's path in the library (`sz-eyes refs find` prints it), and what you see: what the eye lands on first, what is largest and how much larger than the body, where the main action sits, how a state is shown, how much of the screen is colour and where it sits, what makes it feel alive, and one thing that would not fit this product. Then **the three things these screens share**, and **one primary reference**: the single product whose way of doing it this product follows. One direction has one primary reference. References are never averaged; where two disagree, the primary one wins.

With no reference tool connected (neither Mobbin nor Refero answers a search): if the owner is in this conversation, ask them once before searching, "Mobbin과 Refero가 연결되어 있지 않습니다. 연결하시겠어요?", and go on with what they choose; an agent of a run cannot ask, and the session that started the run asked before it began. Then the library is the source. Where it has nothing for a kind, write that in `refs.md`, go on without, and say when you return which reference tools answered and which did not.

## 2. Decide the direction before drawing a screen

Write the top of `direction.md`:

```
아이디어: <one sentence from this product's subject: what a person remembers after seeing it>
첫 화면: <what is on it, what is largest, what a person can do at once>

| | 레퍼런스에서 본 것 | 원리, 그리고 그것이 통하는 이유 | 여기: 우리 값과 그 출처 |
|---|---|---|---|
| 뼈대 | | | |
| 글자 | | | |
| 색 — 바탕과 글자 | | | |
| 색 — 포인트 | | | |
| 면과 모서리 | | | |
| 볼거리 | | | |
| 눌렀을 때와 쉴 때 | | | |

지킬 원리 (3–5):
버릴 기본값: <이 제품이 빠질 기본 골격, 이름으로>
비워 둔 것과 정한 것: <brief가 비워 둔 배치마다 어디에 두었는지, 이유 한 줄>
빌더에게 넘긴 것: <아직 정하지 않은 입력·구현 세목마다 빌더가 지켜야 할 제약 한 줄>
주인이 고른 테마: 아직 없음 (내가 고른 것: <name>)
가져오지 않는 것: <the reference's name, words, logo, pictures, icons, its signature move>
```

The right-hand column never repeats a number from the left: a principle is taken, a value is not. A size, a ratio, the brand colour, a duration comes from this product's own subject. If a value could only have come from the reference, that row is copied: redo it. The background and the text colour are the one exception, and they are plain. The default theme's background is white or a neutral grey with no hue of its own (chroma under 0.005), and dark where the primary reference's screens are dark; its text is near black, or near white on dark. A tinted background is never the default, also where the primary reference has one: that tint is the reference's own character, which is not taken, and a tint chosen in its place is a colour nobody asked for. White is a fine background, and the row 바탕과 글자 says which screen of the reference it was read from. "볼거리" is what there is to look at on the first screen and where in this product's subject it comes from (its own data drawn, its own things, a real picture of its subject). A screen with nothing to look at is flat, and a picture that could sit on any product is not the cure.

The brief's boundary also holds in the drawing. “이게 빠지면 다른 제품이 되는가?” Keep that spine or signature effect. “빌더가 이걸 완전히 다르게 정해도 같은 제품인가?” Keep the constraint and decide only the visual part here. The builder decides the input and implementation.

Then draw the product's key screen twice, from two different ideas (two ideas, not two colourings of one). Choose one and say why in two lines. The other stays in the prototype's first section for the owner to see.

Read `sz:taste` and the handbook for this kind of product, whole (`handbook-phone.md` or `handbook-web.md` under that skill's `references/`). Its rules about type, text, the hand and pictures hold. Its numbers for how a screen is composed are defaults: where the primary reference and this product's subject call for something else, follow them and list each departure in `direction.md` under 핸드북과 다른 곳, with the reason.

## 3. Parts before screens

At the top of `prototype.html`, once: the tokens as CSS custom properties (colour by role, the type scale with what each size is for, radii, spacing), then the parts as classes: the app bar, the tab bar, the buttons, the card, the row, the avatar, the badge, the field, the sheet, the toast, the empty state, and whatever this product has of its own (a score, a versus block). Every screen is composed from these. Nothing on a screen is styled by itself except where it sits. When a screen needs something new, it becomes a part and every earlier screen that should have had it gets it.

One hand, one file, one set of parts is what makes eighteen screens read as one product. Do not hand screens out to other agents.

**A theme, not a colour, and the owner picks it by pressing.** A product's palette is three decisions (the background,
the text colour, the brand) and everything else follows by role: the background (`--bg-bg`), surfaces (`--bg-surface`,
`--bg-sunken`, `--border-border`), text (`--text-fg`, `--text-fg-muted`), the brand (`--bg-brand`,
`--text-on-brand`, `--text-accent`, `--bg-brand-soft`), the second colour and the states (handbook C1). Declare all
of them once at the root and derive what follows with `color-mix` / `oklch(from …)` with a fallback, so that a theme
sets them together. No screen carries a colour as a literal value: a literal does not follow the switch.

Beside the tokens in the parts gallery, and as a strip at the top of the overview, put three or four **themes**.
Show yours first, then two or three others that keep the product's meanings apart, a dark one among them where
somebody uses it at night. A tinted background may be one of these others, for the owner to press, and never yours. Each has a name and shows its background, text and brand values. A press
sets the theme on the root element (a `data-theme` attribute with one rule per theme, or three custom properties).
Every screen follows. Save the choice across screens and reloads (`localStorage` inside try/catch: a file opened
from disk may refuse it). Update the address with `?t=<name>`, preserving the screen's hash. On opening, take a
known theme from the address first, then the saved choice, then the designer's default. A fresh browser opening
that address must show the same background, text colour and brand. Text has to be readable and state and service colours distinct
in every theme; say in `direction.md` which candidates were left out and why.

**The main button's colour is the owner's to pick, on the same row.** After the themes, the strip has one more control,
"주 버튼 색": three to five swatches you chose from this product's material (each a colour that keeps its meaning apart
from the state colours), then one `<input type="color">` for any colour at all. Pressing sets `--bg-brand` on the root
at once, in the light reading and the dark one alike (one value, not one per theme; a theme that gives the dark
reading its own brand value is overridden by the pick), and every derived token follows it (`--bg-brand-soft`,
`--text-accent`, hover and pressed, the focus ring, all by `color-mix` from `--bg-brand`, never a literal).
`--text-on-brand` is set from the picked colour's luminance: compute the WCAG relative luminance of the colour and take
white or black, whichever has the larger contrast ratio against it; a mid colour where both fall under 4.5 takes the
better one and the button keeps a border of `--text-on-brand` at the edge. A brand close to the background's own value
(a near-black button on the night theme, a near-white one on the light) gets a hairline border so that it does not
vanish. Keep the pick like the theme: `localStorage` in try/catch, and `&b=<hex without #>` in the address beside `?t=`,
read first on opening, so that a fresh browser opening that address shows the same button; choosing a theme clears the
pick, choosing a colour leaves the theme. The measurement (step 6) is run once with the owner's colour when given and
otherwise with the default. The product is built in the picked colour: when the owner approves the drawing, the line
`주인이 고른 테마` also carries it (`— 주 버튼 색 #<hex>`), and the builder's `--bg-brand` is that value.

The switch is for choosing in the prototype. The product is
built in the chosen theme. Keep the name from the address when the owner approves the drawing: after its screens
hold in that theme, the line becomes `주인이 고른 테마: <name> — <file:///…/prototype.html?t=<name>>`. Until
they pick one, including a run they let go on without judging the drawing, keep `아직 없음 (내가 고른 것: <name>)`.

**The product's mark is drawn here, and made later.** In the prototype the mark in the app bar and on the first screen is the product's own object, drawn in two or three shapes as inline SVG in the brand token, so that it follows the theme; never an icon-set glyph on a tile. The app icon as a picture is made after the first pass stands, in the colour the owner chose (handbook I8): do not make it here, and say under 빌더에게 that the mark stands in for it until then. (An icon made during the design stayed lime when the owner pressed another colour.)

Hangul is set in Pretendard, SUIT or SUITE (the handbook says which and when), linked from a CDN with a system fallback. Icons come from one set, as inline SVG.

## 4. Every screen, as it will be

In the plan's order, each screen once, in the state a person most often sees it. A further state is drawn only where the screen is laid out differently in it: nothing there yet, something failed, the one moment the plan marks as a scene. A state that changes a word, a badge or a number is not drawn: it is one line in that screen's note in the overview ("마지막 날: 남은 날 자리에 '오늘 끝나요'"). Twenty-five screens are about thirty-five drawings, not a hundred and fifty. In its final look: no grey box, no placeholder circle, no "image here". A person is a face, drawn or a photograph; a picture is a picture. A scene or a photograph is a real image, never drawn as SVG; SVG is for icons, objects, drawn faces and data.

**Pictures come from the owner's stock first.** `sz-eyes image find --kind face` (or `food`, `object`, `place`, or words) lists what has been made before; `sz-eyes image use <id> --name <name>` copies one into `.sz/design/assets/`. Faces above all are taken from the stock, never made again for each product. Only when the stock has nothing that fits is a picture made: `sz-eyes image make --kind <kind> --what "<what is in it>" --prompt "…" --name <name> [--size WxH]`, which runs on the owner's subscription, takes one to three minutes, and keeps a copy in the stock. Start it in the background the moment the direction is written and go on drawing; place the picture when it is there. Never make a picture with a tool that bills for each image. How many is the handbook's rule (what the fixtures need, one large picture a working screen at most). When no picture can be had, the place takes the product's own object or data, and the picture that belongs there is named when you return. A picture of the stock described wrongly or filed under the wrong kind is put right with `sz-eyes image edit <id> …`, and one that should not be there is taken out with `sz-eyes image remove <id>`.

The words are the plan's and the product's own: a sentence a person would say, a button that names its outcome ("결과 보기", not "확인"), 해요체 throughout, the number near the front of the sentence. No slogan for a title, no line that explains the screen, nothing the plan does not give (no invented reviews, counts or names of companies).

A phone app is drawn at 402 by 874 (a current phone's whole screen, and the size `sz-eyes` measures a phone at) with its status bar and home indicator, the tab bar on every screen a person lands on. A web product is one responsive page a screen: the same markup at 1280 and at 402, with real breakpoints, never two drawings.

**At their limits.** What a person typed and a figure that grows are shown by parts (a row, a versus block, a card), and a part that holds at its limits holds on every screen made from it. So the limits are drawn where they are cheap: the parts gallery shows each such part once more with the longest values the plan allows (the longest name, the longest sentence, the largest figure, two long things side by side), and the key screen is drawn once more whole at its limits. Those drawings are measured with the rest.

## 5. Make it pressable

The file opens on an overview: every screen as a sheet, grouped by the plan's sections, the two versions of the key screen first. Any screen opens large and works: the main action goes to the screen the plan's flow names, back goes back, the tabs switch, a sheet opens and closes. Each screen has its id as an address (`prototype.html#HM-01`), and at a phone's width that address shows the screen alone, full width, as the app would be on a phone, so that it can be looked at on a real phone and measured. An address the file has no screen for shows the overview, as no address at all does: that is how whoever measures tells a screen you left out from one that is there (a file that shows its first screen there has that screen taken for one left out).

What is pressed answers at once and settles in 150 to 300ms; on the screen of the product's one thing, one thing is alive at rest where the subject has one (a search that pulses, a figure that ticks). Plain CSS and a few lines of script: no library, no build step, nothing fetched but the font.

## 6. Measure once, then look

Do not trust that it holds, and do not measure a screen at a time. One command opens one browser and measures every screen. Use the theme named in `direction.md`: the owner's choice
when given, otherwise the designer's own. Set `theme` to that theme's URL-encoded name in the command below.

```
ls .sz/plan/screens | sed -n 's/^[0-9]*-\(.*\)\.md$/#\1/p' > .sz/design/screens.txt     # one "#<id>" a line; add a line for each drawing at its limits
sz-eyes web sweep "file://$PWD/.sz/design/prototype.html?t=$theme" --from .sz/design/screens.txt --size phone --out .sz/design/shots --prototype
```

The sweep prints, for each screen, either that it holds or what it found (text cut off, a page that scrolls sideways, something to press under 44px, text that cannot be read), and saves a picture of each. Told that the file is a prototype, it also says which screens are not shown alone at their address (one that shows the overview is a screen you have not drawn; one that is the same picture as another is a state you have not drawn), and it measures the background of your default theme in a browser given no `?t=`: where that has a hue of its own it says so on one screen, and the mend is in the theme, not on that screen. Whoever measures after you runs the same sweep. Fix everything it reports in one pass, cause by cause: a name cut off in one row is cut off in every row made from that part, so mend the part. Run it once more. A third run means a part is wrong, not a screen. If the session's command sandbox stops the browser, run that command outside it.

Take the key screen's picture in each theme (`…prototype.html?t=<name>#<id>`), saved under its own theme name outside the canonical screen pictures, and read them side by side: is the screen recognisably this product in each (its own object, data or picture on it), and is every text readable?

Then walk the plan's main flow once by pressing, from its first screen to its last: `sz-eyes web do "file://$PWD/.sz/design/prototype.html?t=$theme#<first id>" --size phone --step "tap:<the words on what is pressed>" --step "read:at=location.hash" --step "tap:…" …`. A step presses and reads only what is shown, as a person does, so the same words on another screen of the file do not confuse it; a step that stops says why (words "found only where nothing is shown" mean the press before it did not lead where the plan says). A flow that cannot be walked is a prototype that is not pressable: mend it before the owner meets it.

Then open the pictures of the key screen and of the three or four screens a person sees most, beside the primary reference. Two questions: is each principle really kept in what was measured (is the contrast between the figure and the body really large, does the main action really stand alone), and is this different enough from the reference (not its colours, not its face, not its signature move)? Write the three largest gaps and fix them. Once.

## 7. Hand over

Finish `direction.md` with **빌더에게**. Give the chosen theme's name from `주인이 고른 테마` (use the designer's measured theme name while the owner's choice is pending), the theme block as it stands (background, text colour, brand, and what follows from them), the remaining tokens, the list of parts with what each is for, and for each screen the parts it is made of and its address in the prototype. On a web product the prototype's markup and CSS are meant to be carried into the build as they are; on a phone app the tokens, the parts and each screen's order are carried and the code is written again.

Return: where the files are, the idea in its one sentence, the primary reference, how many screens and states were drawn, what the last measurement reported, what departs from the handbook, and what you could not do (no reference tool, no image tool, a screen of the plan you could not draw and why).
