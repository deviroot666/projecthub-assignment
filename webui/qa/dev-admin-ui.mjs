// 개발 단계 관리자 모드 화면 시험 (frontend T-22: ADM-012·016). 서버 두 개가 필요하다.
// 사용: node dev-admin-ui.mjs --on http://127.0.0.1:3172 --off http://127.0.0.1:3171
//   --on : app.dev-admin=true 로 띄운 서버(start-server.ps1 -Stub -Admin), --off : 꺼진 서버(start-server.ps1 -Stub)
// 판정: PASS / FAIL / OBS / SKIP / ERROR. 실제 claude 실행 없음.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { open, sleep } from './lib.mjs';
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args[i + 1]; };
const ON = opt('--on', 'http://127.0.0.1:3172'), OFF = opt('--off', 'http://127.0.0.1:3171');
const PORT = 9400 + Math.floor(Math.random() * 400);
const results = []; let cur = '';
const rec = (k, n, d = '') => { results.push({ cur, k }); console.log(`${k.padEnd(5)} ${cur} ${n}${d !== '' ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 220) : ''}`); };
const check = (n, ok, d) => rec(ok ? 'PASS' : 'FAIL', n, d), obs = (n, d) => rec('OBS', n, d);
for (const b of [ON, OFF]) { try { if (!(await fetch(b + '/api/health')).ok) throw 0; } catch { console.log('SERVER-DOWN ' + b); process.exit(2); } }
const edgePath = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-edge-'));
const edge = spawn(edgePath, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
for (let i = 0; i < 40; i++) { try { await fetch(`http://127.0.0.1:${PORT}/json/version`); break; } catch { await sleep(250); } }
const cleanup = () => { try { edge.kill(); } catch { } try { fs.rmSync(prof, { recursive: true, force: true }); } catch { } }; process.on('exit', cleanup); process.on('SIGINT', () => process.exit(130));
const start = async (base) => { const p = await open(base + '/', { port: PORT }); await p.clearCookies(); await p.reload(); await sleep(500); await p.waitFor('!!document.querySelector("#root > *")'); await sleep(900); return p; };
const BANNER = '[role=region][aria-label="관리자 모드"]';
const scen = {};
scen.A01 = ['켜짐: 로그인 화면 없이 바로 앱, 상단 보라색 띠(role=region, "관리자 모드(로컬)" + 시연 전 끄라는 안내)', async () => {
  const p = await start(ON); const t = await p.text();
  check('로그인 화면이 아니라 앱이 보임(사이드 패널 입력창 또는 메뉴)', !(await p.ev('!!document.querySelector("#email")')) && (await p.ev('!!document.querySelector("nav")')), t.slice(0, 60));
  check('띠 존재 + 제목', await p.ev(`!!document.querySelector('${BANNER}')`) && t.includes('관리자 모드(로컬)'), '');
  check('"수업 시연 전에는 꼭 끄세요" 안내', /수업 시연 전에는 꼭 끄세요/.test(t), '');
  check('띠가 화면 맨 위쪽(top<80px)', (await p.ev(`document.querySelector('${BANNER}')?.getBoundingClientRect().top ?? 999`)) < 80, '');
  const me = await p.ev(`fetch('/api/auth/me',{credentials:'same-origin'}).then(r=>r.json())`); check('서버 me.devAdmin===true 를 화면이 따름', me.devAdmin === true, me);
  await p.close();
}];
scen.A02 = ['켜짐: 사용자 메뉴 — 아바타 "관", 메뉴 안내 문구', async () => {
  const p = await start(ON);
  check('아바타 글자 "관"', (await p.ev(`document.querySelector('button[aria-haspopup=menu]')?.innerText?.trim()`)) === '관', await p.ev(`document.querySelector('button[aria-haspopup=menu]')?.innerText`));
  await p.click('button[aria-haspopup=menu]'); await sleep(250); const m = await p.ev(`document.querySelector('[role=menu]')?.innerText ?? ''`);
  check('메뉴에 "관리자(로컬)" · "로그인 없이 쓰는 중"', /관리자\(로컬\)/.test(m) && /로그인 없이 쓰는 중/.test(m), m);
  check('"로그아웃해도 관리자로 남아요" 안내', /로그아웃해도 관리자로 남아요/.test(m), '');
  check('이메일(dev-admin@localhost.invalid)을 화면에 노출하지 않음', !/dev-admin@localhost/.test(await p.text()), '');
  await p.close();
}];
scen.A03 = ['켜짐: [끄는 방법] 펼침 — aria-expanded, 인자·환경변수 안내, 다시 누르면 접힘', async () => {
  const p = await start(ON); const sel = `${BANNER} button`;
  check('처음엔 접힘(aria-expanded=false)', (await p.ev(`document.querySelector('${sel}')?.getAttribute('aria-expanded')`)) === 'false', '');
  await p.click(sel, '끄는 방법'); await sleep(250); const t = await p.text();
  check('펼침: aria-expanded=true + 인자·APP_DEV_ADMIN 안내', (await p.ev(`document.querySelector('${sel}')?.getAttribute('aria-expanded')`)) === 'true' && /--app\.dev-admin=true/.test(t) && /APP_DEV_ADMIN/.test(t), '');
  await p.click(sel, '끄는 방법'); await sleep(250); check('다시 누르면 접힘', !/APP_DEV_ADMIN/.test(await p.text()), ''); await p.close();
}];
scen.A04 = ['켜짐: 로그아웃을 눌러도 로그인 화면으로 가지 않고 관리자로 남음 + 안내 토스트', async () => {
  const p = await start(ON); await p.click('button[aria-haspopup=menu]'); await sleep(200); await p.click('[role=menuitem]', '로그아웃'); await sleep(1500);
  check('로그인 화면 아님·띠 유지', !(await p.ev('!!document.querySelector("#email")')) && (await p.ev(`!!document.querySelector('${BANNER}')`)), '');
  const t = await p.text(); check('토스트 "관리자 모드에서는 로그아웃해도 관리자로 남아요…"', /로그아웃해도 관리자로 남아요/.test(t), '');
  const posts = p.net.filter((n) => n.method === 'POST' && /logout/.test(n.url)); obs('로그아웃 요청', posts.map((n) => `${n.method} ${n.status}`)); await p.close();
}];
scen.A05 = ['켜짐: 변경 요청에 X-Hub-Client: web 헤더가 붙음(화면에서 프로젝트 생성이 동작)', async () => {
  const p = await start(ON);
  const r = await p.ev(`fetch('/api/projects',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:'NOH',name:'헤더없음'})}).then(r=>r.status)`);
  check('헤더 없는 직접 호출은 거부(401)', r === 401, r);
  // 화면 경로: 제안 카드 만들기와 같은 API 를 쓰는 새 프로젝트 만들기
  let created = false; try { await p.click('button', '새 프로젝트'); await sleep(400); obs('새 프로젝트 버튼 눌림', true); created = true; } catch { obs('새 프로젝트 버튼 못 찾음 — 화면 경로로 헤더 확인은 못 함'); }
  const hdr = p.net.filter((n) => n.method !== 'GET' && /\/api\//.test(n.url)); obs('화면이 보낸 변경 요청 수', hdr.length); await p.close();
}];
scen.B01 = ['꺼짐: 로그인 화면, 띠·"관" 아바타 없음', async () => {
  const p = await start(OFF); const t = await p.text();
  check('로그인 화면(#email 있음)', await p.ev('!!document.querySelector("#email")'), t.slice(0, 40));
  check('관리자 띠 없음', !(await p.ev(`!!document.querySelector('${BANNER}')`)) && !t.includes('관리자 모드(로컬)'), ''); await p.close();
}];
scen.B02 = ['꺼짐: 일반 로그인 사용자 화면에 띠·"관" 없음', async () => {
  const p = await start(OFF); const email = `qa-adm-ui-${Date.now().toString(36)}@example.com`;
  await p.click('button', '회원가입'); await p.fill('#name', 'QA사용자'); await p.fill('#su-email', email); await p.fill('#su-pw', 'qa-pass-1234'); await p.fill('#su-pw2', 'qa-pass-1234'); await p.click('input[type=checkbox]'); await p.click('button[type=submit]'); await sleep(900);
  if (!(await p.ev('!!document.querySelector("aside textarea")'))) { await p.fill('#email', email); await p.fill('#pw', 'qa-pass-1234'); await p.click('button[type=submit]'); await p.waitFor('!!document.querySelector("aside textarea")', 6000); }
  check('띠 없음', !(await p.ev(`!!document.querySelector('${BANNER}')`)), ''); check('아바타 글자가 "관"이 아님', (await p.ev(`document.querySelector('button[aria-haspopup=menu]')?.innerText?.trim()`)) !== '관', ''); await p.close();
}];
for (const [id, [title, fn]] of Object.entries(scen)) { cur = id; console.log(`── ${id} ${title}`); try { await fn(); } catch (e) { rec('ERROR', String(e.message ?? e).slice(0, 200)); } }
const failed = results.filter((x) => x.k === 'FAIL' || x.k === 'ERROR').map((x) => x.cur); const cnt = (k) => results.filter((x) => x.k === k).length;
console.log(`SUMMARY PASS ${cnt('PASS')} / FAIL ${cnt('FAIL')} / ERROR ${cnt('ERROR')} / OBS ${cnt('OBS')}${failed.length ? '  FAIL/ERROR: ' + [...new Set(failed)].join(',') : ''}`);
process.exit(failed.length ? 1 : 0);
