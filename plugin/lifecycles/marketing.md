# marketing
돈을 낼 사람에게 제품을 어떻게 알려 사게 할지와 그때 쓸 글과 그림.
runs: 없음. 이 절차로 끝까지 간 적이 없는 초안 (2026-12-03)

## brief
goal: 누가 언제 이 제품을 찾는지, 지금은 무엇을 쓰고 무엇에 돈을 내는지가 근거와 함께 있고, 그 사람에게 이 제품이 무엇이며 지금 쓰는 것과 무엇이 다른지가 한 문서에 있다
artifact: marketing/brief.md
done:
- judge: 인용한 말과 수치가 적힌 출처에 실제로 있다
- ask: 주인이 브리프를 읽고 이 말로 간다고 했다
- judge: 주인의 말은 친 그대로 인용돼 있고, 주인이 하지 않은 말은 제안이나 요약으로 표시돼 있다
refs: refs/owner.md

## prototype
goal: 본개발 전에 방향을 확인하는 시안이다. 주인이 내보낼 글과 그림 가운데 하나를 내보낼 모양 그대로 직접 볼 수 있다
artifact: marketing/prototype/**
done:
- ask: 주인이 시안을 보고 이 방향이라고 했다
refs: refs/owner.md, refs/tools.md

## spec
goal: 실제 결과물에 들어가야 하는 것 전부가, 만드는 쪽이 따로 정할 것이 남지 않을 만큼 기록돼 있다. 기록은 문서 한 장이 아니라 부분들의 묶음이고, 부분의 형태는 그 부분이 정하는 내용이 고른다. 결과물이 그대로 가져다 쓸 수 있는 부분은 가져다 쓸 수 있는 형태다. 묶음에 무엇무엇이 있는지와 이번에 만들지 않는 것을 적은 목록이 하나 있고(marketing/spec.md), 주인이 그 목록에서 모든 부분을 볼 수 있다
artifact: marketing/spec.md, marketing/spec/**
done:
- judge: 목록과 부분들만 받은, 만들지 않은 사람이 이 결과물을 만든다고 할 때, 돈을 낼 사람이 알아챌 것 가운데 스스로 정해야 하는 것이 없다
- judge: 부분들이 서로 어긋나지 않는다: 같은 것을 두 부분이 다르게 말하지 않고, 숫자에서 나온 그림이나 요약은 그 숫자에서 다시 계산한 것과 같다
- judge: 부분마다 그 내용을 직접 보고 판단할 수 있는 형태다: 모습을 정하는 부분은 글이 아니라 그림이고, 수치의 흐름을 정하는 부분에는 그 수치에서 그린 그래프가 있고, 화면의 동작을 정하는 부분은 눌러 볼 수 있다
- ask: 주인이 목록을 보고 빠진 부분이 없다고 했고, 주인만 정할 수 있는 것에 답했다
  on: marketing/spec.md
- judge: 브리프가 든, 사람들이 지금 돈을 내는 비슷한 것에는 정해져 있는데 이 묶음에는 없는 것이 없다
- judge: 부분마다 결과물에서 참인지 거짓인지 볼 수 있는 내용이다. 바람이나 방침만 적힌 부분이 없다
- judge: 주인만 정할 수 있는 것은 질문으로 따로 모여 있고, 주인이 하지 않은 말은 제안으로 표시돼 있다
refs: refs/owner.md, refs/tools.md

## build
goal: 명세의 목록에 있는 글과 그림이 전부 내보낼 수 있는 모양으로 있고, 돈을 낼 사람 앞에 그대로 내놓을 수 있는 수준이다
artifact: marketing/assets/**, marketing/measure.md
done:
- judge: 모든 주장에 브리프의 근거가 있고, 제품이 하지 않는 것을 한다고 말하지 않는다
- judge: 명세와 내보낼 것이 양쪽으로 같다: 목록의 부분마다 그 글과 그림이 있고, 내보낼 글과 그림은 모두 목록에 있다
  on: marketing/assets/**, marketing/spec.md, marketing/spec/**
- judge: 내보낸 것이 있으면, 내보낸 뒤 잰 값이 명세의 목표와 나란히 있다
  on: marketing/measure.md, marketing/spec.md, marketing/spec/**
refs: refs/owner.md, refs/tools.md
