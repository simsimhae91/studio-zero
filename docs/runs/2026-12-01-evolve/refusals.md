# 일부러 망가뜨린 기록 넷

`docs/decisions/2026-12-01-evolve.md`를 복사해 하나씩 망가뜨리고, 저장소 루트에서 `node packages/eyes/src/cli.ts evolve check <사본> --dir .`로 검사했다(2026-12-01). 아래는 도구가 낸 출력 전문이다. 사본의 경로는 이 Mac의 임시 폴더라 `<사본>`으로 줄였다.

## 1. `## 실패 기록`에 실행도 주인의 말도 없는 사본

```
the record is not whole: 9 of 9 sections (<사본>)
  ## 실패 기록 names no run and no words: a rule is taken only after a run showed it missing (docs/runs/..., .sz/contracts/..., or 주인: "..." (YYYY-MM-DD))
the headings are written exactly so and in this order: 실패 기록 / 오늘과 창 / 자료 / 채택 / 기각 / 덜어낸 것 / 대상 아닌 것 / 미검증 / 바꾼 파일. record.md of the sz:evolve skill says what each holds
exit 1
```

## 2. 하네스 자료 1의 날짜를 `2026-03-24`로만 적은 사본

```
the record is not whole: 9 of 9 sections (<사본>)
  자료 1 (하네스, 2026-03-24) is 252 days old at 2026-12-01: a harness principle is used only inside 90 days. Name the run that checked it again beside its own date ("2026-03-24 (재확인 2026-12-01 docs/runs/<the run>/)"), or leave it out
the headings are written exactly so and in this order: 실패 기록 / 오늘과 창 / 자료 / 채택 / 기각 / 덜어낸 것 / 대상 아닌 것 / 미검증 / 바꾼 파일. record.md of the sz:evolve skill says what each holds
exit 1
```

## 3. `## 미검증`을 지운 사본

```
the record is not whole: 8 of 9 sections (<사본>)
  ## 미검증 is not there: what could not be shown, sources not found inside the window, figures chosen and why
the headings are written exactly so and in this order: 실패 기록 / 오늘과 창 / 자료 / 채택 / 기각 / 덜어낸 것 / 대상 아닌 것 / 미검증 / 바꾼 파일. record.md of the sz:evolve skill says what each holds
exit 1
```

## 4. `## 채택`을 `## 기각` 뒤로 옮긴 사본

```
the record is not whole: 8 of 9 sections (<사본>)
  ## 기각 is not in its place among the others: what was not taken, and why
the headings are written exactly so and in this order: 실패 기록 / 오늘과 창 / 자료 / 채택 / 기각 / 덜어낸 것 / 대상 아닌 것 / 미검증 / 바꾼 파일. record.md of the sz:evolve skill says what each holds
exit 1
```
