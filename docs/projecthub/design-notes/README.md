# design-notes 지도 (T-35, 최신: 시안 124쌍)

시안(SVG+PNG)과 그 명세 문서 모음. 앱 코드가 아니라 화면 설계 기록이다. 시안은 전부 `svg/build_states.py`가 만든다(`py build_states.py`, PNG 포함 약 3분. `--no-png`는 SVG·manifest만).

## 문서

| 문서 | 내용 | 시안 폴더 |
|---|---|---|
| `news-chat-states.md` | 뉴스 자동 수집·LLM 채팅 화면 상태 명세(T-4~T-6) | `svg/news/`(10) · `svg/chat/`(24) · `svg/banner/`(5) |
| `check-simulator-review.md` | 점검 시안 디자인 검토(T-5) | `svg/check/`(9) |
| `check-final-copy.md` | 점검 시안 확정 문구(T-7) | `svg/check/` |
| `proposal-flow-states.md` | 뉴스→프로젝트 제안 흐름, 제안 액션 카드(T-10~T-12, T-19 단계 표시줄) | `svg/proposal/`(26: 화면 21 + `chat-*` 5) |
| `pipeline-stage-states.md` | 설계·개발 단계 화면, 키보드·포커스(3-1), 글자색 대비(3-2)(T-13·T-15) | `svg/pipeline/`(34: `d01~d17`, `v01~v17`) |
| `check-explain-impl-review.md` | 점검 설명 화면 시안 대 실제 구현 대조(T-24) | `check/08·09`, `chat/20~24` |
| `design-agent-states.md` | 설계 에이전트 명세 대 설계 화면 정합 점검(T-22) | `pipeline/d01~d17` |
| `dev-agent-states.md` | 개발 에이전트(실행기) 명세 대 개발 화면 정합 점검(T-23) | `pipeline/v01~v17` |
| `admin-docs-states.md` | 관리자 모드 상시 배너, 문서 탭(T-14) | `svg/admin/`(5) · `svg/docs/`(3) |
| `ai-status-states.md` | AI 꺼짐·한도·오류 상태 한 장 표(T-18) | `chat/18·19`, `proposal/18~20`, `pipeline/d09·v13` |
| `check-explain-states.md` | 점검 설명("이 판정에 대해 물어보기") 화면 점검·보완(T-21) | `check/08·09`, `chat/20~24` |
| `review-live-vs-mock.md` | 실제 화면 대 시안 차이 13건과 분류(T-16·T-17) | — |
| `a11y-check.md` | 접근성 점검: 글자·비글자 대비, 확대 구조 요구, Tab 순서 표(T-26) | 전체 |
| `proposal-live-edge-cases.md` | 실호출 3차 제안 응답으로 본 제안 카드 경계 사례, 키 PRJ 겹침(T-27) | `proposal/21` |
| `index-check.md` | 시안 인덱스 최종 점검 표: 폴더별 번호 범위·쌍 수·크기·설명(T-29) | 전체 |
| `guide-illustrations.md` | 사용자 가이드(`docs/user-guide.md`) 절별 삽화 대응표: 절 번호·시안 PNG 경로·대체 문구, 가이드의 낡은 문장 목록(T-30) | 전체 |

## 시안 규칙

- 한 시안 = `svg/<폴더>/<이름>.svg` + 같은 이름 `.png`. `svg/manifest.json`(`svg, png, w, h, desc`)과 `svg/README.md` 표가 목록이다.
- **일치 규칙**: manifest = svg 파일 = png 파일 = `svg/README.md` 표 행(지금 124). 시안을 더하면 생성기 목록에 넣고 다시 생성해 네 곳을 맞춘다. PNG 크기는 manifest의 w×h와 같다.
- 생성기: `build_states.py`(본체) → `pipeline_states.py`(설계·개발) → `admin_states.py`(관리자·문서) → `ai_status_states.py`(AI 상태) → `check_ask_states.py`(점검 설명) → `design_agent_states.py`(설계 보완) → `dev_agent_states.py`(개발 보완) → `live_proposal_states.py`(실응답 경계 사례). 뒤의 것이 앞의 목록에 시안을 덧붙인다. `design/`은 읽기만 한다(`design/build.py`의 도구를 불러 쓴다).
- 공통 문구(바꿀 때는 모든 시안과 문서를 함께): 보드 열 `할 일 / 진행 중 / 완료`, 배포 `배포는 직접 해요. 개발 에이전트는 배포 전까지만 도와요.`, 시작 확인 ④ `배포·게시·push는 하지 않아요.`, 제안 완료 `다음은 설계 만들기예요.`
- 단계 표시줄(뉴스·제안·설계·개발)은 제안 화면 21장과 설계·개발 34장 모두에 있다. 로그인 만료·관리자·문서·채팅 패널·배너는 해당 없음.
- 색만으로 상태를 구분하지 않는다(기호·글자 병기). 안전한 동작이 기본 포커스(취소·계속하기).

## 최종 점검(T-20) 결과

- 시안 SVG 전체에서 낡은 문구(`진행 전`, `자동으로 구현`) 0건, `chat/07` 설명의 `30초` 정정됨.
- 설계·개발과 제안 화면 모두 단계 표시줄 포함(검색 확인, T-29 재확인: 34/34·21/21). 배포 문구는 `v06·v08·v12` 한 문장, `v01` ④ 한 문장으로 통일.
- 문서 숫자 정정: 제안 22장→25장, A6 상태를 완료로, 대비 표의 "89장"은 T-15 당시라고 표기.
- 남은 열린 질문은 각 문서와 `team/reports/designer.md`: 119 한 줄(T-12), `[가정]` 값(T-13), 관리자 배너 범위·끄는 방법 링크(T-14), 설계 일일 한도·전체 상한 문구(T-18).
