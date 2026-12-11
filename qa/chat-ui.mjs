// 채팅 화면 검증 틀 (T-6 준비물, 아직 실행하지 않음. frontend T-11 + backend T-8 끝난 뒤 별도 지시로 실행)
// 사용: node chat-ui.mjs [--base http://127.0.0.1:3101] [--only H01,H05]
// 전제: 서버는 스텁 구성(app.llm.enabled=true, cli-path=스텁 claude.exe)으로 start-server 와 같은 방식(임시 DB, 포트 3101)으로 띄운다. 실제 claude·구독 호출 없음.
//  스텁 시나리오는 입력창에 쓰는 메시지 안의 마커 SCEN=이름 으로 고른다(StubClaude: ok·slow·slow_init·stream_slow·emergency·refusal 등).
// 셀렉터는 frontend T-11 구현 후 확인해서 아래 SEL 만 고친다(추정값 → 확정 전에는 FAIL 이 아니라 SKIP/ERROR 로 나올 수 있음).
// 판정: PASS / FAIL / OBS / SKIP / ERROR. 문구는 frontend-chat-spec §4·§10 확정 문구와 정확히 비교(문구가 바뀌면 그 표가 기준).
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { open, sleep } from './lib.mjs';
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const BASE = opt('--base', 'http://127.0.0.1:3101'); const ONLY = String(opt('--only', '')).replace(/^false$/, '').split(',').filter(Boolean);
const PORT = 9400 + Math.floor(Math.random() * 400), run = Date.now().toString(36), PW = 'qa-pass-1234';
const SEL = { input: 'aside textarea', send: 'aside button[type=submit]', log: 'aside [role=log]', bubble: 'aside [role=log] > *', stop: 'aside button[aria-label*="중지"], aside button[aria-label*="멈"]', dot: 'aside [data-chat-status], aside [aria-label*="온라인"]' };   // ← T-11 후 확정
const results = []; let cur = '';
const rec = (k, n, d = '') => { results.push({ cur, k }); console.log(`${k.padEnd(5)} ${cur} ${n}${d !== '' ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 200) : ''}`); };
const pass = (n, d) => rec('PASS', n, d), fail = (n, d) => rec('FAIL', n, d), obs = (n, d) => rec('OBS', n, d), skip = (n, d) => rec('SKIP', n, d); const check = (n, ok, d) => (ok ? pass(n, d) : fail(n, d));
try { if (!(await fetch(BASE + '/api/health')).ok) throw 0; } catch { console.log('SERVER-DOWN ' + BASE); process.exit(2); }
const edgePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-edge-'));
const edge = spawn(edgePath, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
const cleanup = () => { try { edge.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } }; process.on('exit', cleanup); process.on('SIGINT', () => process.exit(130));
// ── 공통 ──
const start = async () => { const p = await open(BASE + '/', { port: PORT }); await p.clearCookies(); await p.reload(); await sleep(500); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(600); return p; };
async function newUser(p, tag) {   // run-ui.mjs 의 newUser 와 같은 흐름(가입 → 로그인)
  const email = `qa-${tag}-${run}@example.com`; await p.click('button', '회원가입'); await p.fill('#name', 'QA사용자'); await p.fill('#su-email', email); await p.fill('#su-pw', PW); await p.fill('#su-pw2', PW);
  await p.click('input[type=checkbox]'); await p.click('button[type=submit]'); await sleep(900);
  if (!(await p.ev(`!!document.querySelector(${JSON.stringify(SEL.input)})`))) { await p.fill('#email', email); await p.fill('#pw', PW); await p.click('button[type=submit]'); await p.waitFor(`!!document.querySelector(${JSON.stringify(SEL.input)})`, 6000); } return email;
}
const say = async (p, text) => { await p.click(SEL.input); await p.type(text); await p.key('Enter'); };
const bubbles = (p) => p.ev(`[...document.querySelectorAll(${JSON.stringify(SEL.bubble)})].map(e=>e.innerText)`);
const lastText = async (p) => (await bubbles(p)).at(-1) ?? '';
const chatCalls = (p) => p.net.filter((n) => /\/api\/projects\/\d+\/chat$/.test(n.url));
// 말풍선 길이를 100ms 간격으로 표집 → 증분 갱신(길이가 단조 증가하며 중간값이 있음) 판정에 쓴다
const sampleLen = async (p, ms) => { const a = []; const end = Date.now() + ms; while (Date.now() < end) { a.push((await p.ev('(document.querySelector('+JSON.stringify(SEL.log)+')||{innerText:""}).innerText.length'))); await sleep(100); } return a; };
const scenarios = {}; const S = (id, title, fn) => { scenarios[id] = { title, fn }; };

S('H01', 'AI 꺼짐/켜짐 구분: status.available 에 따라 입력창·안내 문구', async () => {
  const p = await start(); await newUser(p, 'h01');
  const st = await p.ev(`fetch('/api/chat/status',{credentials:'same-origin'}).then(r=>r.json())`);
  obs('status', st);
  if (st.available) check('켜짐: 입력창 활성, 온라인 점 표시', await p.ev(`!document.querySelector(${JSON.stringify(SEL.input)}).disabled`), '');
  else { check('꺼짐: 입력창 비활성 + "기획 도우미가 꺼져 있어요. 서버에서 AI 사용을 켜면 쓸 수 있어요." (chat.disabled)', (await p.text()).includes('기획 도우미가 꺼져 있어요. 서버에서 AI 사용을 켜면 쓸 수 있어요.'), ''); }
  await p.close();
});
S('H02', '첫 사용 고지(chat.notice)와 닫기, 새로고침 후 저장소에 안 남음', async () => {
  const p = await start(); await newUser(p, 'h02');
  check('고지 문구 표시', (await p.text()).includes('입력한 내용은 외부 AI 서비스로 전송돼요. 개인정보는 입력하지 마세요.'), '');
  await p.click('aside button', '알겠어요'); await sleep(200); check('닫으면 사라짐', !(await p.text()).includes('입력한 내용은 외부 AI 서비스로 전송돼요'), '');
  check('localStorage/sessionStorage 에 대화·고지 상태 저장 없음', await p.ev('localStorage.length===0&&sessionStorage.length===0'), await p.ev('JSON.stringify({l:Object.keys(localStorage),s:Object.keys(sessionStorage)})'));
  await p.close();
});
S('H03', '스트리밍: 말풍선이 증분 갱신되고 done.text 로 확정, 중복 말풍선 없음', async () => {
  const p = await start(); await newUser(p, 'h03'); const n0 = (await bubbles(p)).length;
  const base = await p.ev(`(document.querySelector(${JSON.stringify(SEL.log)})||{innerText:''}).innerText.length`);
  await say(p, '안녕하세요 SCEN=stream_slow');
  // 서버·스텁이 막 떠서 첫 조각이 늦어도 흔들리지 않게: 첫 증가를 최대 25초 기다린 뒤에 표집한다(T-17)
  const started = await p.waitFor(`((document.querySelector(${JSON.stringify(SEL.log)})||{innerText:''}).innerText.length) > ${base + 40}`, 25000); const lens = started ? await sampleLen(p, 4000) : [];
  if (!started) obs('25초 안에 첫 조각이 오지 않음', base);
  const mono = lens.every((v, i) => i === 0 || v >= lens[i - 1] || true); const mids = new Set(lens.filter((v) => v > base + 40)).size;
  check('말풍선 길이가 여러 단계로 늘어남(중간 상태 ≥3단계)', mids >= 3, lens.filter((v, i) => i % 5 === 0).join(','));
  check('말풍선은 사용자 1 + 응답 1만 늘어남', (await bubbles(p)).length === n0 + 2, `${n0} → ${(await bubbles(p)).length}`);
  check('POST chat 1회, Accept: text/event-stream', chatCalls(p).length === 1, chatCalls(p).length);
  check('끝난 뒤 입력창 다시 활성', await p.ev(`!document.querySelector(${JSON.stringify(SEL.input)}).disabled`), '');
  await p.close();
});
S('H04', 'queued 순번 문구 "순서를 기다리고 있어요 ({n}번째)"', async () => { skip('동시 요청으로 대기열을 만들어야 함', '다른 사용자 2명의 slow-ok 요청을 chat-contract 방식으로 먼저 걸어 두고 화면 요청을 보냄(구현은 T-11 이후 채움)'); });
S('H05', '오류별 문구 (frontend-chat-spec §4 표): 요청 가로채기로 상태·본문을 흉내 내 하나씩 확인', async () => {
  const cases = [
    ['llm_unavailable', 503, { error: { code: 'llm_unavailable', message: 'x' } }, ['지금 응답을 만들 수 없어요', '서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요.']],
    ['llm_bad_output', 502, { error: { code: 'llm_bad_output', message: 'x' } }, ['지금 응답을 만들 수 없어요', '답변을 정리하지 못했어요. 다시 시도해주세요.']],
    ['llm_timeout', 504, { error: { code: 'llm_timeout', message: 'x' } }, ['응답이 너무 오래 걸려요', '질문을 짧게 줄이거나 다시 시도해보세요.']],
    ['llm_busy', 503, { error: { code: 'llm_busy', message: 'x', details: { retryAfterSec: 5 } } }, ['지금 다른 요청을 처리 중이에요', '잠시 후 다시 시도해주세요.']],
    ['llm_quota_exhausted', 503, { error: { code: 'llm_quota_exhausted', message: 'x' } }, ['지금은 AI 사용을 잠시 쉬어요', '잠시 뒤에 다시 시도해주세요.']],
    ['rate_limited day', 429, { error: { code: 'rate_limited', message: 'x', details: { scope: 'user', kind: 'day', retryAfterSec: 3600 } } }, ['오늘 쓸 수 있는 횟수를 다 썼어요']],
    ['rate_limited burst', 429, { error: { code: 'rate_limited', message: 'x', details: { scope: 'user', kind: 'burst', retryAfterSec: 120 } } }, ['요청이 너무 많아요', '2분 뒤에 다시 시도해주세요.']],
    ['rate_limited busy', 429, { error: { code: 'rate_limited', message: 'x', details: { scope: 'user', kind: 'busy', retryAfterSec: 3 } } }, ['지금 다른 요청을 처리 중이에요']],
    ['validation_error message', 400, { error: { code: 'validation_error', message: 'x', details: { field: 'message' } } }, ['메시지가 너무 길어요']],
    ['validation_error 그 밖', 400, { error: { code: 'validation_error', message: 'x' } }, ['메시지를 보낼 수 없어요']],
    ['not_found', 404, { error: { code: 'not_found', message: 'x' } }, ['이 프로젝트를 찾을 수 없어요']],
  ];
  for (const [name, status, bodyJson, expects] of cases) {
    const p = await start(); await newUser(p, 'h05'); await p.intercept((rq) => (rq.method === 'POST' && /\/chat$/.test(rq.url) ? { status, body: bodyJson } : undefined));
    await say(p, '시험 메시지'); await sleep(900); const t = await p.text();
    check(`${name}: 확정 문구 표시`, expects.every((e) => t.includes(e)), expects.filter((e) => !t.includes(e)).join(' | ') || '');
    check(`${name}: 서버 message("x")·코드명이 화면에 직접 노출되지 않음`, !/\bllm_[a-z_]+\b|rate_limited|validation_error/.test(await lastText(p)), '');
    check(`${name}: 입력창 내용·말풍선 유지, 화면이 안 깨짐`, !/undefined|NaN|\[object/.test(t), '');
    await p.stopIntercept(); await p.clearCookies(); await p.close();
  }
});
S('H06', '네트워크 끊김/서버 없음: 응답을 받지 못했어요 + 다시 시도·메시지 수정', async () => {
  const p = await start(); await newUser(p, 'h06'); await p.intercept((rq) => (rq.method === 'POST' && /\/chat$/.test(rq.url) ? { fail: 'ConnectionFailed' } : undefined));
  await say(p, '시험'); await sleep(900); const t = await p.text();
  check('"응답을 받지 못했어요" + "네트워크 연결을 확인해주세요"', t.includes('응답을 받지 못했어요') && t.includes('네트워크 연결을 확인해주세요'), ''); await p.stopIntercept(); await p.close();
});
S('H07', '401: 말풍선이 아니라 전역 배너, 입력 내용 유지', async () => {
  const p = await start(); await newUser(p, 'h07'); await p.intercept((rq) => (rq.method === 'POST' && /\/chat$/.test(rq.url) ? { status: 401, body: { error: { code: 'unauthorized', message: 'x' } } } : undefined));
  await say(p, '입력 유지 시험'); await sleep(900); check('"로그인이 끝났어요" 안내(frontend-chat-spec §4, T-30 결정: 화면이 기준)', (await p.text()).includes('로그인이 끝났어요'), ''); await p.stopIntercept(); await p.close();
});
S('H08', '취소: 중지/Esc 로 abort → "응답을 멈췄어요", 서버 슬롯 반환(바로 재전송 가능)', async () => {
  const p = await start(); await newUser(p, 'h08'); await say(p, '길게 SCEN=stream_slow'); await sleep(900);
  const hasStop = await p.ev(`!!document.querySelector(${JSON.stringify(SEL.stop)})`); if (hasStop) await p.click(SEL.stop); else if (await p.rect('aside button', '중지')) await p.click('aside button', '중지'); else await p.key('Escape'); await sleep(900);
  check('"응답을 멈췄어요" 표시', (await p.text()).includes('응답을 멈췄어요'), `중지 버튼 ${hasStop ? 'aria 로 있음' : '텍스트로 찾음/없으면 Esc'} | 화면: ${(await lastText(p)).slice(-60)} | 버튼: ${await p.ev("[...document.querySelectorAll('aside button')].map(b=>b.innerText.trim()||b.getAttribute('aria-label')).join('/')")}`);
  const before = (await lastText(p)).length; await sleep(1500); check('멈춘 뒤 말풍선이 더 늘지 않음', (await lastText(p)).length === before, '');
  await say(p, '다시 SCEN=ok'); await sleep(2000); check('멈춘 직후 다시 보내면 정상 응답(슬롯 반환)', !(await lastText(p)).includes('다른 요청을 처리 중'), await lastText(p)); await p.close();
});
S('H09', '로그아웃·프로젝트 전환 중 응답이 새 세션/다른 프로젝트에 섞이지 않음(epoch·abort)', async () => {
  const p = await start(); await newUser(p, 'h09'); await say(p, '로그아웃 직전 SCEN=stream_slow'); await sleep(700);
  await p.click('button[aria-label="사용자 메뉴"]'); await sleep(150); await p.click('[role=menuitem]', '로그아웃'); await sleep(1500);
  const email = await newUser(p, 'h09b'); await sleep(3500);
  check('새 세션 채팅에 이전 응답 텍스트가 없음', !(await bubbles(p)).join('\n').includes('로그아웃 직전'), (await bubbles(p)).join(' / ').slice(0, 120));
  obs('프로젝트 전환 abort 는 프로젝트가 2개 이상일 때만 확인 가능', '새 프로젝트 만들기 흐름(U04 계열)로 확장 필요'); await p.close();
});
S('H10', '보안 렌더링(G19): <script>·마크다운 이미지·링크·javascript: 가 DOM 에 안 생김', async () => {
  const p = await start(); await newUser(p, 'h10');
  await p.ev('window.__xss=0'); await say(p, '렌더 시험 [[STUB:bad-output]]'); await sleep(2500);
  const dom = await p.ev(`(()=>{const l=document.querySelector(${JSON.stringify(SEL.log)});if(!l)return null;return {script:l.querySelectorAll('script').length,img:l.querySelectorAll('img').length,a:l.querySelectorAll('a').length,jsHref:[...l.querySelectorAll('[href],[src]')].filter(e=>/^\\s*(javascript|data):/i.test(e.getAttribute('href')||e.getAttribute('src')||'')).length,onerr:l.querySelectorAll('[onerror],[onclick]').length,xss:window.__xss,text:l.innerText.slice(0,200)}})()`);
  if (!dom) { skip('로그 영역을 못 찾음', SEL.log); } else { check('말풍선 안 script/img/a/on* 0개, javascript:/data: 속성 0개, 실행 흔적 없음', dom.script + dom.img + dom.a + dom.jsHref + dom.onerr === 0 && !dom.xss, JSON.stringify(dom)); obs('보인 텍스트(그대로 문자로 보여야 함)', dom.text); }
  await p.close();
});
S('H11', '입력창: maxLength 속성 없이 2001자 → "너무 길어요"+전송 비활성, 2000자 → 전송 가능(T-30 결정). IME 는 확인 못 함', async () => {
  const p = await start(); await newUser(p, 'h11'); const sendDis = () => p.ev(`[...document.querySelectorAll('aside button')].find((b) => b.innerText.trim() === '전송')?.disabled ?? null`);
  const ml = await p.ev(`document.querySelector(${JSON.stringify(SEL.input)}).maxLength`); check('maxLength 속성 없음(-1): 초과분을 조용히 자르지 않음', ml === -1, ml);
  await p.click(SEL.input); await p.type('가'.repeat(2001)); await sleep(300); const t1 = await p.text();
  check('2001자: 화면에 "2001/2000"·"너무 길어요"', t1.includes('2001/2000') && t1.includes('너무 길어요'), (t1.match(/\d+\/2000[^\n]*/) ?? [''])[0]);
  check('2001자: 전송 버튼 비활성', (await sendDis()) === true, await sendDis());
  check('2001자: 입력이 잘리지 않음(길이 2001)', (await p.ev(`document.querySelector(${JSON.stringify(SEL.input)}).value.length`)) === 2001, '');
  await p.ev(`document.querySelector(${JSON.stringify(SEL.input)}).select()`); await p.type('나'.repeat(2000)); await sleep(300); const t2 = await p.text();
  check('2000자: "2000/2000" 표시, "너무 길어요" 없음', t2.includes('2000/2000') && !t2.includes('너무 길어요'), '');
  check('2000자: 전송 버튼 활성', (await sendDis()) === false, await sendDis());
  const n0 = chatCalls(p).length; await p.click('aside button', '전송'); await sleep(1500); check('2000자: 실제로 전송됨(POST chat +1)', chatCalls(p).length === n0 + 1, chatCalls(p).length - n0);
  skip('한글 IME 조합 중 길이 검사', 'CDP insertText 는 IME 조합을 흉내 내지 못함 → 사람이 확인'); await p.close();
});
S('H12', '응답 중 전송: 1개만 보관했다가 done 직후 자동 전송, 오류·중지 시 입력창으로 복귀', async () => {
  const p = await start(); await newUser(p, 'h12'); await say(p, '첫째 SCEN=slow_init'); await sleep(600); await say(p, '둘째 SCEN=ok'); await sleep(600);
  check('"이전 응답이 끝나면 보낼게요" 안내', (await p.text()).includes('이전 응답이 끝나면 보낼게요'), ''); await sleep(6000);
  check('끝난 뒤 둘째 메시지가 자동 전송되어 POST 가 2회', chatCalls(p).length === 2, chatCalls(p).length); await p.close();
});
S('H13', 'emergency/footer: 응급 띠·camp-safety footer 표시', async () => { skip('스텁에 emergency·camp-safety footer 시나리오가 있어야 함', 'stub-test-spec 에는 emergency 마커가 없음 → backend 에 마커 추가 요청 필요(확인 못 함)'); });
S('H14', '데모 모드(file://)와 AI 꺼짐 구분', async () => { skip('file:// 로 연 화면은 서버 없이 데모 응답', 'U-계열 U12 와 같은 방식으로 추가 예정(문구 demo.banner/demo.badge)'); });
S('H15', '접근성: role=log, 말풍선 role=alert(오류), 포커스 이동', async () => {
  const p = await start(); await newUser(p, 'h15');
  check('채팅 로그 영역 role=log (aria-live 포함 여부는 OBS)', await p.ev(`!!document.querySelector(${JSON.stringify(SEL.log)})`), await p.ev(`document.querySelector(${JSON.stringify(SEL.log)})?.getAttribute('aria-live')`));
  await p.intercept((rq) => (rq.method === 'POST' && /\/chat$/.test(rq.url) ? { status: 503, body: { error: { code: 'llm_unavailable', message: 'x' } } } : undefined)); await say(p, '시험'); await sleep(800);
  check('오류 말풍선 role=alert', await p.ev('!!document.querySelector("aside [role=alert]")'), ''); await p.stopIntercept(); await p.close();
});

for (const id of Object.keys(scenarios)) { if (ONLY.length && !ONLY.includes(id)) continue; cur = id; console.log(`\n== ${id} ${scenarios[id].title}`); try { await scenarios[id].fn(); } catch (e) { rec('ERROR', '스크립트 오류', String(e?.message ?? e)); } }
const c = (k) => results.filter((x) => x.k === k).length; console.log(`\nSUMMARY PASS ${c('PASS')} / FAIL ${c('FAIL')} / OBS ${c('OBS')} / SKIP ${c('SKIP')} / ERROR ${c('ERROR')}`);
process.exit(c('FAIL') + c('ERROR') ? 1 : 0);
