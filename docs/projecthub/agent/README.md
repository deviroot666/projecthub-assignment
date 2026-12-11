# agent/ 문서 지도와 구현 순서

Claude Code 헤드리스(`claude -p`, 구독, API 키 없음)를 쓰는 LLM 기능의 설계 문서 모음이다. 전부 설계이며 구현은 backend·frontend 몫이다. 마지막 정리: T-11(2026-12-07).

## 1. 어떤 문서를 언제 보나

| 문서 | 내용 | 누가 본다 |
|---|---|---|
| `backend-requirements.md` | **backend 구현 요구 한 장**(기동·init 검증·한도·입력·출력·마스킹·제안 액션) | backend (먼저 이것) |
| `proxy-design.md` | 프록시 설계 본문: 호출 인자, 격리, SSE, 오류·한도, 인젝션 방어, 마스킹 §8.4, 설정 키 §10, T-3 실측 §11 | backend, security |
| `prompts.md` | 시스템 프롬프트: §1 기획 도우미(v1)·§2 캠핑 안전·§3 뉴스 요약·§6 프로젝트 제안·§7 기획 도우미 v2, 실호출 시험 §8, §12 제안 프롬프트 v-next(T-22), §13 설계 프롬프트 v2(T-25), §14 개발 에이전트 프롬프트 v2(T-26) | backend(프롬프트 원본), 모두 |
| `api-proposal.md` | 화면↔서버 채팅 API: 경로, 요청·응답, SSE 이벤트, 오류 코드, 검사 순서, 제안 액션 | backend, frontend |
| `frontend-chat-spec.md` | 화면 연결 명세: SSE 파서, 상태 머신, 오류 문구, 확정 문구 표 §10, 화면 시험 §14 | frontend, designer |
| `frontend-proposal-spec.md` | 프로젝트 제안 화면·기획 도우미 제안 카드 명세(기존 API 연결, P1·P6, 포커스·`aria-live`, 문구표, 불일치 목록) | frontend, designer |
| `news-cluster-spec.md` | 제안 입력용 뉴스 클러스터 구성 규칙(기준·상한·반복 방지·오염 방어·품질 지표·시험) | backend, data-news |
| `check-explain-spec.md` | 점검 결과 "AI에게 이유 물어보기" 연결 명세(입력 재계산·거절·화면 상태·비용·예시·시험) | frontend, backend, designer |
| `design-agent-spec.md` | 설계 에이전트: 승인된 제안 → 설계 JSON(구조·문서 목차·이슈·의존·스택), 검증·승인·한도·시험 | backend, frontend, security |
| `executor-design.md` | 개발 에이전트(실행기): 격리 폴더·도구 없는 C안·상한·API·결과 확인·시험, A안 조건 | backend, frontend, security |
| `live-test-plan.md` | 실호출 검증 계획: 켜기 전 필수, 그룹별 시험·호출 수·사용량 가드(0.70 목표선), 합격·중단 조건, 결과 양식 | master, 사용자, qa |
| `live-test-results.md` | 실호출 결과 기록 골격(사용량·호출 로그·서버 방어 코드·제안·기획 도우미·점검·설계·실행기 채점표). 비어 있음, 시험 때 채움 | 시험 담당 |
| `fixtures/` | 시험용 응답 모음(설계 45·점검 설명 26·실행기 15)과 기대 결과 JSON, 실호출 질문 목록(`live-prompts.json` 39), 스텁 연결 제안 | backend, qa |
| `product-flow.md` | 제품 흐름: 뉴스→기획→설계→개발 3단계 파이프라인과 승인 게이트, 기획 도우미 액션 모델, 이전 실행기 초안, security T-10 반영 §3-A | master, 전 역할 |
| `stub-test-spec.md` | backend 스텁 시험 명세: 이벤트 열, 시나리오 1~61, 마스킹 변형 27종 | backend, qa |
| `stream-json-samples.md` | 실제 `claude -p` stream-json 출력의 마스킹된 샘플 | backend |

## 2. 구현 순서 (권장)

1. **프록시 기반**(`proxy-design.md`·`backend-requirements.md` §A~F): 고정 인자·환경 허용목록·init 검증·시한·한도·SSE. 스텁(`stub-test-spec.md`)으로 시험하고, 기본값은 `app.llm.enabled=false`.
2. **기획 도우미 v1·캠핑 안전**(`prompts.md` §1·§2): 일반 대화와 점검 설명. 마스킹(§8.4, 순서: mask→제거·필터→mask)과 footer·응급 문구는 서버가 확정.
3. **프로젝트 제안**(`prompts.md` §6, `product-flow.md` §2): 뉴스 클러스터→제안 JSON→서버 검증→사용자 승인으로 프로젝트·이슈 생성(기존 API). 사용자당 5회/일·동시 1.
4. **기획 도우미 제안 액션**(`prompts.md` §7, `product-flow.md` §3·§3-A, `backend-requirements.md` §H): ACTIONS 파싱·검증, 델타 보류 필터, 화면 카드·[적용]은 기존 이슈 API.
5. **설계 에이전트**(`design-agent-spec.md`) → 6. **개발 에이전트(실행기)**(`executor-design.md`): 보류는 풀렸다(사용자 결정 2026-12-06 밤). `Bash` 불허 유지, v1은 도구 없는 C안, 별도 스위치 기본 꺼짐, security T-16 위협 모델 도착 전에는 구현 시작하지 않는다.

## 3. 핵심 수치 (문서 사이 어긋남 방지용 한 곳 요약)

| 항목 | 값 | 원본 |
|---|---|---|
| 구독 한도 선제 차단 | 5시간 0.70 / 7일 0.75 (이상이면 차단) | proxy §5, 설정 `quota-block-5h/7d` |
| 채팅 한도 | 사용자 10회/10분·60회/일·동시 1, 전역 일일 기본 100(최대 300), 전역 동시 2·대기열 5 | proxy §5 |
| 뉴스 요약 분석 | 사용자 5회/시간, 서버 전체 100건/일 | proxy §5 |
| 프로젝트 제안 | 사용자 5회/일·동시 1, 전역 일일과 별도 | proxy §5, product-flow §2.4 |
| 제안 액션 | 한 응답 최대 5개, 삭제 최대 2개 | product-flow §3-A, backend-req §H |
| 입력 크기 | 메시지 2,000자, 이력 10턴, 컨텍스트 12,000자 | proxy §5, product-flow §3.1 |
| CLI 버전 | 2.1.337 고정 | proxy §4.1.1 |
| 실호출 누계 | T-3 7회 + 추가분 18/20회(T-9 12·T-10 6), 남은 2회 미사용 | prompts §8 |

## 4. 규칙 요약
- 모델은 **도구가 없다**(`--tools ""`). 서버를 바꾸는 것은 항상 사용자 [적용] 뒤 화면이 부르는 기존 API.
- 등급·footer·응급·거절 표시·액션은 **`done`에서 서버가 확정**한다. `delta`는 임시 표시.
- 외부 글(뉴스 제목·이슈 글·이력)은 모두 신뢰하지 않는 데이터로 구분자 블록에 넣는다.
- 문서에는 실제 이메일·PC 사용자명·경로를 쓰지 않는다(`<username>`, `someone` 등 가짜 값).
