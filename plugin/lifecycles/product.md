# product
한 줄 아이디어에서 주인이 실제로 쓸 수 있는 제품까지.
runs: 이 형식으로는 아직 없음. 같은 순서(브리프, 시안, 구현, 만들지 않은 눈)는 이전 하네스로 2026-11-12~12-02 에 여러 번 돌림

## brief
goal: 누구의 어떤 순간을, 지금 쓰는 것 대신, 어떤 결과 하나로 푸는지와 이번에 만들지 않는 것이 한 장에 있다
artifact: .sz/brief.md
done:
- ask: 주인이 브리프를 읽고 맞다고 했다
- judge: 주인의 말은 친 그대로 인용돼 있고, 주인이 하지 않은 말은 제안이나 요약으로 표시돼 있다
refs: refs/owner.md

## prototype
goal: 브리프의 한 흐름을 주인이 파일 하나로 직접 눌러 볼 수 있다. 게임이면 첫 3초와 코어 루프 한 바퀴를 플레이할 수 있다
artifact: .sz/prototype.html
must:
- ask: 주인이 시안을 눌러 보고 이대로 만들라고 했다
done:
- judge: 누를 수 있는 것은 모두 반응하고, 화면의 글은 브리프의 말이며 채움 글이 없다
refs: refs/owner.md, refs/tools.md

## build
goal: 이번에 만들기로 한 것 전부가 이 폴더에서 처음부터 끝까지 실제로 돌아가고, 승인된 시안이 있으면 그 모습이다
artifact: **
must:
- judge: 만들지 않은 사람이 제품을 실제로 켜서, 이번에 만들기로 한 흐름을 처음부터 끝까지 갈 수 있다
done:
- judge: 화면이 주인이 승인한 시안과 같은 모습이다
- judge: 보고가 됐다고 말한 것은 실제로 돌려 본 것이고, 돌려 보지 못한 것은 확인 못 함과 이유로 적혀 있다
refs: refs/owner.md, refs/tools.md
