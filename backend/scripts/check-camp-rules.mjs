// 규칙 v0.2 일치 검사: App.jsx(읽기만)의 CHECKS/GRADES/OVERRIDES 와 서버의 camp-rules.json 이 같은지 본다.
// 사용: node scripts/check-camp-rules.mjs [--grades]   (--grades: 4096가지 조합의 기대 등급을 한 줄로 출력, 자바 시험이 씀)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, '../../frontend/src/pages/prototype.jsx'), 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '');
const seg = (from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('marker not found: ' + from);
  return src.slice(a, b);
};
// 같은 방식: design/extract.js (CHECKS ~ PrototypePage 구간만 꺼내 실행)
const ui = new Function(seg('\nconst CHECKS', '\nconst DISCLAIMER') + '\nreturn { CHECKS, GRADES, OVERRIDES, evaluate };')();
const rules = JSON.parse(fs.readFileSync(path.join(here, '../src/main/resources/camp-rules.json'), 'utf8'));
const errs = [];
const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) errs.push(`${what}: App.jsx=${JSON.stringify(a)} 서버=${JSON.stringify(b)}`); };
eq(ui.CHECKS.map((c) => [c.id, c.w]), rules.checks.map((c) => [c.id, c.w]), 'CHECKS(id,가중치,순서)');
eq(ui.GRADES.map((g) => [g.name, g.min]), rules.grades.map((g) => [g.name, g.min]), 'GRADES');
eq(ui.OVERRIDES.map((o) => [o.id, o.floor, o.causes, o.reason]), rules.overrides.map((o) => [o.id, o.floor, o.causes, o.reason]), 'OVERRIDES(id,floor,causes,reason)');
// 서버 규칙(JSON)을 해석하는 평가기와 App.jsx 의 evaluate 를 4096가지 조합 전부에서 비교
const ids = ui.CHECKS.map((c) => c.id);
const wmap = Object.fromEntries(rules.checks.map((c) => [c.id, c.w]));
function server(c) {
  const score = rules.checks.reduce((a, x) => a + (c[x.id] ? x.w : 0), 0);
  let idx = 0; rules.grades.forEach((g, i) => { if (score >= g.min) idx = i; });
  const hit = rules.overrides.filter((o) => o.all.every((anyOf) => anyOf.some((k) => c[k])));
  const fin = Math.max(idx, ...hit.map((o) => o.floor));
  return { score, grade: fin, ov: hit.map((o) => o.id), unverified: hit.some((o) => o.unverifiedUnless && !c[o.unverifiedUnless]) };
}
const out = [];
for (let m = 0; m < (1 << ids.length); m++) {
  const c = {}; ids.forEach((id, i) => { c[id] = !!(m & (1 << i)); });
  const u = ui.evaluate(c), s = server(c);
  const uo = u.overrides.map((o) => o.id);
  if (u.score !== s.score || u.grade !== s.grade || JSON.stringify(uo) !== JSON.stringify(s.ov) || u.unverified !== s.unverified)
    errs.push(`조합 ${m}: App.jsx=${JSON.stringify([u.score, u.grade, uo, u.unverified])} 서버=${JSON.stringify([s.score, s.grade, s.ov, s.unverified])}`);
  out.push(`${u.grade}${u.unverified ? 'u' : ''}`);
}
if (process.argv.includes('--grades')) { console.log(ids.join(',')); console.log(out.join(' ')); process.exit(errs.length ? 1 : 0); }
if (errs.length) { console.error('규칙 불일치 ' + errs.length + '건\n' + errs.slice(0, 20).join('\n')); process.exit(1); }
console.log(`규칙 일치: CHECKS ${ids.length}개, GRADES ${rules.grades.length}개, OVERRIDES ${rules.overrides.length}개, 조합 ${1 << ids.length}가지 전부 같음 (version ${rules.version})`);
