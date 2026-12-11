// API 연결 화면 검증 (Edge 헤드리스 + CDP, 실제 마우스·키 이벤트).
// 사용: node run-ui.mjs [--base http://127.0.0.1:3101] [--only U03,U04] [--kill-server] [--force]
//  - 서버는 start-server.ps1 로 먼저 띄운다(임시 DB). 화면은 서버가 / 로 내려주는 frontend/dist/index.html 을 쓴다.
//  - 각 줄: PASS / FAIL / OBS(관찰값, 판정 없음) / SKIP(못 함, 사유) / ERROR(스크립트 오류). 마지막에 요약.
//  - 화면 문구는 frontend 구현에 따라 달라지므로 문구 일치가 아니라 "상태·요청·중복 없음"을 판정하고, 문구는 OBS 로 남긴다.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import url from 'node:url';
import { open, sleep } from './lib.mjs';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const BASE = opt('--base', 'http://127.0.0.1:3101');
const ONLY = String(opt('--only', '')).replace(/^false$/, '').split(',').filter(Boolean);
const KILL = !!opt('--kill-server', false); const FORCE = !!opt('--force', false);
const HERE = path.dirname(url.fileURLToPath(import.meta.url)); const PORT = 9400 + Math.floor(Math.random() * 400);
const run = Date.now().toString(36); const PW = 'qa-pass-1234';
const results = []; let cur = '';
const rec = (kind, name, detail = '') => { results.push({ cur, kind, name }); console.log(`${kind.padEnd(5)} ${cur} ${name}${detail !== '' && detail !== undefined ? '  — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 300) : ''}`); };
const pass = (n, d) => rec('PASS', n, d), fail = (n, d) => rec('FAIL', n, d), obs = (n, d) => rec('OBS', n, d), skip = (n, d) => rec('SKIP', n, d);
const check = (n, ok, d) => (ok ? pass(n, d) : fail(n, d));
const BAD = /undefined|NaN|\[object|SyntaxError|Unexpected token|TypeError|Cannot read/;

// ── 서버 확인 ──
try { const h = await fetch(BASE + '/api/health'); if (!h.ok) throw new Error(String(h.status)); } catch (e) { console.log(`SERVER-DOWN: ${BASE}/api/health 응답 없음. start-server.ps1 로 먼저 서버를 띄우세요.`); process.exit(3); }
// 시작 전에 서버를 같은 임시 DB로 재기동해 로그인·가입 한도(메모리)를 비운다. 다른 방식으로 띄운 서버면 건너뜀(--no-restart 로도 건너뜀).
if (fs.existsSync(path.join(os.tmpdir(), 'hub-qa-server')) && !opt('--no-restart', false)) { const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, 'restart-server.ps1')], { encoding: 'utf8', timeout: 300000 }); console.log('서버 재기동(한도 초기화):', (r.stdout || r.stderr || '').trim().slice(-40)); }
// ── Edge 기동 ──
const edgePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
if (!edgePath) { console.log('Edge를 찾지 못함'); process.exit(3); }
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-edge-'));
const edge = spawn(edgePath, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
const cleanup = () => { try { edge.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } };
process.on('exit', cleanup); process.on('SIGINT', () => process.exit(130));
const O = (extra = {}) => ({ port: PORT, ...extra });
const ps = (f) => spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, f)], { encoding: 'utf8', timeout: 300000 });

// ── 공통 동작 ──
const inApp = (p) => p.ev('!!document.querySelector("aside textarea")');
const onLogin = (p) => p.ev('!!document.querySelector("#email") && !document.querySelector("aside textarea")');
const alertText = (p) => p.ev('[...document.querySelectorAll("[role=alert],[role=status]")].map(e=>e.textContent.trim()).filter(Boolean).join(" | ")');
const srv = (p, p2, init) => p.ev(`fetch(${JSON.stringify(p2)},${JSON.stringify({ credentials: 'same-origin', ...(init || {}) })}).then(async r=>({s:r.status,j:await r.json().catch(()=>null)}))`);
const apiCalls = (p, re) => p.net.filter((n) => n.url.includes('/api/') && (!re || re.test(n.method + ' ' + n.url.replace(BASE, ''))));
async function start(extra) { const p = await open(BASE + '/', O(extra)); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(600); return p; }
async function login(p, email, pw = PW) { await p.fill('#email', email); await p.fill('#pw', pw); await p.click('button[type=submit]'); return p.waitFor('!!document.querySelector("aside textarea")', 6000); }
let signups = 0;
async function signup(p, email, pw = PW, name = 'QA사용자') {
  // 서버는 가입을 IP당 10회/시간으로 제한한다(메모리 저장). 8회째부터는 서버를 같은 DB로 재기동해 한도를 초기화한다.
  if (++signups > 8) { const r = ps('restart-server.ps1'); obs('가입 한도 회피: 서버 재기동', (r.stdout || r.stderr || '').trim().slice(-60)); signups = 1; await sleep(500); await p.reload(); await sleep(1200); }
  await p.click('button', '회원가입'); await p.fill('#name', name); await p.fill('#su-email', email); await p.fill('#su-pw', pw); await p.fill('#su-pw2', pw);
  await p.click('input[type=checkbox]'); await p.click('button[type=submit]'); await sleep(900);
}
async function newUser(p, tag) {
  const email = `qa-${tag}-${run}@example.com`; await signup(p, email);
  if (!(await inApp(p))) { if (!(await onLogin(p))) await p.click('button', '로그인'); await login(p, email); }
  return email;
}
const logout = async (p) => { await p.click('button[aria-label="사용자 메뉴"]'); await sleep(150); await p.click('[role=menuitem]', '로그아웃'); await sleep(800); };
const nav = async (p, label) => { await p.click('nav button', label); await sleep(400); };
const rows = (p) => p.ev('[...document.querySelectorAll("main [role=button]")].map(d=>d.textContent)');
const issuesFromServer = async (p) => {
  const ps_ = await srv(p, '/api/projects'); const pid = ps_.j?.projects?.find((x) => x.key === 'PRJ')?.id;
  const r = await srv(p, `/api/projects/${pid}/issues`); return { pid, issues: r.j?.issues ?? [] };
};
const sumIssues = (t) => (t.match(/이슈 (\d+)건/g) || []).reduce((a, s) => a + +s.match(/\d+/)[0], 0);
const scenarios = {};
const S = (id, title, fn) => { scenarios[id] = { title, fn }; };

S('U00', '사전 점검: 화면이 /api 를 실제로 부르는가', async () => {
  const p = await start(); const calls = apiCalls(p); const me = calls.find((c) => /auth\/me/.test(c.url));
  check('로드 시 GET /api/auth/me 호출', !!me, `api calls=${calls.length}`);
  check('비로그인이면 me 401 → 로그인 화면', me?.status === 401 && await onLogin(p), `status=${me?.status}`);
  check('콘솔 예외 없음', !p.logs.some((l) => l.startsWith('EXC')), p.logs.filter((l) => l.startsWith('EXC')).join(' | '));
  await p.close();
  if (!me && !FORCE) { console.log('NOT-WIRED: 화면이 아직 API에 연결되지 않은 것 같음. 이후 시나리오는 의미가 없어 중단(--force 로 강행).'); process.exitCode = 2; throw new Error('not-wired'); }
});

S('U01', '가입(202)→로그인→캠핑 프로젝트·이슈 11건', async () => {
  const p = await start(); await newUser(p, 'u01');
  const su = apiCalls(p, /POST \/api\/auth\/signup/)[0], lg = apiCalls(p, /POST \/api\/auth\/login/)[0];
  check('POST signup 202', su?.status === 202, su?.status); check('POST login 200', lg?.status === 200, lg?.status);
  check('앱 화면 진입', await inApp(p));
  check('쿠키 sid HttpOnly(JS로 못 읽음)', !(await p.ev('document.cookie')).includes('sid') && (await p.cookies()).some((c) => c.name === 'sid' && c.httpOnly));
  check('localStorage·sessionStorage에 비밀번호·토큰 없음', !(await p.ev('JSON.stringify([localStorage,sessionStorage])')).match(new RegExp(PW + '|sid|token', 'i')));
  const opts = await p.ev('[...document.querySelectorAll("nav select option")].map(o=>o.textContent)'); check('프로젝트 1개(캠핑 안전)', opts.length === 1 && /캠핑/.test(opts[0]), opts);
  await nav(p, '백로그'); check('백로그 이슈 합 11건', sumIssues(await p.text()) === 11, sumIssues(await p.text()));
  await nav(p, '개요'); obs('개요 숫자', (await p.ev('document.querySelector("main").innerText')).match(/\d+%|전체 \d+건 중 \d+건/g));
  check('채팅 첫 인사 표시', (await p.text()).includes('캠핑')); obs('가입 직후 화면 문구', await alertText(p)); await p.close();
});

S('U02', '이슈 추가·이동(실제 드래그)·수정·삭제, 서버와 일치', async () => {
  const p = await start(); await newUser(p, 'u02'); await nav(p, '백로그');
  await p.click('input[aria-label="새 이슈 제목"]'); await p.key('Enter');
  check('빈 제목 추가는 요청 없이 오류 문구', !apiCalls(p, /POST .*\/issues$/).length && /제목/.test(await alertText(p)), await alertText(p));
  await p.type('QA 추가 이슈'); await p.key('Enter'); await sleep(900);
  const add = apiCalls(p, /POST .*\/issues$/); check('이슈 추가 POST 1회, 201', add.length === 1 && add[0].status === 201, add.map((a) => a.status));
  check('추가한 이슈가 화면에 1번만 표시', (await rows(p)).filter((r) => r.includes('QA 추가 이슈')).length === 1);
  let s = await issuesFromServer(p); const mine = s.issues.find((i) => i.title === 'QA 추가 이슈'); check('서버에도 저장됨(12건)', !!mine && s.issues.length === 12, `n=${s.issues.length}`);
  await p.click('main [role=button]', 'QA 추가 이슈'); await sleep(300);
  check('패널 열림·제목 포커스', (await p.ev('document.activeElement.getAttribute("aria-label")')) === '이슈 제목');
  await p.fill('[data-issue-panel] input', 'QA 수정됨'); await p.click('[data-issue-panel] textarea'); await p.type('상세 설명');
  const setSel = (id, v) => p.ev(`(()=>{const s=document.querySelector('#${id}');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,${JSON.stringify(v)});s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await setSel('iss-type', 'bug'); await setSel('iss-priority', '높음'); await setSel('iss-assignee', '이설계'); await setSel('iss-sprint', 'S1'); await setSel('iss-status', 'doing'); await sleep(1200);
  s = await issuesFromServer(p); const m2 = s.issues.find((i) => i.id === mine?.id);
  check('서버 반영: 제목·설명·유형·우선순위·담당자·스프린트·상태', !!m2 && m2.title === 'QA 수정됨' && m2.desc === '상세 설명' && m2.type === 'bug' && m2.priority === '높음' && m2.assignee === '이설계' && m2.sprint === 'S1' && m2.status === 'doing', JSON.stringify(m2));
  const patches = apiCalls(p, /PATCH /); obs('PATCH 호출 수(글자마다 보내면 많음)', `${patches.length}회, 실패 ${patches.filter((x) => x.status >= 400).length}`);
  await p.key('Escape');
  await nav(p, '스프린트 보드'); const a = await p.rect('main [draggable]', 'QA 수정됨'); const col = await p.rect('main .grid-cols-3 > div:nth-child(3)');
  if (!a || !col) skip('보드 드래그', '카드/열을 못 찾음');
  else {
    const ok = await p.drag(a, { x: col.x, y: col.y + 80 }); await sleep(900);
    if (!ok) skip('보드 드래그', '드래그 인터셉트 실패');
    else { const mv = apiCalls(p, /POST .*\/move$/); check('드래그 → POST move 200', mv.length >= 1 && mv.at(-1).status === 200, mv.map((x) => x.status)); s = await issuesFromServer(p); check('서버 상태 done', s.issues.find((i) => i.id === mine.id)?.status === 'done'); }
  }
  await nav(p, '백로그'); await p.click('main [role=button]', 'QA 수정됨'); await sleep(300);
  const hasDel = await p.ev('[...document.querySelectorAll("[data-issue-panel] button")].some(b=>/삭제/.test(b.textContent+b.getAttribute("aria-label")))');
  if (!hasDel) skip('이슈 삭제', '화면에 삭제 버튼이 없음(frontend 범위 확인 필요)');
  else {
    await p.click('[data-issue-panel] button', '삭제'); await sleep(500);
    if (await p.ev('document.querySelector("[data-issue-panel]")?.innerText.includes("삭제할까요")')) { obs('삭제 확인 단계', '패널 안 확인(삭제/취소)'); await p.click('[data-issue-panel] button', '삭제'); await sleep(700); }   // 확인 단계가 있으면 한 번 더
    const del = apiCalls(p, /DELETE /); check('DELETE 200', del.length === 1 && del[0].status === 200, del.map((x) => x.status));
    s = await issuesFromServer(p); check('서버에서 사라짐(11건)', s.issues.length === 11 && !s.issues.some((i) => i.id === mine.id));
    check('화면에서도 사라지고 패널 닫힘', !(await rows(p)).some((r) => r.includes('QA 수정됨')) && !(await p.ev('!!document.querySelector("[data-issue-panel]")')));
  }
  check('콘솔 예외 없음', !p.logs.some((l) => l.startsWith('EXC'))); await p.close();
});

S('U03', '새로고침 후 유지 / 로그아웃 / 로그아웃 뒤 접근', async () => {
  const p = await start(); const email = await newUser(p, 'u03'); await nav(p, '백로그');
  await p.click('input[aria-label="새 이슈 제목"]'); await p.type('새로고침 확인'); await p.key('Enter'); await sleep(800);
  await p.reload(); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(1200);
  check('새로고침 후에도 로그인 유지(me 200)', (await inApp(p)) && apiCalls(p, /GET \/api\/auth\/me/).some((c) => c.status === 200));
  await nav(p, '백로그'); check('추가한 이슈 유지', (await rows(p)).some((r) => r.includes('새로고침 확인')));
  obs('새로고침 후 화면 위치(선택 프로젝트·메뉴)', await p.ev('document.querySelector("main h1").textContent+" / "+document.querySelector("nav select").value'));
  await logout(p);
  const lo = apiCalls(p, /POST \/api\/auth\/logout/).at(-1); check('POST logout 200', lo?.status === 200, lo?.status); check('로그인 화면 표시', await onLogin(p));
  check('로그아웃 후 화면에 이전 데이터 없음', !(await p.text()).includes('새로고침 확인'));
  check('로그아웃 후 me 401', (await srv(p, '/api/auth/me')).s === 401); check('로그아웃 후 projects 401', (await srv(p, '/api/projects')).s === 401);
  await p.reload(); await sleep(1200); check('로그아웃 후 새로고침해도 로그인 화면', await onLogin(p));
  const again = await login(p, email); await nav(p, '백로그'); check('다시 로그인하면 데이터 그대로', again && (await rows(p)).some((r) => r.includes('새로고침 확인'))); await p.close();
});

S('U04', '세션 만료(401) → 로그인 화면', async () => {
  const p = await start(); await newUser(p, 'u04'); await nav(p, '백로그'); await p.clearCookies();
  await p.click('input[aria-label="새 이슈 제목"]'); await p.type('만료 후 추가'); await p.key('Enter'); await sleep(1200);
  const last = apiCalls(p, /POST .*\/issues$/).at(-1); check('서버가 401 응답', last?.status === 401, last?.status);
  check('로그인 화면으로 이동', await onLogin(p)); obs('만료 안내 문구', await alertText(p));
  check('이전 사용자 데이터가 남아 보이지 않음', !(await p.text()).includes('만료 후 추가') && !(await p.text()).includes('캠핑 안전 점검 서비스 기획을')); await p.close();
});

S('U05', '가입·로그인 오류 문구 (계정 열거 방지)', async () => {
  const p = await start(); const email = await newUser(p, 'u05'); await logout(p);
  // 이미 있는 이메일 + 다른 비밀번호로 가입: 서버는 202(같은 응답)이지만 이어지는 로그인은 401이어야 하고, 화면은 로그인 상태가 되면 안 된다.
  await signup(p, email, 'other-pass-5678'); const t1 = await alertText(p); const st = apiCalls(p, /POST \/api\/auth\/signup/).at(-1)?.status; obs('이미 있는 이메일(다른 비밀번호) 가입 화면 결과', `${t1} (status ${st})`);
  check('이미 있는 이메일에 다른 비밀번호로 가입해도 로그인되지 않음', !(await inApp(p)));
  if (await inApp(p)) await logout(p);
  const fresh = `qa-fresh-${run}@example.com`; await p.reload(); await sleep(1000);
  await p.click('button', '회원가입'); await p.fill('#name', '새사람'); await p.fill('#su-email', fresh); await p.fill('#su-pw', PW); await p.fill('#su-pw2', PW); await p.click('input[type=checkbox]'); await p.click('button[type=submit]'); await sleep(900);
  const t2 = await alertText(p); obs('새 이메일 가입 화면 결과', t2); if (await inApp(p)) { obs('새 이메일 가입 직후', '자동 로그인됨'); await logout(p); }
  const same = apiCalls(p, /POST \/api\/auth\/signup/).map((c) => c.status); check('가입 요청 모두 202', same.length >= 2 && same.every((x) => x === 202), same);
  await p.reload(); await sleep(1000);
  await p.fill('#email', email); await p.fill('#pw', 'wrong-password'); await p.click('button[type=submit]'); await sleep(800); const wrong = await alertText(p);
  await p.fill('#email', `ghost-${run}@example.com`); await p.fill('#pw', 'wrong-password'); await p.click('button[type=submit]'); await sleep(800); const ghost = await alertText(p);
  check('틀린 비밀번호와 없는 계정의 화면 문구가 같음', !!wrong && wrong === ghost, `wrong="${wrong}" ghost="${ghost}"`);
  check('문구가 계정 존재 여부를 말하지 않음', !/존재하지|가입되지|등록되지|없는 (계정|이메일)/.test(wrong + ghost));
  const l401 = apiCalls(p, /POST \/api\/auth\/login/).filter((c) => c.status === 401); check('로그인 401 응답 2회', l401.length >= 2, l401.length);
  check('오류 문구에 undefined 등이 섞이지 않음', !BAD.test(wrong + ghost)); await p.close();
});

S('U06', '로그인 5회 실패 → 429 안내', async () => {
  const p = await start(); const email = `qa-u06-${run}@example.com`; await signup(p, email); if (await inApp(p)) await logout(p);
  await p.reload(); await sleep(1000);
  for (let i = 0; i < 6; i++) { await p.fill('#email', email); await p.fill('#pw', 'bad-pass-' + i); await p.click('button[type=submit]'); await sleep(500); }
  const st = apiCalls(p, /POST \/api\/auth\/login/).map((c) => c.status); check('응답 순서 401×5 → 429', JSON.stringify(st.slice(-6)) === JSON.stringify([401, 401, 401, 401, 401, 429]), st);
  const t = await alertText(p); obs('429 화면 문구', t); check('안내 문구에 대기 안내가 있음(잠시·분·초)', /잠시|분|초|나중/.test(t), t); check('문구에 undefined 등 없음', !BAD.test(t));
  await p.fill('#email', email); await p.fill('#pw', PW); await p.click('button[type=submit]'); await sleep(700);
  obs('한도 중 올바른 비밀번호 결과', `status=${apiCalls(p, /POST \/api\/auth\/login/).at(-1)?.status} inApp=${await inApp(p)} text=${await alertText(p)}`); await p.close();
});

S('U07', '두 계정 간 데이터 분리', async () => {
  const p = await start(); await newUser(p, 'u07a'); await nav(p, '백로그'); await p.click('input[aria-label="새 이슈 제목"]'); await p.type('격리-A전용'); await p.key('Enter'); await sleep(800);
  const sa = await issuesFromServer(p); await logout(p);
  await newUser(p, 'u07b'); await nav(p, '백로그'); check('B 화면에 A의 이슈 없음', !(await p.text()).includes('격리-A전용'));
  const sb = await issuesFromServer(p); check('B 프로젝트 id ≠ A 프로젝트 id', !!sa.pid && !!sb.pid && sa.pid !== sb.pid, `A=${sa.pid} B=${sb.pid}`); check('B 이슈 11건', sb.issues.length === 11);
  const cross = await srv(p, `/api/projects/${sa.pid}/issues`); check('B가 A 프로젝트 id로 접근 → 404', cross.s === 404, cross.s);
  check('B 채팅에 A 대화 없음', !(await p.text()).includes('격리')); await p.close();
});

// 서버 모드(AI 꺼짐)의 제안 화면에는 "이 제안으로 프로젝트 시작" 버튼이 없다(데모 모드 전용). 같은 효과(새 프로젝트 + 이슈 n건, 그 프로젝트로 전환)를 "새 프로젝트" 폼으로 만든다.
const startViaForm = async (p, key = 'QAF', n = 5) => {
  await p.click('main button', '새 프로젝트 (뉴스 무관)'); await sleep(200);
  await p.fill('main label:nth-of-type(1) input', 'QA 새 프로젝트'); await p.fill('main label:nth-of-type(2) input', key);
  await p.fill('main label:nth-of-type(4) textarea', Array.from({ length: n }, (_, i) => `요구사항 ${i + 1}`).join('\n'));
  await p.click('main button', '프로젝트 만들기'); await sleep(1500);
  await p.ev(`(()=>{const s=document.querySelector("nav select");const o=[...s.options].find(o=>o.textContent.includes("QA 새 프로젝트"));if(!o)return false;Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(s,o.value);s.dispatchEvent(new Event("change",{bubbles:true}));return true})()`); await sleep(600);
};
S('U08', '제안에서 프로젝트 시작 + key 충돌(오래된 화면)', async () => {
  const p = await start(); await newUser(p, 'u08'); await nav(p, '프로젝트 제안');
  obs('제안 버튼 상태(캠핑은 "프로젝트 열기"여야 함)', await p.ev('[...document.querySelectorAll("main button")].filter(b=>b.className.includes("h-9")).map(b=>b.textContent)'));
  await startViaForm(p, 'QAF', 5);
  const cr = apiCalls(p, /POST \/api\/projects$/); check('프로젝트 생성 POST 201', cr.length === 1 && cr[0].status === 201, cr.map((x) => x.status));
  check('새 프로젝트로 전환·select 2개', (await p.ev('document.querySelectorAll("nav select option").length')) === 2);
  await nav(p, '백로그'); check('새 프로젝트 이슈 5건', sumIssues(await p.text()) === 5, sumIssues(await p.text()));
  const lst = await srv(p, '/api/projects'); check('서버 프로젝트 2개', lst.j?.projects?.length === 2, lst.j?.projects?.map((x) => x.key));
  const other = lst.j?.projects?.find((x) => x.key !== 'PRJ'); const srvIssues = await srv(p, `/api/projects/${other?.id}/issues`); check('새 프로젝트 이슈가 서버에도 저장(5건)', srvIssues.j?.issues?.length === 5, srvIssues.j?.issues?.length);
  await p.reload(); await sleep(1500); check('새로고침 후 프로젝트 2개 유지', (await p.ev('document.querySelectorAll("nav select option").length')) === 2);
  // 충돌: 두 번째 탭이 가진 오래된 목록으로 같은 제안을 시작
  const p2 = await open(BASE + '/', O()); await p2.waitFor('!!document.querySelector("aside textarea")', 6000); await sleep(500);
  await nav(p, '프로젝트 제안'); const btnLabels = await p.ev('[...document.querySelectorAll("main button")].filter(b=>b.className.includes("h-9")).map(b=>b.textContent)');
  const idx = btnLabels.findIndex((l) => /이 제안으로/.test(l));
  if (idx < 0) skip('key 충돌', '시작 가능한 제안이 없음');
  else {
    await nav(p2, '프로젝트 제안'); await p.click('main button', '이 제안으로 프로젝트 시작'); await sleep(900);   // p 가 먼저 하나 더 만든다
    const nowKeys = (await srv(p, '/api/projects')).j.projects.map((x) => x.key);
    // p2 는 이 변화를 모르는 상태. 같은 제안의 시작 버튼을 p2 에서 같은 순서(idx)로 누른다
    const clicked = await p2.ev(`(()=>{const b=[...document.querySelectorAll("main button")].filter(b=>b.className.includes("h-9"))[${idx}];if(!b||!/이 제안으로/.test(b.textContent))return false;b.click();return true})()`); await sleep(1300);
    if (!clicked) skip('key 충돌', 'p2 화면이 이미 갱신되어 시작 버튼이 없음(갱신 자체는 OK, 확인 문구는 OBS 없음)');
    else {
      const last = p2.net.filter((n) => n.method === 'POST' && /\/api\/projects$/.test(n.url)).at(-1); obs('충돌 시도 응답(409 기대)', `${last?.status}`);
      const after = (await srv(p, '/api/projects')).j.projects.map((x) => x.key); check('서버에 같은 key 중복 없음', new Set(after).size === after.length && after.length === nowKeys.length, after);
      const t = await alertText(p2); obs('충돌 시 p2 화면 문구', t); check('충돌 문구에 undefined 등 없음', !BAD.test(t)); check('충돌 후에도 화면이 살아 있음', await inApp(p2));
    }
  }
  await p2.close(); await p.close();
});

S('U09', '서버 응답 지연: 대기 표시·중복 전송 방지', async () => {
  const p = await start(); await newUser(p, 'u09'); await nav(p, '백로그');
  await p.intercept((rq) => (rq.method === 'POST' && /\/issues$/.test(rq.url) ? { delay: 3000 } : undefined));
  await p.click('input[aria-label="새 이슈 제목"]'); await p.type('느린 추가'); await p.key('Enter'); await p.key('Enter'); await sleep(700);
  const pending = await p.ev('(()=>{const t=document.body.innerText;const busy=!!document.querySelector("[aria-busy=true]");const dis=[...document.querySelectorAll("main input,main button")].some(e=>e.disabled);return {text:/저장 중|처리 중|추가 중|불러오는|잠시|로딩|…/.test(t),busy,dis}})()');
  check('3초 지연 중 대기 표시(문구·aria-busy·disabled 중 하나)', pending.text || pending.busy || pending.dis, JSON.stringify(pending));
  await sleep(3500); check('Enter 두 번 눌러도 POST 1회', apiCalls(p, /POST .*\/issues$/).length === 1, apiCalls(p, /POST .*\/issues$/).length);
  check('이슈가 화면에 1번만', (await rows(p)).filter((r) => r.includes('느린 추가')).length === 1);
  await p.stopIntercept(); await p.clearCookies(); await p.close();
  const q = await start(); await q.intercept((rq) => (/auth\/login$/.test(rq.url) ? { delay: 2500 } : undefined));
  const e = `qa-u09b-${run}@example.com`; await signup(q, e);
  if (await inApp(q)) skip('로그인 지연', '가입 후 자동 로그인되어 로그인 단계가 없음');
  else {
    if (!(await onLogin(q))) await q.click('button', '로그인'); await q.fill('#email', e); await q.fill('#pw', PW); await q.click('button[type=submit]'); await sleep(600);
    check('로그인 지연 중 버튼 비활성/대기 표시', await q.ev('(()=>{const b=document.querySelector("button[type=submit]");return (!!b&&(b.disabled||/중|…/.test(b.textContent)))||/잠시|처리 중|로그인 중/.test(document.body.innerText)})()'));
    await sleep(2500); check('지연 후 로그인 성공, 요청 1회', apiCalls(q, /POST \/api\/auth\/login/).length === 1 && (await inApp(q)), apiCalls(q, /POST \/api\/auth\/login/).length);
  }
  await q.stopIntercept(); await q.close();
});

S('U10', '서버 오류 응답 문구 (주입: 500·400·502 HTML·네트워크 실패)', async () => {
  const p = await start(); await newUser(p, 'u10'); await nav(p, '백로그');
  const add = async (t) => { await p.click('input[aria-label="새 이슈 제목"]'); await p.ev('document.querySelector("input[aria-label=\\"새 이슈 제목\\"]").select()'); await p.type(t); await p.key('Enter'); await sleep(900); };
  const cases = [['500 JSON', { status: 500, body: { error: { code: 'internal', message: '서버에 문제가 생겼어요.' } } }], ['400 검증', { status: 400, body: { error: { code: 'validation_error', message: '제목은 1~200자여야 해요.', details: { field: 'title' } } } }], ['502 HTML', { status: 502, body: '<html>Bad Gateway</html>' }], ['네트워크 실패', { fail: 'ConnectionFailed' }]];
  for (const [name, rule] of cases) {
    let on = true; await p.intercept((rq) => (on && rq.method === 'POST' && /\/issues$/.test(rq.url) ? rule : undefined)); await add('오류-' + name); on = false;
    const t = await alertText(p); obs(`${name} 화면 문구`, t); check(`${name}: 오류 안내가 보임`, t.length > 0, t);
    check(`${name}: 문구에 undefined/SyntaxError 등 없음`, !BAD.test(t));
    check(`${name}: 실패한 이슈가 화면에 확정으로 남지 않음`, !(await rows(p)).some((r) => r.includes('오류-' + name)) || /실패|다시/.test(t));
    await p.stopIntercept();
  }
  const srvN = (await issuesFromServer(p)).issues.length; check('서버에는 실패 건이 저장되지 않음(11건)', srvN === 11, srvN);
  await add('복구 확인'); check('오류 뒤에도 정상 추가 가능', (await issuesFromServer(p)).issues.some((i) => i.title === '복구 확인')); await p.close();
});

S('U11', '서버가 꺼졌을 때 (--kill-server 로 실제 종료, 아니면 연결 실패 주입)', async () => {
  const p = await start(); await newUser(p, 'u11'); await nav(p, '백로그');
  if (KILL) { const r = ps('stop-server-only.ps1'); obs('서버 종료', r.stdout.trim()); await sleep(1500); } else await p.intercept(() => ({ fail: 'ConnectionRefused' }));
  await p.click('input[aria-label="새 이슈 제목"]'); await p.type('서버꺼짐 추가'); await p.key('Enter'); await sleep(1200);
  const t = await alertText(p); obs('서버 꺼짐 화면 문구', t); check('오류 안내가 보임', t.length > 0, t); check('문구에 undefined 등 없음', !BAD.test(t));
  await nav(p, '요구사항'); check('화면이 멈추지 않음(내비게이션 가능)', (await p.ev('document.querySelector("main h1").textContent')) === '요구사항');
  check('실패한 추가가 확정된 것처럼 남지 않음', !(await rows(p)).some((r) => r.includes('서버꺼짐 추가')) || /실패|다시|오프라인/.test(t));
  await logout(p); obs('서버 꺼진 채 로그아웃 결과', `login화면=${await onLogin(p)} 문구=${await alertText(p)}`);
  if (KILL) { const r = ps('restart-server.ps1'); obs('서버 재기동', r.stdout.trim()); await sleep(1000); await p.reload(); await sleep(1500); obs('재기동 후 화면(DB 유지)', `login=${await onLogin(p)}`); } else await p.stopIntercept();
  await p.close();
});

S('U12', 'file:// 로 열면 데모 모드 안내', async () => {
  const p = await open('file:///' + path.resolve(HERE, '..', 'frontend', 'dist', 'index.html').replace(/\\/g, '/'), O()); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(800);
  const t = await p.text(); check('"데모" 모드 안내 문구가 보임', /데모/.test(t), t.slice(0, 160)); obs('안내 문구 주변', (t.match(/.{0,40}데모.{0,60}/) || [''])[0]);
  check('서버 /api 요청이 성공하지 않음', !p.net.some((n) => n.url.includes('/api/') && n.status === 200));
  check('콘솔 예외 없음', !p.logs.some((l) => l.startsWith('EXC')), p.logs.filter((l) => l.startsWith('EXC')).join(' | '));
  const logged = await login(p, 'demo@example.com', '12345678'); check('데모 로그인으로 앱에 들어감', logged);
  if (logged) { await nav(p, '백로그'); check('데모 데이터 표시(이슈 11건)', sumIssues(await p.text()) === 11); } await p.close();
});

S('U13', '최소 폭 1100 안내 + 상태 유지(API 연결 상태)', async () => {
  const p = await start(); await newUser(p, 'u13'); await nav(p, '프로젝트 제안'); await startViaForm(p, 'QAG', 3); await nav(p, '백로그');
  await p.click('main [role=button]', '-2'); await sleep(300); await p.click('aside textarea'); await p.type('폭 테스트');
  const st = () => p.ev('JSON.stringify({proj:document.querySelector("nav select").value,panel:!!document.querySelector("[data-issue-panel]"),chat:document.querySelector("aside textarea").value,h1:document.querySelector("main h1").textContent})');
  const s0 = await st(); const n0 = apiCalls(p).length; const notice = () => p.ev('!!([...document.querySelectorAll("[role=status]")].find(x=>x.textContent.includes("화면 폭")))');
  await p.resize(1100, 900); await sleep(300); check('1100px: 안내 없음', !(await notice()));
  await p.resize(1099, 900); await sleep(300); check('1099px: 안내 표시', await notice());
  await p.resize(800, 900); await sleep(300); check('800px: 안내 표시, 세션 유지(me 200)', (await notice()) && (await srv(p, '/api/auth/me')).s === 200);
  await p.resize(1300, 900); await sleep(400); check('1300px 복귀: 안내 해제·상태 동일', !(await notice()) && (await st()) === s0, await st());
  obs('폭 변경 중 추가 /api 호출 수', apiCalls(p).length - n0); await p.resize(375, 800); await sleep(300); check('375px: 안내 표시', await notice()); await p.resize(1600, 1000); await p.close();
});

S('U14', 'XSS: 제목에 HTML/스크립트를 넣어도 글자로만 표시', async () => {
  const p = await start(); await newUser(p, 'u14'); await nav(p, '백로그'); const evil = '<img src=x onerror="window.__xss=1"><b>굵게</b>';
  await p.click('input[aria-label="새 이슈 제목"]'); await p.type(evil); await p.key('Enter'); await sleep(900);
  check('새 이슈 제목이 글자 그대로 표시', (await rows(p)).some((r) => r.includes('<img src=x')));
  check('실행되지 않음(window.__xss 없음, img/b 요소 없음)', await p.ev('window.__xss===undefined && !document.querySelector("main img[src=x]") && ![...document.querySelectorAll("main b")].some(b=>b.textContent==="굵게")'));
  await p.reload(); await sleep(1500); await nav(p, '백로그'); check('새로고침 후에도 동일', (await p.ev('window.__xss===undefined')) && (await rows(p)).some((r) => r.includes('<img src=x'))); await p.close();
});

// ───────── T-7 추가 시나리오 (frontend T-8~T-11 반영분) ─────────
const EVIL = '<script>window.__x=1</script><img src=x onerror="window.__x=1">![a](https://example.com/p.png)[클릭](javascript:window.__x=1)<b>굵게</b>';
const consoleErrs = (p) => p.logs.filter((l) => /^(error|EXC)/.test(l) && !/Failed to load resource|favicon/i.test(l));
const mainText = (p) => p.ev('document.querySelector("main")?.innerText ?? ""');

S('U15', '가입 흐름: 새·기존 이메일 동일 안내, 자동 로그인 없음', async () => {
  const e = `qa-u15-${run}@example.com`;
  const p = await start(); await signup(p, e); const t1 = await alertText(p); const in1 = await inApp(p); const logins1 = apiCalls(p, /POST \/api\/auth\/login/).length;
  check('새 이메일 가입 후 앱 화면으로 자동 진입하지 않음', !in1, `inApp=${in1}`); check('가입 중 login 요청을 자동으로 보내지 않음', logins1 === 0, logins1);
  obs('새 이메일 안내 문구', t1); await p.clearCookies(); await p.close();
  const q = await start(); await signup(q, e, 'qa-other-9999'); const t2 = await alertText(q);
  check('기존 이메일(다른 비밀번호) 가입도 앱으로 진입하지 않음', !(await inApp(q)), ''); check('새·기존 이메일 안내 문구가 같음', t1 !== '' && t1 === t2, JSON.stringify([t1, t2]));
  check('안내가 계정 존재 여부를 말하지 않음', !/이미|존재|등록된|사용 중/.test(t2), t2);
  const su = apiCalls(q, /POST \/api\/auth\/signup/); check('기존 이메일 가입도 202', su[0]?.status === 202, su[0]?.status);
  check('안내 문구에 로그인 유도(로그인해 주세요 계열)', /로그인/.test(t2), t2);
  // 가입 뒤 같은 화면에서 로그인 가능
  if (!(await onLogin(q))) await q.click('button', '로그인'); const ok = await login(q, e); check('가입한 계정으로 로그인 성공', ok, ''); await q.close();
});

S('U16', '점검 시안: 상태 6종 문구·순서·119 띠·근거 보기', async () => {
  const p = await start(); await newUser(p, 'u16'); await nav(p, '점검 시안').catch(() => null);
  if (!(await p.ev('!!document.querySelector("fieldset legend")'))) { skip('점검 시안 화면을 못 찾음', '메뉴 "점검 시안"'); await p.close(); return; }
  const card = () => p.ev('(document.querySelector("[aria-describedby=check-disclaimer]")?.innerText ?? "")');
  const todo = () => p.ev('[...document.querySelectorAll("#first-todo ~ ol li")].map(l=>l.textContent)');
  const live = () => p.ev('document.querySelector("main p.sr-only[role=status]")?.textContent ?? ""');
  const reset = async () => { await p.click('button', '전체 해제'); await sleep(150); };
  const tick = async (labels) => { for (const l of labels) { await p.click('label', l); await sleep(80); } await sleep(450); };
  const URG1 = '위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.', URG2 = '이미 도착했다면 지금 안전한 곳으로 대피하고, 위급하면 119에 연락하세요.';
  // 1 점검 전
  let c = await card(); check('점검 전: 제목·본문·점수 숨김', c.includes('점검 전') && c.includes('해당되는 항목을 체크하면 위험 등급을 보여드려요.') && !/점수/.test(c), c.replace(/\n/g, ' / '));
  check('점검 전: "먼저 할 일" 없음, 권고 "체크한 항목이 없어요."', !(await p.ev('!!document.querySelector("#first-todo")')) && (await mainText(p)).includes('체크한 항목이 없어요.'), '');
  check('점검 전: 전체 해제 aria-disabled', await p.ev('[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="전체 해제")?.getAttribute("aria-disabled")==="true"'), '');
  // 2 양호
  await tick(['어린이·노약자']); c = await card(); check('양호: 제목·점수 1·확정 본문', /양호/.test(c) && /점수 1/.test(c) && c.includes('입력하신 항목만 보면 큰 위험 신호가 없어요. 목록에 없는 위험이나 현장 상황은 반영되지 않았어요.'), c.replace(/\n/g, ' / '));
  check('양호: 단정 문구("안전해요·괜찮아요·문제없어요") 없음', !/안전해요|괜찮아요|문제없어요/.test(await mainText(p)), '');
  check('양호: 면책 한 줄이 카드 안에', c.includes('참고용'), '');
  // 3 주의
  await reset(); await tick(['큰 나무', '강풍주의보']); c = await card(); let t = await todo();
  check('주의: 제목·점수 4', /주의/.test(c) && /점수 4/.test(c), c.replace(/\n/g, ' / ')); check('주의: 본문 "먼저 할 일을 해결한 뒤 출발하세요"', c.includes('"먼저 할 일"을 해결한 뒤 출발하세요.'), '');
  check('주의: 먼저 할 일 2개, 강풍(원인) → 나무 순', t.length === 2 && /타프·텐트 고정/.test(t[0]) && /큰 나무에서 떨어진/.test(t[1]), t);
  // 4 위험(어린이+차량)
  await reset(); await tick(['차량 통행로', '어린이·노약자']); c = await card();
  check('위험(O3): 제목·점수 3·119 띠 문구', /위험/.test(c) && /점수 3/.test(c) && c.includes(URG1), c.replace(/\n/g, ' / ')); check('위험 띠가 빨간 배경(bg-red-700)', await p.ev('!!document.querySelector("[aria-describedby=check-disclaimer] .bg-red-700")'), '');
  check('낭독용 live 문구에 119 포함', (await live()).includes('119'), await live());
  // 5 위험 + 검증 필요(저지대+호우주의보)
  await reset(); await tick(['저지대', '호우주의보']); c = await card(); t = await todo();
  check('저지대+호우주의보: 위험 + 검증 필요 + 점수 5', /위험/.test(c) && /검증 필요/.test(c) && /점수 5/.test(c), c.replace(/\n/g, ' / ')); check('먼저 할 일: 출발 미루기 → 배수', /출발을 미루거나/.test(t[0] ?? '') && /배수가/.test(t[1] ?? ''), t);
  // 6 경보
  await reset(); await tick(['하천·계곡', '진입로', '호우경보']); c = await card(); t = await todo();
  check('경보: "위험 · 경보 수준"·점수 8', c.includes('위험 · 경보 수준') && /점수 8/.test(c), c.replace(/\n/g, ' / ')); check('경보 본문 "호우경보 수준이 예상돼요. 야영을 취소하세요."', c.includes('호우경보 수준이 예상돼요. 야영을 취소하세요.'), '');
  check('경보 띠(대피+119)', c.includes(URG2), ''); check('먼저 할 일 3개: 경보 → 하천 → 진입로', t.length === 3 && /야영을 취소/.test(t[0]) && /하천·계곡에서 떨어진/.test(t[1]) && /우회로/.test(t[2]), t);
  // 강풍경보 단독 (frontend 가 눌러 보지 못한 부분)
  await reset(); await tick(['강풍경보']); c = await card(); check('강풍경보 단독: 본문 "강풍경보 수준이 예상돼요. 텐트·타프를 철수하세요."', c.includes('강풍경보 수준이 예상돼요. 텐트·타프를 철수하세요.'), c.replace(/\n/g, ' / '));
  // 근거 보기·규칙 카드·footer
  await p.click('summary', '근거 보기'); await sleep(200); const ev = await mainText(p);
  // F-11: F-5가 실제 사고 사례 문구를 지어낸 일반 문장으로 바꿔 확정 문구를 현재 화면 문구로 맞춤(사고명 없음 검사는 그대로)
  check('근거 보기: 확정 문구, 거제·용인·사고명 없음', ev.includes('이 판정은 설계 기준(v0.2)을 따른 거예요. 가중치는 아직 검증 전이에요.') && !/거제|용인|청도/.test(ev.slice(ev.indexOf('근거 보기'))), '');
  const all = await mainText(p); obs('화면 전체에 거제·용인·청도·"9건" 남은 곳(frontend 보고: 범위 밖에 남김)', (all.match(/.{0,12}(거제|용인|청도|9건).{0,12}/g) ?? []).slice(0, 6));
  check('footer 3문장', ['이 화면은 참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.', '위험 등급은 규칙(v0.2)으로 계산하며 가중치는 검증 전이에요. AI가 정하지 않아요.', '기상 기준은 기상청 특보 발표기준을 반영했어요.'].every((s) => all.includes(s)), '');
  check('규칙 카드 ③ O3 에 사고 괄호 문구 없음', !/용인·거제/.test(all), '');
  // 점수 규칙 고정 + 경계: 점수 2 → 양호, 3 → 주의
  await reset(); await tick(['저지대']); c = await card(); check('경계: 점수 2 → 양호', /양호/.test(c) && /점수 2/.test(c), c.replace(/\n/g, ' / ')); await tick(['어린이·노약자']); c = await card(); check('경계: 점수 3 → 주의', /주의/.test(c) && /점수 3/.test(c), c.replace(/\n/g, ' / '));
  // 물어보기 → 채팅 입력창에 문장만 채움(전송 없음)
  const before = apiCalls(p, /POST .*\/chat/).length; await p.click('button', '이 판정에 대해 물어보기'); await sleep(400);
  const draft = await p.ev('(()=>{const t=document.querySelector("aside textarea");return {v:t?.value??"",f:document.activeElement===t}})()');
  check('"물어보기": 입력창에 질문 문장이 채워지고 포커스 이동', draft.v.startsWith('지금 점검 결과(') && draft.f, JSON.stringify(draft).slice(0, 160)); check('자동 전송 없음(chat 요청 0)', apiCalls(p, /POST .*\/chat/).length === before, '');
  // 키보드: 체크박스는 Tab/Space
  check('체크 그룹이 fieldset/legend (장소·날씨·동행·준비)', (await p.ev('[...document.querySelectorAll("fieldset legend")].map(l=>l.textContent)')).join() === '장소,날씨,동행·준비', '');
  check('콘솔 오류 없음', consoleErrs(p).length === 0, consoleErrs(p).slice(0, 2)); await p.close();
});

const newsPayload = async (p) => { const r = await srv(p, '/api/news?limit=100'); return r.j; };
const newsStatus = (p) => p.ev('(document.querySelector("main [role=status][aria-live]")?.innerText ?? "")');
const goNews = async (p) => { await nav(p, '오늘의 뉴스'); await sleep(900); };
const injectNews = async (p, make) => { const base = await newsPayload(p); const body = make(JSON.parse(JSON.stringify(base))); await p.intercept((rq) => (rq.method === 'GET' && /\/api\/news(\?|$)/.test(rq.url) ? { status: 200, body } : undefined)); await p.reload(); await sleep(1200); await goNews(p); return base; };

S('U17', '뉴스 화면: 실제 서버 수집 결과 표시·필터·새로고침 한도', async () => {
  const p = await start(); await newUser(p, 'u17'); await goNews(p);
  for (let i = 0; i < 20 && /가져오는 중|불러오는 중|아직/.test(await newsStatus(p) + (await mainText(p)).slice(0, 80)); i++) { await sleep(3000); await p.reload(); await sleep(900); await goNews(p); }
  const API = await newsPayload(p); const okN = API.sources.filter((s) => s.ok).length; const st = await newsStatus(p);
  check('상태줄 "출처 8곳 중 N곳 성공" 이 서버 sources 와 일치', st.includes(`출처 ${API.sources.length}곳 중 ${okN}곳 성공`), st);
  const cards = await p.ev('document.querySelectorAll("main a[target=_blank]").length + document.querySelectorAll("main .font-bold").length'); obs('카드/제목 요소 수', cards);
  const links = await p.ev('[...document.querySelectorAll("main a[target=_blank]")].map(a=>({h:a.href,rel:a.rel,al:a.getAttribute("aria-label")}))');
  check('기사 링크 전부 http(s), rel 에 noreferrer, aria-label 끝이 "(새 창에서 열림)"', links.length > 0 && links.every((l) => /^https?:/.test(l.h) && /noreferrer/.test(l.rel) && /\(새 창에서 열림\)$/.test(l.al ?? '')), `n=${links.length} 예:${JSON.stringify(links[0])}`);
  const shown = await p.ev('document.querySelectorAll("main a[target=_blank]").length'); obs('화면 기사 수 vs 서버 items', `${shown} / ${API.items.length}`);
  check('카테고리 칩: 사회·기타 포함, 건수가 서버 집계와 일치', await p.ev(`(()=>{const chips=[...document.querySelectorAll('[aria-label="분류 필터"] button')].map(b=>b.textContent.trim());return chips.length>=2&&chips.some(c=>/^사회/.test(c))&&chips.some(c=>/^기타/.test(c))})()`), await p.ev('[...document.querySelectorAll("[aria-label=\\"분류 필터\\"] button")].map(b=>b.textContent.trim())'));
  const chipOf = async (name) => p.ev(`(()=>{const b=[...document.querySelectorAll('[aria-label="분류 필터"] button')].find(b=>b.textContent.trim().startsWith(${JSON.stringify(name)}));return b?+b.textContent.replace(/\\D+/g,''):null})()`);
  for (const c of ['사회', '기타', '정치']) { const n = await chipOf(c); const sv = API.items.filter((i) => i.cat === c).length; if (n !== null) check(`칩 "${c}" 건수 = 서버 items 의 ${c} 수`, n === sv, `${n} / ${sv}`); }
  await p.click('[aria-label="분류 필터"] button', '정치'); await sleep(400); check('필터 클릭 → aria-pressed=true', await p.ev('[...document.querySelectorAll("[aria-label=\\"분류 필터\\"] button")].find(b=>b.textContent.trim().startsWith("정치"))?.getAttribute("aria-pressed")==="true"'), '');
  const nPol = await p.ev('document.querySelectorAll("main a[target=_blank]").length + document.querySelectorAll("main > div .font-bold").length'); obs('정치 필터 후 카드 요소', nPol);
  await p.click('[aria-label="분류 필터"] button', '전체'); await sleep(300);
  // 새로고침: 서버가 한 번 받아주고 곧바로 429 (한도 5분)
  await p.click('button[aria-label="뉴스 새로고침"]'); await sleep(2500); obs('새로고침 1회 뒤 상태', await newsStatus(p));
  for (let i = 0; i < 12 && /가져오는 중/.test(await p.ev('document.querySelector("button[aria-label=\\"뉴스 새로고침\\"]").textContent')); i++) await sleep(3000);
  await p.click('button[aria-label="뉴스 새로고침"]'); await sleep(1200); const t429 = await mainText(p);
  check('연속 새로고침: 429 안내("방금 가져와서 지금은 새로고침할 수 없어요. … 뒤에 다시 눌러주세요.")', /방금 가져와서 지금은 새로고침할 수 없어요/.test(t429), (t429.match(/방금[^\n]{0,60}/) ?? [''])[0]);
  const posts = apiCalls(p, /POST \/api\/news\/refresh/); obs('refresh 호출 상태', posts.map((x) => x.status));
  check('새로고침 요청이 응답 전 중복 전송되지 않음(클릭 2번 = 요청 2번 이하)', posts.length <= 2, posts.length);
  check('콘솔 오류 없음', consoleErrs(p).length === 0, consoleErrs(p).slice(0, 2)); await p.close();
});

S('U18', '뉴스 화면: 응답 주입으로 부분 실패·전체 실패·빈 상태·위험 데이터', async () => {
  const p = await start(); await newUser(p, 'u18'); await goNews(p); await sleep(2500);
  // ① 부분 실패: 사유 코드가 문구로 바뀌는지
  await injectNews(p, (j) => { j.sources[0].ok = false; j.sources[0].lastError = 'http_503'; j.sources[1].ok = false; j.sources[1].lastError = 'parse_error'; j.sources[2].ok = false; j.sources[2].lastError = 'blocked_host'; j.sources[3].ok = false; j.sources[3].lastError = 'timeout'; j.sources[4].ok = false; j.sources[4].lastError = 'weird_<b>x</b>_code'; j.sources[5].ok = false; j.sources[5].lastError = 'http_404'; return j; });
  let t = await mainText(p); const names = (await newsPayload(p)).sources.slice(0, 6).map((s) => s.name);
  check('부분 실패: "출처 8곳 중 6곳을 가져오지 못했어요" 배너', /출처 \d+곳 중 6곳을 가져오지 못했어요/.test(t), (t.match(/출처 \d+곳 중[^\n]*/) ?? [''])[0]);
  check('"실패한 출처만 다시 시도"·"자세히" 버튼', /실패한 출처만 다시 시도/.test(t) && /자세히/.test(t), '');
  await p.click('summary', '자세히'); await sleep(200); const det = await p.ev('[...document.querySelectorAll("main details li")].map(l=>l.textContent)');
  check('사유가 문구로 표시: 서버 오류·응답 형식 오류·연결 차단·시간 초과·요청 거부·알 수 없는 오류', ['서버 오류', '응답 형식 오류', '연결 차단', '시간 초과', '요청 거부', '알 수 없는 오류'].every((s) => det.some((d) => d.includes(s))), det);
  check('사유 코드 원문(http_503·parse_error·blocked_host·weird_)이 화면에 없음', !/http_\d|parse_error|blocked_host|weird_/.test(await mainText(p)), '');
  check('가져온 기사 N건은 그대로 표시', /가져온 기사 \d+건은 아래에 그대로/.test(t), '');
  await p.stopIntercept();
  // ② 전체 실패 + 이전 데이터
  await injectNews(p, (j) => { j.sources.forEach((s) => { s.ok = false; s.stale = true; s.lastError = 'http_503'; }); return j; }); t = await mainText(p) + ' ' + (await newsStatus(p));
  check('전체 실패 + 이전 데이터: "오래된 정보일 수 있어요" 배지', /오래된 정보일 수 있어요/.test(t), t.slice(0, 160)); obs('전체 실패 + 이전 데이터 화면 문구', t.replace(/\n/g, ' / ').slice(0, 260)); await p.stopIntercept();
  // ③ 데이터 없음 + 전체 실패
  await injectNews(p, (j) => { j.items = []; j.updatedAt = '2026-12-06T10:00:00+09:00'; j.sources.forEach((s) => { s.ok = false; s.lastError = 'http_503'; }); j.keywords.forEach((k) => { k.n = 0; }); return j; }); t = await mainText(p);
  check('데이터 없음 실패: "다시 시도" 버튼, 빈 화면 아님', /다시 시도/.test(t) && t.length > 40, t.replace(/\n/g, ' / ').slice(0, 200)); await p.stopIntercept();
  // ④ 오늘 0건(수집은 성공)
  await injectNews(p, (j) => { j.items = []; j.keywords.forEach((k) => { k.n = 0; }); return j; }); t = await mainText(p);
  check('오늘 0건: "오늘 새로 올라온 기사가 없어요." + 새로고침 버튼', /오늘 새로 올라온 기사가 없어요/.test(t), t.replace(/\n/g, ' / ').slice(0, 160)); await p.stopIntercept();
  // ⑤ 첫 수집 전(updatedAt null)
  await injectNews(p, (j) => { j.items = []; j.updatedAt = null; j.sources.forEach((s) => { s.ok = false; s.lastOkAt = null; s.lastError = null; }); j.keywords.forEach((k) => { k.n = 0; }); return j; }); t = await mainText(p);
  obs('첫 수집 전 화면 문구', t.replace(/\n/g, ' / ').slice(0, 200)); check('첫 수집 전: undefined/NaN 없음, 빈 화면 아님', !BAD.test(t) && t.length > 30, ''); await p.stopIntercept();
  // ⑥ 위험 데이터: javascript:/data: URL, HTML 제목·요약·키워드, 긴 제목
  await injectNews(p, (j) => { j.items = [{ id: 'nx1', cat: '사회', title: EVIL, sum: EVIL, url: 'javascript:window.__x=1', src: '<b>언론</b>', publishedAt: '2026-12-06T09:00:00+09:00', keywords: ['<img src=x onerror=window.__x=1>'], alsoIn: ['<script>window.__x=1</script>'] }, { id: 'nx2', cat: '기타', title: '데이터 스킴 기사', sum: '', url: 'data:text/html,<script>window.__x=1</script>', src: '가', publishedAt: '2026-12-06T09:00:00+09:00', keywords: [], alsoIn: [] }, { id: 'nx3', cat: '모르는분류', title: '가'.repeat(400), sum: '나'.repeat(300), url: 'http://example.com/a?b=1&c=2', src: '다', publishedAt: 'not-a-date', keywords: [], alsoIn: [] }]; return j; });
  const d = await p.ev('({x:window.__x,script:document.querySelectorAll("main script").length,img:document.querySelectorAll("main img").length,badLinks:[...document.querySelectorAll("main a[href]")].filter(a=>!/^https?:/.test(a.href)).length,badge:(document.querySelector("main")?.innerText.match(/출처 확인 필요/g)||[]).length,html:document.body.innerHTML.includes("<script>window.__x"),txt:document.querySelector("main")?.innerText.includes("<script>window.__x=1</script>")})');
  check('위험 데이터: window.__x 없음, main 안 script·img 0, http(s) 아닌 링크 0', d.x === undefined && d.script === 0 && d.img === 0 && d.badLinks === 0, JSON.stringify(d)); check('javascript:·data: 기사는 링크 없이 "출처 확인 필요" 배지(2건)', d.badge >= 2, d.badge);
  check('태그가 글자 그대로 보임(textContent) + innerHTML 에는 이스케이프된 형태만', d.txt === true && d.html === false, JSON.stringify(d)); check('이상한 분류·날짜·긴 제목에서 화면이 안 깨짐(undefined/NaN/[object 없음)', !BAD.test(await mainText(p)), (await mainText(p)).slice(0, 100));
  check('콘솔 오류 없음', consoleErrs(p).length === 0, consoleErrs(p).slice(0, 3)); await p.stopIntercept(); await p.close();
});

S('U19', '렌더 시험 G19: 이슈 제목·설명·가입 이름에 태그·마크다운·javascript: 를 넣어도 DOM 에 안 생김', async () => {
  const email = `qa-u19-${run}@example.com`; const p = await start(); await p.ev('window.__x=undefined'); await signup(p, email, PW, EVIL.slice(0, 40));
  if (!(await inApp(p))) { if (!(await onLogin(p))) await p.click('button', '로그인'); await login(p, email); }
  await nav(p, '백로그'); await p.click('input[aria-label="새 이슈 제목"]'); await p.type(EVIL); await p.key('Enter'); await sleep(1000);
  const dom = () => p.ev('({x:window.__x,s:document.querySelectorAll("[data-issue-id] script, [data-issue-id] img, [data-issue-id] a").length,hs:document.querySelectorAll("header script, header img, nav script, nav img, aside script, aside img").length,body:document.body.innerHTML.includes("<script>window.__x"),any:document.querySelectorAll("main img[src=x], main script").length})');
  let d = await dom(); check('이슈 제목: 목록 안 script/img/a 0, window.__x 없음', d.x === undefined && d.s === 0 && d.any === 0, JSON.stringify(d)); check('innerHTML 에 이스케이프 안 된 <script> 없음', d.body === false, '');
  check('이슈 제목이 글자 그대로 표시(textContent)', (await rows(p)).some((r) => r.includes('<script>window.__x=1</script>')), '');
  // 상세 패널: 설명·담당자
  await p.click('main [role=button]', '<script>'); await sleep(500);
  if (await p.ev('!!document.querySelector("[aria-label=\\"이슈 설명\\"]")')) {
    await p.fill('[aria-label="이슈 설명"]', EVIL); await p.key('Tab'); await sleep(900);
    const pd = await p.ev('(()=>{const pn=document.querySelector("[data-issue-panel]");return pn?{kids:pn.querySelectorAll("script,img,a").length,val:document.querySelector("[aria-label=\\"이슈 설명\\"]").value===' + JSON.stringify(EVIL) + ',x:window.__x}:null})()');
    check('상세 패널: 설명 입력칸 값이 그대로이고 script/img/a 요소 없음', !!pd && pd.kids === 0 && pd.val && pd.x === undefined, JSON.stringify(pd));
    await p.key('Escape'); await sleep(300);
  } else skip('상세 패널의 설명 입력칸을 못 찾음', '[aria-label="이슈 설명"]');
  d = await dom(); check('헤더·사이드바·메뉴(가입 이름 포함)에 script/img 없음', d.hs === 0 && d.x === undefined, JSON.stringify(d));
  await p.reload(); await sleep(1500); await nav(p, '백로그'); d = await dom(); check('새로고침 후에도 동일(서버에 저장된 값)', d.x === undefined && d.s === 0 && d.body === false, JSON.stringify(d));
  check('콘솔 오류 없음', consoleErrs(p).length === 0, consoleErrs(p).slice(0, 3)); skip('프로젝트 이름·소개에 위험 문자열', '프로젝트 이름을 입력하는 화면 경로를 이번에 자동화하지 않음(제안 시작 흐름은 U08)'); await p.close();
});

S('U20', '뉴스 화면: 모의 RSS 로 실제 수집 장애 만들기 (모의 서버 필요: --mock http://127.0.0.1:3199, start-server.ps1 -Mock)', async () => {
  const MOCK = opt('--mock', ''); if (!MOCK || MOCK === true) { skip('모의 RSS 서버 없음', '--mock 옵션과 start-server.ps1 -Mock 필요'); return; }
  const ctl = (src, mode) => fetch(`${MOCK}/ctl?src=${src}&mode=${mode}`, { method: 'POST' });
  await ctl('all', 'ok'); const p = await start(); await newUser(p, 'u20'); await goNews(p);
  for (let i = 0; i < 20 && !/출처 8곳 중 8곳 성공/.test(await newsStatus(p)); i++) { await sleep(3000); await p.reload(); await sleep(900); await goNews(p); }
  check('모의 정상 수집: 출처 8곳 중 8곳 성공', /출처 8곳 중 8곳 성공/.test(await newsStatus(p)), await newsStatus(p));
  const n0 = await p.ev('document.querySelectorAll("main a[target=_blank]").length'); obs('정상 수집 기사 수', n0);
  await ctl('yna-society', '500'); await ctl('khan-society', 'garbage'); await ctl('hani-society', 'doctype'); await ctl('donga-society', 'offhost');
  await p.click('button[aria-label="뉴스 새로고침"]'); let t = '';
  for (let i = 0; i < 25; i++) { await sleep(3000); t = await mainText(p); if (/가져오지 못했어요/.test(t)) break; }
  check('실제 수집 장애: "출처 8곳 중 4곳을 가져오지 못했어요" 배너', /출처 8곳 중 4곳을 가져오지 못했어요/.test(t), (t.match(/출처 \d+곳 중[^\n]*/) ?? [''])[0]);
  await p.click('summary', '자세히'); await sleep(200); const det = await p.ev('[...document.querySelectorAll("main details li")].map(l=>l.textContent)');
  check('사유 문구: 서버 오류(503)·응답 형식 오류×2(깨진 XML·DOCTYPE)·연결 차단(허용 밖 리다이렉트)', det.some((d) => /연합뉴스: 서버 오류/.test(d)) && det.filter((d) => /응답 형식 오류/.test(d)).length === 2 && det.some((d) => /동아일보: 연결 차단/.test(d)), det);
  check('코드 원문(http_503 등)이 화면에 없음', !/http_\d|parse_error|blocked_host/.test(await mainText(p)), '');
  const n1 = await p.ev('document.querySelectorAll("main a[target=_blank]").length'); check('장애 중에도 기존 기사 유지(건수가 줄지 않음)', n1 >= n0, `${n0} → ${n1}`);
  await ctl('all', 'ok'); await p.close();
});

// ── 실행 ──
const ids = Object.keys(scenarios).filter((i) => !ONLY.length || i === 'U00' || ONLY.includes(i));
console.log(`BASE=${BASE}  시나리오 ${ids.join(',')}`);
for (const id of ids) {
  cur = id; console.log(`\n== ${id} ${scenarios[id].title}`);
  { const b = await open('about:blank', O()); await b.clearCookies(); await b.close(); }   // 시나리오마다 로그인 상태 초기화
  try { await scenarios[id].fn(); } catch (e) { if (e.message === 'not-wired') break; rec('ERROR', '스크립트 오류(제품 결함이 아닐 수 있음)', e.message.split('\n')[0]); }
}
const cnt = (k) => results.filter((r) => r.kind === k).length;
console.log(`\nSUMMARY PASS ${cnt('PASS')} / FAIL ${cnt('FAIL')} / OBS ${cnt('OBS')} / SKIP ${cnt('SKIP')} / ERROR ${cnt('ERROR')}`);
const failed = results.filter((r) => r.kind === 'FAIL'); if (failed.length) console.log('FAIL 목록: ' + failed.map((f) => `${f.cur}:${f.name}`).join(' | '));
try { edge.kill(); } catch { } await sleep(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch { }
process.exit(results.some((r) => r.kind === 'FAIL' || r.kind === 'ERROR') ? 1 : (process.exitCode || 0));
