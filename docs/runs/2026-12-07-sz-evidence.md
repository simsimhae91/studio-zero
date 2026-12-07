# 2026-12-07 · sz 증거·라우팅 정돈

주인이 붙여 넣은 실행 지시서(Phase 0~4)를 브랜치 `refactor/sz-evidence` 에서 한 기록이다. 일은 이 저장소의 워크트리(`.claude/worktrees/sz-evidence`)에서 `sz start improve` 로 열었고, 계획·확인·조치는 그 일의 `.sz/improve/` 에 있다(`.sz/` 는 저장소가 무시한다). 여기에는 그 가운데 다음에 하네스를 고칠 때 읽을 것을 옮겼다.

## 바뀐 구조

| 자리 | 바뀐 것 |
|---|---|
| `engine/cli.mjs` `run()` | check 의 결과를 명령이 끝난 뒤의 버전에 적는다. 전 버전은 `was`. 바뀐 파일 이름과 `on:` 안내 |
| `hooks/gate.mjs` `recordOf()`/`reportOf()` | 넘긴 보고와 마지막 글 가운데 나중 것을 읽는다. 결과 줄에 `from` |
| `hooks/guard-others.mjs`, `guard-live.mjs` | 이름으로 고른 id 를 같은 명령 안의 kill 에 넘기는 것, 원격·변수 대상의 지우는 SQL, mongosh 의 지우는 호출 |
| `engine/core.mjs` `look()` | 한 번의 look 안에서 목록과 파일 해시를 한 번만. `openWork()` 로 닫힌 일은 파일을 보지 않음. `SZ_STATS=1` |
| `engine/core.mjs` `heardIn()`, `inFolder()` | 시작 전에 친 말을 목록(최근 20통)으로 두고, 이 폴더나 그 아래에서 친 말을 모두 친 순서대로 |
| `tools/image.mjs` | `--style-ref <그림>` |
| `lifecycles/refs/code.md` (새것, 9줄) | 코드나 스크립트를 쓰거나 고치는 일이 섞일 때만 읽는 증거 규칙 |
| `skills/run/SKILL.md` | "Which way in": 선반 11개로 가는 표, 코드가 섞이면 `refs/code.md` |
| `agents/judge.md` | 쓰이는 모양 그대로 보기, 근거 없는 문장은 통과가 아님, 요약과 줄인 실행은 일부, 도우미의 막는 지적은 버리지 않음 |
| `test/route.test.mjs`, `test/weight.test.mjs` (새것) | 진입 표가 선반과 맞는지, 읽는 글의 무게 |
| `plugin/README.md` | 132줄 → 87줄 |

## 전과 후

`.sz/improve/check.md` 의 표를 그대로 옮긴다.

| 잣대 | 전 | 후 |
|---|---|---|
| 시험 | 101개 전부 통과, 16.5초 | 119개 전부 통과, 18.7초 (검토 뒤) |
| 1.1 자기 파일을 쓰는 check | gate 두 번 모두 '이전 버전에서 봄', 명령 두 번 | gate 한 번에 지금 버전의 통과, 두 번째 gate 는 돌리지 않음 |
| 1.2 넘긴 보고(fail) 뒤의 글(pass) | 장부 fail | 장부 pass, `from: "text"` |
| 1.3 가드 | 거절할 10건 모두 exit 0 | 10건 exit 2, 통과할 11건 exit 0 |
| 1.4 프롬프트 훅 (2,220파일·43MB·23줄, 중앙값) | 열린 일 641ms, 닫힌 일 632ms | 30ms, 31ms |
| 1.4 멈춤 훅, 열린 일 | 651ms | 186ms (stat 2,200회, 읽기 2,200회, 목록 3번) |
| 3 시작 전 두 통으로 친 요청 | 장부에 둘째 말만 (`check.d1` exit 1) | 두 말 모두 친 순서대로 (`check.d1` exit 0) — `2026-12-07-fix-heard.md` |
| 사람용 글 | 157줄 | 112줄 (상한 120) |
| 세션이 읽는 글 전체 | 1,003줄 | 1,026줄 (상한 1,050) |
| 선반 하나에 세션이 읽는 최대 | 잰 적 없음 | `game` 256줄 (상한 300) |

지시서의 1.4 기준선(5.0~7.1초, `statSync` 50,600회)은 다른 기계의 값이다. 이 Mac 에서 같은 크기의 픽스처는 0.6초였고, 비용의 모양(줄마다 목록을 걷고 파일마다 stat)은 같았다.

## 워크스루 (격리된 임시 폴더, 훅은 손으로 먹임)

1. 비개발 일: 두 통의 말("…마감 할인으로 파는 한 화면", "결제는 현장 결제만. 앱 말고 웹으로.") 뒤 `sz start product` 에 두 말이 모두 들어감. `.sz/dive.md` 를 쓰고 판정 두 건을 훅에 먹여 dive.m1·m2 통과. `sz gate` 가 dive.m3 을 "주인의 말이 필요한 것"으로, asked 를 "다른 줄이 통과한 뒤에 볼 것"으로 보임. 주인이 없어 dive.m3 은 열린 채 두었다.
2. `refs/code.md` 를 읽는가: SKILL.md 만 읽고 "소설 3화 설정 수정"은 읽지 않고, "마케팅 랜딩 페이지 버튼 수정"은 읽는다. 처음 문장("code or scripts")으로는 웹 페이지가 코드인지 갈리지 않아, SKILL.md 와 `refs/code.md` 에 "웹 페이지의 마크업과 스타일도 코드다"를 더했다.

## 의도적으로 하지 않은 것

- `plugin/playbooks/`, `plugin/PRINCIPLES.md`: 새 층을 만들지 않는다(지시서 0.2). 공통 문서는 추상화하면 뻔한 말이 되고, 구체화하면 개발 아닌 분야와 부딪친다.
- `lifecycles/refs/codex.md`: Codex 판정은 주인이 꺼 둔 상태다(2026-12-03 "지금은 켜지않음").
- 프로세스 사이의 해시 캐시(`.sz/files.json`): 고친 뒤 멈춤 훅이 0.19초라 만들지 않았다. 실제 큰 프로젝트에서 1초를 넘으면 다음 일로 제안한다.
- `refs/game-facts.md` 에 레슨 더하기: 화풍 고정은 `sz-image --style-ref` 로, 실물을 보는 기준은 `judge.md` 로 갔다.
- `refs/owner.md`, 막는 줄(`must:`): 주인의 승인이 없다. `refs/tools.md` 는 주인이 승인한 뒤(아래 '주인의 결정' 3) 기존 줄에 녹여 고쳤다.

## 지시서와 다르게 한 것

`.sz/improve/plan.md` 의 'Claude 가 정한 것'에 이유와 함께 있다. 요약: 워크트리에서 함; 이 세션에 sz 플러그인이 없어 주인의 말은 `sz heard` 로 넣음; `refs/code.md` 와 `judge.md` 에서 괄호 속 나열과 한 게임의 항목을 뺌; 도우미의 지적은 열어 보고 넣거나 못 열었다고 적음; 다섯 훅 모두 닫힌 일에서 파일을 보지 않음; `sz start` 는 장부가 마지막으로 움직인 뒤의 말만; mongosh 의 지우는 호출도 가드.

## 이 일에서 일어난 실수

임시 폴더를 만들지 못한 채(`mktemp` 가 샌드박스에 막힘) 1.1 의 탐침이 워크트리 안에서 돌아, 1분 된 장부에 고아 기록 둘을 남기고 `.sz/lifecycle.md` 를 덮었다. 장부 사본을 스크래치에 두고 `.sz/` 를 지운 뒤 일을 다시 열었다. 뒤의 탐침은 스크래치 폴더 안인지 확인하고 돈다.

## 새 눈의 검토 (Opus, 읽기만, 2026-12-07)

커밋 14개를 결론 없이 넘기고 버그를 찾게 했다. 찾은 것과 한 것:

| 찾은 것 | 판단 | 한 것 |
|---|---|---|
| 프로젝트 위 폴더에서 연 세션의 말이 `sz start` 에 하나도 안 들어감 (이 브랜치가 만든 퇴행) | 맞음 | 이 세션의 말은 이 폴더, 아래, 위에서 친 것을 받는다. 옆 폴더는 여전히 안 받는다. 시험 추가(옛 코드에서 실패) |
| 기록이 뒤처지면 붙잡힌 옛 판정(fail)이 새 메시지(pass)를 이김 (퇴행) | 맞음 | 훅이 받은 메시지가 기록에 아직 없으면 가장 나중 것으로 먼저 읽는다. 시험 경우 추가(옛 코드에서 실패) |
| 검사가 도는 동안 다른 쪽이 고친 파일에도 통과가 붙음 | 맞음, 지시서가 고른 교환 | 규칙은 두고 안내를 바로 씀: "검사가 도는 동안 바뀌었다 … 검사 명령이 쓴 파일이 아니면 다시 돌린다". `LIFECYCLE.md` 에 이미 한계로 적혀 있다. 주인이 정할 것으로 넘김 |
| 장부가 빈 첫 `sz start` 가 앞서 친 말 최대 20통을 요청으로 넣음 | 맞음, 지시서의 규칙 | 그대로 둠. 보고에 교환으로 적음 |
| guard-live: URI 의 `host=`·여러 호스트, mongosh `-p` 뒤 `--host`, `env PGHOST=`, `PGSERVICE`·`service=`, `bash -e -c` | 맞음 (옛 코드도 놓침) | 모두 거절. 시험 추가 |
| guard-others: `kill $(pgrep -P $$)`, `ps -p` 등 안전한 것 거절, 두 단계 kill 놓침, 긴 입력에 세제곱 시간(10KB 7초) | 맞음 | 이름으로 고르는 것(pidof, `-P` 없는 pgrep, 모든 프로세스를 늘어놓는 ps·jps)과 kill 이 한 명령에 있으면 거절하는 함수 하나로 바꿈. 같은 꼴의 20KB 입력에 훅 전체 0.03초 |
| `--style-ref` 그림을 codex 가 그대로 돌려주면 새 그림으로 침, 복사 실패 시 임시 폴더가 남음 | 맞음 | 바이트가 같으면 결과로 치지 않음, 복사를 `try` 안으로. 시험 추가 |

## 주인의 결정 (2026-12-07 15:47, 이 세션에서 친 말)

1. gate 가 검사 뒤의 버전에 결과를 적는 것: 유지.
2. 장부가 빈 첫 `sz start` 가 앞서 친 말을 최대 20통 넣는 것: 유지.
3. `refs/tools.md` 갱신 세 건: 승인. `sz-image` 줄에 `--style-ref`, Godot 4.6.2 "돌려 봄 2026-12-06 (rigged 에서 실행·빌드)", 게임 레퍼런스에서 Mobbin·Refero 배제(rigged 실측). 기존 줄에 녹여 50줄 그대로.
4. `game.md` 의 build 보강: 보류. 다음 게임 빌드의 판정 결과를 보고 정한다.
5. 프로세스 사이의 파일 해시 캐시: 안 함.

## 탐침 스크립트

1.1 (`probe-gate.sh <cli.mjs>`):

```sh
#!/bin/sh
# usage: probe-gate.sh <cli.mjs>  — check that writes into what it looks at
set -e
SZ="$1"; S=/private/tmp/claude-501/s/502242830634/scratchpad
d=$(mktemp -d "$S/probe/gate.XXXX") || exit 9
cd "$d" || exit 9
case "$PWD" in "$S"/probe/*) ;; *) echo "not in probe dir"; exit 9;; esac
mkdir -p .sz out
cat > .sz/lifecycle.md <<'EOF'
# probe
probe
runs: 없음
## make
goal: out/ 에 파일이 하나 있다
artifact: out/**
must:
- check: node make.mjs
EOF
cat > make.mjs <<'EOF'
import { writeFileSync } from 'node:fs';
writeFileSync(`out/app-${Date.now()}.txt`, 'x');
EOF
node "$SZ" start >/dev/null; printf x > out/app.txt
echo "--- gate 1"; node "$SZ" gate | head -4
echo "--- gate 2"; node "$SZ" gate | head -4
echo "--- status"; node "$SZ" status | sed -n 4,5p
echo "runs of make.mjs: $(( $(ls out | wc -l) - 1 ))"
cd /; rm -rf "$d"
```

1.3 (`probe-guards.mjs <hooks 폴더>`):

```js
import { spawnSync } from 'node:child_process';
const [hooks] = process.argv.slice(2);
const refuse = { 'guard-others': ['kill $(pgrep -f "next dev")', 'pgrep -f vite | xargs kill', `ps aux | grep -v grep | grep "next dev" | awk '{print $2}' | xargs kill -9`, 'kill -9 $(ps -eo pid,command | grep "[n]ext dev" | awk "{print \\$1}")', 'kill `pidof node`'],
  'guard-live': ['psql "$DATABASE_URL" -c "drop table users"', 'psql -h "$DB_HOST" -c "drop table t"', 'psql postgres://db.example.com/app -c "drop table t"', 'psql -h db.example.com -d app -c "truncate t"', 'PGHOST=db.example.com psql app -c "drop table t"'] };
const pass = { 'guard-others': ['kill $pid', 'pgrep -f next', 'ps -o pid,lstart,command -p 1234', 'ps -o pid= -p $pid | grep -q . && kill $pid', 'kill $(cat .sz/server.pid)'],
  'guard-live': ['psql -d mydb -c "drop table t"', 'psql app -c "drop table t"', 'psql -h localhost -c "drop table t"', 'psql -U $USER -d mydb -c "drop table t"', 'psql "$DATABASE_URL" -c "select 1"', 'psql postgres://u:p@127.0.0.1:5432/app -c "drop table t"'] };
for (const [want, table] of [[2, refuse], [0, pass]]) for (const [hook, list] of Object.entries(table)) for (const command of list) {
  const r = spawnSync(process.execPath, [`${hooks}/${hook}.mjs`], { input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } }), encoding: 'utf8' });
  console.log(`${r.status === want ? 'ok  ' : 'BAD '} want ${want} got ${r.status}  ${hook}  ${command}`);
}
```

1.4 픽스처와 시간 재기 (`make-fixture.mjs <폴더> open|closed`, `time-hook.mjs <gate.mjs> <폴더> [이벤트]`):

```js
// 2,200 files, ~42 MB, a lifecycle of 23 lines, in a git folder (so the ignore list is asked as in a real project).
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [dir, state] = process.argv.slice(2);
rmSync(dir, { recursive: true, force: true });
mkdirSync(`${dir}/.sz`, { recursive: true });
const body = Buffer.alloc(19_500, 'x');
for (let i = 0; i < 2200; i++) {
  const sub = ['src', 'art', 'docs', 'test'][i % 4];
  mkdirSync(`${dir}/${sub}/d${i % 37}`, { recursive: true });
  writeFileSync(`${dir}/${sub}/d${i % 37}/f${i}.txt`, Buffer.concat([body, Buffer.from(String(i))]));
}
const lines = (n, tag) => Array.from({ length: n }, (_, k) => `- judge: ${tag} 문장 ${k + 1}`).join('\n');
writeFileSync(`${dir}/.sz/lifecycle.md`, `# perf\nperf\nruns: 없음\n\n## must\n${lines(3, 'always')}\n\n## a\ngoal: a\nartifact: src/**, docs/**\nmust:\n${lines(5, 'a')}\ndone:\n${lines(3, 'ad')}\n\n## b\ngoal: b\nartifact: art/**\nmust:\n${lines(4, 'b')}\n\n## c\ngoal: c\nartifact: **, !art/**\ndone:\n${lines(8, 'c')}\n`);
execFileSync('git', ['init', '-q', dir]);
const t = new Date().toISOString();
writeFileSync(`${dir}/.sz/ledger.jsonl`, JSON.stringify({ t, type: 'start', lifecycle: 'perf', stages: {} }) + '\n' + (state === 'closed' ? JSON.stringify({ t, type: 'done' }) + '\n' : ''));

// Wall clock of the gate hook on one UserPromptSubmit, median of 5.
import { spawnSync } from 'node:child_process';
const [hook, dir, event = 'UserPromptSubmit'] = process.argv.slice(2);
const times = [];
for (let i = 0; i < 5; i++) {
  const t0 = performance.now();
  const r = spawnSync(process.execPath, [hook], { input: JSON.stringify({ hook_event_name: event, stop_hook_active: true, prompt: `perf ${i}`, cwd: dir, session_id: 'perf' }), env: { ...process.env, SZ_HEARD_DIR: `${dir}/../heard`, SZ_STATS: '1' }, encoding: 'utf8' });
  times.push(performance.now() - t0);
  if (i === 0 && r.stderr) process.stdout.write(r.stderr);
}
times.sort((a, b) => a - b);
console.log(`median ${Math.round(times[2])} ms, all ${times.map(Math.round).join(' ')}`);
```
