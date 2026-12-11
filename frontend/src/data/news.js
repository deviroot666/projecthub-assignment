import React, { useEffect, useRef, useState } from 'react';

/* ───────── 오늘의 뉴스 (2026-12-06 수집 스냅샷) ───────── */
export const NEWS_DATE = '2026-12-06 (일)';
export const NEWS_HUB = 'https://example.invalid/news/hub';
export const NEWS = [
  { id: 'n1', cat: '날씨·재난', title: "'겨울 물폭탄'에 강풍·낙뢰까지…정전·결항·빗길 사고 잇따라", sum: '주말 사이 여러 지역에 이례적인 겨울 폭우가 내려 정전, 항공편 결항, 빗길 사고 피해가 이어졌다.', url: 'https://example.invalid/news/n1', src: '예시 뉴스' },
  { id: 'n2', cat: '사고', title: '가나군 불어난 강물에 캠핑카 3대 고립 후 구조', sum: '6일 오전 가나군 다라면에서 캠핑카 3대가 불어난 강물에 고립됐다가 구조됐다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n4', cat: '사고', title: '가상시 6중 추돌 사고로 14명 경상', sum: '궂은 날씨 속 6중 추돌 사고로 14명이 경상을 입었다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n5', cat: '경제·산업', title: '가상교통공사, 3개 노조와 임단협 타결…지하철 1~8호선 정상 운행', sum: '노조 3곳과 임금·단체협약에 합의하면서 가상시 지하철 1~8호선이 정상 운행한다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n6', cat: '경제·산업', title: '가나건설, 다라 아파트 부실시공 영업정지 사전통지…회사 "적법 시공"', sum: '회사는 적법하게 시공했다고 밝혔다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n7', cat: '정치', title: '북측 매체 "지도자 방중으로 북중 관계 새 단계"', sum: '북측 관영 매체가 지도자의 중국 방문을 다룬 사설을 1면에 싣고 북중 관계가 새로운 단계에 들어섰다고 보도했다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
  { id: 'n8', cat: '정치', title: '국회 쟁점 법안 공방…가상당 사법부 수장 탄핵 중단 촉구 단식', sum: '여야가 쟁점 법안 처리를 두고 공방을 벌이는 가운데 가상당이 탄핵 중단을 촉구하며 단식에 들어갔다.', url: NEWS_HUB, src: '예시 뉴스 · 주요뉴스' },
];
export const CAT_TONE = { '날씨·재난': 'indigo', '사고': 'red', '경제·산업': 'amber', '정치': 'gray', '사회': 'gray', '기타': 'gray' };
export const KEYWORDS = [['겨울 폭우', 3], ['캠핑 안전', 2], ['시공 품질·산업재해', 2], ['대중교통 운행', 1], ['북중 관계', 1]];
