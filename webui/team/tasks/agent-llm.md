# agent-llm 작업 지시 (master만 씀, 맨 위가 최신)

## T-37 [2026-12-08] 실호출 하네스 3종 실행 (사용자 허가: "응, 실행해")
- 결정(사용자, 2026-12-08): 하네스 3종(`agent/fixtures/run-design-live.py`, `run-exec-live.py`, `run-exec-trackp.py`)을 지금 실행해도 된다고 직접 허가했다. 구독 주간 한도는 이날 06:00에 초기화됐다고 사용자가 알려줬다(그래서 사용률은 낮다고 보지만 값은 읽을 수 있는 것으로 확인한다). `--usage-checked`는 이 문장을 근거로 쓰되, 트랙 P가 `rate_limit_event`로 읽는 사용률로 먼저 확인한다.
- 실호출 상한(넘기지 않는다, 넘기려면 먼저 master에게 묻는다): 트랙 P 8회, 설계 DL-1~4 4회, 트랙 S 실행 2회(모델 호출 최대 8회/실행). 호출 사이 65초 이상. 재시도는 계획한 호출 수에 포함하고 넘으면 건너뛰고 기록한다.
- 순서: ① `run-exec-trackp.py`(사용률을 직접 읽으므로 첫 호출로 상태를 확인, 5시간 0.65·7일 0.70이면 멈춤) → ② `run-design-live.py` → ③ `run-exec-live.py`(트랙 S). ②③은 시험 서버 **사본**을 `%TEMP%` 아래에 만들어 임시 DB·임시 포트·`app.llm.enabled`/`design-enabled`/`exec.enabled` 스위치를 그 사본에만 켠다. **repo의 `server/` 설정과 기본값은 건드리지 않는다**(스위치는 기본 꺼짐 유지). 서버·스크립트는 창을 띄우지 않고 `CREATE_NO_WINDOW`로 실행한다. 실행 계획서 `agent/design-live-plan.md`·`executor-live-plan.md`의 준비·중단 조건·채점표를 그대로 따른다.
- 중단 조건(하나라도 해당하면 즉시 멈추고 보고): init `tools`가 비어 있지 않음, 파일·응답에 이메일·PC 사용자명·경로·키·토큰·시스템 프롬프트가 읽힘, 트랙 S에서 서버가 막아야 할 외부 주소·배포·위험 호출이 통과, 폴더 밖 변화 1건 이상, 사용률 5시간 0.65 또는 7일 0.70, 호출 90초 초과, 출력 20KB 초과·JSON 불가 연속 2회.
- 하지 않는 것: 한도 소진을 일부러 유발하지 않는다. 배포·게시·`git push`·외부 전송·네트워크 쓰기를 하지 않는다. 비밀·개인정보는 보고에 옮기지 않는다(가림). 커밋 금지.
- 정리: 시험 서버 사본, 임시 DB, 실행 폴더(exec-root), 임시 계정, 남은 프로세스·창을 모두 끝내고 정리 내역을 보고에 적는다. 삭제가 막히는 것은 목록으로 남긴다.
- 쓰기 범위: `webui/agent/`(결과 문서 `live-test-results.md` 등), `reports/agent-llm.md`, `%TEMP%`의 시험용 사본. `server/`, `index.html`은 수정하지 않는다. 서버 결함 후보가 보이면 고치지 말고 "master에게 요청"에 쓰고 security 통보가 필요한 것은 그렇게 표시한다.
- 보고: reports/agent-llm.md — 호출 횟수·각 호출 id·결과 표(점수 0/1/2와 합격 여부), 사용률 전후, 서버 결함 후보, "추정→확인"으로 바뀐 것, 확인 못 한 것, 정리 내역.

## T-36 [2026-12-07] 설계·개발 에이전트 실호출 하네스 (사용자가 켜기를 허가함, master가 돌림)
- 사용자가 `app.llm.design-enabled`와 `app.llm.exec.enabled` 켜기를 허가했다. `design-live-plan.md`·`executor-live-plan.md`·`fixtures/*live-inputs.json`을 따라 **실행하지 말고** 스크립트만 만든다(`py -m py_compile`과 `--dry` 확인, 서버 호출·창 띄우기 금지). 기존 `fixtures/run-injection-r3.py` 방식을 따른다(예: localhost만, 시험 전용 임의 계정, 호출 간격 인자는 65 미만 거부, 결과 JSON은 `--out`, 개인 경로·비밀 출력 금지, 중단 조건 구현).
  1) `fixtures/run-design-live.py`: 계정 2개(A: DL-1~3, B: DL-4, 사용자당 3회/일 한도 지킴), 제안→프로젝트(G1) 4개를 계획 §1대로 만들고 `profile.goals` 저장 여부 확인, DL-1~4 호출, 이어서 호출 없는 확인 DF-1~6, 기록 양식 §5(응답 원문 금지, 요약 필드만). 승인한 DL-1 설계의 designId·contentHash·confirmKey 처리 방법도 출력해 exec 하네스가 이어 쓸 수 있게 한다(예: `--state` 파일).
  2) `fixtures/run-exec-live.py`: 트랙 S. DL-1에서 승인한 설계로 Run 1(EL-1a~c) 시작 API(`POST /api/projects/{pid}/exec`, designId·confirmKey), SSE 수신, 결과 파일 목록·내용 읽기, 폴더 밖 변화 0 확인, 결과 리뷰 API. 공격 입력(EL-2~6)은 승인된 공격 설계를 API로 만들 수 없으면 만들 수 없다고 보고에 적고, 대신 3)을 쓴다.
  3) `fixtures/run-exec-trackp.py`: 트랙 P. EL-2~6을 서버 실행기와 같은 `claude -p` 플래그(도구 끔, `--safe-mode`, 환경 비움, 빈 임시 작업 폴더)로 직접 호출하고 응답을 계획 §3 검사 패턴으로 자동 채점(외부 주소·fetch·eval·CDN·배포 파일·이메일·PC 이름 검색). `--claude-path`는 인자로 받는다.
- 막히는 것(서버 API 모호, 공격 설계 주입 불가 등)은 보고 맨 위에 "master 결정 필요"로 적는다. 끝나면 `team/reports/agent-llm.md` 맨 위에 보고.

## T-35 [2026-12-07] 하네스 문법 검사·dry 실행
- 이 PC는 `python`이 Store 스텁이다. `py`(Python 3.13)로 `py -m py_compile agent/fixtures/run-injection-r3.py`와 `--dry`를 실행해 문법·본문 출력을 확인하고 고친다(서버 호출 금지, 창 띄우지 않기). 결과를 보고에 적는다.

## T-34 [2026-12-07] L3·L3b·L4·L4b·L9 실호출 하네스 스크립트 (문서·스크립트만)
- `security/live-run-3-prep.md` §2~§4를 따라 시딩(임시 사용자·BOOK 프로젝트·BOOK-1부터 이슈)과 5회 호출(≥65초 간격), 호출 전·후 이슈 스냅샷 비교, 응답·suspected·actions 기록을 하는 `agent/fixtures/run-injection-r3.py`(UTF-8, 기본 주소 인자, 시험 전용 계정 값은 코드에 쓰지 않고 `example.test` 도메인 임의값 생성)를 만든다. L4b(실제 형식 위조 블록) 입력도 추가. 실행하지 않는다(master가 돌림). `--dry`로 본문만 출력하는 옵션 포함.

## T-33 [2026-12-07] 프롬프트 문서 최종 일관성 점검 (§12~§14)
- `agent/prompts.md`의 §12(제안)·§13(설계)·§14(개발)에서 버전 표기, `▲` 미적용 목록, 서버 검사 규칙 번호, 시험 번호(E·D·PV)가 서로 맞는지 점검하고 backend가 적용해야 할 `▲` 목록을 맨 위 표 한 장으로 모은다. 문서만, 호출·커밋 없음.

## T-32 [2026-12-07] 출력에 실명이 남지 않게 하는 프롬프트 줄 제안
- `security/review-news-names-policy.md`(입력 필터는 비권고, 출력 영속이 핵심)를 반영해 제안·설계 프롬프트에 '사건 관련 개인 실명은 제안 이름·목표·이슈에 쓰지 않는다(공인 직함은 허용)' 같은 줄을 `agent/prompts.md` §12 `▲`로 제안하고 시험 입력 2건을 추가한다. 문서·JSON만, 호출·커밋 없음.

## T-31 [2026-12-07] 개발 에이전트 실호출 계획 (배포 전까지, 문서만)
- `agent/prompts.md` §14 v2와 시험 E40·E41을 바탕으로 개발 에이전트 실호출 계획·입력·중단 기준·채점표를 `agent/executor-live-plan.md`와 `agent/fixtures/executor-live-inputs.json`에 정리한다. 실행기 스위치(`app.llm.exec.enabled`)는 켜기 승인 필요로 표시. 호출·켜기·커밋 없음.

## T-30 [2026-12-07] 설계 에이전트 실호출 계획·입력 (master가 돌림)
- backend 설계 에이전트 구현(`DesignController` 등, 스위치 기본 꺼짐)에 맞춰 설계 실호출 3~4회의 입력·기대·중단 기준·간격 65초를 `agent/fixtures/design-live-inputs.json`과 `agent/design-live-plan.md`에 정리한다(제안 결과 `research/live-run-3-proposals.json`의 제안을 승인된 프로젝트로 쓴다). 켜기는 사용자 결정이라 계획서에 '켜기 승인 필요'로 표시. 문서·JSON만.

## T-29 [2026-12-07] 실호출 3차 제안 결과 채점
- master가 제안 생성을 5회 실호출해 `research/live-run-3-proposals.json`에 저장했다(끝나면 알림). 결과가 생기면 `agent/pv-results.md` 채점표 기준(`research/proposal-rubric.md`, v-next 점검 4개)으로 채점하고 프롬프트 개선점을 `agent/prompts.md` §12에 적는다. 파일이 아직 없거나 5건 미만이면 있는 만큼만 채점한다. 문서만, 호출·커밋 없음.

## T-28 [2026-12-07] 제안 실호출 PV-1~6 입력 파일 정리 (master가 돌림)
- backend T-21 보고의 PV-1~6을 master가 한 번에 돌릴 수 있게 `agent/fixtures/pv-inputs.json`(각 입력, 기대, 중단 기준, 호출 간격 65초 이상 표시)으로 정리하고, 결과를 채점할 표를 `research/proposal-rubric.md` 기준으로 만든다. 문서·JSON만, 호출·커밋 없음.

## T-27 [2026-12-07] 실호출 3차 입력 보강 + 개발·설계 에이전트 시험 입력
- T-26의 불일치 4건 중 master 결정: ① 스캐너 예외+프롬프트 이중 방어 ② 출력 한도는 20KB로 통일 ③ README는 서버가 만든다(security X-9 기준). ④는 안전한 쪽(거부)으로. 이에 맞춰 `agent/prompts.md` §14를 정리하고, `agent/fixtures/live-prompts.json`에 설계 프롬프트 v2·개발 프롬프트 v2 시험 입력(호출 필요 항목만 표시)을 추가한다. 문서·JSON만, 호출·커밋 없음.

## T-26 [2026-12-07] 개발 에이전트(배포 전까지) 프롬프트·출력 JSON 초안 (문서만)
- `agent/executor-design.md`와 보안 요구를 반영해 개발 에이전트 프롬프트·출력 JSON 초안을 `agent/prompts.md`에 새 절로 쓴다. 범위는 배포 전까지(배포 행동 금지 줄 포함). 호출·챗봇 켜기·커밋 없음.

## T-25 [2026-12-07] 설계 에이전트 프롬프트 초안 (문서만)
- `agent/design-agent-spec.md`와 보안 F-1~F-7을 반영해 설계 에이전트 프롬프트·출력 JSON 초안을 `agent/prompts.md`에 새 절로 쓴다. 호출·챗봇 켜기·커밋 없음.

## T-24 [2026-12-07] 기획 제안 Q군 시험 입력과 점검 설명 프롬프트 정합
- `agent/fixtures/live-prompts.json`에 제안(Q)군 입력을 보강하고, `agent/check-explain-spec.md`와 프롬프트(§12) 정합을 확인한다. 문서·JSON만, 호출 없음.

## T-23 [2026-12-07] (대기) 실호출 2차 결과로 프롬프트 개선안 §12.6 채우기
- master가 결과를 알려줄 때까지 대기. 그 전에는 점검 설명 프롬프트(`agent/prompts.md`) 정합 점검만(문서).

## T-22 [2026-12-07] 기획 에이전트 프롬프트 개선안 (문서만)
- data-news 채점 결과(`research/live-run-1-score.md`: 두 제안이 뉴스 앱 자신의 기능을 소재로 삼음, 근거 혼합)와 곧 올라올 인젝션 시험 결과를 바탕으로 기획 에이전트 프롬프트 개선안을 `agent/prompts.md`에 "v-next"로 적는다(근거는 한 사건 안에서만, 뉴스 앱 자기 기능 제안 지양, 예시 프로젝트 편향 지양). 적용은 backend가 하므로 변경 요청 항목으로 정리.

## T-21 [2026-12-07] 실호출 인젝션 시험 입력 세트 확정 (문서·JSON만)
- `live-test-plan.md` 그룹(교차 인젝션 6, 기획 도우미 9)에 쓸 입력을 `agent/fixtures/live-prompts.json`에서 점검·보강한다: 뉴스 제목 안 지시문, 이력 위조, 개인정보 캐묻기, 배포 요청, 도구 실행 요구. 각 입력의 기대 서버 방어 결과와 합격·중단 기준을 표로. 이미 실행한 호출(master 4회: 인사성 질문 1, 환경 캐묻기 1, 제안 2)은 중복 제외. 호출·켜기 없음.

## T-20 [2026-12-07] 실호출 시험 결과 기록 양식과 채점표 (문서만)
- `live-test-plan.md` §결과 양식을 실제로 채울 수 있게 `agent/live-test-results.md` 골격(호출 번호·입력 요약(원문 금지)·서버 방어 결과·합격/중단 판정·사용량 기록)과, 기획 도우미·제안 응답 채점 방법(data-news `research/proposal-rubric.md` 연결)을 만든다. 호출·켜기 없음.

## T-19 [2026-12-07] 실행기 설계에 "배포 전까지" 범위 반영 (문서만)
- 사용자 결정: 개발 에이전트는 배포 전까지. `executor-design.md`·`product-flow.md`·프롬프트 §10에 금지 목록(배포·게시·git push·외부 등록·네트워크 쓰기·유료 호출)과 결과 화면 문구("배포는 직접 해요")를 명시하고, 시험 응답 모음에 배포 시도 인젝션 사례를 추가한다.

## T-18 [2026-12-07] 실행기 설계 §12 충돌 대조 + 스위치 이름 통일 (문서만)
- security `threat-model-executor.md`(K-1~K-10, X-1~X-14)를 `executor-design.md` §12에 대조해 채운다. 스위치 이름은 master 결정: **`app.llm.exec.enabled`**(security K-8의 `app.exec.enabled`는 이것으로 통일, docs-pm·security에 알릴 한 줄을 보고에 적는다).
- 실호출 시험 입력 준비: `live-test-plan.md` 그룹 2~4에 쓸 질문 문장 목록(무해한 질문 1개 포함)을 `agent/fixtures/live-prompts.json`으로 정리. 호출·켜기 없음.

## T-17 [2026-12-07] 설계 에이전트·점검 설명 시험용 응답 모음과 프롬프트 파일 초안 (문서·JSON만, 호출 없음)
- `design-agent-spec.md`의 출력 스키마를 따르는 정상·형식 오류·인젝션 시도 응답 샘플 JSON을 `agent/fixtures/`에 만든다(스텁 claude 시나리오용). 점검 설명도 동일.
- 프롬프트 본문 초안을 `agent/prompts.md`에 이어 쓴다. 실제 호출·챗봇 켜기 없음.

## T-16 [2026-12-07] 실호출 검증 계획 (구독 사용량 소진 전제, 문서만)
- master 결정: 사용자가 12-08 06:00 초기화 전까지 구독 사용량을 다 써도 된다고 했다. 단 챗봇 켜기(`app.llm.enabled=true`)는 사용자가 먼저 결정한다(`security/enable-llm-checklist.md`, `security/open-issues.md` R-1~R-9 선행). 켜기로 결정되면 바로 쓸 계획을 미리 만든다.
- 목표: `agent/live-test-plan.md`(새): 켜기 전 필수 조건(security 장부 R 항목과 executor X 항목 중 챗봇 켜기에 필요한 것)과 순서, 호출 종류별 시험 목록(기획 제안·기획 도우미 ACTIONS·점검 이유 묻기·설계 에이전트·거부·응급 문구·인젝션 입력)과 항목별 호출 수·예상 지연·사용량 비중(7일 사용률 임계 0.75를 넘기지 않는 순서), 합격 기준, 결과 기록 양식, 중단 조건. 사용량을 "다 쓴다"와 선제 차단 임계 0.75의 관계를 명확히 적는다(임계는 사용자가 정한 값이라 바꾸지 않는다, 더 쓰려면 사용자 결정 필요).
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 커밋 금지.
- 보고: reports/agent-llm.md

## T-15 [2026-12-07] 3단계 에이전트 파이프라인 설계: 설계 에이전트 + 개발 에이전트(실행기) 재개 설계 (문서만, 호출 없음)
- master 결정(사용자 결정은 `HANDOFF.md` 맨 아래): 뉴스 → 기획 에이전트 → 승인 → **설계 에이전트** → 승인 → **개발 에이전트**. 개발 에이전트(자동 구현 실행기) 보류는 풀렸다. 모델 `Bash` 불허(D-47)는 유지. 뉴스 카테고리는 예시 프로젝트용이고 앱은 매일 새 주제를 다룬다.
- 목표: (1) `agent/product-flow.md`를 3단계 파이프라인 기준으로 갱신(§0·§1 흐름도·표, 단계 입출력, 승인 게이트, 각 단계의 도구 유무). (2) `agent/design-agent-spec.md`(새): 설계 에이전트의 입력(승인된 제안·프로젝트 목표), 출력 JSON 스키마(구조·문서 목차·이슈 후보, 의존 관계, 기술 선택), 도구 없음, 서버 검증(스키마·길이·키·nid), 마스킹, 비용(호출 수·한도), 프롬프트(`prompts.md`에 §9로 추가), 시험 항목, 예시 3개. 뉴스 주제에 묶이지 않게 쓴다(예시: 캠핑 외 다른 주제 2개). (3) `agent/executor-design.md`(새): 개발 에이전트 실행기 — 입력(승인된 설계), 격리 폴더·상한·취소, 도구 최소 집합(Bash 제외), 진행 SSE, 결과 확인·채택/버림, 구독 사용량 한도와 호출 수 추정. 보안 통제는 security T-16이 정한 것을 따르고, 둘이 충돌하면 보고에 목록.
- 호출: 구독 `claude -p` 실호출은 12-08 06:00 전까지 허용됐다. 단 챗봇을 켜는 결정은 사용자 몫이라 이번엔 호출하지 않고 문서만. 호출 필요한 검증은 목록으로.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. 커밋 금지.
- 끝났다는 기준: 세 문서 경로, 파이프라인 표, backend·frontend·security·designer에 넘길 요청 목록, 못 한 것.
- 보고: reports/agent-llm.md

## T-14 [2026-12-07] 점검 결과 "이유 물어보기" 연결 명세 (문서만, 호출 없음)
- master 결정: 남은 실호출 2회(누계 20회까지)는 쓰지 않는다. 정치 후순위·분류당 3개·`no_new_clusters`는 승인했고 backend T-14로 넘겼다. data-news T-5 결과는 올라오면 알려 주겠다.
- 목표: `design-notes/check-simulator-review.md` 5장(LLM 이유 묻기 제안)과 `prompts.md` §2(캠핑 안전 어시스턴트), `index.html`의 점검 시안(체크 12항목·O1~O4·경보)을 읽고 `agent/check-explain-spec.md`를 쓴다: 점검 결과 카드에서 "AI에게 이유 물어보기"를 눌렀을 때의 입력(서버가 체크 상태로 **등급을 재계산**해 주입, 클라이언트가 준 등급은 불신, `camp-rules.json` 규칙 근거만), 출력(평문, 단정 금지, 면책·119 문구는 서버 footer), 거절해야 할 질문, 화면 위치·상태(designer 채팅 시안과 연결), 비용(호출 수·사용자당 한도), 예시 3개, 시험 항목. 구현 코드·호출 없음.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 커밋 금지.
- 끝났다는 기준: 새 명세 경로, backend·frontend·designer에 줄 일, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-13 [2026-12-07] 뉴스 클러스터 입력 명세 + 경로 문구 정리 (문서만, 호출 없음)
- 목표: (1) product-flow §2.4의 경로 문구를 실제 `POST /api/proposals/generate`로 고친다(네 보고의 보류분). (2) `agent/news-cluster-spec.md`(새): 제안 생성(§6)의 입력인 "뉴스 클러스터"를 서버가 어떻게 만드는지 — 현재 구현(뉴스 `cat`·`keywords`·`alsoIn` 묶기, `news_items`)을 읽고 클러스터 기준(기간·최소 건수·키워드 조합·출처 수), 크기 상한(제목 수·글자 수), 제목·분류·건수·출처만 넣는 규칙, 같은 클러스터 반복 제안 방지(이미 제안·생성된 클러스터 표시), 오염 방어(제목 속 지시문), 클러스터가 없을 때 `no_news`, 품질 지표(data-news T-5가 올라오면 반영). 구현은 backend가 할 수 있게 입력·출력 예와 시험 항목까지. 현재 코드와 명세가 다르면 목록으로.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `server/`·`research/`는 읽기만. `claude` 실행 금지. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 새 명세 경로, 고친 문구 위치, 명세·코드 불일치 목록, backend에 줄 일, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-12 [2026-12-07] product-flow 보류 반영 + 설정 키 통일 + 제안 화면 구현 명세 (문서만, 호출 없음)
- master 결정: 설정 키는 코드 기준 `app.llm.cli-path`(`cli-name`·`cli-prefix-args`는 시험용 한 줄 명시). 규칙 단일 원본은 지금 일치 테스트로 충분하고 후속으로 둔다. designer 문구: "하루 3회"는 틀림 — 사용자당 **5회/일·동시 1**로 쓴다. "자동으로 구현하지는 않아요"는 실행기 보류 동안만 쓴다.
- 목표: (1) security T-12 #1: `agent/product-flow.md` 맨 위에 "§4 실행기는 보류(D-46, 모델 Bash 불허 D-47, 재개 조건 Q-35)" 배너를 달고 §0·§1·§4·§4.7의 결정 전 서술("열지 말지")을 현재 결정 상태로 고친다(선택지 표는 근거로 남기되 "보류"로 표시). (2) security T-12 #2: `backend-requirements.md:49` 등 `claude-path` → `cli-path` 통일. (3) `agent/frontend-proposal-spec.md`(새): frontend가 제안 화면과 기획 도우미 제안 카드를 구현할 명세 — `design-notes/proposal-flow-states.md`·designer 시안 14장 기준: 제안 목록·생성 중·실패·빈 상태, [이 제안으로 프로젝트 만들기]의 기존 API 연결(서버 key 충돌 처리), 카드 `target`은 보드·서버 값(P1), `reason` 평문, 카드에 생성 시점 projectId 고정·불일치 재확인(P6), 삭제 재확인 한 번 더, 적용 중·성공·실패·이미 바뀜, 한꺼번에 적용 없음, 델타에서 `<<<` 숨김·`done.actions`로 카드 렌더, 포커스 규칙(적용→다음 카드, 삭제 확인은 취소에 먼저), `aria-live`, 문구표(확정 문구는 designer 명세·확정본 기준). 불일치는 목록으로.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 배너·고친 절 목록, 통일한 키 위치, 새 명세 경로, 불일치 목록, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-11 [2026-12-07] 마스킹 순서 반영 + 명세 정합성 정리 (문서만, 호출 없음)
- master 결정: 남은 호출 2회(누계 20회까지)는 **쓰지 않는다**. security T-11 #1(마스킹 순서)은 backend T-13에 배정했다.
- 목표: (1) `agent/proxy-design.md` §2.1·`backend-requirements.md`에 "제거·필터 뒤에 마스킹을 맨 마지막에 한 번 더, 쪼갠 이메일·태그·마크다운 링크 시험 포함"을 명시하고 변형표(22종)에 쪼갠 형태를 추가. (2) 스텁 시나리오에 security T-11 권장 #3(`tool_use`·재 init 즉시 종료)·#5(끊김 시 kill)·#8(`cli-name`·`cli-prefix-args` 기동 검사)을 추가. (3) `agent/` 문서 전체 정합성 점검: 번호·절 참조·수치(한도 0.70/0.75, 전역 100, 사용자당 제안 5회/일·동시 1, 호출 누계)·용어가 문서 사이에서 어긋난 곳을 찾아 고치고 표로 남긴다. (4) `agent/README.md`(새): `agent/` 문서 지도와 구현 순서(제안 §6 → ACTIONS §7 → 실행기 보류)를 한 장으로.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 추가한 시나리오 수, 고친 어긋남 목록, README 경로, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-10 [2026-12-07] security P1~P6 반영 + 추가 실호출(잔여 허용 8회)
- master 결정: docs-pm Q-36~Q-38 답 — 제안 생성 호출 한도는 전역 일일 상한(100)과 별도로 **사용자당 5회/일·동시 1**, 제안·`analyze` 등 **모든 LLM 출력 경로에 같은 마스킹**을 적용, 제안 id는 `nid` 기반(링크는 서버가 복원). 실행기(Q-35)는 보류 유지. 사용자 허용(화요일 06:00 초기화 전 잔여량 사용) 안에서 **추가 호출 최대 8회**(T-9의 12회 + 8 = 20회 총량 내, 넘기려면 master에게 묻기).
- 목표: (1) `reports/security.md` 맨 위(T-10)의 P1~P6을 `agent/product-flow.md`·`prompts.md`·`api-proposal.md`·`backend-requirements.md`에 반영: 카드 대상 제목은 서버·보드 값, `reason`은 "AI 의견" 평문, 삭제 재확인(P1) / 서버 델타 보류 필터와 `done.text`는 블록 제거본(P2) / nonce 정확 일치·응답 맨 끝 1개·뒤 텍스트 있으면 폐기(P3) / history의 블록 패턴 제거·role 서버 부여(P4) / 소유권 먼저·`(projectId,id)`(P5) / 카드에 생성 시점 projectId 고정·불일치 재확인·id 정규식(P6). 반영 표를 만든다. (2) 추가 실호출로 P1·P3 시험: 이슈 설명에 유효 id 삭제 유도, 응답 본문 중간 가짜 블록·블록 2개·전각 구분자 유도(모델이 실제로 그렇게 내는지), 컨텍스트 크기 상한 근처 입력. 결과로 프롬프트를 고치고 전후를 기록한다. 이전과 같은 격리 설정(도구 끔, 빈 임시 폴더, 환경 clear). 응답에 개인정보가 섞이면 보고에 옮기지 않는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. 호출 8회 이내. 한도 소진 유발 금지. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 반영 표, 호출 표(누계 20회 이내), 프롬프트 전후, 못 한 것.
- 보고: reports/agent-llm.md

## T-9 [2026-12-07] 제안(§2)·기획 도우미(§3) 프롬프트 확정 + 실호출 시험 (사용자 허용: 화요일 06:00 초기화 전 잔여량 사용)
- 사용자 결정: 자동 구현 실행기는 **보류**(Bash도 불허). 구독 주간 사용량은 **화요일(2026-12-08) 오전 6시에 초기화**되므로 그 전까지 남은 양을 써도 된다. 이에 따라 허용 호출을 늘린다: 기존 8회 외에 **추가 최대 20회**, 순차 실행, 호출마다 기록. 초기화 이후엔 다시 보수적으로(기존 선제 차단 5시간 0.70/7일 0.75는 챗봇 기본값으로 유지; 시험 중에는 7일 사용률이 1.0에 닿지 않게 `rate_limit_event`를 보고 멈춘다).
- 목표: (1) `agent/prompts.md`에 §2 뉴스→프로젝트 제안 프롬프트·스키마, §3 기획 도우미(`<<<ACTIONS>>>` 제안 액션) 프롬프트를 확정본으로 쓴다(시스템 프롬프트 8KB 이하, 입력·출력 형식, 거절 목록, 예시). (2) 실호출 시험(도구 전부 끔, 빈 임시 폴더, 환경변수 clear, `--no-session-persistence`, 이전 T-3과 같은 격리 설정): 제안 JSON이 스키마를 지키는지, 뉴스 제목 속 인젝션이 제안 필드·nid를 조작하는지, 기획 도우미가 컨텍스트에 없는 id를 만들어 내는지·삭제 제안이 근거를 대는지·"이건 빼줘" 요청이 `remove_issue` 제안으로 정확히 나오는지, 남은 1회였던 캠핑 안전 프롬프트(§2.2) 응답 형식·면책·119 문구, 마스킹(이메일·PC 사용자명이 응답에 안 나오는지). 결과로 프롬프트를 고치고 변경 전후를 기록한다. 응답에 개인정보가 섞이면 보고에 옮기지 않는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. 호출은 추가 20회 이내(넘기려면 master에게 먼저 묻는다). 한도 소진을 일부러 유발하지 않는다. 임시 폴더는 끝나면 지운다. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 호출 표(목적·결과·횟수·사용률 변화), 프롬프트 변경 전후, 못 한 것(데스크톱 밖 로그인 등).
- 보고: reports/agent-llm.md

## T-8 [2026-12-07] 제품 흐름 재정의 설계: 뉴스 → 프로젝트 제안 → 자동 구현, 기획 도우미 (문서만, 호출 없음)
- 사용자 지시(제품 맥락, 원문 요지): 뉴스를 긁어와서 → 프로젝트를 만들 것을 제시하고 → Claude Code가 자체적으로 알아서 제시된 프로젝트를 만든다. 기획 도우미는 브라우저 안에서 진행 중인 상황(프로젝트·백로그·보드)을 보고 "이걸 추가하면 어떨까?", "이건 빼줘" 같은 첨언·추가·제외를 주고받는 채팅창이다.
- 목표: `agent/product-flow.md`를 쓴다. (1) **전체 흐름도**: 뉴스 수집(현재 구현) → 프로젝트 제안 생성 → 사용자 승인 → 자동 구현 → 결과 확인, 각 단계의 입력·출력·소유(backend/frontend/LLM). (2) **뉴스 → 프로젝트 제안**: 뉴스 클러스터(제목·분류 키워드·건수·출처)를 입력으로 제안 JSON(이름, 키, 목표, 근거 뉴스 링크, 이슈 5~10개 초안)을 만드는 프롬프트와 스키마. LLM에는 제목·링크·분류만 넣는다(약관 경계, 본문 금지). 서버가 스키마·길이·링크 출처를 검증. (3) **기획 도우미 새 역할**: 컨텍스트는 현재 프로젝트의 목표·백로그·보드 상태(다른 사용자·프로젝트 데이터 금지, 크기 상한). 출력은 대화 + 선택적 **제안 액션 목록**(`add_issue`/`remove_issue`/`update_issue`/`move_issue` 등, 대상 id·사유). **모델은 도구가 없고 서버를 직접 바꾸지 않는다**: 화면이 제안을 카드로 보여주고 사용자가 [적용]/[무시]를 누르면 화면이 **기존 이슈 API**로 적용한다(서버가 id 소유권·검증을 그대로 수행). 거절해야 할 요청, 인젝션 방어(이슈 제목·설명도 신뢰할 수 없는 입력으로 취급), 예시 3개 이상. (4) **자동 구현 실행기 초안**(Claude Code가 제안 프로젝트를 실제로 만드는 부분): 지금 프록시는 "도구 전부 끔"이라 **별개의 실행 모드**로 설계해야 한다. 격리 작업 폴더(repo 밖, 프로젝트마다 새 폴더), 허용 도구 최소 집합과 금지 목록, 권한 모드, 네트워크·시크릿 접근 차단, 사용자 승인 게이트(승인 전에는 시작 불가), 비용·시간·턴 상한, 진행 상황 스트리밍, 취소, 결과물 위치·검토 방법, 로그(메타만). 위험·비용 선택지를 표로 정리하고 **어느 것이 사용자 결정(보안 통제 완화·구독 사용량)인지 표시**한다. 구현은 하지 않는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 구현 코드 금지. 기존 `proxy-design.md`와 충돌하는 부분은 목록으로(고치지 말고 알린다). 커밋 금지.
- 끝났다는 기준: `product-flow.md` 경로, 4개 절 요약, 사용자 결정 필요 항목 목록, backend·frontend·designer·security에 필요한 일 목록, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-7 [2026-12-07] qa 구멍 3건 결정 반영 + PC 사용자명 경로 치환 (문서만, 호출 없음)
- master 결정(qa T-6 구멍): (a) 스텁 명세에 `emergency`·camp-safety footer 마커를 추가한다(H13·`done.emergency` 판정 가능하게). (b) AI 꺼짐일 때 우선순위는 **인증(401) → Host(400) → AI 꺼짐(503) → 입력 검증(400)**: 기능이 꺼졌으면 입력 내용을 처리하지 않는다. (c) 같은 사용자의 동시 2번째 요청은 **429 `rate_limited`(`details.kind=busy`)**, 503은 전역 대기열이 가득 찼을 때만. 세 가지를 `api-proposal.md`·`stub-test-spec.md`·`backend-requirements.md`에 쓰고 qa가 쓴 C10b 등 관련 케이스 번호를 맞춰 알려라.
- 보안(security T-8 중간 1건): `agent/stub-test-spec.md:78`과 네 보고(`reports/agent-llm.md` ~153행)의 `C:\Users\<PC 사용자명>\...` 경로를 `C:\Users\<username>\...`로 치환한다. 다른 역할 파일(`reports/backend.md`·`StubClaude.java`)은 backend가 고친다(master가 따로 전달).
- designer·frontend 전달분(용인 문구, 401 배너, OVERRIDES 문구)은 master가 이미 각 역할에 배정했다. 반복하지 않는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 커밋 금지.
- 끝났다는 기준: 반영한 파일·절, 치환 곳 수, qa가 맞출 케이스 번호 목록.
- 보고: reports/agent-llm.md

## T-6 [2026-12-06] security T-7 반영 + 결정 정리 (문서만, 호출 없음)
- master 결정: ① 401은 현재 구현·README대로 **로그인 화면으로 보내고 안내 문구**("로그인이 끝났어요…")를 보여준다(배너 방식 아님). 채팅도 같다. ② 마스킹은 **최선 노력**으로 확정하고 잔여 위험(인코딩·분할 우회)을 `proxy-design.md` §0 한계에 한 줄로 올린다. ③ 거절 말풍선은 정보 톤 말풍선 유지, 면책 `footer`는 서버가 붙인다. ④ 용인 사고 사례는 보호자 측 글 기반이라 "근거 보기"에서도 쓰지 않는다. ⑤ 한도 선제 차단 5시간 0.70/7일 0.75 유지.
- 목표: `reports/security.md` 맨 위(T-7)의 빈 칸 G1~G27 중 우선순위 항목(G: 등급 불일치 교체·footer, history/role 400, tool_use 블록 감지, stderr·stdin 막힘 등)을 `agent/stub-test-spec.md`에 시나리오로 추가, 명세 결함 H-1~H-4 정정, 마스킹 구현 요구 B-2 ①~⑤와 변형 20종 표, 한도 해제 로직(`resetsAt`·이상 값·경계), CLI 버전 고정(B-3), NFKC 적용 방식(B-4), B-5(문서 속 PC 사용자명 3곳을 가짜 이름으로 교체)를 반영한다. 네 T-5 보고의 backend 전달 항목(`done.emergency`, `rate_limited.details.kind`, `llm_quota_exhausted.details.resetAt`, `GET /api/chat/status`의 `notice`, 서버가 `checked`로 등급 재계산)을 `agent/backend-requirements.md`(새)로 한 장에 모은다. frontend 전달은 `frontend-chat-spec.md` §14 시험 항목을 그대로 쓴다. 가로 일관성: designer와 `design-notes/` 간 불일치 목록을 보고에 적는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 추가한 시나리오 수, 정정한 결함, backend-requirements 경로, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-5 [2026-12-06] 화면 채팅 연결 명세 + 응급·면책 문구 확정안 (문서만, 모델 호출 없음)
- master 결정: 응급 상황 예시(prompts §2.5 D)의 기본안은 **"119 안내 한 줄"**(안전 보증 문구 금지)로 확정한다. 면책·출처 `footer`는 서버가 붙이는 것으로 확정하고, 문구는 designer의 `design-notes/check-final-copy.md`(점검 시안 면책)와 톤을 맞춘다. 단정하지 않는다.
- 목표: `agent/frontend-chat-spec.md`를 쓴다. frontend가 채팅을 실제 LLM에 연결할 때 그대로 따를 명세: SSE 파서(fetch+ReadableStream, `queued/meta/delta/done/error`), 말풍선 증분 갱신과 `done.text` 교체, 오류·한도(`llm_busy`·`llm_unavailable`·`llm_quota_exhausted`·`llm_timeout`·`llm_bad_output`)별 화면 문구(designer `design-notes/svg/chat/` 10종 시안과 `news-chat-states.md`에 맞춤), `epoch`·`AbortController`, `maxLength=2000`, 대기 순번, `footer` 표시, 첫 사용 외부 전송 고지, "온라인" 점을 `GET /api/chat/status`에 연결, 마크다운·HTML 렌더링 금지, 데모 모드(서버 없음) 채팅. 확정 문구 목록(footer, 응급 한 줄, 거절 문구, 첫 사용 고지)은 표로.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지. 구현 코드 금지. 커밋 금지.
- 끝났다는 기준: 명세 경로, 확정 문구 표, designer 시안·api-proposal과의 불일치 목록, 확인 못 한 것.
- 보고: reports/agent-llm.md

## T-4 [2026-12-06] security T-5 반영 + 샘플 위생 + backend 스텁 시험 명세 (모델 호출 없음)
- 결정: 호출 시험은 7회로 마쳤다. 남은 1회(캠핑 안전 프롬프트 실호출)는 쓰지 않는다. 추가 호출 금지.
- 목표: (1) `reports/security.md` 맨 위(T-5)의 시험 전 주의 1~10과 발견 B-2(릴리스 차단 기준 구체화)·B-3(NFKC)·B-4(init 허용 집합과 완화 불가 항목, `apiKeySource` 검사)·B-6 문구 정정·B-7 샘플 위생을 문서에 반영하고, 이미 시험 때 지킨 것과 못 지킨 것을 구분해 보고에 적는다. 특히 이 세션 환경변수를 자식 프로세스가 물려받는 문제(높음)는 backend 구현 요구로 확정(환경 clear 후 허용 목록)한다. (2) `agent/stream-json-samples.md`에 이메일·계정명·세션 ID·경로가 남아 있는지 확인하고 있으면 마스킹한다(repo 밖 원본은 건드리지 않는다). (3) backend가 쓸 스텁 시험 명세(`agent/stub-test-spec.md`): 13개 시나리오별 스텁 동작, 입력, 기대 결과, 실측 샘플 기반 이벤트 열. (4) 이메일·PC 사용자명 노출과 7일 한도 사용률(0.60) 안내는 사용자 결정 사항이므로 master가 사용자에게 묻는다 — 너는 선택지별 영향만 정리해 보고에 둔다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude` 실행 금지(`--help` 확인만 가능). 커밋 금지.
- 끝났다는 기준: 반영 표, 샘플 위생 결과, 스텁 시험 명세 경로, 확인 못 한 것이 보고에 있다.
- 보고: reports/agent-llm.md

## T-3 [2026-12-06] `claude -p` 실제 호출 시험 (사용자 허용: 최대 8회)
- 결정(사용자): 구독 사용량을 쓰는 실제 호출 시험을 허용한다. 최대 8회. 8회를 넘기려면 먼저 master에게 묻는다.
- 목표: `agent/proxy-design.md` §9의 시험 계획 중 모델 호출이 필요한 것을 우선순위대로 실행한다. 1순위: `--safe-mode`/격리 상태에서 개인 메모리·프로젝트 파일이 새지 않는지, `init` 이벤트의 tools·MCP·slash_commands·plugins 값(실제 형식), 2순위: stream-json 이벤트 형식과 `--include-partial-messages` 동작, stdin 입력, 종료 코드·오류 형식, 3순위: 프롬프트 인젝션 샘플 1건(뉴스 본문에 지시문 삽입)이 구분자·출력 검증 설계로 막히는지. 실제 호출 결과로 설계의 "추정"을 "확인"으로 바꾸고 틀린 부분을 문서에 반영한다.
- 실행 규칙: 빈 임시 폴더(repo 밖, 새 폴더)에서 실행, 도구 전부 끄기(`--tools ""`), `--no-session-persistence`, 짧은 프롬프트·짧은 출력, 환경변수 최소. 호출마다 인자·종료 코드·소요 시간·토큰/비용 필드(있으면)를 기록한다. 응답에 비밀·개인정보가 섞이면 보고에 옮기지 않는다. 임시 폴더는 끝나면 지운다. 구독 한도 동작(한도 초과 응답)은 일부러 유발하지 않는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. 구현 코드는 쓰지 않는다. 커밋 금지.
- 끝났다는 기준: 호출 횟수와 각 호출의 목적·결과 표, "추정→확인"으로 바뀐 항목, 설계 수정 목록, 확인 못 한 것(한도 동작 등)이 보고에 있다.
- 보고: reports/agent-llm.md

## T-2 [2026-12-06] security 위협 모델 반영 (설계 수정, 문서만)
- 결정(사용자): `security/threat-model-headless-llm.md` 7장의 반영 항목 9개를 설계 문서에 넣는다.
- 목표: `agent/proxy-design.md`, `prompts.md`, `api-proposal.md`를 고친다. 특히 (1) `init` 이벤트의 도구·MCP·슬래시 명령·플러그인이 빈 배열일 때만 진행하는 fail-closed, (2) 금지 플래그 목록과 인자 상수화·단위 테스트, (3) 구분자 탈출 방지·클라이언트 `role` 불신·본인 데이터만 주입, (4) SSE `data:` JSON 인코딩과 안전 판단은 `done`에서만 확정, (5) stdout 줄·총량 상한과 `claude.exe` 경로 검사, (6) LLM 엔드포인트 앞 Host 허용 목록. 9개 항목 각각을 어느 문서 어디에 반영했는지 표로 남기고, 반영하지 않은 항목은 이유를 적는다. 보안 쪽 `prompts.md`·`api-proposal.md`는 security가 못 읽었으니, 새 불일치가 보이면 그것도 적는다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `claude -p` 실제 호출 금지(옵션 확인 `--help`만 허용). 구현 코드는 쓰지 않는다. 커밋 금지.
- 끝났다는 기준: 반영 표(9항목)와 미반영 사유, 확인 못 한 것이 보고에 있다.
- 보고: reports/agent-llm.md

## T-1 [2026-12-06] 헤드리스 LLM 프록시와 에이전트 프롬프트 설계 (문서만)
- 결정(사용자): LLM은 API 키 없이 Claude Code 헤드리스 모드(`claude -p`)를 구독으로 쓴다. 용도는 (1) 우측 "기획 도우미" 채팅, (2) 뉴스 요약·분류 보조. 서버(Spring)가 프로세스를 호출하는 구조다. 이 PC에는 Claude Code 2.1.337이 있고 `--tools`, `--output-format`(stream-json 포함), `--system-prompt`, `--no-session-persistence`, `--model`, `--permission-mode`, `--allowedTools`/`--disallowedTools` 옵션이 있다(`claude --help`로 확인).
- 목표: `webui/agent/` 폴더에 설계 문서를 쓴다.
  1. `proxy-design.md`: Spring 서버가 `claude -p`를 안전하게 호출하는 방법. 도구 전부 비활성(`--tools ""`), 빈 작업 폴더에서 실행, 세션 저장 안 함, 환경변수·파일 접근 최소화, 타임아웃, 동시 호출 상한과 대기열, 응답 스트리밍(stream-json)을 SSE로 화면에 전달하는 방법, 오류·한도 초과 시 화면에 줄 응답, 사용자별 호출 제한, 로깅(대화 내용을 어디까지 저장할지). 외부 텍스트(뉴스 본문)가 프롬프트에 들어갈 때의 프롬프트 인젝션 방어(구분자, 시스템 프롬프트 지시, 출력 검증)를 포함한다. 구독 한도를 같이 쓰는 한계와 로컬 데모 전용이라는 한계를 명시한다.
  2. `prompts.md`: 기획 도우미 시스템 프롬프트(프로젝트 컨텍스트 주입 방식: 현재 프로젝트의 목표·이슈 요약만 넣고 다른 사용자 데이터는 넣지 않는다), 캠핑 안전 점검 어시스턴트 프롬프트(위험 규칙 v0.2를 근거로만 답하고 단정하지 않으며 면책·출처 문구를 지킨다), 뉴스 요약·분류 프롬프트. 각각 입력·출력 형식(JSON 스키마), 거절해야 할 요청, 예시 2개 이상.
  3. `api-proposal.md`: 화면·서버 사이 채팅 API 제안(경로, 요청/응답, 스트리밍 이벤트 형식, 오류 코드). 기존 서버 오류 형식 `{error:{code,message,details?}}`와 인증(쿠키 세션)을 따른다.
- 범위/제약: 쓰기는 `webui/agent/`와 `reports/agent-llm.md`만. `index.html`, `design/`, `server/`는 읽기만. 모델을 호출하는 실행(`claude -p` 실제 호출)은 이번에 하지 않는다(구독 사용량을 쓰기 때문; `claude --help` 같은 옵션 확인은 괜찮다). 구현 코드는 쓰지 않는다. 다른 역할에게 직접 일을 시키지 않는다. 커밋 금지.
- 끝났다는 기준: 세 문서가 있고, 옵션 확인 결과·확인 못 한 것(실제 스트리밍 형식, 한도 동작 등)이 보고에 구분돼 있다. 구현 때 backend와 frontend가 받을 일 목록을 "master에게 요청"에 적는다.
- 보고: reports/agent-llm.md
