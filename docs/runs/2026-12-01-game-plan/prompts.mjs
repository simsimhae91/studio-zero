// Writes out the prompt the workflow really gives its screens planner, from a given copy of build.js.
import { readFileSync, writeFileSync } from 'node:fs';
const [, , buildJs, outFile, gameAt] = process.argv;
const SOURCE = readFileSync(buildJs, 'utf8').replace('export const meta', 'const meta');
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const request = `docs/review.md 를 읽고 성공하는 인디게임앱을 만들어봅시다.
사용 가능한것
 - mobbin mcp
 - aseprite mcp
 - blender
 - unity
 - ...

도트
익숙한장르지만 최소 한가지는 뒤틀어서 불편함을 느끼게
AI Slop 꼼꼼하게 제거
흥미롭고 신비한 세계관과 이로 탄탄한 서브스토리로 조금씩 드러나는 전체 세계관 설정
게임은 실력(노력으로 성장 가능, 투자한 시간)과 이를 넘어서는 운적인 요소(도파민)
다양하고 예쁜 캐릭터와 스프라이트(aseprite mcp 활용)
게임준비는 간단히 게임은 오토배틀러 형식
성장에 따른 확실한 시각적 피드백 제공`;
const answers = `1. PC중심 다운로드 게임
2. 계정으로 동기화 다만, 개발단계에서는 기기에 자동저장`;
const prompts = {};
const agent = async (prompt, opts) => {
  prompts[opts.label] = prompt;
  if (opts.label === 'facts') return { needed: false, why: 'none' };
  if (opts.label === 'plan') return { mode: 'new', summary: 's', design: 'needed', milestones: [], ...(gameAt ? { game: gameAt } : {}) };
  if (opts.label === 'screens') return { screens: ['BT-01'], notReal: [] };
  if (opts.label === 'refs') return { primary: 'x', kinds: [] };
  if (opts.label === 'design') return { drawn: 1 };
  if (opts.label.startsWith('sweep')) return { screens: 1, hold: 1, findings: [] };
  throw new Error('no answer for ' + opts.label);
};
await new AsyncFunction('agent', 'phase', 'log', 'args', 'milestoneAgent', SOURCE)(agent, () => {}, () => {}, { request, asked: 'owner', answers }, undefined);
writeFileSync(outFile, `[시험 안내: 이 계획 단계는 하네스 점검을 위해 세션(Claude)이 따로 돌리는 것입니다. 아래 요청과 답은 주인이 2026-12-01 실제 세션에서 한 말 그대로이고, 이 안내 문장만 세션이 썼습니다.]\n\n${prompts.screens}`);
console.log(outFile, prompts.screens.length, 'chars;', /This product is a game/.test(prompts.screens) ? 'told it is a game' : 'not told about games');
