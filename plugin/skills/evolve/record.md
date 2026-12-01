# The record of an evolve

One page, `docs/decisions/<day>-<domain>.md`, written in the owner's language. Nine sections, these headings, in this order. A section may say there is none of it, with the reason ("없다: 이 도메인에는 페이지가 없다"); it is never left out. `sz-eyes evolve check <the page>` says what is missing.

```markdown
# <day> <domain>: <what changed, in one sentence>

## 실패 기록
## 오늘과 창
## 자료
## 채택
## 기각
## 덜어낸 것
## 대상 아닌 것
## 미검증
## 바꾼 파일
```

**`## 실패 기록`** What showed a rule missing, at least one of three. A run's folder in this repository, `docs/runs/<day>-<name>/`. A product's contract, `.sz/contracts/<id>` (write the whole path when the product is not this repository). Or the owner's words, `주인: "<as they said them>" (<the day>)`. A path must be there. "얕은 것 같다", "좋아질 것 같다" and "다른 데서 이렇게 한다더라" are none of the three. Words somebody else wrote in the owner's place are not theirs: say whose they are and where they were found. Then, in a few lines, what the run lacked, in its own terms.

**`## 오늘과 창`** Two lines, both dates written out. Do not write "about three months":

```
- 오늘: 2026-12-01
- 창: 2026-09-02 ~ 2026-12-01 (90일)
```

**`## 자료`** A table of the sources the decisions rest on, and only those:

| # | 종류 | 자료 | 날짜 | 링크 | 무엇에 쓰는가 |
|---|---|---|---|---|---|
| 1 | 하네스 | Treude, Baltes, *How Do Coding-Agent Harnesses Self-Evolve?* | 2026-10-26 | https://arxiv.org/abs/2610.34938 | 채택 3 |
| 2 | 도메인 | 주인이 준 기획 지침서 | 날짜 없음 | docs/runs/<day>-<domain>/guideline.md | 채택 1, 2 |

- `종류` is `하네스` or `도메인`. Nothing else is taken. `하네스` is a claim about how agents are run, prompted, checked or measured. `도메인` is the facts and ways of the field.
- `날짜` is the date the page gives itself: published, or last revised. It is never the date a search result showed. A harness source is used only when its latest date is inside the window. A page this repository checked again names the run beside the day: `2026-03-24 (재확인 2026-11-30 docs/runs/<the run>/)`. A recheck with no run named does not count.
- `날짜 없음` is allowed for a `도메인` source only, and that row is written under `## 미검증` as well.
- `링크` names only a page that was opened: an https address, or a path in this repository (`docs/`, `.sz/`, `plugin/`), which must be there. Material the owner pasted is kept as a file under the run's folder and linked there. An address that did not open is not written.
- `무엇에 쓰는가` says which row of `## 채택` or `## 기각` it was used for. A source used for nothing is not in the table.

**`## 채택`** A row for each rule taken, with three parts. The rule, as it now reads in the skill. What it stands on: the failure, a source by its number, or the owner's words. The check that fails if the rule stops being met: an `sz-eyes` command, a test by its name, a verifier's claim, or the owner's eye on a named picture.

**`## 기각`** What the material asked for and was not taken, with why. This is so that the next evolve does not take it in again.

**`## 덜어낸 것`** What was left out because it is the builder's to decide (schemas, libraries, field names, a fixed order of steps), or removed because no failure has exercised it, with why.

**`## 대상 아닌 것`** The comparison that shows nothing outside the domain moved: what was compared, how many, and how many differed. Also the domain files left untouched, by the command that shows it (`git diff --stat <base> -- <folders>`).

**`## 미검증`** Everything that could not be shown, and why. This covers a harness source outside the window, with its age in days. It covers a source with no date, a step stopped by a limit (an account, a machine, a sandbox) with how far it got, and each figure chosen by judgement, with the reason.

**`## 바꾼 파일`** The files changed, a line each.

## 2026-12-01, games, in this form

`docs/decisions/2026-12-01-game-design.md` was written before this form. Put into it, its failure record is `docs/runs/2026-12-01-game-plan/` and three things the owner said of the prototype that morning: "스프라이트 너무 작음", "시안이 너무 구려", "이건 그냥 카피잖아..". It took the game page's eight parts, each with its check. It rejected the 6+1 tier list of what sells, because the source counted only games that sold. It dropped the JSON schema, the M1/M2/M3 order, the planner's self-audit, the absolute bans and the list of what agents cannot build. Its one harness source, a post of 2026-03-24, falls outside the window and would be written under `## 미검증`. The rules stand on the owner's run and the measurements in `docs/runs/`.
