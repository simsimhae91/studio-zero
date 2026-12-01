---
name: evolve
description: Use only when the owner asks for it, by the command /sz:evolve or in words that ask for exactly this: to take new research on a domain into the harness's rules for that domain ("게임 기획 지침 반영해 줘", "이 리서치 sz에 넣자", "도메인 지침 업그레이드해 줘"). A run that came out shallow, or a wish for a better product, starts nothing. Refuses to begin without a run or the owner's words that show a rule missing, uses an agentic-coding source only inside the ninety days before the day it runs, cuts what it takes with five filters, and leaves a dated record of what it took, dropped and could not show.
---

# Evolve: a domain's rules, changed only where a run showed one missing

On 2026-12-01 the owner's game run (`game-dots`) came out as a frame and four screens holding one rule. The owner brought a guideline for planning games. It was read against that run. Its substance went into `sz:game`, and five of its forms were changed: a planner's self-audit, absolute bans, a genre tier list, a fixed list of what agents cannot build, and a schema in the plan. The screens planner was then run twice on the owner's own words, before and after. Before, it wrote no builds, no counts and no balance targets. After, it wrote eight sections with three builds, 36 counted items and figures for a thousand runs. Every step was taken by hand. What was taken, changed and dropped stood in one decision record and one branch's diff. The next domain could not walk the same way again. This skill is that way, written down.

## When it runs, and when it does not

It runs when the owner asks for it, and only then. It writes no product code and starts no build: the next build is what shows whether the rules it took are right.

**A rule is taken only after a run showed it missing.** No failure record, no evolve.

A suspicion is not a failure. "It might be shallow" is not a failure; the run that came out shallow is, and the record names it: a folder under `docs/runs/`, a contract id under `.sz/contracts/`, or the owner's words with the day they said them.

When the owner says a run came out shallow, that is a failure record and not a request: answer what they asked, say in one line that `/sz:evolve <domain>` is what takes it into the harness, and start nothing.

The harness's rules are changed in the repository that holds `plugin/`: started in a product's folder, say which repository holds it and that the change is made there, and change nothing in the product.

In Codex it starts with `$sz:evolve`. When nothing names a failure, ask the owner once which run or which words of theirs it rests on, as a choice they can answer with a number, and stop until they answer.

## 1. The failure record, before anything else

Read the run before the research. That means its folder, the product's `.sz/` (plan, design, contracts, `owner.md`), and the session that made it: Claude Code's under `~/.claude/projects/`, Codex's under `~/.codex/sessions/<year>/<month>/<day>/`. Find which of the harness's files it read, and from which copy. Write down what was missing, in the run's own terms. "The plan had one rule and no builds" is a failure. "It felt thin" is the owner's word for it, not the measure. Quote the owner's words as they stand, with the day. A sentence somebody else wrote for them is said to be that, with where it was found. The failure decides what the research is for, and the research does not decide what the failure was.

## 2. The day it runs, and the ninety days before it

The day it runs is written at the top of the record, and the window is that day minus ninety days, both dates written out.

A harness principle — a statement about how agents are run, prompted, checked or measured — is used only when the page it comes from carries a date inside that window.

An older page is not a reason. Where a page inside the window says the same thing, quote that one. Where a run in this repository re-verified the older page, write both days and the run as `2026-03-24 (재확인 2026-11-30 docs/runs/<the run>/)`, and the window is read from the second.

The owner's own words are not a page and have no window: what they saw and asked for is ground of its own, quoted with its day.

Not finding a page inside the window is a finding: the record says so under what could not be shown, and the rule it would have carried waits for the next run.

The date is the one the page gives itself (published, or last revised), read on the page you opened, never the date a search result showed. A page that did not open is not a source. The domain's own material (a guideline, a study of games, a law) is not held to the window. Its age is written, and a source with no date says so.

## 3. The five filters

| # | Filter | What it does | 2026-12-01, game |
|---|---|---|---|
| 1 | A rule is shown by someone else | Every rule taken gets a check that is not its writer's: `sz-eyes`, a test, a verifier, the owner's eye. A list the author audits themselves is not a check | The guideline's "one NO and it is rejected" became a check per part: the page by `sz-eyes game page`, a rule by a flow with time held, balance by the game's `sim`, the pool by a test that reads the tables, fun by the owner |
| 2 | Implementation is dropped | Schemas, library choices, event plumbing, field names, a fixed order of micro-steps: left out. What stays is the output contract, the tables, and the measure | The JSON schema and the M1/M2/M3 order were dropped; the content tables and the targets for a thousand runs stayed |
| 3 | No absolute ban without a date | "never", "forbidden" and "agents cannot" are rewritten with their reason and day, with a way out ("none, and why"), or as what could not be shown on this machine, with the day | "No netcode, no 3D" became the record of 2026-11-24, when a four-player 3D game was built in a day and shown as far as this Mac reaches |
| 4 | The window, and this repository's own runs | Harness principles only from inside the window. What `docs/runs/` measured is set against them, and where the two differ, the measurement wins | The 2026-03-24 post behind "a writer who grades itself grades kindly" was 252 days old on 2026-12-01. The rule stands on the owner's run and this repository's measurements, and the post is context with its day |
| 5 | Nothing else moves | Only the domain's files and the domain's own block of a prompt change. Other products' prompts, logs and results stay as they were, and that is counted by a comparison | Six runs of products that are not games, 48 prompts, 0 differences (`docs/runs/2026-12-01-game-plan/same.mjs`) |

A filter is not a preference: what does not pass it is written under what was rejected, with the reason, so the next run does not try it again.

**Nothing is added that a later run cannot tell helped.** Each rule taken names the failure it covers and the check that will fail if it stops being met; the next evolve removes a rule that no failure has exercised. (2026-10-26, Treude and Baltes: in the seven evaluations where sessions without a change met the problem it targeted, two changes eliminated the targeted action, one reduced it, four showed no reduction, and some changes added work on unrelated issues.)

## 4. What it changes

A domain's rules go where that domain is read: its skill, and its page when the failure was a plan with a part missing. The planner's prompt changes only inside the block read when that domain is the one being built.

| Where | What is added | When |
|---|---|---|
| the domain's skill | rules, each with the check that shows it | always |
| a page written before anything is built | fixed sections, and a command that says whether the page is whole | when the failure was a plan with a part missing (games, 2026-12-01) |
| `plugin/workflows/build.js` | lines read only when that domain is being built | when whoever plans must know something before planning |
| `plugin/hooks/route.mjs` | one entry in the list of stages | when the owner starts it by a command |
| `plugin/README.md` | a row in the table of commands and one in the table of what to say | when the owner starts it by a command |
| `packages/eyes` | one checking command and its tests | when the domain has a page whose wholeness has to be seen |

Never added here: a dependency, a hook on every request, a build step that waits for an evolve, a rule the harness cannot measure, a section the owner did not ask for.

The work is done on a branch of its own, in a worktree, and committed in small pieces.

## 5. What shows it

What other products' prompts, logs and results were before is what they are after: the run compares them and counts the differences, and a difference outside the domain's own block is not explained away.

1. `sz-eyes evolve check <record>` says the record is whole.
2. It refuses four records broken on purpose: one with no failure record, one with a harness source outside the window, one with an empty section, and one with a section moved.
3. A comparison counts that prompts outside the domain are unchanged: `docs/runs/2026-12-01-game-plan/same.mjs <build.js before> <build.js after>`.
4. The type check and the whole test suite pass. Run the suite outside the command sandbox.
5. Where the change reaches what a planner or designer writes, that stage is run twice on the owner's own words, before and after, and the two outputs are set side by side with figures (`docs/runs/2026-12-01-game-plan/` shows how). Where it changes only this procedure, one new session is given the same request in a throwaway worktree. Its transcript shows whether it stopped on the failure record, applied the five filters, and wrote and checked the record.
6. The owner reads the record. The next run of the domain is the measure: if it comes out shallow again, that run is the next failure record.

Each line says whether it was done in this evolve or is left for the next run.

## 6. What stays the owner's

The domain itself stays the owner's: whether a game is worth another run, whether a report reads well, whether the thing is worth paying for. A rule that forbids something the harness can now do is not taken without their word.

It stops before merging, before pushing anything over what was asked, and before touching the owner's Codex copy: the branch and the record are what they look at.

## 7. A domain the harness has no skill for

A domain the harness has no skill for gets a folder, not a paragraph: `plugin/skills/<domain>/SKILL.md` with `user-invocable: false` unless the owner starts it by a command, and one page beside it for the detail.

Its first rules are the ones the failure showed missing, and nothing the research offers beside them. Where the domain's products are seen with a tool the eyes do not have, that tool is the first thing it needs. Without it no rule can be shown.

## The record

One page, `docs/decisions/<day>-<domain>.md`, in the form `record.md` beside this file gives: nine sections, these headings, in this order. Measurements go under `docs/runs/<day>-<domain>/`. Run `sz-eyes evolve check <the record>` until it says the record is whole. It checks the sections, the day and the window, that a run or the owner's words stand behind it (a path it names must be there), and that no harness source is older than the window. It does not judge whether a rule is right. That is shown by the checks the record names, and by the next run.
