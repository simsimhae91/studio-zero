# promo-video
본 사람이 제품이나 게임에 돈을 내러 가게 하는 짧은 영상 파일.
runs: 없음. 이 절차로 끝까지 간 적이 없는 초안 (2026-12-03). 어떤 수단이 이 Mac 에서 파일까지 나오는지도 첫 실행에서 확인한다

## message
goal: 돈을 낼 누구에게 무엇을 말하고, 보고 나서 어디로 가서 무엇에 돈을 내게 하려는지가 한 문장씩 있다
artifact: video/message.md

## script
goal: 장면마다 화면에 보이는 것, 글이나 말, 초 단위 길이가 있다
artifact: video/script.md
refs: refs/owner.md

## board
goal: 장면마다 정지 화면 한 장이 있다
artifact: video/board/**
done:
- ask: 주인이 장면들을 보고 이 방향이라고 했다
refs: refs/owner.md, refs/tools.md

## cut
goal: 요청한 길이와 화면 크기의 영상 파일이 있다
artifact: video/out/**
done:
- judge: 영상만 본 사람이 무엇을 파는지와 어디서 사는지 말할 수 있다
- judge: 파일의 길이와 화면 크기가 요청과 같다
- judge: 장면마다 뽑은 정지 화면에서 글자가 잘리거나 겹치지 않고, 처음 몇 초 안에 message 의 말이 보인다
refs: refs/video-facts.md, refs/tools.md
