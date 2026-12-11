import React, { useEffect, useRef, useState } from 'react';

/* ───────── Stores ───────── */
/* ───────── 메뉴 구조 ─────────
   워크스페이스 : 프로젝트와 무관한 화면 (뉴스, 제안)
   프로젝트 공통 : 모든 프로젝트가 같은 틀을 쓰되 데이터는 프로젝트별로 분리
   프로젝트 전용 : 프로젝트 정의의 modules에 따라 메뉴가 달라짐 */
export const NAV_WORKSPACE = [
  { id: 'news', label: '오늘의 뉴스' },
  { id: 'proposals', label: '프로젝트 제안' },
];
export const NAV_PROJECT = [
  { id: 'overview', label: '개요' },
  { id: 'backlog', label: '백로그' },
  { id: 'board', label: '스프린트 보드' },
  { id: 'requirements', label: '요구사항' },
  { id: 'architecture', label: '설계 / 아키텍처' },
  { id: 'screens', label: '화면 설계' },
  { id: 'schedule', label: '일정 / 마일스톤' },
  { id: 'docs', label: '문서' },
];
