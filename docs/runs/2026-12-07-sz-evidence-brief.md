<!-- 주인이 2026-12-07 15:02 KST 에 Claude Code 세션(메인 체크아웃)에 붙여 넣은 지시서. 아래는 세션 기록에서 그대로 옮긴 원문이다. -->

# sz 증거·라우팅 정돈 실행 프롬프트

> 이 문서는 Claude Code 세션에 그대로 붙여 넣는 실행 지시서다. 저장소 루트에서 시작하고, Phase 0부터 4까지 순서대로 간다. 각 Phase는 `node --test "plugin/test/*.test.mjs"`가 초록인 상태로 끝나고 커밋과 그 Phase의 태그를 남긴다(한 Phase에 커밋이 여럿이어도 된다). 확인이 어긋나는 지점에서만 멈춘다. 푸시하지 않고, `main`을 건드리지 않는다.

이 문서의 기준선 수치는 2026-12-07 11:00 KST에 `simsimhae91/studio-zero`의 `origin/main` `ac6959c`(2026-12-04 22:13:48 +09:00)에서 직접 잰 값이다. 저장소가 그 뒤로 움직였으면 §1에서 새 기준선을 재고, 표의 수치와 다르면 그 차이를 보고에 적는다.

> **어디까지 읽었든 이 네 줄은 그대로다.** 컨텍스트가 압축되어 위쪽이 사라져도 이 넷은 지킨다.
> 1. `main`을 직접 고치지 않는다. 푸시·머지·PR·force-push도 하지 않는다.
> 2. 판정을 기다리는 동안 그 줄이 보는 파일을 고치지 않는다(`asked`는 이 저장소 전체 `**`를 본다).
> 3. 실패 1건을 막는 줄(`must:`)로 올리지 않는다. 막는 줄은 주인이 정한다.
> 4. `plugin/lifecycles/refs/owner.md`와 `refs/tools.md`를 고치지 않는다. 이번 작업에 그 승인이 없다.

---

## 0. 무엇을 하는 일인가

### 0.1 북극성

sz의 보증은 한 글자도 바꾸지 않고, 엔진이 조용히 거짓 기록을 남기는 자리를 먼저 막은 뒤, **다양한 분야(개발·창작·미디어·기획·배포)가 섞이는 현실에 맞게** 진입 라우팅과 증거 기준을 가장 얇게 얹는다.

보증이란 이것이다. 막는 줄마다, 만든 쪽이 아닌 누군가가, 지금 디스크에 있는 버전을 보고 참이라고 했다는 기록. 이 문장은 sz의 것이고 이번 작업에서도 그대로다.

### 0.2 설계 원칙: 새 층을 만들지 않는다

12-03 리셋의 교훈은 분명하다. 문서와 층을 쌓으면 하네스는 실패 1건마다 자라서 작업 자체를 방해한다. 그리고 `studio-zero`는 코딩 전용이 아니라 소설·세계관·컨셉아트·홍보영상·마케팅·문서·게임·제품·배포를 함께 다루며, 한 작업 안에서도 코드와 비개발 산출물이 섞일 수 있다.

그래서 **별도 플레이북 층이나 `PRINCIPLES.md`를 신설하지 않는다.** 이미 있는 3층(`SKILL.md` → `lifecycles/*.md` → `refs/*.md`)과 `agents/judge.md` 안에서 해결한다.

1. **엔진이 거짓을 적는 다섯 자리를 먼저 고친다.** (Phase 1, 3)
2. **`SKILL.md` 한 장에 11개 선반 진입 표를 둔다.** 요청의 종류(`고치기·바꾸기`, `재기`, `내놓기`, `새로 만들기`)에서 선반 11개 전부가 빠짐없이 연결된다.
3. **코드 증거 규칙은 조건부 `refs/code.md` 딱 1장으로 내린다.** 어떤 선반을 골랐든 **코드나 스크립트를 쓰거나 고치는 일이 섞여 있을 때만** 읽는다. 순수 창작·문서·미디어 작업은 코드 용어를 한 글자도 읽지 않는다.
4. **도메인 레슨런은 `refs/*-facts.md`에 쌓지 않고 3곳으로 흩어 보낸다.**
   - **기계화 가능한 반복 패턴 → 도구·코드로 흡수 (프롬프트 0줄)**: `rigged`(2026-12-04, 8/8 검증)의 `view_image` 화풍 고정 기법은 문서에 쓰지 않고 `plugin/tools/image.mjs`의 `--style-ref <경로>` 옵션으로 흡수한다.
   - **품질·검수 기준 (What) → `agents/judge.md` 3~4줄로 흡수**: 주장만 있고 실물 증거(실행 출력·원문 대조·실렌더/전수 접촉 시트 확인)가 없으면 `fail`, `--quick` 결과 외삽 금지, 하위 에이전트 차단 지적 `findings` 누락 금지.
   - **도메인 노하우·사연 (How) → 기본 로드(`refs/`)에 넣지 않고 `docs/runs/`·`sz-refs` 창고로**: `refs/game-facts.md`는 이번 작업에서 **1줄도 늘리지 않는다.**
5. **무게는 규칙이 아니라 시험(`weight.test.mjs`)이 막는다.** 사람용(`README`), 세션 읽기 전체, 그리고 **선반 1개를 켰을 때 세션이 실제로 읽는 최대 줄 수(≤ 300줄)**를 분리해 잠근다.

### 0.3 하지 않는 것 (명시적 제외)

- **`plugin/lifecycles/refs/game-facts.md`에 레슨을 추가하지 않는다.** 레슨은 도구(`sz-image --style-ref`)와 판정 기준(`judge.md`)으로 흡수하고, 도메인 노하우(`rigged`의 1장 먼저 확정·무기 분리·Godot 전환 사연 등)는 기본 로드 `refs/`가 아니라 창고(`docs/runs/`, `sz-refs`)에 둔다.
- **`plugin/playbooks/` 4장, `plugin/PRINCIPLES.md`를 만들지 않는다.** 상위 공통 문서는 추상화하면 뻔한 소리가 되고, 구체화하면 비개발 분야와 충돌한다.
- **`plugin/lifecycles/refs/codex.md`를 만들지 않는다.** 교차 판정은 주인이 꺼 둔 상태(2026-12-03)다. 켜지 않을 기능의 문서를 미리 넣지 않는다.
- **프로세스 간 해시 캐시(`.sz/files.json`)는 이번에 하지 않는다.** Phase 1.4에서 한 번의 `look()` 안 중복과 닫힌 일 비용을 없앤 뒤 맥에서 다시 재고, 1초를 넘으면 다음 일로 제안한다.
- **선반의 `must:`를 늘리지 않는다.** (`LIFECYCLE.md` 규칙 5·6·7 유지)

### 0.4 기준선 (실측)

| 항목 | 값 | 잰 명령 |
|---|---|---|
| 저장소 | `simsimhae91/studio-zero`, `origin/main` = `ac6959c` | `git log -1 --format='%h %ad %s' --date=iso` |
| 테스트 | **101 tests, pass 100, fail 0, skipped 1**, 66.3초 | `node --test "plugin/test/*.test.mjs"` (Node v24.22.3) |
| 스킵 1 | image 시험 하나. `chflags`가 필요한 macOS 전용 | 위 출력 |
| 엔진 | `plugin/engine` 995줄 (`core.mjs` 761, `cli.mjs` 234) | `wc -l plugin/engine/*.mjs` |
| 훅 | `plugin/hooks` 458줄 (gate 284, shell 51, guard-live 45, guard-paid-image 40, guard-others 38) | `wc -l plugin/hooks/*.mjs` |
| 사람용 글 | **157줄** (`README.md` 25, `plugin/README.md` 132) | 아래 §2.3 |
| 세션이 읽는 글 | **1,003줄** (`SKILL.md` 44, `judge.md` 42, `LIFECYCLE.md` 101, 선반 11개 540, `refs` 9개 276) | 아래 §2.3 |
| 절차 선반 | 11개, 35~67줄 | `wc -l plugin/lifecycles/*.md` |

---

## 1. 시작 전 확인

저장소 루트에서 돈다.

```sh
git rev-parse --is-inside-work-tree
git remote get-url origin
git log -1 --format='%h %ad %s' --date=iso
git status --porcelain
node --version
git branch --list refactor/sz-evidence
git tag -l 'sz-phase*'
```

기대값과 어긋날 때의 처리:

- 작업 트리이고 `origin`이 `github.com/simsimhae91/studio-zero`다.
- `git status --porcelain`이 **비어 있다.** 비어 있지 않으면 stash하지 말고, 무엇이 있는지 그대로 적고 멈춘다.
- `HEAD`가 `ac6959c`가 아니면 `git fetch origin` 뒤 `git log origin/main -1`을 확인한다. 그래도 다르면 새 기준선에서 §0.4를 다시 재고, 차이를 보고에 적은 뒤 계속한다.
- Node 22 이상이다(`fs.globSync` 사용).
- `refactor/sz-evidence` 브랜치와 `sz-phase*` 태그가 **없다.** 있으면 지우지 말고 멈춘다.

```sh
git switch -c refactor/sz-evidence
git rev-parse HEAD
gitdir=$(git rev-parse --git-dir); git rev-parse main > "$gitdir/sz-evidence-main-before"
node --test "plugin/test/*.test.mjs" 2>&1 | tail -8
```

`npm test`는 `package.json`의 `scripts.test`에 `node --test "plugin/test/*.test.mjs"`로 정의돼 있다. 이 문서는 출력 줄이 일정한 `node --test "plugin/test/*.test.mjs"`로 통일해 적는다.

마지막 줄이 `pass 100`, `fail 0`이어야 한다. 다르면 이 기계 환경 차이이므로 그 수치를 기준선으로 삼아 보고에 적는다. `sz`가 PATH에 없으면 모든 `sz`를 `PATH="$PWD/plugin/bin:$PATH" sz`로 바꿔 읽는다.

---

## 2. 변경 범위와 무게 상한

### 2.1 고치는 곳 (엔진·훅 버그 5건)

| # | 자리 | 지금 벌어지는 일 | 잰 값 |
|---|---|---|---|
| 1 | `plugin/engine/cli.mjs:102` (`run()`의 `hash: line.hash`) | `check` 명령이 자기가 보는 파일을 쓰면, 통과가 적히는 순간 "이전 버전에서 봄"이 되어 `sz gate`가 영원히 명령을 다시 돌린다 | `out/app-<밀리초>.txt`를 쓰는 절차에서 gate 2번, 2번 다 `이전 버전에서 봄`, 명령 2번 실행, exit 1 (12-07) |
| 2 | `plugin/hooks/gate.mjs:97` (`record.handed ?? last_assistant_message ?? record.said`) | 판정자가 훅에 붙잡혀 고쳐 낸 판정이 앞선 옛 `handed` 판정에 가려 장부에 반대로 남고 상한 1칸을 태운다 | handback(fail) → text(pass) → 장부 `fail` (12-05) |
| 3 | `plugin/hooks/guard-others.mjs:15-27`, `guard-live.mjs` | 파이프·명령 치환 `kill` 4표기와 변수/원격 대상 파괴적 SQL이 통과한다 | 4개 kill 표기 및 `psql "$DATABASE_URL" -c "drop table users"` = exit 0 (12-06) |
| 4 | `plugin/engine/core.mjs:444` `look()`, `:210` `shaOfFile`, `hooks/gate.mjs:38` | 매 훅마다 줄마다 같은 파일을 다시 stat·해시하고, 닫힌 일도 같은 비용을 낸다 | 2,200파일·42MB·23줄에서 훅 5.0~7.1초, `statSync` 50,600회 3,117ms, 읽기 4,812ms (12-07) |
| 5 | `plugin/hooks/gate.mjs:28` → `core.mjs:301` `lastHeard` → `cli.mjs:78-86` | 세션당 파일 하나를 덮어써서, 요청을 두 통 이상으로 나누면 마지막 한 마디만 `asked`가 본다 | 두 번째 말만 `said` 1줄로 들어감 (12-05) |

### 2.2 더하는 파일·고치는 도구·문서

| 대상 | 변화 | 이유 |
|---|---|---|
| `plugin/tools/image.mjs` | 기능 추가 (`--style-ref`) | `rigged` 화풍 고정 기법(8/8 검증)을 문서 대신 도구 옵션으로 흡수 (프롬프트 0줄) |
| `plugin/lifecycles/refs/code.md` | **신규** (20줄 이하) | 코드·스크립트를 쓰거나 고치는 일이 섞여 있을 때만 읽는 증거 계약 (SSOT·`--check` 포함) |
| `plugin/skills/run/SKILL.md` | 수정 (60줄 이하) | "Starting" → "Which way in" (11개 선반 진입 표 + `refs/code.md` 조건부 안내 1줄) |
| `plugin/agents/judge.md` | 수정 (50줄 이하) | 전 분야 공통 실물 증거 기준 + 게임/비주얼 실렌더·전수 접촉 시트 검수 + 하위 에이전트 `findings` 누락 금지 |
| `plugin/lifecycles/LIFECYCLE.md` | +1줄 | 사후 해시의 한계("검사가 도는 사이 수정은 구별 못 함, `on:`을 좁힌다") |
| `plugin/README.md` | 축소 (132 → 90줄 이하) | 중복 해설("완료가 뜻하는 것") 2줄로 축소, "Codex 에서"는 2줄 요약 + `refs/owner.md` 참조로 정리 |
| `docs/runs/2026-12-04-judge-loop.md` | 1줄 수정 | 옛 이름 `lastReportOf()` → `recordOf()` |
| `plugin/test/route.test.mjs` | **신규** | `SKILL.md`가 11개 선반 전부와 `refs/code.md`를 죽은 이름 없이 가리키는지 검증 |
| `plugin/test/weight.test.mjs` | **신규** | 사람용·세션 읽기 전체·**선반 1개당 세션 1회 최대 읽기** 상한을 분리해서 강제 |

### 2.3 무게의 상한 (사람용 · 세션 전체 · 선반 1회 최대 분리)

`plugin/test/weight.test.mjs`가 아래 세 축을 **각각** 검증한다.

| 그룹 | 파일 | 지금 | 상한 |
|---|---|---|---|
| **사람용** | `README.md` | 25 | **30** |
| **사람용** | `plugin/README.md` | 132 | **90** |
| **사람용 합계** | 위 2파일 | **157** | **120** |
| **세션 읽기** | `plugin/skills/run/SKILL.md` | 44 | **60** |
| **세션 읽기** | `plugin/agents/judge.md` | 42 | **50** |
| **세션 읽기** | `plugin/lifecycles/LIFECYCLE.md` | 101 | **110** |
| **세션 읽기** | `plugin/lifecycles/*.md` (개당, **`LIFECYCLE.md` 제외**) | 35~67 | **70** |
| **세션 읽기** | `plugin/lifecycles/refs/*.md` (개당) | 15~50 | **55** |
| **세션 읽기** | `plugin/lifecycles/refs/code.md` | — | **25** |
| **세션 읽기 전체 합계** | 위 세션 읽기 파일 전부 | **1,003** | **1,050** |
| **선반 1회 최대 읽기** | `SKILL.md` + 선반 1개 + 그 선반의 `refs:` 합집합 + `refs/code.md` | ~263 (`game`) | **300** |

`LIFECYCLE.md` 주의: 총량 계산에서는 `plugin/lifecycles/*.md`에 이미 포함되므로 **한 번만** 세고, 개당 70줄 검사에서는 **제외**한다(`LIFECYCLE.md`만 110줄 상한). "선반 1회 최대 읽기"는 선반 11개 각각에 대해 `refs:` 줄을 파싱해 중복 없이 합산한 최댓값이 300줄 이하인지 검사한다. 시험 파일 머리에 이유를 적는다: *"하네스는 실패 1건마다 1줄씩 자란다(2026-12-03). 무게는 규칙이 아니라 시험이 막고, 레슨은 도구와 판정 기준으로 졸업시킨다."*

---

## 3. 단계별 구현 명세

각 Phase는 **① 지금을 잰다 → ② 참이어야 하는 것을 적는다 → ③ 바꾼다 → ④ 시험한다 → ⑤ 커밋하고 태그한다** 순서로 돈다. ④가 초록이 아니면 ⑤로 가지 않는다.

태그: `sz-phase0` … `sz-phase4`. 되돌리기는 `git reset --hard`가 아니라 `git revert <커밋>`으로 하고 태그는 지우지 않는다.

---

### Phase 0: 기준선, 가지, 그리고 이 일을 `sz` 아래로

**하는 일**:

1. §1의 확인과 브랜치(`refactor/sz-evidence`)·`main` 기준선 기록을 끝낸다.
2. `.gitignore`에 `.sz/`를 한 줄 더한다. 일이 남기는 상태는 로컬 작업물이지 저장소 이력이 아니다.
3. **주인 말 확인 뒤 `sz start improve`를 실행한다.** 순서를 지킨다:
   - 먼저 이 세션에서 주인이 마지막으로 친 말이 이 일의 요청인지 확인한다. 이 문서를 붙여 넣었다면 그대로 요청이 된다.
   - `@파일`로 가리키기만 했거나 다른 말이면, **`sz start` 전에** 한 줄을 청한다: `sz 증거·라우팅 정돈. <이 문서 경로> 의 Phase 0~4를 끝낸다.`
   - 주인에게 물을 수 없으면 답을 지어내지 않고, 그 사실을 기록한 뒤 `.sz` 없이 Phase 1부터 간다.

   ```sh
   sz start improve
   sz status | head -20
   ```

4. `.sz/map.md`와 `.sz/improve/plan.md`(Phase 0~4 목록, 각 Phase 참 조건, 재측정 명령)를 쓴다. **두 파일은 커밋하지 않는다.** `.gitignore`가 `.sz/`를 무시하므로 `git status --porcelain`이 비어 있어야 한다.

**참이어야 하는 것**: 커밋 뒤 작업 트리가 깨끗하고(`.sz/` 무시), 브랜치가 `refactor/sz-evidence`, 테스트가 `fail 0`, `sz status`에 주인의 요청이 보인다.

**커밋**: `Ignore: the state a work keeps is not the repository's history` **1개**.

**태그**: `sz-phase0`

---

### Phase 1: 엔진·훅의 조용히 틀리는 곳 넷

네 항목은 서로 독립이고 각각 커밋 하나다. 한 항목이 예상의 두 배를 넘으면 그것만 되돌리고 나머지를 계속한다.

#### 1.1 `check`의 통과가 명령 전 버전에 적히는 것

**먼저 실패를 본다.**

```sh
SZ="$(pwd)/plugin/engine/cli.mjs"
sz() { node "$SZ" "$@"; }
( d=$(mktemp -d); trap 'rm -rf "$d"' EXIT; cd "$d"; mkdir -p .sz out
cat > .sz/lifecycle.md <<'EOF'
# probe
probe
runs: 없음
## make
goal: out/ 에 파일이 하나 있다
artifact: out/**
must:
- check: node make.mjs
EOF
cat > make.mjs <<'EOF'
import { writeFileSync } from 'node:fs';
writeFileSync(`out/app-${Date.now()}.txt`, 'x');
EOF
sz start >/dev/null; printf x > out/app.txt
sz gate; sz gate; sz status | head -6
)
```

지금의 기대(실패): 두 번 다 `통과 · make.m1 — exit 0`이지만 `sz status`는 `이전 버전에서 봄(그때 통과)`이고, 명령이 두 번 돈다.

**바꿀 자리**: `plugin/engine/cli.mjs:93-103` (`run()`), `:105-129` (`gate()`).

**참이어야 하는 것**:
- `run()`이 명령이 끝난 뒤 그 줄이 보는 파일을 다시 해시해 `hash`에 적는다. 명령 전 값은 `was`에 남긴다.
- `was`는 사람이 읽는 감사 기록이다. `standing()`은 `hash`만 보므로 판정 규칙은 바뀌지 않는다.
- 명령 전후 해시가 다르면 `sz gate`가 한 줄을 더 낸다: 바뀐 파일 하나의 이름과, 그 파일이 검사 대상이 아니면 `on:`을 좁히라는 안내.
- 아무것도 쓰지 않는 명령은 오늘과 결과가 같다.
- 세션이 검사가 도는 사이에 고친 파일은 구별할 수 없다는 한계를 `plugin/lifecycles/LIFECYCLE.md`의 "기록이 유효한 동안"에 1줄 적는다.

**시험** (`plugin/test/engine.test.mjs:265` 옆):
1. `out/**`를 보는 `check`가 `out/`에 파일을 쓰는 절차에서 `sz gate` **한 번** → 지금 버전에서 통과.
2. 출력에 바뀐 파일 이름과 `on:` 안내가 포함됨.
3. 같은 절차에서 `sz gate`를 연달아 두 번 하면, 1차에서 사후 해시로 통과가 서서 2차 `sz gate`에서는 명령이 다시 돌지 않는다(`cli.mjs:119`가 `line.state !== 'pass'`만 고름). `sz gate <id>`로 명시 지정하면 다시 돌고 새 버전으로 통과가 갱신된다.
4. 아무것도 쓰지 않는 명령의 결과는 오늘과 같다.

**커밋**: `Gate: a check's pass is of the version it made, not the one it replaced`

#### 1.2 판정을 늦게 온 것에서 읽는 것

**먼저 실패를 본다.** 판정자 기록(.jsonl)에 ① `SubagentHandback`(fail, blocks 없음) ② 그 뒤 text로 pass 판정을 넣고 `SubagentStop`을 두 번 먹인다. 지금의 기대(실패): 2차에서 장부에 `fail`이 적힌다.

**바꿀 자리**: `plugin/hooks/gate.mjs:97`, `:204-230` (`recordOf()`).

**참이어야 하는 것**:
- `recordOf()`가 넘긴 보고(`handed`)와 마지막 글(`said`)의 행 번호를 함께 남긴다.
- 판정은 둘 중 **나중 것**에서 읽는다. 한 행에 text와 handback이 같이 있으면 handback으로 본다.
- `call.last_assistant_message`는 `.jsonl` flush 지연 폴백이다: 행 번호로 `handed`·`said`를 비교하되, `said`에 판정이 없을 때만 `last_assistant_message`를 보고, 그것도 판정이 아니면 `handed`로 돌아간다.
- 12-04 결정 유지: 글 초안 뒤에 넘긴 보고가 오면 보고가 이긴다.
- 장부 `result` 줄에 어느 쪽에서 읽었는지 `from: 'handed'|'text'|'message'`로 남긴다.

**시험** (`engine.test.mjs:1260` 옆):
1. handback(fail, blocks 없음) → 훅 붙잡음 → text(pass) → **pass 기록**.
2. handback(fail) → text(판정 없는 맺음말) → handback의 fail 읽음.
3. text 초안(pass) → handback(fail) → fail.
4. 한 행에 text + handback → handback.
5. `.jsonl`의 `said`에 판정 없고 `last_assistant_message`에만 pass → pass 기록, `from: 'message'`.

**커밋**: `Judge: the report that came last is the one read`

#### 1.3 이름·패턴 kill 표기와 원격·변수 대상의 파괴적 SQL

**먼저 실패를 본다.**

```sh
H="$PWD/plugin/hooks/guard-others.mjs"
for c in 'kill $(pgrep -f "next dev")' 'pgrep -f vite | xargs kill' "ps aux | grep -v grep | grep \"next dev\" | awk '{print \$2}' | xargs kill -9" 'kill -9 $(ps -eo pid,command | grep "[n]ext dev" | awk "{print \$1}")'; do
  printf '%s' "{\"hook_event_name\":\"PreToolUse\",\"tool_name\":\"Bash\",\"tool_input\":{\"command\":$(printf '%s' "$c" | python3 -c 'import json,sys;print(json.dumps(sys.stdin.read()))')}}" | node "$H" >/dev/null 2>&1
  echo "$?  $c"
done
```

지금의 기대(실패): 넷 다 `0`.

**바꿀 자리**: `plugin/hooks/guard-others.mjs:15-27`, `plugin/hooks/guard-live.mjs`의 `elsewhere` 판정.

**참이어야 하는 것**:
- 이름·패턴으로 고른 PID(`pgrep`, `ps`, `lsof`, `fuser`, `docker ps`, `jps`)가 **파이프(`| xargs kill`)**나 **명령 치환(`kill ... $(...)`, 백틱 `` `...` ``)**으로 같은 명령 안의 `kill`에 들어가면 거절한다. 단독 `pgrep -f next`는 통과한다.
- `kill $pid`, `kill $!`, `docker stop sz-test-1`, `xcrun simctl shutdown 5E3A` 등 기존 통과 목록(`plugin/test/guards.test.mjs:26`)을 하나도 깨지 않는다.
- 파괴적 SQL의 대상 경계: 인자 없는 로컬 소켓 접속(`psql -d mydb`, `psql app`)과 명시적 로컬(`localhost`, `127.0.0.1`, `::1`)은 통과한다. 호스트나 URI가 변수(`$...`)이거나 로컬이 아닌 원격 호스트면 거절한다. 비파괴적 조회(`select 1`)는 통과한다.

**시험**: `guards.test.mjs:21` 거절 목록에 위 4표기 + `psql "$DATABASE_URL" -c "drop table users"` + `psql -h "$DB_HOST" -c "drop table t"`를 추가하고, `:26` 통과 목록에 `kill $pid`·`pgrep -f next`·`ps -o pid,lstart,command -p 1234`·`psql -d mydb -c "drop table t"`를 유지·확인한다.

**커밋**: `Guard: refuse pipe/subshell kills by name and destructive SQL to non-local or variable targets`

#### 1.4 프롬프트마다 치르는 비용

**먼저 잰다.** 2,200파일·42MB·23줄 픽스처를 만들고 `UserPromptSubmit` JSON을 먹여 벽시계를 잰다. 닫힌 일(장부 마지막이 `done`)에서도 같은 값을 재고 기록한다.

**바꿀 자리**: `plugin/engine/core.mjs:176-200` (`filesOf`), `:210` (`shaOfFile`), `:232` (`hashOf`), `:444-486` (`look()`), `plugin/hooks/gate.mjs:37-38` (`heard()`).

**참이어야 하는 것**:
- 한 번의 `look()` 안에서 **같은 globs 목록은 `filesOf`를 한 번만** 돈다.
- 같은 `look()` 안에서 **경로별 `stat`과 `shaOfFile` 결과도 한 번만 계산**해 재사용한다(`look()` 범위 표를 `shaOfFile`·`hashOf`에 전달). 파일마다 stat 1회, 읽기 1회다.
- 닫힌 일이면 `heard()`가 `look()`을 부르지 않고 장부의 마지막 `start`·`done`만 보고 끝낸다.
- 진단이 필요하면 `SZ_STATS=1`일 때 stderr로 `filesOf`·`stat`·`shaOfFile(읽기)` 호출 수를 출력하게 둘 수 있다.
- 고친 뒤 같은 픽스처로 다시 재고 전 → 후 값을 커밋 메시지에 적는다.

**시험**:
1. 같은 목록을 보는 줄 10개에서 파일마다 `stat` 1회, `shaOfFile` 읽기 1회(둘 다 카운터로 확인).
2. 닫힌 일에서 `heard`가 `look()`을 부르지 않고 장부에도 아무것도 적지 않음.
3. 기존 101개 시험 판정 결과 불변.

**커밋**: `Hooks: a closed work pays nothing, and a look stats and hashes each file once`

**태그**: `sz-phase1` (1.4 커밋 뒤)

---

### Phase 2: 도구 졸업(`--style-ref`), 조건부 코드 증거 계약, 진입 라우팅, 판정자 기준

파일 의존 순서대로 쓴다(`tools/image.mjs` → `refs/code.md` → `SKILL.md`·`judge.md` → `route.test.mjs`). `refs/game-facts.md`는 건드리지 않는다. 이 Phase가 끝날 때 `node --test "plugin/test/*.test.mjs"`는 무조건 초록이다.

#### 2.1 `plugin/tools/image.mjs`: `--style-ref <경로>` 옵션 추가 (레슨의 도구 졸업)

`rigged`(2026-12-04)에서 확인된 화풍 고정 기법(8/8 검증)을 문서에 적는 대신 도구 옵션으로 흡수한다.

**바꿀 자리**: `plugin/tools/image.mjs:57-60` (`USAGE`), `:81-100` (`readAsk`), `:103-111` (`brief`), `:322-332` (`makeImage`).

**참이어야 하는 것**:
- `sz-image make`가 선택 인자 `--style-ref <경로>`를 받는다(`parseArgs`에 `'style-ref': { type: 'string' }`).
- `--style-ref`가 주어지면 실행 전에 파일이 실제로 존재하고 디렉토리가 아닌지 검증한다(없거나 디렉토리면 `ImageError`, exit 1).
- `makeImage()`가 임시 작업 폴더(`work`) 안에 참고 이미지를 `style-ref<원본 확장자>`로 복사하고(공백·한글 경로·샌드박스 이슈 차단, 결과물 `image.png`와 이름 분리), `brief()` 첫 줄에 다음 지시를 붙인다:
  - *"FIRST open the style reference image `style-ref<ext>` in the current working directory with `view_image`. Match its ART STYLE ONLY (line weight, shading, palette treatment, finish) — do not copy the reference subject, pose, or outfit. Then generate ONE original image..."*
- `--style-ref`가 없으면 기존 `brief()`와 동작이 100% 동일하다.
- `USAGE`에 `[--style-ref <경로>]`를 1줄 반영한다.

**시험** (`plugin/test/image.test.mjs`, 가짜 `SZ_CODEX_BIN` 사용 — 실제 구독 호출 0회):
1. `--style-ref`로 없는 경로나 디렉토리를 주면 `codex`를 부르기 전에 exit 1로 거절.
2. 유효한 PNG 파일을 `--style-ref`로 주면 `work` 폴더에 참고 파일이 복사되고, `codex` stdin 브리프 첫 줄에 `view_image`와 `ART STYLE ONLY` 지시가 들어가며, 결과물 저장은 정상 통과.
3. `--style-ref` 없이 호출하면 기존 브리프와 동일.

#### 2.2 `plugin/lifecycles/refs/code.md` (신규, 20줄 이하)

선반 종류(`product`, `game`, `marketing`, `promo-video`, `improve` 등)와 무관하게 **코드·스크립트를 쓰거나 고치는 일이 섞여 있을 때만** 읽는 증거 계약이다. 아래를 정본으로 쓰고, 고칠 것이 있으면 이유를 커밋 메시지에 적는다.

````md
# 코드 작업 증거

선반과 무관하게 코드·스크립트를 쓰거나 고치는 일이 섞여 있으면 적용한다. 순수 창작·문서·미디어 작업에서는 읽지 않는다.

- **고칠 때는 재현부터.** 고치기 전 같은 명령이 실패하는 출력이 첫 증거, 고친 뒤 같은 명령이 통과하는 출력이 마지막 증거다. 재현 없이 고치지 않고, 실패한 추측의 변경은 되돌린다. 필요하면 `.sz/lifecycle.md`의 해당 단계 `done:`에 `check:`로 넣어 `sz gate <id>`로 장부에 두 기록을 남긴다.
- **구조만 바꿀 때는 동작을 먼저 고정한다.** 바꾸기 전에 통과한 시험·스냅숏·입출력 비교 스크립트가 바꾼 뒤에도 통과해야 한다("컴파일된다"는 고정이 아니다). 옛것과 새것을 함께 두는 호환 층을 남기지 않고 호출처를 한 번에 옮긴다.
- **규칙·데이터·문서의 진실 원천을 하나로 둔다.** 둘 이상에 나뉘면 원본에서 생성하거나 `--check` 스크립트로 일치를 기계 검증한다. 축약 실행(`--quick`)의 결과를 본문 지표로 남기지 않는다.
- **이름을 바꾸면 사는 곳을 센다.** 코드뿐 아니라 훅 JSON, 테스트, 문서, 프롬프트 문자열까지 옛 이름이 남은 곳을 확인한다.
- **돌려 본 출력과 종료 코드로만 말한다.** 측정 숫자에는 그것을 낳은 명령과 출력을 붙인다. 돌려 보지 못한 것은 확인 못 함과 이유로 적는다.
````

#### 2.3 `plugin/skills/run/SKILL.md` (60줄 이하, 영어 유지)

- **frontmatter의 `description`은 그대로 둔다**(`refs/owner.md` 결정).
- **"Starting" 절을 "Which way in"으로 바꾼다.**
  - 요청을 보고 11개 선반 가운데 하나를 고르는 짧은 진입 표를 둔다:
    - Fix bugs or reshape existing structure → `improve`
    - Evaluate worth/viability → `worth` (measure current quality/performance → `improve`)
    - Ship or release existing work → `release`
    - Build something new → pick the matching domain lifecycle from the 8 domain shelves (`product`, `game`, `novel`, `world`, `concept-art`, `promo-video`, `marketing`, `document`)
  - 둘이 겹치면 먼저 끝나는 쪽 하나로 시작하고, 나머지는 기록에 남겨 다음 일로 넘긴다.
  - **조건부 로드 1줄**: *"If the work involves writing or changing code or scripts (regardless of which lifecycle you picked), read `plugin/lifecycles/refs/code.md` before changing files."*
- **"What done means", "Facts the engine depends on", "Reporting"은 원문 계약을 줄이지 않고 유지한다.**

#### 2.4 `plugin/agents/judge.md` (50줄 이하, 영어 유지)

전 분야 공통 증거 기준과 하위 에이전트 보고 규칙을 4줄 내외로 보강한다:
- Claim without direct artifact evidence is not a pass.
- Verify on the real artifact for the domain: command output & exit code for code/checks, actual text/diff for prose/docs/specs, and **live rendered screens (boot, input, save/restore, scaling) plus full-set contact sheets (scale, alignment, alpha/cutout, anatomy)** for visual/game/media work.
- Never extrapolate "probably works" from a summary or a `--quick` run; if you could not inspect it directly, fail or mark unverifiable with the reason.
- If you spawn helper subagents, copy every blocking finding from their reports into your own `findings` so nothing is lost in subagent logs.

#### 2.5 `plugin/test/route.test.mjs` (신규)

1. `plugin/lifecycles/refs/code.md`가 존재하고 25줄 이하다.
2. `plugin/skills/run/SKILL.md`가 `refs/code.md`를 언급한다.
3. `plugin/skills/run/SKILL.md`가 `plugin/lifecycles/*.md`(`LIFECYCLE.md` 제외)에 존재하는 **11개 선반 이름을 빠짐없이 모두 언급**하고, 존재하지 않는 선반 이름을 가리키지 않는다.

**커밋**: `Image: add --style-ref option to lock art style via view_image` / `Refs: add conditional code evidence contract` / `Entry: route all 11 lifecycles in SKILL.md and tighten judge evidence bar`

**태그**: `sz-phase2`

---

### Phase 3: 증거를 실제로 쓰기 — 다중 프롬프트 `heardIn` 수리

Phase 2에서 만든 `refs/code.md`의 첫 번째 규칙("실패하는 재현 먼저 → 같은 명령의 통과")을 이 저장소의 실제 결함(2.1의 #5)에 적용한다.

**대상 결함**: 요청을 두 통 이상으로 나누어 보내면 `asked`가 마지막 한 마디만 판정한다(`hooks/gate.mjs:28`, `core.mjs:301` `lastHeard`, `cli.mjs:78-86`).

**먼저 실패를 본다.** `.sz/repro/heard.mjs`를 쓴다:
1. 임시 폴더에 `.sz/lifecycle.md`와 픽스처를 만든다.
2. `UserPromptSubmit` **셋**을 훅에 먹인다: **그 폴더에서 둘, 다른 폴더에서 하나(총 3개)**.
3. `sz start` 뒤 `sz status`의 주인 말을 읽어, **그 폴더에서 친 말 둘이 친 순서대로** 있고 다른 폴더 말은 없는지 본다. 아니면 exit 1.

```sh
# .sz/repro/heard.mjs 작성 후
# .sz/lifecycle.md 의 check 단계 done: 첫 줄에  - check: node .sz/repro/heard.mjs  를 넣는다
# 주의: check 단계 산출물(.sz/improve/check.md)이 아직 없을 때 sz gate check.d1이
# 산출물 부재로 건너뛴다면, 빈 초안 .sz/improve/check.md 를 먼저 둔 뒤 실행한다.
mkdir -p .sz/repro
sz gate check.d1
```

기대(실패): 출력에 `통과 못 함 · check.d1 — exit 1`이 남고 장부에 실패가 기록된다.

**고치기 & 통과 확인**:
1. 훅의 heard 파일을 목록(최근 20개, 각 `{t,text,cwd}`)으로 바꾸고, `lastHeard`를 `heardIn`으로 바꿔 **이 폴더 또는 그 하위에서 친 말**을 친 순서대로 돌려주며, `start`가 이미 장부에 있는 것은 빼고 모두 넣는다. `sz heard`도 같은 판독 함수를 쓴다.
2. 이름을 바꾸므로 호출처를 전부 센다(`core.mjs`, `cli.mjs`, `hooks/gate.mjs`, `test/`, `docs/`).
3. 같은 재현을 `sz gate check.d1`로 다시 돌려 **통과**를 장부에 남긴다.
4. `.sz/improve/check.md`에 실패·통과 출력과 전 → 후 잰 값을 나란히 적는다.

**참이어야 하는 것**:
- 재현이 고치기 전 exit 1, 고친 뒤 exit 0이고, 두 기록이 장부에 같은 `check` 줄로 남는다.
- 그 폴더에서 친 말 2개가 친 순서대로 `view.words`에 들어가고, 다른 폴더 말은 제외된다.
- **옛날 단일 객체 파일의 하위 호환**: 디스크에 기존 단일 객체 `{t,text,cwd,session}`가 남아 있으면 판독 시 길이 1 배열로 읽어 깨지지 않는다(이 세션 자체가 기존 파일 위에서 돌고 있을 수 있다).
- **경계 비교 & 심볼릭 링크 정규화**: 두 경로를 `fs.realpathSync`로 정규화(없어진 경로는 `path.resolve` 폴백 — 삭제된 임시 폴더가 목록에 남아 있어도 `ENOENT`로 죽지 않게)한 뒤, `rel = path.relative(폴더, 말의 cwd)`가 **`rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))`**인지로 본다. (루트 폴더 자체에서 친 말 `rel === ''`이 반드시 통과해야 하며, `/app` vs `/app-2` 오매칭과 macOS `/var` vs `/private/var` 차이를 모두 막는다.)
- 같은 세션 21번째부터는 오래된 것부터 빠진다(최근 20개).
- 장부에 같은 `said`가 중복으로 들어가지 않는다.
- 새 시험 5개(순서·타 폴더 제외·하위 호환·경계 비교/루트 포함·20개 상한 및 중복 방지)가 `engine.test.mjs:192` 옆에 추가되고 초록이다.
- `docs/runs/<실행일 YYYY-MM-DD>-fix-heard.md`에 전/후 출력을 남긴다.

**커밋**: `Heard: collect all prompts typed in this workspace in order` / `Record: failing repro and passing check for multi-prompt heard`

**태그**: `sz-phase3`

---

### Phase 4: 무게 정리, 최종 검증, 그리고 일 닫기

#### 4.1 덜어내기

- `plugin/README.md`를 **90줄 이하**로 줄인다. 남길 것: 켜기, 여섯 명령 표, 절차 표(11줄), 도구 표(5줄), 가드 표(3줄), 개발, 이전 하네스. 뺄 것: "완료가 뜻하는 것" 중복 해설(2줄 + `SKILL.md`/`LIFECYCLE.md` 링크), "Codex 에서"(2줄 요약 + `refs/owner.md` 참조), 반복 설명.
- `README.md` 30줄 이하 유지.
- `docs/runs/2026-12-04-judge-loop.md` 4절의 `lastReportOf()` → `recordOf()`.
- 쓰이지 않는 export 제거 및 `node --check` 확인.

#### 4.2 무게 시험 (`plugin/test/weight.test.mjs`)

§2.3의 표를 그대로 코드로 고정한다.
- 사람용 합계 ≤ 120, 세션 읽기 전체 합계 ≤ 1,050, **선반 1회 최대 읽기 ≤ 300**을 **별도 assertion**으로 검사한다.
- `LIFECYCLE.md`는 개당 70줄 검사에서 제외하고 110줄 상한을 따로 적용하며, 총량에서는 한 번만 센다.

#### 4.3 자동 검증

```sh
PATH="$PWD/plugin/bin:$PATH"
node --check plugin/engine/core.mjs && node --check plugin/engine/cli.mjs
node --test "plugin/test/*.test.mjs" 2>&1 | tail -8
node --test plugin/test/route.test.mjs plugin/test/weight.test.mjs 2>&1 | tail -6
```

- Phase 1.1의 서브셸 픽스처를 다시 돌려 `sz gate` 1회에 통과하고 2회에 명령이 안 도는지 확인한다.
- Phase 1.3의 거절·통과 목록을 다시 돌려 exit 2 / exit 0을 확인한다.
- `git status -sb`, `git diff --stat sz-phase0..HEAD`, `git rev-parse main` 비교로 `main` 불변, upstream 없음, 허용 경로(`plugin/`, `README.md`, `docs/runs/`, `.gitignore`) 외 수정 없음을 확인한다.

#### 4.4 격리 워크스루 (세션 훅 오염 방지)

**현재 세션에서 `cd /tmp/...`로 이동해 `sz:judge`를 부르지 않는다**(세션 `SubagentStop` 훅의 루트는 원래 `studio-zero`라 이 작업 장부를 오염시킨다).

격리된 임시 폴더 + CLI/테스트 하네스(세션 훅이 닿지 않음)로 두 가지만 확인한다:
1. **비개발 작업(`novel` 또는 `product` 초기 딥다이브)**: 임시 폴더에서 `heard`를 주입해 `sz start product` → `.sz/dive.md` 작성 → 하네스로 `dive.m1`·`dive.m2` 통과 기록을 넣고 → `sz status`가 `dive.m3`을 "주인의 말이 필요한 것"으로 보여 주는지 확인한다. (주인이 자리에 있으면 답을 받아 `sz answer yes dive.m3`까지 확인하고, 없으면 `dive.m3` 열린 상태만 기록하고 **멈추지 않고 4.5~4.6을 끝낸다**.)
2. **조건부 `refs/code.md` 라우팅 점검**: `SKILL.md`만 읽고 "소설 3화 설정 수정"에는 `refs/code.md`를 읽지 않고, "마케팅 랜딩 페이지 버튼 수정"에는 `refs/code.md`를 읽는 것이 모호함 없이 드러나는지 확인한다.

#### 4.5 기록, 최종 테스트, 커밋

`asked`는 저장소 전체(`**`)를 보므로 모든 문서를 쓰고 커밋한 뒤에 4.6 판정을 받는다.

1. `docs/runs/<실행일 YYYY-MM-DD>-sz-evidence.md` 작성: 바뀐 구조, Phase 1·3 전 → 후 잰 값, 무게(사람용·세션용), 워크스루 결과, 의도적으로 하지 않은 것(`playbooks/`, `PRINCIPLES.md`, `codex.md`, manifest 캐시)과 이유.
2. `.sz/improve/act.md` 작성.
3. `plugin/lifecycles/improve.md`의 `runs:`에 이 일 1줄 추가(`must:` 승격 없음).
4. **최종 테스트 재실행**: `improve.md`에 1줄을 더했으므로 커밋 전에 `node --test "plugin/test/*.test.mjs"`를 1회 더 돌려 무게·선반·전체 시험이 `fail 0`인지 확인한다.
5. 커밋한다.

**커밋**: `Weight: enforce separate line budgets for human docs and session prompts` / `Docs: trim plugin README and record sz-evidence run`

#### 4.6 일을 닫는다

1. `sz:judge`에 `check.m1`을 보낸다(`.sz/improve/check.md`와 `sz status` 확인).
2. `sz:judge`에 `asked`를 보낸다(이 문서의 Phase 0~4가 작업물에 있는지 확인).
3. 둘 다 통과면 `sz-phase4` 태그를 붙이고, Stop 훅이 일을 닫게 한다(`sz · improve · 완료`).
4. `asked`가 빠진 자리를 찾으면 고치고 커밋한 뒤 다시 판정을 받는다. 주인만 정할 수 있는 것이거나 **두 번의 판정에서 같은 항목이 남으면 멈추고 보고한다**(대신 `sz answer`하지 않는다).

**태그**: `sz-phase4` (4.6 완료 뒤)

---

## 4. 되돌리기와 중단 기준

- Phase 하나가 초록이 되지 않으면 그 Phase 커밋을 `git revert`하고 테스트가 다시 초록인지 확인한다(태그는 유지).
- 다음이면 즉시 멈추고 지금까지를 보고한다:
  - `main`이 시작 시점과 달라졌다
  - 테스트가 30분 안에 초록이 되지 않는다
  - `refs/owner.md`, `refs/tools.md`, 또는 `must:` 줄을 고쳐야 한다
  - 사람용 합계(120), 세션 읽기 전체(1,050), 또는 선반 1회 최대 읽기(300)를 넘는데 덜어낼 글이 없다

---

## 5. 보고

Phase마다 한 줄, 마지막에 아래를 한 번에 적는다.

1. 브랜치 이름, 태그 목록(`sz-phase0`~`sz-phase4`), 마지막 커밋 SHA.
2. `git diff --stat sz-phase0..HEAD` 요약.
3. 테스트: 시작 수 → 끝 수, 실패 0, 스킵과 이유.
4. 무게: 사람용(시작 157 → 끝, 상한 120) / 세션 읽기 전체(시작 1,003 → 끝, 상한 1,050) / 선반 1회 최대 읽기(최대 선반 이름과 줄 수, 상한 300).
5. Phase 1 네 항목 각각: 실패(또는 변경 전) 출력 한 줄 → 수정 후 통과(또는 개선) 출력 한 줄.
6. Phase 2: `sz-image --style-ref` 단위 시험 결과(구독 호출 0회)와 `route.test.mjs` 통과.
7. Phase 3: 장부에 남은 `check.d1` 실패·통과(같은 명령, 각각의 해시), `docs/runs` 경로.
8. Phase 4: `check.m1`·`asked` 판정 결과, `improve.md` `runs:`에 적은 줄, 격리 워크스루 결과.
9. `main` 불변 및 미푸시 확인 한 줄, 그리고 다음에 주인이 승인할 제안:
   - 맥에서 훅 지연이 1초를 넘으면 manifest 캐시(`.sz/files.json`) 도입 여부.
   - `refs/tools.md` 갱신 제안: `sz-image` 사용법에 `--style-ref` 추가, `Godot 4.6.2` 상태를 "돌려 봄 2026-12-06"으로, 게임 레퍼런스에서 Refero·Mobbin 배제 명시.
   - `lifecycles/game.md` 보강 제안: `build` 단계에 전수 에셋 접촉 시트 검수·실렌더/저장 복구 검증 반영 여부.
