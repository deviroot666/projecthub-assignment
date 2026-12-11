// frontend/src/ 의 데이터 블록을 그대로 꺼내 data.json 으로 저장한다 (화면 데이터의 단일 출처 = frontend/src/App.jsx)
const fs = require('fs');
// App.jsx 를 파일로 나눈 뒤(F-12): 원래 줄 순서대로 파일을 이어 붙이고 import 줄과 export 글자를 지워 예전 한 파일과 같은 글로 만든다
const ORDER = ['data/nav.js', 'api.js', 'store.js', 'data/project.js', 'stores/project.js', 'stores/issues.js', 'stores/chat.js', 'stores/news.js', 'stores/proposal.js',
  'components/auth.jsx', 'components/layout.jsx', 'components/ui.jsx', 'pages/project.jsx', 'pages/issues.jsx', 'pages/docs.jsx', 'data/news.js', 'pages/news.jsx',
  'data/proposals.js', 'pages/proposals.jsx', 'stores/pipe.js', 'pages/design.jsx', 'components/proposal-cards.jsx', 'stores/dev.js', 'pages/dev.jsx',
  'pages/proposals-demo.jsx', 'pages/prototype.jsx', 'pages/index.jsx', 'components/chat.jsx', 'App.jsx'];
const src = ORDER.map((f) => '\n' + fs.readFileSync(__dirname + '/../../../frontend/src/' + f, 'utf8').replace(/^import .*$/gm, '').replace(/^export (default )?/gm, '')).join('\n');
const seg = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('marker not found: ' + from + ' / ' + to);
  return src.slice(a, b);
};
const code = [
  'const create = () => ({}); const location = { protocol: "file:" };', // NAV_WORKSPACE~useNavStore 구간에 zustand 스토어·API 클라이언트 정의가 끼어 있어 create 를 비우고 location 을 흉내낸다
  seg('\nconst NAV_WORKSPACE', '\nconst useNavStore'),
  seg('\nconst STATUSES', '\nconst useProjectStore'),
  seg('\nconst NEWS_DATE', '\nfunction NewsPage'),
  seg('\nconst PROPOSALS', '\nconst LEVEL_TONE'),
  seg('\nconst CHECKS', '\nfunction PrototypePage'),
  seg('\nconst PHASES', '\nfunction Badge'),
].join('\n');
const fn = new Function(code + `
  return { NAV_WORKSPACE, NAV_PROJECT, STATUSES, TYPES, CAMP, CAMP_ISSUES, buildProject, buildIssues,
           NEWS_DATE, NEWS_HUB, NEWS, CAT_TONE, KEYWORDS, PROPOSALS, CHECKS, GRADES, OVERRIDES, evaluate, PHASES };`);
const d = fn();
const projects = {};
const issues = {};
projects[d.CAMP.id] = d.CAMP; issues[d.CAMP.id] = d.CAMP_ISSUES;
for (const p of d.PROPOSALS) if (p.id !== d.CAMP.id) { projects[p.id] = d.buildProject(p); issues[p.id] = d.buildIssues(p); }
// 점검 시안 예시 상태: 저지대 + 호우주의보 (점수 5 = 주의 → O1로 위험 상향)
const sample = { low: 1, rain: 1 };
const out = {
  NAV_WORKSPACE: d.NAV_WORKSPACE, NAV_PROJECT: d.NAV_PROJECT, STATUSES: d.STATUSES, TYPES: d.TYPES,
  NEWS_DATE: d.NEWS_DATE, NEWS_HUB: d.NEWS_HUB, NEWS: d.NEWS, CAT_TONE: d.CAT_TONE, KEYWORDS: d.KEYWORDS, PROPOSALS: d.PROPOSALS,
  CHECKS: d.CHECKS, GRADES: d.GRADES, OVERRIDES: d.OVERRIDES.map(({ id, floor, text, reason, causes }) => ({ id, floor, text, reason, causes })),
  PHASES: d.PHASES, projects, issues, sample, sampleResult: d.evaluate(sample),
  sampleOverrides: d.OVERRIDES.filter((o) => o.when(sample)).map((o) => o.id),
};
fs.writeFileSync(__dirname + '/data.json', JSON.stringify(out, null, 2));
console.log('projects:', Object.keys(projects).join(','), '| news:', d.NEWS.length, '| sample:', JSON.stringify(out.sampleResult));
