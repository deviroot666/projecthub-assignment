import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { api, canUseApi, errText } from './api.js';
import { useChatStore } from './stores/chat.js';
import { useIssueStore } from './stores/issues.js';
import { useNewsStore } from './stores/news.js';
import { usePipeStore } from './stores/pipe.js';
import { useProjectStore } from './stores/project.js';
import { useProposalStore } from './stores/proposal.js';

let toastTimer;
export const useToastStore = create((set) => ({
  msg: '',
  show: (msg) => { clearTimeout(toastTimer); set({ msg }); toastTimer = setTimeout(() => set({ msg: '' }), 7000); },
  hide: () => { clearTimeout(toastTimer); set({ msg: '' }); },
}));
export const toast = (msg) => useToastStore.getState().show(msg);

// 인증: API 모드에서는 서버 쿠키(sid, HttpOnly)로 로그인 상태를 유지한다. 비밀번호는 요청 본문으로만 보내고 화면에 저장하지 않는다.
// 데모 모드(file:// 또는 서버 없음)에서는 입력값을 어디로도 보내거나 저장하지 않는다.
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const BAD_LOGIN = '이메일 또는 비밀번호가 맞지 않아요.';
export const useAuthStore = create((set, get) => ({
  user: null,
  localSingle: false, // 로컬 1인 모드(me 응답의 localSingleUser)
  devAdmin: false, // 서버가 me 응답으로 알려 준 값만 쓴다(ADM-016). 화면이 스스로 정하지 않는다
  error: '',
  notice: '', // 가입 직후 등 안내(성공색)
  view: 'login', // 'login' | 'signup' | 'forgot'
  resetSent: false, // 비밀번호 재설정 안내 표시 여부 (메일은 실제로 발송되지 않음)
  demo: !canUseApi, // true면 서버 없이 목업으로 동작
  ready: !canUseApi, // 시작 시 me 확인이 끝났는지
  busy: false,
  logoutFailed: false, // 로그아웃 요청이 실패해 서버 세션이 남아 있을 수 있음: 화면은 그대로 두고 다시 시도하게 한다
  setView: (view) => set({ view, error: '', notice: '', resetSent: false }),
  init: async () => {
    if (!canUseApi) return;
    try {
      const me = await api('GET', '/auth/me');
      set({ localSingle: me.localSingleUser === true }); // 서버가 알려 준 값만 쓴다(로컬 1인 모드: 로그아웃 버튼 숨김)
      await get()._enter(me.user, me.devAdmin === true);
    } catch (e) {
      if (e.status === 0 || e.code === 'bad_response' || (e.status === 404 && !e.code)) {
        // 서버(/api)가 없다: 목업 데모로 전환
        set({ demo: true });
        useProjectStore.getState().reset();
        useIssueStore.getState().reset();
      } else if (e.status !== 401) set({ error: errText(e) });
    }
    set({ ready: true });
  },
  // 로그인이 확인되면 프로젝트·이슈를 모두 불러온 뒤에 화면으로 들어간다 (불러오기가 실패하면 로그인 화면에 머문다)
  _enter: async (user, devAdmin = false) => {
    await useProjectStore.getState().loadAll();
    set({ user, devAdmin, error: '', notice: '' });
    useChatStore.getState().checkStatus();
  },
  sessionEnded: () => {
    if (!get().user) return;
    useNavStore.getState().reset();
    useProjectStore.getState().reset();
    useIssueStore.getState().reset();
    useChatStore.getState().reset();
    useNewsStore.getState().reset();
    useProposalStore.getState().reset();
    usePipeStore.getState().reset();
    set({ logoutFailed: false, user: null, devAdmin: false, error: '로그인이 끝났어요. 다시 로그인해주세요.', notice: '', view: 'login', resetSent: false });
  },
  requestReset: async (email) => {
    if (!EMAIL_RE.test(email.trim())) return set({ error: '이메일 형식을 확인해주세요.', resetSent: false });
    if (get().demo) return set({ error: '', resetSent: true });
    if (get().busy) return;
    set({ busy: true, error: '', resetSent: false });
    try { await api('POST', '/auth/forgot', { email: email.trim() }); set({ resetSent: true }); }
    catch (e) { set({ error: errText(e) }); }
    finally { set({ busy: false }); }
  },
  login: async (email, pw) => {
    const e = email.trim();
    if (!EMAIL_RE.test(e)) return set({ error: '이메일 형식을 확인해주세요.', notice: '' });
    if (get().demo) {
      if (pw.length < 4) return set({ error: '비밀번호는 4자 이상 입력해주세요.' });
      return set({ user: { email: e, name: '' }, error: '' });
    }
    if (!pw) return set({ error: '비밀번호를 입력해주세요.', notice: '' });
    if (get().busy) return;
    set({ busy: true, error: '', notice: '' });
    try {
      const { user } = await api('POST', '/auth/login', { email: e, password: pw });
      await get()._enter(user);
    } catch (err) { set({ error: err.status === 401 ? BAD_LOGIN : errText(err) }); }
    finally { set({ busy: false }); }
  },
  signup: async ({ name, email, pw, pw2, agree }) => {
    const n = name.trim(), e = email.trim();
    if (!n) return set({ error: '이름을 입력해주세요.' });
    if (!EMAIL_RE.test(e)) return set({ error: '이메일 형식을 확인해주세요.' });
    if (pw.length < 8) return set({ error: '비밀번호는 8자 이상 입력해주세요.' });
    if (pw !== pw2) return set({ error: '비밀번호가 서로 달라요.' });
    if (!agree) return set({ error: '필수 약관에 동의해주세요.' });
    if (get().demo) return set({ user: { email: e, name: n }, error: '', view: 'login' });
    if (n.length > 40) return set({ error: '이름은 40자 이내로 입력해주세요.' });
    if (pw.length > 72) return set({ error: '비밀번호는 72자 이하로 입력해주세요.' });
    if (get().busy) return;
    set({ busy: true, error: '' });
    try {
      // 서버는 이미 가입된 이메일이어도 똑같이 202로 답한다(계정 열거 방지). 그래서 자동 로그인 없이, 새·기존 이메일 모두 같은 안내만 보여준다.
      await api('POST', '/auth/signup', { email: e, password: pw, name: n });
      set({ view: 'login', error: '', notice: '가입 요청을 받았어요. 로그인해 주세요.' });
    } catch (err) { set({ error: errText(err) }); }
    finally { set({ busy: false }); }
  },
  logout: async () => {
    if (!get().demo) {
      await useIssueStore.getState().flushAll();
      // 세션이 이미 끝난 경우(401)는 로그아웃된 것과 같다. 그 밖의 실패는 서버에 세션이 남을 수 있어 화면을 비우지 않고 다시 시도하게 한다.
      try { await api('POST', '/auth/logout'); }
      catch (e) { if (e.status !== 401) return set({ logoutFailed: true }); }
    }
    // 다른 계정으로 로그인했을 때 이전 데이터가 보이지 않도록 모든 스토어를 초기 상태로 되돌린다.
    useNavStore.getState().reset();
    useProjectStore.getState().reset();
    useIssueStore.getState().reset();
    useChatStore.getState().reset();
    useNewsStore.getState().reset();
    useProposalStore.getState().reset();
    usePipeStore.getState().reset();
    const wasAdmin = get().devAdmin;
    set({ user: null, devAdmin: false, error: '', notice: '', view: 'login', resetSent: false, logoutFailed: false });
    // 관리자 모드에서는 로그아웃해도 서버가 다시 관리자로 본다(ADM-009): 서버에 다시 물어 같은 상태로 돌아온다
    if (wasAdmin) { set({ ready: false }); await get().init(); if (get().devAdmin) toast('관리자 모드에서는 로그아웃해도 관리자로 남아요. 로그인 화면을 보려면 서버 설정을 끄고 다시 시작하세요.'); }
  },
}));
export const isDemo = () => useAuthStore.getState().demo;

export const today = () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const useNavStore = create((set) => ({
  current: 'overview',
  setCurrent: (id) => {
    set({ current: id });
    useIssueStore.setState({ selectedId: null }); // 메뉴 이동 시 이슈 상세 패널 닫기
  },
  reset: () => set({ current: 'overview' }),
}));
