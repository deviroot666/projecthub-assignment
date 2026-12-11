'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const { ApiError } = require('./http');

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const COOKIE = 'sid';
const SESSION_MS = 7 * 24 * 3600 * 1000;

async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(pw, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${h.toString('base64')}`;
}
async function verifyPassword(pw, stored) {
  const [alg, N, r, p, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hash, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p });
  return crypto.timingSafeEqual(got, expected);
}
// 없는 계정에도 같은 시간이 걸리도록 쓰는 더미 해시(타이밍으로 계정 존재 확인 방지)
let dummy;
async function dummyVerify(pw) { dummy ??= await hashPassword('dummy-password'); await verifyPassword(pw, dummy); }

const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');

function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(sha(token), userId, Date.now() + SESSION_MS);
  return token;
}
function parseCookies(h) {
  const out = {};
  for (const part of String(h || '').split(';')) { const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return out;
}
function setCookie(res, token, secure) {
  res.append('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure ? '; Secure' : ''}`);
}
function clearCookie(res, secure) {
  res.append('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`);
}

function sessionMiddleware(db) {
  const find = db.prepare('SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?');
  return (req, _res, next) => {
    const tok = parseCookies(req.headers.cookie)[COOKIE];
    req.sessionToken = tok;
    req.user = tok ? find.get(sha(tok), Date.now()) || null : null;
    next();
  };
}
const requireUser = (req, _res, next) => (req.user ? next() : next(new ApiError(401, 'unauthorized', '로그인이 필요해요.')));

module.exports = { hashPassword, verifyPassword, dummyVerify, createSession, sha, setCookie, clearCookie, sessionMiddleware, requireUser };
