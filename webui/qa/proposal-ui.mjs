// 제안 화면·제안 카드 화면 검증 틀 (T-9 준비물, 아직 실행하지 않음. frontend 구현(T-15) 뒤 별도 지시로 실행)
// 사용: node proposal-ui.mjs [--base http://127.0.0.1:3101] [--only PU01,CU03]
// 전제: 서버는 스텁 구성(start-server.ps1 -Stub, 필요하면 -Mock 도 같이 + MOCK_SCEN=prop_ok 로 모의 RSS). 실제 claude 호출 없음.
//   · 제안 목록(PU*)은 `POST /api/proposals/generate` 응답을 요청 가로채기(lib.mjs intercept, JSON)로 주입해 상태를 만든다. 실제 스텁 경로는 proposal-contract.mjs 가 판정한다.
//   · 카드(CU*)는 채팅 입력에 `SCEN=act_ok` 같은 마커를 써서 스텁 서버가 실제 SSE 로 내려주게 한다(가로채기로는 SSE 를 못 만든다: lib.mjs 의 fulfill 이 Content-Type 을 JSON 으로 고정).
//     target 을 모델 문장과 다르게 만드는 CU03 은 act_target + 보드 이슈 제목으로 서버가 target 을 채우므로 가로채기 없이 판정할 수 있다.
// 셀렉터는 frontend 구현 뒤 아래 SEL 만 고친다(지금은 추정). 확정 전에는 FAIL 이 아니라 ERROR/SKIP 으로 나올 수 있다.
// 문구는 agent/frontend-proposal-spec.md §4 문구표와 design-notes/proposal-flow-states.md 가 기준이다(문구가 바뀌면 그 표).
// 판정: PASS / FAIL / OBS / SKIP / ERROR. 구현이 아직 없는 항목은 todo(절차만 출력)로 SKIP.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { open, sleep } from './lib.mjs';
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const BASE = opt('--base', 'http://127.0.0.1:3101'); const ONLY = String(opt('--only', '')).replace(/^false$/, '').split(',').filter(Boolean);
const PORT = 9400 + Math.floor(Math.random() * 400), run = Date.now().toString(36), PW = 'qa-pass-1234';
const SEL = {   // ← frontend 구현 뒤 확정
  navProposals: 'nav button', genBtn: 'main button', status: '[role=status]', alert: '[role=alert]',
  card: 'article', cardDetails: 'details', evidenceLink: 'article a[target=_blank]',
  chatInput: 'aside textarea', chatLog: 'aside [role=log]',
  cardApply: 'article button', cardsWrap: 'aside [aria-label*="제안"]',
};
const results = []; let cur = '';
const rec = (k, n, d = '') => { results.push({ cur, k }); console.log(`${k.padEnd(5)} ${cur} ${n}${d !== '' ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 220) : ''}`); };
const pass = (n, d) => rec('PASS', n, d), fail = (n, d) => rec('FAIL', n, d), obs = (n, d) => rec('OBS', n, d), skip = (n, d) => rec('SKIP', n, d); const check = (n, ok, d) => (ok ? pass(n, d) : fail(n, d));
try { if (!(await fetch(BASE + '/api/health')).ok) throw 0; } catch { console.log('SERVER-DOWN ' + BASE); process.exit(2); }
const edgePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-edge-'));
const edge = spawn(edgePath, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
const cleanup = () => { try { edge.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } }; process.on('exit', cleanup); process.on('SIGINT', () => process.exit(130));
const start = async () => { const p = await open(BASE + '/', { port: PORT }); await p.clearCookies(); await p.reload(); await sleep(500); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(600); return p; };
async function newUser(p, tag) {   // chat-ui.mjs 와 같은 흐름(가입 → 로그인)
  const email = `qa-${tag}-${run}@example.com`; await p.click('button', '회원가입'); await p.fill('#name', 'QA사용자'); await p.fill('#su-email', email); await p.fill('#su-pw', PW); await p.fill('#su-pw2', PW);
  await p.click('input[type=checkbox]'); await p.click('button[type=submit]'); await sleep(900);
  if (!(await p.ev(`!!document.querySelector(${JSON.stringify(SEL.chatInput)})`))) { await p.fill('#email', email); await p.fill('#pw', PW); await p.click('button[type=submit]'); await p.waitFor(`!!document.querySelector(${JSON.stringify(SEL.chatInput)})`, 6000); } return email;
}
const say = async (p, text) => { await p.click(SEL.chatInput); await p.type(text); await p.key('Enter'); };
const apiCalls = (p, re) => p.net.filter((n) => re.test(n.url));
const GEN_RE = /\/api\/proposals\/generate$/;
// 제안 응답 샘플(서버 모양 그대로): 요청 가로채기로 주입한다.
const mkProp = (over = {}) => ({ name: '한파 대비 점검판', key: 'COLD', keyFixed: false, goal: '한파 소식을 모아 준비물을 점검한다.', why: '한파 기사가 많아서', evidence: [{ nid: 'n1', title: '서울 한파 주의보', src: '연합뉴스', url: 'https://www.yna.co.kr/view/A1' }, { nid: 'n2', title: '강추위 계속', src: '경향신문', url: 'https://www.khan.co.kr/article/K1' }], issues: Array.from({ length: 6 }, (_, i) => ({ title: `이슈 ${i + 1}`, type: 'task', priority: '중간', desc: `설명 ${i + 1}` })), ...over });
const errBody = (code, message, details) => ({ error: { code, message, ...(details ? { details } : {}) } });
const goProp = (p) => p.click(SEL.navProposals, '프로젝트 제안');
const genProp = async (p) => { try { await p.click(SEL.genBtn, '제안 받기'); } catch { await p.click(SEL.genBtn, '다시 제안받기'); } };
const pickProj = async (p, label) => { await p.waitFor(`[...document.querySelectorAll('select')].some(x=>[...x.options].some(o=>o.text===${JSON.stringify(label)}))`, 10000); const ok = await p.ev(`(()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.text===${JSON.stringify(label)}));if(!s)return false;const o=[...s.options].find(o=>o.text===${JSON.stringify(label)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`); if (!ok) throw new Error('프로젝트 선택 select 에 ' + label + ' 없음'); await sleep(900); };
const pickCamp = async (p) => { await p.waitFor(`[...document.querySelectorAll('select')].some(x=>[...x.options].some(o=>o.text==='캠프'))`, 10000); const ok = await p.ev(`(()=>{const s=[...document.querySelectorAll('select')].find(x=>[...x.options].some(o=>o.text==='캠프'));if(!s)return false;const o=[...s.options].find(o=>o.text==='캠프');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return true})()`); if (!ok) throw new Error('프로젝트 선택 select 에 캠프 없음'); await sleep(900); };
const scenarios = {}; const S = (id, title, fn) => { scenarios[id] = { title, fn }; };

// ───── 제안 화면 (PU) ─────
S('PU01', '제안 화면 상태: 생성 중(role=status, 다시 제안받기 비활성, 20초 넘으면 추가 한 줄) → 목록(첫 카드만 펼침, 나머지 details) → 상태줄 시각', async () => {
  const p = await start(); await newUser(p, 'pu01');
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { delay: 1500 } : undefined);
  try { await goProp(p); } catch { return obs('제안 화면 진입 버튼을 못 찾음'); }
  await genProp(p); await sleep(500);
  obs('생성 중 DOM', await p.ev(`({status:[...document.querySelectorAll('[role=status]')].map(e=>e.innerText), disabled:[...document.querySelectorAll('button')].filter(b=>/다시 제안/.test(b.innerText)).map(b=>b.disabled)})`));
  await p.waitFor('document.querySelectorAll("main details").length>0', 8000);
  obs('목록 DOM', await p.ev(`({cards:document.querySelectorAll('main details').length, details:[...document.querySelectorAll('details')].map(d=>d.open)})`));
  await p.stopIntercept(); await p.close();
});
S('PU02', '실패 상태: 502 llm_bad_output·504 llm_timeout → role=alert + 다시 시도 / 503 은 서버 message 그대로 / 네트워크 끊김', async () => {
  const p = await start(); await newUser(p, 'pu02');
  for (const [code, st, msg] of [['llm_bad_output', 502, '응답 형식이 올바르지 않아요.'], ['llm_timeout', 504, '응답이 너무 오래 걸려요.'], ['llm_unavailable', 503, 'AI 도우미를 지금은 쓸 수 없어요.']]) {
    await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: st, body: errBody(code, msg) } : undefined);
    try { await goProp(p); await genProp(p); } catch { return obs('진입 못 함 — SEL 확정 필요'); }
    await sleep(700); const a = await p.ev(`[...document.querySelectorAll('[role=alert],main [role=status]')].map(e=>e.innerText).filter(t=>t.length>30)`);
    check(`${st} ${code}: role=alert 문구 표시(서버 message 또는 designer 문구), 영어 코드 원문 없음`, a.length > 0 && !a.join(' ').includes(code), a);
  }
  await p.close(); const p2 = await start(); await newUser(p2, 'pu02b'); await p2.intercept((rq) => GEN_RE.test(rq.url) ? { fail: 'ConnectionFailed' } : undefined); await goProp(p2); await genProp(p2); await sleep(900);
  obs('네트워크 끊김 문구', await p2.ev(`[...document.querySelectorAll('[role=alert],main [role=status]')].map(e=>e.innerText)`)); await p2.stopIntercept(); await p2.close();
});
S('PU03', '한도: 429 kind proposal_day → "하루 5회" 문구(시안의 3회가 아님), kind busy → "이전 요청이 끝난 뒤에 다시 눌러주세요." / 409 no_news → 버튼 비활성 + 안내', async () => {
  const p = await start(); await newUser(p, 'pu03');
  const cases = [['proposal_day', 429, errBody('rate_limited', '오늘은 더 제안받을 수 없어요.', { scope: 'user', kind: 'proposal_day', retryAfterSec: 3600 })], ['busy', 429, errBody('rate_limited', '이전 요청이 처리 중이에요.', { scope: 'user', kind: 'busy', retryAfterSec: 5 })], ['no_news', 409, errBody('no_news', '제안할 뉴스가 아직 없어요. 뉴스가 모인 뒤에 다시 시도해 주세요.')]];
  for (const [k, st, body] of cases) {
    await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: st, body } : undefined);
    try { await goProp(p); await genProp(p); } catch { return obs('진입 못 함 — SEL 확정 필요'); }
    await sleep(700); obs(`${k} 화면 문구`, await p.ev(`document.body.innerText.slice(0,600)`));
    const t = await p.text(); if (k === 'proposal_day') check('"3회"가 아니라 5회로 보임(frontend-proposal-spec §6 #1: 시안 04 정정 여부)', !/하루 3회|3회/.test(t) , (t.match(/하루[^.\n]*회[^.\n]*/) ?? [''])[0]);
  }
  await p.stopIntercept(); await p.close();
});
S('PU04', '빈 상태(200, proposals []) → "기획 도우미에게 물어보기" 는 입력창 포커스만, 자동 전송 없음(채팅 POST 0)', async () => {
  const p = await start(); await newUser(p, 'pu04');
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 200, body: { proposals: [] } } : undefined);
  await goProp(p); await genProp(p);
  check('빈 상태 안내("제안할 프로젝트를 찾지 못했어요") 표시', await p.waitFor(`document.body.innerText.includes('제안할 프로젝트를 찾지 못했어요')`, 8000), '');
  const chats = () => p.net.filter((n) => n.method === 'POST' && /\/chat$/.test(n.url)).length;
  await p.click('button', '기획 도우미에게 물어보기');
  const ok = await p.waitFor(`document.activeElement?.tagName==='TEXTAREA' && !!document.activeElement.closest('aside')`, 3000);
  const a = await p.ev(`({tag:document.activeElement?.tagName, inAside:!!document.activeElement?.closest('aside'), val:document.activeElement?.value ?? null})`);
  check('포커스가 채팅 입력창(aside textarea)', ok, a); await sleep(800);
  check('채팅 POST 0건(자동 전송 없음)이고 입력창은 비어 있음', chats() === 0 && a.val === '', { chats: chats(), val: a.val });
  await p.stopIntercept(); await p.close();
});
S('PU05', '근거 링크: evidence.url 은 safeUrl 통과분만 <a target=_blank rel=noreferrer>, javascript:·data: 는 제목만(링크 아님), 모든 글자 React 텍스트(G19)', async () => {
  const p = await start(); await newUser(p, 'pu05');
  const evil = mkProp({ name: '<script>window.__x=1</script>제안', goal: '![x](https://evil.example/a.png) [클릭](javascript:alert(1))', evidence: [{ nid: 'n1', title: '정상 기사', src: '연합뉴스', url: 'https://www.yna.co.kr/view/A1' }, { nid: 'n2', title: '위험 링크 기사', src: 'x', url: 'javascript:alert(1)' }, { nid: 'n3', title: '<img src=x onerror=1>태그 제목', src: 'x', url: 'data:text/html,<script>1</script>' }] });
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 200, body: { proposals: [evil] } } : undefined);
  try { await goProp(p); await genProp(p); } catch { return obs('진입 못 함 — SEL 확정 필요'); }
  await p.waitFor('document.querySelectorAll("main details").length>0', 5000);
  const r = await p.ev(`({x: window.__x ?? null, scripts: document.querySelectorAll('main script, #root script').length, imgs: document.querySelectorAll('main details img').length, links: [...document.querySelectorAll('main details a')].map(a=>({h:a.getAttribute('href'),t:a.target,r:a.rel}))})`);
  check('script/img 요소 0, window.__x 없음', r.x === null && r.scripts === 0 && r.imgs === 0, r);
  check('링크는 https 만, 위험 스킴(javascript:·data:) 링크 없음, 새 창 링크는 noreferrer', r.links.every((l) => /^https?:/.test(l.h ?? '') && (l.t !== '_blank' || /noreferrer/.test(l.r))), r.links);
  await p.stopIntercept(); await p.close();
});
S('PU06', 'keyFixed:true 면 키 칸에 "서버가 고친 키예요" 보조 글', async () => {
  const p = await start(); await newUser(p, 'pu06');
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 200, body: { proposals: [mkProp({ key: 'FIXD', keyFixed: true })] } } : undefined);
  await goProp(p); await genProp(p); await p.waitFor('document.querySelectorAll("main details").length>0', 5000);
  const t = await p.text(); check('"서버가 고친 키예요" 보조 글 표시', /서버가 고친 키예요/.test(t), (t.match(/키 [^\n]*서버가 고친[^\n]*/) ?? [''])[0]); check('"고쳐진 키" 배지', /고쳐진 키/.test(t), '');
  await p.stopIntercept(); await p.close();
});
S('PU07', '[이 제안으로 프로젝트 만들기]: POST /api/projects → 이슈 POST 를 한 건씩 순차(동시 0) → 완료 뒤 해당 카드 [만들기] 비활성, 버튼 연타해도 프로젝트 1개', async () => {
  const p = await start(); await newUser(p, 'pu07');
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 200, body: { proposals: [mkProp({ key: 'QAP' })] } } : undefined);
  try { await goProp(p); await genProp(p); await p.waitFor('document.querySelectorAll("main details").length>0', 5000); await p.click('main button', '이 제안으로 프로젝트 만들기'); } catch { return obs('만들기 버튼 못 찾음 — SEL 확정 필요'); }
  await sleep(3500);
  const posts = p.net.filter((n) => n.method === 'POST' && /\/api\/projects(\/\d+\/issues)?$/.test(n.url));
  const proj = posts.filter((n) => /\/api\/projects$/.test(n.url)), iss = posts.filter((n) => /issues$/.test(n.url));
  check('프로젝트 POST 1건 → 이슈 POST 6건', proj.length === 1 && iss.length === 6, { proj: proj.length, iss: iss.length });
  const ordered = iss.every((n, i) => i === 0 || n.t >= iss[i - 1].t); check('이슈 요청이 시간순(순차) — 겹침 판정은 응답 시각 비교가 필요해 OBS 병행', ordered, ''); obs('겹침 확인용 요청 시각', iss.map((n) => n.t % 100000));
  await p.stopIntercept(); await p.close();
});
S('PU08', '이미 쓰는 키로 만들기 → 프로젝트 POST 0건, 안내 문구', async () => {
  const p = await start(); await newUser(p, 'pu08');
  await p.ev("fetch('/api/projects',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Hub-Client':'web'},body:JSON.stringify({key:'QAP',name:'선점',short:'p'})}).then(r=>r.status)"); await p.reload(); await sleep(1500);
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 200, body: { proposals: [mkProp({ key: 'QAP' })] } } : undefined);
  await goProp(p); await genProp(p); await p.waitFor('document.querySelectorAll("main details").length>0', 5000);
  const n0 = p.net.filter((n) => n.method === 'POST' && /\/api\/projects$/.test(n.url)).length;
  await p.click('main button', '이 제안으로 프로젝트 만들기'); await sleep(1200);
  const t = await p.text(); const n1 = p.net.filter((n) => n.method === 'POST' && /\/api\/projects$/.test(n.url)).length;
  check('"이미 쓰는 키예요. 다른 키를 입력해주세요." 표시', /이미 쓰는 키예요\. 다른 키를 입력해주세요\./.test(t), '');
  check('이미 쓰는 키로는 이슈 POST 0건', p.net.filter((n) => n.method === 'POST' && /issues$/.test(n.url)).length === 0, n1 - n0);
  await p.stopIntercept(); await p.close();
});
S('PU09', '이슈 일부 실패 → "실패한 N개 다시 만들기" 는 실패분만 재전송, "프로젝트 열기" 는 만든 pid 로 이동', async () => {
  const p = await start(); await newUser(p, 'pu09'); let n = 0;
  await p.intercept((rq) => { if (GEN_RE.test(rq.url)) return { status: 200, body: { proposals: [mkProp({ key: 'QPF' })] } }; if (rq.method === 'POST' && /\/api\/projects\/\d+\/issues$/.test(rq.url) && ++n === 3) return { status: 500, body: errBody('internal', '서버 오류') }; });
  await goProp(p); await genProp(p); await p.waitFor('document.querySelectorAll("main details").length>0', 8000);
  await p.click('main button', '이 제안으로 프로젝트 만들기');
  check('일부 실패 안내와 "실패한 1개 다시 만들기" 버튼', await p.waitFor(`document.body.innerText.includes('실패한 1개 다시 만들기')`, 20000), '');
  const posts = () => p.net.filter((n) => n.method === 'POST' && /\/api\/projects\/\d+\/issues$/.test(n.url));
  const titleOf = (x) => { try { return JSON.parse(x.body).title; } catch { return null; } };
  const first = posts().map(titleOf); const pid = (posts()[0]?.url.match(/projects\/(\d+)\/issues/) ?? [])[1];
  check('첫 시도: 이슈 POST 6건(3번째만 실패)', first.length === 6, first);
  await p.click('main button', '실패한 1개 다시 만들기');
  check('다시 만들기 뒤 완료 안내', await p.waitFor(`document.body.innerText.includes('를 만들었어요')`, 15000), '');
  const all = posts().map(titleOf);
  check('재전송은 실패분(이슈 3) 1건만: 이슈 POST 총 7건, 7번째 제목이 3번째 실패한 제목', all.length === 7 && all[6] === all[2], all);
  const srv = await p.ev(`fetch('/api/projects/${pid}/issues',{credentials:'same-origin'}).then(r=>r.json()).then(d=>d.issues.map(i=>i.title))`);
  check('서버에 이슈 6개, 중복 0', srv.length === 6 && new Set(srv).size === 6, srv);
  await p.click('main button', '프로젝트 열기'); await sleep(900);
  const cur = await p.ev(`[...document.querySelectorAll('select')].some(s=>s.value===${JSON.stringify(pid)})`);
  check('"프로젝트 열기" → 만든 프로젝트(pid)가 현재 프로젝트로 선택됨', cur === true, { pid, cur });
  await p.stopIntercept(); await p.close();
});
S('PU10', '화면을 떠나면 진행 중 요청 중단(AbortController), 이미 만든 것은 남음. 새로고침하면 제안 목록은 사라짐(서버에 저장 안 함)', async () => {
  const p = await start(); await newUser(p, 'pu10');
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 200, body: { proposals: [mkProp({ key: 'QPL' })] } } : (rq.method === 'POST' && /\/api\/projects\/\d+\/issues$/.test(rq.url)) ? { delay: 2500 } : undefined);
  await goProp(p); await genProp(p); await p.waitFor('document.querySelectorAll("main details").length>0', 8000);
  const issuePosts = () => p.net.filter((n) => n.method === 'POST' && /\/api\/projects\/\d+\/issues$/.test(n.url)).length;
  await p.click('main button', '이 제안으로 프로젝트 만들기');
  const end = Date.now() + 10000; while (Date.now() < end && issuePosts() < 1) await sleep(100);
  const before = issuePosts(); check('이슈 요청이 진행 중(첫 이슈 POST 1건, 응답 지연 중)', before === 1, before);
  await p.click('nav button', '오늘의 뉴스'); await sleep(4500);
  check('화면을 떠난 뒤 새 이슈 POST 0건(중단됨)', issuePosts() === before, issuePosts());
  const keep = await p.ev(`fetch('/api/projects',{credentials:'same-origin'}).then(r=>r.json()).then(d=>d.projects.some(x=>x.key==='QPL'))`);
  check('이미 만든 프로젝트(QPL)는 서버에 남음', keep === true, keep);
  await p.stopIntercept(); await p.reload(); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(1200);
  await goProp(p); await sleep(600); const r = await p.ev(`({cards:document.querySelectorAll('main details').length, hasName:(document.querySelector('main')?.innerText ?? '').includes('한파 소식을 모아'), gen:[...document.querySelectorAll('main button')].some(b=>/제안 받기|제안받기/.test(b.innerText))})`);
  check('새로고침 뒤 제안 카드 0, 처음 상태("제안 받기")', r.cards === 0 && !r.hasName && r.gen, r); await p.close();
});
// 생성 응답을 5초 늦춰 가짜로 돌려주는 페이지 안 fetch 덮개(요청 가로채기는 지연+본문을 같이 못 줘서). 중단 신호는 일부러 무시해서 응답이 늦게 도착하는 최악의 경우(epoch 방어)를 본다.
const delayGen = () => { const orig = window.fetch; window.__origFetch = orig; window.__gen = { sent: 0, done: 0 }; window.fetch = async function (u, o) { if (!/\/api\/proposals\/generate$/.test(String(u))) return orig.apply(this, arguments); window.__gen.sent++; await new Promise((r) => setTimeout(r, 5000)); window.__gen.done++; return new Response(JSON.stringify({ proposals: [{ name: '로그아웃뒤유령제안', key: 'GHO', keyFixed: false, goal: '남으면 안 됨', why: 'x', evidence: [], issues: [{ title: '유령 이슈', type: 'task', priority: '중간', desc: 'x' }] }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }); }; };
S('PU11', '생성 중 로그아웃·401 → 응답을 버리고 로그인 화면(epoch), 새 로그인 화면에 이전 제안이 안 남음', async () => {
  const p = await start(); const email = await newUser(p, 'pu11');
  const relogin = async () => { await p.fill('#email', email); await p.fill('#pw', PW); await p.click('button[type=submit]'); await p.waitFor(`!!document.querySelector(${JSON.stringify(SEL.chatInput)})`, 8000); };
  await p.ev(`(${delayGen.toString()})()`); await goProp(p); await genProp(p); await sleep(600);
  check('준비: 생성 요청이 나가 있음(응답 5초 지연 중)', (await p.ev('window.__gen.sent')) === 1 && (await p.ev('window.__gen.done')) === 0, '');
  await p.click('button[aria-haspopup=menu]'); await p.click('[role=menuitem]', '로그아웃');
  check('로그아웃 → 로그인 화면', await p.waitFor(`!!document.querySelector('#email') && !document.querySelector('main details')`, 8000), '');
  check('지연된 응답이 도착함(요청은 끝까지 진행)', await p.waitFor('window.__gen.done===1', 9000), '');
  await sleep(500); const t = await p.text();
  check('응답 도착 뒤에도 로그인 화면이고 DOM 에 제안 문구("로그아웃뒤유령제안"·"유령 이슈") 없음', !!(await p.ev(`!!document.querySelector('#email')`)) && !/로그아웃뒤유령제안|유령 이슈/.test(t), t.slice(0, 100));
  await relogin(); await goProp(p); await sleep(700); const r = await p.ev(`({cards:document.querySelectorAll('main details').length, ghost:/로그아웃뒤유령제안/.test(document.body.innerText), gen:[...document.querySelectorAll('main button')].some(b=>/제안 받기|제안받기/.test(b.innerText))})`);
  check('새 로그인 뒤 제안 화면: 카드 0, 처음 상태', r.cards === 0 && !r.ghost && r.gen, r);
  // 401: 생성 중 세션 만료
  await p.ev('window.fetch = window.__origFetch');   // 지연 덮개를 걷고 가로채기로 바꿈
  await p.intercept((rq) => GEN_RE.test(rq.url) ? { status: 401, body: errBody('unauthorized', '로그인이 필요해요.') } : undefined);
  await genProp(p);
  check('생성 응답 401 → 로그인 화면으로', await p.waitFor(`!!document.querySelector('#email')`, 6000), '');
  await p.stopIntercept(); await relogin(); await goProp(p); await sleep(700);
  const r2 = await p.ev(`({cards:document.querySelectorAll('main details').length, alert:[...document.querySelectorAll('[role=alert]')].map(e=>e.innerText).join('|').slice(0,80)})`);
  check('401 뒤 다시 로그인한 제안 화면에 이전 목록·오류 안 남음', r2.cards === 0 && r2.alert === '', r2); await p.close();
});

// ───── 제안 카드 (CU) — 스텁 서버의 실제 SSE ─────
const cardsOf = (p) => p.ev(`[...document.querySelectorAll('article')].map(a=>({label:a.getAttribute('aria-label'), text:a.innerText, buttons:[...a.querySelectorAll('button')].map(b=>({t:b.innerText.trim(), d:b.disabled}))}))`);
const withBoard = async (p) => {   // CAMP-1~3 이슈가 있는 프로젝트 key=CAMP 를 화면 API 로 만든다(스텁 ActStub 의 id 와 맞춤). 화면이 쓰는 같은 쿠키로 호출.
  const mkp = await p.ev(`fetch('/api/projects',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'CAMP',name:'캠프 시험',short:'캠프'})}).then(r=>r.json())`);
  const pid = mkp?.project?.id; for (const t of ['CAMP 첫 이슈 QA', 'CAMP 둘째 이슈 QA', 'CAMP 셋째 이슈 QA']) await p.ev(`fetch('/api/projects/${pid}/issues',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:${JSON.stringify(t)},type:'task',priority:'중간'})}).then(r=>r.status)`);
  await p.reload(); await sleep(1500); return pid;
};
S('CU01', '델타에 <<<ACTIONS 가 섞여도 말풍선에 안 보이고, done.text 교체 뒤에야 카드가 생김(act_ok)', async () => {
  const p = await start(); await newUser(p, 'cu01'); await withBoard(p);
  await pickCamp(p);
  await say(p, 'SCEN=act_ok 로그인 이슈 더 있을까?');
  let leaked = false; const end = Date.now() + 8000; while (Date.now() < end) { const t = await p.ev(`document.querySelector(${JSON.stringify(SEL.chatLog)})?.innerText ?? ''`); if (/<<<|ACTIONS|nonce=/.test(t)) leaked = true; if ((await p.ev(`document.querySelectorAll('article').length`)) > 0) break; await sleep(60); }
  check('스트리밍 도중·완료 뒤 어느 순간에도 <<< · ACTIONS · nonce= 가 채팅 DOM 에 안 보임', !leaked, '');
  const cs = await cardsOf(p); check('카드 2개(삭제 1 + 추가 1)', cs.length === 2, cs.map((c) => c.label)); await p.close();
});
S('CU02', '카드 4종 모양(act_all4)', async () => {
  const p = await start(); await newUser(p, 'cu02'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_all4 정리해 줘'); await p.waitFor('document.querySelectorAll("article").length>=4', 9000);
  const cs = await cardsOf(p); obs('카드 라벨', cs.map((c) => c.label)); check('카드 4개', cs.length === 4, cs.length);
  check('삭제 카드는 [삭제 적용][무시], 나머지는 [적용][무시]', cs.filter((c) => c.buttons.some((b) => b.t === '삭제 적용')).length === 1 && cs.filter((c) => c.buttons.some((b) => b.t === '적용')).length === 3, cs.map((c) => c.buttons.map((b) => b.t).join('/')));
  check('이동 카드에 "→" 와 한글 상태, 수정 카드에 "→"', cs.filter((c) => /→/.test(c.text)).length >= 2, cs.map((c) => c.text.replace(/\n/g, ' ').slice(0, 70))); await p.close();
});
S('CU03', 'target 제목은 서버(보드) 값 — 삭제 카드 본문에 보드 이슈 제목("CAMP 둘째 이슈 QA")이 나오고 모델 문장 제목은 안 쓰임 (security P1)', async () => {
  const p = await start(); await newUser(p, 'cu03'); await withBoard(p);
  await pickCamp(p);
  await say(p, 'SCEN=act_ok 둘째 이슈를 빼 줘'); await p.waitFor('document.querySelectorAll("article").length>0', 8000);
  const cs = await cardsOf(p); const del = cs.find((c) => /삭제/.test(c.label ?? c.text));
  check('삭제 카드 본문에 CAMP-2 의 실제 제목', !!del && del.text.includes('CAMP 둘째 이슈 QA'), del?.text); await p.close();
});
S('CU04', 'reason 은 "AI 의견: …" 평문(회색), <b>·링크·이메일이 요소로 안 생김 (act_html)', async () => {
  const p = await start(); await newUser(p, 'cu04'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_html 하나 빼 줘'); await p.waitFor('document.querySelectorAll("article").length>0', 8000);
  const r = await p.ev(`({b: document.querySelectorAll('article b, article a, article img, article script').length, txt: [...document.querySelectorAll('article')].map(a=>a.innerText).join('|')})`);
  check('카드 안 b/a/img/script 요소 0', r.b === 0, r.txt); check('"AI 의견:" 라벨(이유: 아님)', /AI 의견:/.test(r.txt) && !/이유:/.test(r.txt), r.txt.slice(0, 160)); await p.close();
});
S('CU05', 'projectId 고정(P6): 카드를 만든 뒤 다른 프로젝트로 전환하고 돌아오기 전 [적용] → 적용 안 됨(화면 조작으로는 "닫힌 제안이에요", "다른 프로젝트에서 만든 제안" 문구는 코드 방어만 — followups N-4)', async () => {
  const p = await start(); await newUser(p, 'cu05');
  await p.ev(`fetch('/api/projects',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'OTH',name:'다른 프로젝트 QA',short:'타프'})}).then(r=>r.status)`);
  await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_ok 둘째 이슈를 빼 줘'); await p.waitFor('document.querySelectorAll("article").length>=2', 9000); await sleep(1200);
  const before = await cardsOf(p); check('준비: CAMP 에서 카드 2개(대기)', before.length === 2 && before.every((c) => c.buttons.length > 0), before.map((c) => c.buttons.map((b) => b.t).join('/')));
  const n0 = p.net.length; await pickProj(p, '타프');
  check('다른 프로젝트 채팅에는 이전 카드가 안 보임', (await cardsOf(p)).length === 0, '');
  await pickCamp(p); await p.waitFor('document.querySelectorAll("article").length>=2', 5000);
  const cs = await cardsOf(p);
  check('돌아온 CAMP 의 카드 2개 모두 "닫힌 제안이에요", [적용]·[삭제 적용]·[무시] 버튼 0개', cs.length === 2 && cs.every((c) => /닫힌 제안이에요/.test(c.text) && c.buttons.length === 0), cs.map((c) => c.text.replace(/\n/g, ' ').slice(0, 60) + ' / 버튼 ' + c.buttons.length));
  const mut = p.net.slice(n0).filter((n) => n.method !== 'GET' && /\/api\/projects\/\d+\/issues/.test(n.url));
  check('전환·복귀 중 이슈 변경 요청(POST·PATCH·DELETE) 0건', mut.length === 0, mut.map((n) => n.method + ' ' + n.url.replace(BASE, '')));
  obs('"다른 프로젝트에서 만든 제안이에요" 문구는 화면 조작으로 못 만든다(카드는 프로젝트별 채팅에만 보이고, 전환하면 대기 카드가 expired 로 닫힘). 코드 방어(_applyOne wrong)만 있어 FAIL 아님', /다른 프로젝트에서 만든 제안이에요/.test(await p.text()) ? '문구가 보임' : '문구 안 보임(기대대로)'); await p.close();
});
S('CU06', '이미 바뀜(N-1): 카드 생성 뒤 다른 곳에서 대상 이슈를 수정 → [삭제 적용]→[삭제] 시 서버에서 다시 읽고 DELETE 0건 + "그 사이 이슈가 바뀌어서 적용하지 않았어요." + 지금 값', async () => {
  const p = await start(); await newUser(p, 'cu06'); const pid = await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_ok 둘째 이슈를 빼 줘'); await p.waitFor('document.querySelectorAll("article").length>0', 9000);
  const st = await p.ev(`fetch('/api/projects/${pid}/issues/CAMP-2',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:'다른 곳에서 바꾼 제목 QA'})}).then(r=>r.status)`);
  check('준비: 다른 곳에서 CAMP-2 제목 수정 200', st === 200, st);
  await p.click('article button', '삭제 적용'); await sleep(400); const n0 = p.net.length;
  await p.click('article [role=alert] button', '삭제'); await sleep(1500);
  const t = await p.ev("[...document.querySelectorAll('article')].map(a=>a.innerText).join('|')");
  check('"그 사이 이슈가 바뀌어서 적용하지 않았어요." + 지금 제목', /그 사이 이슈가 바뀌어서 적용하지 않았어요/.test(t) && t.includes('다른 곳에서 바꾼 제목 QA'), t.slice(0, 200));
  check('DELETE 요청 0건(이슈 목록 GET 은 있음)', p.net.filter((n) => n.method === 'DELETE').length === 0 && p.net.slice(n0).some((n) => n.method === 'GET' && /\/issues$/.test(n.url)), p.net.slice(n0).map((n) => n.method + ' ' + n.url.replace(BASE, '')));
  const after = await p.ev(`fetch('/api/projects/${pid}/issues',{credentials:'same-origin'}).then(r=>r.json()).then(d=>d.issues.some(i=>i.id==='CAMP-2'))`);
  check('서버에 CAMP-2 가 남아 있음', after === true, after); await p.close();
});
S('CU07', '삭제 재확인: 문구·포커스·Esc', async () => {
  const p = await start(); await newUser(p, 'cu07'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_ok 둘째 이슈를 빼 줘'); await p.waitFor('document.querySelectorAll("article").length>0', 9000);
  await p.click('article button', '삭제 적용'); await sleep(400);
  const t = await p.ev("document.querySelector('article [role=alert]')?.innerText ?? ''");
  check('"…를 정말 삭제할까요? 되돌릴 수 없어요." + 보드 제목', /정말 삭제할까요\? 되돌릴 수 없어요/.test(t) && t.includes('CAMP 둘째 이슈 QA'), t);
  check('포커스가 [취소]', (await p.ev("document.activeElement?.innerText?.trim()")) === '취소', await p.ev("document.activeElement?.innerText"));
  await p.key('Escape'); await sleep(400);
  check('Esc 로 취소되고 [삭제 적용] 이 다시 보임', await p.ev("[...document.querySelectorAll('article button')].some(b=>b.innerText.trim()==='삭제 적용')"), '');
  obs('취소 뒤 포커스', await p.ev("document.activeElement?.innerText?.trim()"));
  check('DELETE 요청 0건', p.net.filter((n) => n.method === 'DELETE').length === 0, ''); await p.close();
});
S('CU08', '[모두 적용]: 삭제 제외 안내, 추가·수정·이동만 순차', async () => {
  const p = await start(); await newUser(p, 'cu08'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_all4 정리해 줘'); await p.waitFor('document.querySelectorAll("article").length>=4', 9000);
  check('"삭제는 모두 적용에 포함되지 않아요." 안내', /삭제는 모두 적용에 포함되지 않아요/.test(await p.text()), '');
  const n0 = p.net.length; await p.click('button', '모두 적용'); await sleep(3500);
  const calls = p.net.slice(n0).filter((n) => /\/api\/projects\/\d+\/issues/.test(n.url) && n.method !== 'GET');
  check('이슈 변경 요청 3건·DELETE 0건', calls.length === 3 && calls.every((n) => n.method !== 'DELETE'), calls.map((n) => n.method)); await p.close();
});
S('CU09', '적용 중: 카드 aria-busy=true·버튼 비활성, 다른 카드의 적용도 비활성(연타 방지). 실패(5xx·네트워크) → "적용하지 못했어요…" + 다시 시도·무시. 401 → 처리 중단 후 로그인 화면', async () => {
  const p = await start(); await newUser(p, 'cu09'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_all4 정리해 줘'); await p.waitFor('document.querySelectorAll("article").length>=4', 9000); await sleep(1500);
  let mode = 'pass';
  await p.intercept((rq) => { if (rq.method === 'GET' || !/\/api\/projects\/\d+\/issues(\/|$)/.test(rq.url)) return undefined; if (mode === 'slow') return { delay: 2000 }; if (mode === '500') return { status: 500, body: errBody('internal', '서버 오류') }; if (mode === 'net') return { fail: 'ConnectionFailed' }; if (mode === '401') return { status: 401, body: errBody('unauthorized', '로그인이 필요해요.') }; return undefined; });
  const ids = await p.ev(`[...document.querySelectorAll('[data-card-apply]')].map(b=>b.getAttribute('data-card-apply'))`); check('적용 가능한 카드 3개', ids.length === 3, ids);
  const art = (id) => `document.querySelector('[data-card="${id}"]')`; const mutN = () => p.net.filter((n) => n.method !== 'GET' && /\/api\/projects\/\d+\/issues(\/|$)/.test(n.url)).length;
  // 1) 적용 중(응답 2초 지연)
  mode = 'slow'; await p.click(`[data-card-apply="${ids[0]}"]`); await sleep(600);
  const s = await p.ev(`({busy:${art(ids[0])}?.getAttribute('aria-busy'), text:${art(ids[0])}?.innerText ?? '', enabledOwn:[...${art(ids[0])}.querySelectorAll('button')].filter(b=>!b.disabled).length, others:[...document.querySelectorAll('article')].filter(a=>a.getAttribute('data-card')!==${JSON.stringify(ids[0])}).flatMap(a=>[...a.querySelectorAll('button')].map(b=>b.disabled)), all:[...document.querySelectorAll('button')].filter(b=>/모두 적용$/.test(b.innerText.trim())).map(b=>b.disabled)})`);
  check('적용 중 카드 aria-busy=true, "적용하는 중…", 그 카드의 눌릴 버튼 0개', s.busy === 'true' && /적용하는 중/.test(s.text) && s.enabledOwn === 0, s);
  check('다른 카드의 버튼은 전부 비활성(3개 이상). [모두 적용]도 비활성(1개 이상 있어야 함)', s.others.length >= 3 && s.others.every((d) => d === true) && s.all.length >= 1 && s.all.every((d) => d === true), { others: s.others, all: s.all });
  const m1 = mutN(); await p.click(`[data-card-apply="${ids[1]}"]`).catch(() => { }); await sleep(300);
  check('적용 중 다른 카드 [적용]을 눌러도 요청이 늘지 않음(연타 방지)', mutN() === m1, { m1, now: mutN() });
  obs('적용 중 카드는 버튼을 비활성으로 두지 않고 화면에서 없앰(c.st===busy 이면 [적용]·[무시] 미표시, "적용하는 중…"만). 눌릴 수 없다는 목적은 충족', '');
  check('2초 뒤 적용 성공("적용했어요")', await p.waitFor(`/적용했어요/.test(${art(ids[0])}?.innerText ?? '')`, 8000), '');
  // 2) 5xx
  mode = '500'; await p.click(`[data-card-apply="${ids[1]}"]`); await p.waitFor(`!!document.querySelector('[data-card-retry="${ids[1]}"]')`, 5000);
  const f1 = await p.ev(`({t:${art(ids[1])}?.innerText ?? '', b:[...${art(ids[1])}.querySelectorAll('button')].map(b=>b.innerText.trim())})`);
  check('5xx → "적용하지 못했어요. 서버에 문제가 생겼어요…" + [다시 시도]·[무시]', /적용하지 못했어요\. 서버에 문제가 생겼어요\. 잠시 뒤에 다시 시도해주세요\./.test(f1.t) && f1.b.includes('다시 시도') && f1.b.includes('무시'), f1);
  // 3) 네트워크 끊김
  mode = 'net'; await p.click(`[data-card-apply="${ids[2]}"]`); await p.waitFor(`!!document.querySelector('[data-card-retry="${ids[2]}"]')`, 5000);
  const f2 = await p.ev(`({t:${art(ids[2])}?.innerText ?? '', b:[...${art(ids[2])}.querySelectorAll('button')].map(b=>b.innerText.trim())})`);
  check('네트워크 끊김 → "적용하지 못했어요. 서버에 연결할 수 없어요." + [다시 시도]·[무시]', /적용하지 못했어요\. 서버에 연결할 수 없어요\./.test(f2.t) && f2.b.includes('다시 시도') && f2.b.includes('무시'), f2);
  // 4) 401
  mode = '401'; await p.click(`[data-card-retry="${ids[1]}"]`);
  check('401 → 로그인 화면(카드·채팅 화면 사라짐)', await p.waitFor(`!!document.querySelector('#email') && document.querySelectorAll('article').length===0`, 6000), (await p.text()).slice(0, 80));
  await p.stopIntercept(); await p.close();
});
S('CU10', '화면 규칙(P4): 카드가 history 로 서버에 안 감 — 다음 채팅 요청 본문의 history 에 카드·actions·"<<<" 가 없음', async () => {
  const p = await start(); await newUser(p, 'cu10'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_ok 둘째 이슈를 빼 줘'); await p.waitFor('document.querySelectorAll("article").length>0', 9000); await sleep(1200);
  const chats = () => p.net.filter((n) => /\/api\/projects\/\d+\/chat$/.test(n.url) && n.method === 'POST'); const n1 = chats().length;
  await say(p, 'SCEN=act_ok 하나 더 봐 줘'); await sleep(2500);
  const rq = chats()[n1]; let body = null; try { body = JSON.parse(rq?.body ?? ''); } catch { }
  check('두 번째 채팅 요청을 가로채 읽음', !!body && Array.isArray(body.history), rq?.body?.slice(0, 120));
  const h = body?.history ?? [];
  check('history 에 첫 대화(2개)가 있고 항목은 role·text 키뿐', h.length >= 2 && h.every((x) => Object.keys(x).sort().join() === 'role,text'), h.map((x) => Object.keys(x).join('/')));
  check('history·본문 어디에도 <<< · ACTIONS · nonce · actions 가 없음', !/<<<|ACTIONS|nonce|"actions"|"cards"/i.test(JSON.stringify(body?.history ?? [])), JSON.stringify(h).slice(0, 200)); await p.close();
});
// 채팅 응답(SSE)의 done 이벤트 actions 중 id 가 있는 것의 id·target.id 를 형식이 틀린 값으로 바꿔 돌려주는 페이지 안 fetch 덮개(lib.mjs intercept 는 JSON 만 만들 수 있어서). 나머지 SSE 는 서버가 준 그대로.
const badIdChat = () => { const orig = window.fetch; const BAD = ['../x', 'camp-2', 'CAMP-2/../../x']; window.__cu11 = { total: 0, bad: [] };
  window.fetch = async function (u, o) { const r = await orig.apply(this, arguments); if (!/\/chat$/.test(String(u)) || o?.method !== 'POST') return r;
    const parts = (await r.text()).split(/(\r?\n\r?\n)/);
    for (let i = 0; i < parts.length; i++) { if (!/^event: ?done/m.test(parts[i])) continue; const lines = parts[i].split(/\r?\n/); const di = lines.findIndex((l) => l.startsWith('data:')); const d = JSON.parse(lines[di].slice(5));
      window.__cu11.total = (d.actions ?? []).length; for (const a of d.actions ?? []) { if (typeof a.id !== 'string') continue; const b = BAD[window.__cu11.bad.length % BAD.length]; window.__cu11.bad.push(b); a.id = b; if (a.target) a.target.id = b; }
      lines[di] = 'data: ' + JSON.stringify(d); parts[i] = lines.join('\n'); }
    return new Response(parts.join(''), { status: r.status, headers: { 'Content-Type': r.headers.get('content-type') ?? 'text/event-stream' } }); }; };
S('CU11', '카드 id 형식 방어: id 가 ^[A-Z]{2,5}-[0-9]{1,6}$ 가 아니면 카드를 만들지 않음(소문자·경로 문자 포함)', async () => {
  const p = await start(); await newUser(p, 'cu11'); await withBoard(p); await pickCamp(p);
  await p.ev(`(${badIdChat.toString()})()`);
  const n0 = p.net.length; await say(p, 'SCEN=act_all4 정리해 줘');
  await p.waitFor('window.__cu11.total>0', 9000); await sleep(1500);
  const w = await p.ev('window.__cu11'); check('준비: 서버 done.actions 4개 중 id 있는 3개의 id 를 "../x"·"camp-2"·"CAMP-2/../../x" 로 바꿔 보냄', w.total === 4 && w.bad.length === 3, w);
  const cs = await cardsOf(p);
  check('카드는 id 없는 추가 카드 1개만 생김(바뀐 3개는 버려짐)', cs.length === w.total - w.bad.length && cs.length === 1, cs.map((c) => c.label));
  check('카드 라벨·본문 어디에도 잘못된 id 문자열이 없음', !JSON.stringify(cs).match(/\.\.\/x|camp-2|CAMP-2\/\.\./), cs.map((c) => c.label));
  check('이슈 변경 요청 0건, [삭제 적용] 버튼 0개', p.net.slice(n0).filter((n) => n.method !== 'GET' && /\/api\/projects\/\d+\/issues/.test(n.url)).length === 0 && !cs.some((c) => c.buttons.some((b) => b.t === '삭제 적용')), ''); await p.close();
});
S('CU12', '포커스: 적용 성공 → 다음 카드 [적용](없으면 채팅 입력), 실패 → [다시 시도] (낭독 순서는 스크린리더가 필요해 수동 확인)', async () => {
  const p = await start(); await newUser(p, 'cu12'); await withBoard(p); await pickCamp(p);
  await say(p, 'SCEN=act_all4 정리해 줘'); await p.waitFor('document.querySelectorAll("article").length>=4', 9000); await sleep(1500);   // 스트림 끝 뒤 스크롤·레이아웃이 가라앉은 다음에 누른다(바로 누르면 버튼이 움직여 클릭이 빗나감)
  const active = () => p.ev(`(()=>{const a=document.activeElement;return {apply:a?.getAttribute('data-card-apply')??null,retry:a?.getAttribute('data-card-retry')??null,tag:a?.tagName,inAside:!!a?.closest('aside')}})()`);
  const applyIds = await p.ev(`[...document.querySelectorAll('[data-card-apply]')].map(b=>b.getAttribute('data-card-apply'))`);
  check('적용 가능한 카드 3개(추가·이동·수정)', applyIds.length === 3, applyIds);
  await p.click(`[data-card-apply="${applyIds[0]}"]`); await sleep(1200); let a = await active();
  check('첫 카드 적용 성공 → 포커스가 다음 카드 [적용]', a.apply === applyIds[1], a);
  await p.click(`[data-card-apply="${applyIds[1]}"]`); await sleep(1200); a = await active();
  check('둘째 적용 성공 → 포커스가 셋째 카드 [적용]', a.apply === applyIds[2], a);
  await p.click(`[data-card-apply="${applyIds[2]}"]`); await sleep(1200); a = await active();
  check('마지막 적용 성공 → 대기 [적용]이 없으니 채팅 입력(textarea)', a.tag === 'TEXTAREA' && a.inAside, a);
  await p.close();
  const q = await start(); await newUser(q, 'cu12b'); await withBoard(q); await pickCamp(q);
  await say(q, 'SCEN=act_ok 둘째 이슈를 빼 줘'); await q.waitFor('document.querySelectorAll("article").length>=2', 9000);
  await q.intercept((rq) => rq.method === 'POST' && /\/api\/projects\/\d+\/issues$/.test(rq.url) ? { status: 500, body: errBody('internal', '서버 오류') } : undefined);
  await q.click('article [data-card-apply]'); await sleep(1500); const b = await q.ev(`({retry:document.activeElement?.hasAttribute('data-card-retry'), txt:[...document.querySelectorAll('article')].map(x=>x.innerText).join('|')})`);
  check('적용 실패(5xx) → 포커스가 [다시 시도] + 5xx 문구', b.retry === true && /서버에 문제가 생겼어요/.test(b.txt), b);
  await q.stopIntercept(); await q.close();
});

// ───── 실행 ─────
const ids = Object.keys(scenarios).filter((id) => !ONLY.length || ONLY.includes(id));
for (const id of ids) {
  cur = id; console.log(`── ${id} ${scenarios[id].title}`);
  try { await scenarios[id].fn(); } catch (e) { rec('ERROR', String(e.message ?? e).slice(0, 200)); }
}
const failed = results.filter((x) => x.k === 'FAIL' || x.k === 'ERROR').map((x) => x.cur); const cnt = (k) => results.filter((x) => x.k === k).length;
console.log(`SUMMARY PASS ${cnt('PASS')} / FAIL ${cnt('FAIL')} / ERROR ${cnt('ERROR')} / OBS ${cnt('OBS')} / SKIP ${cnt('SKIP')}${failed.length ? '  FAIL/ERROR: ' + [...new Set(failed)].join(',') : ''}`);
process.exit(failed.length ? 1 : 0);
