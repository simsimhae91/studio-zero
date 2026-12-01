# 2026-12-01 evolve: 확인한 것

이번 작업은 `build.js`의 프롬프트를 바꾸지 않는다. 그래서 게임 때처럼 같은 요청으로 바꾸기 전과 후의 기획 에이전트를 돌리는 시험은 성립하지 않는다. 그 자리는 두 가지가 대신한다. 도메인 밖이 그대로인지 세는 비교, 그리고 같은 날 이 길로 처리한 첫 실제 사용(`game-frames` 브랜치의 `docs/decisions/2026-12-01-game-frames.md`)이다.

## 기록 검사

- `node packages/eyes/src/cli.ts evolve check docs/decisions/2026-12-01-evolve.md`: "the record is whole: 9 of 9 sections, 3 sources (3 harness, 3 of them inside the window 2026-09-02 ~ 2026-12-01)", exit 0.
- 파일을 주지 않아도 `docs/decisions/`에서 `## 오늘과 창`이 있는 기록 하나를 찾는다. 다른 결정 기록 아홉 장은 후보가 아니다.
- 일부러 망가뜨린 넷은 모두 exit 1이었다. 출력 전문은 `refusals.md`에 있다.
  1. 실패 기록이 없는 사본: "names no run and no words"
  2. 창 밖 하네스 자료가 있는 사본: "is 252 days old at 2026-12-01"
  3. `## 미검증`이 없는 사본: "is not there"
  4. 섹션을 옮긴 사본: 옮겨진 하나만 "is not in its place among the others"

## 도메인 밖

- `node docs/runs/2026-12-01-game-plan/same.mjs <d421fec의 build.js> plugin/workflows/build.js`: "48 prompts compared over 6 runs; unexpected differences: 0". 계획 프롬프트가 다르다는 줄도 없다.
- `git diff --stat d421fec -- plugin/workflows/build.js plugin/skills/game plugin/skills/design plugin/skills/verify plugin/skills/work`는 비어 있다.
- 게임 페이지 판정을 `sections.ts`로 옮겼다. `game.test.ts` 5개가 그대로 통과한다.

## 테스트

- `evolve.test.ts` 7개가 통과한다.
- 타입 검사는 오류 0이다.
- 전체 테스트(커밋 `a0eea3c`, 샌드박스 밖, 13:05~13:11, 부하 4~16): 738개, 통과 706, 실패 0, 건너뜀 32. 지난 기록의 731개에 새 테스트 7개가 더해진 수다. 건너뛴 32개는 모두 환경 변수가 있어야 도는 실제 엔진, Codex 샌드박스, VM, 세션 테스트다(지난번과 같은 목록).

## 새 세션 시험(지시서 10.4)

이 브랜치에서는 돌리지 않았다. 같은 날 주인이 새 실패를 가져왔기 때문이다("다시 돌려봤고 아직도 별로예요. 실제 게임 레퍼런스를 프레임단위로 확인해보는게 필요하겠어요"). 이 스킬의 길로 그 실패를 처리한 것이 첫 사용이다. 다만 그 일은 스킬을 쓴 세션 자신이 했다. 그래서 새 세션이 스킬만 읽고 같은 길을 걷는지는 아직 보이지 않았다.

## 새 대화의 검토자(Opus, 읽기만)가 찾은 것

evolve 쪽에서 세 가지를 찾았고 모두 고쳤다.
- `## 자료`를 표가 아니라 목록으로 쓰면 자료가 0개로 세어져 90일 검사를 건너뛰었다. 지금은 표 밖에 주소가 있거나 행도 "없다"도 없으면 거절한다.
- 실패 기록의 경로를 글자 모양으로 읽어 여러 경우를 잘못 읽었다.
  - 앞에 폴더가 붙은 경로(`products/x/docs/runs/…`)와 조사가 붙은 경로(`docs/runs/…/에서`)를 잘못 잘랐다.
  - `~`를 펼치지 않았고, GitHub 주소를 경로로 읽었다.
  - 실제 경로나 주인의 말이 함께 있으면, 지어낸 경로도 통과했다.
  
  지금은 단어 단위로 읽고, 적힌 경로를 하나씩 확인한다.
- 대시 하나짜리 구분 줄(`|-|-|`)을 행으로 셌고, `\|`로 쓴 칸 안의 세로줄이 칸을 둘로 나눴다.

파일 없이 `sz-eyes evolve check`를 돌리면, 기록이 둘인 이 저장소에서는 어느 것인지 묻고 멈춘다. 고치지 않았다. 의도한 동작이고, 스킬은 파일을 주고 돌리라고 한다.
