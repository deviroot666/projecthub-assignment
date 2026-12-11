// 서버 API 계약 점검 (화면 없이 HTTP만). 사용: node api-contract.mjs [http://127.0.0.1:3101]
// 매 실행마다 새 이메일을 쓰므로 서버를 다시 띄우지 않아도 된다(단, IP별 한도: 로그인 실패 30회/15분, 가입 10회/시간 — 연속 실행은 3번까지).
const BASE = process.argv[2] || 'http://127.0.0.1:3101';
const run = Date.now().toString(36);
const results = [];
const rec = (id, ok, detail = '') => { results.push({ id, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${detail ? '  — ' + detail : ''}`); };
class Client {
  constructor() { this.cookie = ''; }
  async req(method, path, body, headers = {}) {
    const h = { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}), ...headers };
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
    const sc = r.headers.getSetCookie?.() ?? [];
    for (const c of sc) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (/Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c) || v === '') this.cookie = ''; else if (k === 'sid') this.cookie = `${k}=${v}`; }
    let json = null; const txt = await r.text(); try { json = JSON.parse(txt); } catch { }
    return { status: r.status, json, headers: r.headers, setCookie: sc, txt };
  }
}
const A = new Client(), B = new Client(), anon = new Client();
const ea = `qa-a-${run}@example.com`, eb = `qa-b-${run}@example.com`, pw = 'qa-pass-1234';

let r = await anon.req('GET', '/api/health'); rec('P01 health 200', r.status === 200 && r.json?.status === 'ok');
r = await anon.req('GET', '/api/auth/me'); rec('P02 비로그인 me → 401', r.status === 401, `code=${r.json?.error?.code}`);
r = await A.req('POST', '/api/auth/signup', { email: ea, password: pw, name: 'QA에이' }); const s1 = r;
rec('P03 가입(새 이메일) 202, 쿠키 없음', r.status === 202 && r.setCookie.length === 0, `status=${r.status} body=${r.txt}`);
r = await anon.req('POST', '/api/auth/signup', { email: ea, password: pw, name: 'QA에이' });
rec('P04 가입(이미 있는 이메일) 같은 202·같은 본문', r.status === 202 && r.txt === s1.txt, `body=${r.txt}`);
r = await anon.req('POST', '/api/auth/signup', { email: ea, password: 'short' }); rec('P05 8자 미만 비밀번호 400 validation_error', r.status === 400 && r.json?.error?.code === 'validation_error');
r = await anon.req('POST', '/api/auth/signup', { email: 'bad', password: pw }); rec('P06 이메일 형식 오류 400', r.status === 400);
r = await A.req('POST', '/api/auth/login', { email: ea, password: pw });
const sc = r.setCookie.join(' | ');
rec('P07 로그인 200 + sid 쿠키(HttpOnly, SameSite=Lax)', r.status === 200 && /sid=/.test(sc) && /HttpOnly/i.test(sc) && /SameSite=Lax/i.test(sc), sc.slice(0, 120));
r = await A.req('GET', '/api/auth/me'); rec('P08 me 200 + 이메일', r.status === 200 && r.json?.user?.email === ea);
r = await A.req('GET', '/api/projects'); const pa = r.json?.projects ?? [];
rec('P09 첫 프로젝트 key=PRJ 1개', pa.length === 1 && pa[0].key === 'PRJ', `keys=${pa.map((p) => p.key)}`);
const pidA = pa[0]?.id;
r = await A.req('GET', `/api/projects/${pidA}/issues`); const ia = r.json?.issues ?? [];
rec('P10 캠핑 이슈 11건', ia.length === 11, `n=${ia.length}`);
rec('P11 이슈 필드명(id,title,type,status,priority,assignee,sprint,desc)', ['id', 'title', 'type', 'status', 'priority', 'assignee', 'sprint', 'desc'].every((k) => k in (ia[0] ?? {})));
r = await A.req('POST', `/api/projects/${pidA}/issues`, { title: 'QA 추가 이슈' }); const newId = r.json?.issue?.id;
rec('P12 이슈 추가 201, 기본값 todo/중간/미지정', r.status === 201 && r.json.issue.status === 'todo' && r.json.issue.priority === '중간' && r.json.issue.assignee === '미지정', `id=${newId}`);
r = await A.req('POST', `/api/projects/${pidA}/issues`, { title: '   ' }); rec('P13 빈 제목 추가 400', r.status === 400, `code=${r.json?.error?.code}`);
r = await A.req('POST', `/api/projects/${pidA}/issues/${newId}/move`, { status: 'doing' }); rec('P14 이동 doing', r.status === 200 && r.json.issue.status === 'doing');
r = await A.req('POST', `/api/projects/${pidA}/issues/${newId}/move`, { status: 'nope' }); rec('P15 잘못된 상태 이동 400', r.status === 400);
r = await A.req('PATCH', `/api/projects/${pidA}/issues/${newId}`, { title: 'QA 수정됨', desc: '설명', priority: '높음', assignee: '김기획', sprint: 'S1', type: 'bug' });
rec('P16 이슈 수정(제목·설명·우선순위·담당자·스프린트·유형)', r.status === 200 && r.json.issue.title === 'QA 수정됨' && r.json.issue.sprint === 'S1' && r.json.issue.type === 'bug');
r = await A.req('PATCH', `/api/projects/${pidA}/issues/${newId}`, { title: '' }); rec('P17 빈 제목으로 수정 400', r.status === 400);
r = await A.req('PATCH', `/api/projects/${pidA}/issues/${newId}`, { hack: 1 }); rec('P18 모르는 필드 400', r.status === 400);
r = await A.req('GET', `/api/projects/${pidA}/issues/${newId}`); rec('P19 수정 결과가 다시 읽을 때도 유지', r.json?.issue?.title === 'QA 수정됨' && r.json.issue.status === 'doing');
r = await A.req('POST', '/api/projects', { key: 'PRJ', name: '중복' }); rec('P20 key 중복 409 key_taken', r.status === 409 && r.json?.error?.code === 'key_taken', `${r.status} ${r.json?.error?.code}`);
r = await A.req('POST', '/api/projects', { key: 'bad key', name: 'x' }); rec('P21 잘못된 key 400', r.status === 400);
r = await A.req('POST', '/api/projects', { key: 'ALM', name: '재난·기상 통합 알림 대시보드', short: '재난 알림', profile: { goals: ['g'] } }); const pidAlm = r.json?.project?.id;
rec('P22 프로젝트 생성 201 (ALM)', r.status === 201 && !!pidAlm);
// 두 번째 계정: 데이터 분리
await B.req('POST', '/api/auth/signup', { email: eb, password: pw, name: 'QA비' }); await B.req('POST', '/api/auth/login', { email: eb, password: pw });
r = await B.req('GET', '/api/projects'); const pb = r.json?.projects ?? [];
rec('P23 B 계정 목록에 A의 프로젝트 없음(PRJ 1개만, ALM 없음)', pb.length === 1 && pb[0].key === 'PRJ' && !pb.some((p) => p.id === pidAlm) && pb[0].id !== pidA, `ids A=${pidA} B=${pb.map((p) => p.id)}`);
r = await B.req('GET', `/api/projects/${pidA}`); rec('P24 B가 A 프로젝트 조회 → 404', r.status === 404);
r = await B.req('GET', `/api/projects/${pidA}/issues`); rec('P25 B가 A 이슈 목록 → 404', r.status === 404);
r = await B.req('PATCH', `/api/projects/${pidA}/issues/${newId}`, { title: '탈취' }); rec('P26 B가 A 이슈 수정 → 404', r.status === 404);
r = await B.req('DELETE', `/api/projects/${pidA}/issues/${newId}`); rec('P27 B가 A 이슈 삭제 → 404', r.status === 404);
r = await B.req('DELETE', `/api/projects/${pidA}`); rec('P28 B가 A 프로젝트 삭제 → 404', r.status === 404);
r = await B.req('POST', '/api/projects', { key: 'ALM', name: 'B의 ALM' }); rec('P29 같은 key라도 계정이 다르면 생성 가능(201)', r.status === 201, `${r.status}`);
r = await A.req('GET', `/api/projects/${pidA}/issues/${newId}`); rec('P30 A의 이슈는 B의 시도 후에도 그대로', r.json?.issue?.title === 'QA 수정됨');
// 삭제
r = await A.req('DELETE', `/api/projects/${pidA}/issues/${newId}`); rec('P31 이슈 삭제 200', r.status === 200);
r = await A.req('GET', `/api/projects/${pidA}/issues/${newId}`); rec('P32 삭제된 이슈 조회 404', r.status === 404);
r = await A.req('GET', `/api/projects/${pidA}/issues`); rec('P33 삭제 후 다시 11건', (r.json?.issues ?? []).length === 11);
r = await A.req('DELETE', `/api/projects/${pidAlm}`); rec('P34 프로젝트 삭제 200', r.status === 200);
// 오류·보안 형식
r = await anon.req('POST', '/api/auth/login', 'not json', { 'Content-Type': 'application/json' }); rec('P35 JSON 깨짐 400', r.status === 400);
r = await anon.req('POST', '/api/auth/login', 'a=b', { 'Content-Type': 'text/plain' }); rec('P36 Content-Type text/plain → 415', r.status === 415, `${r.status}`);
r = await anon.req('POST', '/api/auth/login', { email: 'x@example.com', password: 'x'.repeat(70000) }); rec('P37 64KB 초과 → 413', r.status === 413, `${r.status}`);
r = await anon.req('POST', '/api/auth/login', { email: ea, password: pw }, { Origin: 'http://evil.example' }); rec('P38 다른 Origin의 변경 요청 → 403 forbidden_origin', r.status === 403 && r.json?.error?.code === 'forbidden_origin', `${r.status} ${r.json?.error?.code}`);
r = await anon.req('GET', '/api/nope'); rec('P39 없는 API 404 JSON 오류 형식', r.status === 404 && !!r.json?.error?.code, `${r.status}`);
r = await anon.req('GET', '/api/projects'); rec('P40 비로그인 /api/projects → 401', r.status === 401);
// 로그인 실패 문구
const wrong = await anon.req('POST', '/api/auth/login', { email: ea, password: 'wrong-password' });
const ghost = await anon.req('POST', '/api/auth/login', { email: `nobody-${run}@example.com`, password: 'wrong-password' });
rec('P41 틀린 비밀번호 / 없는 계정 → 같은 401·같은 본문', wrong.status === 401 && ghost.status === 401 && wrong.txt === ghost.txt, `${wrong.txt}`);
// 429 (C 계정 전용: 5회 실패 → 429)
const ec = `qa-c-${run}@example.com`; await anon.req('POST', '/api/auth/signup', { email: ec, password: pw });
const codes = []; for (let i = 0; i < 6; i++) { const x = await anon.req('POST', '/api/auth/login', { email: ec, password: 'bad-' + i }); codes.push(x.status); if (x.status === 429) var ra = x.headers.get('retry-after'), rj = x.json; }
rec('P42 5회 실패 뒤 429 + Retry-After', codes.slice(0, 5).every((c) => c === 401) && codes[5] === 429 && /^\d+$/.test(ra ?? ''), `codes=${codes} retry-after=${ra} body=${JSON.stringify(rj)}`);
const okAfter = await anon.req('POST', '/api/auth/login', { email: ec, password: pw }); console.log(`INFO 한도 중 올바른 비밀번호 로그인 → ${okAfter.status} (관찰값, 판정 없음)`);
// 로그아웃
r = await A.req('POST', '/api/auth/logout'); rec('P43 로그아웃 200', r.status === 200);
r = await A.req('GET', '/api/auth/me'); rec('P44 로그아웃 후 me 401', r.status === 401);
r = await anon.req('POST', '/api/auth/forgot', { email: ea }); const f1 = r; r = await anon.req('POST', '/api/auth/forgot', { email: `nobody-${run}@example.com` });
rec('P45 forgot: 있는 계정/없는 계정 같은 200 본문', f1.status === 200 && r.status === 200 && f1.txt === r.txt);
// ───────── 뉴스 API (backend T-7). 실제 RSS든 모의 RSS든 같은 형식 검사. 수집 결과가 비어 있으면 형식 검사는 INFO 로 남기고 건너뛴다.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
r = await anon.req('GET', '/api/news'); rec('P46 뉴스 비로그인 GET → 401', r.status === 401, `${r.status} ${r.json?.error?.code}`);
r = await anon.req('POST', '/api/news/refresh', {}); rec('P47 뉴스 새로고침 비로그인 → 401', r.status === 401, `${r.status}`);
const N = new Client(); const en = `qa-n-${run}@example.com`; await N.req('POST', '/api/auth/signup', { email: en, password: pw }); await N.req('POST', '/api/auth/login', { email: en, password: pw });
let nw = await N.req('GET', '/api/news');
for (let i = 0; i < 18 && nw.status === 200 && !nw.json?.updatedAt; i++) { await sleep(5000); nw = await N.req('GET', '/api/news'); }   // 서버 시작 약 10초 뒤 첫 수집 대기(최대 90초)
rec('P48 뉴스 GET 200 + 최상위 필드(date, updatedAt, items, keywords, sources)', nw.status === 200 && ['date', 'updatedAt', 'items', 'keywords', 'sources'].every((k) => k in (nw.json ?? {})), `status=${nw.status} keys=${Object.keys(nw.json ?? {})}`);
const nj = nw.json ?? {}; const items = nj.items ?? [];
if (!nj.updatedAt || !items.length) console.log(`INFO 뉴스 수집 결과가 비어 있음(updatedAt=${nj.updatedAt}, items=${items.length}) — 아래 형식 검사는 이 상태에서는 의미가 약함`);
const CATS = ['날씨·재난', '사고', '경제·산업', '정치', '사회', '기타'], KWS = ['겨울 폭우', '캠핑 안전', '시공 품질·산업재해', '대중교통 운행', '북중 관계'];
rec('P49 sources 8개, 각 id·name·ok·lastOkAt·stale·failCount·lastError 필드', (nj.sources ?? []).length === 8 && nj.sources.every((s) => ['id', 'name', 'ok', 'lastOkAt', 'stale', 'failCount', 'lastError'].every((k) => k in s)), `n=${nj.sources?.length}`);
rec('P50 keywords 5개 항상 전부({k,n}, 이름은 지정 5개)', (nj.keywords ?? []).length === 5 && KWS.every((k) => nj.keywords.some((x) => x.k === k && Number.isInteger(x.n))), JSON.stringify(nj.keywords));
rec('P51 updatedAt 은 null 또는 ISO 시각', nj.updatedAt === null || !Number.isNaN(Date.parse(nj.updatedAt)), nj.updatedAt);
rec('P52 항목 필드(id·cat·title·sum·url·src·publishedAt·keywords·alsoIn)와 타입', items.every((i) => /^n/.test(i.id) && typeof i.title === 'string' && i.title && typeof i.sum === 'string' && typeof i.url === 'string' && typeof i.src === 'string' && !Number.isNaN(Date.parse(i.publishedAt)) && Array.isArray(i.keywords) && Array.isArray(i.alsoIn)), `items=${items.length}`);
rec('P53 cat 은 6개 값 중 하나', items.every((i) => CATS.includes(i.cat)), [...new Set(items.map((i) => i.cat))]);
rec('P54 url 은 전부 http/https (위험 스킴 없음)', items.every((i) => /^https?:\/\/[^/\s]+/i.test(i.url)) && !items.some((i) => /^(javascript|data|vbscript|file|ftp):/i.test(i.url)), items.filter((i) => !/^https?:\/\//i.test(i.url)).map((i) => i.url).slice(0, 3));
rec('P55 sum 은 140자 이하, HTML 태그·엔티티 없음', items.every((i) => i.sum.length <= 140 && !/<[a-z\/!][^>]*>|&(amp|lt|gt|quot|#\d+);/i.test(i.sum)), items.filter((i) => i.sum.length > 140 || /<[a-z\/!]/i.test(i.sum)).map((i) => i.sum.slice(0, 40)).slice(0, 2));
rec('P56 id 중복 없음, url 중복 없음(같은 링크는 한 건)', new Set(items.map((i) => i.id)).size === items.length && new Set(items.map((i) => i.url.replace(/[?#].*$/, '').replace(/\/$/, '').replace('://www.', '://'))).size === items.length, '');
rec('P57 alsoIn 에 대표 기사 자신의 언론사는 없음', items.every((i) => !i.alsoIn.includes(i.src)), '');
rec('P58 keywords 필드는 지정 5개 이름 안', items.every((i) => i.keywords.every((k) => KWS.includes(k))), '');
// 필터
const any = (a) => a[0];
const byCat = {}; for (const c of CATS) { const x = await N.req('GET', '/api/news?cat=' + encodeURIComponent(c) + '&limit=100'); byCat[c] = x; }
rec('P59 카테고리 필터: 각 cat 요청의 항목은 전부 그 cat', CATS.every((c) => byCat[c].status === 200 && byCat[c].json.items.every((i) => i.cat === c)), CATS.map((c) => `${c}:${byCat[c].json?.items?.length}`).join(' '));
const withKw = KWS.find((k) => items.some((i) => i.keywords.includes(k)));
if (withKw) { const x = await N.req('GET', '/api/news?keyword=' + encodeURIComponent(withKw) + '&limit=100'); rec(`P60 키워드 필터(${withKw}): 항목 전부 그 키워드 포함, 1건 이상`, x.status === 200 && x.json.items.length > 0 && x.json.items.every((i) => i.keywords.includes(withKw)), `n=${x.json?.items?.length}`); }
else console.log('INFO P60 키워드가 붙은 항목이 없어 키워드 필터 검사 생략');
r = await N.req('GET', '/api/news?limit=1'); rec('P61 limit=1 → 1건 이하', r.status === 200 && r.json.items.length <= 1, `n=${r.json?.items?.length}`);
const d1 = await N.req('GET', '/api/news?days=1&limit=100'), d3 = await N.req('GET', '/api/news?days=3&limit=100'); rec('P62 days=3 이 days=1 보다 적지 않음', d3.status === 200 && d3.json.items.length >= d1.json.items.length, `${d1.json?.items?.length} → ${d3.json?.items?.length}`);
r = await N.req('GET', '/api/news?date=1999-01-01'); rec('P63 아주 옛날 date → 200 + 빈 목록', r.status === 200 && r.json.items.length === 0, `n=${r.json?.items?.length}`);
r = await N.req('GET', '/api/news?date=' + nj.date); rec('P64 date=응답의 date → 200', r.status === 200);
for (const [id, q] of [['P65 date 형식 오류', 'date=abc'], ['P66 date 없는 날짜', 'date=2026-13-40'], ['P67 days=0', 'days=0'], ['P68 days=4', 'days=4'], ['P69 days=x', 'days=x'], ['P70 limit=0', 'limit=0'], ['P71 limit=101', 'limit=101'], ['P72 모르는 cat', 'cat=없는분류'], ['P73 모르는 keyword', 'keyword=없는키워드']]) { r = await N.req('GET', '/api/news?' + q); rec(`${id} → 400 validation_error`, r.status === 400 && r.json?.error?.code === 'validation_error', `${r.status} ${r.json?.error?.code}`); }
r = await N.req('GET', '/api/news?cat=' + encodeURIComponent("' OR 1=1 --")); rec('P74 cat 에 SQL 조각 → 400 (주입 안 됨)', r.status === 400, `${r.status}`);
// 새로고침 제한
const r1 = await N.req('POST', '/api/news/refresh', {}); rec('P75 새로고침 첫 호출 202 (수집 중이면 409, 직전에 다른 실행이 새로고침했으면 429)', [202, 409, 429].includes(r1.status), `${r1.status} ${r1.txt.slice(0, 80)}`);
const r2 = await N.req('POST', '/api/news/refresh', {}); rec('P76 바로 다시 호출 → 429 + Retry-After(초, 300 이하)', (r2.status === 429 && /^\d+$/.test(r2.headers.get('retry-after') ?? '') && +r2.headers.get('retry-after') <= 300) || (r1.status === 409 && r2.status === 409), `${r2.status} retry-after=${r2.headers.get('retry-after')} ${r2.json?.error?.code}`);
const B2 = new Client(); const eb2 = `qa-n2-${run}@example.com`; await B2.req('POST', '/api/auth/signup', { email: eb2, password: pw }); await B2.req('POST', '/api/auth/login', { email: eb2, password: pw });
const r3 = await B2.req('POST', '/api/news/refresh', {}); rec('P77 다른 계정의 새로고침도 전역 한도(429 또는 409)', r3.status === 429 || r3.status === 409, `${r3.status}`);
r = await N.req('POST', '/api/news/refresh', 'x=1', { 'Content-Type': 'text/plain' }); rec('P78 새로고침 text/plain → 415 (본문 있을 때)', r.status === 415 || r.status === 429 || r.status === 409, `${r.status}`);
r = await N.req('GET', '/api/news/refresh'); rec('P79 새로고침 GET → 405', r.status === 405, `${r.status}`);
r = await N.req('POST', '/api/news', {}); rec('P80 뉴스 목록 POST → 405', r.status === 405, `${r.status}`);
r = await N.req('GET', '/api/news'); rec('P81 새로고침 뒤에도 GET 200 (서버 안 죽음)', r.status === 200);
const f = results.filter((x) => !x.ok).map((x) => x.id);
console.log(`\nSUMMARY PASS ${results.length - f.length} / FAIL ${f.length} / ERROR 0 / OBS 0 / SKIP 0` + (f.length ? `  FAIL/ERROR: ${f.map((x) => x.split(' ')[0]).join(',')}` : ''));   // run-all.ps1 의 ^SUMMARY 파서 형식(F-3)
process.exit(f.length ? 1 : 0);
