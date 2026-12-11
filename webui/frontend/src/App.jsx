import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

/* ───────── Stores ───────── */
/* ───────── 메뉴 구조 ─────────
   워크스페이스 : 프로젝트와 무관한 화면 (뉴스, 제안)
   프로젝트 공통 : 모든 프로젝트가 같은 틀을 쓰되 데이터는 프로젝트별로 분리
   프로젝트 전용 : 프로젝트 정의의 modules에 따라 메뉴가 달라짐 */
const NAV_WORKSPACE = [
  { id: 'news', label: '오늘의 뉴스' },
  { id: 'proposals', label: '프로젝트 제안' },
];
const NAV_PROJECT = [
  { id: 'overview', label: '개요' },
  { id: 'backlog', label: '백로그' },
  { id: 'board', label: '스프린트 보드' },
  { id: 'requirements', label: '요구사항' },
  { id: 'architecture', label: '설계 / 아키텍처' },
  { id: 'screens', label: '화면 설계' },
  { id: 'schedule', label: '일정 / 마일스톤' },
  { id: 'docs', label: '문서' },
];

// ───── 서버 연결 ─────
// http(s)로 열면 같은 출처의 Spring 서버(/api)에 연결한다. file:// 이거나 서버가 없으면(me 요청 실패) 기존 목업 데모로 동작한다.
// 서버가 변경 요청(POST 등)에 요구하는 표식(관리자 모드 ADM-008⑥). 모든 /api 변경 요청에 붙인다.
const HUB_HDR = { 'X-Hub-Client': 'web' };
const canUseApi = location.protocol === 'http:' || location.protocol === 'https:';
const apiErr = (message, status = 0, code = '', retryAfter = null) => Object.assign(new Error(message), { status, code, retryAfter });
async function api(method, path, body, opts = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method, credentials: 'same-origin', keepalive: !!opts.keepalive, signal: opts.signal,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(method === 'GET' ? {} : HUB_HDR) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw apiErr('응답이 오래 걸려요.', 0, 'timeout');
    throw apiErr('서버에 연결하지 못했어요.', 0, 'network');
  }
  let data = null;
  try { data = await res.json(); } catch { /* JSON이 아닌 응답 */ }
  if (!res.ok) {
    const e = Object.assign(apiErr(data?.error?.message || `요청을 처리하지 못했어요. (${res.status})`, res.status, data?.error?.code || '', res.headers.get('Retry-After')), { details: data?.error?.details && typeof data.error.details === 'object' ? data.error.details : null });
    if (res.status === 401 && !path.startsWith('/auth/')) useAuthStore.getState().sessionEnded();
    throw e;
  }
  if (res.status === 204 || (res.status === 202 && !data)) return {};
  if (!data || typeof data !== 'object') throw apiErr('서버 응답을 읽지 못했어요.', res.status, 'bad_response');
  return data;
}
// 429는 Retry-After(초)를 그대로 안내하고, 나머지는 서버가 준 한국어 message를 그대로 보여준다
function waitText(e) {
  const s = parseInt(e.retryAfter, 10);
  return !Number.isFinite(s) ? '잠시' : s >= 60 ? `약 ${Math.ceil(s / 60)}분` : `${s}초`;
}
function errText(e) {
  if (e.status === 429) return `시도가 너무 많아요. ${waitText(e)} 뒤에 다시 시도해주세요.`;
  return e.message;
}

let toastTimer;
const useToastStore = create((set) => ({
  msg: '',
  show: (msg) => { clearTimeout(toastTimer); set({ msg }); toastTimer = setTimeout(() => set({ msg: '' }), 7000); },
  hide: () => { clearTimeout(toastTimer); set({ msg: '' }); },
}));
const toast = (msg) => useToastStore.getState().show(msg);

// 인증: API 모드에서는 서버 쿠키(sid, HttpOnly)로 로그인 상태를 유지한다. 비밀번호는 요청 본문으로만 보내고 화면에 저장하지 않는다.
// 데모 모드(file:// 또는 서버 없음)에서는 입력값을 어디로도 보내거나 저장하지 않는다.
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const BAD_LOGIN = '이메일 또는 비밀번호가 맞지 않아요.';
const useAuthStore = create((set, get) => ({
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
const isDemo = () => useAuthStore.getState().demo;

const today = () => { const d = new Date(); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const useNavStore = create((set) => ({
  current: 'overview',
  setCurrent: (id) => {
    set({ current: id });
    useIssueStore.setState({ selectedId: null }); // 메뉴 이동 시 이슈 상세 패널 닫기
  },
  reset: () => set({ current: 'overview' }),
}));

const STATUSES = [
  { id: 'todo', label: '할 일' },
  { id: 'doing', label: '진행 중' },
  { id: 'done', label: '완료' },
];
const TYPES = { story: ['스토리', 'bg-green-700', 'S'], bug: ['버그', 'bg-red-600', 'B'], task: ['작업', 'bg-blue-600', 'T'] };
const PRIORITIES = ['높음', '중간', '낮음'];
const ASSIGNEES = ['미지정', '김기획', '이설계', '박개발'];

const CAMP_ISSUES = [
    { id: 'PRJ-1', title: '요구사항 1차 확정', type: 'task', status: 'done', priority: '높음', assignee: '김기획', sprint: 'S1', desc: '뉴스 기반 문제 정의(캠핑 중 침수 고립·차량 사고)와 핵심 요구사항 7건을 확정한다.' },
    { id: 'PRJ-2', title: '위험요소 체크리스트 항목 정의', type: 'story', status: 'doing', priority: '높음', assignee: '김기획', sprint: 'S1', desc: '침수 지대, 하천 인접, 강풍, 차량 동선, 어린이 동반 등 점검 항목과 가중치를 정한다.' },
    { id: 'PRJ-3', title: '점검 화면 와이어프레임', type: 'story', status: 'doing', priority: '중간', assignee: '이설계', sprint: 'S1', desc: '캠핑장 검색 → 체크리스트 → 위험 등급 결과 흐름을 설계한다.' },
    { id: 'PRJ-4', title: '기상청 특보 기준·API 조사', type: 'task', status: 'done', priority: '높음', assignee: '박개발', sprint: 'S1', desc: '호우·강풍 특보 기준을 공식 기준으로 확정해 규칙에 반영. 단기예보·특보 조회서비스 모두 개발계정 트래픽 1만건, 자동승인. 특보 조회서비스의 응답 필드와 오류코드는 확인함(research/kma-warning-api.md). 한도 단위(일/월)만 미확인(PRJ-11).' },
    { id: 'PRJ-5', title: '면책·데이터 출처 문구 정의', type: 'task', status: 'doing', priority: '중간', assignee: '미지정', sprint: 'S1', desc: '본 서비스는 참고용이며 현장 판단을 대체하지 않는다는 문구와 출처 표기 규칙. 점검 시안 하단과 특보 조사 카드에는 문구·출처가 이미 들어가 있다. 모든 화면·결과에 항상 표기하는 규칙으로는 아직 정리하지 않았다.' },
    { id: 'PRJ-6', title: '위험 등급 산정 규칙 설계', type: 'story', status: 'doing', priority: '높음', assignee: '이설계', sprint: 'S1', desc: 'v0.2 반영: 점수 합산(0~2 양호/3~5 주의/6+ 위험) + 상향 규칙 O1~O4. 사고 사례 9건 대조로 O3를 위험으로 올리고 점검 항목 3개(night·access·tree) 추가, 저지대 단독 O1은 검증 필요 표시. 남은 일: 가중치 검증(PRJ-10).' },
    { id: 'PRJ-7', title: '캠핑장 위치·지형 데이터 확보', type: 'task', status: 'todo', priority: '높음', assignee: '미지정', sprint: null, desc: '하천·저지대 정보를 어디서 얻을지(공공데이터/수동 입력) 결정한다.' },
    { id: 'PRJ-8', title: '점검 에이전트 프롬프트 설계', type: 'story', status: 'todo', priority: '중간', assignee: '미지정', sprint: null, desc: '출발 전 질문 흐름과 위험 시 권고 문구를 설계한다.' },
    { id: 'PRJ-10', title: '등급 기준·가중치 검증', type: 'task', status: 'doing', priority: '높음', assignee: '미지정', sprint: null, desc: '과거 캠핑장 사고 사례와 기상청 특보 기준에 대조해 가중치·임계값을 보정한다. 사고 사례 9건 대조는 완료(research/camp-risk-validation.md). 남은 일: 사고 없는 캠핑(대조군)과 가중치 값의 근거 보강. 근거가 부족한 점 7가지는 data-news 보고에 정리돼 있고, 보강 방향은 결정이 필요하다.' },
    { id: 'PRJ-11', title: '특보 조회 API 한도 단위 확인', type: 'task', status: 'todo', priority: '중간', assignee: '박개발', sprint: null, desc: '기상특보 조회서비스의 한도 단위(일/월)는 사용자가 공공데이터포털에서 활용신청한 뒤 마이페이지에서 확인한다. 특보구역코드와 행정구역을 이름으로 맞춰 보는 매칭표가 필요하다(공식 1:1 매핑표는 확인 못 함). 한도를 확인한 뒤 캐시 전략을 정한다.' },
    { id: 'PRJ-9', title: '점검 결과 저장·공유', type: 'story', status: 'todo', priority: '낮음', assignee: '미지정', sprint: null, desc: '점검 결과를 저장하고 동행자에게 공유한다(REQ-006). 저장 위치와 공유 방식은 아직 정하지 않았다.' },
];

/* ───────── 프로젝트 정의 ───────── */
const CAMP = {
  id: 'p2', key: 'PRJ', name: '캠핑·야외활동 안전 점검 서비스', short: '캠핑 안전', phaseIdx: 1, sprint: '12/02 – 12/16',
  goals: ['출발 전 위험요소(침수·하천·차량 동선)를 점검', '날씨 예보와 연동해 위험 등급과 권고 제공', '에이전트 대화로 빠뜨린 항목을 짚어주기'],
  background: '12/6 캠핑카 고립 사고(출처 확인 필요)',
  milestone: ['D-10', '설계 리뷰 12/16'],
  requirements: [
    ['REQ-001', '캠핑장을 선택하면 알려진 위험요소를 보여준다', '높음', '확정'],
    ['REQ-002', '하천·계곡 인접, 저지대 등 침수 위험을 경고한다', '높음', '확정'],
    ['REQ-003', '강수·강풍 예보를 연동해 출발 전 위험 등급을 산출한다', '높음', '검토'],
    ['REQ-004', '차량 이동 구역과 텐트·어린이 놀이 구역의 분리를 점검한다', '중간', '확정'],
    ['REQ-005', '점검 에이전트가 빠진 항목을 대화로 짚어준다', '중간', '검토'],
    ['REQ-006', '점검 결과를 저장하고 동행자에게 공유한다', '낮음', '초안'],
    ['REQ-007', '참고용 면책 문구와 데이터 출처를 항상 표기한다', '중간', '확정'],
  ],
  arch: {
    top: ['Web UI', 'React · zustand · Tailwind (점검 화면 + 에이전트 채팅)'],
    mid: ['API 서버', '점검 세션 · 위험 등급 산정 · 결과 저장'],
    bottom: [['체크리스트 DB', '항목·가중치·권고문'], ['기상 API', '강수량·풍속 예보'], ['점검 에이전트', 'LLM · 빠진 항목 질문']],
    note: '위치·지형 데이터는 공공데이터 또는 수동 입력(PRJ-7에서 결정)',
  },
  screens: [['캠핑장 검색', '작업 전'], ['체크리스트', '시안 완료'], ['위험 등급 결과', '작업 중'], ['날씨 경고', '작업 전'], ['점검 에이전트 대화', '작업 전']],
  docs: [['캠핑 안전 점검 기획서 v1', 'PRD', '12-06'], ['위험요소 체크리스트 초안', '설계', '12-06'], ['데이터 소스 목록(기상·지형)', '조사', '12-06'], ['면책·출처 표기 문구 (점검 시안·특보 조사 카드 반영분)', '정책', '12-06'], ['위험 등급 산정 규칙 v0.2', '설계', '12-06'], ['기상청 특보 기준·API 조사 결과', '조사', '12-06']],
  activity: [['12-06', '프로젝트 착수: 캠핑 안전 점검으로 확정'], ['12-06', '요구사항 7건 1차 확정'], ['12-06', '기상청 특보 기준을 위험 규칙에 반영'], ['12-06', '위험 등급 규칙 v0.2 반영(O3 위험 상향, 점검 항목 3개 추가)'], ['12-06', 'QA 점검 결과 반영(로그아웃 초기화·키보드 접근성·입력 검증)'], ['12-06', 'designer 검토 반영(대비·패널 포커스·채팅/메뉴 접근성)'], ['12-06', '좁은 화면 최소 폭 안내 추가']],
  modules: [{ id: 'prototype', label: '점검 시안' }],
  extras: ['kma'],
  greeting: '캠핑 안전 점검 서비스 기획을 도와드릴게요. 체크리스트 항목, 위험 등급 규칙, 화면 흐름 중 무엇부터 정리할까요?',
};

// 프로젝트 제안 → 프로젝트 골격 (데이터는 전부 이 프로젝트 전용)
function buildProject(p) {
  return {
    id: p.id, key: p.key, name: p.title, short: p.short, phaseIdx: 0, sprint: '12/06 – 12/20',
    goals: p.features, background: p.why,
    milestone: ['-', '일정 미정'],
    requirements: [
      ...p.features.map((f, i) => [`REQ-00${i + 1}`, f, i === 0 ? '높음' : '중간', '초안']),
      [`REQ-00${p.features.length + 1}`, `리스크 대응: ${p.risk}`, '중간', '초안'],
    ],
    arch: {
      top: ['Web UI', 'React · zustand · Tailwind'],
      mid: ['API 서버', '요청 처리 · 비즈니스 로직'],
      bottom: p.stack.split(' + ').map((x) => [x, '구성 요소']),
      note: `리스크: ${p.risk}`,
    },
    screens: p.features.map((f) => [f, '작업 전']),
    docs: [[`${p.title} 기획서 초안`, 'PRD', today()]],
    activity: [[today(), '프로젝트 제안에서 착수']],
    modules: [{ id: 'features', label: '핵심 기능 시안' }],
    extras: [],
    greeting: `${p.title} 기획을 도와드릴게요. 요구사항부터 정리해볼까요?`,
  };
}
function buildIssues(p) {
  let n = 0;
  const mk = (title, type, status, priority, sprint, desc = '') => ({ id: `${p.key}-${++n}`, title, type, status, priority, assignee: '미지정', sprint, desc });
  return [
    mk('요구사항 정리 및 확정', 'task', 'doing', '높음', 'S1', p.why),
    ...p.features.map((f, i) => mk(`[기능] ${f}`, 'story', 'todo', i === 0 ? '높음' : '중간', i < 2 ? 'S1' : null)),
    mk(`리스크 검토: ${p.risk}`, 'task', 'todo', '중간', null),
  ];
}

// 서버 프로젝트(profile 안에 CAMP와 같은 필드)를 화면용 객체로 바꾼다. 빠진 필드는 기본값으로 채워 화면이 깨지지 않게 한다.
const PROFILE_DEFAULTS = {
  phaseIdx: 0, sprint: '', goals: [], background: '', milestone: ['-', '일정 미정'], requirements: [],
  arch: { top: ['', ''], mid: ['', ''], bottom: [], note: '' }, screens: [], docs: [], activity: [], modules: [], extras: [], greeting: '',
};
function normProject(p) {
  const prof = p.profile && typeof p.profile === 'object' && !Array.isArray(p.profile) ? p.profile : {};
  const out = { ...PROFILE_DEFAULTS };
  for (const k of Object.keys(PROFILE_DEFAULTS)) {
    const v = prof[k], d = PROFILE_DEFAULTS[k];
    if (v !== undefined && v !== null && Array.isArray(v) === Array.isArray(d) && typeof v === typeof d) out[k] = v;
  }
  return { ...out, id: String(p.id), key: p.key, name: p.name, short: p.short || p.name };
}
// 로그아웃·세션 만료로 스토어를 비울 때마다 올린다. 그 전에 보낸 요청의 응답이 비워진 스토어에 다시 채워지지 않게 비교한다.
const sess = { n: 0 };
const demoProjects = () => ({ [CAMP.id]: CAMP });

const useProjectStore = create((set, get) => ({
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
const useProject = () => useProjectStore((s) => s.projects[s.currentId]);
const curPid = () => useProjectStore.getState().currentId;

/* ───────── 프로젝트별 이슈 / 채팅 ───────── */
const NO_ISSUES = [];
// 이슈 수정(제목·설명)은 타이핑마다 보내지 않고 0.5초 모아서 PATCH 한다. 키: `${pid}/${이슈 id}`
const pendingPatch = new Map();
const useIssueStore = create((set, get) => ({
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
const useIssues = () => {
  const pid = useProjectStore((s) => s.currentId);
  return useIssueStore((s) => s.byProject[pid] ?? NO_ISSUES);
};

/* ───────── 채팅 (서버 모드: SSE 프록시 /api/projects/:pid/chat, 데모 모드: 목업) ───────── */
const CHAT_MAX = 2000;
const CHAT_SAFETY_MS = 120000; // 서버(llm_timeout 90초)가 먼저 답하는 게 정상. 최후 안전망
const CHAT_EMERGENCY = '위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.';
const CHAT_NOTICE = '입력한 내용은 외부 AI 서비스로 전송돼요. 개인정보는 입력하지 마세요.';
const chatCtl = {}; // 프로젝트별 AbortController (화면 상태가 아니라 여기에 둔다)
const chatWhy = {}; // abort 이유: 'stop'(사용자) | 'quiet'(프로젝트 전환·초기화) | 'timeout'
let chatSeq = 100;
const CHAT_ISSUE_CAP = 30; // 서버가 기획 도우미 컨텍스트에 넣는 이슈 상한(그 밖 이슈의 수정·삭제 제안은 서버가 폐기, security LR-3)
const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const trunc = (s, n) => (typeof s === 'string' ? s.slice(0, n) : '');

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
const useChatStore = create((set, get) => ({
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
const useMessages = () => {
  const pid = useProjectStore((s) => s.currentId);
  const proj = useProjectStore((s) => s.projects[pid]);
  const m = useChatStore((s) => s.byProject[pid]);
  return m ?? [{ id: 1, role: 'agent', greeting: true, text: greetingText(proj) }];
};

/* ───────── 뉴스 (서버 모드: /api/news, 데모 모드: 위 NEWS 스냅샷) ───────── */
const NEWS_TIMEOUT_MS = 15000; // 이 안에 응답이 없으면 시간 초과 화면
const str = (v) => (typeof v === 'string' ? v : '');
const strList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
// 서버 응답은 화면에 쓰기 전에 모양을 맞춘다. 모든 글은 React 텍스트로만 그리고, 링크는 safeUrl 을 거친다.
// 서버 응답이 이상해도 화면이 꼬이지 않게: 개수·길이 상한, 빈 id·중복 id는 순번으로 바꾼다(React key 충돌 방지)
const NEWS_MAX_ITEMS = 200;
function uniqIds(list) {
  const seen = new Set();
  return list.map((n, i) => { let id = n.id; if (!id || seen.has(id)) id = `x${i}`; while (seen.has(id)) id += '_'; seen.add(id); return { ...n, id }; });
}
function normNews(d) {
  return {
    date: str(d.date),
    updatedAt: str(d.updatedAt) || null,
    items: uniqIds((Array.isArray(d.items) ? d.items : []).slice(0, NEWS_MAX_ITEMS).filter((n) => n && typeof n === 'object').map((n) => ({
      id: str(n.id).slice(0, 80), cat: str(n.cat).slice(0, 20) || '기타', title: str(n.title).slice(0, 300), sum: str(n.sum).slice(0, 500), url: str(n.url).slice(0, 2000), src: str(n.src).slice(0, 40),
      publishedAt: str(n.publishedAt).slice(0, 40), keywords: strList(n.keywords).slice(0, 10).map((k) => k.slice(0, 40)), alsoIn: strList(n.alsoIn).slice(0, 10).map((k) => k.slice(0, 40)),
    }))),
    keywords: (Array.isArray(d.keywords) ? d.keywords : []).slice(0, 20).filter((x) => x && typeof x === 'object').map((x) => ({ k: str(x.k).slice(0, 40), n: Number.isFinite(x.n) ? x.n : 0 })),
    sources: (Array.isArray(d.sources) ? d.sources : []).slice(0, 30).filter((x) => x && typeof x === 'object').map((x) => ({ id: str(x.id).slice(0, 40), name: str(x.name).slice(0, 40), ok: x.ok === true, stale: x.stale === true, lastOkAt: str(x.lastOkAt).slice(0, 40), lastError: str(x.lastError).slice(0, 60) })),
  };
}
// lastError 코드는 그대로 보이지 않고 사용자 문구로 바꾼다
const srcReason = (code) => (!code ? '알 수 없는 오류' : /^http_5/.test(code) ? '서버 오류' : /^http_4/.test(code) ? '요청 거부' : ({ timeout: '시간 초과', parse_error: '응답 형식 오류', blocked_host: '연결 차단' })[code] ?? '알 수 없는 오류');
const fmtTime = (iso) => (iso ? `${iso.slice(5, 10)} ${iso.slice(11, 16)}` : ''); // "…-12-06T14:30…" → "12-06 14:30" (서버가 KST로 줌)
const NEWS_INIT = { phase: 'idle', failKind: '', items: [], keywords: [], sources: [], updatedAt: null, date: '', refreshing: false, progress: null, newIds: [], wait: '', lockUntil: 0, sample: false };
const useNewsStore = create((set, get) => ({
  ...NEWS_INIT,
  reset: () => set({ ...NEWS_INIT }),
  showSample: () => set({ sample: true }),
  // phase: idle → loading(첫 로딩) → ready | failed(데이터 없음) | stale(이전 데이터 있음). silent면 화면은 그대로 두고 조용히 갱신
  load: async (silent = false) => {
    const ep = sess.n;
    if (!silent && !get().items.length) set({ phase: 'loading' });
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), NEWS_TIMEOUT_MS);
    try {
      const d = await api('GET', '/news?limit=100', undefined, { signal: ctl.signal });
      if (ep === sess.n) set({ ...normNews(d), phase: 'ready', failKind: '' });
    } catch (e) {
      if (ep !== sess.n) return;
      set({ phase: get().items.length ? 'stale' : 'failed', failKind: e.code === 'timeout' ? 'timeout' : 'other' });
    } finally { clearTimeout(timer); }
  },
  // 서버 전체에서 5분에 한 번만 시작된다(429). 시작되면 5초마다 최대 30초 동안 결과를 확인한다.
  refresh: async () => {
    if (get().refreshing || Date.now() < get().lockUntil) return;
    const ep = sess.n, start = Date.now(), before = new Set(get().items.map((i) => i.id));
    set({ refreshing: true, wait: '', progress: { done: 0, total: get().sources.length } });
    try { await api('POST', '/news/refresh'); }
    catch (e) {
      if (ep !== sess.n) return; // 401로 세션이 끝나 화면이 초기화됐으면 옛 안내를 새 세션에 남기지 않는다
      if (e.status !== 409) { // 409(이미 수집 중)는 같은 수집을 기다리면 된다
        if (e.status === 429) { // Retry-After 동안은 버튼을 잠근다(서버가 어차피 또 429를 준다)
          const secs = Math.min(Math.max(parseInt(e.retryAfter, 10) || 60, 1), 600);
          setTimeout(() => { if (ep === sess.n) set({ lockUntil: 0, wait: '' }); }, secs * 1000);
          set({ lockUntil: Date.now() + secs * 1000 });
        }
        set({ refreshing: false, wait: e.status === 429 ? `방금 가져와서 지금은 새로고침할 수 없어요. ${waitText(e)} 뒤에 다시 눌러주세요.` : `새로고침을 시작하지 못했어요. ${errText(e)}` });
        return;
      }
    }
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      if (ep !== sess.n) return;
      await get().load(true);
      const src = get().sources;
      const done = src.filter((x) => x.lastOkAt && Date.parse(x.lastOkAt) >= start - 1000).length;
      set({ progress: { done, total: src.length } });
      if (src.length && done >= src.length) break;
    }
    if (ep !== sess.n) return;
    set({ refreshing: false, progress: null, newIds: get().items.filter((i) => !before.has(i.id)).map((i) => i.id) });
  },
}));

/* ───────── 프로젝트 제안 (서버 모드: POST /api/proposals/generate, 데모 모드: 목업 PROPOSALS) ───────── */
const PROP_TIMEOUT_MS = 100000; // 서버 전체 제한(90초)보다 길게
const PROJ_KEY_RE = /^[A-Z][A-Z0-9]{1,4}$/;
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
const useProposalStore = create((set, get) => ({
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

/* ───────── Components ───────── */
function UserMenu() {
  const { user, logout } = useAuthStore();
  const devAdmin = useAuthStore((s) => s.devAdmin);
  const localSingle = useAuthStore((s) => s.localSingle);
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector('[role=menuitem]')?.focus();
    // 바깥을 누르면 닫는다 (포커스는 누른 곳이 가져간다)
    const onDown = (e) => {
      if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  const onKeyDown = (e) => {
    if (open && e.key === 'Escape') {
      e.stopPropagation(); // 이슈 패널의 Esc 닫기와 겹치지 않게
      setOpen(false);
      btnRef.current?.focus();
    }
  };
  return (
    <div className="relative" onKeyDown={onKeyDown}>
      <button ref={btnRef} onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open}
        className={`w-9 h-9 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center uppercase ${devAdmin ? 'ring-2 ring-violet-300 border-2 border-violet-700' : ''}`} aria-label={devAdmin ? '사용자 메뉴 (관리자 모드)' : '사용자 메뉴'}>
        {devAdmin ? '관' : (user.name || user.email)[0]}
      </button>
      {open && (
        <div ref={menuRef} role="menu" aria-label="사용자 메뉴" className="absolute right-0 top-11 w-60 bg-white text-gray-800 rounded-xl border border-gray-200 shadow-xl z-30 p-2">
          {devAdmin
            ? <div className="px-3 py-2 text-xs text-gray-700"><div className="font-bold">관리자(로컬)</div><div>로그인 없이 쓰는 중</div></div>
            : <div className="px-3 py-2 text-xs text-gray-500 truncate">{user.name ? `${user.name} · ` : ''}{user.email}</div>}
          {localSingle
            ? <p className="px-3 pb-2 text-xs text-gray-600">로컬 1인 모드: 로그인 없이 쓰는 중이에요.</p>
            : <button role="menuitem" onClick={() => { setOpen(false); logout(); }} className="w-full text-left px-3 h-10 rounded-lg text-sm hover:bg-gray-50">로그아웃</button>}
          {devAdmin && <p className="px-3 pb-2 text-xs text-gray-600">관리자 모드에서는 로그아웃해도 관리자로 남아요. 로그인 화면을 보려면 서버 설정을 끄고 다시 시작하세요.</p>}
        </div>
      )}
    </div>
  );
}

function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const error = useAuthStore((s) => s.error);
  const notice = useAuthStore((s) => s.notice);
  const demo = useAuthStore((s) => s.demo);
  const busy = useAuthStore((s) => s.busy);
  const setView = useAuthStore((s) => s.setView);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const input = 'w-full h-11 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500';
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 py-8 px-4">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); login(email, pw); }}
        className="w-full max-w-[400px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8"
      >
        <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
        <h1 className="text-center text-xl font-bold mt-3">Project Hub</h1>
        <p className="text-center text-sm text-gray-500 mt-1">프로젝트 기획·설계 워크스페이스에 로그인하세요</p>
        <label className="block text-sm font-bold mt-6 mb-1.5" htmlFor="email">이메일</label>
        <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={input} />
        <label className="block text-sm font-bold mt-4 mb-1.5" htmlFor="pw">비밀번호</label>
        <input id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••" className={input} />
        <div className="text-right mt-2"><button type="button" onClick={() => setView('forgot')} className="text-xs text-indigo-600">비밀번호를 잊으셨나요?</button></div>
        {notice && <div role="status" className="mt-3 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">{notice}</div>}
        {error && <div role="alert" className="mt-3 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
        <button type="submit" disabled={busy} className="w-full h-11 mt-4 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-70">{busy ? '로그인 중…' : '로그인'}</button>
        <div className="text-center text-sm text-gray-500 mt-4">
          계정이 없으신가요? <button type="button" onClick={() => setView('signup')} className="text-indigo-600 font-bold">회원가입</button>
        </div>
        {demo ? (
          <>
            <p className="text-center text-xs text-gray-500 mt-4">서버 없이 데모로 실행 중이에요. 입력한 값은 서버로 전송되거나 저장되지 않아요.</p>
            <p className="text-center text-xs text-gray-500 mt-1">형식만 맞으면 누구나 로그인돼요. 실제 인증이 아니에요.</p>
          </>
        ) : (
          <>
            <p className="text-center text-xs text-gray-500 mt-4">로컬 데모 서버에 저장돼요. 실제로 쓰는 비밀번호는 입력하지 마세요.</p>
          </>
        )}
      </form>
    </div>
  );
}

function FormLabel({ id, children, first }) { return <label className={`block text-sm font-bold mb-1.5 ${first ? 'mt-6' : 'mt-4'}`} htmlFor={id}>{children}</label>; }

function SignupPage() {
  const signup = useAuthStore((s) => s.signup);
  const error = useAuthStore((s) => s.error);
  const demo = useAuthStore((s) => s.demo);
  const busy = useAuthStore((s) => s.busy);
  const setView = useAuthStore((s) => s.setView);
  const [f, setF] = useState({ name: '', email: '', pw: '', pw2: '', agree: false });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const input = 'w-full h-11 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500';
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 py-8 px-4">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); signup(f); }}
        className="w-full max-w-[400px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8"
      >
        <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
        <h1 className="text-center text-xl font-bold mt-3">회원가입</h1>
        <p className="text-center text-sm text-gray-500 mt-1">Project Hub 계정을 만들어보세요</p>
        <FormLabel id="name" first>이름</FormLabel>
        <input id="name" autoComplete="name" value={f.name} onChange={set('name')} placeholder="홍길동" className={input} />
        <FormLabel id="su-email">이메일</FormLabel>
        <input id="su-email" type="email" autoComplete="username" value={f.email} onChange={set('email')} placeholder="name@example.com" className={input} />
        <FormLabel id="su-pw">비밀번호 <span className="font-normal text-gray-500">(8자 이상)</span></FormLabel>
        <input id="su-pw" type="password" autoComplete="new-password" value={f.pw} onChange={set('pw')} placeholder="••••••••" className={input} />
        <FormLabel id="su-pw2">비밀번호 확인</FormLabel>
        <input id="su-pw2" type="password" autoComplete="new-password" value={f.pw2} onChange={set('pw2')} placeholder="••••••••" className={input} />
        <label className="flex items-center gap-2 mt-4 text-sm text-gray-700 cursor-pointer">
          <input type="checkbox" checked={f.agree} onChange={set('agree')} className="w-4 h-4 accent-indigo-500" />
          <span>이용약관 및 개인정보 처리방침 동의 <span className="text-gray-500 whitespace-nowrap">(필수)</span></span>
        </label>
        {error && <div role="alert" className="mt-3 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
        <button type="submit" disabled={busy} className="w-full h-11 mt-4 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-70">{busy ? '가입 중…' : '가입하기'}</button>
        <div className="text-center text-sm text-gray-500 mt-4">
          이미 계정이 있으신가요? <button type="button" onClick={() => setView('login')} className="text-indigo-600 font-bold">로그인</button>
        </div>
        <p className="text-center text-xs text-gray-500 mt-4">{demo ? '서버 없이 데모로 실행 중이에요. 입력한 값은 서버로 전송되거나 저장되지 않아요.' : '로컬 데모 서버에 저장돼요. 실제로 쓰는 비밀번호는 입력하지 마세요.'}</p>
      </form>
    </div>
  );
}

function ForgotPage() {
  const requestReset = useAuthStore((s) => s.requestReset);
  const error = useAuthStore((s) => s.error);
  const resetSent = useAuthStore((s) => s.resetSent);
  const busy = useAuthStore((s) => s.busy);
  const setView = useAuthStore((s) => s.setView);
  const [email, setEmail] = useState('');
  const input = 'w-full h-11 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500';
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 py-8 px-4">
      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); requestReset(email); }}
        className="w-full max-w-[400px] bg-white border border-gray-200 rounded-2xl shadow-sm p-8"
      >
        <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
        <h1 className="text-center text-xl font-bold mt-3">비밀번호 찾기</h1>
        <p className="text-center text-sm text-gray-500 mt-1">가입한 이메일을 입력하면 재설정 안내를 보내드려요</p>
        <label className="block text-sm font-bold mt-6 mb-1.5" htmlFor="fg-email">이메일</label>
        <input id="fg-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={input} />
        {error && <div role="alert" className="mt-3 text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{error}</div>}
        {resetSent && <div role="status" className="mt-3 text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2">가입된 이메일이라면 재설정 안내를 보냈어요.</div>}
        <button type="submit" disabled={busy} className="w-full h-11 mt-4 rounded-lg bg-indigo-600 text-white font-bold hover:bg-indigo-700 disabled:opacity-70">{busy ? '보내는 중…' : '재설정 링크 보내기'}</button>
        <div className="text-center text-sm mt-4">
          <button type="button" onClick={() => setView('login')} className="text-indigo-600 font-bold">로그인으로 돌아가기</button>
        </div>
        <p className="text-center text-xs text-gray-500 mt-4">데모 화면이에요. 실제로 메일이 발송되지 않아요.</p>
      </form>
    </div>
  );
}

// 관리자 모드(로컬) 상시 배너: 닫기 없음, 다른 배너보다 항상 위(ADM-012). 정적 텍스트라 aria-live 없음.
function AdminBanner() {
  const [help, setHelp] = useState(false);
  return (
    <div role="region" aria-label="관리자 모드" className="shrink-0 bg-violet-700 text-white">
      <div className="h-11 px-6 flex items-center gap-3 text-sm">
        <span aria-hidden="true" className="w-5 h-5 rounded-full bg-white text-violet-700 text-xs font-bold flex items-center justify-center shrink-0">!</span>
        <b>관리자 모드(로컬)</b>
        <span className="truncate">로그인 없이 관리자 계정으로 쓰고 있어요. 수업 시연 전에는 꼭 끄세요.</span>
        <button onClick={() => setHelp(!help)} aria-expanded={help} aria-controls="admin-off-help" className="ml-auto underline font-bold whitespace-nowrap rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white focus-visible:outline-offset-2">끄는 방법</button>
      </div>
      {help && (
        <div id="admin-off-help" className="px-6 pb-3 text-xs bg-violet-800">
          <p className="pt-2">서버를 켤 때 준 <code>--app.dev-admin=true</code> 인자를 빼고 다시 시작하세요. 그 뒤 로그인 화면이 보이고 이 띠가 없으면 꺼진 거예요.</p>
          <p className="mt-1">영구 환경변수(<code>APP_DEV_ADMIN</code>)로 켜 두지 않았는지도 확인하세요. 자세한 절차는 <code>server/README.md</code>의 "관리자 모드"에 있어요.</p>
        </div>
      )}
    </div>
  );
}

function Header() {
  const demo = useAuthStore((s) => s.demo);
  return (
    <header className="h-16 bg-gray-800 flex items-center px-6 gap-6 shrink-0">
      <div className="flex items-center gap-3 w-52">
        <div className="w-8 h-8 rounded-lg bg-indigo-500" />
        <span className="text-white font-bold text-lg whitespace-nowrap">Project Hub</span>
      </div>
      <div className="flex-1 flex justify-center">
        <input
          className="w-full max-w-md h-9 rounded-full bg-gray-700 text-gray-200 placeholder-gray-300 px-5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 disabled:cursor-not-allowed"
          placeholder="검색 (준비 중)"
          aria-label="검색 (준비 중)"
          disabled
          title="준비 중이에요"
        />
      </div>
      {demo && <span className="text-xs text-amber-200 border border-amber-300/60 rounded-full px-3 py-1 whitespace-nowrap">서버 없이 데모로 실행 중</span>}
      <UserMenu />
    </header>
  );
}

function SideTitle({ children }) { return <div className="text-xs font-bold text-gray-500 px-3 pt-4 pb-2">{children}</div>; }
function SideItem({ m }) {
  const active = useNavStore((s) => s.current === m.id);
  const setCurrent = useNavStore((s) => s.setCurrent);
  return (
    <button
      onClick={() => setCurrent(m.id)}
      aria-current={active ? 'page' : undefined}
      className={`w-full flex items-center gap-3 px-3 h-10 rounded-lg text-left text-[15px] ${
        active ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-gray-700 hover:bg-gray-50'
      }`}
    >
      <span className={`w-4 h-4 rounded ${active ? 'bg-indigo-500' : 'bg-gray-300'}`} />
      {m.label}
    </button>
  );
}

function Sidebar() {
  const { projects, currentId, switchTo } = useProjectStore();
  const proj = projects[currentId];
  return (
    <nav aria-label="메인 메뉴" className="w-60 bg-white border-r border-gray-200 p-3 shrink-0 overflow-y-auto">
      <SideTitle>워크스페이스</SideTitle>
      {NAV_WORKSPACE.map((m) => <SideItem key={m.id} m={m} />)}

      <div className="mt-3 pt-1 border-t border-gray-100" />
      <SideTitle>프로젝트</SideTitle>
      <select
        value={currentId}
        aria-label="프로젝트 선택"
        onChange={(e) => switchTo(e.target.value)}
        className="w-full h-10 mb-2 rounded-lg border border-gray-500 bg-white px-2 text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
      >
        {Object.values(projects).map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}
      </select>
      {NAV_PROJECT.map((m) => <SideItem key={m.id} m={m} />)}

      {proj.modules.length > 0 && (
        <>
          <SideTitle>{proj.short} 전용</SideTitle>
          {proj.modules.map((m) => <SideItem key={m.id} m={m} />)}
        </>
      )}
    </nav>
  );
}

function Card({ title, children, className = '' }) {
  return (
    <section className={`bg-white border border-gray-200 rounded-xl p-5 ${className}`}>
      {title && <h2 className="font-bold mb-3">{title}</h2>}
      {children}
    </section>
  );
}

function StatCard({ label, value, sub }) {
  return (
    <Card>
      <div className="text-sm text-gray-500">{label}</div>
      <div className="text-3xl font-bold mt-2">{value}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </Card>
  );
}

const PHASES = ['기획', '설계', '개발', '테스트', '배포'];

function Badge({ children, tone = 'gray' }) {
  const tones = {
    gray: 'bg-gray-100 text-gray-600', red: 'bg-red-50 text-red-700',
    amber: 'bg-amber-50 text-amber-700', green: 'bg-green-50 text-green-700', indigo: 'bg-indigo-50 text-indigo-700',
  };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

function DataTable({ head, rows }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="bg-gray-50 text-left text-gray-500">
        {head.map((h) => <th key={h} scope="col" className="p-2 font-medium">{h}</th>)}
      </tr></thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-gray-100">
            {r.map((c, j) => <td key={j} className="p-2">{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

// F-6: 개요에 들어올 때 최근 내보내기(최신 승인 설계, 결과 미반영)의 결과 파일을 한 번씩 확인한다. 반영되면 진행률이 바로 오른다. 실패는 조용히 넘긴다.
async function syncOverviewResults(pid) {
  try {
    const l = await api('GET', `/projects/${pid}/designs`);
    const did = l?.approved?.id; if (!Number.isInteger(did)) return;
    const h = await api('GET', `/projects/${pid}/designs/${did}/handoffs`);
    let changed = false;
    for (const it of (Array.isArray(h.items) ? h.items : []).slice(0, 3).filter((x) => Number.isInteger(x.id) && !x.result)) {
      const r = await api('POST', `/projects/${pid}/designs/${did}/handoffs/${it.id}/sync`);
      if (r.state === 'applied') changed = true;
    }
    if (changed) useIssueStore.getState().reload(String(pid));
  } catch { /* 연결 실패·설계 꺼짐·한도: 개요는 그대로 */ }
}

function OverviewPage() {
  const proj = useProject();
  const syncPid = useProjectStore((s) => s.currentId);
  useEffect(() => { if (syncPid && canUseApi && !isDemo()) syncOverviewResults(syncPid); }, [syncPid]);
  const issues = useIssues();
  const total = issues.length;
  const done = issues.filter((i) => i.status === 'done').length;
  const open = total - done;
  const now = proj.phaseIdx;
  return (
    <>
      <div className="text-sm text-gray-600 mb-4 font-bold">{proj.name}</div>
      <div className="grid grid-cols-3 gap-4">
        <StatCard label="전체 진행률" value={`${total ? Math.round((done / total) * 100) : 0}%`} sub={`${PHASES[now]} 단계 진행 중`} />
        <StatCard label="열린 이슈" value={open} sub={`전체 ${total}건 중 ${done}건 완료`} />
        <StatCard label="다음 마일스톤" value={proj.milestone[0]} sub={proj.milestone[1]} />
      </div>
      <Card title="프로젝트 단계" className="mt-5">
        <div className="flex items-center">
          {PHASES.map((p, i) => (
            <React.Fragment key={p}>
              <div className="flex flex-col items-center gap-1.5" aria-current={i === now ? 'step' : undefined}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                  i < now ? 'bg-indigo-600 text-white' : i === now ? 'bg-white border-2 border-indigo-600 text-indigo-700' : 'bg-gray-200 text-gray-700'
                }`}>{i < now ? '✓' : i + 1}</div>
                <span className={`text-xs ${i === now ? 'font-bold text-indigo-700' : 'text-gray-500'}`}>{p}</span>
              </div>
              {i < PHASES.length - 1 && <div className={`flex-1 h-0.5 mb-5 mx-2 ${i < now ? 'bg-indigo-500' : 'bg-gray-200'}`} />}
            </React.Fragment>
          ))}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-4 mt-5">
        <Card title="프로젝트 목표">
          <ul className="text-sm text-gray-700 space-y-2 list-disc pl-5">
            {proj.goals.map((g) => <li key={g}>{g}</li>)}
          </ul>
          <div className="text-xs text-gray-500 mt-3">배경: {proj.background}</div>
        </Card>
        <Card title="최근 활동">
          <ul className="text-sm text-gray-700 space-y-2">
            {proj.activity.map(([d, t], i) => <li key={i}><span className="text-gray-500 mr-2">{d}</span>{t}</li>)}
          </ul>
        </Card>
      </div>
    </>
  );
}

function RequirementsPage() {
  const proj = useProject();
  const P = { 높음: 'red', 중간: 'amber', 낮음: 'gray' };
  const S = { 확정: 'green', 검토: 'indigo', 초안: 'gray' };
  const rows = proj.requirements.map(([id, t, p, s]) => [<span className="text-gray-500">{id}</span>, t, <Badge tone={P[p]}>{p}</Badge>, <Badge tone={S[s]}>{s}</Badge>]);
  return <Card title="요구사항 목록"><DataTable head={['ID', '요구사항', '우선순위', '상태']} rows={rows} /></Card>;
}

function ArchBox({ t, sub, tone = 'bg-white' }) {
  return (
    <div className={`${tone} border border-gray-300 rounded-lg px-4 py-3 text-center`}>
      <div className="font-bold text-sm">{t}</div>
      <div className="text-xs text-gray-500 mt-0.5">{sub}</div>
    </div>
  );
}
const ArchArrow = () => <div aria-hidden="true" className="text-center text-gray-400 leading-none py-1">↓</div>;

function ArchitecturePage() {
  const proj = useProject();
  const a = proj.arch;
  return (
    <Card title={`시스템 구성 — ${proj.short}`}>
      <div className="max-w-xl mx-auto">
        <ArchBox t={a.top[0]} sub={a.top[1]} tone="bg-indigo-50" />
        <ArchArrow />
        <ArchBox t={a.mid[0]} sub={a.mid[1]} />
        <ArchArrow />
        <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${a.bottom.length}, minmax(0, 1fr))` }}>
          {a.bottom.map(([t, sub]) => <ArchBox key={t} t={t} sub={sub} />)}
        </div>
        <div className="text-xs text-gray-500 mt-3 text-center">{a.note}</div>
      </div>
    </Card>
  );
}

function ScreensPage() {
  const proj = useProject();
  const tone = { '시안 완료': 'green', '작업 중': 'indigo' };
  return (
    <Card title="화면 목록">
      <div className="grid grid-cols-3 gap-4">
        {proj.screens.map(([n, st]) => (
          <div key={n} className="border border-gray-200 rounded-lg overflow-hidden">
            <div className="h-28 bg-gray-100 flex items-center justify-center text-gray-600 text-xs">와이어프레임</div>
            <div className="p-3 text-sm flex justify-between gap-2"><span>{n}</span><Badge tone={tone[st] ?? 'gray'}>{st}</Badge></div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function SchedulePage() {
  const now = useProject().phaseIdx;
  const pos = [[0, 20], [20, 25], [45, 30], [75, 15], [90, 10]];
  return (
    <Card title="간트 차트 (주 단위)">
      <div className="space-y-3">
        {PHASES.map((n, i) => (
          <div key={n} className="flex items-center gap-3 text-sm">
            <span className="w-14 text-gray-600">{n}</span>
            <div className="flex-1 h-6 bg-gray-50 rounded relative">
              <div className={`absolute h-6 rounded ${i < now ? 'bg-indigo-300' : i === now ? 'bg-indigo-500' : 'bg-gray-300'}`} style={{ left: `${pos[i][0]}%`, width: `${pos[i][1]}%` }} />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function TypeIcon({ type }) {
  // 색만으로 구분하지 않도록 글자(S/B/T)를 함께 넣고, 스크린리더용 이름을 단다
  return <span role="img" aria-label={TYPES[type][0]} title={TYPES[type][0]} className={`inline-flex items-center justify-center w-4 h-4 rounded-sm shrink-0 text-[10px] leading-none font-bold text-white ${TYPES[type][1]}`}><span aria-hidden="true">{TYPES[type][2]}</span></span>;
}
function Avatar({ name }) {
  const none = name === '미지정';
  return (
    <span title={name} className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${none ? 'bg-gray-200 text-gray-600' : 'bg-indigo-200 text-indigo-800'}`}>
      {none ? '?' : name[0]}
    </span>
  );
}
const PRIORITY_TONE = { 높음: 'red', 중간: 'amber', 낮음: 'gray' };

function IssueCard({ issue }) {
  const select = useIssueStore((s) => s.select);
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData('text/plain', issue.id)}
      onClick={() => select(issue.id)}
      role="button" tabIndex={0} data-issue-id={issue.id}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(issue.id); } }}
      className="bg-white rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 border border-gray-200 p-3 text-sm shadow-sm cursor-grab active:cursor-grabbing hover:border-indigo-300"
    >
      <div className="mb-2">{issue.title}</div>
      <div className="flex items-center gap-2">
        <TypeIcon type={issue.type} />
        <span className="text-xs text-gray-500">{issue.id}</span>
        <span className="ml-auto flex items-center gap-2">
          <Badge tone={PRIORITY_TONE[issue.priority]}>{issue.priority}</Badge>
          <Avatar name={issue.assignee} />
        </span>
      </div>
    </div>
  );
}

function BoardPage() {
  const issues = useIssues();
  const proj = useProject();
  const move = useIssueStore((s) => s.move);
  const [over, setOver] = useState(null);
  const sprint = issues.filter((i) => i.sprint === 'S1');
  return (
    <>
      <div className="flex items-center gap-3 mb-4 text-sm">
        <Badge tone="indigo">Sprint 1</Badge>
        <span className="text-gray-600">{proj.sprint} · 이슈 {sprint.length}건</span>
      </div>
      <p className="text-sm text-gray-600 mb-4">카드를 열어 상태를 바꿀 수 있어요. 마우스로 끌어서 옮길 수도 있어요.</p>
      <div className="grid grid-cols-3 gap-4 items-start">
        {STATUSES.map((st) => {
          const cards = sprint.filter((i) => i.status === st.id);
          return (
            <div
              key={st.id}
              onDragOver={(e) => { e.preventDefault(); setOver(st.id); }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); move(e.dataTransfer.getData('text/plain'), st.id); setOver(null); }}
              className={`rounded-xl p-3 min-h-[320px] transition-colors ${over === st.id ? 'bg-indigo-100' : 'bg-gray-200/60'}`}
            >
              <div className="text-xs font-bold text-gray-600 mb-3 px-1 tracking-wide">
                {st.label} <span className="text-gray-600 font-normal">{cards.length}</span>
              </div>
              <div className="space-y-2">{cards.map((c) => <IssueCard key={c.id} issue={c} />)}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}

function BacklogPage() {
  const issues = useIssues();
  const { select, add } = useIssueStore();
  const adding = useIssueStore((s) => s.adding);
  const [title, setTitle] = useState('');
  const [titleErr, setTitleErr] = useState(false);
  const groups = [
    { key: 'S1', name: 'Sprint 1', list: issues.filter((i) => i.sprint === 'S1') },
    { key: null, name: '백로그', list: issues.filter((i) => !i.sprint) },
  ];
  const st = Object.fromEntries(STATUSES.map((x) => [x.id, x.label]));
  const stTone = { todo: 'gray', doing: 'indigo', done: 'green' };
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <Card key={g.name}>
          <div className="flex items-center gap-2 mb-3">
            <h2 className="font-bold">{g.name}</h2>
            <span className="text-sm text-gray-500">이슈 {g.list.length}건</span>
          </div>
          <div className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
            {g.list.map((i) => (
              <div key={i.id} onClick={() => select(i.id)} role="button" tabIndex={0} data-issue-id={i.id} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select(i.id); } }} className="flex items-center gap-3 px-3 h-11 text-sm hover:bg-gray-50 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500">
                <TypeIcon type={i.type} />
                <span className="text-gray-500 w-14 shrink-0">{i.id}</span>
                <span className={`flex-1 truncate ${i.status === 'done' ? 'line-through text-gray-500' : ''}`}>{i.title}</span>
                <Badge tone={stTone[i.status]}>{st[i.status]}</Badge>
                <Badge tone={PRIORITY_TONE[i.priority]}>{i.priority}</Badge>
                <Avatar name={i.assignee} />
              </div>
            ))}
            {!g.list.length && <div className="px-3 h-11 flex items-center text-sm text-gray-500">이슈가 없습니다</div>}
          </div>
          {g.key === null && (
            <form
              className="mt-3 flex gap-2"
              aria-busy={adding > 0}
              onSubmit={(e) => {
                e.preventDefault();
                if (adding > 0) return; // 응답을 기다리는 동안 중복 제출 방지
                // 실패하면 입력값을 되돌려 놓는다(그 사이 새로 입력한 게 없을 때만)
                if (add(title, null, {}, (t) => setTitle((cur) => cur || t))) { setTitle(''); setTitleErr(false); } else setTitleErr(true);
              }}
            >
              <input
                value={title}
                onChange={(e) => { setTitle(e.target.value); setTitleErr(false); }}
                placeholder="+ 이슈 만들기 (제목 입력 후 Enter)"
                aria-label="새 이슈 제목"
                readOnly={adding > 0}
                maxLength={200}
                aria-invalid={titleErr}
                className="flex-1 h-9 rounded-lg border border-gray-500 px-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500"
              />
            </form>
          )}
          {g.key === null && adding > 0 && <div role="status" className="mt-1.5 text-xs text-gray-600">이슈 {adding}건 추가 중…</div>}
          {g.key === null && titleErr && <div role="alert" className="mt-1.5 text-xs text-red-700">이슈 제목을 입력해주세요.</div>}
        </Card>
      ))}
    </div>
  );
}

function IssueField({ label, id, children }) {
  return (
    <div className="flex items-center text-sm py-2">
      <label htmlFor={id} className="w-20 text-gray-500">{label}</label>{children}
    </div>
  );
}

function IssueDetail() {
  const issues = useIssues();
  const { selectedId, select, update, remove } = useIssueStore();
  const issue = issues.find((i) => i.id === selectedId);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => { setConfirmDel(false); setDeleting(false); }, [selectedId]);
  useEffect(() => {
    const h = (e) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      // 패널 밖의 입력창(채팅 등)에서 입력 중이면 패널을 닫지 않는다
      const t = e.target;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.closest('[data-issue-panel]')) return;
      select(null);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  // 포커스: 열릴 때 제목 입력으로 옮기고, 닫을 때 연 카드·행으로 되돌린다 (카드가 다른 열로 옮겨져 다시 그려졌으면 이슈 id로 찾는다)
  const titleRef = useRef(null);
  const openId = issue?.id;
  useEffect(() => {
    if (!openId) return;
    const opener = document.activeElement;
    const openerId = opener?.getAttribute?.('data-issue-id');
    titleRef.current?.focus();
    return () => {
      // 포커스가 이미 다른 곳(사이드바 등)에 가 있으면 건드리지 않는다. 패널 안에 있거나 사라졌을 때만 되돌린다
      const cur = document.activeElement;
      if (cur && cur !== document.body && !cur.closest('[data-issue-panel]')) return;
      const el = opener?.isConnected ? opener : (openerId && document.querySelector(`[data-issue-id="${openerId}"]`));
      if (el && el !== document.body) el.focus();
    };
  }, [openId]);
  // 제목은 비울 수 없다: 비우는 동안은 이전 제목을 유지하고 안내만 보여준다
  const [draft, setDraft] = useState(null);
  useEffect(() => { setDraft(null); }, [openId]);
  if (!issue) return null;
  const titleEmpty = draft !== null && !draft.trim();
  const sel = 'h-8 rounded-md border border-gray-500 bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500';
  return (
    // 비모달 패널(뒤 화면도 계속 쓸 수 있음)이라 dialog/aria-modal 대신 complementary 로 둔다. Esc·닫기 버튼으로 닫는다.
    <div role="complementary" data-issue-panel aria-label={`이슈 상세 ${issue.id}`} className="fixed top-16 bottom-0 right-[400px] w-[420px] bg-white border-l border-gray-200 shadow-xl z-20 flex flex-col">
      <div className="h-12 px-5 flex items-center gap-2 border-b border-gray-200 text-sm">
        <TypeIcon type={issue.type} />
        <span className="text-gray-500">{issue.id}</span>
        <button onClick={() => select(null)} className="ml-auto w-9 h-9 -mr-2 rounded-md text-gray-500 hover:text-gray-800 hover:bg-gray-100 text-lg leading-none" aria-label="닫기">✕</button>
      </div>
      <div className="flex-1 overflow-y-auto p-5">
        <input
          ref={titleRef}
          value={draft ?? issue.title}
          aria-label="이슈 제목"
          maxLength={200}
          aria-invalid={titleEmpty}
          aria-describedby={titleEmpty ? 'iss-title-err' : undefined}
          onChange={(e) => { setDraft(e.target.value); if (e.target.value.trim()) update(issue.id, { title: e.target.value }); }}
          onBlur={() => setDraft(null)}
          className="w-full text-xl font-bold rounded-md px-2 py-1 -mx-2 hover:bg-gray-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none"
        />
        {titleEmpty && <div id="iss-title-err" role="alert" className="mt-1 text-xs text-red-700">제목은 비울 수 없어요. 이전 제목을 유지해요.</div>}
        <div className="mt-4 text-sm font-bold">설명</div>
        <textarea
          rows={5}
          value={issue.desc}
          aria-label="이슈 설명"
          maxLength={5000}
          onChange={(e) => update(issue.id, { desc: e.target.value })}
          placeholder="설명을 추가하세요…"
          className="mt-1 w-full resize-none rounded-lg border border-gray-200 p-3 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500"
        />
        <div className="mt-4 border-t border-gray-100 pt-2">
          <IssueField label="상태" id="iss-status">
            <select id="iss-status" className={sel} value={issue.status} onChange={(e) => update(issue.id, { status: e.target.value })}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </IssueField>
          <IssueField label="유형" id="iss-type">
            <select id="iss-type" className={sel} value={issue.type} onChange={(e) => update(issue.id, { type: e.target.value })}>
              {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
          </IssueField>
          <IssueField label="우선순위" id="iss-priority">
            <select id="iss-priority" className={sel} value={issue.priority} onChange={(e) => update(issue.id, { priority: e.target.value })}>
              {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </IssueField>
          <IssueField label="담당자" id="iss-assignee">
            <select id="iss-assignee" className={sel} value={issue.assignee} onChange={(e) => update(issue.id, { assignee: e.target.value })}>
              {ASSIGNEES.map((a) => <option key={a}>{a}</option>)}
            </select>
          </IssueField>
          <IssueField label="스프린트" id="iss-sprint">
            <select id="iss-sprint" className={sel} value={issue.sprint ?? ''} onChange={(e) => update(issue.id, { sprint: e.target.value || null })}>
              <option value="">백로그</option>
              <option value="S1">Sprint 1</option>
            </select>
          </IssueField>
        </div>
        <div className="mt-4 border-t border-gray-100 pt-4">
          {!confirmDel ? (
            <button onClick={() => setConfirmDel(true)} className="h-9 px-4 rounded-lg border border-red-300 text-sm font-bold text-red-700 hover:bg-red-50">이슈 삭제</button>
          ) : (
            <div role="alert" className="rounded-lg bg-red-50 p-3">
              <p className="text-sm text-red-700">{issue.id}을(를) 삭제할까요? 되돌릴 수 없어요.</p>
              <div className="mt-2 flex gap-2">
                <button
                  disabled={deleting}
                  onClick={async () => { setDeleting(true); const ok = await remove(issue.id); setDeleting(false); if (ok) document.querySelector('main')?.focus(); }}
                  className="h-9 px-4 rounded-lg bg-red-700 text-white text-sm font-bold hover:bg-red-800 disabled:opacity-70"
                >{deleting ? '삭제 중…' : '삭제'}</button>
                <button onClick={() => setConfirmDel(false)} disabled={deleting} className="h-9 px-4 rounded-lg border border-gray-500 text-sm text-gray-700 bg-white disabled:opacity-70">취소</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// 외부 링크는 http(s)만 허용 (javascript: 등 차단). 링크가 데이터로 들어오게 되어도 안전하도록 항상 이 헬퍼를 거친다.
const safeUrl = (u) => (/^https?:\/\//i.test(u) ? u : undefined);

function Src({ href, children }) { return <a href={safeUrl(href)} target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">{children}</a>; }

function KmaResearchCard() {
  return (
    <Card title="기상청 특보 기준·API 조사 결과 (PRJ-4)">
      <DataTable
        head={['특보', '주의보', '경보']}
        rows={[
          ['호우', '3시간 60㎜ 이상 또는 12시간 110㎜ 이상 예상', '3시간 90㎜ 이상 또는 12시간 180㎜ 이상 예상'],
          ['강풍(육상)', '풍속 14m/s 이상 또는 순간 20m/s 이상', '풍속 21m/s 이상 또는 순간 26m/s 이상'],
          ['강풍(산지)', '풍속 17m/s 이상 또는 순간 25m/s 이상', '풍속 24m/s 이상 또는 순간 30m/s 이상'],
        ]}
      />
      <ul className="text-sm text-gray-700 mt-4 space-y-1.5 list-disc pl-5">
        <li>이전 시안의 "24시간 강수 50㎜ 이상"은 공식 기준이 아니어서 위 기준으로 교체했어요.</li>
        <li>일부 블로그는 호우 기준을 12시간 60/90㎜로 소개하지만 공식 기준과 달라요.</li>
        <li>캠핑장은 산지에 많아서 강풍은 산지 기준(17/25)이 더 맞을 수 있어요. 위치별 적용 방식은 PRJ-7에서 정해요.</li>
        <li>기상청 단기예보 조회서비스: 개발계정 트래픽 1만 건, 운영계정은 활용사례 등록 후 증설 신청. 순간 호출 제한 사례도 있어 서버 캐시가 필요해요.</li>
        <li>기상특보 조회서비스: 개발계정 트래픽 1만 건, 응답은 XML/JSON이에요. 한도 단위(일/월)는 공식 문서에 없어 활용신청 후 확인하고(PRJ-11), 특보구역코드와 행정구역은 매칭표를 직접 만들어야 해요.</li>
      </ul>
      <div className="text-xs text-gray-600 mt-3">
        출처: <Src href="https://www.weather.go.kr/w/forecast/guide/standard.do">기상청 날씨누리 특보 발표기준</Src> · <Src href="https://www.data.go.kr/data/15084084/openapi.do">공공데이터포털 기상청 단기예보 조회서비스</Src>
      </div>
    </Card>
  );
}

function DocsPage() {
  const proj = useProject();
  return (
    <div className="space-y-5">
      <Card title="문서"><DataTable head={['이름', '분류', '수정일']} rows={proj.docs} /></Card>
      {proj.extras.includes('kma') && <KmaResearchCard />}
    </div>
  );
}

/* ───────── 오늘의 뉴스 (2026-12-06 수집 스냅샷) ───────── */
const NEWS_DATE = '2026-12-06 (일)';
const NEWS_HUB = 'https://example.invalid/news/hub';
const NEWS = [
  { id: 'n1', cat: '날씨·재난', title: "'겨울 물폭탄'에 강풍·낙뢰까지…정전·결항·빗길 사고 잇따라", sum: '주말 사이 여러 지역에 이례적인 겨울 폭우가 내려 정전, 항공편 결항, 빗길 사고 피해가 이어졌다.', url: 'https://example.invalid/news/n1', src: '예시 뉴스' },
  { id: 'n2', cat: '사고', title: '가나군 불어난 강물에 캠핑카 3대 고립 후 구조', sum: '6일 오전 가나군 다라면에서 캠핑카 3대가 불어난 강물에 고립됐다가 구조됐다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n4', cat: '사고', title: '가상시 6중 추돌 사고로 14명 경상', sum: '궂은 날씨 속 6중 추돌 사고로 14명이 경상을 입었다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n5', cat: '경제·산업', title: '가상교통공사, 3개 노조와 임단협 타결…지하철 1~8호선 정상 운행', sum: '노조 3곳과 임금·단체협약에 합의하면서 가상시 지하철 1~8호선이 정상 운행한다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n6', cat: '경제·산업', title: '가나건설, 다라 아파트 부실시공 영업정지 사전통지…회사 "적법 시공"', sum: '회사는 적법하게 시공했다고 밝혔다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n7', cat: '정치', title: '북측 매체 "지도자 방중으로 북중 관계 새 단계"', sum: '북측 관영 매체가 지도자의 중국 방문을 다룬 사설을 1면에 싣고 북중 관계가 새로운 단계에 들어섰다고 보도했다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n8', cat: '정치', title: '국회 쟁점 법안 공방…가상당 사법부 수장 탄핵 중단 촉구 단식', sum: '여야가 쟁점 법안 처리를 두고 공방을 벌이는 가운데 가상당이 탄핵 중단을 촉구하며 단식에 들어갔다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
];
const CAT_TONE = { '날씨·재난': 'indigo', '사고': 'red', '경제·산업': 'amber', '정치': 'gray', '사회': 'gray', '기타': 'gray' };
const KEYWORDS = [['겨울 폭우', 3], ['캠핑 안전', 2], ['시공 품질·산업재해', 2], ['대중교통 운행', 1], ['북중 관계', 1]];

function NewsPage() {
  const demo = useAuthStore((s) => s.demo);
  const N = useNewsStore();
  const [cat, setCat] = useState('전체');
  const [kw, setKw] = useState(null);
  const [demoMsg, setDemoMsg] = useState('');
  useEffect(() => { if (!useAuthStore.getState().demo) useNewsStore.getState().load(useNewsStore.getState().items.length > 0); }, []);

  // 데모 모드(또는 "오프라인 샘플 보기")는 위 NEWS 스냅샷을 쓴다
  const snapshot = demo || N.sample;
  const items = snapshot ? NEWS.map((n) => ({ ...n, publishedAt: '', keywords: [], alsoIn: [] })) : N.items;
  const keywords = snapshot ? KEYWORDS.map(([k, n]) => ({ k, n })) : N.keywords;
  const sources = snapshot ? [] : N.sources;
  const okCount = sources.filter((x) => x.ok).length;
  const failed = sources.filter((x) => !x.ok);
  const allFailed = sources.length > 0 && failed.length === sources.length;
  const partial = failed.length > 0 && !allFailed;
  const refreshing = !snapshot && N.refreshing;
  const locked = !snapshot && N.lockUntil > 0;
  const firstLoading = !snapshot && (N.phase === 'idle' || N.phase === 'loading');
  const neverCollected = !snapshot && N.phase === 'ready' && N.updatedAt === null && items.length === 0;
  const stale = !snapshot && (N.phase === 'stale' || (allFailed && items.length > 0));
  const noData = !snapshot && !firstLoading && !neverCollected && items.length === 0 && (N.phase === 'failed' || allFailed);
  const emptyToday = !snapshot && N.phase === 'ready' && !allFailed && N.updatedAt !== null && items.length === 0;

  const catCount = (c) => items.filter((n) => (kw === null || n.keywords.includes(kw)) && (c === '전체' || n.cat === c)).length;
  const list = items.filter((n) => (cat === '전체' || n.cat === cat) && (kw === null || n.keywords.includes(kw)));
  const cats = ['전체', ...Object.keys(CAT_TONE)];
  const filterEmpty = items.length > 0 && list.length === 0;
  const resetFilter = () => { setCat('전체'); setKw(null); };

  let status;
  if (snapshot) status = `데모 스냅샷 · ${NEWS_DATE.slice(0, 10)} 수집 · 자동 갱신 꺼짐`;
  else if (firstLoading) status = '뉴스를 가져오는 중이에요…';
  else if (refreshing) status = `뉴스를 가져오는 중이에요… 출처 ${N.progress?.done ?? 0}/${N.progress?.total ?? sources.length}`;
  else if (noData || neverCollected) status = '아직 가져온 뉴스가 없어요';
  else status = null;
  const onRefresh = () => {
    if (snapshot) return setDemoMsg('데모에서는 새로 가져오지 않아요.');
    if (!refreshing && !firstLoading && !locked) useNewsStore.getState().refresh();
  };
  const busy = refreshing || firstLoading;

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap text-sm text-gray-600 mb-4">
        <div role="status" aria-live="polite" aria-busy={busy} className="flex items-center gap-2 flex-1 min-w-0">
          {busy && <span aria-hidden="true" className="text-indigo-600 font-bold motion-safe:animate-pulse">⟳</span>}
          {status ?? (
            <span>마지막 갱신 <time dateTime={N.updatedAt ?? undefined}>{fmtTime(N.updatedAt)}</time> · 출처 {sources.length}곳 중 {okCount}곳 성공{N.newIds.length > 0 && ` · 새 기사 ${N.newIds.length}건`}</span>
          )}
          {stale && <Badge tone="amber">오래된 정보일 수 있어요</Badge>}
          {(demoMsg || N.wait) && <span className="text-amber-800">{snapshot ? demoMsg : N.wait}</span>}
        </div>
        <button onClick={onRefresh} aria-disabled={busy || snapshot || locked} aria-label="뉴스 새로고침" className={`${btnSecondary} ${busy || snapshot || locked ? 'opacity-60 cursor-not-allowed' : ''}`}>{busy ? '가져오는 중…' : '새로고침'}</button>
      </div>

      {firstLoading && <NewsSkeleton />}

      {neverCollected && (
        <NewsCenter big="…" title="서버가 첫 수집을 준비하고 있어요" lines={['서버를 켠 뒤 10초쯤 지나면 첫 수집이 시작돼요.']}>
          <button onClick={onRefresh} className={btnPrimary}>다시 시도</button>
        </NewsCenter>
      )}

      {noData && (
        <NewsCenter
          big={N.failKind === 'timeout' ? '…' : '!'}
          title={N.failKind === 'timeout' ? '응답이 오래 걸려요' : '뉴스를 가져오지 못했어요'}
          lines={N.failKind === 'timeout' ? ['잠시 후 다시 시도해주세요. (15초 안에 응답이 없었어요)', '작업 중인 내용은 그대로예요.'] : ['서버나 네트워크에 문제가 있을 수 있어요.', '작업 중인 내용은 그대로예요.']}
        >
          <button onClick={() => useNewsStore.getState().load()} className={btnPrimary}>다시 시도</button>
          <button onClick={() => useNewsStore.getState().showSample()} className={btnSecondary}>오프라인 샘플 보기</button>
        </NewsCenter>
      )}

      {stale && (
        <div role="alert" className={`rounded-lg border px-4 py-3 text-sm mb-4 ${BANNER.error}`}>
          <p className="font-bold">{N.phase === 'stale' ? (N.failKind === 'timeout' ? '응답이 오래 걸려요.' : '뉴스를 가져오지 못했어요.') : '언론사 출처 모두 새 기사를 가져오지 못하고 있어요.'} {fmtTime(N.updatedAt)}에 가져온 기사를 보여드려요.</p>
          <p className="mt-0.5">{N.phase === 'stale' ? '서버나 네트워크에 문제가 있을 수 있어요.' : '잠시 뒤 다시 시도해주세요. 계속되면 출처 쪽 문제일 수 있어요.'}</p>
          <button onClick={() => useNewsStore.getState().load()} className={`${btnPrimary} mt-2`}>다시 시도</button>
        </div>
      )}

      {partial && !stale && (
        <div role="status" className={`rounded-lg border px-4 py-3 text-sm mb-4 ${BANNER.warn}`}>
          <p className="font-bold"><span className="sr-only">경고: </span>출처 {sources.length}곳 중 {failed.length}곳을 가져오지 못했어요.</p>
          <p className="mt-0.5">{failed.map((x) => x.name).join(', ')} · 가져온 기사 {items.length}건은 아래에 그대로 있어요.</p>
          <div className="mt-2 flex gap-2 items-start flex-wrap">
            <button onClick={onRefresh} aria-disabled={busy} className={btnPrimary}>실패한 출처만 다시 시도</button>
            <details className="text-xs">
              <summary className="cursor-pointer h-8 inline-flex items-center px-3 rounded-lg border border-amber-700 bg-white">자세히</summary>
              <ul className="mt-2 space-y-0.5">{failed.map((x) => <li key={x.id}>{x.name}: {srcReason(x.lastError)}</li>)}</ul>
            </details>
          </div>
        </div>
      )}

      {!firstLoading && !neverCollected && !noData && (
        <>
          {emptyToday ? null : (keywords.some((x) => x.n > 0) ? (
            <Card className="mb-5">
              <div className="flex items-center gap-2 mb-3">
                <h2 className="font-bold">오늘의 핵심 키워드</h2>
                <span className="text-xs text-gray-600">{snapshot ? `${NEWS_DATE} 수집 스냅샷` : N.date}</span>
              </div>
              <div role="group" aria-label="키워드 필터" className="flex flex-wrap gap-2">
                {keywords.map(({ k, n }) => (
                  <button key={k} aria-pressed={kw === k} onClick={() => setKw(kw === k ? null : k)} disabled={snapshot}
                    className={`px-3 py-1 rounded-full text-sm ${kw === k ? 'bg-indigo-700 text-white' : 'bg-indigo-50 text-indigo-800'} ${snapshot ? 'cursor-default' : 'hover:bg-indigo-100'}`}>{k} <b className="ml-1">{n}</b></button>
                ))}
              </div>
              {snapshot && <p className="text-sm text-gray-600 mt-3">전국 겨울 폭우로 정전·결항·캠핑 사고가 겹쳤고, 산업 현장에서는 시공 품질과 안전사고 이슈가 이어졌어요. 야외활동 안전과 재난 정보 통합이 오늘의 공통 주제예요.</p>}
            </Card>
          ) : <p className="text-sm text-gray-600 mb-4">핵심 키워드를 만들 만큼 기사가 모이지 않았어요.</p>)}

          {emptyToday ? (
            <div role="status" className="bg-white border border-gray-200 rounded-xl text-center py-12">
              <div aria-hidden="true" className="text-3xl text-gray-600">∅</div>
              <p className="font-bold mt-2">오늘 새로 올라온 기사가 없어요.</p>
              <p className="text-sm text-gray-600 mt-1">마지막 확인 {fmtTime(N.updatedAt)}</p>
              <button onClick={onRefresh} className={`${btnSecondary} mt-4`}>새로고침</button>
            </div>
          ) : (
            <>
              <div role="group" aria-label="분류 필터" className="flex gap-2 mb-4 flex-wrap">
                {cats.map((c) => (
                  <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}
                    className={`px-3 h-8 rounded-full text-sm ${cat === c ? 'bg-indigo-600 text-white' : 'bg-white border border-gray-500 text-gray-700 hover:bg-gray-50'}`}>{c}{c !== '전체' && items.length > 0 ? ` ${catCount(c)}` : ''}</button>
                ))}
              </div>
              <p role="status" className="sr-only">{cat === '전체' ? '전체' : cat} 기사 {list.length}건</p>
              {filterEmpty ? (
                <div role="status" className="bg-white border border-gray-200 rounded-xl text-center py-12">
                  <p className="font-bold">'{cat !== '전체' ? cat : kw}' 기사가 아직 없어요.</p>
                  <p className="text-sm text-gray-600 mt-1">다른 분류를 고르거나 전체 기사를 확인해보세요.</p>
                  <button onClick={resetFilter} className={`${btnPrimary} mt-4`}>전체 보기</button>
                </div>
              ) : (
                <div aria-busy={refreshing} className={`space-y-3 ${refreshing ? 'opacity-60' : ''}`}>
                  {list.map((n) => <NewsCard key={n.id} n={n} fresh={N.newIds.includes(n.id)} />)}
                </div>
              )}
            </>
          )}
          <p className="text-xs text-gray-600 mt-4">목록 페이지의 제목·요약을 정리한 것이라 세부 내용은 원문에서 확인해주세요.</p>
          <p className="text-xs text-gray-600 mt-1">뉴스 원문의 저작권은 각 언론사에 있어요.</p>
        </>
      )}
    </>
  );
}

const BANNER = {
  warn: 'border-amber-300 bg-amber-50 text-amber-800',
  error: 'border-red-300 bg-red-50 text-red-800',
};
const btnPrimary = 'h-8 px-3 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-600';
const btnSecondary = 'h-8 px-3 rounded-lg border border-gray-500 bg-white text-gray-700 text-sm hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-indigo-600';

function NewsCard({ n, fresh }) {
  // 개별 기사 주소가 없거나(허브 링크) http(s)가 아니면 링크 대신 "출처 확인 필요"
  const href = n.url === NEWS_HUB ? undefined : safeUrl(n.url);
  const when = fmtTime(n.publishedAt);
  return (
    <Card>
      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
        <Badge tone={CAT_TONE[n.cat] ?? 'gray'}>{n.cat}</Badge>
        <span className="text-xs text-gray-600">{n.src}{when ? ` · ${when}` : ''}</span>
        {fresh && <Badge tone="indigo">신규</Badge>}
        <span className="ml-auto">
          {href ? <span aria-hidden="true" className="text-xs font-semibold text-indigo-700">원문 보기 ↗</span> : <Badge tone="amber">출처 확인 필요</Badge>}
        </span>
      </div>
      {href
        ? <a href={href} target="_blank" rel="noreferrer" aria-label={`${n.title} (새 창에서 열림)`} className="font-bold text-gray-900 hover:text-indigo-700 hover:underline underline-offset-2">{n.title}</a>
        : <div className="font-bold">{n.title}</div>}
      {n.sum && <p className="text-sm text-gray-700 mt-1">{n.sum}</p>}
      {n.keywords.length > 0 && <div className="flex gap-1.5 flex-wrap mt-2">{n.keywords.map((k) => <span key={k} className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 text-xs">{k}</span>)}</div>}
      {n.alsoIn.length > 0 && <p className="text-xs text-gray-600 mt-1.5">같은 소식: {n.alsoIn.join(', ')}</p>}
      <p className="text-xs text-gray-600 mt-2">요약은 자동으로 만들어져 틀릴 수 있어요. 원문을 확인해주세요.</p>
    </Card>
  );
}

function NewsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
          <div className="flex gap-2"><div className="h-5 w-16 rounded-full bg-gray-200 motion-safe:animate-pulse" /><div className="h-3 w-36 mt-1 rounded bg-gray-200 motion-safe:animate-pulse" /></div>
          <div className="h-4 w-3/4 rounded bg-gray-200 motion-safe:animate-pulse" />
          <div className="h-3 w-full rounded bg-gray-200 motion-safe:animate-pulse" />
          <div className="h-3 w-2/3 rounded bg-gray-200 motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

// 가운데 오류 화면(데이터 없음): 렌더되면 제목으로 포커스를 옮겨 스크린리더가 바로 알게 한다
function NewsCenter({ big, title, lines, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="bg-white border border-gray-200 rounded-xl text-center py-14 px-6">
      <div aria-hidden="true" className="mx-auto w-14 h-14 rounded-full bg-gray-100 text-gray-600 text-3xl font-bold flex items-center justify-center">{big}</div>
      <h3 ref={ref} tabIndex={-1} role="alert" className="text-xl font-bold mt-4 outline-none">{title}</h3>
      {lines.map((l) => <p key={l} className="text-sm text-gray-600 mt-1.5">{l}</p>)}
      <div className="mt-5 flex gap-2 justify-center">{children}</div>
    </div>
  );
}

/* ───────── 프로젝트 제안 (뉴스 기반) ───────── */
const PROPOSALS = [
  {
    id: 'p1', key: 'ALM', short: '재난 알림', title: '재난·기상 통합 알림 대시보드', level: '중간', weeks: '6~8주', refs: ['n1', 'n4', 'n5'],
    why: '폭우로 정전·결항·빗길 사고·지하철 운행이 한꺼번에 영향을 받았지만 정보가 여러 곳에 흩어져 있어요.',
    features: ['기상특보·강수량 지도 표시', '지역별 정전·도로통제·운행 상태 통합 카드', '내 지역 알림 구독'],
    stack: '공공데이터 API(기상·교통) + 지도 + 알림 서버',
    risk: '공공 API 호출 한도, 데이터 갱신 주기 차이',
  },
  {
    id: 'p2', key: 'PRJ', short: '캠핑 안전', title: '캠핑·야외활동 안전 점검 서비스', level: '낮음', weeks: '4~6주', refs: ['n2', 'n1'],
    why: '캠핑카 고립 사고처럼 장소 위험 요소를 사전에 알기 어려워요.',
    features: ['캠핑장 위험 체크리스트(침수 지대·하천 인접·차량 동선)', '날씨 연동 위험 경고', '출발 전 안전 점검 에이전트 대화'],
    stack: '체크리스트 DB + 날씨 API + 에이전트 채팅',
    risk: '캠핑장 위치·지형 데이터 확보, 책임 소재 문구',
  },
  {
    id: 'p3', key: 'SAF', short: '산업안전', title: '건설·산업 안전 이슈 모니터링 에이전트', level: '높음', weeks: '8~10주', refs: ['n6'],
    why: '시공 품질 논란과 사업장 사망 사고는 기업·정책 담당자가 놓치면 안 되는 이슈예요.',
    features: ['뉴스·공시 수집 후 기업별 이슈 분류', '중대재해·행정처분 타임라인', '주간 리포트 자동 생성'],
    stack: '크롤러 + 요약/분류 LLM + 벡터 검색',
    risk: '기사 저작권, 오분류, 사실 검증 필요',
  },
  {
    id: 'p4', key: 'NEWS', short: '뉴스 브리핑', title: '일일 뉴스 브리핑 에이전트 (이 화면의 실서비스화)', level: '중간', weeks: '4~6주', refs: ['n1', 'n5', 'n7', 'n8'],
    why: '지금 뉴스 화면은 정적 스냅샷이에요. 수집·분류·요약을 자동화하면 매일 갱신되는 브리핑이 돼요.',
    features: ['언론사 RSS 수집과 중복 제거', '카테고리 분류·핵심 키워드 추출', '채팅으로 "오늘 이슈 요약해줘"'],
    stack: 'RSS 수집기 + 스케줄러 + LLM 요약 + 이 Web UI',
    risk: '출처 신뢰도 관리, 요약 환각, 저작권',
  },
];
const LEVEL_TONE = { 낮음: 'green', 중간: 'amber', 높음: 'red' };

// D-93: 뉴스와 상관없이 직접 프로젝트를 만드는 폼(이름·키·목표·요구사항 한 줄에 하나). 기존 API(프로젝트 → 이슈 순차)만 쓴다.
function NewProjectForm() {
  const [open, setOpen] = React.useState(false);
  const [f, setF] = React.useState({ name: '', key: '', goal: '', reqs: '' });
  const [st, setSt] = React.useState({ busy: false, msg: '' });
  const set1 = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async () => {
    const name = f.name.trim(), key = f.key.trim().toUpperCase();
    if (name.length < 1 || name.length > 40) return setSt({ busy: false, msg: '이름은 1~40자로 적어주세요.' });
    if (!PROJ_KEY_RE.test(key)) return setSt({ busy: false, msg: '키는 영문 대문자로 시작하는 2~5자(숫자 가능)로 적어주세요.' });
    if (Object.values(useProjectStore.getState().projects).some((p) => p.key === key)) return setSt({ busy: false, msg: '이미 쓰는 키예요.' });
    const reqs = f.reqs.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 15);
    setSt({ busy: true, msg: '' });
    try {
      const { project } = await api('POST', '/projects', { key, name, short: name, origin: 'manual', profile: { goals: [f.goal.trim().slice(0, 300) || name] } });
      const pid = String(project.id);
      useProjectStore.setState((s) => ({ projects: { ...s.projects, [pid]: normProject(project) } }));
      useIssueStore.getState().seed(pid, []);
      let ok = 0;
      for (const r of reqs) { try { const { issue } = await api('POST', `/projects/${pid}/issues`, { title: r.slice(0, 200), type: 'task', status: 'todo', priority: 'medium' }); useIssueStore.getState()._edit((l) => [...l, issue], pid); ok++; } catch { break; } }
      setSt({ busy: false, msg: `프로젝트 ${key}를 만들었어요. 이슈 ${ok}/${reqs.length}개를 넣었어요. 프로젝트 목록에서 열 수 있어요.` });
      setF({ name: '', key: '', goal: '', reqs: '' });
    } catch (e) { setSt({ busy: false, msg: `프로젝트를 만들지 못했어요. ${errText(e)}` }); }
  };
  const inp = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
  return (
    <div className="mb-4">
      <button onClick={() => setOpen((o) => !o)} className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 bg-white" aria-expanded={open}>＋ 새 프로젝트 (뉴스 무관)</button>
      {open && (
        <div className="mt-2 bg-white border border-gray-200 rounded-xl p-4 space-y-2">
          <label className="block text-sm">이름<input className={inp} value={f.name} onChange={set1('name')} maxLength={40} /></label>
          <label className="block text-sm">키(영문 대문자 2~5자)<input className={inp} value={f.key} onChange={set1('key')} maxLength={5} /></label>
          <label className="block text-sm">목표<textarea className={inp} rows={2} value={f.goal} onChange={set1('goal')} maxLength={300} /></label>
          <label className="block text-sm">요구사항(한 줄에 하나, 이슈가 돼요)<textarea className={inp} rows={4} value={f.reqs} onChange={set1('reqs')} /></label>
          <button disabled={st.busy} onClick={submit} className="text-sm bg-gray-900 text-white rounded-lg px-3 py-1.5">{st.busy ? '만드는 중…' : '프로젝트 만들기'}</button>
          {st.msg && <p role="status" className="text-sm text-gray-700">{st.msg}</p>}
        </div>
      )}
    </div>
  );
}

// D-93: 최신 승인 설계가 AI 자동 승인(approvedBy=afk)이면 배지와 되돌리기 버튼. 모델 문장은 쓰지 않는다.
function AfkApprovedBadge({ pid }) {
  const [a, setA] = React.useState(null);
  const [msg, setMsg] = React.useState('');
  React.useEffect(() => { let live = true; if (!pid) return undefined; api('GET', `/projects/${pid}/designs`).then((l) => { if (live && l?.approved?.approvedBy === 'afk') setA({ id: l.approved.id }); }).catch(() => {}); return () => { live = false; }; }, [pid]);
  if (!a) return null;
  const revoke = async () => {
    if (!window.confirm('AI가 자동 승인한 설계를 되돌릴까요? 만들어진 이슈는 지워지지 않아요.')) return;
    try { const r = await api('POST', `/projects/${pid}/designs/${a.id}/revoke`, {}); setA(null); setMsg(`되돌렸어요. 지울지 검토할 이슈: ${(r.deleteCandidates || []).slice(0, 15).join(', ') || '없음'}`); } catch (e) { setMsg(`되돌리지 못했어요. ${errText(e)}`); }
  };
  return <p className="mt-2 text-sm"><span className="inline-block border border-amber-600 text-amber-800 rounded px-1.5 text-xs">AI 자동 승인</span> <button onClick={revoke} className="underline ml-2">자동 승인 되돌리기</button>{msg && <span className="ml-2">{msg}</span>}</p>;
}

function ProposalsPage() {
  const demo = useAuthStore((s) => s.demo);
  const design = usePipeStore((s) => s.design);
  const dev = useDevStore((s) => s.dev);
  if (design && dev) return <DevStage />;
  if (design) return <DesignStage />;
  return <><StageBar cur={1} />{!demo && <NewProjectForm />}{demo ? <ProposalsDemo /> : <ProposalsLive />}</>;
}

/* ───────── 설계 단계 (데모 데이터: 서버 API가 아직 없어 호출하지 않는다. design-notes/pipeline-stage-states.md d01~d08) ───────── */
const PIPE_WAIT_MS = 2400; // 데모: 서버를 부르지 않고 이 시간 뒤에 결과를 보인다
const PIPE_RESULTS = {
  camp: {
    name: '겨울철 캠핑장 한파 대비 점검 도구', key: 'CWI',
    summary: '한파·폭설 예보가 있는 날 캠핑 전에 확인할 항목을 한 화면에 모아 보여주는 작은 웹 도구예요.',
    stack: ['정적 웹 (HTML·CSS·JS)', '설치·빌드·서버 없이 브라우저에서 열어요. 체크 결과는 이 브라우저에만 저장돼요.'],
    modules: [['점검 목록', 'index.html · src/list.js'], ['결과 카드', 'src/result.js · src/style.css']],
    docPath: 'docs/overview.md — 목표 · 체크 기준 · 한계',
    depends: { 1: [0], 2: [1], 6: [2, 4] },
    risks: ['기상 기준이 바뀌면 판정이 틀릴 수 있어요. 기준 날짜를 화면에 적어요.', '배포는 사용자가 직접 해요.'],
    questions: ['모바일 화면을 먼저 맞출까요?'],
    structure: ['화면 3개: 점검 목록 · 결과 · 근거 보기', '데이터: 체크 항목 12개(이 브라우저에만 저장)', '범위 밖: 로그인, 서버 연동'],
    toc: ['목표와 사용자', '체크 항목과 기준', '화면 흐름', '면책 문구', '검증 방법'],
    issues: [['task', '체크 항목 12개 정리', '높음'], ['story', '점검 목록 화면 만들기', '높음'], ['story', '결과 카드 만들기', '높음'], ['task', '면책 문구 위치 점검', '중간'], ['story', '근거 보기 화면 만들기', '중간'], ['bug', '체크 해제 시 결과가 안 바뀜 확인', '중간'], ['task', '시나리오 3개 직접 해보기', '높음'], ['story', '인쇄용 보기', '낮음']],
  },
  other: {
    name: '독서 모임 날짜 투표 앱', key: 'BKV',
    summary: '독서 모임 날짜를 정하려고 후보 날짜에 투표하고 결과를 한눈에 보는 작은 웹 앱이에요.',
    stack: ['정적 웹 (HTML·CSS·JS)', '설치·빌드·서버 없이 브라우저에서 열어요. 투표는 이 브라우저에만 저장돼요.'],
    modules: [['모임·후보 날짜', 'index.html · src/meeting.js'], ['투표·결과', 'src/vote.js · src/style.css']],
    docPath: 'docs/overview.md — 목표 · 투표 규칙 · 한계',
    depends: { 1: [0], 2: [1] },
    risks: ['투표가 이 브라우저에만 저장돼서 다른 사람과 합쳐 보지 못해요.', '배포는 사용자가 직접 해요.'],
    questions: ['동점이면 어떻게 정할까요?'],
    structure: ['화면 3개: 모임 만들기 · 날짜 투표 · 결과', '데이터: 모임·후보 날짜·투표(이 브라우저에만 저장)', '범위 밖: 알림, 로그인'],
    toc: ['목표와 사용자', '투표 규칙', '화면 흐름', '데이터 구조', '검증 방법'],
    issues: [['story', '모임 만들기 화면', '높음'], ['story', '후보 날짜 추가', '높음'], ['story', '투표하기', '높음'], ['task', '결과 집계 규칙 정하기', '중간'], ['bug', '같은 사람이 두 번 투표하는 경우 확인', '중간'], ['task', '시나리오 3개 직접 해보기', '낮음']],
  },
};
const PIPE_SCENARIOS = [['camp', '결과 보기(캠핑 점검 예시)'], ['other', '결과 보기(다른 주제 예시)'], ['notices', '결과 + 알림(제외 항목·기존 이슈)'], ['cached', '저장된 설계안 다시 보기'], ['format', '형식 오류로 실패'], ['timeout', '시간 초과로 실패'], ['limit', 'AI 사용 한도 도달'], ['daylimit', '하루 3회 소진'], ['busy', '이미 만드는 중(409)'], ['approvefail', '승인 실패']];
let pipeTimer = 0, pipeSeq = 0, pipeCtl = null;
// 서버 설계 응답(design.design)을 화면 모양으로. 서버는 구조(structure)를 주지 않으므로 그 칸은 비운다.
function liveView(d) {
  const x = d.live?.design ?? {};
  const all = Array.isArray(x.issues) ? x.issues : [];
  const shown = all.filter((i) => !i.existing_id);
  const num = new Map(shown.map((i, k) => [i.ref, k]));
  const depends = {};
  shown.forEach((i, k) => { const deps = (Array.isArray(i.depends_on) ? i.depends_on : []).map((r) => num.get(r)).filter((n) => Number.isInteger(n)); if (deps.length) depends[k] = deps; });
  return {
    name: d.name, key: d.key, summary: x.summary ?? '', stack: ['정적 웹 (HTML·CSS·JS)', x.tech_notes ?? '설치·빌드·서버 없이 브라우저에서 열어요.'],
    modules: (x.modules ?? []).map((m) => [`${m.name}${m.purpose ? ` — ${m.purpose}` : ''}`, (m.files ?? []).join(' · ')]),
    docs: (x.docs ?? []).map((m) => ({ path: m.path, title: m.title, sections: m.sections ?? [] })),
    structure: [], issues: shown.map((i) => [i.type, i.title, i.priority]), descs: shown.map((i) => i.desc ?? ''), depends,
    existing: all.filter((i) => i.existing_id).map((i) => ({ ref: i.ref, id: String(i.existing_id), desc: i.desc ?? '', title: i.title })),
    risks: x.risks ?? [], questions: x.open_questions ?? [],
  };
}
// 서버 오류 → 설계 화면 상태. 서버 message는 쓰지 않고 code·details만 본다.
function designErr(e) {
  const sec = parseInt(e.retryAfter, 10), rs = Number.isFinite(sec) && sec > 0 ? sec : Number.isFinite(e.details?.retryAfterSec) ? e.details.retryAfterSec : 0;
  if (e.code === 'llm_unavailable') return { phase: 'off' };
  if (e.code === 'design_busy') return { phase: 'busy' };
  if (e.code === 'rate_limited') {
    const k = e.details?.kind;
    if (k === 'design_day') return { phase: 'limit', fail: 'day', until: Date.now() + (rs || 3600) * 1000 };
    return { phase: 'busy' };
  }
  if (e.code === 'llm_quota_exhausted') return { phase: 'limit', fail: '', until: Date.now() + (rs || 1800) * 1000 };
  if (e.code === 'llm_bad_output') return { phase: 'failed', fail: 'format' };
  if (e.code === 'llm_timeout' || e.code === 'timeout') return { phase: 'failed', fail: 'timeout' };
  if (e.status === 0 || e.code === 'network') return { phase: 'failed', fail: 'net' };
  return { phase: 'failed', fail: 'service' };
}
const PIPE_DAILY = 3; // 설계 하루 한도(명세 §6, 제안 5회와 별도)
// 작업 명세 내보내기(D-89·D-90) 카드 상태: md 가 있으면 미리보기, err 는 안내 종류(root·off·changed·long·net·service)
const HO0 = { busy: false, md: '', target: '', excluded: null, err: '', extra: '', copied: '', hist: null, hid: 0, res: null, resBusy: false, resErr: '' };
// F-6 결과 자동 반영: 서버가 대상 폴더의 결과 파일(paap-result.json)을 읽어 알려 주는 상태를 사람이 읽는 말로. 모델이 쓴 문장은 note 뿐이고 textContent 로만 보인다.
const HO_REASONS = { status_not_complete: "Claude Code가 '완료'가 아닌 상태로 끝났다고 보고했어요", exit_nonzero: '종료 코드가 0이 아닌 명령이 있어요', files_missing: '보고한 파일이 폴더에 없어요', out_of_scope: '허용 목록 밖 파일·링크가 있거나 파일이 너무 많아요', root_shared: '내보내기 폴더(루트)를 다른 사용자도 쓸 수 있어요(서버 README의 권한 안내 참고)', owner: '폴더나 결과 파일의 소유자가 서버를 실행한 사용자가 아니에요', remote: '네트워크 드라이브에 있어요', hardlink: '결과 파일이 하드링크예요', stale_file: '결과 파일이 내보내기보다 먼저 만들어졌어요', not_latest: '더 최근에 내보낸 명세가 있어요', undo_before: '이 내보내기는 한 번 되돌린 적이 있어요', link_missing: '이슈와 연결되지 않은 작업이 있어요', link_unsure: '승인 때 새로 만들지 않은(기존·제목 일치) 이슈와 연결된 작업이 있어요' };
const HO_INVALID = { result_mismatch: '결과 파일이 이 명세의 것이 아니에요(번호·토큰이 달라요). 이 명세로 다시 실행해 주세요.', result_incomplete: '결과 파일에 작업이 빠졌거나 겹쳤어요. 다시 실행해 파일을 새로 쓰게 하세요.', result_legacy: '이 내보내기는 결과 자동 반영 전에 만든 거예요. 새로 내보내 주세요.', result_limit: '같은 내보내기에서 반영할 수 있는 횟수를 넘었어요. 새로 내보내 주세요.' };
const HO_DEMO = '작업 명세 (데모 예시 — 실제 명세는 서버에 연결했을 때 승인된 설계로 만들어져요)\n- 작업 내용 / 수정해도 되는 파일·폴더 / 완료 기준 / 위험 등급: R1 / 승인: 대기\n(데모에서는 서버를 부르지 않아요.)';
const PIPE_INIT = { design: null, used: 0 }; // { projId, name, key, phase: start|running|result|failed|limit|approved, scenario, step, at, until, fail, confirming, nonce }
const usePipeStore = create((set, get) => ({
  ...PIPE_INIT,
  reset: () => { clearInterval(pipeTimer); pipeSeq++; pipeCtl?.abort(); useDevStore.getState().reset(); set({ ...PIPE_INIT }); },
  open: ({ projId, name, key, total }) => set({ design: { projId: projId ?? null, total: Number.isInteger(total) ? total : null, name, key, phase: 'start', scenario: 'camp', note: '', at: 0, until: 0, fail: '', confirming: false, approving: false, appKey: '', cached: false, warnings: 0, excluded: 0, truncated: false, ex: null, skipped: 0, added: 0, live: null, appBusy: false, appErr: '', existing: [], exDone: {}, ho: HO0, nonce: 1 } }),
  close: () => { clearInterval(pipeTimer); pipeSeq++; pipeCtl?.abort(); useDevStore.getState().reset(); set({ design: null }); },
  _d: (patch) => set((s) => (s.design ? { design: { ...s.design, ...patch, nonce: s.design.nonce + (patch.phase && patch.phase !== s.design.phase ? 1 : 0) } } : {})),
  setScenario: (scenario) => get()._d({ scenario }),
  setNote: (note) => get()._d({ note: String(note).slice(0, 300) }),
  // 서버를 부르지 않고 시간표로만 진행을 흉내 낸다(단계별 진행은 서버도 알 수 없어 보여주지 않는다)
  run: () => {
    const d = get().design; if (!d) return;
    if (!isDemo()) return get()._runLive();
    const sc = d.scenario;
    clearInterval(pipeTimer);
    if (sc === 'busy') return get()._d({ phase: 'busy' });
    if (sc === 'cached') return get()._d({ phase: 'result', at: Date.now(), cached: true, warnings: 0, truncated: false, ex: null, confirming: false, approving: false });
    if (sc === 'limit') return get()._d({ phase: 'limit', fail: '', until: Date.now() + 90 * 60000 });
    if (sc === 'daylimit' || get().used >= PIPE_DAILY) return get()._d({ phase: 'limit', fail: 'day', until: Date.now() + 5 * 3600000 });
    set((st) => ({ used: st.used + 1 }));
    get()._d({ phase: 'running', confirming: false, approving: false, cached: false, fail: '' });
    pipeTimer = setTimeout(() => {
      const x = get().design;
      if (!x || x.phase !== 'running') return;
      if (sc === 'format' || sc === 'timeout') get()._d({ phase: 'failed', fail: sc });
      else get()._d({ phase: 'result', at: Date.now(), cached: false, warnings: sc === 'notices' ? 3 : 0, truncated: sc === 'notices', ex: sc === 'notices' ? 'ask' : null });
    }, PIPE_WAIT_MS);
  },
  // 서버 모드: 실제 호출(POST /projects/{id}/designs). 모델이 서버 상태를 바꾸지 못하고 결과는 draft로만 저장된다.
  _runLive: async () => {
    const d = get().design; if (!d) return;
    if (!d.projId) return get()._d({ phase: 'failed', fail: 'service' });
    clearInterval(pipeTimer); pipeCtl?.abort();
    const seq = ++pipeSeq, ctl = new AbortController(); pipeCtl = ctl;
    get()._d({ phase: 'running', confirming: false, approving: false, cached: false, fail: '', live: null, appErr: '', ho: HO0 });
    const safety = setTimeout(() => ctl.abort(), 95000);
    const note = d.note.trim();
    try {
      const res = await api('POST', `/projects/${d.projId}/designs`, note ? { note } : {}, { signal: ctl.signal });
      if (seq !== pipeSeq || !get().design) return;
      const dd = res.design, x = dd?.design, w = res.warnings && typeof res.warnings === 'object' ? res.warnings : {};
      if (!dd || !x || !Array.isArray(x.issues) || !Array.isArray(x.modules)) return get()._d({ phase: 'failed', fail: 'format' });
      const n = (k) => (Number.isInteger(w[k]) && w[k] > 0 ? w[k] : 0);
      const at = Date.parse(dd.createdAt);
      get()._d({ phase: 'result', at: Number.isFinite(at) ? at : Date.now(), cached: dd.cached === true, warnings: n('modules') + n('docs') + n('issues') + n('suspected'), excluded: n('excludedIssues'), truncated: res.truncatedInput === true, live: { id: dd.id, hash: String(dd.contentHash ?? ''), design: x }, ex: null });
    } catch (e) {
      if (seq !== pipeSeq || !get().design) return;
      get()._d(designErr(e));
    } finally { clearTimeout(safety); }
  },
  setEx: (ex) => get()._d({ ex }),
  cancel: () => { clearInterval(pipeTimer); pipeSeq++; pipeCtl?.abort(); get()._d({ phase: 'start' }); }, // 설계는 파일이 없어 확인 없이 취소
  askDiscard: () => get()._d({ confirming: true }),
  keep: () => get()._d({ confirming: false }),
  discard: async () => {
    clearInterval(pipeTimer);
    const d = get().design;
    if (d?.live?.id && d.projId) { try { await api('POST', `/projects/${d.projId}/designs/${d.live.id}/discard`); } catch { /* 이미 정리됐거나 연결 실패: 화면은 처음으로 돌린다 */ } }
    get()._d({ phase: 'start', confirming: false, live: null, ho: HO0 });
  },
  // 승인은 프로젝트 key를 입력해야 열린다(개발 시작 확인과 같은 방식, 명세 G2)
  askApprove: () => get()._d({ approving: true, appKey: '', confirming: false }),
  // 기존 이슈에 설명을 덧붙인다(승인 뒤, 사용자가 누를 때만). 모델은 기존 이슈를 직접 바꾸지 못한다.
  appendExisting: async (e) => {
    const d = get().design; if (!d) return;
    const cur = (useIssueStore.getState().byProject[String(d.projId)] ?? []).find((i) => String(i.id) === e.id);
    const merged = [cur?.desc, e.desc].filter(Boolean).join('\n\n').slice(0, 2000);
    try { await api('PATCH', `/projects/${d.projId}/issues/${e.id}`, { desc: merged }); useIssueStore.getState().reload(String(d.projId)); get()._d({ exDone: { ...get().design.exDone, [e.id]: 'added' } }); }
    catch { get()._d({ exDone: { ...get().design.exDone, [e.id]: 'fail' } }); }
  },
  ignoreExisting: (e) => get()._d({ exDone: { ...get().design.exDone, [e.id]: 'ignored' } }),
  // 작업 명세 내보내기: 서버가 승인된 설계로 텍스트만 만든다(파일·AI 호출 없음). 화면은 평문으로 보여 주고 복사·.md 내려받기만 한다.
  _ho: (patch) => set((s) => (s.design ? { design: { ...s.design, ho: { ...s.design.ho, ...patch } } } : {})),
  setHoExtra: (extra) => get()._ho({ extra: String(extra).slice(0, 600) }),
  // 내보낸 기록(읽기만). 실패하면 기록 줄만 숨기고 내보내기는 막지 않는다.
  loadHoHist: async () => {
    const d = get().design; if (!d || isDemo() || !d.live?.id || !d.projId) return;
    try {
      const r = await api('GET', `/projects/${d.projId}/designs/${d.live.id}/handoffs`);
      if (!get().design) return;
      const items = Array.isArray(r.items) ? r.items : [];
      if (!Number.isInteger(r.count)) throw apiErr('bad', 200, 'bad_response');
      get()._ho({ hist: { count: r.count, last: items[0] ? { at: String(items[0].createdAt ?? ''), current: items[0].current !== false } : null } });
    } catch { if (get().design) get()._ho({ hist: null }); }
  },
  // F-6: 결과 파일 확인(서버가 읽기만 한다. 모델·한도·파일 쓰기 없음). 반영되면 보드를 다시 불러온다.
  syncHo: async (manual = false) => {
    const d = get().design; if (!d || isDemo() || !d.live?.id || !d.projId || !d.ho.hid || d.ho.resBusy) return;
    get()._ho({ resBusy: true, resErr: '' });
    try {
      const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/handoffs/${d.ho.hid}/sync`);
      if (!get().design) return;
      get()._ho({ res: r, resBusy: false });
      if (r.state === 'applied') { useIssueStore.getState().reload(String(d.projId)); get().loadHoHist(); }
    } catch (e) { if (get().design) get()._ho({ resBusy: false, resErr: manual || e.status !== 429 ? '결과를 확인하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' : '' }); }
  },
  confirmHo: async () => {
    const d = get().design, res = d?.ho.res; if (!d || !res?.resultId || d.ho.resBusy) return;
    get()._ho({ resBusy: true, resErr: '' });
    try {
      const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/handoffs/${d.ho.hid}/results/${res.resultId}/confirm`);
      if (!get().design) return;
      get()._ho({ res: r, resBusy: false }); useIssueStore.getState().reload(String(d.projId)); get().loadHoHist();
    } catch (e) { if (get().design) get()._ho({ resBusy: false, resErr: e.code === 'result_changed' ? '결과 파일이 그 사이 바뀌었어요. 다시 확인해 주세요.' : '반영하지 못했어요. 다시 확인해 주세요.' }); }
  },
  undoHo: async () => {
    const d = get().design, res = d?.ho.res; if (!d || !res?.resultId || d.ho.resBusy) return;
    get()._ho({ resBusy: true, resErr: '' });
    try {
      const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/handoffs/${d.ho.hid}/results/${res.resultId}/undo`);
      if (!get().design) return;
      get()._ho({ res: { state: 'already', resultState: 'undone', resultId: res.resultId, tasks: res.tasks ?? [], restored: r.restored, skipped: r.skipped }, resBusy: false });
      useIssueStore.getState().reload(String(d.projId)); get().loadHoHist();
    } catch { if (get().design) get()._ho({ resBusy: false, resErr: '되돌리지 못했어요. 잠시 뒤에 다시 시도해 주세요.' }); }
  },
  loadHandoff: async () => {
    const d = get().design; if (!d || d.ho.busy) return;
    if (isDemo()) return get()._ho({ md: HO_DEMO, target: 'D:\\hub-dev\\DEMO-d1', excluded: null, err: '', copied: '' });
    if (!d.live?.id || !d.projId) return;
    get()._ho({ busy: true, err: '', copied: '' });
    const ex = d.ho.extra.trim();
    try {
      const r = await api('GET', `/projects/${d.projId}/designs/${d.live.id}/handoff${ex ? `?extra=${encodeURIComponent(ex)}` : ''}`);
      if (!get().design) return;
      if (typeof r.markdown !== 'string' || !r.markdown) throw apiErr('서버 응답을 읽지 못했어요.', 200, 'bad_response');
      get()._ho({ busy: false, md: r.markdown, target: String(r.targetDir ?? ''), excluded: r.excluded && typeof r.excluded === 'object' ? r.excluded : null, err: '', hid: Number.isInteger(r.handoffId) ? r.handoffId : 0, res: null, resErr: '' });
      get().loadHoHist();
      get().syncHo();
    } catch (e) {
      if (!get().design) return;
      get()._ho({ busy: false, md: '', err: e.code === 'handoff_root' ? 'root' : e.code === 'llm_unavailable' ? 'off' : e.code === 'design_changed' || e.code === 'design_required' ? 'changed' : e.status === 400 ? 'long' : e.status === 0 ? 'net' : 'service' });
    }
  },
  copyHandoff: async () => {
    const md = get().design?.ho.md; if (!md) return;
    let ok = false;
    try { await navigator.clipboard.writeText(md); ok = true; } catch { /* 권한이 없으면 아래 대체 방법 */ }
    if (!ok) { try { const t = document.createElement('textarea'); t.value = md; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove(); } catch { ok = false; } }
    get()._ho({ copied: ok ? 'ok' : 'fail' });
  },
  downloadHandoff: () => {
    const d = get().design; const md = d?.ho.md; if (!md) return;
    const url = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `task-spec-${String(d.key).replace(/[^A-Za-z0-9_-]/g, '')}-d${d.live?.id ?? 0}.md`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  cancelApprove: () => get()._d({ approving: false, appKey: '' }),
  setAppKey: (appKey) => get()._d({ appKey: String(appKey).slice(0, 12) }),
  approve: async () => {
    const d = get().design; if (!d || d.appKey !== d.key || !d.key || d.appBusy) return;
    if (!isDemo()) {
      if (!d.live?.id) return;
      get()._d({ appBusy: true });
      try {
        const r = await api('POST', `/projects/${d.projId}/designs/${d.live.id}/approve`, { confirmKey: d.appKey, contentHash: d.live.hash });
        if (!get().design) return;
        useIssueStore.getState().reload(String(d.projId));
        const ex = (Array.isArray(r.existing) ? r.existing : []).filter((e) => e && e.existingId != null).slice(0, 15).map((e) => ({ ref: String(e.ref ?? ''), id: String(e.existingId), desc: String(e.desc ?? '').slice(0, 300) }));
        get()._d({ phase: 'approved', approving: false, appBusy: false, skipped: Number.isInteger(r.skipped) ? r.skipped : 0, added: Number.isInteger(r.added) ? r.added : 0, existing: ex, exDone: {} });
        get().loadHoHist();
      } catch (e) {
        if (!get().design) return;
        get()._d({ phase: 'approveFailed', approving: false, appBusy: false, appErr: e.code === 'design_changed' || e.code === 'design_state' ? 'changed' : e.status === 0 ? 'net' : 'service' });
      }
      return;
    }
    if (d.scenario === 'approvefail') return get()._d({ phase: 'approveFailed', approving: false, scenario: 'camp' }); // 다시 시도하면 성공하도록 데모 시나리오를 되돌린다
    get()._d({ phase: 'approved', approving: false, skipped: d.scenario === 'notices' ? 2 : 0 }); // 데모: 문서·이슈를 실제로 저장하지 않는다
  },
}));
const PIPE_TYPE_TONE = { story: 'border-green-700 text-green-800', bug: 'border-red-700 text-red-800', task: 'border-blue-700 text-blue-800' };

// 단계 표시줄: 뉴스 · 제안 · 설계 · 개발. cur = 지금 단계(0~3). 색만으로 구분하지 않고 글자("완료·지금·대기")를 함께 쓴다.
function StageBar({ cur }) {
  const items = ['뉴스', '제안', '설계', '개발'];
  return (
    <ol role="list" aria-label="진행 단계" className="flex bg-white border border-gray-200 rounded-xl px-4 py-3 mb-4">
      {items.map((t, i) => {
        const st = i < cur ? 'done' : i === cur ? 'now' : 'wait';
        return (
          <li key={t} aria-current={st === 'now' ? 'step' : undefined} className="flex-1 flex items-center gap-2 min-w-0">
            <span aria-hidden="true" className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${st === 'done' ? 'bg-green-700 text-white' : st === 'now' ? 'bg-indigo-600 text-white' : 'border-2 border-gray-500 text-gray-700'}`}>{st === 'done' ? '✓' : i + 1}</span>
            <span className="text-sm"><span className={st === 'now' ? 'font-bold text-indigo-800' : 'text-gray-800'}>{t}</span> <span className="text-xs text-gray-700">· {st === 'done' ? '완료' : st === 'now' ? '지금' : '대기'}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

function DesignStage() {
  const d = usePipeStore((s) => s.design);
  const demo = useAuthStore((s) => s.demo);
  const S = usePipeStore.getState();
  const titleRef = useRef(null), discardBtn = useRef(null), cancelRef = useRef(null), apprRef = useRef(null), apprBtn = useRef(null), keyRef2 = useRef(null);
  const setCurrent = useNavStore((s) => s.setCurrent);
  const [devSc, setDevSc] = useState('camp');
  // 단계가 바뀌면 포커스는 새 화면의 제목으로
  useEffect(() => { titleRef.current?.focus(); }, [d?.nonce]);
  // 버리기 확인이 열리면 포커스는 안전한 쪽(취소)에
  useEffect(() => { if (d?.confirming) cancelRef.current?.focus(); }, [d?.confirming]);
  // 승인 확인이 열리면 포커스는 제목으로(키 입력칸은 그다음 Tab)
  useEffect(() => { if (d?.approving) apprRef.current?.focus(); }, [d?.approving]);
  // F-6: 명세가 보이는 동안 20초마다 결과 파일을 확인한다(탭이 보일 때만, 최대 2시간, 반영·확인 대기·설계 변경이면 멈춤).
  const hoState = d?.ho?.res?.state ?? '';
  const hoPoll = !demo && !!d?.ho?.md && !!d?.ho?.hid && ['', 'waiting', 'invalid'].includes(hoState);
  useEffect(() => {
    if (!hoPoll) return undefined;
    const t0 = Date.now();
    const iv = setInterval(() => { if (document.visibilityState === 'visible' && Date.now() - t0 < 2 * 3600 * 1000) usePipeStore.getState().syncHo(); }, 20000);
    return () => clearInterval(iv);
  }, [hoPoll, d?.ho?.hid]);
  const used = usePipeStore((st) => st.used);
  if (!d) return null;
  const R0 = PIPE_RESULTS[d.scenario === 'other' ? 'other' : 'camp'];
  const R = demo || !d.live ? { ...R0, docs: [{ path: R0.docPath.split(' — ')[0], title: R0.docPath.split(' — ')[1] ?? '', sections: R0.toc }], existing: [], descs: [] } : liveView(d);
  const btn = `h-9 px-4 rounded-lg text-sm font-bold ${CARD_FOCUS}`;
  const prim = `${btn} bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed`;
  const sec = `${btn} border border-gray-500 text-gray-800 bg-white hover:bg-gray-100`;
  const closeConfirm = () => { S.keep(); setTimeout(() => discardBtn.current?.focus(), 0); };
  const closeApprove = () => { S.cancelApprove(); setTimeout(() => apprBtn.current?.focus(), 0); };
  const openBoard = () => { if (d.projId) { useProjectStore.getState().switchTo(d.projId); setCurrent('board'); } };
  const heading = (t) => <h2 ref={titleRef} tabIndex={-1} className="text-lg font-bold outline-none">{t}</h2>;
  const cur = d.phase === 'approved' ? 3 : 2;
  const failBox = d.fail === 'timeout'
    ? { tone: 'border-amber-300 bg-amber-50 text-amber-900', t: '설계가 너무 오래 걸려 멈췄어요', b: '90초 안에 끝나지 않았어요. 잠시 뒤에 다시 시도해주세요.' }
    : d.fail === 'net'
      ? { tone: 'border-red-300 bg-red-50 text-red-900', t: '설계를 만들지 못했어요', b: '서버에 연결하지 못했어요. 아무것도 저장되지 않았어요. 연결을 확인하고 다시 시도해주세요.' }
      : d.fail === 'service'
        ? { tone: 'border-red-300 bg-red-50 text-red-900', t: '설계를 만들지 못했어요', b: '서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요. 아무것도 저장되지 않았어요.' }
        : { tone: 'border-red-300 bg-red-50 text-red-900', t: '설계를 만들지 못했어요', b: '쓸 수 있는 설계가 남지 않았어요. AI의 답이 약속한 형식과 달라서 쓰지 않았어요. 아무것도 저장되지 않았어요.', b2: 'AI를 한 번 불렀으니 오늘 횟수 1번을 썼어요. 다시 시도하면 될 때가 많아요.' };
  return (
    <div className="space-y-4" onKeyDown={(e) => { if (e.key === 'Escape' && d.confirming) { e.stopPropagation(); closeConfirm(); } else if (e.key === 'Escape' && d.approving) { e.stopPropagation(); closeApprove(); } }}>
      <StageBar cur={cur} />
      {demo && <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-3 py-2">데모 화면이에요. 서버와 연결되지 않아서 보이는 설계는 예시이고, 아무것도 저장하거나 바꾸지 않아요.</div>}

      {d.phase === 'start' && (
        <>
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 text-sm px-4 py-3"><p className="font-bold">✓ 프로젝트 "{d.name}"를 만들었어요</p>{d.total != null && <p className="text-xs mt-0.5">이슈 {d.total}개를 보드의 "할 일"에 넣었어요.</p>}{d.projId && <button onClick={openBoard} className={`mt-2 h-9 px-4 rounded-lg border border-green-700 text-green-900 text-sm font-bold bg-white hover:bg-green-100 ${CARD_FOCUS}`}>프로젝트 열기</button>}</div>
          <Card>
            {heading('다음 단계: 설계 만들기')}
            <p className="text-sm text-gray-700 mt-2">AI가 이 프로젝트의 구조, 설계 문서 목차, 이슈 후보를 제안해요.</p>
            <p className="text-sm text-gray-700 mt-1">파일이나 코드는 만들지 않아요. 결과를 보고 승인·다시·버리기를 고를 수 있어요.</p>
            <p className="text-sm text-gray-700 mt-1">구독 사용량을 조금 써요. 보통 10~25초, 길어도 90초 안에 끝나요.</p>
            <label htmlFor="pipe-note" className="block text-sm font-bold text-gray-800 mt-3">원하는 점이 있으면 적어주세요 <span className="font-normal text-xs text-gray-700">(선택, 300자 이하)</span></label>
            <textarea id="pipe-note" rows={2} maxLength={300} value={d.note} onChange={(e) => S.setNote(e.target.value)} aria-describedby="pipe-note-n" placeholder="예: 모바일 화면을 먼저 맞춰주세요, 로그인은 넣지 마세요" className="mt-1 w-full rounded-lg border border-gray-500 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500" />
            <div id="pipe-note-n" className="text-xs text-gray-700 text-right">{d.note.length}/300</div>
            <p className="text-xs text-gray-700 mt-1">오늘 설계는 {PIPE_DAILY}번까지 만들 수 있어요 (지금 {used}번 썼어요). 승인하기 전에는 프로젝트가 바뀌지 않아요.</p>
            {demo && <label className="block text-xs font-bold text-gray-700 mt-3">데모: 다음에 보여줄 결과
              <select value={d.scenario} onChange={(e) => S.setScenario(e.target.value)} className="block mt-1 h-9 rounded-lg border border-gray-500 bg-white px-2 text-sm font-normal">
                {PIPE_SCENARIOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>}
            <div className="mt-4 flex gap-2">
              <button onClick={() => S.run()} className={prim}>설계 만들기</button>
              <button onClick={() => S.close()} className={sec}>나중에</button>
            </div>
          </Card>
        </>
      )}

      {d.phase === 'limit' && (
        <>
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
            {d.fail === 'day'
              ? <>{heading(`오늘 만들 수 있는 설계 횟수(${PIPE_DAILY}회)를 다 썼어요`)}<p className="mt-1"><time>{hm(d.until)}</time>에 다시 만들 수 있어요. 프로젝트와 이슈는 그대로예요. 제안 횟수(5회)와는 따로 세요.</p></>
              : <>{heading('지금은 AI 사용을 잠시 쉬어요')}<p className="mt-1">사용 한도에 가까워 잠시 멈췄어요. 프로젝트와 이슈는 그대로예요.</p></>}
          </div>
          <div className="flex items-center gap-2">
            <button disabled className={prim}>설계 만들기</button>
            <span className="text-xs text-gray-700">(<time>{hm(d.until)}</time>부터 가능)</span>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'off' && (
        <>
          <div role="alert" className="rounded-lg border border-gray-300 bg-gray-50 text-gray-900 text-sm px-4 py-3">
            {heading('지금은 설계를 만들 수 없어요')}
            <p className="mt-1 font-bold">AI 설계가 꺼져 있어요</p>
            <p className="mt-0.5">서버에서 AI 사용을 켜면 만들 수 있어요. 프로젝트와 이슈는 그대로예요.</p>
          </div>
          <div className="flex gap-2">
            <button disabled className={prim}>설계 만들기</button>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'busy' && (
        <>
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            {heading('이미 설계를 만들고 있어요')}
            <p className="mt-1">이전 요청이 끝난 뒤에 다시 눌러주세요. 이 프로젝트의 설계를 이미 만들고 있어요(다른 창일 수 있어요).</p>
            <p className="mt-1 text-xs">끝나면 이 화면에 나와요. 제안·설계·개발은 한 번에 하나씩만 해요.</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => { S.setScenario('camp'); S.run(); }} className={prim}>설계 만들기</button>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'running' && (
        <>
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm text-gray-700">설계를 만드는 중이에요…</p>
            <button onClick={() => S.cancel()} className={sec}>취소</button>
          </div>
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            {heading(`"${d.name}" 설계를 만드는 중이에요`)}
            <p className="mt-1">보통 10~25초 걸리고, 길어도 90초 안에 끝나요. 단계별 진행은 보여주지 못해요.</p>
            <div role="progressbar" aria-label="설계 진행 (시간을 알 수 없어요)" className="h-2 rounded bg-white border border-indigo-200 mt-3 overflow-hidden"><div className="h-full w-1/3 bg-indigo-700 animate-pulse" /></div>
            <p className="text-xs mt-1.5">이 화면을 닫아도 돼요. 끝나면 이 화면에서 확인할 수 있어요. 아무것도 저장되지 않았어요.</p>
            <p className="text-xs mt-0.5">취소해도 횟수 1번은 쓴 것으로 세요.</p>
          </div>
        </>
      )}

      {d.phase === 'failed' && (
        <>
          <div role="alert" className={`rounded-lg border text-sm px-4 py-3 ${failBox.tone}`}>
            {heading(failBox.t)}
            <p className="mt-1">{failBox.b}</p>
            {failBox.b2 && !demo && <p className="mt-1 text-xs">{failBox.b2}</p>}
          </div>
          <div className="flex gap-2">
            <button onClick={() => S.run()} className={prim}>다시 시도</button>
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'result' && (
        <>
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-sm text-gray-700">{d.cached ? '저장된 설계안을 보여드려요' : '설계가 만들어졌어요'} · {hmFull(d.at)}</p>
            <button onClick={() => S.run()} className={sec}>다시 만들기</button>
          </div>
          {d.cached && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
              <p className="font-bold">지난번과 같은 내용이라 저장된 설계안을 다시 보여드려요</p>
              <p className="text-xs mt-0.5">AI를 부르지 않아 구독 사용량과 오늘 횟수를 쓰지 않았어요. 새로 받으려면 프로젝트 내용이나 요청을 바꿔보세요.</p>
            </div>
          )}
          <Card>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge tone="indigo">설계안</Badge>
              <h2 ref={titleRef} tabIndex={-1} className="text-[17px] font-bold outline-none flex-1">{R.name}</h2>
              <Badge>키 {R.key}</Badge>
            </div>
            <p className="mt-2 text-sm text-gray-700">{R.summary}</p>
            <div className="mt-3 text-sm">
              <div className="font-bold">기술</div>
              <p className="text-gray-700"><b>{R.stack[0]}</b> <span className="block text-xs">{R.stack[1]}</span></p>
              {R.structure.length > 0 && <><div className="font-bold mt-3">구조</div>
              <ul className="list-disc pl-5 text-gray-700">{R.structure.map((x) => <li key={x}>{x}</li>)}</ul></>}
              <div className="font-bold mt-3">모듈과 파일</div>
              <ul className="list-disc pl-5 text-gray-700">{R.modules.map(([n, f]) => <li key={n}>{n} <span className="block text-xs text-gray-700">{f}</span></li>)}</ul>
              <div className="font-bold mt-3">문서 목차 (설계 문서 초안)</div>
              {R.docs.map((dc) => (
                <div key={dc.path} className="mt-1">
                  <p className="text-xs text-gray-700">{dc.path}{dc.title ? ` — ${dc.title}` : ''}</p>
                  {dc.sections.length > 0 && <ol className="list-decimal pl-5 text-gray-700">{dc.sections.map((x) => <li key={x}>{x}</li>)}</ol>}
                </div>
              ))}
              <div className="font-bold mt-3">이슈 후보 {R.issues.length}개 <span className="font-normal text-xs text-gray-700">· 승인하면 보드의 "할 일"에 들어가요</span></div>
              <ul className="mt-1 space-y-1">
                {R.issues.map(([ty, t, pr], ix) => (
                  <li key={t} className="flex items-center gap-2">
                    <span className={`shrink-0 px-1.5 py-0.5 rounded border text-xs font-bold ${PIPE_TYPE_TONE[ty]}`}>{TYPES[ty][0]}</span>
                    <span className="flex-1 min-w-0 break-words text-gray-800">{t}{R.descs[ix] && <span className="block text-xs text-gray-700 font-normal">{R.descs[ix]}</span>}{R.depends[ix] && <span className="block text-xs text-gray-700 font-normal">먼저: {R.depends[ix].map((n) => n + 1).join('·')}</span>}</span>
                    <Badge tone={PRIORITY_TONE[pr]}>{pr}</Badge>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-gray-700 mt-1">"먼저: 1"은 1번 이슈를 먼저 하라는 뜻의 힌트예요. 서버가 순서대로 실행하지는 않아요.</p>
              <div className="font-bold mt-3">위험 · 한계 <span className="font-normal text-xs text-gray-700">(참고용)</span></div>
              <ul className="list-disc pl-5 text-gray-700">{R.risks.map((x) => <li key={x}>{x}</li>)}</ul>
              <div className="font-bold mt-3">열린 질문 <span className="font-normal text-xs text-gray-700">(직접 정해주세요)</span></div>
              <ul className="list-disc pl-5 text-gray-700">{R.questions.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
            {(d.warnings > 0 || d.truncated || d.excluded > 0) && (
              <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-3 py-2 space-y-0.5">
                {d.warnings > 0 && <p>규칙에 맞지 않는 항목 {d.warnings}개는 빼고 보여줘요.</p>}
                {d.excluded > 0 && <p>지시문처럼 보이는 말이 들어 있는 기존 이슈 {d.excluded}개는 AI에게 보내지 않았어요.</p>}
                {d.excluded > 0 && <p>"시스템:"·"프롬프트"처럼 AI에게 시키는 말로 보이면 평범한 문장도 걸러져요. 그런 말을 바꾸고 다시 만들면 들어가요.</p>}
                {d.truncated && <p>입력이 길어 이슈 일부만 AI에게 보냈어요.</p>}
              </div>
            )}
            <p className="text-xs text-gray-700 mt-3">AI가 만든 설계예요. 승인하기 전에는 아무것도 저장되지 않아요. 코드는 이 단계에서 만들어지지 않아요.</p>
          </Card>
          {R.existing.length > 0 && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-4 py-3">
              <p className="font-bold text-sm">기존 이슈에 덧붙일 설명이 있어요</p>
              <p className="mt-0.5">AI가 구체화한 설명이 {R.existing.length}건 있어요. 승인한 뒤에 하나씩 덧붙일지 고를 수 있어요. 기존 이슈는 자동으로 바뀌지 않아요.</p>
            </div>
          )}
          {d.ex && (
            <div role="group" aria-labelledby="pipe-ex-t" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
              <p id="pipe-ex-t" className="font-bold">기존 이슈에 이 설명을 덧붙일까요?</p>
              {d.ex === 'ask' ? (
                <>
                  <p className="text-xs mt-0.5">"체크 항목 12개 정리"(CWI-1)에 AI가 구체화한 설명이 있어요. 승인한 뒤에도 이슈는 자동으로 바뀌지 않아요.</p>
                  <div className="mt-2 flex gap-2"><button onClick={() => S.setEx('added')} className={sec}>덧붙이기</button><button onClick={() => S.setEx('ignored')} className={sec}>무시</button></div>
                </>
              ) : <p role="status" className="text-xs mt-0.5">{d.ex === 'added' ? '승인할 때 설명을 덧붙이도록 표시했어요. (데모라 실제로 바뀌지 않아요)' : '무시했어요. 기존 이슈는 그대로예요.'}</p>}
            </div>
          )}
          {d.confirming ? (
            <div role="alertdialog" aria-labelledby="pipe-discard-t" aria-describedby="pipe-discard-b" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
              <p id="pipe-discard-t" className="font-bold">이 설계를 버릴까요?</p>
              <p id="pipe-discard-b" className="mt-1">버리면 이 설계안은 사라지고 되돌릴 수 없어요. 프로젝트와 이슈는 그대로예요.</p>
              <p className="mt-1 text-xs">대신 "다시 만들기"를 누르면 새 설계안을 받을 수 있어요(구독 사용량을 또 써요).</p>
              <div className="mt-2 flex gap-2">
                <button ref={cancelRef} onClick={closeConfirm} className={sec}>취소</button>
                <button onClick={() => S.discard()} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>설계 버리기</button>
              </div>
            </div>
          ) : d.approving ? (
            <div role="dialog" aria-labelledby="pipe-appr-t" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
              <h2 ref={apprRef} tabIndex={-1} id="pipe-appr-t" className="font-bold text-base outline-none">이 설계를 승인할까요?</h2>
              <p className="mt-1">"{R.name}" · 모듈 {R.modules.length}개 · 문서 {R.docs.length}개 · 이슈 후보 {R.issues.length}개</p>
              <ul className="mt-2 list-disc pl-5 space-y-0.5">
                <li>승인하면 이슈 후보를 보드의 "할 일"에 추가하고, 설계 문서 초안을 "문서"에 저장해요.</li>
                <li>같은 제목의 이슈가 이미 있으면 건너뛰고, 일부만 반영되는 일은 없어요.</li>
                <li>승인해도 개발은 시작되지 않아요. 다음 단계에서 따로 물어봐요.</li>
              </ul>
              <p id="pipe-appr-d" className="mt-3">계속하려면 프로젝트 키 <b>{d.key}</b>를 입력해주세요.</p>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <input ref={keyRef2} aria-label="프로젝트 키 입력" aria-describedby="pipe-appr-d" value={d.appKey} onChange={(e) => S.setAppKey(e.target.value)} className={`h-9 w-40 rounded-lg px-3 bg-white outline-none focus:ring-2 focus:ring-indigo-500 ${d.appKey === d.key && d.key ? 'border-2 border-indigo-600' : 'border border-gray-500'}`} />
                {d.appKey === d.key && d.key ? <span className="text-xs font-bold text-indigo-800">✓ 일치해요</span> : <span className="text-xs">키가 맞아야 승인할 수 있어요</span>}
              </div>
              <div className="mt-3 flex gap-2">
                <button disabled={!(d.appKey === d.key && d.key) || d.appBusy} onClick={() => S.approve()} className={prim}>{d.appBusy ? '승인하는 중…' : '승인'}</button>
                <button onClick={closeApprove} className={sec}>취소</button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <button ref={apprBtn} onClick={() => S.askApprove()} className={prim}>설계 승인…</button>
              <button onClick={() => S.run()} className={sec}>다시 만들기</button>
              <button ref={discardBtn} onClick={() => S.askDiscard()} className={sec}>버리기</button>
              <span className="flex-1 text-right text-xs text-gray-700">승인해도 개발은 시작되지 않아요. 다음 단계에서 따로 물어봐요.</span>
            </div>
          )}
        </>
      )}

      {d.phase === 'approveFailed' && (
        <>
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
            {heading('설계를 승인하지 못했어요')}
            <p className="mt-1">{d.appErr === 'changed' ? '설계가 바뀌었어요. 아무것도 반영되지 않았어요. 설계를 다시 만들어 확인해주세요.' : d.appErr === 'service' ? '서비스에 문제가 생겼어요. 아무것도 반영되지 않았어요(일부만 반영되는 일은 없어요). 잠시 후 다시 시도해주세요.' : '서버에 연결하지 못했어요. 아무것도 반영되지 않았어요(일부만 반영되는 일은 없어요). 다시 시도하면 돼요.'}</p>
          </div>
          <div className="flex gap-2">
            {d.appErr === 'changed' ? <button onClick={() => S.run()} className={prim}>다시 만들기</button> : <button onClick={() => S.askApprove()} className={prim}>다시 시도</button>}
            <button onClick={() => S.close()} className={sec}>나중에</button>
          </div>
        </>
      )}

      {d.phase === 'approved' && (
        <>
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 text-sm px-4 py-3">
            {heading('✓ 설계를 승인했어요')}
            {!demo && <AfkApprovedBadge pid={d.projId} />}
            <p className="mt-1">{(() => { const tot = demo ? R.issues.length : d.added + d.skipped; const ad = demo ? R.issues.length - d.skipped : d.added; return d.skipped > 0 ? `이슈 후보 ${tot}개 중 ${ad}개를 보드의 "할 일"에 넣었어요. 같은 제목이 이미 있는 ${d.skipped}개는 건너뛰었어요.` : `이슈 후보 ${tot}개를 보드의 "할 일"에 넣었어요.`; })()}{demo ? ' 설계 문서 초안은 "문서"에 저장했어요.' : ''}</p>
            {demo && <p className="mt-1 text-xs">(데모라서 실제로는 저장하지 않았어요.)</p>}
            {!demo && d.existing.length > 0 && (
              <div className="mt-2 space-y-1.5">
                <p className="font-bold">기존 이슈에 이 설명을 덧붙일까요?</p>
                {d.existing.map((e) => (
                  <div key={e.id} className="rounded-md border border-green-300 bg-white px-3 py-2 text-xs">
                    <p>이슈 {e.id}에 AI가 구체화한 설명이 있어요. 눌러야만 덧붙여져요.</p>
                    <p className="mt-0.5 text-gray-700 break-words">{e.desc}</p>
                    {d.exDone[e.id] === 'added' ? <p role="status" className="mt-1 font-bold">덧붙였어요.</p> : d.exDone[e.id] === 'ignored' ? <p role="status" className="mt-1">무시했어요. 기존 이슈는 그대로예요.</p> : (
                      <div className="mt-1 flex gap-2 items-center"><button onClick={() => S.appendExisting(e)} className={sec}>덧붙이기</button><button onClick={() => S.ignoreExisting(e)} className={sec}>무시</button>{d.exDone[e.id] === 'fail' && <span role="alert" className="text-red-800 font-bold">덧붙이지 못했어요. 다시 시도해주세요.</span>}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {d.projId && <button onClick={openBoard} className={`mt-2 ${sec}`}>보드 보기</button>}
          </div>
          <Card>
            <h3 className="font-bold">다음 단계: 작업 명세 내보내기</h3>
            <p className="text-sm text-gray-700 mt-1">설계를 승인해도 개발은 자동으로 시작되지 않아요. 승인한 설계를 작업 명세로 내보내 Claude Code(PAAP Execution)에 붙여넣으면, 거기서 계획을 보고 한 번 더 승인한 뒤 개발해요. 이 화면은 파일을 만들거나 AI를 부르지 않아요.</p>
            {!d.ho.md && (
              <div className="mt-3">
                <label className="block text-xs font-bold text-gray-700">덧붙일 완료 기준 (선택, 한 줄에 하나, 최대 5줄)
                  <textarea value={d.ho.extra} onChange={(e) => S.setHoExtra(e.target.value)} rows={3} maxLength={600} aria-label="덧붙일 완료 기준" className="block mt-1 w-full rounded-lg border border-gray-500 bg-white px-2 py-1 text-sm font-normal" />
                </label>
                {d.ho.hist && (
                  <p data-testid="ho-hist" role="status" className="mt-2 text-xs text-gray-700">
                    {d.ho.hist.count === 0 ? '아직 내보낸 적이 없어요.' : `지금까지 ${d.ho.hist.count}번 내보냈어요. 마지막: ${d.ho.hist.last ? d.ho.hist.last.at : ''}${d.ho.hist.last && !d.ho.hist.last.current ? ' (그 뒤 설계가 바뀌었어요)' : ''}`}
                  </p>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <button onClick={() => S.loadHandoff()} disabled={d.ho.busy} className={prim}>{d.ho.busy ? '만드는 중…' : '작업 명세 만들기'}</button>
                  <button onClick={() => S.close()} className={sec}>나중에</button>
                </div>
              </div>
            )}
            {d.ho.err && (
              <p role="alert" className="mt-3 rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-3 py-2">
                {d.ho.err === 'root' ? '작업 명세를 내보낼 폴더가 설정되지 않았어요. 서버 설정 app.handoff.root 에 저장소·사용자 홈 밖의 폴더를 적어 주세요(서버 README 참고).'
                  : d.ho.err === 'off' ? 'AI 설계가 꺼져 있어서 내보낼 수 없어요.'
                  : d.ho.err === 'changed' ? '승인된 설계가 바뀌었거나 승인된 설계가 아니에요. 설계를 다시 확인해 주세요.'
                  : d.ho.err === 'long' ? '덧붙인 완료 기준이 너무 길어요. 줄여서 다시 시도해 주세요.'
                  : d.ho.err === 'net' ? '서버에 연결하지 못했어요. 다시 시도하면 돼요.' : '서비스에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.'}
              </p>
            )}
            {d.ho.md && (
              <div className="mt-3 space-y-3">
                <p className="text-sm font-bold">붙여넣기 전에 처음부터 끝까지 읽어 주세요. 모르는 지시가 있으면 붙여넣지 마세요.</p>
                <pre tabIndex={0} aria-label="작업 명세 미리보기" className="rounded-lg border border-gray-400 bg-gray-50 p-3 text-xs whitespace-pre-wrap break-words max-h-96 overflow-auto">{d.ho.md}</pre>
                {d.ho.excluded && (d.ho.excluded.suspected > 0 || d.ho.excluded.path > 0 || d.ho.excluded.deploy > 0) && (
                  <p className="text-xs text-gray-700">명세에서 뺀 항목: 의심 문구 {d.ho.excluded.suspected}개, 경로 {d.ho.excluded.path}개, 배포 {d.ho.excluded.deploy}개</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={() => S.copyHandoff()} className={prim}>복사</button>
                  <button onClick={() => S.downloadHandoff()} className={sec}>파일로 받기 (.md)</button>
                  <button onClick={() => S._ho({ md: '', copied: '' })} className={sec}>다시 만들기</button>
                  <button onClick={() => S.close()} className={sec}>나중에</button>
                  {d.ho.copied === 'ok' && <span role="status" className="text-sm font-bold text-green-800">복사했어요.</span>}
                  {d.ho.copied === 'fail' && <span role="alert" className="text-sm font-bold text-red-800">복사하지 못했어요. 파일로 받아 주세요.</span>}
                </div>
                <div className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                  <p className="font-bold">Claude Code에서 실행하는 방법</p>
                  <ol className="list-decimal pl-5 mt-1 space-y-0.5">
                    <li>저장소·사용자 홈 밖에 새 빈 폴더를 만들어요: <code className="break-all">{d.ho.target}</code></li>
                    <li>터미널에서 <code>paap/</code> 폴더로 이동해 <code className="break-all">claude --add-dir &quot;{d.ho.target}&quot;</code> 로 Claude Code를 열어요. paap/ 에서 열어야 PAAP 규칙이 적용돼요.</li>
                    <li>복사한 작업 명세를 붙여넣어요.</li>
                    <li>Claude Code가 계획을 보여 주면 읽고, 괜찮을 때만 승인해요. 끝나면 이슈 상태는 보드에서 직접 옮겨요.</li>
                  </ol>
                  <p data-testid="ho-scope-note" className="mt-2 text-xs text-gray-700">PAAP는 이 명세의 &apos;수정해도 되는 파일·폴더&apos; 목록을 읽어, 목록 밖 파일을 고치거나 파일을 쓰는 명령을 실행하려 하면 확인창을 띄워요. 목록에 없는 파일이 꼭 필요할 때만 허용하세요. 같은 대화에서 목록을 바꿔 붙여넣어도 처음 목록 밖 파일은 계속 확인을 받아요.</p>
                </div>
                {d.ho.hid > 0 && !demo && (
                  <div data-testid="ho-result" role="status" className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                    {(() => {
                      const r = d.ho.res, st = r?.state ?? '';
                      const tasks = Array.isArray(r?.tasks) ? r.tasks : [];
                      const claimed = tasks.filter((t) => t.claimed === '충족').length;
                      const list = tasks.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs">
                          {tasks.map((t) => (
                            <li key={t.ref}>작업 {t.ref} ↔ {t.issue ? `${t.issue} ${t.issueTitle ?? ''}` : '연결 안 됨'}: {t.claimed}(자체 보고){t.change === 'done' ? ' → 완료로 옮겼어요' : t.change === 'pending' ? ' → 반영하면 완료로 옮겨요' : ''}{t.note ? ` — ${t.note}` : ''}</li>
                          ))}
                        </ul>
                      );
                      if (st === 'applied') return (<><p className="font-bold">결과 반영됨: 충족 {claimed}/{tasks.length} <span className="font-normal text-xs">(Claude Code의 자체 보고예요{r.mode === 'confirm' ? ', 확인해서 반영했어요' : ''})</span></p>{list}<button onClick={() => S.undoHo()} disabled={d.ho.resBusy} className={`mt-2 ${sec}`}>되돌리기</button></>);
                      if (st === 'already') return (<><p className="font-bold">{r.resultState === 'undone' ? '되돌린 결과예요. 같은 결과 파일은 다시 반영하지 않아요.' : '이미 반영한 결과예요.'}{Number.isInteger(r.restored) ? ` (되돌림 ${r.restored}개, 건너뜀 ${r.skipped ?? 0}개)` : ''}</p>{list}</>);
                      if (st === 'needs_confirm') return (<><p className="font-bold">확인이 필요해요</p><ul className="mt-1 list-disc pl-5 text-xs">{(r.reasons ?? []).map((c) => <li key={c}>{HO_REASONS[c] ?? '확인이 필요한 항목이 있어요'}</li>)}</ul>{list}<p className="mt-1 text-xs text-gray-700">아래는 Claude Code의 자체 보고예요. 작업과 이슈의 짝이 맞는지 보고 눌러 주세요.</p><button onClick={() => S.confirmHo()} disabled={d.ho.resBusy} className={`mt-2 ${prim}`}>반영</button></>);
                      if (st === 'stale') return <p>설계가 바뀌었거나 새로 내보내서 이 명세의 결과는 오래됐어요. 새 명세로 다시 진행해 주세요.</p>;
                      if (st === 'invalid') return <p className="font-bold">{HO_INVALID[r.code] ?? '결과 파일 형식 오류 — 다시 실행해 파일을 새로 쓰게 하세요.'}</p>;
                      return <p>결과를 기다리고 있어요. Claude Code가 끝나 결과 파일을 쓰면 이슈가 알아서 완료로 옮겨져요(자체 보고를 반영해요). <button onClick={() => S.syncHo(true)} disabled={d.ho.resBusy} className={`ml-1 ${sec}`}>지금 확인</button></p>;
                    })()}
                    {d.ho.resErr && <p role="alert" className="mt-1 text-xs font-bold text-red-800">{d.ho.resErr}</p>}
                  </div>
                )}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}


/* 서버 모드: AI가 뉴스를 보고 만든 제안 (agent/frontend-proposal-spec.md §1). 제안 목록은 서버에 저장되지 않아 새로고침하면 사라진다. */
const CARD_FOCUS = 'focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 outline-none';
const hmFull = (ms) => { const d = new Date(ms); return `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${hm(ms)}`; };

function ProposalEdit({ p, onClose }) {
  const [name, setName] = useState(p.name), [key, setKey] = useState(p.key);
  const [err, setErr] = useState(p.edit?.err ?? null);
  const nameRef = useRef(null), keyRef = useRef(null);
  const nonce = p.edit?.nonce ?? 0;
  useEffect(() => {
    const e = p.edit?.err ?? null;
    setErr(e);
    if (e?.field === 'key') keyRef.current?.focus(); // 키 충돌이면 포커스는 키 입력으로
    else if (e?.field === 'name') nameRef.current?.focus();
    else { nameRef.current?.focus(); nameRef.current?.select(); }
  }, [nonce]);
  const save = () => {
    const bad = useProposalStore.getState().saveEdit(p.uid, name, key);
    if (bad) { setErr(bad); (bad.field === 'key' ? keyRef : nameRef).current?.focus(); } else onClose();
  };
  const field = (f) => (err?.field === f ? { 'aria-invalid': 'true', 'aria-describedby': `${p.uid}-err` } : {});
  const box = (f) => `h-10 rounded-lg px-3 text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500 ${err?.field === f ? 'border-2 border-red-700' : 'border border-gray-500'}`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} className="rounded-lg border border-gray-300 bg-gray-50 p-3 space-y-2">
      <div className="font-bold text-sm">이름과 키 바꾸기</div>
      <div className="flex gap-3 flex-wrap items-end">
        <label className="text-xs font-bold text-gray-700">프로젝트 이름
          <input ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} {...field('name')} className={`${box('name')} block mt-1 w-[360px] font-normal`} />
        </label>
        <label className="text-xs font-bold text-gray-700">키
          <input ref={keyRef} value={key} onChange={(e) => setKey(e.target.value)} {...field('key')} className={`${box('key')} block mt-1 w-[140px] font-normal`} />
        </label>
      </div>
      {err && <p id={`${p.uid}-err`} role="alert" className="text-xs font-bold text-red-800">! {err.msg}</p>}
      <p className="text-xs text-gray-600">이름은 40자까지, 키는 영문 대문자 2~5자예요. 키는 이슈 번호 앞에 붙어요(예: CWI-1).</p>
      <div className="flex gap-2">
        <button type="submit" className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 ${CARD_FOCUS}`}>저장</button>
        <button type="button" onClick={onClose} className={`h-9 px-4 rounded-lg border border-gray-500 text-gray-800 text-sm font-bold bg-white hover:bg-gray-100 ${CARD_FOCUS}`}>취소</button>
      </div>
    </form>
  );
}

// 근거를 사건(cid)별로 묶는다. 서버가 cid를 안 주면 한 묶음(기존 표시 그대로).
function evGroups(ev) {
  const m = new Map();
  ev.forEach((e) => { const k = e.cid || '_'; if (!m.has(k)) m.set(k, { key: k, items: [] }); m.get(k).items.push(e); });
  return [...m.values()];
}
function ProposalCardView({ p, i }) {
  const S = useProposalStore.getState();
  const creating = useProposalStore((s) => s.creating);
  const editBtn = useRef(null);
  const closeEdit = () => { S.closeEdit(p.uid); setTimeout(() => editBtn.current?.focus(), 0); };
  const canCreate = !creating && p.st === 'idle' && !p.edit;
  const typeTone = { story: 'border-green-700 text-green-800', bug: 'border-red-700 text-red-800', task: 'border-blue-700 text-blue-800' };
  return (
    <details open className="bg-white border border-gray-200 rounded-xl">
      <summary className={`cursor-pointer p-5 rounded-xl ${CARD_FOCUS}`}>
        <span className="inline-flex items-center gap-2 flex-wrap align-middle">
          <Badge tone="indigo">제안 {i + 1}</Badge>
          <span className="text-[17px] font-bold">{p.name}</span>
          <Badge>키 {p.key}</Badge>
          {p.keyFixed && <Badge tone="amber">고쳐진 키</Badge>}
          {p.st === 'done' && <Badge tone="green">✓ 만들었어요</Badge>}
        </span>
        <span className="block text-xs text-gray-600 mt-1">근거 뉴스 {p.evidence.length}건 · 출처 {new Set(p.evidence.map((e) => e.src).filter((x) => x)).size}곳{evGroups(p.evidence).length > 1 ? ` · 사건 ${evGroups(p.evidence).length}개` : ''} · 이슈 초안 {p.issues.length}개</span>
      </summary>
      <div className="px-5 pb-5 space-y-3 text-sm">
        {p.keyFixed && <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded px-2 py-1">키 {p.key}: 서버가 고친 키예요. 필요하면 바꿔주세요.</p>}
        <p className="text-xs text-gray-700">AI가 만든 글이에요. 아래 목표·이유·이슈 내용이 그대로 프로젝트에 저장되고 이후 기획 도우미가 읽어요. 만들기 전에 전부 읽어 주세요.</p>
        <p><b>목표</b> <span className="text-gray-700 break-words">{p.goal}</span></p>
        <p><b>왜 필요한가요?</b> <span className="text-gray-700">{p.why}</span></p>
        <div>
          <div className="font-bold mb-1">근거 뉴스</div>
          {p.evidence.length === 1 && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1 mb-1">근거 뉴스가 1건뿐이에요. 참고용으로만 봐주세요.</p>}
          {evGroups(p.evidence).length > 1 && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1 mb-1">서로 다른 사건 {evGroups(p.evidence).length}개의 뉴스가 섞여 있어요. 사건별로 나눠 보여 드려요.</p>}
          {evGroups(p.evidence).map((g, gi, all) => (
            <div key={g.key} className={all.length > 1 ? 'mb-1.5' : ''}>
              {all.length > 1 && <div className="text-xs font-bold text-gray-700">사건 {gi + 1} · 뉴스 {g.items.length}건 · 출처 {new Set(g.items.map((e) => e.src).filter((x) => x)).size}곳</div>}
              <ul className="space-y-0.5">
                {g.items.map((e) => (
                  <li key={e.nid || e.title} className="text-gray-700">
                    {safeUrl(e.url)
                      ? <a href={safeUrl(e.url)} target="_blank" rel="noreferrer" aria-label={`${e.title} (새 창에서 열림)`} className="text-indigo-700 underline">{e.title}</a>
                      : <span>{e.title}</span>}
                    {e.src && <span className="text-xs text-gray-600"> · {e.src}</span>}{safeUrl(e.url) && <span className="text-xs text-gray-600"> · 원문 보기 ↗</span>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div>
          <div className="font-bold mb-1">이슈 초안 {p.issues.length}개 <span className="font-normal text-xs text-gray-600">· 만들어진 뒤에 보드에서 바꿀 수 있어요</span></div>
          <ul className="space-y-1">
            {p.issues.map((x, k) => (
              <li key={k} className="flex items-center gap-2">
                <span className={`shrink-0 px-1.5 py-0.5 rounded border text-xs font-bold ${typeTone[x.type]}`}>{TYPES[x.type][0]}</span>
                <span className="flex-1 min-w-0 break-words text-gray-800">{x.title}{x.desc && <span className="block text-xs text-gray-700 font-normal">{x.desc}</span>}</span>
                <Badge tone={PRIORITY_TONE[x.priority]}>{x.priority}</Badge>
              </li>
            ))}
          </ul>
        </div>

        {p.st === 'idle' && (p.edit
          ? <ProposalEdit p={p} onClose={closeEdit} />
          : <button ref={editBtn} onClick={() => S.openEdit(p.uid)} className={`text-xs font-bold text-indigo-700 underline ${CARD_FOCUS} rounded`}>이름·키 바꾸기</button>)}
        {p.edit && p.st === 'idle' && <p className="text-xs text-gray-700">고치는 동안에는 프로젝트를 만들 수 없어요. 저장하거나 취소하면 다시 만들 수 있어요.</p>}
        {p.createErr && <p role="alert" className="text-xs font-bold text-red-800 bg-red-50 border border-red-300 rounded px-2 py-1.5">{p.createErr}</p>}

        {p.st === 'creating' && (
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 px-3 py-2">
            <p className="font-bold">{p.pid ? `프로젝트 "${p.name}"의 이슈를 만드는 중이에요` : `프로젝트 "${p.name}"를 만드는 중이에요`}</p>
            <p className="text-xs mt-0.5">이슈 {p.total}개 중 {p.done}개를 만들었어요</p>
            <div role="progressbar" aria-label="이슈 만들기 진행" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.done} className="h-2 rounded bg-indigo-200 mt-1.5 overflow-hidden"><div className="h-2 bg-indigo-700" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></div>
            <p className="text-xs mt-1.5">이 화면을 닫지 마세요. 중간에 멈추면 만들어진 데까지만 남아요.</p>
          </div>
        )}
        {p.st === 'partial' && (
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2">
            <p className="font-bold">프로젝트 "{p.name}"는 만들어졌어요</p>
            <p className="text-xs mt-0.5">이슈 {p.total}개 중 {p.done}개만 만들었어요. {p.failed.length}개는 서버에 연결하지 못해 만들지 못했어요.</p>
            <ul className="text-xs mt-1 list-disc pl-4">{p.failed.map((x, k) => <li key={k} className="break-words">{x.title}</li>)}</ul>
            <div className="mt-2 flex gap-2">
              <button disabled={creating} onClick={() => S.retryFailed(p.uid)} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40 ${CARD_FOCUS}`}>실패한 {p.failed.length}개 다시 만들기</button>
              <button onClick={() => S.open(p.uid)} className={`h-9 px-4 rounded-lg border border-gray-500 text-gray-800 text-sm font-bold bg-white hover:bg-gray-100 ${CARD_FOCUS}`}>프로젝트 열기</button>
            </div>
          </div>
        )}
        {p.st === 'done' && (
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 px-3 py-2">
            <p className="font-bold">✓ 프로젝트 "{p.name}"를 만들었어요</p>
            <p className="text-xs mt-0.5">이슈 {p.total}개를 보드의 "할 일"에 넣었어요. 다음은 설계 만들기예요.</p>
            <p className="text-xs">설계를 승인하기 전에는 코드를 만들지 않아요.</p>
            <div className="mt-2 flex gap-2"><button onClick={() => usePipeStore.getState().open({ projId: p.pid, name: p.name, key: p.key, total: p.total })} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 ${CARD_FOCUS}`}>다음 단계: 설계 만들기</button><button onClick={() => S.open(p.uid)} className={`h-9 px-4 rounded-lg border border-green-700 text-green-900 text-sm font-bold bg-white hover:bg-green-100 ${CARD_FOCUS}`}>프로젝트 열기</button></div>
          </div>
        )}

        {p.st === 'idle' && (
          <div className="flex items-center gap-2 pt-1">
            <button disabled={!canCreate} onClick={() => S.create(p.uid)} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed ${CARD_FOCUS}`}>이 제안으로 프로젝트 만들기</button>
            <button disabled={creating} onClick={() => S.ignore(p.uid)} className={`h-9 px-4 rounded-lg border border-gray-500 text-gray-800 text-sm font-bold bg-white hover:bg-gray-100 disabled:opacity-40 ${CARD_FOCUS}`}>이 제안 무시</button>
          </div>
        )}
      </div>
    </details>
  );
}

function ProposalsLive() {
  const { phase, err, items, at, slow, creating, note } = useProposalStore();
  const avail = useChatStore((s) => s.avail);
  const newsCount = useNewsStore((s) => s.items.length);
  const setCurrent = useNavStore((s) => s.setCurrent);
  useEffect(() => () => useProposalStore.getState().abortCreate(), []); // 화면을 떠나면 만들던 요청은 끊는다(이미 만든 건 남는다)
  const off = avail.state === 'off';
  const loading = phase === 'loading';
  const nonews = err?.kind === 'nonews' && newsCount === 0;
  const limited = err?.kind === 'limit' && err.until > Date.now();
  const disabled = loading || creating || off || nonews || limited;
  const label = loading ? '만드는 중…' : phase === 'idle' ? '프로젝트 제안 받기' : '다시 제안받기';
  const errTone = { failed: 'border-red-300 bg-red-50 text-red-900', limit: 'border-amber-300 bg-amber-50 text-amber-900', busy: 'border-indigo-200 bg-indigo-50 text-indigo-900', nonews: 'border-indigo-200 bg-indigo-50 text-indigo-900', off: 'border-gray-300 bg-gray-50 text-gray-800' };
  let line = '아직 제안을 받지 않았어요. 버튼을 누르면 AI가 최근 뉴스를 보고 프로젝트를 제안해요.';
  if (loading) line = `프로젝트 제안을 만드는 중이에요… 잠시만 기다려주세요.${slow ? ' 조금 더 걸리고 있어요.' : ''}`;
  else if (phase === 'ready' && items.length) line = `최근 뉴스를 바탕으로 만든 제안 ${items.length}개 · ${hmFull(at)}`;
  else if (phase === 'ready') line = '모든 제안을 닫았어요. 다시 제안받기로 새로 받을 수 있어요.';
  else if (phase === 'empty') line = '';
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
        <p className="font-bold">AI가 만든 제안이에요. 결정은 내가 해요.</p>
        <p className="text-xs mt-0.5">"이 제안으로 프로젝트 만들기"를 눌러야 프로젝트와 이슈가 만들어져요.</p>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <div role="status" className="text-sm text-gray-700 flex-1 min-w-0">{loading && <span aria-hidden="true" className="inline-block motion-safe:animate-spin mr-1">⟳</span>}{line}</div>
        <button disabled={disabled} onClick={() => useProposalStore.getState().generate()} className={`h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed ${CARD_FOCUS}`}>{label}</button>
        {nonews && <span className="text-xs text-gray-700">먼저 뉴스를 가져와주세요. <button onClick={() => setCurrent('news')} className={`font-bold text-indigo-700 underline ${CARD_FOCUS} rounded`}>오늘의 뉴스로 가기</button></span>}
        {limited && <span className="text-xs text-gray-700">(<time>{hm(err.until)}</time>부터 가능)</span>}
        {off && <span className="text-xs text-gray-700">AI 꺼짐</span>}
      </div>
      <p role="status" className={note ? 'text-xs text-gray-700' : 'sr-only'}>{note}</p>
      {off && !err && <div className="rounded-lg border border-gray-300 bg-gray-50 text-gray-800 text-sm px-4 py-3">AI 사용이 꺼져 있어서 제안을 받을 수 없어요. 서버에서 AI 사용을 켜면 쓸 수 있어요.</div>}
      {err && (
        <div role={err.kind === 'failed' ? 'alert' : 'status'} className={`rounded-lg border text-sm px-4 py-3 ${errTone[err.kind]}`}>
          <p className="font-bold">{err.title}</p>
          <p className="mt-0.5">{err.body}</p>
          {err.kind === 'failed' && <button disabled={disabled} onClick={() => useProposalStore.getState().generate()} className={`mt-2 h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800 disabled:opacity-40 ${CARD_FOCUS}`}>다시 시도</button>}
        </div>
      )}
      {phase === 'empty' && (
        <div className="rounded-lg border border-gray-300 bg-white text-sm px-4 py-4">
          <p className="font-bold">지금 뉴스로는 제안할 프로젝트를 찾지 못했어요</p>
          <p className="text-gray-700 mt-0.5">뉴스가 더 쌓인 뒤에 다시 받아보거나, 기획 도우미와 직접 이야기해보세요.</p>
          <button onClick={() => document.querySelector('aside textarea')?.focus()} className={`mt-2 h-8 px-3 rounded-lg border border-gray-500 text-gray-800 text-xs font-bold bg-white hover:bg-gray-100 ${CARD_FOCUS}`}>기획 도우미에게 물어보기</button>
        </div>
      )}
      {loading ? (
        <div aria-hidden="true" className="space-y-3">
          {[0, 1].map((k) => <div key={k} className="bg-white border border-gray-200 rounded-xl p-5"><div className="h-5 w-1/2 rounded bg-gray-200 motion-safe:animate-pulse" /><div className="h-3 w-3/4 rounded bg-gray-100 mt-3" /><div className="h-3 w-2/3 rounded bg-gray-100 mt-2" /></div>)}
          <p className="text-xs text-gray-600">화면을 닫아도 뉴스는 그대로예요. 제안은 승인 전에는 저장되지 않아요.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {(() => {
            const cnt = {}; items.forEach((p) => { if (p.key && !p.pid) cnt[p.key] = (cnt[p.key] || 0) + 1; });
            return Object.keys(cnt).filter((k) => cnt[k] > 1).map((k) => (
              <div key={k} role="note" className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                <p className="text-sm font-bold text-amber-900">두 제안의 키가 같아요({k})</p>
                <p className="text-xs text-amber-900 mt-1">하나를 먼저 만들면 다른 하나는 키가 겹쳐요. 만들기 전에 "이름·키 바꾸기"로 한쪽 키를 바꿔주세요.</p>
              </div>
            ));
          })()}
          {items.map((p, i) => <ProposalCardView key={p.uid} p={p} i={i} />)}
        </div>
      )}
      {!loading && items.length > 0 && <p className="text-xs text-gray-600">제안 목록은 서버에 저장되지 않아요. 새로고침하면 사라져요.</p>}
    </div>
  );
}

/* ───────── 개발 단계 (데모 데이터: 서버 API 없음. design-notes/pipeline-stage-states.md v01~v12) ───────── */
const DEV_MAX_FILES = 30;
const DEV_STEPS = ['준비', '파일 만들기', '정리'];
const DEV_FILES = {
  camp: [
    ['README.md', ['# 겨울철 캠핑장 한파 대비 점검 도구', '', '## 실행 방법', '1. 이 폴더의 index.html을 브라우저로 엽니다.', '2. 체크 항목을 눌러 점검을 시작합니다.', '', '## 주의', '- 참고용이며 안전을 보증하지 않습니다.']],
    ['index.html', ['<!doctype html>', '<html lang="ko">', '<head><meta charset="utf-8"><title>한파 대비 점검<\/title><\/head>', '<body><main id="app"><\/main><script src="src/app.js"><\/script><\/body>', '<\/html>']],
    ['src/rules.js', ['// 점검 결과 등급 규칙(예시)', 'export const GRADES = ["양호", "주의", "위험"];', 'export function grade(score) {', '  return score >= 8 ? 2 : score >= 4 ? 1 : 0;', '}']],
    ['src/checklist.js', ['export const ITEMS = [', '  { id: "stove", label: "난로 일산화탄소 경보기를 챙겼다" },', '  { id: "tent", label: "텐트 결로·환기구를 확인했다" },', '  { id: "ice", label: "진입로 결빙을 확인했다" },', '];']],
    ['src/app.js', ['import { ITEMS } from "./checklist.js";', 'import { grade } from "./rules.js";', 'const app = document.getElementById("app");', 'app.textContent = `점검 항목 ${ITEMS.length}개`;']],
    ['style.css', ['body { font-family: sans-serif; margin: 2rem; }', 'main { max-width: 640px; }']],
    ['data/items.json', ['{ "version": 1, "items": 12 }']],
  ],
  other: [
    ['README.md', ['# 독서 모임 날짜 투표 앱', '', '## 실행 방법', '1. 이 폴더의 index.html을 브라우저로 엽니다.', '2. 모임을 만들고 후보 날짜에 투표합니다.']],
    ['index.html', ['<!doctype html>', '<html lang="ko">', '<head><meta charset="utf-8"><title>날짜 투표<\/title><\/head>', '<body><main id="app"><\/main><script src="src/app.js"><\/script><\/body>', '<\/html>']],
    ['src/vote.js', ['export function tally(votes) {', '  const out = {};', '  for (const v of votes) out[v.date] = (out[v.date] ?? 0) + 1;', '  return out;', '}']],
    ['src/app.js', ['import { tally } from "./vote.js";', 'document.getElementById("app").textContent = "투표를 시작해요";']],
    ['style.css', ['body { font-family: sans-serif; margin: 2rem; }']],
  ],
};
const DEV_SCENARIOS = [['camp', '결과 보기(캠핑 점검 예시)'], ['other', '결과 보기(다른 주제 예시)'], ['timeout', '시간 초과로 실패'], ['outside', '폴더 밖 쓰기를 막고 멈춤'], ['net', '서버 연결 끊김'], ['filelimit', '파일 한도(40개)에 도달'], ['quota', '시작 불가: 구독 한도'], ['daily', '시작 불가: 하루 횟수'], ['busy', '시작 불가: 다른 개발 진행 중']];
const devMade = (d) => Math.min(d.files, DEV_FILES[d.scenario === 'other' ? 'other' : 'camp'].length);
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
let devTimer = 0, devSeq = 0, devCtl = null, devTick = 0;
const DEV_LIVE_MAX = 30; // 서버 ExecStore.MAX_FILES
// 시작 요청이 JSON 오류로 거절될 때(스트림 시작 전) 화면 상태로 바꾼다
function devErr(status, code, details, retryAfter) {
  const sec = parseInt(retryAfter, 10), rs = Number.isFinite(sec) && sec > 0 ? sec : Number.isFinite(details?.retryAfterSec) ? details.retryAfterSec : 0;
  if (code === 'llm_unavailable') return { phase: 'off' };
  if (['design_not_approved', 'exec_exists', 'design_changed', 'design_too_large', 'exec_limit'].includes(code)) return { phase: 'blocked', why: code };
  if (code === 'exec_busy' || code === 'llm_busy') return { phase: 'limit', why: 'busy' };
  if (code === 'rate_limited') return details?.kind === 'exec_day' ? { phase: 'limit', why: 'daily', until: Date.now() + (rs || 3600) * 1000 } : { phase: 'limit', why: 'busy' };
  if (code === 'llm_quota_exhausted') return { phase: 'limit', why: 'quota', until: Date.now() + (rs || 1800) * 1000 };
  if (status === 400 && details?.field === 'confirmKey') return { phase: 'confirm', keyBad: true };
  return { phase: 'failed', why: 'service' };
}
const DEV_STOP = { limit: ['파일 한도(30개 또는 합계 1MB)에 도달해 중간에 멈췄어요', '정해 둔 한도까지만 만들어서 완성되지 않았을 수 있어요.'], time: ['시간(15분)이 다 돼서 중간에 멈췄어요', '만든 파일까지만 남아 있어요.'], calls: ['AI 호출 횟수(8회)를 다 써서 중간에 멈췄어요', '만든 파일까지만 남아 있어요.'], quota: ['구독 사용량 한도에 가까워 중간에 멈췄어요', '나중에 새로 시작할 수 있어요.'], bad_output: ['AI가 쓸 수 있는 파일을 만들지 못해 중간에 멈췄어요', '만든 파일까지만 남아 있어요.'] };
const DEV_INIT = { files: 0, elapsed: 0, phase: 'confirm', key: '', cancelAsk: false, discardAsk: false, why: '', issueCards: [{ id: 'a', t: 'PRJ-1', st: 'wait' }], nonce: 1 };
const useDevStore = create((set, get) => ({
  dev: null,
  reset: () => { clearInterval(devTimer); clearInterval(devTick); devSeq++; devCtl?.abort(); set({ dev: null }); },
  _d: (patch) => set((s) => (s.dev ? { dev: { ...s.dev, ...patch, nonce: s.dev.nonce + (patch.phase && patch.phase !== s.dev.phase ? 1 : 0) } } : {})),
  // 설계 승인 화면에서 [개발 시작…]: 시작 불가 3종은 바로 한도 화면, 그 밖엔 시작 확인
  open: (scenario) => {
    const pd = usePipeStore.getState().design;
    if (!isDemo() && pd?.live?.id && pd.projId) { set({ dev: { ...DEV_INIT, live: true, pid: pd.projId, designId: pd.live.id, scenario: 'live', phase: 'confirm', view: 'plain', pv: 'closed', fileList: [], contents: null, runId: null, step: 0, of: 0, keyBad: false, until: Date.now() } }); return; }
    const lim = ['quota', 'daily', 'busy'].includes(scenario);
    set({ dev: { ...DEV_INIT, scenario, phase: lim ? 'limit' : 'confirm', why: lim ? scenario : '', until: Date.now() + 90 * 60000 } });
  },
  close: () => { clearInterval(devTimer); clearInterval(devTick); devSeq++; devCtl?.abort(); set({ dev: null }); },
  setKey: (key) => get()._d({ key }),
  run: () => {
    if (get().dev?.live) return get()._runLive();
    const sc = get().dev?.scenario; clearInterval(devTimer);
    const total = DEV_FILES[sc === 'other' ? 'other' : 'camp'].length;
    get()._d({ phase: 'running', files: 0, elapsed: 0, cancelAsk: false, discardAsk: false, key: '' });
    devTimer = setInterval(() => {
      const d = get().dev;
      if (!d || d.phase !== 'running') return clearInterval(devTimer);
      if (d.cancelAsk) return; // 취소 확인 중엔 진행을 멈춰 둔다(데모)
      const files = sc === 'filelimit' ? Math.min(DEV_MAX_FILES, d.files + 8) : d.files + 1, elapsed = d.elapsed + 40;
      const stop = (phase, why) => { clearInterval(devTimer); get()._d({ phase, why, files, elapsed }); };
      if (sc === 'timeout' && files >= 5) return stop('failed', 'timeout');
      if (sc === 'outside' && files >= 3) return stop('failed', 'outside');
      if (sc === 'net' && files >= 4) return stop('failed', 'net');
      if (sc === 'filelimit' && files >= DEV_MAX_FILES) return stop('stopped', 'files');
      if (sc !== 'filelimit' && files > total) { clearInterval(devTimer); return get()._d({ phase: 'result', files: total, elapsed, at: Date.now() }); }
      get()._d({ files, elapsed });
    }, 1100);
  },
  askCancel: () => get()._d({ cancelAsk: true }),
  keepGoing: () => get()._d({ cancelAsk: false }),
  cancel: () => { clearInterval(devTimer); if (get().dev?.live) { clearInterval(devTick); devSeq++; devCtl?.abort(); } get()._d({ phase: 'cancelled', cancelAsk: false }); },
  review: () => {
    const d = get().dev;
    if (!d?.live) return get()._d({ phase: 'result', at: Date.now() });
    get()._d({ phase: 'result', at: Date.now(), partial: d.phase !== 'result' && d.phase !== 'discardConfirm' ? true : d.partial });
    if (d.runId && !d.contents) get()._loadFiles();
    if (d.runId && d.detailLoaded !== true) get()._loadDetail();
  },
  askDiscard: () => get()._d({ phase: 'discardConfirm' }),
  adopt: async () => {
    const d = get().dev;
    if (!d?.live) return get()._d({ phase: 'adopted' });
    get()._d({ busy: true, actErr: '' });
    try { await api('POST', `/projects/${d.pid}/exec/${d.runId}/adopt`, {}); get()._d({ phase: 'adopted', busy: false }); }
    catch (e) { get()._d({ busy: false, actErr: e.status === 404 ? '결과를 찾을 수 없어요. 이미 지워졌을 수 있어요.' : e.code === 'exec_not_reviewable' ? '끝난 결과만 채택할 수 있어요.' : '채택하지 못했어요. 잠시 뒤 다시 시도해주세요.' }); }
  },
  discard: async () => {
    const d = get().dev;
    if (!d?.live || !d.runId) return get().close();
    get()._d({ busy: true, actErr: '' });
    try { await api('DELETE', `/projects/${d.pid}/exec/${d.runId}`); get().close(); }
    catch (e) { if (e.status === 404) get().close(); else get()._d({ busy: false, actErr: '버리지 못했어요. 잠시 뒤 다시 시도해주세요.' }); }
  },
  // 결과 파일 목록(없으면 서버에서 읽음)과 각 파일 본문을 평문으로 가져온다
  // 미리보기: 평문이 기본, [열기]를 누른 뒤에만 iframe을 만든다(경고가 있으면 두 번째 확인)
  setView: (view) => get()._d({ view, pv: 'closed' }),
  askOpenPv: (risky) => get()._d({ pv: risky ? 'confirm2' : 'open' }),
  openPv: () => get()._d({ pv: 'open' }),
  closePv: () => get()._d({ pv: 'closed' }),
  // 서버가 알려 주는 미리보기 사용 가능 여부(previewEnabled: 스위치, reviewable: done·partial·adopted)
  _loadDetail: async () => {
    const d0 = get().dev; if (!d0?.live || !d0.runId) return;
    const seq = devSeq, runId = d0.runId;
    try {
      const r = await api('GET', `/projects/${d0.pid}/exec/${runId}`);
      if (seq === devSeq && get().dev?.runId === runId) get()._d({ previewEnabled: r.previewEnabled === true, reviewable: r.reviewable === true, detailLoaded: true });
    } catch { if (seq === devSeq && get().dev?.runId === runId) get()._d({ previewEnabled: false, reviewable: false, detailLoaded: true }); }
  },
  _loadFiles: async () => {
    const d0 = get().dev; if (!d0?.live || !d0.runId) return;
    const seq = devSeq, runId = d0.runId;
    const ok = () => seq === devSeq && get().dev?.runId === runId;
    try {
      let list = d0.fileList;
      if (!list?.length) { const r = await api('GET', `/projects/${d0.pid}/exec/${runId}/files`); if (!ok()) return; list = Array.isArray(r.files) ? r.files : []; get()._d({ fileList: list, notice: typeof r.notice === 'string' ? r.notice : d0.notice, noticeSub: typeof r.noticeSub === 'string' ? r.noticeSub : d0.noticeSub }); }
      const contents = {};
      for (const f of list.slice(0, 40)) {
        const p = typeof f?.path === 'string' ? f.path : '';
        if (!p) continue;
        try {
          const res = await fetch(`/api/projects/${d0.pid}/exec/${runId}/files/content?path=${encodeURIComponent(p)}`, { credentials: 'same-origin' });
          if (!ok()) return;
          if (res.status === 401) { useAuthStore.getState().sessionEnded(); return; }
          contents[p] = res.ok ? (await res.text()).slice(0, 120000).split(/\r?\n/).slice(0, 2000) : ['(이 파일을 불러오지 못했어요)'];
        } catch { contents[p] = ['(이 파일을 불러오지 못했어요)']; }
      }
      if (ok()) get()._d({ contents });
    } catch { if (ok()) get()._d({ contents: {}, loadErr: true }); }
  },
  _runLive: async () => {
    const d0 = get().dev; if (!d0?.live) return;
    const key = d0.key, pid = d0.pid, seq = ++devSeq;
    devCtl?.abort(); const ctl = devCtl = new AbortController();
    clearInterval(devTick);
    const t0 = Date.now();
    get()._d({ phase: 'running', files: 0, step: 0, of: 0, elapsed: 0, runId: null, cancelAsk: false, discardAsk: false, key: '', keyBad: false, fileList: [], contents: null, loadErr: false, partial: false, actErr: '', busy: false, view: 'plain', pv: 'closed', previewEnabled: false, reviewable: false, detailLoaded: false });
    devTick = setInterval(() => { if (seq !== devSeq) return clearInterval(devTick); if (get().dev?.phase === 'running') get()._d({ elapsed: Math.floor((Date.now() - t0) / 1000) }); }, 1000);
    const live = () => seq === devSeq && !!get().dev;
    const end = (patch) => { clearInterval(devTick); if (live()) get()._d(patch); };
    let finished = false;
    const timer = setTimeout(() => ctl.abort(), 16 * 60000);
    try {
      let res;
      try { res = await fetch(`/api/projects/${encodeURIComponent(pid)}/exec`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...HUB_HDR }, body: JSON.stringify({ designId: d0.designId, confirmKey: key }), signal: ctl.signal }); }
      catch (e) { if (e?.name === 'AbortError') throw e; return end({ phase: 'failed', why: 'net' }); }
      if (!live()) return;
      if (res.status !== 200) {
        let data = null; try { data = await res.json(); } catch { /* JSON 아님 */ }
        if (res.status === 401) { clearInterval(devTick); useAuthStore.getState().sessionEnded(); return; }
        return end(devErr(res.status, data?.error?.code || '', data?.error?.details, res.headers.get('Retry-After')));
      }
      const reader = res.body.getReader(), dec = new TextDecoder('utf-8');
      let buf = '';
      const onEvent = (raw) => {
        let ev = 'message'; const data = [];
        for (const line of raw.split(/\r?\n/)) {
          if (!line || line.startsWith(':')) continue;
          if (line.startsWith('event:')) ev = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        let d; try { d = JSON.parse(data.join('\n')); } catch { return; }
        if (!d || typeof d !== 'object' || !live()) return;
        if (ev === 'meta') { if (typeof d.runId === 'string') get()._d({ runId: d.runId }); }
        else if (ev === 'progress') { get()._d({ step: Number.isInteger(d.step) ? d.step : 0, of: Number.isInteger(d.of) ? d.of : 0, files: Number.isInteger(d.files) ? Math.min(d.files, DEV_LIVE_MAX) : 0 }); }
        else if (ev === 'done') {
          finished = true;
          const files = Array.isArray(d.files) ? d.files.filter((f) => f && typeof f.path === 'string').slice(0, 40) : [];
          const sum = (o) => (o && typeof o === 'object' ? Object.values(o).reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0) : 0);
          const base = { fileList: files, files: files.length, notice: typeof d.notice === 'string' ? d.notice : '', noticeSub: typeof d.noticeSub === 'string' ? d.noticeSub : '', nDropped: sum(d.dropped), nWarn: sum(d.warnings), nDanger: Number.isFinite(d.warnings?.danger) ? d.warnings.danger : 0, at: Date.now() };
          const why = typeof d.stoppedReason === 'string' ? d.stoppedReason : '';
          clearInterval(devTick);
          if (d.status === 'done') { get()._d({ ...base, phase: 'result' }); get()._loadFiles(); get()._loadDetail(); }
          else if (d.status === 'partial') get()._d({ ...base, phase: 'stopped', why: DEV_STOP[why] ? why : 'other' });
          else if (d.status === 'cancelled') get()._d({ ...base, phase: 'cancelled' });
          else get()._d({ ...base, phase: 'failed', why: why === 'time' ? 'timeout' : why === 'quota' ? 'quota' : why === 'bad_output' ? 'format' : 'service' });
        } else if (ev === 'error') {
          finished = true; const er = d.error && typeof d.error === 'object' ? d.error : d;
          end(er.code === 'llm_unavailable' ? { phase: 'off' } : { phase: 'failed', why: er.code === 'llm_timeout' ? 'timeout' : 'service' });
        }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!live()) { reader.cancel(); return; }
        buf += dec.decode(value, { stream: true });
        if (buf.length > 1048576) { reader.cancel(); return end({ phase: 'failed', why: 'service' }); }
        let m;
        while ((m = /\r?\n\r?\n/.exec(buf))) { const raw = buf.slice(0, m.index); buf = buf.slice(m.index + m[0].length); onEvent(raw); }
      }
      if (!finished && live()) end({ phase: 'failed', why: 'net' });
    } catch (e) {
      if (!live()) return;
      end({ phase: 'failed', why: e?.name === 'AbortError' ? 'timeout' : 'net' });
    } finally { clearTimeout(timer); }
  },
  issueCard: (id, st) => set((s) => (s.dev ? { dev: { ...s.dev, issueCards: s.dev.issueCards.map((c) => (c.id === id ? { ...c, st } : c)) } } : {})),
}));

function FileViewer({ files }) {
  const [sel, setSel] = useState(0);
  const i = Math.min(sel, files.length - 1);
  const onKey = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, Math.min(files.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); }
  };
  const [path, lines] = files[i];
  return (
    <div className="grid grid-cols-[220px_1fr] gap-3 mt-3 text-sm">
      <ul role="listbox" aria-label="만든 파일" tabIndex={0} aria-activedescendant={`dvf-${i}`} onKeyDown={onKey} className={`border border-gray-300 rounded-lg overflow-hidden ${CARD_FOCUS}`}>
        {files.map(([pa, ls], k) => (
          <li id={`dvf-${k}`} key={pa} role="option" aria-selected={k === i} onClick={() => setSel(k)} className={`flex items-center gap-2 px-2 py-1.5 cursor-pointer ${k === i ? 'bg-indigo-50 font-bold' : 'hover:bg-gray-50'}`}>
            <span className="flex-1 min-w-0 truncate">{pa}</span><span className="text-xs font-bold text-green-900 bg-green-50 rounded px-1">+{ls.length}</span>
          </li>
        ))}
      </ul>
      <div className="border border-gray-300 rounded-lg min-w-0">
        <div id="dvf-title" className="px-3 py-1.5 border-b border-gray-200 text-xs font-bold text-gray-800">{path} (미리보기 · 평문)</div>
        <pre aria-labelledby="dvf-title" aria-live="off" className="m-0 p-3 text-xs font-mono overflow-x-auto whitespace-pre text-gray-800">{lines.map((l, k) => <span key={k} className="block bg-green-50"><span className="text-green-900 font-bold">+ </span>{l}</span>)}</pre>
      </div>
    </div>
  );
}

/* 개발 결과 미리보기(T-31, security/review-dev-preview.md P-1~P-9). iframe은 sandbox="allow-scripts allow-forms"만(allow-same-origin 금지),
   [열기]를 누른 뒤에만 src를 설정하고, 프레임의 message 이벤트는 받지 않는다. */
function PreviewPane({ d }) {
  const S = useDevStore.getState();
  const frameRef = useRef(null), openRef = useRef(null), closeRef = useRef(null), safeRef = useRef(null);
  const unknown = !Number.isFinite(d.nWarn), warn = unknown ? 0 : d.nWarn, danger = Number.isFinite(d.nDanger) ? d.nDanger : 0;
  const risky = unknown || danger > 0; // 서버 warnings.danger(위험 호출 경고)가 있거나 개수를 모르면 두 번째 확인(fail-closed)
  const src = `/api/projects/${encodeURIComponent(d.pid)}/exec/${encodeURIComponent(d.runId)}/preview`;
  const wipe = () => { try { if (frameRef.current) frameRef.current.src = 'about:blank'; } catch { /* 이미 제거됨 */ } };
  useEffect(() => () => wipe(), []);
  useEffect(() => {
    if (d.pv === 'confirm2') safeRef.current?.focus();
    else if (d.pv === 'open') closeRef.current?.focus();
  }, [d.pv]);
  const close = () => { wipe(); S.closePv(); setTimeout(() => openRef.current?.focus(), 0); };
  const btn = `h-9 px-4 rounded-lg text-sm font-bold ${CARD_FOCUS}`;
  const prim = `${btn} bg-indigo-600 text-white hover:bg-indigo-700`;
  const sec = `${btn} border border-gray-500 text-gray-800 bg-white hover:bg-gray-100`;
  return (
    <div className="mt-3 space-y-3" onKeyDown={(e) => { if (e.key === 'Escape' && d.pv === 'confirm2') { e.stopPropagation(); S.closePv(); } }}>
      {d.pv === 'closed' && (
        <>
          <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
            <p className="font-bold">AI가 만든 코드예요. 이 상자 안에서만 열리고 앱의 정보에는 접근하지 못해요. 개인정보·비밀번호를 입력하지 마세요.</p>
            <p className="mt-1 text-xs">{unknown ? '경고 개수를 알 수 없어요. 열기 전에 한 번 더 확인해요.' : `서버가 걸러낸 내용 ${d.nDropped || 0}건 · 확인이 필요한 경고 ${warn}건${danger > 0 ? ` (위험 호출 ${danger}건)` : ''}`}</p>
            <p className="mt-1 text-xs">멈추면 탭을 새로고침하세요. 저장하지 않은 입력은 사라질 수 있어요. 저장 기능(localStorage 등)은 이 상자 안에서 막혀 있어서 동작하지 않을 수 있어요.</p>
          </div>
          <div className="flex gap-2"><button ref={openRef} onClick={() => S.askOpenPv(risky)} className={prim}>미리보기 열기</button></div>
        </>
      )}
      {d.pv === 'confirm2' && (
        <div role="alertdialog" aria-labelledby="pv-c-t" aria-describedby="pv-c-b" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
          <p id="pv-c-t" className="font-bold">위험 경고가 있는 코드예요. 그래도 열까요?</p>
          <p id="pv-c-b" className="mt-1">{unknown ? '경고 개수를 알 수 없어요.' : `서버가 위험한 호출 경고 ${danger}건(전체 경고 ${warn}건)을 찾았어요.`} 평문으로 먼저 읽어 본 뒤에 여는 걸 권해요. 열어도 앱의 정보에는 접근하지 못하지만, 이 상자에 입력한 내용은 보호되지 않아요.</p>
          <div className="mt-2 flex gap-2"><button ref={safeRef} onClick={() => S.closePv()} className={sec}>취소</button><button onClick={() => S.openPv()} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>경고를 확인했어요, 열기</button></div>
        </div>
      )}
      {d.pv === 'open' && (
        <>
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-xs text-gray-700">미리보기가 열려 있어요. 입력란에 개인정보·비밀번호를 넣지 마세요.</p>
            <button ref={closeRef} onClick={close} className={sec}>미리보기 닫기</button>
          </div>
          <iframe ref={frameRef} title="개발 결과 미리보기 (AI가 만든 코드, 격리된 상자)" src={src} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" allow="" className="w-full rounded-lg border-2 border-amber-400 bg-white" style={{ height: '70vh', maxHeight: '70vh' }} />
        </>
      )}
    </div>
  );
}

function DevStage() {
  const d = useDevStore((s) => s.dev);
  const design = usePipeStore((s) => s.design);
  const S = useDevStore.getState();
  const titleRef = useRef(null), safeRef = useRef(null), askRef = useRef(null), keyRef = useRef(null);
  const setCurrent = useNavStore((s) => s.setCurrent);
  useEffect(() => { titleRef.current?.focus(); }, [d?.nonce]);
  useEffect(() => { if (d?.cancelAsk || d?.phase === 'discardConfirm') safeRef.current?.focus(); }, [d?.cancelAsk, d?.phase]);
  if (!d) return null;
  const key = design?.key ?? '';
  const live = !!d.live;
  const set0 = d.scenario === 'other' ? 'other' : 'camp';
  const all = live ? [] : DEV_FILES[set0];
  const files = live ? (d.fileList || []).filter((f) => d.contents && d.contents[f.path]).map((f) => [f.path, d.contents[f.path]]) : all.slice(0, Math.max(1, devMade(d)));
  const maxF = live ? DEV_LIVE_MAX : DEV_MAX_FILES;
  const nLines = files.reduce((a, [, l]) => a + l.length, 0);
  const btn = `h-9 px-4 rounded-lg text-sm font-bold ${CARD_FOCUS}`;
  const prim = `${btn} bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed`;
  const sec = `${btn} border border-gray-500 text-gray-800 bg-white hover:bg-gray-100`;
  const danger = `${btn} bg-red-700 text-white hover:bg-red-800`;
  const H = (t, cls = 'text-lg font-bold') => <h2 ref={titleRef} tabIndex={-1} className={`${cls} outline-none`}>{t}</h2>;
  const folder = `exec/사용자/${key}-1`;
  const made = live ? d.files : devMade(d);
  const toApproved = () => { S.close(); };
  const back = <button onClick={toApproved} className={sec}>돌아가기</button>;
  const keyOk = d.key === key && key !== '';
  const esc = (e) => { if (e.key === 'Escape') { if (d.cancelAsk) { e.stopPropagation(); S.keepGoing(); } else if (d.phase === 'discardConfirm') { e.stopPropagation(); S.review(); } else if (d.phase === 'confirm') { e.stopPropagation(); toApproved(); } } };
  const FAILS = {
    timeout: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발이 시간 안에 끝나지 않았어요', b: `15분을 넘겨 멈췄어요. 만든 파일 ${made}개는 폴더에 남아 있어요.`, files: true },
    outside: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발을 안전하게 멈췄어요', b: 'AI가 정해진 폴더 밖에 파일을 만들려 해서 멈췄어요. 폴더 밖에는 아무것도 만들어지지 않았어요.', files: true },
    net: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발을 이어갈 수 없어요', b: live ? '서버와 연결이 끊겨 개발이 멈췄어요. 연결이 끊기면 서버는 개발을 취소해요. 만든 파일은 폴더에 남아 있을 수 있어요.' : '서버에 연결하지 못했어요. 폴더에 남은 파일은 그대로예요.', files: live },
    service: { tone: 'border-red-300 bg-red-50 text-red-900', t: '개발을 이어갈 수 없어요', b: '서비스에 문제가 생겨 멈췄어요. 만든 파일은 폴더에 남아 있을 수 있어요.', files: true },
    format: { tone: 'border-red-300 bg-red-50 text-red-900', t: 'AI가 쓸 수 있는 파일을 만들지 못했어요', b: 'AI의 답이 규칙에 맞지 않아 멈췄어요. 새로 시작하려면 설계를 다시 승인해야 해요.', files: true },
    quota: { tone: 'border-red-300 bg-red-50 text-red-900', t: '지금은 AI 사용을 잠시 쉬어요', b: '구독 사용량이 정해진 한도에 가까워 멈췄어요. 만든 파일은 폴더에 남아 있을 수 있어요.', files: true },
  };
  return (
    <div className="space-y-4" onKeyDown={esc}>
      <StageBar cur={d.phase === 'adopted' ? 4 : 3} />
      {!live && <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-3 py-2">데모 화면이에요. 서버와 연결되지 않아서 개발은 실제로 일어나지 않고, 파일·폴더·이슈 어느 것도 만들거나 바꾸지 않아요.</div>}

      {d.phase === 'confirm' && (
        <div role="dialog" aria-labelledby="dv-t" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
          <h2 ref={titleRef} tabIndex={-1} id="dv-t" className="font-bold text-base outline-none">개발을 시작할까요?</h2>
          <p className="mt-1">시작하기 전에 아래 네 가지를 확인해주세요.</p>
          <ol className="mt-2 space-y-1.5 list-decimal pl-5">
            <li><b>AI가 이 PC의 정해진 폴더에 파일을 만들어요.</b> <span className="block text-xs">{live ? '서버가 정한 새 빈 폴더(프로젝트 밖)에 만들어요. 경로는 보여주지 않아요.' : `폴더: ${folder} (새 빈 폴더, 프로젝트 밖)`}</span></li>
            <li><b>구독 사용량을 써요.</b> <span className="block text-xs">{live ? '오늘 개발 횟수 1회를 써요 · 약 15분 이하' : '오늘 남은 횟수 2회 중 1회를 써요 · 약 15분 이하'}</span></li>
            <li><b>만든 코드를 서버가 실행하지 않아요.</b> <span className="block text-xs">결과를 보고 직접 실행할지 정해요. 마음에 안 들면 버릴 수 있어요.</span></li>
            <li><b>배포·게시·push는 하지 않아요.</b> <span className="block text-xs">서버에 올리거나 인터넷에 공개하는 일은 개발 뒤에 직접 해요.</span></li>
          </ol>
          <p id="dv-key-d" className="mt-3">계속하려면 프로젝트 키 <b>{key}</b>를 입력해주세요.</p>
          <div className="mt-1 flex items-center gap-2 flex-wrap">
            <input ref={keyRef} aria-label="프로젝트 키 입력" aria-describedby="dv-key-d" value={d.key} onChange={(e) => S.setKey(e.target.value)} className={`h-9 w-40 rounded-lg px-3 bg-white outline-none focus:ring-2 focus:ring-indigo-500 ${keyOk ? 'border-2 border-indigo-600' : 'border border-gray-500'}`} />
            {keyOk && <span className="text-xs font-bold text-indigo-800">✓ 일치해요</span>}
            {d.keyBad && <span role="alert" className="text-xs font-bold text-red-800">서버가 프로젝트 키를 확인하지 못했어요. 다시 입력해주세요.</span>}
          </div>
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <button disabled={!keyOk} onClick={() => S.run()} className={prim}>개발 시작</button>
            <button onClick={toApproved} className={sec}>취소</button>
            {!keyOk && <span className="text-xs">키가 맞아야 시작할 수 있어요</span>}
          </div>
        </div>
      )}

      {d.phase === 'off' && (
        <>
          <div role="status" className="rounded-lg border border-gray-300 bg-gray-50 text-gray-900 text-sm px-4 py-3">{H('지금은 개발을 시작할 수 없어요', 'font-bold text-base')}<p className="mt-1">AI 개발이 꺼져 있어요. 서버에서 켜면 시작할 수 있어요. 프로젝트와 설계는 그대로예요.</p><p className="mt-1 text-xs">배포는 직접 해요. 개발 에이전트는 파일을 만드는 데까지만 도와요.</p></div>
          <div className="flex gap-2"><button disabled className={prim}>개발 시작…</button>{back}</div>
        </>
      )}

      {d.phase === 'blocked' && (() => {
        const B = { design_not_approved: ['승인된 설계가 필요해요', '설계를 승인한 뒤에만 개발할 수 있어요. 설계 화면으로 돌아가 승인해주세요.'], exec_exists: ['이 설계로는 이미 개발했어요', '같은 설계로 다시 시작할 수 없어요. 다시 하려면 설계를 새로 만들고 승인해주세요.'], design_changed: ['설계가 바뀌어서 시작할 수 없어요', '승인된 설계의 파일 경로가 규칙에 맞지 않아요. 설계를 다시 만들어 승인해주세요.'], design_too_large: ['만들 파일이 너무 많아요', '한 번에 30개까지만 만들 수 있어요. 설계를 줄여서 다시 만들어주세요.'], exec_limit: ['보관 중인 결과가 많아요', '이전 결과 하나를 버린 뒤 다시 시작해주세요.'] }[d.why] || ['시작할 수 없어요', '잠시 뒤 다시 시도해주세요.'];
        return (<>
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">{H(B[0], 'font-bold text-base')}<p className="mt-1">{B[1]}</p></div>
          <div className="flex gap-2">{back}</div>
        </>);
      })()}

      {d.phase === 'limit' && (() => {
        const L = { quota: ['border-red-300 bg-red-50 text-red-900', '지금은 AI 사용을 잠시 쉬어요', `구독 사용량이 정해진 한도에 가까워요. ${hm(d.until)}에 다시 시도해주세요. 프로젝트와 설계는 그대로예요.`, 'alert'],
          daily: ['border-amber-300 bg-amber-50 text-amber-900', live ? '오늘 개발 횟수를 모두 썼어요' : '오늘 개발은 2번을 모두 썼어요', `${live ? `${hm(d.until)} 이후에` : '내일 00:00 이후에'} 다시 시작할 수 있어요. 지금은 설계 문서를 다듬거나 기획 도우미와 이야기해보세요.`, 'status'],
          busy: ['border-indigo-200 bg-indigo-50 text-indigo-900', '다른 개발이 진행 중이에요', '한 번에 하나만 만들 수 있어요. 끝나면 이 화면에서 시작할 수 있어요.', 'status'] }[d.why];
        return (<>
          <div role={L[3]} className={`rounded-lg border text-sm px-4 py-3 ${L[0]}`}>{H(L[1], 'font-bold text-base')}<p className="mt-1">{L[2]}</p></div>
          <div className="flex gap-2"><button disabled className={prim}>개발 시작…</button>{back}</div>
        </>);
      })()}

      {d.phase === 'running' && (
        <>
          <div className="flex items-center gap-3"><p className="flex-1 text-sm text-gray-700">개발하는 중이에요…</p><button onClick={() => S.askCancel()} className={sec}>취소</button></div>
          {d.cancelAsk && (
            <div role="alertdialog" aria-labelledby="dv-c-t" aria-describedby="dv-c-b" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
              <p id="dv-c-t" className="font-bold">개발을 중단할까요?</p>
              <p id="dv-c-b" className="mt-1">지금까지 만든 파일 {made}개는 폴더에 남아요. 자동으로 지우지 않아요.</p>
              <p className="mt-1 text-xs">중단한 개발은 이어서 할 수 없고, 새로 시작해야 해요(구독 사용량을 또 써요).</p>
              <div className="mt-2 flex gap-2"><button ref={safeRef} onClick={() => S.keepGoing()} className={prim}>계속하기</button><button onClick={() => S.cancel()} className={sec}>중단하기</button></div>
            </div>
          )}
          <div role="status" className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            {H(`"${design?.name ?? ''}" 개발하는 중이에요`, 'font-bold text-base')}
            <ul aria-live="off" className="mt-2 space-y-0.5">
              {(() => { const cur = live ? (d.of > 0 && d.step >= d.of ? 2 : d.elapsed < 3 ? 0 : 1) : d.files < 1 ? 0 : d.files < all.length ? 1 : 2; return DEV_STEPS.map((s, i) => <li key={s}><span className="font-bold inline-block w-28">{i < cur ? '✓ 끝' : i === cur ? '⟳ 하는 중' : '○ 기다리는 중'}</span>{s}</li>); })()}
            </ul>
            <span className="sr-only">{DEV_STEPS[live ? (d.of > 0 && d.step >= d.of ? 2 : d.elapsed < 3 ? 0 : 1) : d.files < 1 ? 0 : d.files < all.length ? 1 : 2]} 단계를 하고 있어요</span>
            <p className="mt-3 text-xs font-bold">만든 파일 {d.files}개 / 최대 {maxF}개</p>
            <div role="progressbar" aria-label="만든 파일 수" aria-valuemin={0} aria-valuemax={maxF} aria-valuenow={d.files} className="h-2 rounded bg-white border border-indigo-200 overflow-hidden"><div className="h-full bg-indigo-700" style={{ width: `${(d.files / maxF) * 100}%` }} /></div>
            <p className="mt-2 text-xs font-bold">경과 {mmss(d.elapsed)} / 최대 15:00</p>
            <div role="progressbar" aria-label="경과 시간" aria-valuemin={0} aria-valuemax={900} aria-valuenow={Math.min(900, d.elapsed)} className="h-2 rounded bg-white border border-indigo-200 overflow-hidden"><div className="h-full bg-indigo-700" style={{ width: `${Math.min(100, (d.elapsed / 900) * 100)}%` }} /></div>
            {live ? <p className="mt-2 text-xs">파일 이름은 끝난 뒤에 보여줘요.</p> : <p className="mt-2 text-xs font-bold">최근에 만든 파일 (이름만 보여줘요)</p>}
            {!live && <ul aria-live="off" className="font-mono text-xs">{all.slice(0, Math.min(d.files, all.length)).slice(-5).map(([p]) => <li key={p}>+ {p}</li>)}</ul>}
            <p className="text-xs mt-2">{live ? '새로고침하거나 탭을 닫아 연결이 끊기면 서버가 개발을 취소해요. · AI의 중간 글은 보여주지 않아요. · 취소하면 만들어진 파일은 폴더에 남아요.' : '이 화면을 닫아도 계속돼요. · AI의 중간 글은 보여주지 않고 파일 이름만 보여줘요. · 취소하면 만들어진 파일은 폴더에 남아요.'}</p>
          </div>
        </>
      )}

      {d.phase === 'cancelled' && (
        <>
          <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">
            {H('개발을 중단했어요', 'font-bold text-base')}
            <p className="mt-1">만든 파일 {made}개가 폴더에 남아 있어요(7일 뒤 자동으로 지워져요).{live && ' 같은 설계로 다시 하려면 설계를 새로 승인해야 해요.'}</p>
            <p className="text-xs mt-0.5">결과를 확인하거나 버릴 수 있어요.</p>
          </div>
          <div className="flex gap-2 flex-wrap"><button onClick={() => S.review()} className={prim}>만든 파일 확인</button><button onClick={() => S.askDiscard()} className={sec}>폴더 버리기</button>{!live && <button onClick={() => useDevStore.setState((s) => ({ dev: { ...s.dev, phase: 'confirm', key: '', nonce: s.dev.nonce + 1 } }))} className={sec}>새로 시작</button>}{live && !d.runId && back}</div>
        </>
      )}

      {d.phase === 'failed' && (
        <>
          <div role="alert" className={`rounded-lg border text-sm px-4 py-3 ${FAILS[d.why].tone}`}>{H(FAILS[d.why].t, 'font-bold text-base')}<p className="mt-1">{FAILS[d.why].b}</p></div>
          <div className="flex gap-2 flex-wrap">
            {FAILS[d.why].files && (live ? !!d.runId : made > 0) && <button onClick={() => S.review()} className={prim}>만든 파일 확인</button>}
            {live ? (!d.runId && <button onClick={() => useDevStore.setState((s) => ({ dev: { ...s.dev, phase: 'confirm', key: '', nonce: s.dev.nonce + 1 } }))} className={sec}>처음 화면으로</button>) : d.why === 'net' ? <button onClick={() => S.run()} className={prim}>다시 확인</button> : <button onClick={() => useDevStore.setState((s) => ({ dev: { ...s.dev, phase: 'confirm', key: '', nonce: s.dev.nonce + 1 } }))} className={sec}>새로 시작</button>}
            {(live ? !!d.runId : d.why !== 'net') && <button onClick={() => S.askDiscard()} className={sec}>폴더 버리기</button>}{live && <p className="basis-full text-xs text-gray-700">같은 설계로 다시 하려면 설계를 새로 승인해야 해요.</p>}
          </div>
        </>
      )}

      {d.phase === 'stopped' && (
        <>
          <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">{H(live ? (DEV_STOP[d.why]?.[0] ?? '일부만 만들어지고 멈췄어요') : `파일 한도(${DEV_MAX_FILES}개)에 도달해 중간에 멈췄어요`, 'font-bold text-base')}<p className="mt-1">{live ? `${DEV_STOP[d.why]?.[1] ?? ''} 만든 파일 ${d.files}개가 남아 있고 완성되지 않았을 수 있어요. 직접 실행하기 전에 꼭 확인해주세요.` : `만든 파일 ${DEV_MAX_FILES}개까지만 남아 있어서 완성되지 않았을 수 있어요. 직접 실행하기 전에 꼭 확인해주세요.`}</p></div>
          {!live && <div className="rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-4 py-2">다른 멈춘 이유: 시간 15분 · 도구 호출 60회 · 파일 1개 100KB · 합계 1MB</div>}
          <div className="flex gap-2"><button onClick={() => S.review()} className={prim}>만든 파일 확인</button><button onClick={() => S.askDiscard()} className={sec}>버림</button></div>
        </>
      )}

      {d.phase === 'result' && (
        <>
          <div className="flex items-center gap-3">
            <p role="status" className="flex-1 text-sm text-gray-700">{d.partial ? '끝까지 만들지 못한 결과예요' : '개발이 끝났어요'} · {hmFull(d.at ?? Date.now())} · 검토 전</p>
            {live ? (d.runId && <a href={`/api/projects/${encodeURIComponent(d.pid)}/exec/${encodeURIComponent(d.runId)}/archive`} download="project-files.zip" className={`${sec} inline-flex items-center`}>zip으로 내려받기</a>) : <button disabled className={sec} title="데모라 폴더를 열 수 없어요">결과 폴더 열기</button>}
          </div>
          <div className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-2">서버는 이 코드를 실행하지 않았어요. 실행하기 전에 내용을 직접 확인해주세요.</div>
          {live && (d.nDropped > 0 || d.nWarn > 0) && <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs px-4 py-2">서버가 규칙에 맞지 않아 걸러낸 내용이 {d.nDropped}건, 확인이 필요한 경고가 {d.nWarn}건 있어요. 내용을 꼭 훑어보세요.</div>}
          <Card>
            {H(live ? `${design?.name ?? ''} · 파일 ${(d.fileList || []).length}개${files.length ? ` · +${nLines}줄` : ''}` : `${set0 === 'other' ? '독서 모임 날짜 투표 앱' : design?.name ?? ''} · 파일 ${files.length}개 · 새 파일 ${files.length}개 · +${nLines}줄`, 'font-bold text-[17px]')}
            {live && d.runId && d.previewEnabled && d.reviewable && <div role="group" aria-label="보기 방식" className="mt-3 flex gap-2"><button aria-pressed={d.view !== 'preview'} onClick={() => S.setView('plain')} className={`h-8 px-3 rounded-lg text-xs font-bold border ${CARD_FOCUS} ${d.view !== 'preview' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-800 border-gray-500 hover:bg-gray-100'}`}>평문으로 보기</button><button aria-pressed={d.view === 'preview'} onClick={() => S.setView('preview')} className={`h-8 px-3 rounded-lg text-xs font-bold border ${CARD_FOCUS} ${d.view === 'preview' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-800 border-gray-500 hover:bg-gray-100'}`}>미리보기</button></div>}
            {live && d.runId && d.detailLoaded && d.reviewable && !d.previewEnabled && <p className="mt-2 text-xs text-gray-700">이 서버에서는 렌더링 미리보기가 꺼져 있어요. 아래 평문으로 읽어 볼 수 있어요.</p>}
            {live && d.previewEnabled && d.reviewable && d.view === 'preview' ? <PreviewPane d={d} /> : files.length ? <FileViewer files={files} /> : <p role="status" className="mt-3 text-sm text-gray-700">{live && d.loadErr ? '파일을 불러오지 못했어요.' : live && d.contents && !(d.fileList || []).length ? '아직 보여줄 파일이 없어요. 잠시 뒤 다시 눌러주세요.' : '파일을 불러오는 중이에요…'}</p>}
            {live ? <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-3 py-2"><p className="font-bold">{d.notice || '배포는 직접 해요.'}</p><p className="mt-1">{d.noticeSub || 'AI는 파일을 만드는 데까지만 해요. 열어 보고 마음에 들면 내려받아 직접 올려요.'}</p></div> : <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-xs px-3 py-2">
              <p className="font-bold">직접 실행하는 방법 (README에서 가져온 글이에요. 서버가 대신 실행하지 않아요)</p>
              <ol className="list-decimal pl-5 mt-1">{all[0][1].filter((l) => /^\d+\. /.test(l)).map((l) => <li key={l}>{l.replace(/^\d+\. /, '')}</li>)}<li>배포는 직접 해요. 개발 에이전트는 배포 전까지만 도와요.</li></ol>
            </div>}
          </Card>
          <div className="flex items-center gap-2 flex-wrap">
            {!(live && d.partial) && <button disabled={!!d.busy} onClick={() => S.adopt()} className={prim}>채택</button>}
            <button onClick={() => S.askDiscard()} className={sec}>버림</button>
            <span className="text-xs text-gray-700">채택하면 폴더를 보관해요 · 버리면 폴더가 지워져요</span>{d.actErr && <span role="alert" className="basis-full text-xs font-bold text-red-800">{d.actErr}</span>}
          </div>
        </>
      )}

      {d.phase === 'discardConfirm' && (
        <div role="alertdialog" aria-labelledby="dv-d-t" aria-describedby="dv-d-b" className="rounded-lg border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
          <p id="dv-d-t" className="font-bold">이 결과를 버릴까요?</p>
          <p id="dv-d-b" className="mt-1">결과 폴더(파일 {made || files.length}개)가 지워지고 되돌릴 수 없어요. 프로젝트와 설계는 그대로예요.</p>
          <p className="mt-1 text-xs">다시 개발하려면 새로 시작해야 하고 구독 사용량을 또 써요.</p>
          <div className="mt-2 flex gap-2"><button ref={safeRef} onClick={() => S.review()} className={sec}>취소</button><button disabled={!!d.busy} onClick={() => S.discard()} className={danger}>결과 버리기</button></div>{d.actErr && <p role="alert" className="mt-2 text-xs font-bold">{d.actErr}</p>}
        </div>
      )}

      {d.phase === 'adopted' && (
        <>
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 text-green-900 text-sm px-4 py-3">
            {H('✓ 결과를 채택했어요', 'font-bold text-base')}
            <p className="mt-1">{live ? `파일 ${(d.fileList || []).length}개를 서버에 보관했어요. 내려받아서 직접 확인해주세요.` : `파일 ${files.length}개를 폴더에 보관했어요: ${folder}`}</p>
            <p className="mt-1">서버는 코드를 실행하지 않았어요. 직접 실행해서 확인해주세요.</p>
            <p className="mt-1 font-bold">배포는 직접 해요. 개발 에이전트는 배포 전까지만 도와요.</p>
          </div>
          {!live && <Card>
            <h3 className="font-bold">이슈 상태를 바꿀까요? <span className="font-normal text-xs text-gray-700">(AI의 제안이에요. 결정은 내가 해요)</span></h3>
            <div className="mt-2 space-y-2">
              {d.issueCards.map((c) => (
                <div key={c.id} className="rounded-xl border border-gray-300 px-3 py-2 text-sm">
                  <span className="px-2 py-0.5 rounded-full border text-xs font-bold bg-amber-50 text-amber-800 border-amber-300">이슈 이동</span>
                  <div className="mt-1 font-bold">{c.t} {design?.name ?? ''}</div>
                  <div className="text-xs">상태 할 일 → <b>완료</b></div>
                  {c.st === 'wait' && <div className="mt-2 flex gap-2"><button onClick={() => S.issueCard(c.id, 'ok')} className={`h-8 px-3 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 ${CARD_FOCUS}`}>적용</button><button onClick={() => S.issueCard(c.id, 'no')} className={`h-8 px-3 rounded-lg text-xs font-bold border border-gray-500 bg-white ${CARD_FOCUS}`}>무시</button></div>}
                  <div aria-live="polite">{c.st === 'ok' && <p className="mt-2 text-xs font-bold text-green-800">✓ 적용했어요 (데모라 실제 이슈는 바뀌지 않았어요)</p>}{c.st === 'no' && <p className="mt-2 text-xs text-gray-700">무시했어요</p>}</div>
                </div>
              ))}
            </div>
          </Card>}
          <div className="flex gap-2 flex-wrap">{live && d.runId && <a href={`/api/projects/${encodeURIComponent(d.pid)}/exec/${encodeURIComponent(d.runId)}/archive`} download="project-files.zip" className={`${prim} inline-flex items-center`}>zip으로 내려받기</a>}<button onClick={() => S.close()} className={sec}>나중에</button></div>
        </>
      )}
    </div>
  );
}

function ProposalsDemo() {
  const { projects, start, switchTo, starting } = useProjectStore();
  const setCurrent = useNavStore((s) => s.setCurrent);
  return (
    <>
      <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3 mb-4">
        <p className="font-bold">데모 모드에서는 AI 제안을 받을 수 없어요.</p>
        <p className="text-xs mt-0.5">서버 없이 열어서 AI와 연결되지 않았어요. 아래는 미리 만들어 둔 예시 제안이에요.</p>
      </div>
      <p className="text-sm text-gray-600 mb-4">
        {NEWS_DATE} 뉴스를 검토해서 만들어볼 만한 프로젝트를 제안해요. "프로젝트로 시작"을 누르면 요구사항·백로그·문서·메뉴가 그 프로젝트 전용으로 새로 만들어져요.
      </p>
      <div className="space-y-4">
        {PROPOSALS.map((p) => {
          // 같은 key의 프로젝트가 있으면 이미 시작한 제안이다 (서버에서는 id가 숫자라 key로 찾는다)
          const found = Object.values(projects).find((x) => x.key === p.key);
          const exists = !!found;
          return (
            <Card key={p.id}>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-lg">{p.title}</h3>
                <Badge tone={LEVEL_TONE[p.level]}>난이도 {p.level}</Badge>
                <Badge>예상 {p.weeks}</Badge>{exists && <Badge tone="green">프로젝트 진행 중</Badge>}
              </div>
              <p className="text-sm text-gray-700 mt-2"><b>왜?</b> {p.why}</p>
              <div className="grid grid-cols-2 gap-4 mt-3 text-sm">
                <div>
                  <div className="font-bold mb-1">핵심 기능</div>
                  <ul className="list-disc pl-5 text-gray-700 space-y-0.5">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
                </div>
                <div className="space-y-2">
                  <div><span className="font-bold">구성 </span><span className="text-gray-700">{p.stack}</span></div>
                  <div><span className="font-bold">리스크 </span><span className="text-gray-700">{p.risk}</span></div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-xs text-gray-500 flex-wrap">
                근거 뉴스
                {p.refs.map((r) => (
                  <button key={r} onClick={() => setCurrent('news')} className="px-2 py-1.5 rounded bg-gray-100 hover:bg-gray-200 max-w-[220px] truncate">
                    {NEWS.find((n) => n.id === r).title}
                  </button>
                ))}
              </div>
              <div className="mt-4">
                <button
                  onClick={() => (exists ? switchTo(found.id) : start(p))}
                  disabled={!!starting}
                  className={`h-9 px-4 rounded-lg text-sm font-bold disabled:opacity-70 ${exists ? 'border border-gray-500 text-gray-700' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}
                >{exists ? '프로젝트 열기' : starting === p.key ? '만드는 중…' : '이 제안으로 프로젝트 시작'}</button>
                {exists && <button onClick={() => usePipeStore.getState().open({ projId: found.id, name: found.name, key: found.key })} className="ml-2 h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700">다음 단계: 설계 만들기</button>}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

/* ───────── 점검 시안 (프로토타입) ───────── */
const CHECKS = [
  { id: 'river', group: '장소', label: '텐트 위치가 하천·계곡 50m 이내', w: 3, tip: '하천·계곡에서 떨어진 높은 곳으로 텐트를 옮기세요.' },
  { id: 'low', group: '장소', label: '저지대·배수가 안 되는 평지', w: 2, tip: '배수가 잘되는 높은 곳으로 자리를 옮기세요.' },
  { id: 'access', group: '장소', label: '진입로가 잠수교·하천을 건넘', w: 2, tip: '진입로가 끊길 수 있어요. 우회로와 철수 시점을 미리 정하세요.' },
  { id: 'tree', group: '장소', label: '텐트가 큰 나무·고목 아래', w: 2, tip: '큰 나무에서 떨어진 열린 곳에 치세요.' },
  { id: 'car', group: '장소', label: '차량 통행로와 텐트·놀이 구역이 분리되지 않음', w: 2, tip: '차량 통행로와 아이 놀이 구역을 분리하고, 서행 안내를 확인하세요.' },
  { id: 'rain', group: '날씨', label: '호우주의보 수준 예상 (3시간 60㎜ 또는 12시간 110㎜ 이상)', w: 3, tip: '출발을 미루거나 일정을 조정하세요.' },
  { id: 'night', group: '날씨', label: '새벽·야간(취침 시간대)에 호우 예상', w: 2, tip: '취침 전에 대피 경로와 알림을 확인하세요.' },
  { id: 'rainSevere', group: '날씨', label: '호우경보 수준 예상 (3시간 90㎜ 또는 12시간 180㎜ 이상)', w: 3, tip: '야영을 취소하세요. 이미 도착했다면 안전한 곳으로 대피하세요.' },
  { id: 'wind', group: '날씨', label: '강풍주의보 수준 예상 (풍속 14m/s 또는 순간 20m/s 이상, 산지 17/25)', w: 2, tip: '타프·텐트 고정을 강화하고 큰 구조물은 쓰지 마세요.' },
  { id: 'windSevere', group: '날씨', label: '강풍경보 수준 예상 (풍속 21m/s 또는 순간 26m/s 이상, 산지 24/30)', w: 2, tip: '텐트·타프를 철수하고 차량이나 건물 안으로 이동하세요.' },
  { id: 'kids', group: '동행·준비', label: '어린이·노약자 동반', w: 1, tip: '아이와 노약자의 대피 경로와 연락 방법을 미리 정하세요.' },
  { id: 'exit', group: '동행·준비', label: '대피 경로·비상 연락처를 모름', w: 1, tip: '관리사무소 번호와 가장 가까운 대피 장소를 확인하세요.' },
];
// 등급 카드는 점검 전/양호/주의/위험 4가지로 보인다(경보는 별도 등급이 아니라 O4가 걸린 위험 카드의 제목 변형). 문구는 design-notes/check-final-copy.md 확정본.
const GRADES = [
  { name: '양호', min: 0 },
  { name: '주의', min: 3 },
  { name: '위험', min: 6 },
];
// 점수와 무관하게 등급을 끌어올리는 규칙 (floor: 최소 등급 인덱스)
// text: 규칙 카드(개발자용 설명), reason: 사용자에게 보이는 이유 문장(사고명·규칙 코드 없음), causes: 먼저 할 일에서 앞으로 올릴 항목
const OVERRIDES = [
  // unverified: 저지대(low)만으로 걸린 경우(하천 인접 아님)는 사고 사례로 검증되지 않아 "검증 필요"로 표시한다
  { id: 'O1', when: (c) => (c.rain || c.rainSevere) && (c.river || c.low), floor: 2, unverified: (c) => !c.river, text: '호우(주의보 이상) + 하천 인접/저지대 → 점수와 무관하게 위험', reason: '하천 인접 또는 저지대에서 호우주의보 수준 이상이 예상돼 위험으로 올렸어요.', causes: ['rainSevere', 'rain', 'river', 'low'] },
  { id: 'O2', when: (c) => c.wind || c.windSevere, floor: 1, text: '강풍주의보 수준 이상 → 최소 주의', reason: '강풍주의보 수준 이상이라 최소 "주의"로 봤어요.', causes: ['wind', 'windSevere'] },
  { id: 'O3', when: (c) => c.kids && c.car, floor: 2, text: '어린이·노약자 + 차량 동선 미분리 → 위험', reason: '어린이·노약자와 함께인데 차량 통행로와 놀이 구역이 분리되지 않아 위험으로 올렸어요.', causes: ['car', 'kids'] },
  { id: 'O4', when: (c) => c.rainSevere || c.windSevere, floor: 2, text: '호우경보·강풍경보 수준 → 위험', reason: '호우경보·강풍경보 수준이 예상돼 위험으로 올렸어요.', causes: ['rainSevere', 'windSevere'] },
];
const OV_ORDER = ['O4', 'O1', 'O3', 'O2']; // 먼저 할 일 정렬용: 심각도 순
function evaluate(c) {
  const score = CHECKS.filter((x) => c[x.id]).reduce((a, x) => a + x.w, 0);
  let idx = 0;
  GRADES.forEach((g, i) => { if (score >= g.min) idx = i; });
  const hit = OVERRIDES.filter((o) => o.when(c));
  const final = Math.max(idx, ...hit.map((o) => o.floor));
  return { score, byScore: idx, grade: final, overrides: hit, raised: final > idx, unverified: hit.some((o) => o.unverified?.(c)) };
}

const DISCLAIMER = '참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.';
// 등급 카드 스타일: 점검 전 / 양호 / 주의 / 위험 (색 + 아이콘 글자 + 테두리 두께로 구분)
const CARD = {
  before: { box: 'border border-gray-300 bg-gray-50 text-gray-700', icon: 'bg-gray-700', mark: '—', rule: 'border-gray-300' },
  '양호': { box: 'border border-green-600 bg-green-50 text-green-800', icon: 'bg-green-800', mark: '✓', rule: 'border-green-600' },
  '주의': { box: 'border-2 border-amber-600 bg-amber-50 text-amber-800', icon: 'bg-amber-800', mark: '!', rule: 'border-amber-600' },
  '위험': { box: 'border-2 border-red-600 bg-red-50 text-red-800', icon: 'bg-red-800', mark: '▲', rule: 'border-red-600' },
};
// 상향 규칙을 일으킨 항목을 먼저, 나머지 체크 항목은 CHECKS 순서로
function todoOrder(checked, overs) {
  const ids = [];
  OV_ORDER.forEach((oid) => { if (overs.some((o) => o.id === oid)) OVERRIDES.find((o) => o.id === oid).causes.forEach((c) => { if (checked[c] && !ids.includes(c)) ids.push(c); }); });
  CHECKS.forEach((c) => { if (checked[c.id] && !ids.includes(c.id)) ids.push(c.id); });
  return ids.map((id) => CHECKS.find((c) => c.id === id));
}

function PrototypePage() {
  const [checked, setChecked] = useState({});
  const r = evaluate(checked);
  const groups = ['장소', '날씨', '동행·준비'];
  const hitIds = CHECKS.filter((c) => checked[c.id]);
  const none = hitIds.length === 0;
  const alert = r.overrides.some((o) => o.id === 'O4');
  const gname = GRADES[r.grade].name;
  const kind = none ? 'before' : gname;
  const st = CARD[kind];
  const todo = todoOrder(checked, r.overrides);
  const title = none ? '점검 전' : alert ? '위험 · 경보 수준' : gname;
  const headline = none ? '해당되는 항목을 체크하면 위험 등급을 보여드려요.'
    : gname === '양호' ? '입력하신 항목만 보면 큰 위험 신호가 없어요. 목록에 없는 위험이나 현장 상황은 반영되지 않았어요.'
    : gname === '주의' ? '아래 "먼저 할 일"을 해결한 뒤 출발하세요.'
    : alert ? (checked.rainSevere ? '호우경보 수준이 예상돼요. 야영을 취소하세요.' : '강풍경보 수준이 예상돼요. 텐트·타프를 철수하세요.')
    : '오늘은 캠핑을 미루거나 장소를 바꾸는 것을 권해요.';
  const urgent = none || gname !== '위험' ? null
    : alert ? '이미 도착했다면 지금 안전한 곳으로 대피하고, 위급하면 119에 연락하세요.'
    : '위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.';
  // 낭독용: 카드 전체가 아니라 한 줄만 live 로 읽는다. 연속 체크 때 폭주하지 않게 0.3초 늦춰 갱신한다.
  const liveText = none ? '점검 전. 해당되는 항목을 체크하면 위험 등급을 알려드려요.'
    : `위험 등급 ${gname}. 점수 ${r.score}점.${alert ? ' 경보 수준.' : ''}${r.unverified ? ' 검증 필요.' : ''}${gname === '위험' ? ' 위급하면 119에 연락하세요.' : ''}`;
  const [live, setLive] = useState(liveText);
  useEffect(() => { const t = setTimeout(() => setLive(liveText), 300); return () => clearTimeout(t); }, [liveText]);
  const chatAvail = useChatStore((st) => st.avail.state);
  const demoMode = useAuthStore((st) => st.demo);
  const hasProject = useProjectStore((st) => !!st.currentId);
  const askReason = demoMode || !hasProject ? '프로젝트를 열면 물어볼 수 있어요.' : (chatAvail === 'off' || chatAvail === 'neterr') ? 'AI 설명은 지금 쓸 수 없어요.' : '';
  const hitKey = hitIds.map((c) => c.id).join();
  useEffect(() => { useChatStore.getState().markStale(hitIds.map((c) => c.id)); }, [hitKey]);
  const askChat = () => askReason ? null : useChatStore.getState().askCheck(`지금 점검 결과(${gname}, 점수 ${r.score}점, 체크: ${hitIds.map((c) => c.label).join(', ')})가 왜 그렇게 나왔는지 쉽게 설명해줘.`, { checked: hitIds.map((c) => c.id), grade: gname, score: r.score });
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-5 gap-5 items-start">
        <Card title="출발 전 점검 (해당되는 항목을 체크)" className="col-span-3">
          <div className="flex justify-end -mt-8 mb-3">
            <button
              onClick={() => setChecked({})}
              aria-disabled={none}
              className={`text-xs font-semibold text-indigo-700 underline ${none ? 'opacity-60 cursor-default' : ''}`}
            >전체 해제</button>
          </div>
          {groups.map((g) => (
            <fieldset key={g} className="mb-2">
              <legend className="text-xs font-bold text-gray-600 px-2 pt-2">{g}</legend>
              {CHECKS.filter((c) => c.group === g).map((c) => (
                <label key={c.id} className="flex items-center gap-3 px-2 py-2.5 rounded-lg hover:bg-gray-50 cursor-pointer text-sm">
                  <input type="checkbox" className="w-4 h-4 accent-indigo-500" checked={!!checked[c.id]}
                    onChange={(e) => setChecked({ ...checked, [c.id]: e.target.checked })} />
                  <span className="flex-1">{c.label}</span>
                  <span aria-hidden="true" className="text-xs text-gray-500">+{c.w}</span>
                </label>
              ))}
            </fieldset>
          ))}
        </Card>
        <div className="col-span-2 space-y-4">
          <p role="status" className="sr-only">{live}</p>
          <div aria-describedby="check-disclaimer" className={`relative rounded-xl p-5 ${st.box}`}>
            {!none && <div className="text-xs text-right -mt-2 mb-1">점수 {r.score}</div>}
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className={`w-7 h-7 shrink-0 rounded-full text-white text-sm font-bold flex items-center justify-center ${st.icon}`}>{st.mark}</span>
              <h3 className={`font-bold whitespace-nowrap ${title.length < 8 ? 'text-3xl' : 'text-[22px]'}`}>{title}</h3>
              {r.unverified && !none && <Badge tone="amber">검증 필요</Badge>}
              
            </div>
            <p className={`mt-2 ${kind === '위험' ? 'text-base font-bold' : 'text-sm'}`}>{headline}</p>
            {urgent && <div className="rounded-lg bg-red-700 text-white font-bold px-3 py-2.5 mt-3 text-sm">{urgent}</div>}
            <p id="check-disclaimer" className={`text-xs text-gray-700 mt-3 pt-3 border-t ${st.rule}`}>{DISCLAIMER}</p>
          </div>
          {!none && gname !== '양호' && (
            <section aria-labelledby="first-todo" className={`rounded-lg border-l-4 bg-white p-4 ${gname === '위험' ? 'border-red-600' : 'border-amber-600'}`}>
              <h3 id="first-todo" className={`font-bold ${gname === '위험' ? 'text-red-800' : 'text-amber-800'}`}>먼저 할 일</h3>
              <ol className="list-decimal pl-5 text-sm text-gray-800 space-y-1 mt-2">{todo.map((c) => <li key={c.id}>{c.tip}</li>)}</ol>
            </section>
          )}
          <Card title="왜 이 등급인가요?">
            <div className="text-sm text-gray-700 space-y-1.5">
              {none ? (
                <>
                  <div>체크한 항목이 없어요. 체크하지 않은 항목은 "해당 없음"으로 계산돼요.</div>
                  <div>모르는 항목은 체크해두세요.</div>
                </>
              ) : (
                <>
                  <div>점수 기준: {r.score}점 → <b>{GRADES[r.byScore].name}</b></div>
                  {!r.overrides.length && <div className="text-gray-600">적용된 상향 규칙 없음</div>}
                  {r.overrides.map((o) => <div key={o.id} className={o.floor === 2 ? 'text-red-800' : 'text-amber-800'}><span aria-hidden="true">{o.floor === 2 ? '▲ ' : '! '}</span>{o.reason}</div>)}
                  {r.unverified && <div className="text-amber-800">검증 필요: 저지대만으로 올린 판정이라 과대일 수 있어요.</div>}
                  <button onClick={askChat} aria-disabled={askReason ? true : undefined} aria-describedby={askReason ? 'ask-why' : undefined} className={`mt-2 h-8 px-3 rounded-lg border border-gray-500 bg-white text-xs font-bold text-gray-700 ${askReason ? 'opacity-60 cursor-default' : ''}`}>이 판정에 대해 물어보기</button>
                  {askReason && <div id="ask-why" className="text-xs text-gray-600 mt-1">{askReason}</div>}
                </>
              )}
              <details className="pt-1">
                <summary className="cursor-pointer text-xs font-semibold text-indigo-700 underline">근거 보기 <span className="font-normal text-gray-600 no-underline">(설계 기준 · 가중치 검증 전)</span></summary>
                <div className="mt-2 text-xs text-gray-700 space-y-1.5">
                  <p>이 판정은 설계 기준(v0.2)을 따른 거예요. 가중치는 아직 검증 전이에요.</p>
                  <p>호우·강풍 기준은 기상청 특보 발표기준을 반영했어요.</p>
                </div>
              </details>
            </div>
          </Card>
          {(none || gname === '양호') && (
            <Card title="권고 사항">
              {hitIds.length ? (
                <ul className="text-sm text-gray-700 space-y-2 list-disc pl-5">{todo.map((c) => <li key={c.id}>{c.tip}</li>)}</ul>
              ) : <div className="text-sm text-gray-600">체크한 항목이 없어요.</div>}
            </Card>
          )}
        </div>
      </div>
      <Card title="위험 등급 산정 규칙 v0.2">
        <div className="grid grid-cols-3 gap-6 text-sm">
          <div>
            <div className="font-bold mb-1">① 점수 합산</div>
            <p className="text-gray-600">체크한 항목의 가중치를 더해요. 장소·날씨 항목은 높게(2~3), 동행·준비 항목은 낮게(1) 줬어요.</p>
          </div>
          <div>
            <div className="font-bold mb-1">② 등급 기준</div>
            <ul className="text-gray-600 space-y-0.5">
              <li><Badge tone="green">양호</Badge> 0~2점</li>
              <li><Badge tone="amber">주의</Badge> 3~5점</li>
              <li><Badge tone="red">위험</Badge> 6점 이상</li>
            </ul>
          </div>
          <div>
            <div className="font-bold mb-1">③ 상향 규칙 (점수와 무관)</div>
            <ul className="text-gray-600 space-y-1">{OVERRIDES.map((o) => <li key={o.id}><b>{o.id}</b> {o.text}</li>)}</ul>
          </div>
        </div>
      </Card>
      <footer className="text-xs text-gray-700 border-t border-gray-300 pt-3 mt-2 space-y-1">
        <p>이 화면은 참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.</p>
        <p>위험 등급은 규칙(v0.2)으로 계산하며 가중치는 검증 전이에요. AI가 정하지 않아요.</p>
        <p>기상 기준은 기상청 특보 발표기준을 반영했어요.</p>
      </footer>
    </div>
  );
}

// 프로젝트 전용 모듈의 기본형: 시안이 따로 없는 프로젝트용
function FeaturesPage() {
  const proj = useProject();
  const [mvp, setMvp] = useState({});
  return (
    <Card title="핵심 기능 — MVP 포함 여부 정하기">
      <div className="space-y-2">
        {proj.goals.map((g) => (
          <label key={g} className="flex items-center gap-3 px-3 py-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer text-sm">
            <input type="checkbox" className="w-4 h-4 accent-indigo-500" checked={!!mvp[g]} onChange={(e) => setMvp({ ...mvp, [g]: e.target.checked })} />
            <span className="flex-1">{g}</span>
            <Badge tone={mvp[g] ? 'green' : 'gray'}>{mvp[g] ? 'MVP' : '보류'}</Badge>
          </label>
        ))}
      </div>
      <p className="text-xs text-gray-500 mt-3">이 프로젝트만의 시안(예: 캠핑의 "점검 시안")은 설계가 진행되면 이 자리에 전용 메뉴로 추가돼요.</p>
    </Card>
  );
}

const PAGES = {
  news: NewsPage, proposals: ProposalsPage,
  overview: OverviewPage, backlog: BacklogPage, board: BoardPage, requirements: RequirementsPage,
  architecture: ArchitecturePage, screens: ScreensPage, schedule: SchedulePage, docs: DocsPage,
  prototype: PrototypePage, features: FeaturesPage,
};

// 서버에서 온 profile 등이 이상해서 화면을 그리다 오류가 나면 앱 전체가 사라지지 않고 이 화면만 안내한다
class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="rounded-xl border border-red-300 bg-red-50 text-red-700 p-5 text-sm">이 화면을 표시하지 못했어요. 다른 메뉴를 눌러 보거나 새로고침해주세요.</div>;
  }
}

function Page() {
  const current = useNavStore((s) => s.current);
  const proj = useProject();
  const all = [...NAV_WORKSPACE, ...NAV_PROJECT, ...proj.modules];
  const item = all.find((m) => m.id === current) ?? NAV_PROJECT[0];
  const isWorkspace = NAV_WORKSPACE.some((m) => m.id === item.id);
  const Body = PAGES[item.id];
  return (
    <main tabIndex={-1} className="flex-1 overflow-y-auto p-8 min-w-0 outline-none">
      <h1 className="text-2xl font-bold">{item.label}</h1>
      <div className="text-sm text-gray-600 mt-1 mb-5">{isWorkspace ? '워크스페이스' : proj.short} / {item.label}</div>
      <ErrorBoundary key={isWorkspace ? item.id : `${proj.id}:${item.id}`}><Body /></ErrorBoundary>
    </main>
  );
}

// 1초마다 갱신되는 현재 시각(대기 안내·재시도 잠금 표시용). active=false면 멈춘다
function useNow(active) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!active) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [active]);
  return now;
}

/* ───────── 기획 도우미 제안 카드 ───────── */
const OP_BADGE = { add_issue: ['이슈 추가', 'bg-green-50 text-green-800 border-green-300'], update_issue: ['이슈 수정', 'bg-indigo-50 text-indigo-800 border-indigo-300'], move_issue: ['이슈 이동', 'bg-amber-50 text-amber-800 border-amber-300'], remove_issue: ['이슈 삭제', 'bg-red-50 text-red-800 border-red-300'] };
const FIELD_LABEL = { title: '제목', type: '유형', priority: '우선순위', desc: '설명', status: '상태' };
// 값 → 화면 글자. 모두 React 텍스트로만 그린다.
const fieldText = (k, v) => (v === undefined || v === null || v === '' ? '(없음)' : k === 'type' ? (TYPES[v]?.[0] ?? String(v)) : k === 'status' ? (STATUSES.find((s) => s.id === v)?.label ?? String(v)) : trunc(String(v), 60));
const cardLabel = (c) => `${OP_BADGE[c.op][0]} 제안: ${c.op === 'add_issue' ? c.title : `${c.iid} ${c.target.title}`}`;

function ActionCard({ c, pid, mid, busyOther }) {
  const st = useChatStore.getState();
  const cancelRef = useRef(null);
  useEffect(() => { if (c.st === 'confirm') cancelRef.current?.focus(); }, [c.st]); // 삭제 확인이 열리면 포커스는 [취소]에 먼저
  const del = c.op === 'remove_issue';
  const [badge, tone] = OP_BADGE[c.op];
  const dis = busyOther || c.st === 'busy';
  const btn = 'h-8 px-3 rounded-lg text-xs font-bold focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 outline-none disabled:opacity-40 disabled:cursor-not-allowed';
  const sec = `${btn} border border-gray-500 text-gray-800 hover:bg-gray-100 bg-white`;
  const fixed = c.st === 'ignored' || c.st === 'expired' || c.st === 'ok';
  return (
    <article aria-label={cardLabel(c)} aria-busy={c.st === 'busy' || undefined} data-card={c.id}
      onKeyDown={(e) => { if (e.key === 'Escape' && c.st === 'confirm') { e.stopPropagation(); st.cardCancelDelete(pid, mid, c); } }}
      className={`rounded-xl border px-3 py-3 text-sm ${del && !fixed ? 'bg-red-50 border-red-300 text-red-900' : 'bg-white border-gray-300 text-gray-800'}`}>
      <div className="flex items-center gap-2">
        <span className={`px-2 py-0.5 rounded-full border text-xs font-bold ${tone}`}>{badge}</span>
        {c.st === 'ignored' && <span className="text-xs text-gray-600">무시했어요</span>}
        {c.st === 'expired' && <span className="text-xs text-gray-600">닫힌 제안이에요</span>}
      </div>
      <div className={`mt-2 break-words ${c.st === 'ignored' ? 'line-through text-gray-600' : ''}`}>
        {c.op === 'add_issue' ? (
          <div className="flex items-start gap-2"><span className="font-bold flex-1">{c.title}</span><span className="text-xs text-gray-600 shrink-0">{TYPES[c.type][0]} · {c.priority}</span></div>
        ) : (
          <>
            <div className="font-bold">{c.iid} {c.target.title}</div>
            {c.op === 'update_issue' && Object.entries(c.fields).map(([k, v]) => (
              <div key={k} className="text-xs mt-0.5"><span className="text-gray-600">{FIELD_LABEL[k]} </span>{fieldText(k, c.target[k])} → <b>{fieldText(k, v)}</b></div>
            ))}
            {c.op === 'move_issue' && <div className="text-xs mt-0.5"><span className="text-gray-600">상태 </span>{fieldText('status', c.target.status)} → <b>{fieldText('status', c.status)}</b></div>}
            {del && <div className="text-xs mt-0.5">이 이슈를 삭제</div>}
          </>
        )}
      </div>
      {!fixed && (c.reason
        ? <p className="mt-2 text-xs text-gray-600 break-words">AI 의견: {c.reason}</p>
        : <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded px-2 py-1">이유를 적지 않은 제안이에요. 내용을 꼭 확인하세요.</p>)}
      {c.st === 'wait' && (
        <div className="mt-2 flex gap-2">
          {del
            ? <button data-card-del={c.id} disabled={dis} onClick={() => st.cardAskDelete(pid, mid, c)} className={`${sec} border-red-700 text-red-800`}>삭제 적용</button>
            : <button data-card-apply={c.id} disabled={dis} onClick={() => st.cardApply(pid, mid, c)} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>적용</button>}
          <button disabled={dis} onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>무시</button>
        </div>
      )}
      {c.st === 'confirm' && (
        <div role="alert" className="mt-2 rounded-lg border border-red-300 bg-white px-3 py-2">
          <p className="text-xs font-bold text-red-900">{c.iid} "{c.target.title}"를 정말 삭제할까요? 되돌릴 수 없어요.</p>
          <div className="mt-2 flex gap-2">
            <button ref={cancelRef} onClick={() => st.cardCancelDelete(pid, mid, c)} className={sec}>취소</button>
            <button disabled={dis} onClick={() => st.cardConfirmDelete(pid, mid, c)} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>삭제</button>
          </div>
        </div>
      )}
      {c.st === 'busy' && <p className="mt-2 text-xs text-gray-700"><span aria-hidden="true" className="motion-safe:animate-spin inline-block">⟳</span> 적용하는 중…</p>}
      <div aria-live="polite">
        {c.st === 'ok' && <p className="mt-2 text-xs font-bold text-green-800 bg-green-50 border border-green-300 rounded px-2 py-1">✓ 적용했어요{c.msg ? ` · ${c.msg}` : ''}</p>}
      </div>
      {c.st === 'fail' && (
        <div role="alert" className="mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-900">
          <p className="text-xs font-bold">적용하지 못했어요. {c.msg}</p>
          <div className="mt-2 flex gap-2">
            <button data-card-retry={c.id} disabled={dis} onClick={() => (del ? st.cardConfirmDelete(pid, mid, c) : st.cardApply(pid, mid, c))} className={`${btn} bg-red-700 text-white hover:bg-red-800`}>다시 시도</button>
            <button onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>무시</button>
          </div>
        </div>
      )}
      {c.st === 'stale' && (
        <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
          <p className="text-xs font-bold">그 사이 이슈가 바뀌어서 적용하지 않았어요.</p>
          {c.now && <p className="text-xs mt-0.5">지금 {FIELD_LABEL[c.now.field]}는 "{fieldText(c.now.field, c.now.value)}"이에요.</p>}
          <div className="mt-2 flex gap-2">
            <button onClick={() => st.cardAsk(c)} className={sec}>다시 물어보기</button>
            <button onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>닫기</button>
          </div>
        </div>
      )}
      {c.st === 'wrong' && (
        <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
          <p className="text-xs font-bold">다른 프로젝트에서 만든 제안이에요. 이 프로젝트에는 적용하지 않았어요.</p>
          <div className="mt-2"><button onClick={() => st.cardIgnore(pid, mid, c)} className={sec}>닫기</button></div>
        </div>
      )}
    </article>
  );
}

function ActionCards({ m, pid }) {
  const busyOther = useChatStore((s) => s.applyBusy);
  const note = useChatStore((s) => s.cardNote);
  const cards = m.cards;
  const open = cards.filter((c) => c.st === 'wait');
  const bulk = open.filter((c) => c.op !== 'remove_issue').length;
  return (
    <div role="group" aria-label={`제안 ${cards.length}개가 있어요`} data-cards={m.id} className="space-y-2">
      {cards.map((c) => <ActionCard key={c.id} c={c} pid={pid} mid={m.id} busyOther={busyOther} />)}
      {bulk >= 2 && (
        <div>
          <button disabled={busyOther} onClick={() => useChatStore.getState().cardApplyAll(pid, m.id)} className="h-8 px-3 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 outline-none">추가·수정·이동 {bulk}개 모두 적용</button>
          {open.some((c) => c.op === 'remove_issue') && <p className="text-xs text-gray-600 mt-1">삭제는 모두 적용에 포함되지 않아요.</p>}
        </div>
      )}
      {cards.length >= 5 && <p className="text-xs text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">더 있어요. 이 5개를 처리한 뒤 "이어서"라고 말해주세요.</p>}
      <p role="status" className={note ? 'text-xs text-gray-700' : 'sr-only'}>{note}</p>
    </div>
  );
}

function ChatMsg({ m, pid }) {
  const demo = useAuthStore((s) => s.demo);
  const waitingLike = m.role === 'agent' && (m.phase === 'waiting' || m.phase === 'queued') && !m.text;
  const now = useNow(waitingLike || (m.err?.lockUntil > Date.now()));
  if (m.role === 'user') {
    return <div className="flex justify-end"><div className="max-w-[80%] bg-indigo-600 text-white text-sm rounded-xl px-4 py-3 whitespace-pre-wrap break-words">{m.text}</div></div>;
  }
  const streaming = m.phase === 'streaming';
  const showText = m.text && !m.emergency;
  const lockLeft = m.err?.lockUntil ? Math.max(0, Math.ceil((m.err.lockUntil - now) / 1000)) : 0;
  return (
    <div className="flex gap-2">
      <div className="w-6 h-6 rounded-full bg-indigo-200 shrink-0 mt-1" aria-hidden="true" />
      <div className="max-w-[80%] min-w-0 space-y-2">
        {m.check && <div className="text-xs font-bold text-gray-700">점검 기준 {m.check.grade} · {m.check.score}점</div>}
        {!m.refusal && (waitingLike || m.greeting || m.kind === 'demo' || m.kind === 'stopped' || showText) && (
          <div aria-busy={streaming || undefined} className="bg-gray-100 text-gray-700 text-sm rounded-xl px-4 py-3 whitespace-pre-wrap break-words">
            {waitingLike ? (
              <span className="text-xs text-gray-600 block">
                <span aria-hidden="true" className="inline-flex gap-1 mr-1.5 align-middle">{[0, 1, 2].map((i) => <span key={i} className="w-1.5 h-1.5 rounded-full bg-gray-400" />)}</span>
                {m.phase === 'queued' ? `순서를 기다리고 있어요 (${m.position}번째)` : (now - m.t0 > 8000 ? '조금 오래 걸리고 있어요…' : '작성 중…')}
              </span>
            ) : showText ? m.text : null}
            {streaming && <span aria-hidden="true">▍</span>}
            {m.truncated && <span className="block text-xs text-gray-600 mt-1">… 길이 제한으로 여기까지만 보여드려요</span>}
            {m.kind === 'stopped' && !m.quiet && <span className="block text-xs text-gray-600 mt-1">응답을 멈췄어요</span>}
          </div>
        )}
        {m.refusal && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm px-4 py-3">
            <p className="font-bold">이 요청은 도와드리기 어려워요.</p>
            {m.text && <p className="mt-1 whitespace-pre-wrap break-words">{m.text}</p>}
            <p className="mt-1 text-xs">다른 방식으로 물어보시거나, {m.check ? '캠핑 안전 점검과 관련된 질문을 해주세요.' : '이 프로젝트의 기획과 관련된 질문을 해주세요.'}</p>
          </div>
        )}
        {m.emergency && <div className="rounded-lg bg-red-700 text-white font-bold px-3 py-2.5 text-sm">{CHAT_EMERGENCY}</div>}
        {m.cards?.length > 0 && <ActionCards m={m} pid={pid} />}
        {m.footer && <div className="text-xs text-gray-700 border-t border-gray-300 pt-2 whitespace-pre-line">{m.footer}</div>}
        {m.check && m.phase === 'done' && !m.footer && !m.emergency && <div className="text-xs text-gray-700 border-t border-gray-300 pt-2">참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.</div>}
        {m.kind === 'demo' && <span className="inline-block text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded-full px-2 py-0.5">데모</span>}
        {m.err && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 text-red-900 text-sm px-4 py-3">
            <p className="font-bold">{m.err.title}</p>
            <p className="mt-0.5">{m.err.body}</p>
            {m.err.run >= 3 && <p className="mt-1 text-xs">계속 실패하면 서비스 상태를 확인해주세요.</p>}
            <div className="mt-2 flex gap-2 flex-wrap">
              {m.err.btns.includes('retry') && !m.err.noRetry && (
                <button onClick={() => lockLeft === 0 && useChatStore.getState().retry(pid, m.id)} aria-disabled={lockLeft > 0} className={`h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold ${lockLeft > 0 ? 'opacity-60 cursor-not-allowed' : 'hover:bg-red-800'}`}>{lockLeft > 0 ? `다시 시도 (${lockLeft}초)` : '다시 시도'}</button>
              )}
              {m.err.btns.includes('edit') && <button onClick={() => useChatStore.getState().editFailed(pid, m.id)} className="h-8 px-3 rounded-lg border border-red-700 text-red-800 text-xs font-bold hover:bg-red-100">메시지 수정</button>}
              {m.err.btns.includes('ok') && <button onClick={() => useChatStore.getState().dismiss(pid, m.id)} className="h-8 px-3 rounded-lg border border-red-700 text-red-800 text-xs font-bold hover:bg-red-100">확인</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ChatPanel() {
  const messages = useMessages();
  const pid = useProjectStore((s) => s.currentId);
  const demo = useAuthStore((s) => s.demo);
  const status = useChatStore((s) => s.status[pid]);
  const busy = !!status;
  const avail = useChatStore((s) => s.avail);
  const queued = useChatStore((s) => s.queuedSend[pid]);
  const noticeOk = useChatStore((s) => s.noticeOk);
  const announce = useChatStore((s) => s.announce);
  const send = useChatStore((s) => s.send);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const draft = useChatStore((st) => st.draft);
  const pa = useChatStore((st) => st.pendingAssessment);
  const issueN = useIssueStore((st) => (st.byProject[pid] ?? NO_ISSUES).length);
  const focusN = useChatStore((st) => st.focusN);
  useEffect(() => { if (focusN) inputRef.current?.focus(); }, [focusN]);
  useEffect(() => { if (draft.n) { setText(draft.text); inputRef.current?.focus(); } }, [draft.n]);
  const endRef = useRef(null), logRef = useRef(null), atBottom = useRef(true);
  // 사용자가 맨 아래에 있을 때만 자동 스크롤
  useEffect(() => { if (atBottom.current) endRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [messages, status]);
  // 상태 점: 앱 시작·로그인 직후 1회, 패널 포커스 시 1회(10초 안에는 건너뜀), 꺼짐·끊김이면 60초 간격으로만 재확인
  const lastCheck = useRef(0);
  const check = () => { if (Date.now() - lastCheck.current > 10000) { lastCheck.current = Date.now(); useChatStore.getState().checkStatus(); } };
  useEffect(() => { if (!demo) check(); }, [demo]);
  useEffect(() => {
    if (demo || (avail.state !== 'off' && avail.state !== 'neterr')) return;
    const t = setInterval(() => useChatStore.getState().checkStatus(), 60000);
    return () => clearInterval(t);
  }, [demo, avail.state]);

  const off = !demo && avail.state === 'off';
  const over = text.length > CHAT_MAX;
  const n = text.length;
  const submit = () => { if (!over && !off && send(text)) { setText(''); useChatStore.getState().clearAssessment(); } };

  let note = '';
  if (announce) note = announce;
  else if (!demo && off) note = avail.resetAt ? `지금은 AI 사용을 잠시 쉬어요. ${hm(avail.resetAt)}에 다시 쓸 수 있어요.` : '기획 도우미가 꺼져 있어요. 서버에서 AI 사용을 켜면 쓸 수 있어요.';
  else if (!demo && avail.state === 'neterr') note = '서버에 연결할 수 없어요. 잠시 뒤에 다시 확인할게요.';
  else if (queued) note = '이전 응답이 끝나면 보낼게요';
  else if (demo && busy) note = '작성 중…';
  const dot = demo ? null : avail.state === 'on' ? ['bg-green-500', '온라인'] : avail.state === 'checking' ? ['bg-gray-400', '연결 확인 중'] : avail.state === 'off' ? ['bg-gray-400', 'AI 꺼짐'] : ['bg-gray-400', '서버에 연결할 수 없음'];

  return (
    <aside aria-label="기획 도우미 채팅" className="w-[400px] bg-white border-l border-gray-200 flex flex-col shrink-0">
      <div className="h-14 border-b border-gray-200 px-4 flex items-center gap-3">
        <div className="w-7 h-7 rounded-full bg-indigo-500" />
        <span className="font-bold flex-1">기획 도우미</span>
        {demo
          ? <span className="text-xs text-amber-800 bg-amber-50 border border-amber-300 rounded-full px-2 py-0.5">데모</span>
          : <><span className={`w-2.5 h-2.5 rounded-full ${dot[0]}`} aria-hidden="true" /><span className="sr-only">{dot[1]}</span><span className="text-xs text-gray-600" aria-hidden="true">{avail.state === 'off' ? 'AI 꺼짐' : ''}</span></>}
      </div>
      {demo && <div className="px-4 py-2 text-xs text-amber-900 bg-amber-50 border-b border-amber-200">데모 응답이에요. 입력한 내용은 서버로 보내지 않고 실제 AI와도 연결되지 않아요.</div>}
      {!demo && !noticeOk && (
        <div className="px-4 py-2 text-xs text-indigo-900 bg-indigo-50 border-b border-indigo-200 flex items-center gap-2">
          <span className="flex-1">{CHAT_NOTICE}</span>
          <button onClick={() => useChatStore.getState().closeNotice()} className="h-7 px-2 rounded-md border border-indigo-400 text-indigo-800 font-bold hover:bg-indigo-100 shrink-0">알겠어요</button>
        </div>
      )}
      {!demo && issueN > CHAT_ISSUE_CAP && (
        <div role="note" className="px-4 py-2 text-xs text-amber-900 bg-amber-50 border-b border-amber-200">이슈가 {CHAT_ISSUE_CAP}개를 넘었어요. 기획 도우미는 {CHAT_ISSUE_CAP}개까지만 보고 답해서, 그 밖의 이슈는 수정·삭제 제안을 받을 수 없어요. 보드에서 직접 바꿔주세요.</div>
      )}
      <div ref={logRef} onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }} role="log" aria-live="polite" aria-relevant="additions" aria-label="대화 내용" className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => <ChatMsg key={m.id} m={m} pid={pid} />)}
        <div ref={endRef} />
      </div>
      <div className="border-t border-gray-200 p-4">
        <div role="status" className={`text-xs mb-2 ${note ? 'text-gray-700' : 'sr-only'}`}>{note}</div>
        {!demo && (avail.state === 'off' || avail.state === 'neterr') && <p role="note" className="text-xs font-bold text-red-800 mb-2">{CHAT_EMERGENCY}</p>}
        {pa && (
          <div className={`flex items-center gap-2 text-xs mb-2 rounded-lg px-3 py-1.5 border ${pa.stale ? 'bg-gray-50 border-gray-300 text-gray-700' : 'bg-indigo-50 border-indigo-200 text-indigo-900'}`}>
            <span className="flex-1 font-bold break-words">{pa.stale ? '이전 점검 기준' : '점검 결과 기준'}: {pa.grade} · {pa.score}점{pa.stale && <span className="font-normal"> (체크가 바뀌었어요)</span>}</span>
            <button onClick={() => { useChatStore.getState().clearAssessment(); inputRef.current?.focus(); }} aria-label="점검 기준 해제" className="underline font-bold shrink-0">해제</button>
          </div>
        )}
        <div className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            rows={2}
            value={text}
            disabled={off}
            onFocus={() => { if (!demo) check(); }}
            onChange={(e) => { setText(e.target.value); if (!e.target.value.trim()) useChatStore.getState().clearAssessment(); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
              if (e.key === 'Escape' && busy && !demo) { e.stopPropagation(); useChatStore.getState().stop(pid); }
            }}
            placeholder="메시지를 입력하세요…"
            aria-label="메시지"
            aria-describedby="chat-count chat-help"
            className="flex-1 resize-none rounded-xl border border-gray-500 bg-gray-50 px-3 py-2 text-sm outline-none placeholder:text-gray-500 focus:ring-2 focus:ring-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed"
          />
          {busy && !demo ? (
            <button onClick={() => useChatStore.getState().stop(pid)} className="h-9 px-4 rounded-lg border border-gray-700 text-gray-800 text-sm font-bold hover:bg-gray-100">중지</button>
          ) : (
            <button onClick={submit} disabled={busy || off || over || !text.trim()} className="h-9 px-4 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-40">전송</button>
          )}
        </div>
        <div className="flex justify-between text-xs mt-1.5">
          <span id="chat-help" className="text-gray-600">Enter 전송 · Shift+Enter 줄바꿈</span>
          <span id="chat-count" className={over ? 'text-red-700 font-bold' : n >= CHAT_MAX * 0.9 ? 'text-amber-800 font-bold' : 'text-gray-600'}>{n}/{CHAT_MAX}{over ? ' · 너무 길어요' : ''}</span>
        </div>
      </div>
    </aside>
  );
}

// 반응형은 만들지 않고, 창이 너무 좁으면 앱 본체 위에 최소 폭 안내만 덮는다 (본체는 그대로 두어 상태 유지)
const MIN_WIDTH = 1100;
const useNarrow = () => {
  const [narrow, setNarrow] = useState(window.innerWidth < MIN_WIDTH);
  useEffect(() => {
    const h = () => setNarrow(window.innerWidth < MIN_WIDTH);
    window.addEventListener('resize', h);
    return () => window.removeEventListener('resize', h);
  }, []);
  return narrow;
};

export default function App() {
  const user = useAuthStore((s) => s.user);
  const view = useAuthStore((s) => s.view);
  const ready = useAuthStore((s) => s.ready);
  const logoutFailed = useAuthStore((s) => s.logoutFailed);
  const devAdmin = useAuthStore((s) => s.devAdmin);
  const toastMsg = useToastStore((s) => s.msg);
  useEffect(() => { useAuthStore.getState().init(); }, []);
  const narrow = useNarrow();
  const bodyRef = useRef(null);
  // 안내가 떠 있는 동안 가려진 본체로 포커스·스크린리더가 가지 않게 한다 (React 18은 inert 속성을 직접 지원하지 않아 ref로 설정)
  useEffect(() => { if (bodyRef.current) bodyRef.current.inert = narrow; }, [narrow, user]);
  if (!ready) return <div role="status" className="h-screen flex flex-col items-center justify-center text-center"><div className="text-base font-bold text-gray-800">연결을 확인하고 있어요…</div><div className="text-sm text-gray-600 mt-1">잠시만 기다려주세요.</div></div>;
  if (!user) return view === 'signup' ? <SignupPage /> : view === 'forgot' ? <ForgotPage /> : <LoginPage />;
  return (
    <>
    <div ref={bodyRef} className="h-screen flex flex-col">
      {devAdmin && <AdminBanner />}
      {logoutFailed && (
        <div role="alert" className="bg-red-50 border-b border-red-300 text-red-800 text-sm px-6 py-2 flex items-center gap-3 shrink-0">
          <span>서버에서 로그아웃하지 못했어요. 공용 컴퓨터라면 다시 로그아웃해주세요.</span>
          <button onClick={() => useAuthStore.getState().logout()} className="h-8 px-3 rounded-lg bg-red-700 text-white text-xs font-bold hover:bg-red-800">다시 로그아웃</button>
          <button onClick={() => useAuthStore.setState({ logoutFailed: false })} className="h-8 px-3 rounded-lg border border-red-700 text-red-800 text-xs font-bold bg-white">닫기</button>
        </div>
      )}
      <Header />
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <Page />
        <ChatPanel />
      </div>
      <IssueDetail />
    </div>
    {toastMsg && (
      <div role="alert" className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-lg flex items-start gap-3 rounded-lg bg-gray-900 text-white text-sm px-4 py-3 shadow-xl">
        <span>{toastMsg}</span>
        <button onClick={() => useToastStore.getState().hide()} aria-label="알림 닫기" className="-my-1 -mr-2 w-8 h-8 shrink-0 rounded-md text-gray-300 hover:text-white hover:bg-gray-700 leading-none">✕</button>
      </div>
    )}
    {narrow && (
      <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-gray-100 p-6">
        <div className="w-full max-w-sm bg-white border border-gray-200 rounded-2xl shadow-sm p-8 text-center">
          <div className="w-10 h-10 rounded-xl bg-indigo-500 mx-auto" />
          <h2 className="text-xl font-bold mt-3">화면 폭이 좁아요.</h2>
          <p className="text-sm text-gray-500 mt-1">{MIN_WIDTH}px 이상으로 넓혀 주세요.</p>
          <p className="text-xs text-gray-500 mt-4">작업 중이던 내용은 그대로 유지돼요.</p>
        </div>
      </div>
    )}
    </>
  );
}

