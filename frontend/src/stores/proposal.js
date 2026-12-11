import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, errText, HUB_HDR } from '../api.js';
import { PRIORITIES, TYPES, normProject, sess } from '../data/project.js';
import { hm, useChatStore } from './chat.js';
import { useIssueStore } from './issues.js';
import { useProjectStore } from './project.js';

/* ───────── 프로젝트 제안 (서버 모드: POST /api/proposals/generate, 데모 모드: 목업 PROPOSALS) ───────── */
const PROP_TIMEOUT_MS = 100000; // 서버 전체 제한(90초)보다 길게
export const PROJ_KEY_RE = /^[A-Z][A-Z0-9]{1,4}$/;
const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
// 서버 응답은 화면에 쓰기 전에 모양·길이를 맞춘다. 앞의 3개만. 모든 글은 React 텍스트로만 그린다.
function normProposals(d) {
  const ts = Date.now().toString(36);
  return (Array.isArray(d.proposals) ? d.proposals : []).slice(0, 3).filter((p) => p && typeof p === 'object').map((p, i) => {
    const issues = (Array.isArray(p.issues) ? p.issues : []).slice(0, 10).filter((x) => x && typeof x === 'object').map((x) => ({
      title: clip(x.title, 80).trim(), type: Object.hasOwn(TYPES, x.type) ? x.type : 'task', priority: PRIORITIES.includes(x.priority) ? x.priority : '중간', desc: clip(x.desc, 200),
    })).filter((x) => x.title);
    return {
      uid: `pr${ts}${i}`, name: clip(p.name, 40).trim(), key: clip(p.key, 5), keyFixed: p.keyFixed === true, goal: clip(p.goal, 300), why: clip(p.why, 200),
      evidence: (Array.isArray(p.evidence) ? p.evidence : []).slice(0, 5).filter((x) => x && typeof x === 'object').map((x) => ({ nid: clip(x.nid, 80), newsId: clip(x.newsId, 16), cid: clip(x.cid, 16), title: clip(x.title, 300), src: clip(x.src, 40), url: clip(x.url, 2000) })).filter((x) => x.title),
      issues, total: issues.length,
      edit: null, // { err:{field,msg}|null, nonce }
      st: 'idle', // idle | creating | partial | done
      done: 0, pid: null, failed: [], createErr: '',
    };
  }).filter((p) => p.name && p.issues.length);
}
// 오류 → 화면 문구. kind: failed | limit | busy | nonews | off
function propErr(e) {
  const d = e.details || {};
  const ra = parseInt(e.retryAfter, 10);
  const sec = Number.isFinite(ra) && ra > 0 ? ra : Number.isFinite(d.retryAfterSec) ? d.retryAfterSec : 0;
  const at = Number.isFinite(d.resetAt) ? d.resetAt * 1000 : sec ? Date.now() + Math.min(sec, 86400) * 1000 : 0;
  const when = at ? `${hm(at)}에 다시 받을 수 있어요.` : '잠시 뒤에 다시 받을 수 있어요.';
  const c = e.code;
  if (e.status === 409 && c === 'no_news') return { kind: 'nonews', title: '제안할 뉴스가 아직 없어요.', body: '뉴스가 모인 뒤에 다시 시도해 주세요.' };
  if (e.status === 429 || c === 'rate_limited') {
    const kind = d.kind;
    if (kind === 'busy' || d.scope === 'global' || (!kind && sec > 0 && sec < 3600)) return { kind: 'busy', title: '이전 요청이 끝난 뒤에 다시 눌러주세요.', body: '제안은 한 번에 하나씩만 만들 수 있어요. 끝나면 이 화면에 나와요.' };
    return { kind: 'limit', until: at, title: '오늘 받을 수 있는 제안 횟수(5회)를 다 썼어요', body: `${when} 지금은 뉴스 화면과 기획 도우미는 그대로 쓸 수 있어요.` };
  }
  if (c === 'llm_quota_exhausted') return { kind: 'limit', until: at, title: '지금은 AI 사용을 잠시 쉬어요', body: `사용 한도에 가까워 잠시 멈췄어요. ${at ? `${hm(at)}에 다시 쓸 수 있어요.` : '잠시 뒤에 다시 시도해주세요.'}` };
  if (c === 'llm_unavailable') return { kind: 'off', title: '지금은 AI를 쓸 수 없어요', body: '서버에서 AI 사용이 꺼져 있거나 연결할 수 없어요. 서버에서 켠 뒤에 다시 시도해주세요.' };
  if (c === 'llm_bad_output' || e.status === 502) return { kind: 'failed', title: '제안을 만들지 못했어요', body: 'AI의 답이 약속한 형식과 달라서 쓰지 않았어요. 다시 시도하면 될 때가 많아요.' };
  if (c === 'llm_timeout' || e.status === 504 || c === 'timeout') return { kind: 'failed', title: '제안을 만들지 못했어요', body: '응답이 너무 오래 걸렸어요. 다시 시도하면 될 때가 많아요.' };
  if (c === 'network' || e.status === 0) return { kind: 'failed', title: '제안을 만들지 못했어요', body: '서버에 연결하지 못했어요. 네트워크를 확인하고 다시 시도해주세요.' };
  return { kind: 'failed', title: '제안을 만들지 못했어요', body: clip(e.message, 200) || '잠시 뒤에 다시 시도해주세요.' };
}

let propCtl = null, propSlow = 0, createCtl = null;
const PROP_INIT = { phase: 'idle', err: null, items: [], at: 0, slow: false, creating: false, note: '' };
export const useProposalStore = create((set, get) => ({
  ...PROP_INIT,
  reset: () => { propCtl?.abort(); createCtl?.abort(); clearTimeout(propSlow); propCtl = createCtl = null; set({ ...PROP_INIT }); },
  _item: (uid, patch) => set((s) => ({ items: s.items.map((x) => (x.uid === uid ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)) })),
  _say: (note) => { set({ note }); setTimeout(() => { if (get().note === note) set({ note: '' }); }, 3500); },
  abortCreate: () => { createCtl?.abort(); },
  generate: async () => {
    if (get().phase === 'loading' || get().creating) return;
    const ep = sess.n, ctl = new AbortController();
    propCtl = ctl;
    set({ phase: 'loading', err: null, slow: false });
    clearTimeout(propSlow);
    propSlow = setTimeout(() => { if (ep === sess.n) set({ slow: true }); }, 20000);
    const timer = setTimeout(() => ctl.abort(), PROP_TIMEOUT_MS);
    try {
      const d = await api('POST', '/proposals/generate', {}, { signal: ctl.signal });
      if (ep !== sess.n) return;
      const items = normProposals(d);
      set({ items, phase: items.length ? 'ready' : 'empty', at: Date.now(), err: null });
    } catch (e) {
      if (ep !== sess.n) return;
      const pe = propErr(e);
      if (pe.kind === 'off') useChatStore.setState({ avail: { state: 'off', resetAt: 0 } });
      set({ phase: 'failed', err: pe });
    } finally { clearTimeout(timer); clearTimeout(propSlow); if (propCtl === ctl) propCtl = null; if (ep === sess.n) set({ slow: false }); }
  },
  // 이름·키 검사. 오류면 {field,msg}. 같은 키가 이미 프로젝트로 있으면 서버에 묻기 전에 막는다
  check: (name, key) => {
    const n = name.trim();
    if (n.length < 1 || n.length > 40) return { field: 'name', msg: `이름은 1~40자로 적어주세요. (지금 ${n.length}자)` };
    if (!PROJ_KEY_RE.test(key)) return { field: 'key', msg: '키는 영문 대문자로 시작하는 2~5자(숫자 가능)로 적어주세요. (예: CWI)' };
    if (Object.values(useProjectStore.getState().projects).some((p) => p.key === key)) return { field: 'key', msg: '이미 쓰는 키예요. 다른 키를 입력해주세요.' };
    return null;
  },
  openEdit: (uid) => get()._item(uid, { edit: { err: null, nonce: 0 } }),
  closeEdit: (uid) => get()._item(uid, { edit: null }),
  saveEdit: (uid, name, key) => {
    const bad = get().check(name, key);
    if (bad) return bad;
    get()._item(uid, { name: name.trim(), key, keyFixed: false, edit: null });
    get()._say('이름과 키를 저장했어요');
    return null;
  },
  // POST /api/proposals/created (204 응답이라 api()를 쓰지 않는다). 실패는 무시한다.
  _markCreated: (evidence) => {
    const ids = [...new Set(evidence.map((e) => e.newsId).filter((x) => x))].slice(0, 5);
    if (!ids.length) return;
    fetch('/api/proposals/created', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...HUB_HDR }, body: JSON.stringify({ newsIds: ids }) }).catch(() => {});
  },
  ignore: (uid) => set((s) => ({ items: s.items.filter((x) => x.uid !== uid) })),
  // [이 제안으로 프로젝트 만들기]: 기존 API(프로젝트 → 이슈 한 건씩 순차)만 쓴다. 서버에 승인 API는 없다.
  create: async (uid) => {
    const it = get().items.find((x) => x.uid === uid);
    if (!it || get().creating || it.st !== 'idle' || it.edit) return;
    const bad = get().check(it.name, it.key);
    if (bad) return get()._item(uid, (x) => ({ edit: { err: bad, nonce: (x.edit?.nonce ?? 0) + 1 } }));
    const ep = sess.n, ctl = new AbortController();
    createCtl = ctl;
    set({ creating: true });
    get()._item(uid, { st: 'creating', done: 0, createErr: '' });
    let pid;
    try {
      const { project } = await api('POST', '/projects', {
        key: it.key, name: it.name, short: it.name,
        profile: { goals: [it.goal], background: it.why, greeting: `안녕하세요! "${it.name}" 프로젝트 기획 도우미예요. 백로그와 보드를 보면서 추가하거나 뺄 이슈를 같이 정리해요.` },
      }, { signal: ctl.signal });
      if (ep !== sess.n) return;
      pid = String(project.id);
      useProjectStore.setState((s) => ({ projects: { ...s.projects, [pid]: normProject(project) } }));
      useIssueStore.getState().seed(pid, []);
      get()._item(uid, { pid });
      get()._markCreated(it.evidence); // 이미 만든 묶음은 다음 제안에서 뒤로 보낸다(실패해도 화면 흐름엔 영향 없음)
    } catch (e) {
      if (ep !== sess.n) return;
      set({ creating: false });
      if (ctl.signal.aborted) return get()._item(uid, { st: 'idle' }); // 화면을 떠남
      if (e.status === 409 && e.code === 'key_taken') return get()._item(uid, (x) => ({ st: 'idle', edit: { err: { field: 'key', msg: '이미 쓰는 키예요. 다른 키를 입력해주세요.' }, nonce: (x.edit?.nonce ?? 0) + 1 } }));
      if (e.status === 400 && e.details?.field) return get()._item(uid, (x) => ({ st: 'idle', edit: { err: { field: e.details.field === 'name' ? 'name' : 'key', msg: clip(e.message, 120) }, nonce: (x.edit?.nonce ?? 0) + 1 } }));
      return get()._item(uid, { st: 'idle', createErr: `프로젝트를 만들지 못했어요. ${errText(e)}` });
    }
    await get()._sendIssues(uid, ep, ctl, pid, it.issues);
  },
  retryFailed: async (uid) => {
    const it = get().items.find((x) => x.uid === uid);
    if (!it || get().creating || it.st !== 'partial' || !it.pid) return;
    const ep = sess.n, ctl = new AbortController();
    createCtl = ctl;
    set({ creating: true });
    get()._item(uid, { st: 'creating' });
    await get()._sendIssues(uid, ep, ctl, it.pid, it.failed);
  },
  _sendIssues: async (uid, ep, ctl, pid, list) => {
    const failed = [];
    let ok = get().items.find((x) => x.uid === uid)?.done ?? 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (ctl.signal.aborted) { failed.push(...list.slice(i)); break; }
      try {
        const { issue } = await api('POST', `/projects/${pid}/issues`, { title: it.title, type: it.type, status: 'todo', priority: it.priority, desc: it.desc }, { signal: ctl.signal });
        if (ep !== sess.n) return;
        useIssueStore.getState()._edit((l) => [...l, issue], pid);
        get()._item(uid, { done: ++ok });
      } catch (e) {
        if (ep !== sess.n) return; // 401 등으로 세션이 끝났다
        failed.push(it);
        if (ctl.signal.aborted || e.status === 429) { failed.push(...list.slice(i + 1)); break; } // 한도·이탈이면 나머지는 다시 만들기로 남긴다
      }
    }
    if (ep !== sess.n) return;
    get()._item(uid, { st: failed.length ? 'partial' : 'done', failed });
    set({ creating: false });
  },
  open: (uid) => { const it = get().items.find((x) => x.uid === uid); if (it?.pid) useProjectStore.getState().switchTo(it.pid); },
}));
