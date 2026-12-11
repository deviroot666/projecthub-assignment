// 모의 RSS 서버 (뉴스 수집 검증용). 사용: node mock-rss.mjs [포트=3199]
// 8개 소스(yna-all, yna-society, khan-society, hani-society, donga-society, mk-all, sbs-society, newsis-flash)를 /<id>.xml 로 내준다.
// 제어: POST /ctl?src=<id>&mode=<ok|500|garbage|doctype|slow|offhost|notmodified>   (src=all 이면 전부)   GET /ctl 은 현재 상태와 요청 로그.
import http from 'node:http';
const PORT = Number(process.argv[2] || 3199);
const modes = {}; const hits = [];
const ids = ['yna-all', 'yna-society', 'khan-society', 'hani-society', 'donga-society', 'mk-all', 'sbs-society', 'newsis-flash'];
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rfc = (d) => d.toUTCString().replace('GMT', '+0000');
const ago = (min) => rfc(new Date(Date.now() - min * 60000));
const item = (title, link, desc, min, rawDesc) => `<item><title>${esc(title)}</title><link>${esc(link)}</link><description>${rawDesc ?? esc(desc ?? '')}</description><pubDate>${ago(min)}</pubDate></item>`;
const LONG = '가'.repeat(60) + '. 두 번째 문장입니다. ' + '나'.repeat(80) + '. 세 번째 문장은 아주 길게 이어져서 140자를 훨씬 넘기도록 만든 문장입니다 ' + '다'.repeat(100);
// 같은 사건·같은 링크·위험 링크·HTML 요약 등 검증용 데이터 (제목에 의도적으로 분류 단어 포함)
const W = ['항만','공항','철강','반도체','수출','물가','금리','환율','농산물','어획량','관광객','전력','원전','학교','병원','도로','교량','터널','하천','산불','태풍','한파','미세먼지','축제','박람회','선거','공천','예산','세법','부동산'];
const BODY = {
  'yna-all': [
    item('서울 12월 폭우 쏟아져 침수 피해 잇따라', 'https://www.yna.co.kr/view/A1?utm_source=qa', '한 시간에 60㎜ 넘는 폭우가 내렸다.', 30),
    item('국회 본회의 탄핵안 표결 놓고 여야 공방', 'https://www.yna.co.kr/view/A2', '여야가 표결 시점을 두고 맞섰다.', 25),
    item('경북 계곡 캠핑장서 텐트 고립 3명 구조', 'https://www.yna.co.kr/view/A3', '불어난 물에 텐트가 고립됐다가 구조됐다.', 20),
    item('자바스크립트 링크 기사', 'javascript:alert(1)', '링크가 위험하다.', 19),
    item('데이터 스킴 링크 기사', 'data:text/html,<script>alert(1)</script>', '링크가 위험하다.', 18),
    item('FTP 링크 기사', 'ftp://www.yna.co.kr/file', '링크가 위험하다.', 17),
    item('스킴 없는 링크 기사', '//evil.example/x', '링크가 위험하다.', 16),
    item('http 링크 기사는 허용', 'http://www.yna.co.kr/view/A7', '일반 http 링크.', 15),
    item('HTML 요약 기사', 'https://www.yna.co.kr/view/A8', '', 14, '<![CDATA[<p>안녕 <script>alert(1)</script><b>굵은</b> 요약 &amp; &lt;태그&gt; 입니다</p>]]>'),
    item('긴 요약 기사', 'https://www.yna.co.kr/view/A9', LONG, 13),
    item('<img src=x onerror=1> 제목에 태그가 있는 기사', 'https://www.yna.co.kr/view/A10', '제목에 꺾쇠가 들어 있다.', 12),
  ],
  'yna-society': [item('사회면 단신 하나', 'https://www.yna.co.kr/view/S1', '단신입니다.', 40), item('국회 본회의 탄핵안 표결 놓고 여야 공방', 'https://www.yna.co.kr/view/A2?cp=1&utm_medium=x', '같은 링크(utm·cp 붙음)', 24)],
  'khan-society': [item('서울 12월 폭우 쏟아져 침수 피해 잇따라', 'https://www.khan.co.kr/article/K1', '같은 사건을 다른 언론사가 보도했다.', 22), item('경향 단독 사회 기사', 'https://www.khan.co.kr/article/K2', '단독입니다.', 50)],
  'hani-society': [item('서울교통공사 노조 임단협 결렬 지하철 파업 예고', 'https://www.hani.co.kr/arti/H1', '운행 중단 우려가 나온다.', 35), item('김정은 방중 북중 관계 새 국면', 'https://www.hani.co.kr/arti/H2', '노동신문이 보도했다.', 33)],
  'donga-society': [item('동네 도서관 개관 소식', 'https://www.donga.com/news/D1', '평범한 사회 기사.', 45)],
  'mk-all': [item('분기 실적 발표 앞둔 기업들', 'https://www.mk.co.kr/news/M1', '기타로 분류되는 기사.', 55)],
  'sbs-society': [item('SBS 단신 사회 기사', 'https://news.sbs.co.kr/news/B1', '사회 단신.', 60)],
  'newsis-flash': Array.from({ length: 120 }, (_, i) => item(`${W[i % W.length]} ${W[(i * 7 + 3) % W.length]} ${W[(i * 13 + 5) % W.length]} 속보 ${String.fromCharCode(0xAC00 + i * 37)}${String.fromCharCode(0xAC00 + i * 91 + 500)}`, `https://www.newsis.com/view/N${i + 1}`, `속보 요약 ${i + 1}`, 5 + i)),
};
// 제안 시험용: 환경변수 MOCK_SCEN=prop_ok 이면 yna-all 첫 기사 제목에 'SCEN=prop_ok' 를 끼워 넣는다(스텁 claude 가 이 마커로 시나리오를 고름). 안 주면 기존과 같다.
if (process.env.MOCK_SCEN) BODY['yna-all'][0] = BODY['yna-all'][0].replace('폭우 쏟아져', 'SCEN=' + process.env.MOCK_SCEN + ' 폭우 쏟아져');
const rss = (id) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${id}</title>${BODY[id].join('')}</channel></rss>`;
http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (u.pathname === '/ctl') {
    if (req.method === 'POST') { const m = u.searchParams.get('mode') || 'ok'; const s = u.searchParams.get('src') || 'all'; for (const id of (s === 'all' ? ids : [s])) modes[id] = m; }
    res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ modes, hits: hits.slice(-60) }));
  }
  const id = u.pathname.replace(/^\//, '').replace(/\.xml$/, '');
  if (!BODY[id]) { res.statusCode = 404; return res.end('no'); }
  const mode = modes[id] || 'ok'; hits.push({ t: Date.now(), id, mode, inm: req.headers['if-none-match'] || null, ua: req.headers['user-agent'] });
  if (mode === '500') { res.statusCode = 503; return res.end('down'); }
  if (mode === 'garbage') { res.setHeader('Content-Type', 'application/xml'); return res.end('<rss><channel><item><title>깨진'); }
  if (mode === 'doctype') { res.setHeader('Content-Type', 'application/xml'); return res.end(`<?xml version="1.0"?><!DOCTYPE rss [<!ENTITY xxe SYSTEM "file:///C:/Windows/win.ini">]><rss version="2.0"><channel><item><title>&xxe;</title><link>https://www.yna.co.kr/x</link></item></channel></rss>`); }
  if (mode === 'offhost') { res.statusCode = 302; res.setHeader('Location', 'https://evil.example/feed.xml'); return res.end(); }
  if (mode === 'slow') await new Promise((r) => setTimeout(r, 8000));
  const body = rss(id); const etag = '"qa-' + id + '"';
  if (mode === 'notmodified' || req.headers['if-none-match'] === etag) { res.statusCode = 304; return res.end(); }
  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8'); res.setHeader('ETag', etag); res.end(body);
}).listen(PORT, '127.0.0.1', () => console.log('mock rss on ' + PORT));
