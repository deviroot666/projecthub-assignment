'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { openDb } = require('../src/db');
const { createApp } = require('../src/app');

let server, base, db;
before(async () => {
  db = openDb(':memory:');
  const app = createApp({ db, rateLimits: { login: { max: 3 }, signup: { max: 50 } } });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

// 쿠키를 들고 다니는 작은 클라이언트
function client() {
  let cookie = '';
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const sc = res.headers.getSetCookie();
    if (sc.length) { const c = sc[sc.length - 1].split(';')[0]; cookie = c.endsWith('=') ? '' : c; }
    const text = await res.text();
    return { status: res.status, headers: res.headers, setCookie: sc, json: text ? JSON.parse(text) : null };
  };
  return { call, get: (p) => call('GET', p), post: (p, b = {}) => call('POST', p, b), patch: (p, b) => call('PATCH', p, b), del: (p) => call('DELETE', p), get cookie() { return cookie; } };
}
const PW = 'correct-horse-1';

test('가입 → 쿠키 속성 → me → 시드 → 이슈 추가 → 이동 → 수정 → 삭제 → 로그아웃', async () => {
  const c = client();
  const s = await c.post('/api/auth/signup', { email: 'A@Example.com', password: PW, name: '에이' });
  assert.equal(s.status, 201);
  assert.equal(s.json.user.email, 'a@example.com');
  assert.ok(!JSON.stringify(s.json).includes('hash'));
  const sc = s.setCookie[0];
  assert.match(sc, /HttpOnly/); assert.match(sc, /SameSite=Lax/);

  assert.equal((await c.get('/api/auth/me')).json.user.name, '에이');

  const projects = (await c.get('/api/projects')).json.projects;
  assert.equal(projects.length, 1);
  const p = projects[0];
  assert.equal(p.key, 'PRJ'); assert.equal(p.profile.requirements.length, 7);
  const issues = (await c.get(`/api/projects/${p.id}/issues`)).json.issues;
  assert.equal(issues.length, 11);
  assert.deepEqual(issues.map((i) => i.id).slice(-3), ['PRJ-10', 'PRJ-11', 'PRJ-9']);
  assert.equal(issues[0].status, 'done');

  const add = await c.post(`/api/projects/${p.id}/issues`, { title: '  새 이슈  ', sprint: 'S1' });
  assert.equal(add.status, 201);
  assert.equal(add.json.issue.id, 'PRJ-12'); assert.equal(add.json.issue.title, '새 이슈'); assert.equal(add.json.issue.status, 'todo');

  const mv = await c.post(`/api/projects/${p.id}/issues/PRJ-12/move`, { status: 'doing' });
  assert.equal(mv.json.issue.status, 'doing');
  const ed = await c.patch(`/api/projects/${p.id}/issues/PRJ-12`, { priority: '높음', desc: '설명' });
  assert.equal(ed.json.issue.priority, '높음'); assert.equal(ed.json.issue.desc, '설명');
  assert.equal((await c.get(`/api/projects/${p.id}/issues?status=doing`)).json.issues.length, 4);

  assert.equal((await c.del(`/api/projects/${p.id}/issues/PRJ-12`)).status, 200);
  assert.equal((await c.get(`/api/projects/${p.id}/issues/PRJ-12`)).status, 404);
  // 삭제 후 번호는 재사용되지 않는 게 아니라 MAX+1 (참고: 마지막 번호를 지우면 재사용)
  const lo = await c.post('/api/auth/logout');
  assert.equal(lo.status, 200);
  assert.equal((await c.get('/api/auth/me')).status, 401);
  assert.equal((await c.get('/api/projects')).status, 401);
});

test('로그인: 성공, 틀린 비밀번호와 없는 계정은 같은 응답', async () => {
  const c = client();
  await c.post('/api/auth/signup', { email: 'login@example.com', password: PW });
  const out = client();
  const ok = await out.post('/api/auth/login', { email: 'login@example.com', password: PW });
  assert.equal(ok.status, 200);
  const wrongPw = await client().post('/api/auth/login', { email: 'login@example.com', password: 'nope-nope-1' });
  const noUser = await client().post('/api/auth/login', { email: 'ghost@example.com', password: 'nope-nope-1' });
  assert.equal(wrongPw.status, 401); assert.equal(noUser.status, 401);
  assert.deepEqual(wrongPw.json, noUser.json);
});

test('로그인 시도 횟수 제한 (이메일별 3회 실패 → 429)', async () => {
  await client().post('/api/auth/signup', { email: 'rl@example.com', password: PW });
  const c = client(); const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await c.post('/api/auth/login', { email: 'rl@example.com', password: 'bad-bad-bad' })).status);
  assert.deepEqual(codes, [401, 401, 401, 429, 429]);
  // 한도에 걸리면 맞는 비밀번호도 잠시 거부
  const r = await c.post('/api/auth/login', { email: 'rl@example.com', password: PW });
  assert.equal(r.status, 429); assert.ok(r.headers.get('retry-after'));
});

test('비밀번호 찾기: 계정 유무와 상관없이 같은 응답', async () => {
  await client().post('/api/auth/signup', { email: 'fp@example.com', password: PW });
  const a = await client().post('/api/auth/forgot', { email: 'fp@example.com' });
  const b = await client().post('/api/auth/forgot', { email: 'nobody@example.com' });
  assert.equal(a.status, 200); assert.deepEqual(a.json, b.json);
  assert.equal((await client().post('/api/auth/forgot', { email: 'bad' })).status, 400);
});

test('잘못된 입력은 400 + 통일된 오류 형식', async () => {
  const c = client();
  const cases = [
    ['/api/auth/signup', { email: 'x', password: PW }],
    ['/api/auth/signup', { email: 'v@example.com', password: 'short' }],
    ['/api/auth/signup', { email: 'v@example.com', password: PW, admin: true }],
    ['/api/auth/signup', [1, 2]],
    ['/api/auth/login', { email: 'v@example.com' }],
  ];
  for (const [path, body] of cases) {
    const r = await c.post(path, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(typeof r.json.error.code, 'string'); assert.equal(typeof r.json.error.message, 'string');
  }
  const bad = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400); assert.equal((await bad.json()).error.code, 'validation_error');

  await c.post('/api/auth/signup', { email: 'val@example.com', password: PW });
  const pid = (await c.get('/api/projects')).json.projects[0].id;
  const iss = `/api/projects/${pid}/issues`;
  for (const b of [{}, { title: '   ' }, { title: 'x'.repeat(201) }, { title: 'ok', status: 'weird' }, { title: 'ok', priority: 'high' }, { title: 'ok', sprint: 'a b' }, { title: 'ok', extra: 1 }, { title: 5 }]) {
    assert.equal((await c.post(iss, b)).status, 400, JSON.stringify(b));
  }
  assert.equal((await c.patch(`${iss}/PRJ-1`, {})).status, 400);
  assert.equal((await c.post(`${iss}/PRJ-1/move`, { status: 'nope' })).status, 400);
  assert.equal((await c.get(`${iss}/NOPE-1`)).status, 404);
  assert.equal((await c.get('/api/projects/abc')).status, 404);
  assert.equal((await c.get('/api/nothing')).status, 404);
  assert.equal((await c.post('/api/auth/signup', { email: 'val@example.com', password: PW })).status, 409);
});

test('남의 데이터 접근은 404로 거부 (읽기·수정·이동·삭제)', async () => {
  const a = client(), b = client();
  await a.post('/api/auth/signup', { email: 'own-a@example.com', password: PW });
  await b.post('/api/auth/signup', { email: 'own-b@example.com', password: PW });
  const pa = (await a.get('/api/projects')).json.projects[0];
  const pb = (await b.get('/api/projects')).json.projects[0];
  assert.notEqual(pa.id, pb.id);
  const base_ = `/api/projects/${pa.id}`;
  assert.equal((await b.get(base_)).status, 404);
  assert.equal((await b.get(`${base_}/issues`)).status, 404);
  assert.equal((await b.post(`${base_}/issues`, { title: 'x' })).status, 404);
  assert.equal((await b.patch(`${base_}/issues/PRJ-1`, { title: 'hack' })).status, 404);
  assert.equal((await b.post(`${base_}/issues/PRJ-1/move`, { status: 'done' })).status, 404);
  assert.equal((await b.del(`${base_}/issues/PRJ-1`)).status, 404);
  assert.equal((await b.patch(base_, { name: 'hack' })).status, 404);
  assert.equal((await b.del(base_)).status, 404);
  // A 의 데이터는 그대로
  const after_ = (await a.get(`${base_}/issues/PRJ-1`)).json.issue;
  assert.equal(after_.title, '요구사항 1차 확정'); assert.equal(after_.status, 'done');
  // B 의 이슈 변경이 A 에게 보이지 않는다
  await b.post(`/api/projects/${pb.id}/issues`, { title: 'B 전용' });
  assert.equal((await a.get(`${base_}/issues`)).json.issues.length, 11);
});

test('프로젝트 생성·키 중복·수정·삭제', async () => {
  const c = client(); await c.post('/api/auth/signup', { email: 'pj@example.com', password: PW });
  assert.equal((await c.post('/api/projects', { key: 'PRJ', name: '중복' })).status, 409);
  assert.equal((await c.post('/api/projects', { key: 'bad', name: 'x' })).status, 400);
  const n = await c.post('/api/projects', { key: 'NEW', name: '새 프로젝트', profile: { goals: ['a'] } });
  assert.equal(n.status, 201);
  const id = n.json.project.id;
  assert.equal((await c.post(`/api/projects/${id}/issues`, { title: '첫 이슈' })).json.issue.id, 'NEW-1');
  assert.equal((await c.patch(`/api/projects/${id}`, { name: '이름 변경' })).json.project.name, '이름 변경');
  assert.equal((await c.del(`/api/projects/${id}`)).status, 200);
  assert.equal((await c.get(`/api/projects/${id}`)).status, 404);
});

test('보안 동작: 다른 Origin 거부, 비밀번호 해시 저장, 세션 토큰 해시 저장', async () => {
  const c = client();
  const r = await c.call('POST', '/api/auth/login', { email: 'a@example.com', password: PW }, { Origin: 'http://evil.example' });
  assert.equal(r.status, 403);
  await c.post('/api/auth/signup', { email: 'sec@example.com', password: PW });
  const row = db.prepare('SELECT pw_hash FROM users WHERE email = ?').get('sec@example.com');
  assert.match(row.pw_hash, /^scrypt\$/); assert.ok(!row.pw_hash.includes(PW));
  const token = c.cookie.split('=')[1];
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sessions WHERE token_hash = ?').get(token).n, 0);
  assert.ok(!(await c.get('/api/auth/me')).headers.get('x-powered-by'));
});
