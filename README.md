# Studio Zero

한 줄 아이디어를 브리프 한 장으로 만들고(`/sz:dive`), 눌러 볼 수 있는 시안 하나로 승인받고(`/sz:prototype`), 로컬 폴더에서 실제로 만드는(`/sz:build`) Claude Code 플러그인이다. 지금 쓰는 `plugin/`에는 워크플로 엔진도, 샌드박스도, 따로 도는 검증 하네스도 없다. 작업은 세션 안에서, 주인의 맥에서, 이미 있는 도구로 그대로 한다.

## 세 단계

| 명령 | 하는 일 | 남는 것 |
|---|---|---|
| `/sz:dive <한 줄>` | 질문 3~4개로 누구의 어떤 순간을, 지금 무엇 대신, 어떤 결과 하나로 푸는지 합의한다 | `.sz/brief.md` 한 장 |
| `/sz:prototype` | 브리프의 한 흐름을 클릭·플레이 가능한 HTML 하나로 그려 열어 보이고, 네/아니요를 받는다 | `.sz/prototype.html`, 승인 시 `.sz/approval.md` |
| `/sz:build` | 승인된 시안과 브리프대로 전 영역을 로컬 폴더에 구현하고, 실제로 돌려 확인한 것만 보고한다 | 돌아가는 제품, `.sz/evidence/` |

`/sz:dive`는 주인이 부를 때만 시작한다. 새 제품에 화면이나 게임 장면이 있으면 `/sz:build`는 승인된 시안이 없을 때 먼저 `/sz:prototype`으로 멈춘다.

## 켜기

```sh
cd <프로젝트 폴더>
claude --plugin-dir <이 저장소>/plugin
```

계속 쓰려면 Claude Code 안에서 `/plugin marketplace add <이 저장소>` 뒤 `/plugin install sz`.

Codex에서는 같은 저장소에서 아래를 한 번 실행하고, 입력창에 `$sz`를 쳐서 dive·prototype·build 중 하나를 고른다.

```sh
codex plugin marketplace add .
codex plugin add sz@studio-zero
```

## 저장소 구성

| 경로 | 내용 |
|---|---|
| `plugin/` | `sz` 플러그인. 스킬 셋(`dive`, `prototype`, `build`)과 요청을 알맞은 스킬로 보내는 훅 하나 |
| `packages/daemon`, `apps/desktop` | 이전 스튜디오의 코어 데몬과 Tauri 앱. 그대로 두고 새 기능은 더하지 않는다 |
| `packages/protocol`, `design`, `ax` | 데몬과 클라이언트의 계약, 디자인 계약, 만들어지는 프로젝트에 들어가는 AX 키트 |
| `docs/` | 지난 설계, 조사, 실제 실행 기록. 이력으로 남긴다 |

## 이번 리셋에서 뺀 것 (2026-12-03, `reset/minimal-v2`)

- `plugin/workflows/`의 1,974줄 워크플로: 샌드박스 격리, 워크트리, 미세 상태 머신, 마일스톤 루프.
- `plugin/agents/` 7개: skeptic, arbiter, redteam, facts, scout, user, verifier.
- `packages/eyes/` 13,972줄(47개 모듈): 계약·증거·화면 관측·출하 관문을 맡던 CLI.
- 부가 스킬 13개: `work`, `verify`, `taste`, `design`, `backend`, `game`, `worth`, `trial`, `ship`, `tend`, `onboard`, `feedback`, `evolve`.
- 계약 상태를 읽던 훅과 그 모듈 10개, Codex 러너(`plugin/codex/`, `plugin/bin/sz-codex-build`).

이유는 하나다. 주인의 맥에는 이미 Claude Code와 브라우저, Node, `cargo`가 있다. 그 위에 샌드박스를 하나 더 얹으면 느려지고, 검증을 두 번 하면 첫 화면이 늦게 나온다. 확인은 만든 세션이 대상에 맞는 도구로 직접 한다.

지운 코드는 git 이력에 있다. 필요해지면 그때 커밋에서 꺼낸다.

## 개발

```sh
pnpm install
pnpm typecheck
pnpm test
```

플러그인은 빌드 단계가 없다. 마크다운과 훅 하나가 전부라서 고치면 다음 세션에 바로 닿는다.

## 기록

- 실제 실행: [`docs/runs/`](docs/runs/)
- 조사와 결정: [`docs/research/`](docs/research/), [`docs/decisions/`](docs/decisions/)
- 이전 스튜디오 설계: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
