import React, { useEffect, useRef, useState } from 'react';
import { today } from '../store.js';

export const STATUSES = [
  { id: 'todo', label: '할 일' },
  { id: 'doing', label: '진행 중' },
  { id: 'done', label: '완료' },
];
export const TYPES = { story: ['스토리', 'bg-green-700', 'S'], bug: ['버그', 'bg-red-600', 'B'], task: ['작업', 'bg-blue-600', 'T'] };
export const PRIORITIES = ['높음', '중간', '낮음'];
export const ASSIGNEES = ['미지정', '김기획', '이설계', '박개발'];

export const CAMP_ISSUES = [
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
export const CAMP = {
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
export function buildProject(p) {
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
export function buildIssues(p) {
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
export function normProject(p) {
  const prof = p.profile && typeof p.profile === 'object' && !Array.isArray(p.profile) ? p.profile : {};
  const out = { ...PROFILE_DEFAULTS };
  for (const k of Object.keys(PROFILE_DEFAULTS)) {
    const v = prof[k], d = PROFILE_DEFAULTS[k];
    if (v !== undefined && v !== null && Array.isArray(v) === Array.isArray(d) && typeof v === typeof d) out[k] = v;
  }
  return { ...out, id: String(p.id), key: p.key, name: p.name, short: p.short || p.name };
}
// 로그아웃·세션 만료로 스토어를 비울 때마다 올린다. 그 전에 보낸 요청의 응답이 비워진 스토어에 다시 채워지지 않게 비교한다.
export const sess = { n: 0 };
export const demoProjects = () => ({ [CAMP.id]: CAMP });
