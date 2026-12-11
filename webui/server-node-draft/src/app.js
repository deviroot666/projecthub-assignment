'use strict';
const path = require('node:path');
const express = require('express');
const { tx } = require('./db');
const { ApiError, bad, notFound, sendError, wrap, limiter } = require('./http');
const V = require('./validate');
const A = require('./auth');
const seed = require('./seed-data.json');

function createApp({ db, secureCookie = false, corsOrigins = [], serveIndex = true, rateLimits = {} } = {}) {
  const app = express();
  app.disable('x-powered-by');
  const lim = {
    login: limiter({ max: 5, windowMs: 15 * 60e3, ...rateLimits.login }),       // 이메일별 실패 횟수
    loginIp: limiter({ max: 30, windowMs: 15 * 60e3, ...rateLimits.loginIp }),  // IP별 실패 횟수
    signup: limiter({ max: 10, windowMs: 60 * 60e3, ...rateLimits.signup }),    // IP별 가입 시도
    forgot: limiter({ max: 5, windowMs: 60 * 60e3, ...rateLimits.forgot }),     // IP별
  };
  setInterval(() => Object.values(lim).forEach((l) => l.sweep()), 60e3).unref();

  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    next();
  });

  // CORS: 기본은 같은 출처만. CORS_ORIGINS 에 적은 출처만 쿠키 포함 허용.
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && corsOrigins.includes(origin)) {
      res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE', Vary: 'Origin' });
      if (req.method === 'OPTIONS') return res.status(204).end();
    }
    next();
  });
  // 변경 요청은 Origin 이 있으면 같은 출처이거나 허용 목록이어야 한다 (CSRF 이중 방어; 쿠키는 SameSite=Lax)
  app.use((req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const o = req.headers.origin;
    if (o && o !== `http://${req.headers.host}` && !corsOrigins.includes(o)) return next(new ApiError(403, 'forbidden_origin', '허용되지 않은 출처예요.'));
    next();
  });

  app.use(express.json({ limit: '64kb' }));
  app.use(A.sessionMiddleware(db));

  if (serveIndex) app.get('/', (_req, res) => res.sendFile(path.resolve(__dirname, '..', '..', 'index.html')));

  const api = express.Router();
  app.use('/api', api);
  api.get('/health', (_req, res) => res.json({ status: 'ok' }));

  /* ───────── 인증 ───────── */
  const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name });

  function seedUser(userId) {
    const p = db.prepare('INSERT INTO projects (user_id, key, name, short, profile) VALUES (?,?,?,?,?)')
      .run(userId, seed.project.key, seed.project.name, seed.project.short, JSON.stringify(seed.project.profile));
    const ins = db.prepare('INSERT INTO issues (project_id, num, title, type, status, priority, assignee, sprint, desc, position) VALUES (?,?,?,?,?,?,?,?,?,?)');
    seed.issues.forEach((i, idx) => ins.run(p.lastInsertRowid, i.num, i.title, i.type, i.status, i.priority, i.assignee, i.sprint, i.desc, idx));
  }

  api.post('/auth/signup', wrap(async (req, res) => {
    lim.signup.check(req.ip); lim.signup.hit(req.ip);
    const b = V.body(req); V.noExtra(b, ['email', 'password', 'name']);
    const email = V.email(b.email), pw = V.password(b.password), name = V.str(b.name ?? email.split('@')[0], 'name', { min: 1, max: 40 });
    const hash = await A.hashPassword(pw);
    let user;
    try {
      user = tx(db, () => {
        const r = db.prepare('INSERT INTO users (email, name, pw_hash) VALUES (?,?,?)').run(email, name, hash);
        seedUser(r.lastInsertRowid);
        return { id: Number(r.lastInsertRowid), email, name };
      });
    } catch (e) {
      if (/UNIQUE/.test(String(e.message))) throw new ApiError(409, 'email_taken', '이미 가입된 이메일이에요.');
      throw e;
    }
    A.setCookie(res, A.createSession(db, user.id), secureCookie);
    res.status(201).json({ user });
  }));

  api.post('/auth/login', wrap(async (req, res) => {
    const b = V.body(req); V.noExtra(b, ['email', 'password']);
    const email = V.email(b.email); const pw = V.str(b.password, 'password', { min: 1, max: 128, trim: false });
    lim.loginIp.check(req.ip); lim.login.check(email);
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    let ok = false;
    if (row) ok = await A.verifyPassword(pw, row.pw_hash); else await A.dummyVerify(pw);
    if (!ok) { lim.login.hit(email); lim.loginIp.hit(req.ip); throw new ApiError(401, 'invalid_credentials', '이메일 또는 비밀번호가 맞지 않아요.'); }
    lim.login.clear(email);
    if (req.sessionToken) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(A.sha(req.sessionToken)); // 세션 고정 방지
    A.setCookie(res, A.createSession(db, row.id), secureCookie);
    res.json({ user: publicUser(row) });
  }));

  api.post('/auth/logout', wrap((req, res) => {
    if (req.sessionToken) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(A.sha(req.sessionToken));
    A.clearCookie(res, secureCookie);
    res.json({ ok: true });
  }));

  api.get('/auth/me', A.requireUser, (req, res) => res.json({ user: req.user }));

  // 메일은 보내지 않는다. 계정이 있든 없든 같은 응답.
  api.post('/auth/forgot', wrap((req, res) => {
    lim.forgot.check(req.ip); lim.forgot.hit(req.ip);
    const b = V.body(req); V.noExtra(b, ['email']); V.email(b.email);
    res.json({ ok: true, message: '가입된 이메일이라면 재설정 안내를 보냈어요. (데모: 실제 메일은 발송하지 않아요.)' });
  }));

  /* ───────── 프로젝트 ───────── */
  api.use('/projects', A.requireUser);
  const projOut = (p) => ({ id: p.id, key: p.key, name: p.name, short: p.short, profile: JSON.parse(p.profile), createdAt: p.created_at });
  const getProject = (req) => {
    const id = Number(req.params.pid);
    const p = Number.isInteger(id) ? db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(id, req.user.id) : null;
    if (!p) throw notFound('프로젝트를 찾을 수 없어요.');   // 남의 프로젝트도 같은 404
    return p;
  };

  api.get('/projects', (req, res) => {
    res.json({ projects: db.prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY id').all(req.user.id).map(projOut) });
  });
  api.post('/projects', wrap((req, res) => {
    const f = V.projectFields(V.body(req), { partial: false });
    try {
      const r = db.prepare('INSERT INTO projects (user_id, key, name, short, profile) VALUES (?,?,?,?,?)')
        .run(req.user.id, f.key, f.name, f.short ?? '', JSON.stringify(f.profile ?? {}));
      res.status(201).json({ project: projOut(db.prepare('SELECT * FROM projects WHERE id = ?').get(r.lastInsertRowid)) });
    } catch (e) {
      if (/UNIQUE/.test(String(e.message))) throw new ApiError(409, 'key_taken', '이미 쓰는 프로젝트 키예요.');
      throw e;
    }
  }));
  api.get('/projects/:pid', wrap((req, res) => res.json({ project: projOut(getProject(req)) })));
  api.patch('/projects/:pid', wrap((req, res) => {
    const p = getProject(req); const f = V.projectFields(V.body(req), { partial: true });
    db.prepare('UPDATE projects SET name = ?, short = ?, profile = ? WHERE id = ?')
      .run(f.name ?? p.name, f.short ?? p.short, f.profile ? JSON.stringify(f.profile) : p.profile, p.id);
    res.json({ project: projOut(db.prepare('SELECT * FROM projects WHERE id = ?').get(p.id)) });
  }));
  api.delete('/projects/:pid', wrap((req, res) => {
    const p = getProject(req); db.prepare('DELETE FROM projects WHERE id = ?').run(p.id); res.json({ ok: true });
  }));

  /* ───────── 이슈 ───────── */
  const issueOut = (key, i) => ({ id: `${key}-${i.num}`, title: i.title, type: i.type, status: i.status, priority: i.priority, assignee: i.assignee, sprint: i.sprint, desc: i.desc, createdAt: i.created_at, updatedAt: i.updated_at });
  const getIssue = (req, p) => {
    const m = /^([A-Z][A-Z0-9]*)-(\d{1,9})$/.exec(req.params.iid);
    const i = m && m[1] === p.key ? db.prepare('SELECT * FROM issues WHERE project_id = ? AND num = ?').get(p.id, Number(m[2])) : null;
    if (!i) throw notFound('이슈를 찾을 수 없어요.');
    return i;
  };

  api.get('/projects/:pid/issues', wrap((req, res) => {
    const p = getProject(req);
    let sql = 'SELECT * FROM issues WHERE project_id = ?'; const args = [p.id];
    if (req.query.status !== undefined) { sql += ' AND status = ?'; args.push(V.str(req.query.status, 'status', { max: 10 })); }
    res.json({ issues: db.prepare(sql + ' ORDER BY position').all(...args).map((i) => issueOut(p.key, i)) });
  }));
  api.post('/projects/:pid/issues', wrap((req, res) => {
    const p = getProject(req); const f = V.issueFields(V.body(req), { partial: false });
    const row = tx(db, () => {
      const { n, pos } = db.prepare('SELECT COALESCE(MAX(num),0)+1 AS n, COALESCE(MAX(position),-1)+1 AS pos FROM issues WHERE project_id = ?').get(p.id);
      db.prepare('INSERT INTO issues (project_id, num, title, type, status, priority, assignee, sprint, desc, position) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(p.id, n, f.title, f.type ?? 'task', f.status ?? 'todo', f.priority ?? '중간', f.assignee ?? '미지정', f.sprint ?? null, f.desc ?? '', pos);
      return db.prepare('SELECT * FROM issues WHERE project_id = ? AND num = ?').get(p.id, n);
    });
    res.status(201).json({ issue: issueOut(p.key, row) });
  }));
  api.get('/projects/:pid/issues/:iid', wrap((req, res) => { const p = getProject(req); res.json({ issue: issueOut(p.key, getIssue(req, p)) }); }));
  const COLS = { title: 'title', type: 'type', status: 'status', priority: 'priority', assignee: 'assignee', sprint: 'sprint', desc: 'desc' };
  const update = (req, res, fields) => {
    const p = getProject(req); const i = getIssue(req, p);
    const keys = Object.keys(fields);
    db.prepare(`UPDATE issues SET ${keys.map((k) => `${COLS[k]} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => fields[k]), i.id);
    res.json({ issue: issueOut(p.key, db.prepare('SELECT * FROM issues WHERE id = ?').get(i.id)) });
  };
  api.patch('/projects/:pid/issues/:iid', wrap((req, res) => update(req, res, V.issueFields(V.body(req), { partial: true }))));
  // 칸반 이동: 상태만 바꾼다
  api.post('/projects/:pid/issues/:iid/move', wrap((req, res) => {
    const b = V.body(req); V.noExtra(b, ['status']);
    if (b.status === undefined) throw bad('status: 필수예요.', { field: 'status' });
    update(req, res, V.issueFields({ status: b.status }, { partial: true }));
  }));
  api.delete('/projects/:pid/issues/:iid', wrap((req, res) => {
    const p = getProject(req); const i = getIssue(req, p);
    db.prepare('DELETE FROM issues WHERE id = ?').run(i.id); res.json({ ok: true });
  }));

  /* ───────── 오류 처리 ───────── */
  api.use((_req, _res, next) => next(notFound('없는 API 경로예요.')));
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') err = bad('JSON 형식이 올바르지 않아요.');
    else if (err.type === 'entity.too.large') err = new ApiError(413, 'payload_too_large', '요청이 너무 커요.');
    if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
    sendError(res, err);
  });
  return app;
}

module.exports = { createApp };
