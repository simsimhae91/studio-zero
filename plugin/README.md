# sz: Claude Code 위의 Studio Zero

한 줄 아이디어를 브리프 한 장으로 만들고, 눌러 볼 시안 하나로 승인받고, 로컬 폴더에서 실제로 만든다. 세 단계, 스킬 셋, 훅 하나가 전부다.

## 켜기

```sh
claude --plugin-dir /Users/hosoo/project/conclave/plugin
```

계속 쓰려면 Claude Code 안에서 `/plugin marketplace add /Users/hosoo/project/conclave` 뒤 `/plugin install sz`. 프로젝트 폴더에서 연다.

## 세 명령

| 명령 | 언제 | 하는 일 | 걸리는 시간 |
|---|---|---|---|
| `/sz:dive <한 줄>` | 아이디어를 같이 파고 싶을 때 (부를 때만) | 질문 3~4개: 누구의 어떤 순간, 지금은 무엇으로, 끝나면 무엇이 되어 있나, 무엇은 안 만드나. 답을 주인의 말로 적어 `.sz/brief.md` 한 장을 쓰고 다시 읽어 준다 | 3~5분 |
| `/sz:prototype` | 만들기 전에 보고 싶을 때, 또는 `/sz:build`가 시안을 요구할 때 | 브리프의 한 흐름을 `.sz/prototype.html` 하나로 그린다. 앱은 화면과 버튼이 눌리고, 게임은 첫 3초와 코어 루프 한 바퀴가 실제로 돌아간다. 열어 보이고 네/아니요를 받는다 | 20~30분 |
| `/sz:build <만들 것>` | 새 제품, 또는 큰 변경 | 브리프와 승인된 시안을 읽고 전 영역을 로컬 폴더에 구현한다. 서버·브라우저·`cargo`·시뮬레이션 중 대상에 맞는 도구로 직접 돌려 보고, 본 것만 보고한다 | 제품에 따라 |

"고쳐 줘", "이 기능 넣어 줘"처럼 말해도 `sz:build`가 잡는다. 시안 없이 바로 만들라는 말("시안 건너뛰고 만들어")이 없으면 새 화면·게임은 시안 승인에서 멈춘다.

## 프로젝트에 생기는 것

| 파일 | 무엇 | 누가 쓰나 |
|---|---|---|
| `.sz/brief.md` | 누구의 어떤 순간을 어떤 결과 하나로 푸는지, 주인의 말로 적은 한 장 | `/sz:dive` |
| `.sz/prototype.html` | 눌러 볼 수 있는 시안 한 파일 | `/sz:prototype` |
| `.sz/approval.md` | 시안을 승인한 날짜와 주인의 말 | `/sz:prototype` |
| `.sz/evidence/` | 빌드가 돌려 보고 찍은 화면과 출력 | `/sz:build` |

그 밖의 계획서, 계약서, 증거 페이지는 만들지 않는다.

## 게임

`/sz:prototype`은 한 장면을 실제로 플레이할 수 있게 만든다: 첫 3초에 무엇을 누르는지 보이고, 선택→결과→다음 선택이 한 바퀴 돈다. `/sz:build`는 시안의 숫자를 출시 숫자로 착각하지 않고, 밸런스는 화면 없이 1,000판을 돌려 승률과 막히는 지점을 보고한다.

## Codex에서

```sh
codex plugin marketplace add .
codex plugin add sz@studio-zero
```

입력창에 `$sz`를 치고 `dive`, `prototype`, `build` 중 하나를 고른다. 같은 마크다운 스킬을 읽으므로 하는 일은 Claude Code와 같다.

이미 설치해 둔 Codex가 예전 플러그인을 캐시하고 있으면 지우고 다시 넣는다. 로컬 마켓플레이스는 버전을 올려도 캐시가 저절로 갱신되지 않는다.

```sh
codex plugin remove sz@studio-zero
codex plugin add sz@studio-zero
```

그래도 예전 스킬이 보이면 `~/.codex/plugins/cache/` 아래에서 `sz`가 든 폴더를 지우고 다시 설치한다. 저장소를 새 브랜치로 바꿨다면 `codex plugin marketplace add .`를 한 번 다시 실행해 스냅샷을 새로 읽게 한다(이미 등록돼 있다고 하면 그대로 두고 플러그인만 다시 넣는다).

## 이 플러그인에 없는 것

워크플로 엔진, 샌드박스, 워크트리, 계약 동결, 별도 검증 에이전트, 관측 CLI, 출하 관문은 2026-12-03 리셋에서 뺐다. 지운 코드는 git 이력에 남아 있다. 확인은 만든 세션이 직접 하고, 보고에는 실제로 돌린 것과 돌리지 못한 것이 나뉘어 적힌다.
