import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, canUseApi, errText } from '../api.js';
import { CAMP, CAMP_ISSUES, sess } from '../data/project.js';
import { isDemo, toast } from '../store.js';
import { curPid, useProjectStore } from './project.js';

/* ───────── 프로젝트별 이슈 / 채팅 ───────── */
export const NO_ISSUES = [];
// 이슈 수정(제목·설명)은 타이핑마다 보내지 않고 0.5초 모아서 PATCH 한다. 키: `${pid}/${이슈 id}`
const pendingPatch = new Map();
export const useIssueStore = create((set, get) => ({
  byProject: canUseApi ? {} : { [CAMP.id]: CAMP_ISSUES },
  selectedId: null,
  adding: 0, // 서버 응답을 기다리는 이슈 추가 요청 수
  reset: () => {
    pendingPatch.forEach((e) => clearTimeout(e.timer));
    pendingPatch.clear();
    sess.n++;
    set({ byProject: isDemo() ? { [CAMP.id]: CAMP_ISSUES } : {}, selectedId: null, adding: 0 });
  },
  select: (id) => set({ selectedId: id }),
  seed: (pid, list) => set((s) => ({ byProject: { ...s.byProject, [pid]: list } })),
  _edit: (fn, pid = curPid()) => set((s) => ({ byProject: { ...s.byProject, [pid]: fn(s.byProject[pid] ?? []) } })),
  reload: async (pid) => {
    const ep = sess.n;
    try { const { issues } = await api('GET', `/projects/${pid}/issues`); if (ep === sess.n) get().seed(pid, issues); } catch { /* 실패하면 현재 화면 유지 */ }
  },
  _flush: async (key, keepalive = false) => {
    const e = pendingPatch.get(key);
    if (!e) return;
    pendingPatch.delete(key);
    clearTimeout(e.timer);
    const [pid, iid] = key.split('/');
    try { await api('PATCH', `/projects/${pid}/issues/${iid}`, e.patch, { keepalive }); }
    catch (err) {
      if (keepalive) return;
      toast(`${iid} 저장에 실패했어요. ${errText(err)}`);
      await get().reload(pid); // 서버에 저장된 값으로 되돌린다
    }
  },
  flushAll: async (keepalive = false) => { await Promise.all([...pendingPatch.keys()].map((k) => get()._flush(k, keepalive))); },
  move: (id, status) => {
    const pid = curPid();
    const cur = (get().byProject[pid] ?? []).find((i) => i.id === id);
    if (!cur || cur.status === status) return;
    const prev = cur.status;
    get()._edit((l) => l.map((i) => (i.id === id ? { ...i, status } : i)), pid);
    if (isDemo()) return;
    api('POST', `/projects/${pid}/issues/${id}/move`, { status }).catch((e) => {
      get()._edit((l) => l.map((i) => (i.id === id && i.status === status ? { ...i, status: prev } : i)), pid); // 실패하면 원래 칸으로
      toast(`${id}을(를) 옮기지 못했어요. ${errText(e)}`);
    });
  },
  update: (id, patch) => {
    const pid = curPid();
    get()._edit((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)), pid);
    if (isDemo()) return;
    const key = `${pid}/${id}`;
    const e = pendingPatch.get(key) ?? { patch: {}, timer: null };
    Object.assign(e.patch, patch);
    clearTimeout(e.timer);
    e.timer = setTimeout(() => get()._flush(key), 500);
    pendingPatch.set(key, e);
  },
  // 제목이 비어 있으면 false. 서버 저장은 비동기로 하고, 성공하면 서버가 매긴 id로 목록 끝에 붙는다.
  add: (title, sprint, extra = {}, onFail) => {
    const t = title.trim();
    if (!t) return false;
    const pid = curPid();
    if (isDemo()) {
      const proj = useProjectStore.getState().projects[pid];
      get()._edit((l) => {
        const n = Math.max(0, ...l.map((i) => +i.id.split('-')[1])) + 1;
        return [...l, { id: `${proj.key}-${n}`, title: t, type: 'task', status: 'todo', priority: '중간', assignee: '미지정', sprint, desc: '', ...extra }];
      });
      return true;
    }
    const ep = sess.n;
    set((st) => ({ adding: st.adding + 1 }));
    const done = () => { if (ep === sess.n) set((st) => ({ adding: Math.max(0, st.adding - 1) })); };
    api('POST', `/projects/${pid}/issues`, { title: t, type: 'task', status: 'todo', priority: '중간', assignee: '미지정', sprint, desc: '', ...extra })
      .then(({ issue }) => { if (ep === sess.n) get()._edit((l) => [...l, issue], pid); })
      .catch((e) => { toast(`이슈를 추가하지 못했어요. 입력한 제목: "${t}" — ${errText(e)}`); if (ep === sess.n) onFail?.(t); })
      .finally(done);
    return true;
  },
  remove: async (id) => {
    const pid = curPid();
    const key = `${pid}/${id}`;
    const e = pendingPatch.get(key);
    if (e) { clearTimeout(e.timer); pendingPatch.delete(key); }
    if (!isDemo()) {
      try { await api('DELETE', `/projects/${pid}/issues/${id}`); }
      catch (err) { toast(`${id}을(를) 삭제하지 못했어요. ${errText(err)}`); await get().reload(pid); return false; }
    }
    get()._edit((l) => l.filter((i) => i.id !== id), pid);
    if (get().selectedId === id) set({ selectedId: null });
    return true;
  },
}));
// 탭을 닫거나 새로고침해도 방금 고친 내용이 사라지지 않게 남은 수정을 보낸다
window.addEventListener('pagehide', () => { useIssueStore.getState().flushAll(true); });
export const useIssues = () => {
  const pid = useProjectStore((s) => s.currentId);
  return useIssueStore((s) => s.byProject[pid] ?? NO_ISSUES);
};
