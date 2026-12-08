# Studio Zero

Claude Code 플러그인 `sz` 의 저장소다. 일의 종류마다 파일 하나가 무엇을 만드는지와 무엇이 참이어야 끝인지를 적고, 만드는 방법은 모델이 정한다. 엔진은 완료를 막는 줄마다 만든 쪽이 아닌 누군가가 지금 버전을 보고 참이라고 했는지를 기록으로 가린다.

```sh
cd <프로젝트 폴더>
claude --plugin-dir <이 저장소>/plugin
# 세션 안에서
/sz:run product <만들 것 한 줄>
```

쓰는 법, 완료가 뜻하는 것, 절차 목록은 [plugin/README.md](plugin/README.md), 절차 파일의 형식은 [plugin/lifecycles/LIFECYCLE.md](plugin/lifecycles/LIFECYCLE.md)에 있다.

## 저장소 구성

| 경로 | 내용 |
|---|---|
| `plugin/engine/`, `plugin/bin/sz` | 엔진. 절차 파일과 기록과 지금 파일에서 무엇이 완료를 막는지와 반복 실패(정체)를 계산한다. 분야의 말은 없다 |
| `plugin/hooks/` | 훅 하나(`gate.mjs`: 주인의 말 받아 적기, 판정과 실제 연 파일 기록, 멈출 때 남은 것 돌려주기)와 가드 셋 |
| `plugin/skills/run/`, `plugin/agents/judge.md` | 세션이 절차를 따르는 법(11개 선반 진입 표), 만들지 않은 눈 |
| `plugin/lifecycles/` | 절차 열한 개, 형식 문서, 날짜가 붙은 사실(`refs/`, 코드 작업 시 `refs/code.md`) |
| `plugin/tools/`, `plugin/bin/sz-*` | 꺼내 쓰는 도구: 레퍼런스 창고, 프레임 분석, 구독으로 그림 만들기(`--style-ref`), 저장된 키 넘기기, 로그인 중계 |
| `plugin/eval/` | 장부 읽기 전용 집계(`stats.mjs`: 여러 프로젝트의 판정·`late`·`looks≥5`·정체·열람 기록 확인) |
| `plugin/test/` | `node --test "plugin/test/*.test.mjs"` (엔진·가드·도구·라우팅·정체·무게 상한 시험) |

2026-12-03 이전의 하네스(워크플로 엔진, `sz-eyes`, 데몬, 데스크톱 앱, 실행 기록)는 `archive/main-2026-12-03` 브랜치에 있다.
