# 쓸 수 있는 도구 (이 Mac)

단계가 필요로 할 때 꺼내 쓴다. 거쳐야 하는 단계가 아니고, 쓰지 않아도 완료를 막지 않는다.

- 한 줄이 도구 하나다. 새로 쓸 수 있게 된 것은 맞는 표에 한 줄을 더한다.
- 이 파일은 주인의 승인을 받아 고친다. 세션은 더할 줄이나 바뀐 상태를 응답 끝에 제안하고 기다린다.
- 적지 않는 것: Claude Code 에 원래 있는 도구, 한 번 쓰고 말 명령, 키의 값(이름만 적는다).
- 상태에는 날짜를 적는다. '설치됨'은 있는 것만 본 것이고, '돌려 봄'은 그날 실제로 써 본 것이다.

2026-12-03 에 저장소 루트의 `TOOLS.md` 를 이 파일로 옮겼다 (주인 승인).

## 1. 명령과 프로그램

| 도구 | 쓰임 | 부르는 법 | 상태와 제약 |
|---|---|---|---|
| sz-refs | 레퍼런스 창고에서 찾고, 새로 가져온 것을 넣는다 | `sz-refs find [단어…] [--kind …] [--platform …]`, `kinds`, `show <id>`, `add --kind … --product … --what "…" --file <그림> --link <출처>` | 돌려 봄 2026-12-03 (창고 170개 읽음). 넣을 때는 `~/.studio-zero` 에 쓰므로 명령 샌드박스 밖 |
| sz-film | 영상, 프레임 폴더, Steam 트레일러를 프레임 시트와 잰 값으로 바꾼다. 모델은 정지 화면만 본다 | `sz-film sheet <영상\|폴더\|주소\|steam:<앱 번호>> --out <폴더> [--at <초>]`, `measure`, `probe <영상> [--expect WxH] [--min-sec s]`, `fetch` | 돌려 봄 2026-12-03 (산나비 트레일러 103초를 12초에 시트 2장으로). `ffmpeg`·`ffprobe` 8.1 필요. 잰 값의 정의는 이전 하네스와 같다 (`refs/game-facts.md`) |
| sz-image | 주인이 이미 내고 있는 ChatGPT 구독의 codex 로 그림 한 장을 만든다 | `sz-image make --prompt "<용도·배경·피사체·스타일·제약 순>" --out <경로>.png [--size WxH] [--edit <그림>] [--subject-ref <그림>] [--style-ref <그림>] [--allow-text] [--transparent]` | 돌려 봄 2026-12-10 (codex 0.171.0, `--ignore-user-config --ephemeral`, `-i` 다중 레퍼런스·`--edit` 원본 크기 상속·비율 유지 커버 크롭·`--allow-text`·`--transparent` RGBA 검증을 실제 15건으로 확인). 명령 샌드박스 밖, 백그라운드로. 크기는 1024x1024, 1600x900, 1200x630, 1080x1350, 1080x1920, 512x512(`--edit` 시 생략하면 원본 유지). 기본은 글자 금지이며 영문 따옴표 문구만 `--allow-text` 로 허용 |
| sz-pixel | 도트 그림과 스프라이트 시트에서 고칠 곳을 센다(색 수, 거의 같은 색, 반투명, 외톨이 픽셀, 프레임 사이 발 기준선, 움직이는 곳 밖에서 바뀐 픽셀). 생성한 '도트풍' 그림의 격자를 찾아 칸마다 가장 많은 색으로 진짜 도트로 되돌린다(원본의 투명 배경은 투명으로 남는다) | `sz-pixel audit <png\|폴더>… [--frames N \| --cell W] [--json]`, `sz-pixel snap <입력> <출력> [--key RRGGBB] [--palette "#hex …"] [--json]` | 돌려 봄 2026-12-14 (rigged 시트 218장을 같은 정의의 시제품 Python 과 대조해 차이 0, 테스트 10개). 2026-12-16 snap 고침(첫 줄·칸 보존, 원본 알파 반영, 빈 곳 경계도 격자 탐지에 씀): 실제 투명 스프라이트 40개를 2·3·4배로 키워 모두 복원, 실제 생성 원본 49장에서 격자 간격·적합도 불변, 테스트 14개. 의존성 없음(node:zlib). 합격선은 넣지 않았다: 수치를 보고 사람이나 판정자가 정한다. 외톨이 비율은 점수가 아니다(`refs/game-facts.md`). 폴더를 돌 때 시트마다 프레임 수가 다르면 따로 부른다 |
| OrbStack 2.2.5 | 컨테이너 | `orb`, `docker` | 설치됨 2026-12-03. 명령 샌드박스 안에서는 닿지 않는다 |
| Godot 4.6.2 | 게임 엔진 | `~/.local/bin/godot` | 돌려 봄 2026-12-06 (rigged 에서 실행·빌드) |
| Unity 6000.3.29f1 | 게임 엔진 | Unity Hub, 세션의 unity 스킬 | 설치됨 2026-12-03. 2026-11-24 에 1인칭 3D 4인 협동을 이 Mac 에서 만들어 본 기록이 있다 (`refs/game-facts.md`) |
| Aseprite 1.3.18.6 | 도트 그림과 스프라이트 | 세션의 aseprite 연결, 또는 `/Applications/Aseprite.app/Contents/MacOS/aseprite -b …` | 연결 확인 2026-12-03: Claude Code 와 Codex 양쪽 (`~/.local/share/aseprite-mcp`) |
| Laigter | 2D 도트·스프라이트 노멀맵을 헤드리스로 생성한다 | `~/.local/bin/laigter --no-gui -d <입력폴더> -n -l <출력폴더> --flatten` (`/Volumes/DEV-SSD/Tools/laigter.app/Contents/MacOS/laigter`) | 돌려 봄 2026-12-14 (1장 56.2ms·10장 481.6ms, 명령 샌드박스 밖, 외장 SSD 연결 필요). 사실은 `refs/game-facts.md` |
| sz-keys | 키체인의 주인 키를 이름으로 명령에 넘긴다. 값은 출력에서 가려진다 | `sz-keys list`, `need <id>…`, `run <NAME>=<id>… -- <명령>…`. 넣기(`set`)는 주인만 | 돌려 봄 2026-12-03. 명령 샌드박스 밖 |
| sz wait | 5회 실패(`capped`) 알림이 나간 막는 `judge` 줄의 `ntfy` 답장(`<nonce> yes\|no`)을 받아 장부에 반영한다 | `sz wait [<id>…] [--timeout <초>] [--once]` | 돌려 봄 2026-12-10(실제 `https://ntfy.sh` 발송·모바일 1탭 회신·`sz wait --once` 반영 확인). 터미널·명령 샌드박스 밖. 키체인 `notify/ntfy/reply-topic` 필요 |
| sz-login | 카카오·Google 로그인 중계와 백엔드 등록 | `sz-login address`, `register --api <주소> [--dir <폴더>]`, `relay start\|stop\|status` | 중계 켜고 끄기 돌려 봄 2026-12-03. 사람 로그인은 새 도구로 안 해 봄. 사실은 `refs/login.md` |
| Supabase CLI 2.122.0 | 이 Mac 에서 도는 Supabase 스택 | `supabase …`. 띄우고 내리는 절차와 로그인 연결은 `refs/login.md` 의 'Supabase 로컬 스택' | 설치됨 2026-12-03. 명령 샌드박스 밖, OrbStack 이 켜져 있어야 한다. 지금 플러그인의 절차로 끝까지 띄워 본 적은 없다 |
| Blender 5.2.1 LTS | 3D | 세션의 blender 연결 | 설치됨 2026-12-03. 연결은 Claude Code 와 Codex 양쪽에 설정돼 있다. 그림·영상·3D 생성 기능은 돈이 들어 주인이 요청할 때만 쓴다 |

## 2. 자료와 연결

| 대상 | 쓰임 | 닿는 법 | 상태와 제약 |
|---|---|---|---|
| 레퍼런스 창고 | 이전 작업에서 가져온 제품 화면·게임 프레임과 본 것 메모 | `~/.studio-zero/references/` (`sz-refs`) | 사용 가능 2026-12-03: 170개, 72종류, 마지막 추가 2026-12-02. 저장소 밖에 있고 커밋하지 않는다 |
| Mobbin | 출시된 앱·웹 화면과 흐름 검색 | 세션의 Mobbin 연결 | 사용 가능 2026-12-03 (검색 응답). 구독 필요. 헤드리스 `claude -p` 에는 없었다 (2026-11-17) |
| Refero | 출시된 웹·앱 화면과 스타일 검색 | 세션의 refero 연결 | 사용 가능 2026-12-03 (검색 응답). 한국 앱은 찾지 못했다 (2026-11-17) |
| Steam 상점 | 비슷한 게임의 화면과 트레일러 | `sz-film sheet steam:<앱 번호>` | 돌려 봄 2026-12-03 |
| 게임 기획 책 볼트 | 『몰입을 설계하는 게임 기획』. 난이도, 전투 수치, 감정 연출, 페이싱, 성장, 보상, 과금을 정할 때 책의 해당 절을 근거로 쓴다 | 먼저 `/Volumes/DEV-SSD/Archives/pdfs/몰입을 설계하는 게임 기획_개발참고.md`(작업별 지도), 볼트는 같은 폴더의 `몰입을 설계하는 게임 기획_obsidian/` | 사용 가능 2026-12-03 (노트 168개). 외장 SSD 가 연결돼 있어야 한다. 읽기만 한다 |
| 저장된 키 | 카카오·구글 로그인, 공공데이터, 모델, ntfy 알림 | macOS 키체인 서비스 `studio-zero`: `login/kakao/client-id`, `login/kakao/client-secret`, `login/google/client-id`, `login/google/client-secret`, `data/data-go-kr/service-key`, `model/anthropic/api-key`, `notify/ntfy/server`, `notify/ntfy/topic`, `notify/ntfy/reply-topic`, `notify/ntfy/token` | 있음(기존 6개 2026-12-03 확인), `notify/ntfy/server`·`notify/ntfy/topic`·`notify/ntfy/reply-topic`·`notify/ntfy/token`은 주인이 `sz-keys set`으로 등록. 값은 읽지 않고 키체인을 직접 조회하지 않는다 |

## 3. 고르는 순서

- 레퍼런스: 창고와 실시간 검색(앱·웹은 Mobbin·Refero, 게임은 Steam)을 함께 쓴다. 게임 레퍼런스에는 Mobbin·Refero 를 쓰지 않는다(rigged 실측). 창고에서만 나온 결과로 끝내지 않는다. 실시간 검색이 응답하지 않으면 결과에 그 한계를 적고, 위 표의 상태 갱신을 주인에게 제안한다. 무엇을 채택할지는 실제로 본 자료와 일의 목적으로 판단한다. (주인 결정 2026-12-03, 게임 배제는 2026-12-07)
- 그림: `sz-image`(구독)로만 만든다. 장당 돈이 나가는 그림 API 는 쓰지 않는다. (주인 결정 2026-11-17)
- 도트 스프라이트: 캐릭터는 `sz-image` 로 생성해서 시작한다. (주인 결정 2026-12-03. 세 방법을 잰 기록은 `refs/game-facts.md`)

## 4. 지금 안 되는 것

- 카카오·구글 로그인: 도구는 옮겨 왔고 키 넘기기와 중계는 확인했다 (2026-12-03). 사람이 끝까지 로그인하는 것은 새 도구로 안 해 봄
- 브라우저에서 도는 시안을 프레임마다 녹화하기: 없음 (2026-12-03). 브라우저 도구로 찍은 프레임 폴더나 화면 녹화 파일을 `sz-film` 에 넣는다.
- Codex 에서 sz 의 게이트: `codex -p sz`(0.177.4, 2026-12-16)에서 `SessionStart`·`UserPromptSubmit`·`PreToolUse`·`Stop` 훅 동작을 확인했다. `sz:judge` 서브에이전트 fallback 과 `sz heard` 는 Claude Code 전용이다.
- 이전 하네스의 `sz-eyes`: 없음 (2026-12-04). 이전 하네스로 만든 프로젝트의 스크립트가 이 명령을 부르면 돌지 않는다. 키 넘기기는 `sz-keys run`, 로그인 중계는 `sz-login`, Supabase 띄우기는 `refs/login.md` 의 절차로 한다. 브라우저를 띄워 누르고 화면을 남기는 명령은 없다.
