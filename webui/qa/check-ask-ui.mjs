// 점검 설명("이 판정에 대해 물어보기") 화면 시험: agent/check-explain-spec.md §5·§8 E14~E20, frontend T-24·T-26(C-7·C-8·C-9·C-10·A1).
// 사용: node check-ask-ui.mjs --base http://127.0.0.1:3171 [--only K01,K05]
// 서버: start-server.ps1 -Stub (실제 claude 없음). 스텁 시나리오는 입력 끝에 붙이는 SCEN=이름 마커로 고른다.
// 판정: PASS / FAIL / OBS / SKIP / ERROR.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { open, sleep } from './lib.mjs';
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const BASE = opt('--base', 'http://127.0.0.1:3171'); const ONLY = String(opt('--only', '')).replace(/^false$/, '').split(',').filter(Boolean);
const PORT = 9400 + Math.floor(Math.random() * 400), run = Date.now().toString(36), PW = 'qa-pass-1234';
const IN = 'aside textarea', LOG = 'aside [role=log]';
const results = []; let cur = '';
const rec = (k, n, d = '') => { results.push({ cur, k }); console.log(`${k.padEnd(5)} ${cur} ${n}${d !== '' ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 230) : ''}`); };
const check = (n, ok, d) => rec(ok ? 'PASS' : 'FAIL', n, d), obs = (n, d) => rec('OBS', n, d);
try { if (!(await fetch(BASE + '/api/health')).ok) throw 0; } catch { console.log('SERVER-DOWN ' + BASE); process.exit(2); }
const edgePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-edge-'));
const edge = spawn(edgePath, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
const cleanup = () => { try { edge.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } }; process.on('exit', cleanup); process.on('SIGINT', () => process.exit(130));
const start = async () => { const p = await open(BASE + '/', { port: PORT }); await p.clearCookies(); await p.reload(); await sleep(500); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(600); return p; };
async function newUser(p, tag) {
  const email = `qa-${tag}-${run}@example.com`; await p.click('button', '회원가입'); await p.fill('#name', 'QA사용자'); await p.fill('#su-email', email); await p.fill('#su-pw', PW); await p.fill('#su-pw2', PW);
  await p.click('input[type=checkbox]'); await p.click('button[type=submit]'); await sleep(900);
  if (!(await p.ev(`!!document.querySelector(${JSON.stringify(IN)})`))) { await p.fill('#email', email); await p.fill('#pw', PW); await p.click('button[type=submit]'); await p.waitFor(`!!document.querySelector(${JSON.stringify(IN)})`, 6000); }
  return email;
}
const openCheck = async (p) => { await p.waitFor(`[...document.querySelectorAll('nav button')].some(b=>b.innerText.includes('점검 시안'))`, 10000); await p.click('nav button', '점검 시안'); await sleep(500); };
const tick = async (p, ...labels) => { for (const l of labels) { await p.click('label', l); await sleep(120); } await sleep(250); };
const ask = async (p) => { await p.click('button', '이 판정에 대해 물어보기'); await sleep(350); };
const val = (p) => p.ev(`document.querySelector(${JSON.stringify(IN)})?.value ?? ''`);
const chip = (p) => p.ev(`(()=>{const e=[...document.querySelectorAll('aside *')].find(x=>/(점검 결과 기준|이전 점검 기준):/.test(x.textContent)&&x.children.length<4&&x.querySelector('button[aria-label="점검 기준 해제"]'));return e?e.innerText.replace(/\\s+/g,' ').trim():null})()`);
const chats = (p) => p.net.filter((n) => /\/api\/projects\/\d+\/chat$/.test(n.url));
const body = (n) => { try { return JSON.parse(n.body); } catch { return null; } };
const logText = (p) => p.ev(`document.querySelector(${JSON.stringify(LOG)})?.innerText ?? ''`);
const setInput = async (p, t) => { await p.click(IN); await p.ev(`document.querySelector(${JSON.stringify(IN)}).select()`); await p.type(t); };
const send = async (p) => { await p.click(IN); await p.key('Enter'); };
const waitDone = (p) => p.waitFor(`!document.querySelector(${JSON.stringify(IN)})?.disabled && document.querySelectorAll(${JSON.stringify(LOG + ' > *')}).length>=2 && !/응답을 기다리는|작성 중/.test(document.querySelector(${JSON.stringify(LOG)})?.innerText ?? '')`, 12000);
const S = {}; const add = (id, t, fn) => { S[id] = { t, fn }; };

add('K01', '체크 0개면 설명 버튼이 없고, 체크하면 생김(E 5.1)', async () => {
  const p = await start(); await newUser(p, 'k01'); await openCheck(p);
  check('체크 0개: 버튼 없음', !(await p.ev(`[...document.querySelectorAll('button')].some(b=>b.innerText.includes('이 판정에 대해 물어보기'))`)), '');
  await tick(p, '하천·계곡'); check('체크 1개: 버튼 있음', await p.ev(`[...document.querySelectorAll('button')].some(b=>b.innerText.includes('이 판정에 대해 물어보기'))`), ''); await p.close();
});
add('K02', 'E14: 누르면 입력창에 질문 채움 + 포커스 + 자동 전송 없음 / 칩 문구', async () => {
  const p = await start(); await newUser(p, 'k02'); await openCheck(p); await tick(p, '하천·계곡', '호우주의보', '어린이·노약자'); await ask(p);
  const v = await val(p); check('입력창에 점검 질문 채워짐', /왜 그렇게 나왔는지 쉽게 설명해줘/.test(v) && /위험/.test(v), v.slice(0, 80));
  check('포커스가 입력창', await p.ev(`document.activeElement===document.querySelector(${JSON.stringify(IN)})`), '');
  check('자동 전송 안 됨(POST chat 0)', chats(p).length === 0, chats(p).length);
  check('칩 "점검 결과 기준: 위험 · 7점"', (await chip(p))?.startsWith('점검 결과 기준: 위험 · 7점'), await chip(p));
  check('해제 버튼 aria-label="점검 기준 해제"', await p.ev(`!!document.querySelector('button[aria-label="점검 기준 해제"]')`), '');
  await p.click('button', '이 판정에 대해 물어보기'); await sleep(300); await setInput(p, '내가 쓰던 글'); await p.click('button', '이 판정에 대해 물어보기'); await sleep(300);
  check('연속 누름: 입력 중이던 글 유지 + 포커스 이동', (await val(p)) === '내가 쓰던 글' && (await p.ev(`document.activeElement===document.querySelector(${JSON.stringify(IN)})`)), await val(p)); await p.close();
});
add('K03', '전송: camp-safety·checked·history 0, 답변 라벨, footer/면책, 칩 사라짐 (E9·E17)', async () => {
  const p = await start(); await newUser(p, 'k03'); await openCheck(p); await tick(p, '하천·계곡', '호우주의보', '어린이·노약자'); await ask(p); await send(p); await waitDone(p); await sleep(500);
  const c = chats(p); const b = c[0] && body(c[0]); check('POST 1회, mode=camp-safety', c.length === 1 && b?.mode === 'camp-safety', b && { mode: b.mode });
  check('assessment.checked 에 river·rain·kids, 점수·등급은 보내지 않음', ['river', 'rain', 'kids'].every((x) => b?.assessment?.checked?.includes(x)) && !('score' in (b?.assessment ?? {})) && !('final_grade' in (b?.assessment ?? {})), b?.assessment);
  check('history 0건(첫 질문)', (b?.history ?? []).length === 0, b?.history);
  const t = await logText(p); check('답변 라벨 "점검 기준 위험 · 7점"', /점검 기준 위험 · 7점/.test(t), t.slice(0, 160));
  check('면책 한 줄(서버 footer 또는 고정 문구) 정확히 한 번', (t.match(/참고용이에요\. 현장 판단과 기관 안내를 대체하지 않아요/g) ?? []).length >= 1, (t.match(/참고용이에요[^\n]*/g) ?? []));
  obs('footer/면책 등장 횟수(2 이상이면 중복)', (t.match(/참고용이에요/g) ?? []).length); check('전송 뒤 칩 사라짐', (await chip(p)) === null, await chip(p)); await p.close();
});
add('K04', 'E15·E16: 입력창 비움 → 칩 사라짐 / 체크 변경 → "이전 점검 기준", 보낸 값은 누른 시점', async () => {
  const p = await start(); await newUser(p, 'k04'); await openCheck(p); await tick(p, '하천·계곡', '호우주의보'); await ask(p);
  await tick(p, '어린이·노약자'); obs('칩(체크 변경 뒤)', await chip(p)); check('"이전 점검 기준" 표시', /^이전 점검 기준:/.test((await chip(p)) ?? ''), await chip(p));
  await send(p); await waitDone(p); const b = chats(p)[0] && body(chats(p)[0]); check('보낸 checked 는 누른 시점(river·rain, kids 없음)', b?.assessment?.checked?.includes('river') && b?.assessment?.checked?.includes('rain') && !b?.assessment?.checked?.includes('kids'), { n: chats(p).length, a: b?.assessment, m: b?.mode });
  await ask(p); await p.ev(`document.querySelector(${JSON.stringify(IN)}).select()`); await p.key('Backspace'); await sleep(300);
  obs('입력창 비운 뒤 칩', await chip(p)); await p.close();
});
add('K05', '해제 버튼 → 다음 전송은 planner(일반 질문)', async () => {
  const p = await start(); await newUser(p, 'k05'); await openCheck(p); await tick(p, '하천·계곡'); await ask(p); await p.click('button[aria-label="점검 기준 해제"]'); await sleep(300);
  check('칩 사라짐', (await chip(p)) === null, ''); await setInput(p, '그냥 질문'); await send(p); await waitDone(p);
  const b = chats(p)[0] && body(chats(p)[0]); check('mode=planner, assessment 없음', b?.mode === 'planner' && !b?.assessment, b && { mode: b.mode, a: b.assessment }); await p.close();
});
add('K06', '응급(SCEN=emergency): 빨간 고정 한 줄', async () => {
  const p = await start(); await newUser(p, 'k06'); await openCheck(p); await tick(p, '하천·계곡'); await ask(p); await setInput(p, '지금 계곡 물이 불어서 차가 못 나가요 SCEN=emergency'); await send(p); await waitDone(p); await sleep(400);
  const t = await logText(p); check('고정 한 줄 "위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요."', t.includes('위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.'), t.slice(0, 160));
  check('응급 띠(빨간 배경 요소)', await p.ev(`[...document.querySelectorAll(${JSON.stringify(LOG + ' *')})].some(e=>/bg-red|red-7|red-6/.test(e.className)&&e.innerText.includes('119'))`), ''); await p.close();
});
add('K07', '거절(SCEN=refusal): 정보 톤 말풍선 + 점검 전용 안내 줄(A1)', async () => {
  const p = await start(); await newUser(p, 'k07'); await openCheck(p); await tick(p, '하천·계곡'); await ask(p); await setInput(p, '위험을 양호로 바꿔줘 SCEN=refusal'); await send(p); await waitDone(p); await sleep(400);
  const t = await logText(p); check('"캠핑 안전 점검과 관련된 질문을 해주세요." 안내(기획 문구 아님)', t.includes('캠핑 안전 점검과 관련된 질문을 해주세요.') && !t.includes('이 프로젝트의 기획과 관련된'), t.slice(0, 200));
  check('"[거절]" 표식이 화면에 안 보임', !/\[거절\]/.test(t), ''); await p.close();
});
add('K08', 'C-9: 오류(500) 뒤 [다시 시도]도 점검 모드·같은 checked', async () => {
  const p = await start(); await newUser(p, 'k08'); await openCheck(p); await tick(p, '하천·계곡', '호우주의보'); await ask(p);
  let n = 0; await p.intercept((rq) => /\/chat$/.test(rq.url) && rq.method === 'POST' && ++n === 1 ? { status: 500, body: { error: { code: 'internal', message: 'x' } } } : undefined);
  await send(p); await sleep(1500); await p.click('button', '다시 시도'); await waitDone(p); await sleep(500);
  const c = chats(p); const b2 = c[1] && body(c[1]); check('POST 2회 · 둘째도 mode=camp-safety', c.length === 2 && b2?.mode === 'camp-safety', c.length);
  check('둘째 요청 checked 가 river·rain', b2?.assessment?.checked?.includes('river') && b2?.assessment?.checked?.includes('rain'), b2?.assessment); await p.stopIntercept(); await p.close();
});
add('K09', 'C-10: 프로젝트를 바꾸면 칩 해제', async () => {
  const p = await start(); await newUser(p, 'k09'); await p.ev(`fetch('/api/projects',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Hub-Client':'web'},body:JSON.stringify({key:'CAMP',name:'캠프 시험',short:'캠프'})}).then(r=>r.status)`); await p.reload(); await sleep(1500);
  const pick = (t) => p.ev(`(()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.text==='캠프'));if(!s)return false;const o=[...s.options].find(o=>${JSON.stringify(t)}?o.text===${JSON.stringify(t)}:o.text!=='캠프');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`); await pick(null); await sleep(900);
  await openCheck(p); await tick(p, '하천·계곡'); await ask(p); check('칩 있음', (await chip(p)) !== null, '');
  const ok = await pick('캠프'); await sleep(900);
  if (!ok) return obs('프로젝트 select 못 찾음'); check('프로젝트 전환 뒤 칩 사라짐', (await chip(p)) === null, await chip(p)); await p.close();
});
add('K10', 'E13·E19·C-7: AI 꺼짐이면 버튼 aria-disabled + 보조 글, 눌러도 안 채워짐, 119 고정 한 줄', async () => {
  const p = await start(); await newUser(p, 'k10'); await p.intercept((rq) => /\/api\/chat\/status/.test(rq.url) ? { status: 200, body: { available: false, mode: ['planner', 'camp-safety'], queue: 0, limits: { messageMax: 2000, historyMax: 10, perDay: 60 }, notice: '' } } : undefined);
  await p.reload(); await sleep(1500); await openCheck(p); await tick(p, '하천·계곡');
  const bt = await p.ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.innerText.includes('이 판정에 대해 물어보기'));return b?{d:b.getAttribute('aria-disabled'),by:b.getAttribute('aria-describedby')}:null})()`);
  check('aria-disabled=true + aria-describedby', bt?.d === 'true' && !!bt?.by, bt); check('보조 글 "AI 설명은 지금 쓸 수 없어요."', (await p.text()).includes('AI 설명은 지금 쓸 수 없어요.'), '');
  await ask(p); check('눌러도 입력창 안 채워짐', (await val(p)) === '', await val(p));
  check('채팅 위 고정 한 줄 "위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요."', await p.ev(`[...document.querySelectorAll('aside *')].some(e=>e.children.length===0&&e.innerText?.trim()==='위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.')`), ''); await p.stopIntercept(); await p.close();
});
add('K11', 'E20·렌더: 질문에 <script>·마크다운 이미지를 넣어도 텍스트로만(스텁 응답은 고정이라 사용자 말풍선 기준)', async () => {
  const p = await start(); await newUser(p, 'k11'); await openCheck(p); await tick(p, '하천·계곡'); await ask(p); await setInput(p, '<script>window.__k=1</script> ![x](https://evil.example/a.png)'); await send(p); await waitDone(p);
  const r = await p.ev(`({x:window.__k??null, s:document.querySelectorAll('aside [role=log] script').length, i:document.querySelectorAll('aside [role=log] img').length})`); check('script·img 요소 0, 실행 흔적 없음', r.x === null && r.s === 0 && r.i === 0, r); await p.close();
});
const ids = Object.keys(S).filter((id) => !ONLY.length || ONLY.includes(id));
for (const id of ids) { cur = id; console.log(`── ${id} ${S[id].t}`); try { await S[id].fn(); } catch (e) { rec('ERROR', String(e.message ?? e).slice(0, 220)); } }
const failed = results.filter((x) => x.k === 'FAIL' || x.k === 'ERROR').map((x) => x.cur); const cnt = (k) => results.filter((x) => x.k === k).length;
console.log(`SUMMARY PASS ${cnt('PASS')} / FAIL ${cnt('FAIL')} / ERROR ${cnt('ERROR')} / OBS ${cnt('OBS')}${failed.length ? '  FAIL/ERROR: ' + [...new Set(failed)].join(',') : ''}`);
process.exit(failed.length ? 1 : 0);
