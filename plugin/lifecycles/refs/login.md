# 로그인 사실 (카카오·Google)

모델이 모를 수 있는 것만 날짜와 출처와 함께 적는다. 경로는 `archive/main-2026-12-03` 브랜치의 것이다(`git show archive/main-2026-12-03:<경로>`). 키의 값은 어디에도 적지 않는다. 도구 `sz-keys`, `sz-login` 은 2026-12-03 에 옮겨 왔고, 그날은 가짜 키체인과 가짜 백엔드로만 시험했다.

## 이 Mac 에서 도는 방식
- 제공자마다 주인의 개발자 앱 하나를 이 Mac 에서 만드는 모든 제품이 같이 쓴다. 출하하는 제품은 자기 앱을 따로 만든다. (주인 결정 2026-11-14, `packages/daemon/src/vault/KeychainVault.ts`, `docs/guides/studio-zero/shared-login-apps.html`)
- 키는 키체인 서비스 `studio-zero` 의 `login/kakao/client-id`, `login/kakao/client-secret`, `login/google/client-id`, `login/google/client-secret` 이다. 있는지는 `sz-keys need …` 로 보고, 서버에는 `sz-keys run <NAME>=<id>… -- <명령>` 으로 환경 변수로만 준다. client id 는 공개되는 값이라 브라우저로 가도 되고, 시크릿은 서버에만 간다. (`packages/eyes/src/secrets.ts`, `plugin/skills/backend/arms/login-kakao.md`)
- 제공자는 등록된 주소와 글자 하나까지 같은 곳으로만 사람을 돌려보내고, 제품마다 포트가 다르다. 그래서 등록된 주소는 중계의 것 하나다: `http://localhost:49210/oauth/callback` (http, localhost, 끝에 / 없음. `sz-login address`). 주인이 2026-11-17 에 두 콘솔에 넣었다("49210 둘다 추가했습니다"). 제품 자기 주소를 등록해 달라고 주인에게 묻지 않는다. 49200 은 이전 데몬의 주소다. (`packages/eyes/src/login.ts`)
- 중계는 `sz-login relay start`, 백엔드 등록은 `sz-login register --api <주소> --dir <제품 폴더>`(중계가 꺼져 있으면 켠다). 둘 다 명령 샌드박스 밖에서. 중계는 돌아온 사람의 `state` 로 그 로그인을 시작한 등록된 백엔드를 찾고, 답하지 않는 백엔드는 목록에서 뺀다. Mac 을 다시 켜면 꺼져 있다. 파일은 `~/.studio-zero/logins/` 의 `backends.json`, `relay.json`, `relay.log`. (`packages/eyes/src/login-relay.ts`)

## Supabase 로컬 스택 (이전 하네스의 `sz-eyes supabase start` 가 하던 것)
- stack 모드로 띄운다: `SUPABASE_EXPERIMENTAL_STACK=1 SUPABASE_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1`. 중계는 `supabase-<project_id>-database-*` 컨테이너에 `auth.flow_state` 를 물어 사람을 `<API_URL>/auth/v1/callback` 으로 넘긴다(클래식 이름 `supabase_db_<id>` 도 찾지만 실제 스택으로는 안 해 봄). OrbStack 에 `/var/run/docker.sock` 이 없으면 `DOCKER_HOST=unix://$HOME/.orbstack/run/docker.sock`. (`packages/eyes/src/engine.ts`)
- `supabase/config.toml` 에는 키가 있는 제공자만 이렇게 적는다. google 도 같은 모양(`SZ_LOGIN_GOOGLE_CLIENT_ID`, `SZ_LOGIN_GOOGLE_SECRET`). `[auth]` 의 `additional_redirect_urls` 에 `"http://localhost:*", "http://localhost:*/**", "http://127.0.0.1:*", "http://127.0.0.1:*/**"` 를 더한다(제품이 매번 다른 포트로 뜬다). (`packages/eyes/src/login.ts` 의 withLogins)
  ```toml
  [auth.external.kakao]
  enabled = true
  client_id = "env(SZ_LOGIN_KAKAO_CLIENT_ID)"
  secret = "env(SZ_LOGIN_KAKAO_SECRET)"
  redirect_uri = "http://localhost:49210/oauth/callback"
  ```
- 이전 도구는 client_id 를 값 그대로 적었다(공개되는 값). 설치된 CLI 2.122.0 의 `supabase start --help` 는 값에 `env(NAME)` 을 쓸 수 있다고 하지만, client_id 에 써서 띄워 본 적은 없다(2026-12-03).
- 이전 도구가 적어 둔 설정(`# >>> Studio Zero logins` 와 `# <<< Studio Zero logins` 사이, client_id 는 값, secret 은 `env(SZ_LOGIN_KAKAO_SECRET)`·`env(SZ_LOGIN_GOOGLE_SECRET)`)은 그대로 쓸 수 있다. 그 스택에는 시크릿 이름 둘만 주면 된다: `sz-keys run SZ_LOGIN_KAKAO_SECRET=login/kakao/client-secret SZ_LOGIN_GOOGLE_SECRET=login/google/client-secret -- supabase …`. (`packages/eyes/src/login.ts` 의 withLogins, 2026-12-04 에 이전 도구로 만든 프로젝트의 설정에서 확인)
- 띄우기: `sz-keys run SZ_LOGIN_KAKAO_CLIENT_ID=login/kakao/client-id SZ_LOGIN_KAKAO_SECRET=login/kakao/client-secret SZ_LOGIN_GOOGLE_CLIENT_ID=login/google/client-id SZ_LOGIN_GOOGLE_SECRET=login/google/client-secret -- supabase start --runtime docker --exclude studio,analytics --eager --output-format json`. 설정을 바꿨으면 먼저 `supabase stop`(떠 있는 스택은 띄울 때의 설정을 읽는다). 그 스택에 하는 `supabase` 명령은 모두 같은 `sz-keys run` 으로 감싼다. 그다음 출력의 `API_URL` 로 `sz-login register --api <API_URL>`. (`packages/eyes/src/supabase.ts`)
- `--eager` 가 없으면 스택은 1분 쉬면 서비스를 재운다. 2026-11-18 에 깨는 데 46초가 걸려 로그인이 빈 창에서 멈췄다. (`packages/eyes/src/supabase.ts`)
- `supabase stop` 은 폴더와 git 브랜치로 스택을 찾는다. 띄운 뒤에 브랜치가 바뀌었거나 폴더가 저장소가 됐으면 아무것도 찾지 못하고도 0 으로 끝난다. 2026-11-19 에 그렇게 남은 스택이 3시간을 더 돌았다. 그 폴더의 스택은 `~/.supabase/stacks/*/state.json` 의 `identity.projectRoot` 로 찾아 `supabase stop --stack-id <id> --output-format json` 으로 내리고, 답의 `stopped` 나 `not_running` 에 그 id 가 있는지 본다. (`packages/eyes/src/supabase.ts` 의 stacksOf·saysDown. `--stack-id`, `--runtime`, `--eager` 는 설치된 CLI 2.122.0 의 도움말에 stack 모드 환경변수를 준 때에만 나온다: 내리는 명령에도 같은 환경변수를 준다. 2026-12-04 에 도움말로 확인했고, 그렇게 내려 본 것은 아니다)
- 이 문은 이 Mac 에서 도는 스택에만 쓴다. 호스팅된 프로젝트(`--linked`, `--project-ref`, `login`, `link`, `db push` 같은 것)는 주인의 것이고, 주인이 자기 로그인으로 출시 절차에서 다룬다. (`packages/eyes/src/engine.ts` 의 hostedSupabaseCall)
- OrbStack 은 꺼져 있을 수 있다(`orb status`, 켜기는 `orb start`, 명령 샌드박스 밖). 켜면 전에 내리지 않은 스택의 컨테이너가 함께 올라온다: 2026-12-04 에 켰을 때 Supabase 컨테이너 15개가 따로 띄우지 않았는데 올라와 있었다. 띄우기 전에 `docker ps` 로 무엇이 돌고 있는지 본다.
- 카카오: Supabase 는 닉네임·프로필 사진·이메일을 기본으로 요청하고, 동의항목에 없는 것을 요청하면 카카오가 KOE205 로 거절한다. 이메일은 비즈 앱에서만 켜진다. (`shared-login-apps.html`)

## 제품 자기 서버 (2026-12-03 에 새로 생김, 실제 제공자로는 안 해 봄)
- 서버를 `sz-keys run KAKAO_CLIENT_ID=login/kakao/client-id KAKAO_CLIENT_SECRET=login/kakao/client-secret -- <서버 실행 명령>` 으로 띄운다. Google 은 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. (이름은 `arms/login-*.md` 의 것)
- 제공자로 보낼 때 `redirect_uri` 는 중계 주소, `state` 는 `sz-<register 한 포트>-<임의 문자 16자 이상>`. 중계는 그 사람을 `<api>/oauth/callback?code=…&state=…` 로 넘긴다. 서버는 쿠키의 state 와 맞춰 보고, 코드를 토큰으로 바꿀 때도 같은 `redirect_uri` 를 보낸다. register 한 주소의 호스트(127.0.0.1 이나 localhost)가 브라우저가 연 주소의 호스트와 같아야 쿠키가 따라온다.

## 한계 (`arms/login-kakao.md`, `arms/login-google.md`, `shared-login-apps.html`, 2026-11-14 확인)
- 카카오는 리다이렉트 주소를 10개까지만 받는다. Google 은 앱이 Testing 인 동안 Test users 에 넣은 계정만 로그인된다(100명까지).
- 동의 화면에는 공용 앱의 이름이 나온다. 제품 이름으로 보이려면 제품의 앱이 필요하다.
- 주소가 localhost 라 이 Mac 의 브라우저와 iOS 시뮬레이터에서만 된다. 실제 휴대폰은 제품이 공개 주소에 올라간 뒤에 된다.
- 사용자에게 알릴 것: 개인정보 처리방침에 로그인하는 곳과 넘겨받는 것(카카오: 닉네임·프로필 사진·이메일, 사람이 카카오 화면에서 동의한 만큼. Google: 이름·이메일·사진).

## 실제로 확인한 것과 안 한 것
- 2026-11-14: 이전 데몬(49200)으로 만든 제품에서 주인이 카카오와 Google 로 끝까지 로그인했다("카카오 구글 로그인 둘 다 됨"). (`packages/eyes/src/login.ts`)
- 2026-11-17: 중계(49210)와 시험 제품의 로컬 Supabase 스택으로 주인이 두 제공자 모두 끝까지 로그인했고, 스택의 `auth.users` 에 카카오와 Google 사용자가 생겼다(세션 기록, `~/.studio-zero/logins/relay.log` 03:35–03:38 UTC). 같은 날 밤 다이어트 앱에서 카카오로 끝까지 로그인했다(Google 은 그때 안 해 봄).
- `relay.log` 에는 2026-11-17 부터 11-27 까지 사람을 넘긴 기록이 44번 있다. 화면이 안 된다고 보여도 스택의 `auth.users` 를 먼저 본다(2026-11-17, 시험 페이지의 잘못이었다).
- 안 해 본 것: 실제 휴대폰, 제품 자기 서버 경로, `sz-keys`·`sz-login` 으로 실제 키체인과 실제 제공자, client_id 의 `env()`.

## 키가 없을 때 주인이 할 일 (`shared-login-apps.html`, 2026-11-14 의 콘솔 메뉴)
- 카카오(developers.kakao.com/console/app): 앱 생성 → [앱] > [일반] > [비즈니스 정보] > [개인 개발자 비즈 앱](본인인증과 앱 아이콘 필요, 사업자등록 불필요) → [카카오 로그인] > [사용 설정] ON → [동의항목] 닉네임·프로필 사진·이메일 → [앱] > [플랫폼 키] > [REST API 키] 의 리다이렉트 URI 에 중계 주소 → [클라이언트 시크릿] 발급, 활성화 ON. REST API 키가 client id 다.
- Google(console.cloud.google.com): 프로젝트 → Google Auth Platform > Get started(Audience: External) → Audience > Test users 에 로그인할 계정 → Clients > Create client, Web application, Authorized redirect URIs 에 중계 주소. 시크릿 전체는 만들 때 한 번만 보인다. 반영에 5분에서 몇 시간 걸린다.
- 넣기: `sz-keys need login/kakao/client-id login/kakao/client-secret login/google/client-id login/google/client-secret` 이 출력하는 순서와 줄을 주인에게 그대로 전한다. 키가 없는 동안은 이메일 로그인으로 만들고 제공자 단추는 설정 뒤에 둔다. 다른 제공자로 흉내 내지 않는다. (`plugin/skills/backend/SKILL.md` 5절)
- 안 될 때: 카카오 KOE006 주소 불일치, KOE205 동의항목, KOE004 로그인 꺼짐. Google redirect_uri_mismatch, access_denied(Test users 에 없음). `localhost:49210 에 연결할 수 없음` 은 중계가 꺼진 것이다.
