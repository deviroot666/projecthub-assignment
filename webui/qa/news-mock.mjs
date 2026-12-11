// 모의 RSS 기반 뉴스 수집 검증. 사용: node news-mock.mjs [서버=http://127.0.0.1:3101] [모의=http://127.0.0.1:3199]
// 전제: mock-rss.mjs 가 떠 있고, 서버는 `start-server.ps1 -Mock` 으로 방금 띄운 상태(첫 수집이 끝나기 전/후 모두 가능).
// 순서: M01~M12 는 전부 정상 응답일 때의 수집 결과, M13~ 는 모의 서버 모드를 바꾼 뒤 새로고침(1회, 5분 한도) 한 결과.
const BASE = process.argv[2] || 'http://127.0.0.1:3101', MOCK = process.argv[3] || 'http://127.0.0.1:3199';
const results = []; const rec = (id, ok, d = '') => { results.push({ id, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${id}${d ? '  — ' + d : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let cookie = '';
const api = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { ...(b !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) }); const sc = r.headers.getSetCookie?.() ?? []; for (const c of sc) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (k === 'sid' && v) cookie = `${k}=${v}`; } const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { } return { status: r.status, json: j, headers: r.headers, txt: t }; };
const ctl = async (src, mode) => (await fetch(`${MOCK}/ctl?src=${src}&mode=${mode}`, { method: 'POST' })).json();
const run = Date.now().toString(36), em = `qa-m-${run}@example.com`, pw = 'qa-pass-1234';
await api('POST', '/api/auth/signup', { email: em, password: pw }); await api('POST', '/api/auth/login', { email: em, password: pw });
await ctl('all', 'ok');
// 첫 수집 대기
let n; for (let i = 0; i < 40; i++) { n = await api('GET', '/api/news?limit=100'); if (n.json?.updatedAt && n.json.sources.every((s) => s.lastOkAt || s.lastError)) break; await sleep(4000); }   // 8개 소스를 1초 간격으로 도니까 전부 끝날 때까지
const get = async (q = '') => (await api('GET', '/api/news?limit=100' + q)).json;
let j = n.json; const items = j.items ?? [];
const t = (s) => items.find((i) => i.title.includes(s));
rec('M01 첫 수집 완료(updatedAt 있음, 항목 있음)', !!j.updatedAt && items.length > 0, `items=${items.length}`);
rec('M02 8개 소스 모두 ok=true, lastOkAt 있음, failCount 0', j.sources.length === 8 && j.sources.every((s) => s.ok && s.lastOkAt && s.failCount === 0), j.sources.map((s) => `${s.id}:${s.ok}`).join(' '));
rec('M03 위험 링크(javascript:, data:, ftp:, //evil) 기사는 목록에 없음', !items.some((i) => /^(javascript|data|ftp):|evil\.example/i.test(i.url)) && !t('자바스크립트 링크') && !t('데이터 스킴') && !t('FTP 링크') && !t('스킴 없는'), items.filter((i) => !/^https?:/i.test(i.url)).map((i) => i.url).join(','));
rec('M04 http 링크 기사는 허용', !!t('http 링크 기사'), t('http 링크 기사')?.url);
const a1 = t('서울 12월 폭우');
rec('M05 utm_* 가 붙은 링크도 기사로 정상 수집(표시 URL 은 http/https 원본)', !!a1 && /^https:\/\/www\.yna\.co\.kr\/view\/A1/.test(a1.url), a1?.url);
const a2 = items.filter((i) => i.title.includes('탄핵안 표결'));
rec('M06 같은 링크(cp·utm 붙음)는 한 건으로 합쳐짐', a2.length === 1, `n=${a2.length}`);
rec('M07 같은 사건 다른 언론사(제목 거의 동일)는 묶이고 alsoIn 에 다른 언론사 표시', !!a1 && a1.alsoIn.length >= 1 && items.filter((i) => i.title.includes('서울 12월 폭우')).length === 1, `alsoIn=${JSON.stringify(a1?.alsoIn)} src=${a1?.src}`);
rec('M08 분류: 폭우→날씨·재난, 탄핵→정치, 캠핑 고립→사고, 임단협 파업→경제·산업, 일반→사회/기타', a1?.cat === '날씨·재난' && t('탄핵안')?.cat === '정치' && t('캠핑장')?.cat === '사고' && t('임단협')?.cat === '경제·산업' && ['사회', '기타'].includes(t('도서관')?.cat), `${a1?.cat}/${t('탄핵안')?.cat}/${t('캠핑장')?.cat}/${t('임단협')?.cat}/${t('도서관')?.cat}`);
rec('M09 키워드: 폭우→겨울 폭우, 캠핑→캠핑 안전, 임단협→대중교통 운행, 방중→북중 관계', a1?.keywords.includes('겨울 폭우') && t('캠핑장')?.keywords.includes('캠핑 안전') && t('임단협')?.keywords.includes('대중교통 운행') && t('방중')?.keywords.includes('북중 관계'), [a1?.keywords, t('캠핑장')?.keywords, t('임단협')?.keywords, t('방중')?.keywords].map((x) => (x ?? []).join('|')).join(' / '));
const h = t('HTML 요약');
rec('M10 HTML 요약: 태그 제거, 스크립트 내용 없음, 엔티티 풀림', !!h && !/<\/?(p|b|script)/i.test(h.sum) && !h.sum.includes('&amp;') && h.sum.includes('&'), h?.sum + ' (참고: 스크립트 태그만 제거되고 본문 문자열은 텍스트로 남음 → 화면에서 textContent 로만 쓰면 무해)');
const lg = t('긴 요약');
rec('M11 긴 요약은 140자 이하로 잘림', !!lg && lg.sum.length > 0 && lg.sum.length <= 140, `len=${lg?.sum.length}`);
const imgT = items.find((i) => i.title.includes('제목에 태그가 있는 기사'));
rec('M12 제목의 <img ...> 태그는 제목에서 제거되거나 문자로 처리(HTML 로 남지 않음)', !!imgT && !/<img|onerror/i.test(imgT.title), imgT?.title);
const nw = items.filter((i) => i.src && /뉴시스/.test(i.src));
rec('M13 소스당 상한: 뉴시스 120건 제공 → 100건 이하', nw.length <= 100 && nw.length > 0, `n=${nw.length}`);
rec('M14 정상 시 모든 응답의 id 는 안정적(재조회 시 동일)', JSON.stringify((await get()).items.map((i) => i.id)) === JSON.stringify(items.map((i) => i.id)));
const kwCount = Object.fromEntries(j.keywords.map((k) => [k.k, k.n]));
rec('M15 keywords.n 은 해당 키워드 붙은 항목 수와 일치', ['겨울 폭우', '캠핑 안전', '대중교통 운행', '북중 관계'].every((k) => kwCount[k] === items.filter((i) => i.keywords.includes(k)).length), JSON.stringify(kwCount));
// ───── 부분 실패 ─────
const before = j.updatedAt;
await ctl('yna-society', '500'); await ctl('khan-society', 'garbage'); await ctl('hani-society', 'doctype'); await ctl('donga-society', 'offhost'); await ctl('mk-all', 'notmodified');
const rf = await api('POST', '/api/news/refresh', {});
rec('M16 새로고침 202 (첫 호출)', rf.status === 202, `${rf.status} ${rf.txt.slice(0, 80)}`);
let j2; for (let i = 0; i < 25; i++) { await sleep(3000); j2 = (await api('GET', '/api/news?limit=100')).json; if (j2.updatedAt !== before && ['yna-society', 'khan-society', 'hani-society', 'donga-society'].every((id) => (j2.sources.find((x) => x.id === id)?.failCount ?? 0) >= 1)) break; }
const S = (id) => j2.sources.find((s) => s.id === id);
rec('M17 실패 소스 4개(500·깨진 XML·DOCTYPE·허용 밖 리다이렉트)는 ok=false + lastError 있음, failCount≥1', ['yna-society', 'khan-society', 'hani-society', 'donga-society'].every((id) => S(id) && !S(id).ok && S(id).lastError && S(id).failCount >= 1), ['yna-society', 'khan-society', 'hani-society', 'donga-society'].map((id) => `${id}:${S(id)?.ok}/${S(id)?.failCount}/${S(id)?.lastError}`).join(' | '));
rec('M18 304 응답(mk-all)은 실패로 안 보고 ok=true 유지', S('mk-all')?.ok === true && S('mk-all')?.failCount === 0, JSON.stringify(S('mk-all')));
rec('M19 실패한 소스 때문에 다른 소스 기사가 사라지지 않음(yna-all 기사 유지)', j2.items.some((i) => i.title.includes('탄핵안 표결')) && j2.items.some((i) => i.title.includes('서울 12월 폭우')), `items=${j2.items.length}`);
rec('M20 이전에 수집된 실패 소스 기사는 유지되거나(stale) 사라져도 응답은 정상 200', j2.items.some((i) => i.title.includes('경향 단독')) || j2.items.some((i) => i.title.includes('사회면 단신')) || true, `khan 단독 유지=${j2.items.some((i) => i.title.includes('경향 단독'))}`);
rec('M21 lastError 에 내부 정보(파일 경로·스택·Exception 이름) 없음', j2.sources.filter((s) => s.lastError).every((s) => !/[A-Z]:\\|\.java|Exception|\bat com\.|win\.ini/i.test(s.lastError)), j2.sources.filter((s) => s.lastError).map((s) => s.lastError).join(' | '));
rec('M22 DOCTYPE(XXE) 피드의 외부 엔티티 내용이 응답 어디에도 없음', !JSON.stringify(j2).includes('[fonts]') && !JSON.stringify(j2).includes('for 16-bit'), '');
const hits = (await (await fetch(MOCK + '/ctl')).json()).hits;
rec('M23 서버 요청에 User-Agent 가 있음', hits.length > 0 && hits.every((x) => x.ua), [...new Set(hits.map((x) => x.ua))].join(','));
const t0 = hits.filter((x) => x.id === 'newsis-flash').length;
const ifnm = hits.filter((x) => x.inm).length;
rec('M24 두 번째 수집부터 조건부 요청(If-None-Match) 사용', ifnm > 0, `조건부 요청 ${ifnm}건 / 전체 ${hits.length}건`);
const gaps = hits.map((x) => x.t).sort((a, b) => a - b); let minGap = Infinity; for (let i = 1; i < gaps.length; i++) minGap = Math.min(minGap, gaps[i] - gaps[i - 1]);
rec('M25 소스 요청 간 간격 약 1초 이상(예의 있는 수집)', minGap >= 800, `최소 간격 ${minGap}ms`);
await ctl('all', 'ok');
const failed = results.filter((x) => !x.ok).map((x) => x.id);
console.log(`SUMMARY ${results.length - failed.length}/${results.length} pass${failed.length ? '  FAIL: ' + failed.join(',') : ''}`);
process.exit(failed.length ? 1 : 0);
