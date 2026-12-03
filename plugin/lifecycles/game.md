# game
아이디어에서 돈을 받고 팔 수 있는 게임까지.
runs: 이 형식으로는 아직 없음. 이전 하네스로 2026-12-01 dots-game 에서 기획과 플레이 장면 시안까지 나왔고(주인의 Codex 실행), 2026-12-02 에 기획 단계만 한 번 더 돌림. 2026-11-24 ghost-mart(Unity 3D 4인)는 이 Mac 에서 보인 만큼 확인함. 시안 승인에서 빌드와 1,000번 시뮬레이션까지 끝까지 간 기록은 없음

## brief
goal: 누가 어디서 하는지, 그 사람이 지금 돈을 내는 비슷한 게임과 이 게임에 돈을 내는 이유, 어디서 어떻게 팔고 돈을 받는지, 첫 3초에 무엇을 보고 무엇을 누르는지, 한 번의 플레이가 어떻게 끝나고 왜 다시 하게 되는지, 이번에 만들지 않는 것이 한 문서에 있다
artifact: .sz/brief.md
done:
- ask: 주인이 브리프를 읽고 맞다고 했다
- judge: 주인의 말은 친 그대로 인용돼 있고, 주인이 하지 않은 말은 제안이나 요약으로 표시돼 있다
refs: refs/owner.md

## world
goal: 게임이 벌어지는 세계의 기둥과 설정집이 있다
artifact: world/pillars.md, world/bible/**
refs: world.md

## story
goal: 게임의 이야기가 전제, 개요, 장으로 있다
artifact: novel/premise.md, novel/outline.md, novel/chapters/**
refs: novel.md

## design
goal: 매 루프 플레이어가 무엇 사이에서 고르는지, 스무 번째 플레이가 두 번째와 어디서 다른지, 한 번의 플레이가 구간마다 어떻게 조이고 풀리는지, 만들 내용물의 종류와 개수, 수치와 그 목표, 사건마다의 손맛 값이 한 장에 있다
artifact: .sz/game.md
done:
- judge: 매 루프에 플레이어가 고르는 것이 있고, 어느 쪽을 골라도 포기하는 것이 있다
- judge: 내용물이 종류마다 개수와 실제 행 몇 줄로 적혀 있고, 적마다 플레이어가 그 앞에서 다르게 하는 것이 적혀 있다
- judge: 한 번의 플레이가 구간마다 얼마나 누르고 얼마나 자주 고르게 하는지, 가장 높은 곳, 끝날 때 다음을 기대하게 남는 것이 적혀 있다
- judge: 화면 없이 돌린 시뮬레이션이 보여야 할 목표(빌드마다 끝내는 비율의 범위, 숫자만 올리면 막히는 곳, 한 번의 플레이 길이)가 숫자로 적혀 있다
refs: refs/game-facts.md, refs/tools.md

## art
goal: 게임의 인물, 장소, 물건의 모습을 정한 그림이 있다
artifact: art/direction.md, art/sheets/**, art/selected/**
refs: concept-art.md

## prototype
goal: 본개발 전에 방향을 확인하는 시안이다. 주인이 파일 하나로 장면 하나를 직접 플레이할 수 있다: 첫 3초, 이어서 코어 루프 한 바퀴(선택, 결과, 다음 선택), 다시 시작, 설명 없이 보이는 점수나 상태
artifact: .sz/prototype.html
must:
- ask: 주인이 시안을 플레이해 보고 이대로 만들라고 했다
done:
- judge: 첫 3초 안에 튜토리얼 없이 무엇을 누를지 보인다
- judge: 선택, 결과, 그 결과를 보고 하는 다음 선택까지 실제 규칙으로 돌고, 다시 시작이 된다
- judge: 고르기 전에 플레이어가 지금 어디쯤이고 다음에 무엇이 오는지 화면에 보인다
- judge: 화면 전체가 게임 공간이고 고르는 것도 그 안의 물건이다. 앱 머리줄, 페이지 제목, 장면 아래 카드 패널이 없다
refs: refs/owner.md, refs/game-facts.md, refs/tools.md

## build
goal: 브리프가 정한 전체 분량의 게임이 이 폴더에서 실제로 돌아가고, 돈을 낼 사람 앞에 그대로 내놓을 수 있는 수준이며, 승인된 시안이 있으면 그 모습이고, 규칙을 화면 없이 돌려 잰 결과가 있다
artifact: **, !world/**, !novel/**, !art/**, !video/**, .sz/balance.md
must:
- judge: 만들지 않은 사람이 게임을 켜면 첫 3초 안에 튜토리얼 없이 무엇을 누를지 안다
- judge: 코어 루프 한 바퀴가 1분 안에 끝나고, 다시 시작이 기다림 없이 된다
- judge: 내용물이 브리프나 설계가 정한 전체 분량만큼 있고, 시안의 견본 수치에 머물러 있지 않다
- judge: 임시로 넣은 그림이나 글이 남아 있지 않다
- judge: 만들지 않은 사람이 돈을 낼 사람으로 게임을 처음 켜서, 한 번의 플레이를 끝까지 하고 브리프가 정한 돈 내는 곳에 닿는 데까지 막히지 않는다
- judge: 게임의 규칙을 화면 없이 1,000번 이상 돌린 승률, 막다른 곳, 수치가 평평해지는 곳이 실행이 찍은 숫자로 .sz/balance.md 에 있고, 그 숫자를 낸 명령이 적혀 있다
done:
- judge: 브리프가 든 비슷한 게임과 나란히 놓으면, 이 게임에 돈을 낼 이유가 실제로 보인다
- judge: 화면이 주인이 승인한 시안과 같은 모습이다
- judge: 설계에 수치 목표가 있으면 잰 값이 목표 옆에 있고, 벗어난 곳이 적혀 있다
refs: refs/owner.md, refs/game-facts.md

## trailer
goal: 게임을 알리는 짧은 영상 파일이 있다
artifact: video/message.md, video/script.md, video/board/**, video/out/**
refs: promo-video.md
