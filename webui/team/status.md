# 현황판 (master 관리)

> 2026-12-06 밤 사용자 지시로 전체 작업 중단. 최신 현황·재개 방법은 `HANDOFF.md` 맨 위 "중단·재개 기록" 참고(이 표는 옛 내용).

갱신: 2026-12-06 (새 master 인수 후)

| 역할 | 세션 id | 범위 | 진행 중 | 마지막 완료 |
|---|---|---|---|---|
| frontend | local_63b1bfc9-5f40-4d1c-b919-b6cb63dfa84e | index.html, design/ | T-6 화면↔Spring API 연결 | T-5 대비 수정 |
| security | local_53984b7c-c563-4d95-b385-09f2f68fd12b | 읽기 전용 | T-3 헤드리스 LLM 위협 모델(보고 미확인) | T-2 |
| qa | local_2094f808-c199-4605-b831-9dca1f7ff9d7 | 읽기 전용 | T-3 API 연결 시나리오 준비 | T-2 재검증 전부 통과 |
| data-news | local_b0aee8e8-adbf-4fbd-ad99-af9ea90da0ab | research/ | T-3 RSS 뉴스 수집 설계 | T-2 가중치 근거 |
| designer | local_0ff6bdc4-80d8-4025-b1d1-b50af9e5f193 | 읽기 전용(+design-notes/) | T-4 뉴스·채팅 상태 SVG/PNG 시안 | T-3 상태 명세 |
| docs-pm | local_a441030c-2e3d-4135-b16d-c8d6a88545ff | docs/ | T-4 뉴스·LLM 기능 명세 | T-3 |
| backend | local_ee44e054-6f82-4089-84f2-07a2b1cd57a7 | server/ | T-6 의존성·래퍼 보안(#9) | T-5 보안 수정, 테스트 12/12 |
| agent-llm | local_335f4528-d464-43c9-b18e-94de7a707a8f | agent/ | T-1 헤드리스 LLM 설계 문서 | - |

## 열린 일
- PRJ-10 가중치 검증, PRJ-11 특보 API 한도 단위(사용자 활용신청 후 확인)
- 순서: 화면 API 연결 → 뉴스(설계→backend 구현→frontend 연결) → LLM 채팅(설계→프록시→연결)

## 사용자 결정 대기
- (결정됨 2026-12-06) 가입 API 202 유지 — 열거 방지, 가입 후 login 이어서 호출
- 체크박스 테두리 3:1 수정 여부 (frontend 보고 T-5)
- heater 규칙 보류, 낮음 8개 미반영, git 커밋은 사용자가 시킬 때만
