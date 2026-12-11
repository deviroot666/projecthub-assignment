# docs 문서 지도

작성: docs-pm, 2026-12-07 (T-11). 이 폴더(`docs/projecthub/docs/`)에 무엇이 있고, 다른 폴더의 문서와 어떻게 이어지는지 한 장으로 정리한다. 쓰기는 docs-pm만 한다. 사실은 `team/reports/*.md`·각 폴더 문서에 근거하고, 앱·서버를 직접 실행해 확인한 것은 아니다.

> **앱의 정의**(사용자 정정, `team/HANDOFF.md` "프로젝트 정의 정정"): 이 앱은 캠핑 안전 앱이 아니라 **프로젝트 허브**다 — 뉴스를 모아 기획 에이전트가 프로젝트를 제안하고, 설계 에이전트가 설계, 개발 에이전트가 개발하는 흐름이다(설계 에이전트 단계의 위치와 개발 에이전트 보류 해제 여부는 사용자 확인 중). "캠핑·야외활동 안전 점검 서비스"(`PRJ`, 점검 시안·위험 규칙 v0.2)는 앱 안의 **예시 프로젝트**일 뿐이다.

## 1. 처음 읽는 순서

| 알고 싶은 것 | 읽을 문서 |
|---|---|
| 처음 보는 사람용 입구(흐름·폴더 지도·실행 방법) | `../README.md`(docs/projecthub 최상위, 이 폴더 밖) |
| API 경로·요청·응답·오류 코드·호출 제한 | `api-reference.md`(코드 기준 한 장) |
| 챗봇(AI)을 켜고 싶다 | `enable-chatbot-guide.md` |
| 앱을 켜고 써 보고 싶다 | `user-guide.md` 1~4절 → 필요하면 5절(점검 시안)·6절(뉴스·채팅·제안) |
| 지금 어디까지 됐나, 앞으로 뭘 하나 | `done-definition.md`(기능별 달성도·남은 일) → `roadmap.md` 1·4절 → `requirements.md` 표 |
| 왜 이렇게 정했나 | `decisions.md`(결정 76건·열린 질문 50건) |
| 한 기능을 자세히 | `spec-news-collection.md`, `spec-llm-chat.md`, `spec-product-flow.md` |
| 언제 무엇이 바뀌었나 | `CHANGELOG.md` |
| 팀이 어떻게 일하나 | `../team/README.md` |

## 2. `docs/` 안의 문서 (모두 docs-pm이 씀)

| 문서 | 내용 | 상태 기준 |
|---|---|---|
| `user-guide.md` | 사용자 가이드: 실행, 가입·로그인, 프로젝트·이슈, 점검 시안, 뉴스·채팅·제안, 데모 모드, 한계, 문제 해결 | 보고·README·코드를 읽고 옮긴 것. 직접 따라 해 본 검증은 없음 |
| `api-reference.md` | API 통합 문서: 경로 24개의 요청·응답·오류 코드·인증·호출 제한·구현 상태, 코드와 `server/README.md`의 어긋남 | 컨트롤러 소스와 `server/README.md`를 읽고 정리(T-14). 실행 확인 없음 |
| `enable-chatbot-guide.md` | 챗봇 켜기 전 사용자가 직접 할 확인 4개(전체 시험·구독 사용률·`mask-literals`·`cli-path`/`work-dir`), 켜는 순서·켠 직후 점검·끄는 법, 관리자 모드와 같이 켜지 않기 | security T-45 점검표를 비개발자용으로 옮긴 것(T-43). 명령은 직접 실행해 보지 않음, 본인 PC 값은 빈칸 |
| `requirements.md` | 요구사항 표(REQ·PRJ 번호), 기능별 상태 | 현재 본문 한 벌(이력은 CHANGELOG) |
| `roadmap.md` | 4단계 계획(API 연결 → 뉴스 → LLM 채팅 → 제품 흐름), 남은 일, 의존 관계, 역할 표, 확인 안 된 것 | 현재 본문 한 벌 |
| `decisions.md` | 결정 로그(D-번호)와 열린 질문(Q-번호). 결정 주체(사용자/master)와 근거 보고 경로 | 번호가 다른 문서의 참조 기준 |
| `spec-news-collection.md` | 뉴스 자동 수집 명세(NEWS-), 수용 기준, 한계 | 설계·서버·화면 완료, 정확도 새 표본은 진행 중 |
| `spec-llm-chat.md` | LLM 채팅 명세(CHAT-): `claude -p`, 구독, 도구 전부 끔, 로컬 데모 전용 | 프록시 구현됨(기본 꺼짐), 화면 연결 대기 |
| `done-definition.md` | 기능별 완료 기준·현재 달성도·남은 일 35개(T-51 새로 정리, 완료/구현됨(실호출 전)/사용자 결정 대기 구분). "더 할 고도화가 있는지" 판단용 | 보고·task 기준, 직접 실행 검증 없음 |
| `overnight-summary-2026-12-07.md` | 밤샘 진행 요약 한 장(맨 위 "먼저 결정할 것 3개"·한 일·실호출 결과·열린 결정·다음 할 일 5개·알려진 문제) | 보고 파일에서 옮김(T-25, T-38 최종 갱신: 커밋 69cb001까지, 서버 시험 218개 중 216 통과) |
| `live-run-3-summary.md` | 실호출 3차(제안 API 5회) 결과 한 쪽 — HANDOFF에 옮길 초안(security의 "3차 L3·L3b·L4·L9"와 다른 시험) | `research/live-run-3-proposals.json`만 근거(T-33), 루브릭 채점 전 |
| `commit-plan.md` | 커밋 대비 목록: 올릴 것·뺄 것(`server/bin/` 등)·비밀 검사 결과·정합 점검·커밋 직전 절차 | 작성 시점 `git status` 기준(수치는 계속 바뀜), 커밋은 master |
| `spec-dev-admin-mode.md` | 개발 단계 로컬 관리자 모드 명세(ADM-001~017): 켜는 법·기동 거부·요청 방어·화면 배너·끄는 절차·시험 16개·위험 | 코드·화면 없음(명세만), security 검토 대기 |
| `spec-product-flow.md` | 제품 흐름 명세(FLOW-): 뉴스 → 제안 → 승인 → 구현, 기획 도우미 | 설계·프롬프트·위협 점검까지, 구현 없음, 실행기 보류 |
| `CHANGELOG.md` | 팀 보고를 시간 순(오래된 것 → 최신)으로 요약, "아직 반영하지 못한 보고" 목록 | docs-pm이 반영한 보고까지 |

## 3. 다른 폴더와의 관계

`docs/`는 **다른 역할의 산출물을 읽고 정리**하는 곳이다. 원본은 각 폴더에 있고 소유자가 다르다(docs-pm은 읽기만).

| 폴더 | 소유 | 무엇이 있나 | `docs/`와의 관계 |
|---|---|---|---|
| `server/` | backend | Spring Boot 서버, **`README.md`가 API·실행·LLM 켜기의 기준**, 테스트 | user-guide 2·3·6-2절, 두 명세의 서버 부분의 근거 |
| `server-node-draft/` | backend | Node 초안(D-01, 참고용) | 쓰지 않음(D-02로 대체) |
| `index.html`, `design/`, `components/` | frontend | 앱 화면(한 파일), 화면 SVG/PNG(`design/screens/`) | user-guide의 화면 문구·그림 경로 근거 |
| `design-notes/` | designer | 문서·시안 폴더 지도(`README.md`), 상태 시안(`svg/news·chat·check·banner·proposal·pipeline·admin` 등, 96쌍), 설계·개발 단계(`pipeline-stage-states`)·관리자 모드(`admin-docs-states`)·AI 꺼짐·한도·오류(`ai-status-states`) 상태 문서, 시안과 실제 화면 차이(`review-live-vs-mock`), 명세 `proposal-flow-states.md`, 확정 문구(`check-final-copy.md`) | user-guide 5·6절, 명세 화면 부분 |
| `agent/` | agent-llm | `README.md`(문서 지도·핵심 수치), 프록시 설계(`proxy-design`), 프롬프트(`prompts`, §6~§8 제안·기획 도우미, §9 설계, §10 파일 생성), API 제안, 화면 명세, 스텁 시험 명세, 제품 흐름(`product-flow`), **설계 에이전트 명세(`design-agent-spec`), 개발 에이전트 설계(`executor-design`), 클러스터 명세(`news-cluster-spec`), 점검 "이유 물어보기" 명세(`check-explain-spec`, 예시 프로젝트 기능), 실호출 검증 계획(`live-test-plan`)과 결과 기록 골격(`live-test-results`, 호출 전엔 빈 칸)** | `spec-llm-chat`·`spec-product-flow`의 근거 |
| `research/` | data-news | 뉴스 파이프라인·분류 정확도(규칙 V3.1 `news-rules-v3.1.json`·시험 입력 `news-rules-testcases.json`), 토픽 층(`news-topics`), 뉴스 수집 건강 점검(`news-health-1`), 제안 채점 기준(`proposal-rubric`)과 실호출 1차 입력·응답·채점(`live-proposal-input*.json`·`live-run-1-*`), 제안 근거 혼합 개선안(`evidence-mixing-fix`), 특보 API, 규칙 가중치 근거·사고 사례 대조 | `spec-news-collection`, PRJ-10·11의 근거 |
| `security/` | security | 위협 모델(헤드리스 LLM, 제품 흐름, **개발 에이전트 `threat-model-executor`**), `enable-llm-checklist.md`(챗봇 켜기 전), **`review-dev-admin-mode.md`(관리자 모드 명세 검토)**, **`review-dev-admin-impl.md`(관리자 모드 구현 점검)**, `review-frontend.md`(화면 보안 점검 FE-1~FE-5), `review-design-explain.md`(설계·점검 설명 검토), `precommit-scan.md`(커밋 직전 비밀값 검사), `live-run-1-log-review.md`(실호출 1차 서버 로그 점검), `backend-requests.md`, `open-issues.md`(통합 장부) | 두 명세의 한계·결정(D-35·D-45 등)의 근거 |
| `qa/` | qa | API·화면 시험 스크립트(`api-contract`, `run-ui`, `chat-contract`, `proposal-contract`·`proposal-ui`, 관리자 모드 `dev-admin` 등), 창을 띄우지 않는 서버 시작·종료 스크립트(`start-server.ps1` 등), 시나리오 | 수용 기준의 "검증" 상태 근거 |
| `team/` | master | `tasks/<역할>.md`(지시, master만), `reports/<역할>.md`(보고, 각 역할만), `status.md`, `HANDOFF.md`, `README.md`(규칙) | `docs/`의 **1차 근거**. docs-pm은 `reports/docs-pm.md`만 씀 |

## 4. 번호 체계

| 접두 | 뜻 | 정의된 곳 |
|---|---|---|
| D-nn | 결정 | `decisions.md` 1장 |
| Q-nn | 열린 질문(해소되면 취소선으로 표시) | `decisions.md` 3장 |
| REQ-/PRJ- | 요구사항, 앱 백로그 이슈 | `requirements.md` |
| NEWS-/CHAT-/FLOW- | 기능 명세 요구사항 | 각 `spec-*.md` |
| T-n | 역할별 작업 번호 | `team/tasks/<역할>.md`, `team/reports/<역할>.md` |

## 5. 문서를 읽을 때 알아둘 것

- 표기: **[확인]**(보고·코드로 확인), **[설계]**(제안), **[가정]/[미확인]**(아직 못 본 것), **[보류]**(사용자가 미룸)를 쓴다.
- 보고 제목의 시각은 역할마다 기준이 달라 서로 어긋나는 곳이 있다. 선후는 task 번호와 내용으로 판단했다.
- `webui/`는 **git이 추적한다**: 커밋 `249ba49`(이어서 `31cdcab`·`7cf1912`·`b12d342`, 2026-12-06~07)("webui: 프로젝트 허브 1차 구현 일괄 추가와 작업 중단·재개 기록")로 올라갔고, 그 커밋에는 `server-node-draft/`와 `design/` 생성 PNG도 포함됐다(HANDOFF 기록. 커밋 존재는 이번에 `git log`로 확인, 파일 구성은 확인 안 함). 이후 변경은 작업 트리에 있고 커밋은 master가 한다(D-64). 예전 보고·문서가 "git 미추적"이라 적은 곳은 커밋 전 기준이다. `webui/.gitignore`는 보정됐다(D-61). CHANGELOG는 여전히 git 이력이 아니라 팀 보고 기준이다.
- 이 문서의 갱신 책임: 새 문서를 `docs/`에 추가하거나 폴더 소유가 바뀌면 이 지도를 고친다(docs-pm).
