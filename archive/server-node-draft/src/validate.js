'use strict';
const { bad } = require('./http');

const TYPES = ['story', 'bug', 'task'];
const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['높음', '중간', '낮음'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const str = (v, field, { min = 0, max, trim = true } = {}) => {
  if (typeof v !== 'string') throw bad(`${field}: 문자열이어야 해요.`, { field });
  const s = trim ? v.trim() : v;
  if (s.length < min) throw bad(min === 1 ? `${field}: 비워둘 수 없어요.` : `${field}: ${min}자 이상이어야 해요.`, { field });
  if (s.length > max) throw bad(`${field}: ${max}자 이하여야 해요.`, { field });
  return s;
};
const oneOf = (v, list, field) => { if (!list.includes(v)) throw bad(`${field}: ${list.join(', ')} 중 하나여야 해요.`, { field }); return v; };
const body = (req) => { if (!isObj(req.body)) throw bad('JSON 객체를 보내주세요.'); return req.body; };
const noExtra = (b, allowed) => { for (const k of Object.keys(b)) if (!allowed.includes(k)) throw bad(`${k}: 알 수 없는 필드예요.`, { field: k }); };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const email = (v) => { const s = str(v, 'email', { min: 3, max: 254 }).toLowerCase(); if (!EMAIL_RE.test(s)) throw bad('email: 형식이 올바르지 않아요.', { field: 'email' }); return s; };
const password = (v) => str(v, 'password', { min: 8, max: 128, trim: false });

function issueFields(b, { partial }) {
  noExtra(b, ['title', 'type', 'status', 'priority', 'assignee', 'sprint', 'desc']);
  const o = {};
  const has = (k) => b[k] !== undefined;
  if (!partial && !has('title')) throw bad('title: 필수예요.', { field: 'title' });
  if (has('title')) o.title = str(b.title, 'title', { min: 1, max: 200 });
  if (has('type')) o.type = oneOf(b.type, TYPES, 'type');
  if (has('status')) o.status = oneOf(b.status, STATUSES, 'status');
  if (has('priority')) o.priority = oneOf(b.priority, PRIORITIES, 'priority');
  if (has('assignee')) o.assignee = str(b.assignee, 'assignee', { min: 1, max: 40 });
  if (has('sprint')) o.sprint = b.sprint === null ? null : (/^[A-Za-z0-9._-]{1,20}$/.test(b.sprint) ? b.sprint : (() => { throw bad('sprint: null 또는 영숫자 20자 이하여야 해요.', { field: 'sprint' }); })());
  if (has('desc')) o.desc = str(b.desc, 'desc', { max: 5000, trim: false });
  if (partial && !Object.keys(o).length) throw bad('바꿀 필드가 없어요.');
  return o;
}

const KEY_RE = /^[A-Z][A-Z0-9]{1,4}$/;
function projectFields(b, { partial }) {
  noExtra(b, partial ? ['name', 'short', 'profile'] : ['key', 'name', 'short', 'profile']);
  const o = {};
  const has = (k) => b[k] !== undefined;
  if (!partial) { if (!has('key')) throw bad('key: 필수예요.', { field: 'key' }); if (typeof b.key !== 'string' || !KEY_RE.test(b.key)) throw bad('key: 영문 대문자·숫자 2~5자(대문자로 시작)여야 해요.', { field: 'key' }); o.key = b.key; }
  if (!partial && !has('name')) throw bad('name: 필수예요.', { field: 'name' });
  if (has('name')) o.name = str(b.name, 'name', { min: 1, max: 100 });
  if (has('short')) o.short = str(b.short, 'short', { max: 40 });
  if (has('profile')) {
    if (!isObj(b.profile)) throw bad('profile: 객체여야 해요.', { field: 'profile' });
    if (JSON.stringify(b.profile).length > 20000) throw bad('profile: 너무 커요(20KB 이하).', { field: 'profile' });
    o.profile = b.profile;
  }
  if (partial && !Object.keys(o).length) throw bad('바꿀 필드가 없어요.');
  return o;
}

module.exports = { body, email, password, str, noExtra, issueFields, projectFields, STATUSES };
