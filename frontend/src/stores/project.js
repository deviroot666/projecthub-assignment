import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, apiErr, canUseApi, errText } from '../api.js';
import { CAMP, buildIssues, buildProject, demoProjects, normProject, sess } from '../data/project.js';
import { isDemo, toast, useNavStore } from '../store.js';
import { useChatStore } from './chat.js';
import { useIssueStore } from './issues.js';

export const useProjectStore = create((set, get) => ({
  projects: canUseApi ? {} : demoProjects(),
  currentId: canUseApi ? null : CAMP.id,
  starting: null, // 제안에서 프로젝트를 만드는 중인 key
  reset: () => { sess.n++; set(isDemo() ? { projects: demoProjects(), currentId: CAMP.id, starting: null } : { projects: {}, currentId: null, starting: null }); },
  // 서버의 프로젝트와 이슈를 모두 불러온다. keep=true면 보던 프로젝트를 유지한다.
  loadAll: async (keep = false) => {
    const ep = sess.n;
    const { projects: list } = await api('GET', '/projects');
    if (!Array.isArray(list) || !list.length) throw apiErr('프로젝트를 찾지 못했어요.', 0, 'empty');
    const res = await Promise.all(list.map((p) => api('GET', `/projects/${p.id}/issues`)));
    if (ep !== sess.n) return;
    const projects = {}, byProject = {};
    list.forEach((p, i) => { projects[String(p.id)] = normProject(p); byProject[String(p.id)] = Array.isArray(res[i].issues) ? res[i].issues : []; });
    const cur = get().currentId;
    const first = list.find((p) => p.key === 'PRJ') ?? list[0];
    set({ projects, currentId: keep && projects[cur] ? cur : String(first.id) });
    useIssueStore.setState({ byProject, selectedId: null });
  },
  switchTo: (id) => {
    useChatStore.getState().abortAll('quiet'); // 프로젝트를 바꾸면 진행 중인 응답은 조용히 중단
    useChatStore.getState().expireCards(); // 이전 프로젝트에서 받은 대기 중 제안 카드는 닫는다
    useChatStore.getState().clearAssessment(); // 점검 설명 스냅샷은 만든 프로젝트에서만 쓴다
    set({ currentId: String(id) });
    useNavStore.setState({ current: 'overview' });
    useIssueStore.setState({ selectedId: null });
  },
  start: async (p) => {
    const found = Object.values(get().projects).find((x) => x.key === p.key);
    if (found) return get().switchTo(found.id);
    if (isDemo()) {
      set((s) => ({ projects: { ...s.projects, [p.id]: buildProject(p) } }));
      useIssueStore.getState().seed(p.id, buildIssues(p));
      return get().switchTo(p.id);
    }
    if (get().starting) return;
    set({ starting: p.key });
    const ep = sess.n;
    try {
      const { id, key, name, short, ...profile } = buildProject(p);
      const { project } = await api('POST', '/projects', { key: p.key, name: p.title, short: p.short, profile });
      const pid = String(project.id);
      const issues = [];
      for (const it of buildIssues(p)) {
        const { issue } = await api('POST', `/projects/${pid}/issues`, { title: it.title, type: it.type, status: it.status, priority: it.priority, assignee: it.assignee, sprint: it.sprint, desc: it.desc });
        issues.push(issue);
      }
      if (ep !== sess.n) return;
      set((s) => ({ projects: { ...s.projects, [pid]: normProject(project) } }));
      useIssueStore.getState().seed(pid, issues);
      get().switchTo(pid);
    } catch (e) {
      toast(e.status === 409 ? `프로젝트 키 ${p.key}가 이미 있어요. 목록을 새로 불러왔어요.` : `프로젝트를 만들지 못했어요. ${errText(e)}`);
      try { await get().loadAll(true); } catch { /* 목록 갱신 실패는 무시 */ }
    } finally { if (ep === sess.n) set({ starting: null }); }
  },
}));
export const useProject = () => useProjectStore((s) => s.projects[s.currentId]);
export const curPid = () => useProjectStore.getState().currentId;
