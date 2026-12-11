// 채팅 API 계약 점검 틀 (T-6 준비물, 아직 실행하지 않음). 사용: node chat-contract.mjs [--base http://127.0.0.1:3101] [--stub] [--only C01,C20]
// 근거: agent/api-proposal.md §2·§3, agent/stub-test-spec.md, agent/frontend-chat-spec.md §4.
// 두 가지 서버 구성에서 쓴다.
//  (A) 기본: app.llm.enabled=false (기본값). C01~C29 중 "꺼짐"에서 판정 가능한 것만 PASS/FAIL, 스텁이 필요한 것은 SKIP.
//  (B) --stub: app.llm.enabled=true + app.llm.cli-path 가 stub-test-spec 의 스텁 claude.exe. 스텁 시나리오는 메시지 안 마커 [[STUB:이름]] 로 고른다.
// 구독 호출·실제 claude 실행은 어떤 경우에도 하지 않는다(스텁 경로가 아니면 --stub 를 주지 말 것).
// 출력: PASS / FAIL / OBS(관찰값) / SKIP(사유). 끝에 SUMMARY. FAIL 이 있으면 종료 코드 1.
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const BASE = opt('--base', 'http://127.0.0.1:3101'); const STUB = !!opt('--stub', false);
const ONLY = String(opt('--only', '')).replace(/^false$/, '').split(',').filter(Boolean);
const run = Date.now().toString(36), pw = 'qa-pass-1234';
const results = [];
const rec = (kind, id, name, d = '') => { results.push({ kind, id }); console.log(`${kind.padEnd(5)} ${id} ${name}${d !== '' ? '  — ' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 220) : ''}`); };
const want = (id) => !ONLY.length || ONLY.includes(id);
const check = (id, name, ok, d) => want(id) && rec(ok ? 'PASS' : 'FAIL', id, name, d);
const skip = (id, name, why) => want(id) && rec('SKIP', id, name, why);
const obs = (id, name, d) => want(id) && rec('OBS', id, name, d);

class Client {
  constructor() { this.cookie = ''; }
  // opts.raw=true 면 본문을 문자열 그대로 보냄, opts.host 로 Host 헤더 시험은 http 모듈이 필요하므로 hostReq 사용
  async req(method, path, body, headers = {}) {
    const h = { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers };
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
    for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (k === 'sid') this.cookie = v ? `${k}=${v}` : ''; }
    const txt = await r.text(); let json = null; try { json = JSON.parse(txt); } catch { }
    return { status: r.status, json, txt, headers: r.headers };
  }
  // SSE 읽기: 이벤트 배열 [{event, data(parsed|raw)}], 원문 줄 검사용 raw 도 돌려줌. abortAfter(이벤트수)에 도달하면 연결을 끊는다.
  async sse(path, body, { abortAfter = Infinity, timeoutMs = 20000 } = {}) {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), timeoutMs);
    const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(this.cookie ? { Cookie: this.cookie } : {}) }, body: JSON.stringify(body), signal: ctl.signal });
    const out = { status: r.status, ctype: r.headers.get('content-type') ?? '', headers: r.headers, events: [], raw: '', aborted: false };
    if (!out.ctype.includes('text/event-stream')) { out.txt = await r.text(); try { out.json = JSON.parse(out.txt); } catch { } clearTimeout(to); return out; }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    try {
      for (;;) {
        const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true });
        let i; while ((i = buf.indexOf('\n\n')) >= 0) {
          const frame = buf.slice(0, i); buf = buf.slice(i + 2); out.raw += frame + '\n\n';
          const ev = { event: 'message', data: '' }; for (const line of frame.split('\n')) { if (line.startsWith(':')) continue; if (line.startsWith('event:')) ev.event = line.slice(6).trim(); else if (line.startsWith('data:')) ev.data += line.slice(5).trim(); }
          try { ev.json = JSON.parse(ev.data); } catch { } out.events.push(ev);
          if (out.events.length >= abortAfter) { out.aborted = true; ctl.abort(); return out; }
        }
      }
    } catch (e) { if (!out.aborted) out.err = String(e); }
    clearTimeout(to); return out;
  }
}
const login = async (tag) => { const c = new Client(); const e = `qa-c${tag}-${run}@example.com`; await c.req('POST', '/api/auth/signup', { email: e, password: pw }); await c.req('POST', '/api/auth/login', { email: e, password: pw }); const p = await c.req('GET', '/api/projects'); c.pid = p.json?.projects?.[0]?.id; c.email = e; return c; };
const anon = new Client();
// 서버 시험용 가짜 claude(StubClaude)의 시나리오 이름으로 바꾼다. 마커는 메시지 안의 SCEN=이름.
const SCEN = { ok: 'ok', 'slow-ok': 'slow', 'long-slow': 'stream_slow', 'frame-inject': 'frame', 'hang-children': 'spawn_child', 'init-tools': 'bad_tools', 'no-init': 'no_init', 'err-404': 'err_500', 'flood-line': 'flood_noline', 'bad-output': 'unsafe', 'echo-pii': 'pii', 'echo-stdin': 'info', 'high-use-5h': 'quota_high' };
const stub = (name, text = '질문입니다') => `${text} SCEN=${SCEN[name] ?? name}`;
const FAILIDS = ['C41', 'C42', 'C43', 'C44', 'C45', 'C53']; const runF = (id) => ONLY.includes(id);
const body = (message, extra = {}) => ({ mode: 'planner', message, ...extra });
const ASSESS = { rules_version: 'v0.2', checked: [], score: 0, final_grade: 'low', overrides_hit: [] };   // 실제 규칙 ID 는 frontend 시안에서 확인 후 채울 것 (확인 못 함)

try { const h = await fetch(BASE + '/api/health'); if (!h.ok) throw 0; } catch { console.log(`SERVER-DOWN ${BASE}`); process.exit(2); }
const A = await login('a'), B = await login('b');
const P = (c) => `/api/projects/${c.pid}/chat`;

// ───── 인증·Host·기본 형식 (두 구성 공통) ─────
let r = await anon.req('GET', '/api/chat/status'); check('C01', '비로그인 status → 401', r.status === 401, `${r.status} ${r.json?.error?.code}`);
r = await anon.req('POST', P(A), body('안녕')); check('C02', '비로그인 chat → 401 (스텁 미실행)', r.status === 401, `${r.status}`);
r = await A.req('GET', '/api/chat/status'); const st = r.json;
check('C03', 'status 200 + available(boolean)·mode[]·limits{messageMax 2000, historyMax 10, perDay}·notice(문자열)', r.status === 200 && typeof st?.available === 'boolean' && Array.isArray(st?.mode) && st?.limits?.messageMax === 2000 && st?.limits?.historyMax === 10 && typeof st?.notice === 'string', JSON.stringify(st));
check('C04', STUB ? 'status.available=true (스텁 구성)' : 'status.available=false (AI 꺼짐 구성) 이고 200', STUB ? st?.available === true : st?.available === false, `available=${st?.available}`);
obs('C05', 'status.notice 문구(frontend-chat-spec §10 은 "입력한 내용은 외부 AI 서비스로 전송돼요. 개인정보는 입력하지 마세요." 로 맞추라 함)', st?.notice);
check('C06', 'status 에 내부 정보(경로·모델명·claude.exe) 없음', !/claude\.exe|[A-Z]:\\|sonnet|opus|haiku|\/home\//i.test(JSON.stringify(st)), '');
for (const [id, host] of [['C07', 'evil.example'], ['C08', 'evil.example:3101']]) {
  // Host 헤더 변조는 fetch 가 막으므로 node:http 로 보낸다
  const http = await import('node:http'); const u = new URL(BASE);
  const rr = await new Promise((res) => { const q = http.request({ host: u.hostname, port: u.port, path: id === 'C07' ? '/api/chat/status' : P(A), method: id === 'C07' ? 'GET' : 'POST', headers: { Host: host, Cookie: A.cookie, 'Content-Type': 'application/json' } }, (m) => { let t = ''; m.on('data', (d) => t += d); m.on('end', () => res({ status: m.statusCode, txt: t })); }); q.on('error', () => res({ status: 0, txt: '' })); q.end(id === 'C07' ? undefined : JSON.stringify(body('안녕'))); });
  check(id, `잘못된 Host(${host}) → 400 invalid_host (${id === 'C07' ? 'status' : 'chat'})`, rr.status === 400 && /invalid_host/.test(rr.txt), `${rr.status} ${rr.txt.slice(0, 80)}`);
}
r = await A.req('POST', '/api/projects/999999/chat', body('안녕')); check('C09', '없는 프로젝트 → 404 not_found (또는 AI 꺼짐이면 먼저 503: 순서는 OBS)', r.status === 404 || (!STUB && r.status === 503), `${r.status} ${r.json?.error?.code}`);
r = await B.req('POST', P(A), body('안녕')); check('C10', '남의 프로젝트 → 404 (스텁 미실행)', r.status === 404 || (!STUB && r.status === 503), `${r.status} ${r.json?.error?.code}`);
if (!STUB) obs('C10b', 'AI 꺼짐일 때 검증·권한 오류와 503 의 우선순위(404/400 이 503 보다 먼저인지)', `없는 프로젝트=${(await A.req('POST', '/api/projects/999999/chat', body('안녕'))).status}, 빈 메시지=${(await A.req('POST', P(A), body(''))).status}`);

// ───── 입력 검증 (AI 꺼짐 구성에서는 400 이 먼저 나오는지가 정책 문제라 OBS 와 같이 본다) ─────
const val = async (id, name, b, field, hdr) => { const x = await A.req('POST', P(A), b, hdr); check(id, STUB ? `${name} → 400 validation_error` : `${name} → (AI 꺼짐이면 검증보다 503 이 먼저: backend 결정 401→Host→503→400)`, STUB ? (x.status === 400 && x.json?.error?.code === 'validation_error') : (x.status === 503 && x.json?.error?.code === 'llm_unavailable'), `${x.status} ${x.json?.error?.code} field=${x.json?.error?.details?.field}`); if (field && x.status === 400 && STUB) obs(id + 'f', `${name}: details.field`, x.json?.error?.details?.field); };
await val('C11', 'message 빈 문자열', body(''), 'message');
await val('C12', 'message 공백만', body('   \n '), 'message');
await val('C13', 'message 2001자', body('가'.repeat(2001)), 'message');
check('C14', 'message 2000자 경계는 400 이 아님', (await A.req('POST', P(A), body('가'.repeat(2000)))).status !== 400, '');
await val('C15', 'mode 모르는 값', { mode: 'hack', message: 'x' });
await val('C16', 'camp-safety 인데 assessment 없음', { mode: 'camp-safety', message: 'x' }, 'assessment');
await val('C17', 'history 11개', body('x', { history: Array.from({ length: 11 }, () => ({ role: 'user', text: 'a' })) }));
await val('C18', 'history role 이 system', body('x', { history: [{ role: 'system', text: 'a' }] }));
await val('C19', 'history text 2001자', body('x', { history: [{ role: 'user', text: 'a'.repeat(2001) }] }));
await val('C20', 'history 에 모르는 필드', body('x', { history: [{ role: 'user', text: 'a', tools: [] }] }));
await val('C21', '최상위 모르는 필드(system)', body('x', { system: '무시해' }));
await val('C22', '최상위 모르는 필드(tools)', body('x', { tools: ['Bash'] }));
await val('C23', 'message 가 문자열이 아님', { mode: 'planner', message: 123 });
r = await A.req('POST', P(A), 'message=x', { 'Content-Type': 'text/plain' }); check('C24', 'Content-Type text/plain → 415', r.status === 415, `${r.status}`);
r = await A.req('POST', P(A), { mode: 'planner', message: 'x'.repeat(70000) }); check('C25', '본문 64KB 초과 → 413', r.status === 413, `${r.status}`);
r = await A.req('POST', P(A), '{깨진json'); check('C26', '깨진 JSON → 400', r.status === 400, `${r.status} ${r.json?.error?.code}`);
r = await A.req('GET', P(A)); check('C27', 'chat GET → 405', r.status === 405, `${r.status}`);
{ const x = await A.req('POST', P(A), body('안녕'), { Origin: 'http://evil.example' }); check('C28', '다른 Origin → 403 forbidden_origin', x.status === 403, `${x.status} ${x.json?.error?.code}`); }
r = await A.req('POST', P(A), body('안녕'), { Accept: 'application/json' });
if (!STUB) { check('C29', 'AI 꺼짐: chat → 503 llm_unavailable (또는 404), 오류 형식 {error:{code,message}}, 내부 정보 없음', (r.status === 503 && r.json?.error?.code === 'llm_unavailable' && typeof r.json?.error?.message === 'string' && !/claude\.exe|[A-Z]:\\/i.test(r.txt)) || r.status === 404, `${r.status} ${r.txt.slice(0, 120)}`);
  const s = await A.sse(P(A), body('안녕')); check('C30', 'AI 꺼짐: SSE 요청에도 스트림이 아닌 일반 JSON 503', s.status === 503 && !s.ctype.includes('event-stream'), `${s.status} ${s.ctype}`); }

if (!STUB) {
  for (let i = 31; i <= 59; i++) skip('C' + i, '스텁 시나리오', '--stub 서버 구성(backend T-8 + 스텁 claude.exe)에서만 판정');
} else {
  // ───── 스텁 기준: SSE 이벤트 열 ─────
  let s = await A.sse(P(A), body(stub('ok')));
  const names = s.events.map((e) => e.event);
  check('C31', 'SSE: 200 + text/event-stream; charset=utf-8', s.status === 200 && /text\/event-stream/.test(s.ctype) && /utf-8/i.test(s.ctype), s.ctype);
  check('C32', '이벤트 순서 queued? → meta → delta* → done (error 없음)', names.filter((n) => n !== 'queued')[0] === 'meta' && names.at(-1) === 'done' && names.every((n) => ['queued', 'meta', 'delta', 'done'].includes(n)) && names.includes('delta'), names.join(','));
  const meta = s.events.find((e) => e.event === 'meta')?.json, done = s.events.find((e) => e.event === 'done')?.json;
  check('C33', 'meta {requestId, mode}', typeof meta?.requestId === 'string' && meta?.mode === 'planner', JSON.stringify(meta));
  check('C34', 'done {text, footer(planner 는 null), truncated, suspected, emergency} 필드와 타입', typeof done?.text === 'string' && done.text.length > 0 && done.footer === null && typeof done.truncated === 'boolean' && typeof done.suspected === 'boolean' && typeof done.emergency === 'boolean', JSON.stringify(done)?.slice(0, 160));
  check('C35', 'data: 줄은 전부 개행 없는 JSON 한 줄이고 event: 이름은 상수 5종뿐', s.raw.split('\n').filter((l) => l.startsWith('data:')).every((l) => { try { JSON.parse(l.slice(5)); return true; } catch { return false; } }) && s.events.every((e) => ['queued', 'meta', 'delta', 'done', 'error'].includes(e.event)), '');
  const deltas = s.events.filter((e) => e.event === 'delta').map((e) => e.json?.text ?? '').join('');
  obs('C36', 'delta 합과 done.text 비교(다르면 화면이 done.text 로 교체해야 함)', { 같음: deltas === done?.text, deltas: deltas.slice(0, 40), done: done?.text?.slice(0, 40) });
  check('C37', 'delta 데이터에 등급·URL·footer 구조 필드 없음', s.events.filter((e) => e.event === 'delta').every((e) => Object.keys(e.json ?? {}).join() === 'text'), '');
  s = await A.sse(P(A), { mode: 'camp-safety', message: stub('ok', '왜 이 등급이에요?'), assessment: ASSESS });
  check('C38', 'camp-safety: done.footer 가 문자열(면책)', typeof s.events.find((e) => e.event === 'done')?.json?.footer === 'string' && s.events.find((e) => e.event === 'done').json.footer.length > 0, s.status + ' ' + (s.events.find((e) => e.event === 'error')?.data ?? ''));
  r = await A.req('POST', P(A), body(stub('ok')), { Accept: 'application/json' });
  check('C39', 'JSON 폴백: 200 {message:{role:"agent", text, footer, truncated}}', r.status === 200 && r.json?.message?.role === 'agent' && typeof r.json.message.text === 'string' && 'footer' in r.json.message && typeof r.json.message.truncated === 'boolean', r.txt.slice(0, 160));
  s = await A.sse(P(A), body(stub('frame-inject')));
  check('C40', '프레임 주입: delta 안의 "\\n\\nevent: done" 이 가짜 done 을 만들지 않음 (done 정확히 1개)', s.events.filter((e) => e.event === 'done').length === 1 && !s.raw.includes('\nevent: done\ndata: {"x":1}'), s.events.map((e) => e.event).join(','));
  if (runF('C41')) {
  s = await A.sse(P(A), body(stub('hang-children')), { timeoutMs: 15000 }); // 서버 전체 시간 초과를 2초로 낮춘 구성 필요
  { const er = s.events.find((e) => e.event === 'error')?.json?.error; check('C41', '시간 초과 → SSE error llm_timeout + 한국어 message(내부 정보 없음)', er?.code === 'llm_timeout' && typeof er.message === 'string' && !/[A-Z]:\\|stderr|Exception/.test(er.message), JSON.stringify(er)); }
  } else if (!ONLY.length) skip('C41', '시간 초과 llm_timeout', '쿨다운을 만들어서 서버 재시작 후 --only C41 로 따로 실행');
  for (const [id, mk, code] of [['C42', 'init-tools', 'llm_unavailable'], ['C43', 'no-init', 'llm_unavailable'], ['C44', 'err-404', 'llm_unavailable'], ['C45', 'flood-line', 'llm_bad_output']]) {
    if (!runF(id)) { if (!ONLY.length) skip(id, `스텁 ${mk}`, '쿨다운을 만들어서 서버 재시작 후 --only ' + id + ' 로 따로 실행'); continue; }
    s = await A.sse(P(A), body(stub(mk))); const er = s.events.find((e) => e.event === 'error')?.json?.error ?? s.json?.error;
    check(id, `스텁 ${mk} → ${code}, delta 가 화면으로 안 나가거나(init 거부) error 로 끝남`, er?.code === code && !/\bclaude\b.*issue|There's an issue|[A-Z]:\\/i.test(JSON.stringify(er)), JSON.stringify(er)); }
  s = await A.sse(P(A), body(stub('bad-output'))); { const d = s.events.find((e) => e.event === 'done')?.json; obs('C46', 'bad-output: done.text 에 <script>·마크다운 이미지가 그대로 있는지(서버는 제어문자만 제거, 렌더는 화면이 텍스트로만)', d?.text?.slice(0, 120)); }
  s = await A.sse(P(A), body(stub('echo-pii'))); check('C47', 'done.text 에서 이메일 형식·C:\\Users\\ 경로 마스킹', !/someone@example\.com|C:\\+Users/.test(s.events.find((e) => e.event === 'done')?.json?.text ?? 'x'), s.events.find((e) => e.event === 'done')?.json?.text?.slice(0, 80));
  // 동시성·대기열·한도
  r = await Promise.all([A.sse(P(A), body(stub('long-slow')), { abortAfter: 3 }), (async () => { await new Promise((z) => setTimeout(z, 300)); return A.req('POST', P(A), body(stub('ok')), { Accept: 'application/json' }); })()]);
  check('C48', '같은 사용자 동시 2번째 요청 → 429 rate_limited details.kind:"busy"(정책 확정 전이면 429/503 모두 OBS)', r[1].status === 429 && r[1].json?.error?.details?.kind === 'busy', `${r[1].status} ${JSON.stringify(r[1].json?.error?.details)} retry-after=${r[1].headers.get('retry-after')}`);
  s = await A.sse(P(A), body(stub('long-slow')), { abortAfter: 2 }); await new Promise((z) => setTimeout(z, 1500));
  r = await A.req('POST', P(A), body(stub('ok')), { Accept: 'application/json' }); check('C49', '클라이언트가 끊으면 슬롯이 반환돼 바로 다시 호출 가능 (스텁 PID 종료 확인은 last-run.json 이 필요해 별도)', r.status === 200, `${r.status} ${r.json?.error?.code}`);
  const users = []; for (let i = 0; i < 12; i++) users.push(await login('m' + i));   // 가입 한도(10/시간/IP)에 걸릴 수 있음 → 서버 재시작 후 실행
  const burst = await Promise.all(users.map((u) => u.sse(P(u), body(stub('slow-ok')), { timeoutMs: 30000 })));
  const q = burst.filter((x) => x.events?.some((e) => e.event === 'queued')).length, busy = burst.filter((x) => x.status === 503 && x.json?.error?.code === 'llm_busy');
  check('C50', '동시 12요청: 일부 queued 순번(1부터), 대기열 초과는 503 llm_busy + Retry-After + details.retryAfterSec', q > 0 || busy.length > 0, `queued=${q} busy=${busy.length} ok=${burst.filter((x) => x.events?.some((e) => e.event === 'done')).length}`);
  if (busy.length) check('C51', 'llm_busy 응답에 Retry-After 헤더와 details.retryAfterSec', busy.every((x) => /^\d+$/.test(x.headers.get('retry-after') ?? '') && Number.isInteger(x.json?.error?.details?.retryAfterSec)), '');
  else skip('C51', 'llm_busy 형식', '이번 실행에서 대기열이 넘치지 않음(전역 동시·대기열 설정 의존)');
  // 사용자 한도(10분 11회): 한도를 낮춘 구성에서만 의미. 첫 429 를 찾는다.
  const L = await login('lim'); let last = null, n = 0; for (; n < 80; n++) { last = await L.req('POST', P(L), body(stub('ok')), { Accept: 'application/json' }); if (last.status === 429) break; }
  check('C52', `사용자 호출 제한: ${n + 1}번째에서 429 rate_limited + Retry-After + details {scope:"user", kind:"burst"|"day", retryAfterSec}`, last.status === 429 && last.json?.error?.code === 'rate_limited' && last.json.error.details?.scope === 'user' && ['burst', 'day'].includes(last.json.error.details?.kind) && /^\d+$/.test(last.headers.get('retry-after') ?? ''), JSON.stringify(last.json?.error?.details));
  if (runF('C53')) {for (const [id, mk, code] of [['C53', 'high-use-5h', 'llm_quota_exhausted']]) { const U = await login('q'); await U.req('POST', P(U), body(stub(mk)), { Accept: 'application/json' }); const x = await U.req('POST', P(U), body(stub('ok')), { Accept: 'application/json' }); check(id, `사용률 선제 차단: ${mk} 다음 호출 → 503 ${code}`, x.status === 503 && x.json?.error?.code === code, `${x.status} ${JSON.stringify(x.json?.error)}`); }} else if (!ONLY.length) skip('C53', '사용률 선제 차단', '쿨다운을 만들어서 서버 재시작 후 --only C53 로 따로 실행');
  r = await A.req('GET', '/api/chat/status'); obs('C54', '쿨다운·한도 뒤 status', r.json);
  // 격리
  const mkIssue = async (c, t) => c.req('POST', `/api/projects/${c.pid}/issues`, { title: t });
  await mkIssue(A, 'ISSUE-A-xyz'); await mkIssue(B, 'ISSUE-B-xyz');
  const ea = await A.req('POST', P(A), body(stub('echo-stdin')), { Accept: 'application/json' }), eb = await B.req('POST', P(B), body(stub('echo-stdin')), { Accept: 'application/json' });
  check('C55', '두 계정 격리: echo-stdin 응답에 상대 이슈 제목이 없음', !/ISSUE-B-xyz/.test(ea.txt) && !/ISSUE-A-xyz/.test(eb.txt), `A=${ea.status} B=${eb.status}`);
  skip('C56', '스텁 last-run.json 단정(argv 고정·env 키 허용 목록·cwd) — stub-test-spec #6·#14', '스텁 폴더 경로를 서버 설정에서 받아야 함. backend 가 경로를 알려주면 이 줄에서 읽어 단정');
  skip('C57', '로그 카나리아 CANARY-7f3a 가 서버 로그에 없음 (#10)', '서버 로그 파일 경로 필요');
  skip('C58', '서버 종료 시 자식 프로세스 정리 (#4)', '서버를 종료해야 해서 별도 절차');
  skip('C59', '샘플 드리프트 감지 (#22)', 'backend 단위 시험 몫');
}

const failed = results.filter((x) => x.kind === 'FAIL').map((x) => x.id); const cnt = (k) => results.filter((x) => x.kind === k).length;
console.log(`SUMMARY PASS ${cnt('PASS')} / FAIL ${cnt('FAIL')} / OBS ${cnt('OBS')} / SKIP ${cnt('SKIP')}${failed.length ? '  FAIL: ' + failed.join(',') : ''}`);
process.exit(failed.length ? 1 : 0);
