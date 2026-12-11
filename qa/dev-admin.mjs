// 개발 단계 로컬 관리자 모드(app.dev-admin) 시험: docs/spec-dev-admin-mode.md 5장 T-ADM-01~26 중 서버 밖에서 HTTP·기동으로 확인할 수 있는 것.
// 사용: node dev-admin.mjs --jar <bootJar 경로> [--port 3161] [--only ADM02,ADM30]
// 서버는 이 스크립트가 직접 띄운다(java -jar, 창 없음, 임시 DB·임시 작업 폴더). 실제 claude 는 실행하지 않는다(app.llm.enabled 는 항상 꺼짐).
// jar 는 server/ 사본에서 `gradlew bootJar` 로 만든 것을 쓴다(server/build 와 겹치지 않게 임시 폴더에서 빌드).
// 판정: PASS / FAIL / OBS / SKIP. 끝에 SUMMARY. FAIL 이 있으면 종료 코드 1.
import { spawn, spawnSync } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const args = process.argv.slice(2); const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const JAR = String(opt('--jar', '')); const PORT = Number(opt('--port', 3161)); const ONLY = String(opt('--only', '')).replace(/^false$/, '').split(',').filter(Boolean);
if (!JAR || !fs.existsSync(JAR)) { console.log('사용: node dev-admin.mjs --jar <project-hub-server-*.jar>'); process.exit(2); }
const JAVA = process.env.QA_JDK ? path.join(process.env.QA_JDK, 'bin', 'java.exe') : (process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java.exe') : 'java');
const INDEX = path.resolve(import.meta.dirname, '..', 'frontend', 'dist', 'index.html');
const results = []; const rec = (kind, id, name, d = '') => { results.push({ kind, id }); console.log(`${kind.padEnd(5)} ${id} ${name}${d !== '' ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 230) : ''}`); };
const want = (id) => !ONLY.length || ONLY.includes(id);
const check = (id, name, ok, d) => want(id) && rec(ok ? 'PASS' : 'FAIL', id, name, d); const obs = (id, name, d) => want(id) && rec('OBS', id, name, d); const skip = (id, name, why) => want(id) && rec('SKIP', id, name, why);
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-adm-run-')); const procs = new Set();
const killAll = () => { for (const p of procs) { try { spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore' }); } catch { } } procs.clear(); };
process.on('exit', () => { killAll(); try { fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { } }); process.on('SIGINT', () => process.exit(130));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bootN = 0;
// 서버 기동. 성공하면 {log(), stop()}, 기동 거부로 종료되면 {exited:true, log()}.
async function boot({ cli = [], env = {}, jvm = [], timeoutMs = 60000 } = {}) {
  const dir = path.join(tmpRoot, 'b' + (++bootN)); fs.mkdirSync(dir, { recursive: true });
  const e = { ...process.env, PORT: String(PORT), SPRING_PROFILES_ACTIVE: 'h2', DB_FILE: path.join(dir, 'db', 'apphub'), INDEX_FILE: INDEX, ...env };
  for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
  const p = spawn(JAVA, ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', ...jvm, '-jar', JAR, ...cli], { cwd: dir, env: e, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  procs.add(p); let out = ''; p.stdout.on('data', (d) => out += d); p.stderr.on('data', (d) => out += d); let exited = false; p.on('exit', () => { exited = true; });
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (exited) return { exited: true, log: () => out };
    try { const r = await req('GET', '/api/health'); if (r.status === 200) return { exited: false, log: () => out, stop: async () => { spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], { stdio: 'ignore' }); procs.delete(p); await sleep(800); } }; } catch { }
    await sleep(400);
  }
  killAll(); return { exited: true, timeout: true, log: () => out };
}
function req(method, p, { headers = {}, body, host } = {}) {
  return new Promise((resolve, reject) => {
    const h = { Host: host ?? `127.0.0.1:${PORT}`, ...headers }; let data;
    if (body !== undefined) { data = typeof body === 'string' ? body : JSON.stringify(body); h['Content-Type'] ??= 'application/json'; h['Content-Length'] = Buffer.byteLength(data); }
    const q = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: h, agent: false }, (m) => { let t = ''; m.setEncoding('utf8'); m.on('data', (d) => t += d); m.on('end', () => { let json = null; try { json = JSON.parse(t); } catch { } resolve({ status: m.statusCode, headers: m.headers, txt: t, json }); }); });
    q.on('error', reject); q.setTimeout(15000, () => q.destroy(new Error('timeout'))); q.end(data);
  });
}
const W = { 'X-Hub-Client': 'web' };   // 화면이 변경 요청에 붙이는 헤더(ADM-008 ⑥)
const cookieOf = (r) => (r.headers['set-cookie'] ?? []).map((c) => c.split(';')[0]).find((c) => c.startsWith('sid=')) ?? '';
const expectFail = (r, re) => r.exited && re.test(r.log());

// ═════ 꺼짐 구성 ═════
{
  const s = await boot(); if (s.exited) { console.log('기동 실패(꺼짐)\n' + s.log().slice(-1500)); process.exit(2); }
  let r = await req('GET', '/api/projects'); check('ADM01', '꺼짐: 쿠키 없이 GET /api/projects → 401', r.status === 401, `${r.status} ${r.json?.error?.code}`);
  r = await req('GET', '/api/auth/me'); check('ADM01b', '꺼짐: me → 401, 응답에 devAdmin 단어 없음', r.status === 401 && !/devAdmin/.test(r.txt), `${r.status} ${r.txt.slice(0, 80)}`);
  r = await req('POST', '/api/projects', { headers: W, body: { key: 'ADM', name: 'x' } }); check('ADM01c', '꺼짐: 쿠키 없이 변경(X-Hub-Client 있어도) → 401', r.status === 401, `${r.status}`);
  const em = `qa-off-${Date.now().toString(36)}@example.com`; await req('POST', '/api/auth/signup', { body: { email: em, password: 'qa-pass-1234', name: 'q' } });
  r = await req('POST', '/api/auth/login', { body: { email: em, password: 'qa-pass-1234' } }); const ck = cookieOf(r);
  const me = await req('GET', '/api/auth/me', { headers: { Cookie: ck } }); check('ADM01d', '꺼짐: 로그인한 사용자 me 에는 devAdmin 필드 없음', me.status === 200 && !('devAdmin' in (me.json ?? {})), me.txt.slice(0, 100));
  r = await req('GET', '/api/chat/status', { headers: { Cookie: ck } }); check('ADM15a', '꺼짐: chat/status available:false', r.json?.available === false, r.txt.slice(0, 60));
  check('ADM14a', '꺼짐: 기동 로그에 관리자 모드 켜짐 줄 없음', !/관리자 모드 켜짐/.test(s.log()), '');
  r = await req('POST', '/api/auth/signup', { body: { email: 'qa-res@localhost.invalid', password: 'qa-pass-1234', name: 'q' } }); check('ADM20a', '예약 도메인(.invalid) 가입 → 202(존재 여부 노출 없음)', r.status === 202, `${r.status}`);
  r = await req('POST', '/api/auth/login', { body: { email: 'qa-res@localhost.invalid', password: 'qa-pass-1234' } }); check('ADM20b', '그 계정으로 로그인 → 401(행이 안 생김)', r.status === 401, `${r.status}`);
  r = await req('POST', '/api/auth/signup', { body: { email: 'qa-res2@host.localhost', password: 'qa-pass-1234', name: 'q' } }); check('ADM20c', '예약 도메인(.localhost) 가입 → 202', r.status === 202, `${r.status}`);
  await s.stop();
}
// 환경변수·시스템 속성·SPRING_APPLICATION_JSON 으로는 켜지지 않는다(ADM-001)
for (const [id, label, o] of [['ADM27a', '환경변수 APP_DEV_ADMIN=true', { env: { APP_DEV_ADMIN: 'true' } }], ['ADM27b', 'JVM 시스템 속성 -Dapp.dev-admin=true', { jvm: ['-Dapp.dev-admin=true'] }], ['ADM27c', 'SPRING_APPLICATION_JSON {"app":{"dev-admin":true}}', { env: { SPRING_APPLICATION_JSON: '{"app":{"dev-admin":true}}' } }]]) {
  if (!want(id)) continue; const s = await boot(o); if (s.exited) { rec('FAIL', id, label + ' → 기동 자체가 실패', s.log().slice(-200)); continue; }
  const r = await req('GET', '/api/auth/me'); check(id, `${label} 로는 안 켜짐: me 401`, r.status === 401, `${r.status}`); await s.stop();
}

// ═════ 켜짐 구성 ═════
const on = await boot({ cli: ['--app.dev-admin=true'] });
if (on.exited) { console.log('기동 실패(켜짐)\n' + on.log().slice(-1500)); process.exit(2); }
{
  const log = on.log();
  check('ADM14b', '켜짐: 기동 WARN 한 줄(바인딩 주소 127.0.0.1·설정 출처 포함)', (log.match(/관리자 모드 켜짐/g) ?? []).length === 1 && /바인딩=127\.0\.0\.1/.test(log) && /설정 출처=/.test(log), (log.match(/.*관리자 모드 켜짐.*/) ?? [''])[0].slice(-170));
  // 로그(T-ADM-26): 사유별 분당 1줄 제한이라 다른 origin 거절 시험보다 먼저 실행
  const long = 'http://' + 'a'.repeat(300) + '.example'; const before = on.log();
  for (let i = 0; i < 5; i++) await req('GET', '/api/auth/me', { headers: { Origin: long } });
  await sleep(500); const add = on.log().slice(before.length); const lines = add.split(/\r?\n/).filter((l) => /devAdmin 거절/.test(l));
  check('ADM26a', '같은 사유(origin) 5회 반복 → 거절 로그 1줄로 축약', lines.length === 1, lines.length);
  check('ADM26b', '거절 로그의 origin 값은 80자 이하·줄바꿈 없음', lines.length > 0 && (lines[0].match(/origin=(.*)$/)?.[1] ?? 'x'.repeat(200)).length <= 80, (lines[0] ?? '').slice(-120));
  let r = await req('GET', '/api/auth/me'); check('ADM02', '켜짐: 쿠키 없이 me → 200 {user, devAdmin:true}, 이메일 dev-admin@localhost.invalid', r.status === 200 && r.json?.devAdmin === true && r.json?.user?.email === 'dev-admin@localhost.invalid', r.txt.slice(0, 140));
  r = await req('GET', '/api/projects'); const adminProjects = r.json?.projects ?? []; check('ADM03a', '켜짐: GET /api/projects → 200 (관리자 소유 목록)', r.status === 200, `${r.status} n=${adminProjects.length}`); obs('ADM03a2', '관리자 첫 켜짐 예시 프로젝트 시드(Q-48② 사용자 결정 대기)', adminProjects.map((p) => p.key));
  r = await req('POST', '/api/projects', { headers: W, body: { key: 'ADM', name: '관리자 프로젝트', short: 'adm' } }); const pid = r.json?.project?.id; check('ADM03b', '프로젝트 생성(X-Hub-Client 있음) → 201', r.status === 201 && pid, `${r.status} ${r.txt.slice(0, 80)}`);
  r = await req('POST', `/api/projects/${pid}/issues`, { headers: W, body: { title: '관리자 이슈', type: 'task', priority: '중간' } }); const iid = r.json?.issue?.id; check('ADM03c', '이슈 추가 → 201', r.status === 201 && iid, `${r.status}`);
  r = await req('PATCH', `/api/projects/${pid}/issues/${iid}`, { headers: W, body: { title: '관리자 이슈 수정' } }); check('ADM03d', '이슈 수정 → 200', r.status === 200, `${r.status}`);
  r = await req('POST', `/api/projects/${pid}/issues/${iid}/move`, { headers: W, body: { status: 'doing' } }); check('ADM03e', '이슈 이동 → 200', r.status === 200, `${r.status}`);
  r = await req('DELETE', `/api/projects/${pid}/issues/${iid}`, { headers: W }); check('ADM03f', '이슈 삭제 → 200/204', r.status === 200 || r.status === 204, `${r.status}`);
  r = await req('POST', '/api/projects', { body: { key: 'NOH', name: 'x' } }); check('ADM22a', 'X-Hub-Client 없는 변경 요청 → 관리자 인정 안 됨(401)', r.status === 401, `${r.status} ${r.json?.error?.code}`);
  r = await req('POST', '/api/projects', { headers: { 'X-Hub-Client': 'curl' }, body: { key: 'NOH', name: 'x' } }); check('ADM22b', 'X-Hub-Client 가 web 이 아니면 401', r.status === 401, `${r.status}`);
  // 사용자 A 는 자기 데이터만
  const em = `qa-on-${Date.now().toString(36)}@example.com`; await req('POST', '/api/auth/signup', { body: { email: em, password: 'qa-pass-1234', name: 'A' } });
  const lg = await req('POST', '/api/auth/login', { body: { email: em, password: 'qa-pass-1234' } }); const ck = cookieOf(lg);
  const mA = await req('GET', '/api/auth/me', { headers: { Cookie: ck } }); check('ADM04a', '로그인한 사용자 A: me 에 devAdmin 없음/false, 이메일은 A', mA.json?.user?.email === em && !mA.json?.devAdmin, mA.txt.slice(0, 120));
  const pA = await req('GET', '/api/projects', { headers: { Cookie: ck } }); check('ADM04b', 'A 의 프로젝트 목록에 관리자 프로젝트(ADM) 없음', !(pA.json?.projects ?? []).some((p) => p.key === 'ADM'), (pA.json?.projects ?? []).map((p) => p.key));
  const pAdm = await req('GET', '/api/projects'); check('ADM04c', '쿠키 없는 관리자 목록에 A 의 프로젝트가 안 섞임(둘 다 PRJ 시드가 있을 수 있음, 관리자 목록에 ADM 있음)', (pAdm.json?.projects ?? []).some((p) => p.key === 'ADM'), (pAdm.json?.projects ?? []).map((p) => p.key));
  const own = await req('GET', `/api/projects/${pid}/issues`, { headers: { Cookie: ck } }); check('ADM04d', 'A 가 관리자 프로젝트 id 로 접근 → 404', own.status === 404, `${own.status}`);
  r = await req('POST', '/api/auth/logout', { headers: { Cookie: ck, ...W } }); r = await req('GET', '/api/auth/me', { headers: { Cookie: ck } }); check('ADM13', '로그아웃(실제 세션)만 지워지고 이후 요청은 다시 관리자로 처리', r.status === 200 && r.json?.devAdmin === true, `${r.status} ${r.txt.slice(0, 80)}`);
  // 관리자 로그인·가입
  r = await req('POST', '/api/auth/login', { body: { email: 'dev-admin@localhost.invalid', password: 'anything-1234' } }); check('ADM05', '관리자 이메일로 로그인 → 401 invalid_credentials, 쿠키 없음', r.status === 401 && r.json?.error?.code === 'invalid_credentials' && !cookieOf(r), `${r.status} ${r.json?.error?.code}`);
  r = await req('POST', '/api/auth/signup', { body: { email: 'dev-admin@localhost.invalid', password: 'qa-pass-1234', name: 'x' } }); check('ADM06a', '관리자 이메일로 가입 → 202', r.status === 202, `${r.status}`);
  r = await req('POST', '/api/auth/login', { body: { email: 'dev-admin@localhost.invalid', password: 'qa-pass-1234' } }); check('ADM06b', '그 비밀번호로 로그인 → 여전히 401(관리자 계정에 영향 없음)', r.status === 401, `${r.status}`);
  // 시간차(T-ADM-21): 관리자 / 없는 이메일 / 정상 계정 비밀번호 틀림의 로그인 응답 시간 중앙값
  const t = async (email) => { const a = []; for (let i = 0; i < 4; i++) { const t0 = performance.now(); await req('POST', '/api/auth/login', { body: { email, password: 'wrong-pass-9999' } }); a.push(performance.now() - t0); } return a.sort((x, y) => x - y)[1]; };
  const tAdm = await t('dev-admin@localhost.invalid'), tNone = await t('nobody-xyz@example.com'), tReal = await t(em);
  check('ADM21', '로그인 응답 시간: 관리자/없는 계정/정상 계정(비밀번호 틀림)이 같은 수준(서로 2배 이내)', Math.max(tAdm, tNone, tReal) / Math.min(tAdm, tNone, tReal) < 2, { adminMs: Math.round(tAdm), noneMs: Math.round(tNone), realMs: Math.round(tReal) });
  // Host·Origin·Sec-Fetch-Site
  r = await req('GET', '/api/auth/me', { host: 'evil.example' }); check('ADM09', 'Host: evil.example → 400 invalid_host', r.status === 400 && r.json?.error?.code === 'invalid_host', `${r.status}`);
  for (const h of [`localhost:${PORT}`, `[::1]:${PORT}`]) { r = await req('GET', '/api/auth/me', { host: h }); obs('ADM18h', `Host ${h} (허용 목록) → 관리자 인정 여부`, r.status); }
  r = await req('GET', '/api/auth/me', { headers: { Origin: 'http://evil.example' } }); check('ADM10a', 'Origin: evil GET → 관리자 인정 안 됨 401', r.status === 401, `${r.status}`);
  r = await req('POST', '/api/projects', { headers: { ...W, Origin: 'http://evil.example' }, body: { key: 'EVL', name: 'x' } }); check('ADM10b', 'Origin: evil POST → 403 forbidden_origin', r.status === 403 && r.json?.error?.code === 'forbidden_origin', `${r.status} ${r.json?.error?.code}`);
  r = await req('GET', '/api/auth/me', { headers: { Origin: `http://127.0.0.1:${PORT}` } }); check('ADM10c', '같은 출처 Origin GET → 관리자 인정(200)', r.status === 200 && r.json?.devAdmin === true, `${r.status}`);
  r = await req('GET', '/api/auth/me', { headers: { Origin: 'null' } }); check('ADM11a', 'Origin: null GET → 관리자 인정 안 됨 401', r.status === 401, `${r.status}`);
  r = await req('POST', '/api/projects', { headers: { ...W, Origin: 'null' }, body: { key: 'NUL', name: 'x' } }); check('ADM11b', 'Origin: null POST → 거부(403 기대)', r.status === 403, `${r.status} ${r.json?.error?.code}`);
  r = await req('GET', '/api/auth/me', { headers: { 'Sec-Fetch-Site': 'cross-site' } }); check('ADM11c', 'Sec-Fetch-Site: cross-site GET → 401', r.status === 401, `${r.status}`);
  r = await req('POST', '/api/projects', { headers: { ...W, 'Sec-Fetch-Site': 'cross-site' }, body: { key: 'XSS', name: 'x' } }); check('ADM11d', 'Sec-Fetch-Site: cross-site POST → 거부(401 또는 403, 2xx 아님)', r.status === 401 || r.status === 403, `${r.status} ${r.json?.error?.code}`); obs('ADM11e', '명세 T-ADM-11 은 "변경은 403" — 실제 상태', r.status);
  for (const [v, ok] of [['same-origin', true], ['none', true], ['same-site', false], ['cross-site', false]]) { r = await req('GET', '/api/auth/me', { headers: { 'Sec-Fetch-Site': v } }); check('ADM23', `Sec-Fetch-Site: ${v} GET → ${ok ? '관리자 인정(200)' : '인정 안 됨(401)'}`, ok ? r.status === 200 : r.status === 401, `${r.status}`); }
  // 프록시 흔적 헤더
  const PX = ['X-Forwarded-For: 1.2.3.4', 'X-Forwarded-Host: evil.example', 'X-Forwarded-Proto: https', 'X-Forwarded-Port: 443', 'Forwarded: for=1.2.3.4', 'X-Real-IP: 1.2.3.4', 'Via: 1.1 proxy', 'CF-Connecting-IP: 1.2.3.4', 'True-Client-IP: 1.2.3.4', 'X-Original-Forwarded-For: 1.2.3.4', 'ngrok-skip-browser-warning: 1'];
  const pxBad = []; for (const h of PX) { const [k, ...v] = h.split(': '); const x = await req('GET', '/api/auth/me', { headers: { [k]: v.join(': ') } }); if (x.status !== 401) pxBad.push(`${k}=${x.status}`); }
  check('ADM17', `프록시 흔적 헤더 ${PX.length}종(각각 하나만) → 모두 401`, pxBad.length === 0, pxBad.length ? pxBad : PX.length);
  // 챗봇은 따로 꺼져 있으면 그대로
  r = await req('GET', '/api/chat/status'); check('ADM15b', '켜짐 + app.llm.enabled 꺼짐 → chat/status available:false', r.status === 200 && r.json?.available === false, r.txt.slice(0, 60));
  r = await req('POST', `/api/projects/${pid}/chat`, { headers: W, body: { message: '안녕' } }); check('ADM15c', '관리자로 chat 호출 → 503 llm_unavailable(스텁·claude 미실행)', r.status === 503 && r.json?.error?.code === 'llm_unavailable', `${r.status} ${r.json?.error?.code}`);
  const allLog = on.log(); check('ADM26c', '관리자 처리 로그는 경로만(쿼리·이메일·본문 없음)', /devAdmin path=\/api\//.test(allLog) && !/devAdmin path=[^ ]*\?/.test(allLog) && !/dev-admin@localhost/.test(allLog.split('devAdmin path').slice(1).join('')), '');
  skip('ADM12', '원격 주소가 루프백이 아닌 요청', '서버가 127.0.0.1 에만 바인딩돼 외부 주소로 접속 못 함 → 하네스 주소 주입은 backend 단위 시험 몫');
  skip('ADM18', '루프백 변형 6종(::1·0:0:0:0:0:0:0:1·::ffff:127.0.0.1·127.0.0.2·::1%1·192.168.x.x)', '서버가 IPv4 127.0.0.1 로만 열려 있어 다른 형태로 접속 불가(Host 변형만 ADM18h 로 관찰). 하네스 주소 주입 필요 → backend 단위 시험 몫');
  await on.stop();
}

// ═════ 기동 거부 (T-ADM-07·08·24) ═════
const REF = /관리자 모드\(app\.dev-admin=true\)를 켤 수 없어요/;
const refuse = async (id, label, o) => { if (!want(id)) return; const s = await boot({ ...o, cli: ['--app.dev-admin=true', ...(o.cli ?? [])], timeoutMs: 40000 }); if (!s.exited) { rec('FAIL', id, `${label} → 기동돼 버림`); await s.stop?.(); return; } rec(REF.test(s.log()) ? 'PASS' : 'FAIL', id, `${label} → 기동 거부(이유 메시지 포함)`, (s.log().match(/켤 수 없어요: .*/)?.[0] ?? s.log().slice(-200)).slice(0, 160)); };
await refuse('ADM07a', '--server.address=0.0.0.0(명령 인자)', { cli: ['--server.address=0.0.0.0'] });
await refuse('ADM07b', '환경변수 SERVER_ADDRESS=0.0.0.0', { env: { SERVER_ADDRESS: '0.0.0.0' } });
await refuse('ADM07c', 'SPRING_APPLICATION_JSON 으로 server.address=0.0.0.0', { env: { SPRING_APPLICATION_JSON: '{"server":{"address":"0.0.0.0"}}' } });
await refuse('ADM07d', '--server.address=:: (IPv6 전체)', { cli: ['--server.address=::'] });
await refuse('ADM08', '--app.cors-origins=http://127.0.0.1:5173', { cli: ['--app.cors-origins=http://127.0.0.1:5173'] });
await refuse('ADM24a', '--server.forward-headers-strategy=framework', { cli: ['--server.forward-headers-strategy=framework'] });
await refuse('ADM24b', '--server.tomcat.remoteip.remote-ip-header=x-forwarded-for', { cli: ['--server.tomcat.remoteip.remote-ip-header=x-forwarded-for'] });
await refuse('ADM24c', '--app.cookie-secure=true', { cli: ['--app.cookie-secure=true'] });
await refuse('ADM24d', '--spring.profiles.active=prod', { cli: ['--spring.profiles.active=prod'] });
await refuse('ADM24e', '--app.llm.exec.enabled=true(실행기 A안)', { cli: ['--app.llm.exec.enabled=true'] });
// F-4(D-77): 관리자 모드 + 챗봇(app.llm.enabled)은 기동 거부. 기동 때 LlmStartup(빈 생성)이 먼저 도므로 그것을 통과하는 구성(절대 경로의 실제 파일 claude.exe, 서버 밖 빈 작업 폴더)을 준다. 파일은 비어 있고 실행되지 않는다(실제 claude 없음).
{
  const llmRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-qa-adm-llm-')); process.on('exit', () => { try { fs.rmSync(llmRoot, { recursive: true, force: true }); } catch { } });   // 기동 서버의 작업 폴더(cwd)의 부모(=저장소로 간주)와 겹치면 LlmStartup 이 거부하므로 tmpRoot 밖에 둔다
  const fakeDir = path.join(llmRoot, 'fakecli'); fs.mkdirSync(fakeDir, { recursive: true }); const fakeCli = path.join(fakeDir, 'claude.exe'); fs.writeFileSync(fakeCli, '');
  const llmWork = (n) => { const d = path.join(llmRoot, 'llm-work-' + n); fs.mkdirSync(d, { recursive: true }); return d; };
  const REF_LLM = /함께 켜져 있어요/;
  const refuseLlm = async (id, label, extra, n) => { if (!want(id)) return; const s = await boot({ cli: ['--app.dev-admin=true', '--app.llm.enabled=true', `--app.llm.cli-path=${fakeCli}`, `--app.llm.work-dir=${llmWork(n)}`, ...extra], timeoutMs: 40000 }); if (!s.exited) { rec('FAIL', id, `${label} → 기동돼 버림`); await s.stop?.(); return; } const lg = s.log(); rec(REF.test(lg) && REF_LLM.test(lg) && /app\.llm\.enabled/.test(lg) ? 'PASS' : 'FAIL', id, `${label} → 기동 거부(관리자+챗봇 사유 포함)`, (lg.match(/켤 수 없어요: .*/)?.[0] ?? lg.slice(-200)).slice(0, 160)); };
  await refuseLlm('ADM28a', '--app.llm.enabled=true(진짜 구성: allow-test-cli 없음, claude.exe)', [], 'a');
  await refuseLlm('ADM28b', 'allow-test-cli=true + cli-name=claude.exe(가짜 CLI 구성이 아님)', ['--app.llm.allow-test-cli=true', '--app.llm.cli-name=claude.exe'], 'b');
}
skip('ADM24f', '--server.ssl.* · 커넥터 2개', 'ssl 은 키 저장소가 있어야 하고 커넥터 추가는 코드가 필요 → backend 단위 시험 몫');
skip('ADM19', '관리자 이메일을 미리 가입해 둔 DB 로 켜서 기동 → 거부', '가입 API 가 예약 도메인 행을 만들지 않아 밖에서 선점 행을 만들 수 없음(DB 직접 조작 필요)');
// T-ADM-25: 리소스에 켜짐 문자열 0건
{ const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : []; const root = path.resolve(import.meta.dirname, '..', 'backend', 'src');
  const hits = [...walk(path.join(root, 'main', 'resources')), ...walk(path.join(root, 'test', 'resources'))].filter((f) => /dev-admin\s*[=:]\s*true/i.test(fs.readFileSync(f, 'utf8'))); check('ADM25', 'main·test 리소스에 app.dev-admin=true 가 0건', hits.length === 0, hits); }

const failed = results.filter((x) => x.kind === 'FAIL').map((x) => x.id); const cnt = (k) => results.filter((x) => x.kind === k).length;
console.log(`SUMMARY PASS ${cnt('PASS')} / FAIL ${cnt('FAIL')} / OBS ${cnt('OBS')} / SKIP ${cnt('SKIP')}${failed.length ? '  FAIL: ' + failed.join(',') : ''}`);
process.exit(failed.length ? 1 : 0);
