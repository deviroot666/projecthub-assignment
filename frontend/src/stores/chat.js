import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, HUB_HDR } from '../api.js';
import { PRIORITIES, STATUSES, TYPES, sess } from '../data/project.js';
import { isDemo, useAuthStore } from '../store.js';
import { useIssueStore } from './issues.js';
import { curPid, useProjectStore } from './project.js';

/* ───────── 채팅 (서버 모드: SSE 프록시 /api/projects/:pid/chat, 데모 모드: 목업) ───────── */
export const CHAT_MAX = 2000;
const CHAT_SAFETY_MS = 120000; // 서버(llm_timeout 90초)가 먼저 답하는 게 정상. 최후 안전망
export const CHAT_EMERGENCY = '위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.';
export const CHAT_NOTICE = '입력한 내용은 외부 AI 서비스로 전송돼요. 개인정보는 입력하지 마세요.';
const chatCtl = {}; // 프로젝트별 AbortController (화면 상태가 아니라 여기에 둔다)
const chatWhy = {}; // abort 이유: 'stop'(사용자) | 'quiet'(프로젝트 전환·초기화) | 'timeout'
let chatSeq = 100;
export const CHAT_ISSUE_CAP = 30; // 서버가 기획 도우미 컨텍스트에 넣는 이슈 상한(그 밖 이슈의 수정·삭제 제안은 서버가 폐기, security LR-3)
export const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const trunc = (s, n) => (typeof s === 'string' ? s.slice(0, n) : '');

// 오류 → 화면 문구(§4). 서버가 준 message는 쓰지 않는다. 시각은 서버 값(Retry-After·resetAt)으로만 계산한다.
function chatErr(status, code, details, retryAfter, msgLen) {
  const ra = parseInt(retryAfter, 10);
  const sec = Number.isFinite(ra) && ra > 0 ? ra : Number.isFinite(details?.retryAfterSec) ? details.retryAfterSec : 0;
  const resetMs = Number.isFinite(details?.resetAt) ? details.resetAt * 1000 : sec ? Date.now() + sec * 1000 : 0;
  const lockUntil = sec ? Date.now() + Math.min(sec, 3600) * 1000 : 0;
  const generic = { title: '지금 응답을 만들 수 없어요', body: '서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요.', btns: ['retry'] };
  if (code === 'network' || status === 0) return { title: '응답을 받지 못했어요', body: '네트워크 연결을 확인해주세요. 보낸 메시지는 그대로 있어요.', btns: ['retry', 'edit'] };
  if (code === 'llm_timeout') return { title: '응답이 너무 오래 걸려요', body: '질문을 짧게 줄이거나 다시 시도해보세요.', btns: ['retry', 'edit'] };
  if (code === 'llm_bad_output') return { ...generic, body: '답변을 정리하지 못했어요. 다시 시도해주세요.' };
  if (code === 'llm_busy') return { title: '지금 다른 요청을 처리 중이에요', body: '잠시 후 다시 시도해주세요.', btns: ['retry'], lockUntil };
  if (code === 'llm_quota_exhausted') return { title: '지금은 AI 사용을 잠시 쉬어요', body: `사용 한도에 가까워 잠시 멈췄어요. ${resetMs ? `${hm(resetMs)}에 다시 쓸 수 있어요.` : '잠시 뒤에 다시 시도해주세요.'}`, btns: ['ok'], noRetry: true };
  if (code === 'rate_limited') {
    const kind = details?.kind;
    if (kind === 'busy' || details?.scope === 'global') return { title: '지금 다른 요청을 처리 중이에요', body: '잠시 후 다시 시도해주세요.', btns: ['retry'], lockUntil };
    if (kind === 'day' || (!kind && sec >= 3600)) return { title: '오늘 쓸 수 있는 횟수를 다 썼어요', body: `${resetMs ? `${hm(resetMs)}에 다시 쓸 수 있어요.` : '잠시 뒤에 다시 쓸 수 있어요.'} 그때까지 대화 내용은 그대로예요.`, btns: ['ok'], noRetry: true };
    return { title: '요청이 너무 많아요', body: `${sec ? `${Math.max(1, Math.ceil(sec / 60))}분` : '잠시'} 뒤에 다시 시도해주세요.`, btns: ['retry'], lockUntil };
  }
  if (code === 'validation_error') {
    if (details?.field === 'message') return { title: '메시지가 너무 길어요', body: `${CHAT_MAX}자 이하로 줄여주세요${msgLen ? `(현재 ${msgLen}자)` : ''}.`, btns: ['edit'] };
    return { title: '메시지를 보낼 수 없어요', body: '메시지 내용을 확인하고 다시 시도해주세요.', btns: ['edit'] };
  }
  if (code === 'not_found') return { title: '이 프로젝트를 찾을 수 없어요', body: '프로젝트 목록에서 다시 선택해주세요.', btns: ['ok'], noRetry: true };
  return generic;
}

// 스트리밍 중 `<<<`(제안 블록 시작)부터는 그리지 않는다. 아직 완성 안 된 `<`·`<<` 꼬리도 임시로 가린다.
function hideActions(s) {
  if (typeof s !== 'string') return '';
  const i = s.indexOf('<<<');
  if (i >= 0) return s.slice(0, i).replace(/\s+$/, '');
  return s.replace(/<{1,2}$/, '');
}
// 서버가 done.actions 로 준 제안을 카드로. 대상(target)은 서버가 보드에서 읽은 값이라 그것만 믿고, 모델이 쓴 글은 reason(평문)뿐이다.
const ISSUE_ID_RE = /^[A-Z][A-Z0-9]{1,4}-[0-9]{1,6}$/;
const EDIT_FIELDS = ['title', 'type', 'priority', 'desc'];
function normActions(list, pid, mid) {
  if (!Array.isArray(list)) return [];
  const out = []; let dels = 0;
  for (const a of list.slice(0, 5)) {
    if (!a || typeof a !== 'object') continue;
    const c = { id: `${mid}-${out.length}`, projectId: pid, op: a.op, st: 'wait', reason: trunc(typeof a.reason === 'string' ? a.reason : '', 120).trim() };
    if (a.op === 'add_issue') {
      const title = trunc(a.title, 80).trim();
      if (!title) continue;
      Object.assign(c, { title, type: Object.hasOwn(TYPES, a.type) ? a.type : 'task', priority: PRIORITIES.includes(a.priority) ? a.priority : '중간', desc: trunc(a.desc, 500) });
    } else if (a.op === 'update_issue' || a.op === 'move_issue' || a.op === 'remove_issue') {
      const t = a.target;
      if (typeof a.id !== 'string' || !ISSUE_ID_RE.test(a.id) || !t || typeof t !== 'object' || t.id !== a.id) continue; // 대상 없는 제안은 버린다
      c.iid = a.id;
      c.target = { id: a.id, title: trunc(t.title, 120), status: t.status, priority: t.priority, type: t.type };
      if (a.op === 'update_issue') {
        const f = {};
        for (const k of EDIT_FIELDS) {
          const v = a.fields?.[k];
          if (v === undefined) continue;
          if (k === 'type' ? !Object.hasOwn(TYPES, v) : k === 'priority' ? !PRIORITIES.includes(v) : typeof v !== 'string' || (k === 'title' && !v.trim())) continue;
          f[k] = k === 'title' ? trunc(v, 80) : k === 'desc' ? trunc(v, 500) : v;
        }
        if (!Object.keys(f).length) continue;
        c.fields = f;
        if (f.desc !== undefined) c.target.desc = typeof t.desc === 'string' ? t.desc : undefined;
      } else if (a.op === 'move_issue') {
        if (!STATUSES.some((s) => s.id === a.status)) continue;
        c.status = a.status;
      } else { if (++dels > 2) continue; }
    } else continue;
    out.push(c);
  }
  return out;
}

const greetingText = (proj) => (proj?.name ? `안녕하세요! "${proj.name}" 기획을 도와드릴게요. 요구사항, 백로그, 보드 중 무엇부터 정리할까요?` : '안녕하세요! 프로젝트를 선택하면 그 프로젝트의 기획을 같이 정리해 드릴게요.');
const greetingMsg = (pid) => ({ id: 1, role: 'agent', greeting: true, text: greetingText(useProjectStore.getState().projects[pid]) });
export const useChatStore = create((set, get) => ({
  byProject: {},
  draft: { text: '', n: 0 }, // 다른 화면이 입력창에 채워 넣는 문장(자동 전송 안 함). n 이 바뀔 때마다 입력창에 반영
  pendingAssessment: null, // "이 판정에 대해 물어보기"로 채운 질문에 붙일 점검 스냅샷({checked:[…]})
  focusN: 0, // 입력창으로 포커스만 옮기라는 요청(질문 문장은 건드리지 않는다)
  setDraft: (text, assessment = null) => set((st) => ({ draft: { text, n: st.draft.n + 1 }, pendingAssessment: assessment ? { ...assessment, stale: false } : null })),
  // 같은 점검 스냅샷으로 연속 누르면 새로 채우지 않고 입력창 포커스만 옮긴다(낭비 방지, check-explain-spec §6)
  askCheck: (text, a) => {
    const p = get().pendingAssessment;
    if (p && !p.stale && p.checked.join() === a.checked.join()) return set((st) => ({ focusN: st.focusN + 1 }));
    get().setDraft(text, a);
  },
  // 점검 체크가 바뀌면 보관 중인 스냅샷에 "이전 점검 기준" 표시를 붙인다(보낼 값은 누른 시점 그대로)
  markStale: (ids) => { const p = get().pendingAssessment; if (p && !p.stale && p.checked.join() !== ids.join()) set({ pendingAssessment: { ...p, stale: true } }); },
  clearAssessment: () => set({ pendingAssessment: null }),
  status: {}, // 프로젝트별 { [pid]: 'waiting' | 'streaming' }  (없으면 idle)
  queuedSend: {}, // 응답 중에 누른 전송 1개를 보관 { [pid]: text }
  queuedAs: {}, // 보관한 전송에 붙은 점검 스냅샷 { [pid]: assessment }
  errRun: {}, // 연속 실패 횟수
  avail: { state: 'checking', resetAt: 0 }, // checking | on | off | neterr
  noticeOk: false, // 첫 사용 고지를 닫았는지(메모리에만)
  announce: '',
  epoch: 0, // reset 시 증가 — 로그아웃 전에 예약된 응답이 새 세션에 끼어들지 않게 한다
  reset: () => {
    get().abortAll('quiet');
    set((s) => ({ byProject: {}, status: {}, queuedSend: {}, queuedAs: {}, errRun: {}, pendingAssessment: null, avail: { state: 'checking', resetAt: 0 }, noticeOk: false, announce: '', draft: { text: '', n: 0 }, epoch: s.epoch + 1 }));
  },
  closeNotice: () => set({ noticeOk: true }),
  abortAll: (why) => { Object.keys(chatCtl).forEach((pid) => { chatWhy[pid] = why; chatCtl[pid].abort(); }); },
  stop: (pid) => { if (chatCtl[pid]) { chatWhy[pid] = 'stop'; chatCtl[pid].abort(); } },
  checkStatus: async () => {
    if (isDemo()) return;
    const ep = get().epoch;
    try {
      const d = await api('GET', '/chat/status');
      if (ep !== get().epoch) return;
      set({ avail: { state: d.available === true ? 'on' : 'off', resetAt: Number.isFinite(d.resetAt) ? d.resetAt * 1000 : 0 } });
    } catch (e) {
      if (ep !== get().epoch) return;
      set({ avail: { state: e.status === 0 ? 'neterr' : e.status === 404 ? 'on' : 'off', resetAt: 0 } });
    }
  },
  _msgs: (pid) => get().byProject[pid] ?? [greetingMsg(pid)],
  _put: (pid, fn) => set((s) => ({ byProject: { ...s.byProject, [pid]: fn(s.byProject[pid] ?? [greetingMsg(pid)]) } })),
  // 오류·중지·거절·데모·인사말은 빼고, 답이 확정된(done) 질문·답 쌍만 최대 10개
  // onlyCheck(점검 설명)이면 점검 설명 쌍만 최대 4개(기획 도우미 대화는 보내지 않는다)
  _history: (pid, onlyCheck = false) => {
    const out = [], m = get()._msgs(pid);
    for (let i = 0; i < m.length - 1; i++) {
      const u = m[i], a = m[i + 1];
      if (u.role === 'user' && a.role === 'agent' && a.phase === 'done' && !a.kind && !a.refusal && (!onlyCheck || a.check)) { out.push({ role: 'user', text: trunc(u.text, CHAT_MAX) }, { role: 'agent', text: trunc(a.text, CHAT_MAX) }); i++; }
    }
    return out.slice(onlyCheck ? -8 : -10);
  },
  // 전송이 수락되면 true, 응답 중이라 1개 보관되면 'queued', 아니면 false
  send: (text, opts = {}) => {
    const t = text.trim();
    const pid = curPid();
    if (!t || t.length > CHAT_MAX) return false;
    const st = get();
    // 점검 설명(assessment)은 사용자 메시지에 보관해, 오류 뒤 다시 시도·수정해도 점검 모드를 잃지 않게 한다(security C-9)
    const as = opts.as !== undefined ? opts.as : st.pendingAssessment;
    if (st.status[pid]) {
      if (opts.resend || st.queuedSend[pid]) return false;
      set((s) => ({ queuedSend: { ...s.queuedSend, [pid]: t }, queuedAs: { ...s.queuedAs, [pid]: as } }));
      return 'queued';
    }
    const epoch = st.epoch;
    const uid = ++chatSeq;
    if (isDemo()) { // 데모: 서버로 아무것도 보내지 않는다
      get()._put(pid, (m) => [...m, { id: uid, role: 'user', text: t }]);
      set((s) => ({ status: { ...s.status, [pid]: 'waiting' } }));
      setTimeout(() => {
        if (get().epoch !== epoch) return;
        get()._put(pid, (m) => [...m, { id: uid + 1, role: 'agent', kind: 'demo', phase: 'done', text: `"${t}" 에 대해 정리해볼게요.` }]);
        set((s) => ({ status: { ...s.status, [pid]: null } }));
      }, 700);
      return true;
    }
    if (st.avail.state === 'off') return false;
    if (!opts.noPush) get()._put(pid, (m) => [...m, { id: uid, role: 'user', text: t, ...(as ? { as } : {}) }]);
    if (opts.as === undefined) set({ pendingAssessment: null });
    get()._run(pid, t, epoch, as);
    return true;
  },
  _run: async (pid, t, epoch, as = null) => {
    const aid = ++chatSeq;
    const ctl = new AbortController();
    chatCtl[pid] = ctl; chatWhy[pid] = '';
    const body = { mode: as ? 'camp-safety' : 'planner', message: t, history: get()._history(pid, !!as), assessment: as ? { rules_version: 'v0.2', checked: as.checked } : null };
    get()._put(pid, (m) => [...m, { id: aid, role: 'agent', phase: 'waiting', text: '', t0: Date.now(), ...(as ? { check: { grade: as.grade, score: as.score } } : {}) }]);
    set((s) => ({ status: { ...s.status, [pid]: 'waiting' } }));
    const live = () => get().epoch === epoch;
    const upd = (patch) => { if (live()) get()._put(pid, (m) => m.map((x) => (x.id === aid ? { ...x, ...patch } : x))); };
    const safety = setTimeout(() => { chatWhy[pid] = 'timeout'; ctl.abort(); }, CHAT_SAFETY_MS);
    let ok = false, acc = '', raf = 0, streamed = false;
    const fail = (e) => { // 지금까지 받은 텍스트는 남기고 오류 영역을 붙인다
      const run = (get().errRun[pid] ?? 0) + 1;
      set((s) => ({ errRun: { ...s.errRun, [pid]: run } }));
      upd({ phase: 'error', kind: 'error', ...(e.text ? { text: e.text } : {}), err: { ...e, run } });
      if (e.code === 'llm_unavailable') set({ avail: { state: 'off', resetAt: 0 } });
    };
    const finish = (d) => {
      if (raf) cancelAnimationFrame(raf);
      ok = true;
      const text = trunc(typeof d.text === 'string' ? d.text : hideActions(acc), 4000);
      // 제안 카드는 done 에서만 만든다(스트리밍 도중엔 없음). 거절·응급이면 카드 없음. 카드는 이 프로젝트(pid)에 묶는다.
      const cards = d.refusal === true || d.emergency === true ? [] : normActions(d.actions, pid, aid);
      upd({ phase: 'done', text, footer: typeof d.footer === 'string' ? trunc(d.footer, 600) : '', truncated: d.truncated === true, emergency: d.emergency === true, refusal: d.refusal === true, ...(cards.length ? { cards } : {}) });
      set((s) => ({ errRun: { ...s.errRun, [pid]: 0 }, announce: cards.length ? `응답이 끝났어요. 제안 ${cards.length}개가 있어요` : '응답이 끝났어요' }));
      setTimeout(() => { if (get().announce) set({ announce: '' }); }, 2500);
    };
    try {
      let res;
      try {
        res = await fetch(`/api/projects/${encodeURIComponent(pid)}/chat`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...HUB_HDR }, body: JSON.stringify(body), signal: ctl.signal });
      } catch (e) { if (e?.name === 'AbortError') throw e; if (live()) fail({ ...chatErr(0, 'network'), code: 'network' }); return; }
      if (!live()) return;
      if (res.status !== 200) {
        let data = null; try { data = await res.json(); } catch { /* JSON 아님 */ }
        if (res.status === 401) { useAuthStore.getState().sessionEnded(); return; }
        const code = data?.error?.code || '';
        fail({ ...chatErr(res.status, code, data?.error?.details, res.headers.get('Retry-After'), t.length), code });
        return;
      }
      const ct = res.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        const d = (await res.json())?.message;
        if (live()) finish(d && typeof d === 'object' ? d : { text: '' });
        return;
      }
      streamed = true;
      const reader = res.body.getReader(), dec = new TextDecoder('utf-8');
      let buf = '', bad = 0, end = false;
      const flush = () => { raf = 0; upd({ phase: 'streaming', text: hideActions(acc) }); set((s) => ({ status: { ...s.status, [pid]: 'streaming' } })); };
      const onEvent = (raw) => {
        let ev = 'message'; const data = [];
        for (const line of raw.split(/\r?\n/)) {
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('event:')) ev = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        let d; try { d = JSON.parse(data.join('\n')); bad = 0; } catch { bad++; if (bad >= 3) { end = true; fail({ ...chatErr(500, 'internal_error'), code: 'internal_error' }); } return; }
        if (!d || typeof d !== 'object') return;
        if (ev === 'queued') { if (Number.isFinite(d.position)) upd({ phase: 'queued', position: d.position }); }
        else if (ev === 'meta') upd({ phase: 'waiting', position: 0 });
        else if (ev === 'delta') { if (typeof d.text === 'string') { acc += d.text; if (acc.length > 20000) acc = acc.slice(0, 20000); if (!raf) raf = requestAnimationFrame(flush); } }
        else if (ev === 'done') { end = true; finish(d); }
        else if (ev === 'error') { end = true; const er = d.error || {}; fail({ ...chatErr(500, er.code || '', er.details, null, t.length), code: er.code || '' }); }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!live()) { reader.cancel(); return; }
        buf += dec.decode(value, { stream: true });
        if (buf.length > 1048576) { reader.cancel(); fail({ ...chatErr(500, 'internal_error'), code: 'internal_error' }); return; }
        let m;
        while (!end && (m = /\r?\n\r?\n/.exec(buf))) { const raw = buf.slice(0, m.index); buf = buf.slice(m.index + m[0].length); onEvent(raw); }
        if (end) { reader.cancel(); break; }
      }
      if (!end && live()) { if (raf) cancelAnimationFrame(raf); fail({ title: '응답이 중간에 끊겼어요', body: '네트워크 연결을 확인하고 다시 시도해주세요.', btns: ['retry'], code: 'cut', text: hideActions(acc) }); }
    } catch (e) {
      if (!live()) return;
      const why = chatWhy[pid];
      if (why === 'timeout') fail({ ...chatErr(500, 'llm_timeout'), code: 'llm_timeout' });
      else if (why === 'stop') upd({ phase: 'done', kind: 'stopped', text: hideActions(acc) });
      else if (why === 'quiet') get()._put(pid, (m) => m.filter((x) => x.id !== aid || x.text || acc).map((x) => (x.id === aid ? { ...x, phase: 'done', kind: 'stopped', quiet: true, text: hideActions(acc) } : x)));
      else if (streamed) { if (raf) cancelAnimationFrame(raf); fail({ title: '응답이 중간에 끊겼어요', body: '네트워크 연결을 확인하고 다시 시도해주세요.', btns: ['retry'], code: 'cut', text: hideActions(acc) }); }
      else fail({ ...chatErr(0, 'network'), code: 'network' });
    } finally {
      clearTimeout(safety); if (raf) cancelAnimationFrame(raf);
      if (chatCtl[pid] === ctl) delete chatCtl[pid];
      if (get().epoch === epoch) {
        set((s) => ({ status: { ...s.status, [pid]: null } }));
        const q = get().queuedSend[pid];
        if (q) {
          const qa = get().queuedAs[pid] ?? null;
          set((s) => ({ queuedSend: { ...s.queuedSend, [pid]: '' }, queuedAs: { ...s.queuedAs, [pid]: null } }));
          if (ok) setTimeout(() => { if (get().epoch === epoch && curPid() === pid) get().send(q, { as: qa }); }, 0);
          else get().setDraft(q, qa); // 오류·중지면 입력창으로 되돌린다
        }
      }
    }
  },
  // 오류 말풍선 버튼
  retry: (pid, id) => {
    const m = get()._msgs(pid), i = m.findIndex((x) => x.id === id);
    const u = m[i - 1];
    if (!u || u.role !== 'user') return;
    get()._put(pid, (l) => l.filter((x) => x.id !== id));
    get().send(u.text, { noPush: true, as: u.as ?? null });
  },
  editFailed: (pid, id) => {
    const m = get()._msgs(pid), i = m.findIndex((x) => x.id === id);
    const u = m[i - 1];
    get()._put(pid, (l) => l.filter((x) => x.id !== id && x.id !== u?.id));
    if (u) get().setDraft(u.text, u.as ?? null);
  },
  dismiss: (pid, id) => get()._put(pid, (l) => l.filter((x) => x.id !== id)),

  /* ── 기획 도우미 제안 카드 (agent/frontend-proposal-spec.md §2) ── */
  applyBusy: false, // 카드 하나를 적용하는 동안 다른 카드의 적용도 막는다(순차 처리)
  cardNote: '', // 모두 적용 결과 요약(낭독용)
  _card: (pid, mid, cid, patch) => get()._put(pid, (l) => l.map((m) => (m.id !== mid || !m.cards ? m : { ...m, cards: m.cards.map((c) => (c.id === cid ? { ...c, ...(typeof patch === 'function' ? patch(c) : patch) } : c)) }))),
  // 프로젝트를 바꾸면 대기 중이던 카드는 모두 닫는다(P6)
  expireCards: () => set((s) => {
    let changed = false;
    const byProject = {};
    for (const [k, l] of Object.entries(s.byProject)) {
      byProject[k] = l.map((m) => (!m.cards?.some((c) => ['wait', 'confirm', 'fail'].includes(c.st)) ? m : (changed = true, { ...m, cards: m.cards.map((c) => (['wait', 'confirm', 'fail'].includes(c.st) ? { ...c, st: 'expired' } : c)) })));
    }
    return changed ? { byProject } : {};
  }),
  cardAsk: (c) => { // "다시 물어보기": 입력창에 질문만 채운다(자동 전송 안 함)
    const t = c.target?.title ? `${c.iid} "${trunc(c.target.title, 40)}"` : c.iid;
    get().setDraft(`${t} 이슈가 그 사이 바뀌었어요. 지금 상태 기준으로 다시 제안해줘.`);
  },
  cardIgnore: (pid, mid, c) => { get()._card(pid, mid, c.id, { st: 'ignored' }); focusNextCard(mid, c.id); },
  cardAskDelete: (pid, mid, c) => { get()._card(pid, mid, c.id, { st: 'confirm', msg: '' }); },
  cardCancelDelete: (pid, mid, c) => { get()._card(pid, mid, c.id, { st: 'wait' }); setTimeout(() => document.querySelector(`[data-card-del="${c.id}"]`)?.focus(), 0); },
  // 적용 한 건. 반환: 'ok' | 'fail' | 'stale' | 'wrong' | 'ended'
  _applyOne: async (pid, mid, c, { silent = false } = {}) => {
    const ep = get().epoch, sp = sess.n;
    const live = () => get().epoch === ep && sess.n === sp;
    const set1 = (patch) => { if (live()) get()._card(pid, mid, c.id, patch); };
    if (curPid() !== c.projectId || pid !== c.projectId) { set1({ st: 'wrong' }); return 'wrong'; }
    // 첫 await 전에 동기로 잠가서(보류 중인 수정 저장을 기다리는 동안 같은 카드를 또 눌러도) 중복 적용이 없게 한다
    set({ applyBusy: true });
    set1({ st: 'busy', msg: '' });
    const release = () => { if (live()) set({ applyBusy: false }); };
    try { await useIssueStore.getState().flushAll(); } catch { /* 저장 실패는 아래 비교에서 걸러진다 */ }
    // 삭제는 되돌릴 수 없어서, 비교 직전에 서버에서 이슈 목록을 다시 읽어 화면 목록을 새로 맞춘다(다른 곳에서 바뀐 것도 잡는다).
    // 다시 읽지 못하면 삭제하지 않는다.
    if (c.op === 'remove_issue') {
      try {
        const { issues } = await api('GET', `/projects/${pid}/issues`);
        if (live() && Array.isArray(issues)) useIssueStore.getState().seed(pid, issues);
      } catch (e) {
        if (!live()) return 'ended';
        set1({ st: 'fail', msg: e.status === 0 ? '서버에 연결할 수 없어요.' : e.status >= 500 ? '서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해주세요.' : e.message });
        release(); return 'fail';
      }
    }
    // 화면이 직접 비교한다(이슈 API엔 버전이 없다): 대상이 없거나 스냅샷과 다르면 적용하지 않는다
    if (c.op !== 'add_issue') {
      const cur = (useIssueStore.getState().byProject[pid] ?? []).find((i) => i.id === c.iid);
      const keys = c.op === 'update_issue' ? Object.keys(c.fields) : c.op === 'move_issue' ? ['status'] : ['title', 'status', 'priority', 'type'];
      const diff = !cur ? 'missing' : keys.find((k) => c.target[k] !== undefined && c.target[k] !== cur[k]);
      if (diff) { set1({ st: 'stale', now: diff === 'missing' ? null : { field: diff, value: cur[diff] } }); release(); return 'stale'; }
    }
    const base = `/projects/${pid}/issues`;
    try {
      let msg = '';
      if (c.op === 'add_issue') {
        const { issue } = await api('POST', base, { title: c.title, type: c.type, status: 'todo', priority: c.priority, desc: c.desc });
        if (live() && issue?.id) { useIssueStore.getState()._edit((l) => [...l, issue], pid); msg = `${issue.id}를 만들었어요`; }
      } else if (c.op === 'update_issue') {
        await api('PATCH', `${base}/${c.iid}`, c.fields);
        if (live()) useIssueStore.getState()._edit((l) => l.map((i) => (i.id === c.iid ? { ...i, ...c.fields } : i)), pid);
      } else if (c.op === 'move_issue') {
        await api('POST', `${base}/${c.iid}/move`, { status: c.status });
        if (live()) useIssueStore.getState()._edit((l) => l.map((i) => (i.id === c.iid ? { ...i, status: c.status } : i)), pid);
      } else {
        await api('DELETE', `${base}/${c.iid}`);
        if (live()) { useIssueStore.getState()._edit((l) => l.filter((i) => i.id !== c.iid), pid); if (useIssueStore.getState().selectedId === c.iid) useIssueStore.setState({ selectedId: null }); }
      }
      set1({ st: 'ok', msg });
      return 'ok';
    } catch (e) {
      if (!live()) return 'ended'; // 401 등으로 세션이 끝났다
      if (e.status === 403 || e.status === 404) { set1({ st: 'stale', now: null }); return 'stale'; } // 소유권·없음은 구분해 알리지 않는다
      set1({ st: 'fail', msg: e.status === 0 ? '서버에 연결할 수 없어요.' : e.status >= 500 ? '서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해주세요.' : e.message });
      return 'fail';
    } finally { if (live()) set({ applyBusy: false }); }
  },
  cardApply: async (pid, mid, c) => {
    if (get().applyBusy) return;
    const r = await get()._applyOne(pid, mid, c);
    if (r === 'ok') focusNextCard(mid, c.id);
    else if (r === 'fail') setTimeout(() => document.querySelector(`[data-card-retry="${c.id}"]`)?.focus(), 0);
  },
  cardConfirmDelete: async (pid, mid, c) => {
    if (get().applyBusy) return;
    const r = await get()._applyOne(pid, mid, c); // 확인 직전에 같은 선행 검사를 한 번 더 한다
    if (r === 'ok') focusNextCard(mid, c.id);
    else if (r === 'fail') setTimeout(() => document.querySelector(`[data-card-retry="${c.id}"]`)?.focus(), 0);
  },
  // 추가·수정·이동만. 삭제는 항상 개별. 하나가 실패해도 나머지는 계속한다
  cardApplyAll: async (pid, mid) => {
    if (get().applyBusy) return;
    const list = (get()._msgs(pid).find((m) => m.id === mid)?.cards ?? []).filter((c) => c.st === 'wait' && c.op !== 'remove_issue');
    let ok = 0, bad = 0;
    set({ applyBusy: true });
    for (const c of list) { const r = await get()._applyOne(pid, mid, c); if (r === 'ended') return; if (r === 'ok') ok++; else bad++; set({ applyBusy: true }); }
    set({ applyBusy: false });
    set({ cardNote: `${ok}개 적용했어요${bad ? `, ${bad}개는 적용하지 못했어요` : ''}` });
    setTimeout(() => { if (get().cardNote) set({ cardNote: '' }); }, 4000);
    focusNextCard(mid, null);
  },
}));
// 적용·무시 뒤 포커스: 다음 대기 카드의 [적용], 없으면 채팅 입력창
function focusNextCard(mid, cid) {
  setTimeout(() => {
    const root = document.querySelector(`[data-cards="${mid}"]`);
    const btns = [...(root?.querySelectorAll('[data-card-apply]') ?? [])].filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true');
    const after = cid ? btns.find((b) => b.compareDocumentPosition(root.querySelector(`[data-card="${cid}"]`)) & Node.DOCUMENT_POSITION_PRECEDING) : null;
    (after ?? btns[0] ?? document.querySelector('aside textarea'))?.focus();
  }, 0);
}
export const useMessages = () => {
  const pid = useProjectStore((s) => s.currentId);
  const proj = useProjectStore((s) => s.projects[pid]);
  const m = useChatStore((s) => s.byProject[pid]);
  return m ?? [{ id: 1, role: 'agent', greeting: true, text: greetingText(proj) }];
};
