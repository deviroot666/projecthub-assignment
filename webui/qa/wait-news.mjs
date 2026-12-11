// 첫 뉴스 수집이 끝날 때까지 기다린다(F-3, run-all 용). 사용: node wait-news.mjs <base> [제한초=120]
// 새 시험 계정을 만들어 /api/news 의 updatedAt 이 null 이 아니고 모든 소스가 한 번씩 끝날 때까지(sources 의 lastOkAt 또는 lastError) 3초마다 읽는다. 소스 8개를 1초 간격으로 도는 동안 api-contract 의 새로고침 시험(P75~P77)이 수집 중 409 에 걸려 흔들리는 것을 막는다(F-3 첫 전체 실행에서 P77 흔들림). 종료 코드: 0 수집 끝남, 1 시간 초과, 2 서버 오류.
const BASE = process.argv[2] || 'http://127.0.0.1:3101'; const LIMIT = Number(process.argv[3] || 120);
const run = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const email = `qa-wait-${run}@example.com`, pw = 'qa-pass-1234';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let cookie = '';
const req = async (method, path, body) => {
  const r = await fetch(BASE + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (k === 'sid' && v) cookie = `${k}=${v}`; }
  let json = null; try { json = JSON.parse(await r.text()); } catch { }
  return { status: r.status, json };
};
try {
  await req('POST', '/api/auth/signup', { email, password: pw, name: 'QA대기' });
  const l = await req('POST', '/api/auth/login', { email, password: pw });
  if (l.status !== 200) { console.log(`WAIT-NEWS 로그인 실패 ${l.status}`); process.exit(2); }
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < LIMIT) {
    const n = await req('GET', '/api/news');
    if (n.status === 200 && n.json?.updatedAt && (n.json.sources ?? []).every((x) => x.lastOkAt || x.lastError)) { console.log(`WAIT-NEWS 수집 끝남 ${Math.round((Date.now() - t0) / 1000)}초 items=${n.json.items?.length ?? '?'}`); process.exit(0); }
    await sleep(3000);
  }
  console.log(`WAIT-NEWS 시간 초과 ${LIMIT}초`); process.exit(1);
} catch (e) { console.log('WAIT-NEWS 서버 오류 ' + e.message); process.exit(2); }
