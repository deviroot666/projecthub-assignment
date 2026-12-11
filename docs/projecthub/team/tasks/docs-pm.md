# docs-pm 작업 지시 (master만 씀, 맨 위가 최신)

## T-52 [2026-12-08] 시험 수 255개와 T-44 반영 (루프 자동 지시)
- `reports/qa.md` 맨 위 T-23과 `reports/backend.md` 맨 위 T-44를 읽고 맞춘다: 서버 시험 **255개 전부 통과·skip 0**(원본 위치·`index.html` 포함 사본 기준), 화면·API 시험 PASS 221/FAIL 0/ERROR 0. `roadmap.md`·`done-definition.md`·`api-reference.md`·`enable-chatbot-guide.md`·`docs/README.md` 등에서 251·250개 같은 이전 수치를 255로 바꾼다. CHANGELOG에 backend T-44(서버 로그 한글 깨짐: `MaskingPrintStream` 문자셋 수정)와 security T-50(새 낮음 3건 LM-1·LM-2·NR-1, 열린 항목 60건)을 한 절로 넣고, roadmap의 보안 열린 항목 수도 60으로 맞춘다. qa가 "실제 서버 로그 파일의 한글은 직접 보지 않았다"고 적은 한계는 그대로 옮긴다.
- 이미 맞으면 그대로 둔다. 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.

## T-51 [2026-12-08] roadmap.md·done-definition.md를 현재 기준으로 새로 정리 (사용자 승인: "roadmap 새로 정리")
- 두 문서는 12/06~12/07 기준이라 낡았다. 최신 근거(`team/reports/*.md` 각 맨 위·최근 항목, `docs/CHANGELOG.md`·`decisions.md`(D-76까지), `security/open-issues.md`, `qa/summary-latest.md`)를 읽고 현재 기준으로 새로 쓴다. 한 장으로 "지금 어디까지 됐고 무엇이 남았나"를 볼 수 있게 한다.
- 담을 것: (1) 단계 1~4(API 연결·뉴스·LLM 채팅·제품 흐름)별 구현·검증 현황과 최신 시험 수(서버 251개 전부 통과·skip 0은 원본 위치 기준, 화면·API 시험 PASS 221/FAIL 0). 임시 사본 기준 수치와 원본 위치 기준 수치를 섞지 않는다. (2) 아직 한 번도 하지 않은 것: 설계·개발 에이전트 실호출 검증(agent-llm 하네스는 사용자 직접 허가 대기). (3) 사용자 결정 대기: 챗봇 정식 켜기(4가지 확인), 미리보기 스위치 U-20, 히터 규칙(보류), 뉴스 규칙 유지, 커밋. (4) 보안 열린 항목(장부 최신 수)과 "외부 공개·실서비스 전 필수" 항목(S-09·S-11 등). (5) 로컬 데모를 넘어설 때 필요한 일(인증·HTTPS, 반응형 — 지금은 최소 폭 1100px 안내뿐)은 "시작 안 함"으로 구분. (6) 일정: 확인된 날짜는 스프린트 12/02–12/16과 설계 리뷰 12/16뿐이고 개별 마감·소요 시간은 없다고 적는다(날짜를 지어내지 않는다).
- 근거를 읽지 못했거나 직접 확인하지 못한 값은 "미확인"으로 적는다. 오래된 문장은 지우되 변경 이력은 `CHANGELOG.md`에 한 줄 남긴다. 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.
- 보고: reports/docs-pm.md — 새로 쓴 문서, 못 확인한 값 목록.

## T-50 [2026-12-08] CHANGELOG에 backend T-43(해외 지명 규칙 좁힘)과 시험 수 반영 (루프 자동 지시)
- `reports/backend.md` 맨 위 T-43을 읽고 CHANGELOG에 넣는다: V3.4 해외 지명 제외 규칙을 좁힌 정규식으로 교체(합성 국내 9건 제외 안 됨, 해외 호우 7건 계속 제외, 버전은 V3.4 유지), 시험 251개 전부 통과·skip 0(원본 위치 기준). 시험 수가 적힌 다른 문서(`api-reference.md`·`done-definition.md`·`enable-chatbot-guide.md` 등)도 251개에 맞추고, "skip 2건은 `node` 없음" 같은 틀린 설명이 있으면 backend T-42 보고대로 바로잡는다(임시 사본엔 `index.html`이 없어 규칙 동기화 시험이 건너뛰기였던 것). 이미 맞으면 그대로 둔다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.

## T-49 [2026-12-08] CHANGELOG에 backend T-41(가드 확장·V3.4) 반영 (루프 자동 지시)
- `reports/backend.md` 맨 위 T-41과 `reports/data-news.md` 맨 위 T-34를 읽고 CHANGELOG에 한 항목으로 넣는다: 정형 제목 가드(목록형·지역 예보형), 분류 규칙 V3.4(해외 지명 일반화·`수위 상승`+`대피`), 시험 수(249개 중 247 통과·2 skip), 한계(V3.4 효과는 독립 표본 미확인, 해외 지명 규칙이 합성 국내 제목 일부를 잘못 제외할 수 있음 — 실제 표본 2,003개에서는 0건). 시험 수가 적힌 다른 문서(`api-reference.md`·`enable-chatbot-guide.md`)도 맞춘다. 이미 있으면 그대로 둔다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.

## T-48 [2026-12-08] 문서 반영: JDK 17 요구, 뉴스 V3.3·가드, 로그 마스킹, 채팅 IH-7 (루프 자동 지시)
- `docs/`에서 다음을 확인해 빠진 것만 반영한다: (1) 서버 실행에 JDK 17이 필요하다는 안내(이 PC엔 17·21 둘 다 설치됨, `build.gradle` Java 17 툴체인) — README·user-guide의 준비물 부분. (2) CHANGELOG에 backend T-38(뉴스 V3.3·특보 가드)·T-39(로그 마스킹)·frontend T-37(기획 도우미 채팅은 의심 표현을 막지 않아 안내 대상 아님) 반영. 근거는 `team/reports/` 각 보고 맨 위. 이미 있으면 그대로 둔다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지. 보고에 고친 위치를 적는다.

## T-47 [2026-12-08] 6-4 제외 안내 문장과 d14 시안 대조
- designer T-34가 끝났다(`reports/designer.md` 맨 위: `pipeline/d14` 제외 안내에 앱의 이유·해결 한 줄을 같은 문구로 반영, d17은 앱에 그 줄이 없어 그대로). 사용자 가이드 6-4의 제외 안내 문장·삽화 alt가 앱(`index.html` 2490 근처)과 `design-notes/guide-illustrations.md`의 d14 행과 일치하는지 대조하고 어긋나면 앱 기준으로 고친다. 일치하면 일치한다고 적는다. 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.
- 보고: reports/docs-pm.md (한 건이라 짧게)

## T-46 [2026-12-08] 가이드 6-4에 미리보기 시안 삽입 (사용자 승인)
- designer T-33이 렌더링 미리보기 시안 7장(`pipeline/v18~v24`, PNG)을 만들고 `design-notes/guide-illustrations.md`에 7행을 추가했다(`reports/designer.md` 맨 위). 이 PNG를 `docs/user-guide.md` 6-4 미리보기 항목의 알맞은 단계에 넣고 대체 문구(alt)는 대응표의 문구를 쓴다. 이미지 경로는 존재하는지 확인한다. 앱에 없는 상태(불러오기 실패·시간 초과)는 설명하지 않는다. 가이드 본문 설명과 시안이 서로 다른 문구를 쓰면 앱(`index.html`) 기준으로 맞춘다.
- 같이: designer T-34가 진행 중이라 d14·d17 시안 PNG가 곧 바뀐다. 이번에는 d14·d17 삽화는 건드리지 않는다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.
- 보고: reports/docs-pm.md

## T-45 [2026-12-08] 수용 결정 기록 + 낡은 문장·스위치 이름 재확인 (사용자 승인)
- (1) 사용자 결정 기록: 2026-12-08 사용자가 `security/accepted-risks-decision.md`의 수용 17개 중 LR-1·IH-7(고침)을 뺀 **15개를 security 권고대로 일괄 수용**하기로 결정했다. 단 S-09(쿠키 `Secure`·https)와 S-11(비밀번호 규칙)과 표에서 "공개 전 필수"로 적힌 항목은 **"외부 공개·실서비스 전 필수"로 기록**한다(수용은 로컬 데모 전용 조건). `docs/decisions.md`에 새 결정 id로 한 건 추가하고(항목 id 15개 나열, 조건 명시), 사용자 결정 표에 반영한다. `security/` 문서는 건드리지 않는다(security가 나중에 장부에 반영한다). 개인 경로·이메일 금지.
- (2) `docs/user-guide.md` 294행 근처 '(예정인) 설계·개발 단계'를 앱·서버 현재 상태 기준으로 고친다. 미리보기 스위치 이름 `app.llm.exec.preview`는 `server/`의 설정·코드(`application.properties`, `@Value`·`ConfigurationProperties`)를 직접 읽어 실제 이름과 일치하는지 확인하고 `docs/` 전체에서 어긋난 곳을 고친다. `APP_LLM_*` 환경변수가 서버에 전달되는 규칙(이름 변환)도 코드 기준으로 `docs/enable-chatbot-guide.md`에 맞는지 확인한다. 확인 못 하면 못 했다고 적는다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 서버 실행·스위치 변경 없음. 커밋 금지.
- 보고: reports/docs-pm.md

## T-44 [2026-12-08] 사용자 가이드 본문 정정 (designer T-31 항목 1~8)
- `reports/designer.md` 맨 위(T-31)의 "가이드 본문 (docs-pm)" 8건을 `docs/user-guide.md`에 반영한다: 1(거제 언급 낡음), 2(알려진 빈틈 2개는 이미 반영됨), 3(설계·개발 화면은 서버 연결됨), 4(제외 안내는 앱에 있음, 문구는 앱 기준으로), 5(267과 297의 한도 모순 정리, 앱 `PIPE_DAILY=3` 기준), 6('서버가 씀' 표시는 앱에 없음), 7(6-4에 렌더링 미리보기 항목 추가: 평문 기본, [열기] 뒤 sandbox iframe, 위험 경고가 있으면 두 번째 확인, 서버 스위치로 꺼짐), 8(뉴스 새로고침 한도 문구는 실제 앱 문구를 `index.html`에서 확인해서 쓰고, 못 찾으면 가이드에서 해당 문장을 빼거나 "표시 문구는 달라질 수 있어요"로 바꾼다). 문구는 `index.html`을 직접 읽어서 앱 기준으로 쓴다.
- `design-notes/guide-illustrations.md` 비고·낡은 문장 목록(§3)은 designer 소관이라 건드리지 않는다. 쓰기는 `docs/`와 `reports/docs-pm.md`만. 커밋 금지.
- 보고: reports/docs-pm.md — 8건 항목별 고침/못 고침과 근거.

## T-43 [2026-12-08] 챗봇 켜기 전 확인 4개 안내문 (사용자 승인)
- security T-45가 "조건부로 켜도 됨, 켜기 직전 사용자만 할 수 있는 확인 4개가 남음"이라고 판정했다(`security/enable-llm-checklist.md`, `reports/security.md` 맨 위). 그 4개(전체 시험 통과, 구독 사용률, `mask-literals`, `cli-path`·`work-dir`)를 비개발자도 따라 할 수 있게 `docs/enable-chatbot-guide.md`에 정리한다: 각 확인이 왜 필요한지, 어디서 어떻게 보는지(PowerShell 명령은 한 줄씩 코드블록), 통과 기준, 실패하면 어떻게 하는지, 켜는 스위치 이름과 순서, 켠 뒤 확인할 것, 끄는 방법. 관리자 모드와 챗봇을 함께 켜지 않는 권고도 넣는다. 확인하지 못한 값(사용자 PC 경로 등)은 빈칸으로 두고 "여기에 본인 값"이라고 적는다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 스위치를 켜거나 서버를 실행하지 않는다. 개인 경로·이메일은 쓰지 않는다. 커밋 금지. 반영 대기 중인 qa T-19, data-news T-31 보고가 올라와 있으면 같이 반영한다.
- 보고: reports/docs-pm.md

## T-42 [2026-12-08] 밀린 보고 반영
- 아직 `docs/`에 반영 안 된 보고를 반영한다: backend T-35(미리보기 서버, 테스트 225 통과·2 skip), security T-44(미리보기 구현 점검), frontend T-32(미리보기 계약 4곳). 그 뒤 올라오는 보고(backend T-36, qa T-19, frontend T-33 등)도 있으면 같이 넣는다. `docs/done-definition.md`의 남은 일 개수와 상태, `docs/decisions.md`, CHANGELOG, roadmap에서 어긋난 곳을 고친다. 반영하지 못한 보고는 목록으로 남긴다.
- 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만 쓴다. 개인 경로·이메일은 쓰지 않는다. 커밋 금지.
- 보고: reports/docs-pm.md

## T-41 [2026-12-08] 옛 문서 정정 + 사용자 가이드 낡은 문장
- `agent/executor-live-plan.md`의 "실행기 구현 없음"은 옛 내용이다. 서버에 `ExecController`·`ExecRunner`(시작 POST·SSE·결과 읽기·채택·버림·미리보기)가 있다. 현재 코드 기준으로 정정(agent-llm 소유 파일이지만 이번만 허용).
- `team/reports/designer.md` T-30의 "가이드의 낡은 문장 5건"을 `docs/user-guide.md`에 반영.
- 문서만, 커밋 금지, 개인 경로·이메일 금지.

## T-40 [2026-12-07] 채팅 명세 104행 정정 (frontend 요청)
- `team/reports/frontend.md` T-30의 docs-pm 요청대로 `agent/frontend-chat-spec.md` 104행에서 `maxLength={2000}`를 빼고 'maxLength 속성은 두지 않는다(붙여넣기 초과를 잘라내지 않고 경고, IME 조합 중 오동작 방지), 길이는 onChange에서 검사'로 정정한다. 같은 내용이 다른 문서에 있으면 맞춘다. 커밋 없음.

## T-39 [2026-12-07] 문서 반영: 결과 리뷰 API·실행기 정리·B-13/B-14
- backend T-31~T-33 보고를 읽고 `docs/api-reference.md`(결과 리뷰 `GET /api/projects/{pid}/exec/{runId}`, 409 `exec_not_reviewable`, 프로젝트 삭제 시 실행 폴더 정리 EX-5, 시작 실패 롤백 EX-6)와 `docs/CHANGELOG.md`를 갱신한다. 개인 경로·이메일 금지, 커밋 없음.

## T-38 [2026-12-07] 아침 요약 최종 갱신 (커밋 69cb001까지)
- `docs/overnight-summary-2026-12-07.md`와 `docs/decisions.md` 대기표에 커밋 `69cb001`까지(실행기 결과 리뷰 API, EX-5~7, 시험 218개 중 216 통과, frontend 개발 단계 연결, qa 시험 결과)를 반영하고 사용자가 먼저 결정할 것(설계 스위치, 실행기 스위치와 `app.llm.exec.root`, 관리자 모드+챗봇 동시 사용)을 맨 위에 둔다. 개인 경로·이메일 금지, 커밋 안 함.

## T-37 [2026-12-07] 실행기 1단계 문서 반영
- backend 보고(T-27·T-28)를 `docs/api-reference.md`·`docs/CHANGELOG.md`·`docs/done-definition.md`에 반영한다(실행기는 스위치 기본 꺼짐, 배포 전까지). 확정 안 된 곳은 '예정'. 개인 경로·이메일 금지, 커밋 안 함.

## T-36 [2026-12-07] 커밋 대비 재점검 (backend 시험 통과 뒤)
- `docs/commit-plan.md`를 커밋 87a0192 이후 변경분 기준으로 다시 집계하고(수정·신규 개수, 비밀·개인 경로·이메일 검사), `team/reports/backend.md` 맨 위에 T-23~T-26 시험 결과가 올라왔는지 확인해 적는다. 안 올라왔으면 '미보고'로 표시. 커밋은 master가 한다.

## T-35 [2026-12-07] 아침 요약·결정 대기표 최종 갱신
- `docs/overnight-summary-2026-12-07.md`에 실호출 3차·설계 구현·재점검 결과를 반영하고 `docs/decisions.md`의 사용자 결정 대기 표(U-항목)를 최신화한다. 아침에 사용자가 5분 안에 읽을 수 있게 맨 위에 '먼저 결정할 것 3개'를 둔다. 개인 경로·이메일 금지.

## T-34 [2026-12-07] 설계 에이전트 사용자 가이드 절 초안
- `docs/user-guide.md`에 설계 단계 사용법(스위치 기본 꺼짐, G2 승인, 제외·거부 안내)을 짧게 추가한다. 구현이 바뀔 수 있으니 확정되지 않은 곳은 '예정'으로 표시. 개인 경로·이메일 금지, 커밋 안 함.

## T-33 [2026-12-07] HANDOFF 반영용 요약 초안 (실호출 3차)
- 실호출 3차(제안 5회) 결과를 HANDOFF에 적을 수 있는 한 쪽 요약 초안을 `docs/live-run-3-summary.md`로 준비한다(결과 파일 `research/live-run-3-proposals.json`이 생긴 뒤). 없으면 문서 지도·번호 정합 3차 점검을 한다. 개인 경로·이메일 금지.

## T-32 [2026-12-07] 아침 요약·사용자 가이드 최신화 (커밋 87a0192 반영)
- `docs/overnight-summary-2026-12-07.md`와 `docs/user-guide.md`를 커밋 87a0192·이후 보고(backend T-22, frontend T-24~26, designer, security)에 맞춰 갱신한다. 개인 경로·이메일 금지, 커밋 안 함.

## T-31 [2026-12-07] 결정 기록 반영 (개발 에이전트 불일치 4건)
- master 결정을 `docs/decisions.md`에 기록한다: 스캐너 `xmlns` 예외+프롬프트 이중 방어, 개발 에이전트 출력 한도 20KB 통일, README는 서버 생성, 나머지 안전한 쪽 거부. 관련 문서(done-definition·API 문서)의 해당 줄을 맞춘다. 개인 경로·이메일 금지, 커밋 안 함.

## T-30 [2026-12-07] CHANGELOG·HANDOFF 정리 (커밋 대비)
- 지난 점검들(T-21~T-29 결과, backend T-21·T-22, frontend T-24, designer d10~d16 등)을 `docs/CHANGELOG.md`에 반영하고 `docs/commit-plan.md`를 현재 변경분 기준으로 갱신한다. 개인 경로·이메일 금지.

## T-29 [2026-12-07] 사용자 가이드·API 문서 정합 점검
- `docs/user-guide.md`와 API 통합 문서를 최신 구현(제안 API, 관리자 모드, 점검 설명 명세)에 대조해 어긋난 곳을 고친다. 개인 경로·이메일은 쓰지 않는다. 코드는 읽기만.

## T-28 [2026-12-07] 아침 요약 최신화와 사용자 결정 대기표 정리
- `docs/overnight-summary-2026-12-07.md`를 현재 상태로 갱신하고 `docs/decisions.md`의 U-항목을 한 장으로 정리한다. 개인 경로·이메일은 쓰지 않는다.

## T-27 [2026-12-07] 커밋 7cf1912 반영 + 실호출 2차 결과 문서화
- `git log`의 `7cf1912`·HANDOFF "실호출 2차 결과"를 CHANGELOG·done-definition(실호출 항목)·decisions(D 번호)에 반영하고 user-guide에 "서버 복사본 위치·work-dir 겹침 검사" 주의를 쉬운 말로 넣는다. 코드 읽기만.

## T-26 [2026-12-07] 문서 지도·번호 정합 2차 + CHANGELOG 정리
- 지난 라운드 이후 추가된 문서(보고·명세·시안)를 `docs/README.md` 지도에 넣고 D/Q/R/T 번호·수치가 최신 보고와 맞는지 점검한다(코드 읽기만).

## T-25 [2026-12-07] 밤샘 진행 요약 문서 (사용자 아침 확인용)
- `docs/overnight-summary-2026-12-07.md`를 만든다: 지금까지 한 일(커밋 31cdcab 이후 포함), 실호출 결과(master가 `team/HANDOFF.md`에 적을 것), 열린 사용자 결정(★), 다음 할 일 5개, 알려진 문제. 쉬운 말로 한 장. 수치는 보고 파일에서만 인용.

## T-24 [2026-12-07] user-guide 6-5 갱신 + 사용자 결정 표 갱신
- security 요청: `docs/user-guide.md` 6-5(관리자 모드)를 구현 상태(서버 완료, 화면 대기)와 켜는 법·주의(챗봇 동시 사용 비권장)로 갱신. `decisions.md` 사용자 결정 대기 표에 "관리자 모드와 챗봇 동시 사용 정책"을 ★로 추가.

## T-23 [2026-12-07] backend T-16·T-17 결과 문서 반영
- backend 보고(관리자 모드 서버 쪽 완료, 시험 134개 중 132 통과, init 제한 반영)를 requirements·done-definition·roadmap·CHANGELOG·api-reference에 반영한다. 코드 읽기만.

## T-22 [2026-12-07] 커밋 반영 + 실호출 1차 결과 문서화
- `git log`의 `31cdcab` 커밋을 CHANGELOG·done-definition(챗봇 켜기·실호출 항목)에 반영하고, HANDOFF "실호출 1차 결과"(4회, init-timeout 발견)를 `docs/decisions.md`(D 번호)·user-guide(켜는 법: cli-path는 `.exe`, init-timeout 안내)에 쉬운 말로 넣는다. 코드 읽기만.

## T-21 [2026-12-07] webui 최상위 README (처음 보는 사람용)
- `webui/README.md`(없으면 새로, 있으면 갱신): 프로젝트 허브가 무엇인지(뉴스→기획→설계→개발, 배포 전까지), 폴더 지도, 실행 방법(JDK 17, 포트, 기본 꺼짐 AI·스텁), 로컬 관리자 모드는 예정, 문서 링크. 코드 변경 없음.

## T-20 [2026-12-07] 문서 정합 점검 + 커밋 대비 목록 (읽기 중심)
- `webui/` 전체 문서의 링크·번호(D/Q/R/T)·수치(시험 개수, 결정 수) 정합을 점검해 고치고, 커밋에 포함할 파일 목록과 제외할 것(비밀값·임시 파일·`server-node-draft/` 처리 질문)을 `docs/commit-plan.md`로 만든다. 코드는 읽기만.

## T-19 [2026-12-07] 개발 에이전트 범위 "배포 전까지" 반영 (문서만)
- HANDOFF 맨 아래 사용자 결정(개발 에이전트는 배포 전까지: 생성·로컬 빌드·시험, 배포·게시·push·외부 등록 없음)을 requirements·spec-product-flow·decisions(D 번호 신설, U-표의 해당 항목 해소 표시)·roadmap·user-guide·done-definition에 반영한다.

## T-18 [2026-12-07] 사용자 결정 목록 + 사용자 가이드 갱신 (문서만)
- 열린 질문 중 사용자만 결정할 것(Q-48 ①②, Q-49 등)을 `docs/decisions.md` 맨 위 "사용자 결정 대기" 표로 모으고 각각 권고안 한 줄을 단다(보안 약화가 걸린 것은 표시).
- `docs/user-guide.md`에 설계·개발 단계, 관리자 모드(로컬 전용), 구독 사용량 안내를 쉬운 말로 추가한다(구현 전 기능은 "예정"으로).
- 스위치 이름은 `app.llm.exec.enabled`로 통일됐음을 반영한다.

## T-17 [2026-12-07] 관리자 모드 명세에 security 검토 반영 + 파이프라인 문서 정합 (문서만)
- security `review-dev-admin-mode.md`(A-1~A-12, R-1~R-11)를 `spec-dev-admin-mode.md`에 반영한다(프록시 흔적 거부, A안 실행기와 동시 기동 거부, 시스템 플래그·예약 이메일, 실제 바인딩 주소 검사, 환경변수로 안 켜기). Q-48은 권고안으로 정리해 사용자 결정 목록에 올린다.
- agent-llm T-15/T-16(`design-agent-spec`·`executor-design`·`check-explain-spec`·`live-test-plan`)과 security T-16 위협 모델을 roadmap·decisions·done-definition·document map에 반영한다. 코드는 읽기만.
- 보고에 "backend가 구현할 때 명세와 다르게 해야 하는 곳" 목록을 둔다.

## T-16 [2026-12-07] 개발 단계 로컬 관리자 모드 명세 (문서만)
- 사용자 결정·보안 조건은 `HANDOFF.md` 맨 아래 "개발 단계 로컬 관리자 모드".
- 목표: `docs/spec-dev-admin-mode.md`(새): 요구사항(REQ 번호 `ADM-`), 켜는 방법(서버 설정 `app.dev-admin`, 기본 꺼짐), 동작(로그인 없이 고정 관리자 사용자로 요청 처리, `GET /api/auth/me`에 `devAdmin: true`, 로그인·가입 API는 그대로 동작), 켜기 조건과 기동 거부(루프백 바인딩·Host 허용 목록 아니면 기동 실패), 화면(상시 배너 "관리자 모드(로컬)", 로그인 화면 건너뜀, 끄면 기존 흐름), 로그·감사, 시연 시 끄는 절차, 수용 기준·시험 항목, 위험과 한계. 근거는 `server/`의 인증 코드(`AuthFilter` 등, 읽기만)와 `docs/spec-*`·`security/` 문서. 확인 못 한 것은 그렇게 적는다.
- 범위/제약: 쓰기는 `webui/docs/`와 `reports/docs-pm.md`만. 코드는 읽기만. 커밋 금지.
- 끝났다는 기준: 명세 경로, 요구사항 건수, security·backend·frontend에 넘길 요청, 못 한 것.
- 보고: reports/docs-pm.md

## T-15 [2026-12-07] 사용자 결정 반영: 3단계 파이프라인·개발 에이전트 재개
- master 결정: `HANDOFF.md` 맨 아래 "사용자 결정 (2026-12-06 밤)" 3건을 문서에 반영한다.
- 목표: (1) `docs/decisions.md`에 새 결정 번호로 기록(설계 에이전트 신설, D-46 보류 해제, 카테고리는 예시 프로젝트용), 관련 열린 질문(Q-35 등) 상태 갱신. (2) `docs/spec-product-flow.md`·`docs/roadmap.md`·`docs/requirements.md`의 흐름을 3단계(기획→설계→개발)로 갱신(자세한 설계는 agent-llm T-15가 쓰는 중이므로 그 문서 경로로 연결). (3) `docs/done-definition.md`의 남은 일에 설계 에이전트·개발 에이전트 항목을 "구현 대기"로 추가. 확인 못 한 것은 그렇게 적는다.
- 범위/제약: 쓰기는 `webui/docs/`와 `reports/docs-pm.md`만. 커밋 금지.
- 끝났다는 기준: 갱신한 문서 목록과 결정 번호, 못 한 것.
- 보고: reports/docs-pm.md

## T-14 [2026-12-07] API 통합 문서
- master 결정: 완료 정의의 기준(B의 "시안 범위 완료", C의 "새 표본 검증"을 완료 조건에 둠)은 그대로 좋다.
- 목표: `docs/api-reference.md`(새): `server/README.md` 맨 위와 컨트롤러 소스(읽기만)를 근거로 전체 API 한 장 — 인증(가입 202·로그인·로그아웃·me·forgot), 프로젝트·이슈 CRUD·move, 뉴스(`GET /api/news`, `POST /api/news/refresh`), 채팅(`POST /api/projects/{pid}/chat` SSE·JSON 폴백, `GET /api/chat/status`), 제안(`POST /api/proposals/generate`), 공통 오류 형식·코드(`rate_limited`·`llm_*`·`no_news` 등), 인증·쿠키·Origin·Host 규칙, 호출 제한, 구현 상태(완료·구현 중·예정)와 근거 경로. 확인 못 한 것은 그렇게.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 코드는 읽기만. 사실만. 커밋 금지.
- 끝났다는 기준: 문서 경로, 구현 상태별 엔드포인트 수, 코드와 `server/README.md` 사이 어긋남 목록.
- 보고: reports/docs-pm.md

## T-13 [2026-12-07] 완료 정의 문서 + 체크리스트 링크
- master 결정: 못 고친 4건은 각 소유자에게 이미 전달했다(backend T-13: README 테스트 수·시험 이름, agent-llm T-12 완료: 보류 배너, designer T-11: "하루 3회"). 사용자 몫 Q-41~Q-43(커밋 시점·`server-node-draft/`·`design/` 생성 PNG)은 커밋을 할 때 master가 사용자에게 묻는다.
- 목표: (1) `docs/done-definition.md`(새): 기능별 완료 기준과 현재 달성도 표(계정·프로젝트·이슈, 점검 시안, 뉴스 수집·화면, LLM 채팅, 프로젝트 제안, 기획 도우미 제안 카드, 자동 구현 실행기=보류), 각 기능의 "남은 일"(구현 대기: backend T-12·T-13, frontend T-14·T-15, designer T-11, qa 시나리오·실행, data-news V2 새 표본)과 근거 보고 경로. master가 "더 할 고도화가 있는지" 판단하는 근거로 쓴다. 완료·보류·사용자 결정 대기를 구분. (2) `docs/user-guide.md` §6 "직접 켜는 방법"에 `security/enable-llm-checklist.md` 링크를 단다. (3) 새 보고 반영(security T-13, agent-llm T-12, 올라오는 것).
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만. 커밋 금지.
- 끝났다는 기준: 새 문서 경로, 남은 일 개수, 반영 못 한 보고 목록.
- 보고: reports/docs-pm.md

## T-12 [2026-12-07] 보고 반영 9차 + 결정 로그
- 목표: 새 보고 반영: backend T-11(72개 통과, 링크 불일치 0/549, `camp-rules.json`+일치 검사, footer 3줄·`done.emergency`/`refusal`·CLI 버전 고정), designer T-10(제안 시안 14장), agent-llm T-10·T-11, security T-12(커밋 대비: 409개·약 10.2MB, 비밀·PC 사용자명 0건)와 이후 올라오는 것. 결정 로그에 master 결정 추가: 설정 키 `app.llm.cli-path`, 규칙 단일 원본은 일치 테스트로 충분(화면이 서버 규칙을 받는 단일 원본화는 후속), 제안 한도 사용자당 5회/일(designer의 "3회"는 정정), "자동으로 구현하지는 않아요" 문구는 보류 동안만, `webui/.gitignore` 신설·보정(master, 비밀·키·임시 파일 제외). **사용자 몫으로 남은 결정**을 열린 질문에 따로: 커밋 시점, `server-node-draft/`(12개)·`design/` 생성 PNG(128개)를 올릴지.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만. 커밋 금지.
- 끝났다는 기준: 갱신 범위, 반영 못 한 보고 목록, 결정 로그 항목 수.
- 보고: reports/docs-pm.md

## T-11 [2026-12-07] 문서 지도 + 사용자 가이드 확장
- master 결정(Q-35~Q-39): 실행기는 보류 유지(재개 조건: 사용자 결정 + security 실행기 위협 모델, 지금은 하지 않음). 제안 API 한도는 사용자당 5회/일·동시 1(전역 100과 별도). 제안 id는 `nid` 기반(링크는 서버 복원), 묶기 품질은 data-news T-5 측정 결과로 판단. 제안·모든 LLM 출력 경로에 같은 마스킹. 거제·용인 앱 잔여 4곳은 frontend T-14에서 제거. 모두 결정 로그에 반영(D-52~).
- 목표: (1) `docs/README.md`(새): 문서 지도 — 각 문서가 무엇이고 누가 쓰는지, `agent/`·`research/`·`security/`·`design-notes/`·`qa/`·`server/`와의 관계, 처음 읽는 순서. (2) `docs/user-guide.md`에 뉴스 화면(상태별), 점검 시안, 제안·기획 도우미 흐름("진행 중"으로 표시)과 채팅 AI 꺼짐/켜짐 설명, 사용자가 직접 켜는 방법(`app.llm.enabled`, 구독 한도 유의)을 추가. 코드 쓰는 일은 하지 않고 `server/README.md`를 근거로 쓴다. (3) 새 보고 반영 8차: backend T-8~T-10, qa T-7, frontend T-13, agent-llm T-9, security T-10(+올라오는 것).
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만. 커밋 금지.
- 끝났다는 기준: 새 문서 경로, 갱신 범위, 결정 로그 항목 수, 반영 못 한 보고 목록.
- 보고: reports/docs-pm.md

## T-10 [2026-12-07] 제품 흐름 명세 + 결정 로그
- 사용자 결정(2026-12-07): 자동 구현 실행기는 **보류**, 모델의 Bash는 **불허**, 구독 주간 사용량은 **화요일(12-08) 06:00 초기화 전까지 남은 양을 써도 된다**(그래서 agent-llm 실호출 추가 20회 허용). 이 셋을 `docs/decisions.md`에 사용자 결정으로 기록(근거: 이 지시서). master 결정: 근거 보기 사고 사례 재삽입 안 함, 401 편집 중 입력 소실은 데모 한계로 수용, 구현 순서는 뉴스→제안(§2) → 기획 도우미 제안 액션(§3) → 실행기는 결정 뒤.
- 목표: `docs/spec-product-flow.md`(새)를 쓴다: 사용자 이야기, 요구사항 번호(FLOW-), 수용 기준, 한계, 열린 질문, 로드맵 연결. 근거는 `agent/product-flow.md`(agent-llm T-8)와 `HANDOFF.md` 맨 위 제품 흐름. 실행기 부분은 "보류"로 표시. `requirements.md`·`roadmap.md` 본문을 고쳐 반영(덧붙이지 말고 본문 수정). 이전 보고에서 못 고친 6번(research 문서 표기)은 그대로.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만, 확인 안 된 것은 그렇게. 커밋 금지.
- 끝났다는 기준: 새 문서 경로, 고친 문서, 결정 로그 항목 수.
- 보고: reports/docs-pm.md

## T-9 [2026-12-06] docs 정합성 점검·정리
- 목표: `docs/` 전체를 읽고 (1) 문서끼리 상충하는 서술(결정 번호·수치·날짜·역할 표·테스트 수), (2) 깨진 링크·없는 파일 경로, (3) 같은 내용이 여러 곳에 흩어진 것, (4) "진행 중"이라 적었지만 이미 끝난 항목, (5) 사실로 적었지만 근거 보고 경로가 없는 문장을 찾아 고친다. 고친 것은 표로, 못 고친 것(소유자가 다른 문서 `agent/`·`research/` 등)은 목록으로 보고한다. 추가 결정: 응급 문구는 119 한 줄 확정, 용인 사례 근거 보기 제거, 401은 로그인 화면 이동+안내, 마스킹은 최선 노력으로 잔여 위험을 한계에 명시, 사용자 결정(이메일 노출 수용, 한도 0.70/0.75).
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만, 확인 안 된 것은 그렇게. 커밋 금지.
- 끝났다는 기준: 고친 항목 수, 못 고친 목록, 결정 로그 항목 수.
- 보고: reports/docs-pm.md

## T-8 [2026-12-06] 보고 반영 5차
- 안내: Q-23·Q-24(이메일·PC 사용자명 노출, 한도 임계값)는 사용자가 이미 결정했다(수용+마스킹 / 5시간 0.70·7일 0.75, 남은 호출 1회는 쓰지 않음). "결정 대기"에서 "결정됨"으로 바꾼다. D-25~D-34는 master가 정한 것이 맞고 사용자 추가 확인은 필요 없다(비용·보안 외 사안).
- 목표: 새 보고를 반영한다: frontend T-8·T-9(실제 보고 올라옴), agent-llm T-4, security T-6, designer T-7, qa T-4와 이후 올라오는 것. 결정 추가: 규칙 v0.2 카드 유지, 로그아웃 실패는 안내+다시 로그아웃 버튼, 거제 사고 문장 제거(출처 미확인), 수동 새로고침은 데모에서 로그인 사용자 누구나(전역 5분), 공개·상업 사용 전 언론사 약관 확인 필수, 응급 문구 119 한 줄. `user-guide.md` 3절을 새 가입 흐름(가입 후 로그인 화면 안내)으로 바꾼다.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만. 커밋 금지.
- 끝났다는 기준: 갱신 범위, 반영 못 한 보고 목록, 결정 로그 항목 수.
- 보고: reports/docs-pm.md

## T-7 [2026-12-06] 결정 로그 추가 + 새 보고 반영 4차
- master 결정 추가(`docs/decisions.md`에 날짜·근거 보고 경로와 함께): 점검 시안 문구 5건(양호 단정 금지, 119 한 줄을 위험·경보에 표시하고 안전 보증 문구 금지, 사고 사례명 비노출, 먼저 할 일 정렬, 경보는 별도 등급 없이 O4 제목 변형), 뉴스 다중 키워드 허용(`cat`은 최고 점수 하나), 이슈 추가 지연 표시 보완(qa U09), 뉴스 V2 규칙 채택, LLM 프록시는 기본 꺼짐·스텁 시험부터. 사용자 결정 대기 항목(이메일·PC 사용자명 노출 수용, 7일 한도 선제 차단 임계값)은 "결정 대기"로 따로 표기.
- 목표: qa T-4(서버 45/45, 화면 93/94), backend T-7(뉴스 구현, 테스트 25/25), agent-llm T-3(호출 7회, init 기준 수정), security T-5, designer T-6, frontend T-8·T-9(올라오면)를 CHANGELOG·requirements·roadmap·명세 2건에 반영하고 `user-guide.md`의 뉴스·가입 흐름 설명을 현재 상태에 맞춘다(구현 보고가 없는 것은 "진행 중").
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만, 확인 안 된 것은 그렇게. 커밋 금지.
- 끝났다는 기준: 갱신 범위, 반영 못 한 보고 목록, 결정 로그 항목 수.
- 보고: reports/docs-pm.md

## T-6 [2026-12-06] 보고 반영 3차 + 결정 로그
- 목표: 아직 반영 안 된 새 보고(security T-4, designer T-5·T-4, agent-llm T-2, data-news T-4, frontend T-7, backend T-6, 이후 올라오는 qa T-4·backend T-7·frontend T-8 포함)를 `docs/CHANGELOG.md`·`requirements.md`·`roadmap.md`·명세 2건에 반영한다. 그리고 `docs/decisions.md`(새)에 사용자 결정 로그를 날짜 순으로 쓴다: Spring Boot·로컬 데모 인증, 반응형 없이 최소 폭 안내, designer 높음·중간만 반영, 위험 규칙 v0.2, 가입 API 항상 202 유지(2026-12-06 확정)와 가입 후 자동 로그인 제거(security T-4 중간 1건 대응), 헤드리스 `claude -p`(구독)·로컬 데모 전용, 뉴스 v1은 규칙 분류만(LLM 기본 꺼짐), heater 보류, git 커밋은 사용자가 시킬 때만. 결정은 사용자가 정한 것만 쓰고 근거 보고 경로를 단다. 열린 질문(role 서버 부여, 다중 키워드 정책, 점검 시안 구조 변경 여부 등)도 목록으로.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만, 확인 안 된 것은 그렇게. 커밋 금지.
- 끝났다는 기준: 갱신 범위, 반영 못 한 보고 목록, 결정 로그 항목 수가 보고에 있다.
- 보고: reports/docs-pm.md

## T-5 [2026-12-06] 사용자 가이드 초안
- 결정(사용자): 사용자 가이드를 먼저 만든다.
- 목표: `docs/user-guide.md`를 쓴다. 로컬 실행 방법(서버 기동 명령은 `server/README.md` 기준, JDK 설치는 사용자가 직접 `winget install EclipseAdoptium.Temurin.21.JDK`), 접속 주소, 가입→로그인(가입은 항상 같은 안내가 나오고 이어서 로그인, 계정 열거 방지), 프로젝트·백로그·보드·이슈 사용, 캠핑 안전 점검 시안 사용법과 한계(규칙 v0.2, 단정 아님, 검증 필요 표시의 뜻), 데모 모드(서버 없음, file://)와 최소 폭 1100px 안내, 뉴스·채팅이 아직 목업/구현 중이라는 현황, 알려진 한계(로컬 데모 전용, 구독 한도 공유, 메일 발송 없음). 스크린샷은 `design/` PNG 파일명을 참조만 하고 새로 만들지 않는다.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만 쓰고, 구현 보고가 아직 없는 기능은 "진행 중"으로. 확인 못 한 것은 그렇게 적는다. 커밋 금지.
- 끝났다는 기준: 문서 경로, 근거 파일 목록, 확인 못 한 것·나중에 갱신할 항목 목록이 보고에 있다.
- 보고: reports/docs-pm.md

## T-4 [2026-12-06] 뉴스 수집·LLM 채팅 기능 명세
- 결정(사용자): 두 기능의 명세 문서를 만든다.
- 목표: `docs/`에 (1) 뉴스 자동 수집(RSS, 언론사 출처 표기, 갱신·실패 처리, 분류 필터) 명세, (2) LLM 채팅(`claude -p` 헤드리스, 구독, API 키 없음, 도구 전부 끔, 로컬 데모 전용) 명세를 쓴다. 각각 사용자 이야기, 요구사항 번호, 수용 기준, 한계, 열린 질문을 담고 backlog/로드맵 항목과 연결한다. 근거는 `research/news-pipeline.md`, `agent/*.md`, `design-notes/news-chat-states.md`, `reports/`에 이미 있는 것만 쓴다. 아직 없는 문서(진행 중)는 "설계 진행 중"으로 표시하고 나중에 반영할 목록을 남긴다.
- 범위/제약: 쓰기는 `docs/`와 `reports/docs-pm.md`만. 사실만 쓰고 확인 안 된 것은 그렇게 적는다. 커밋 금지.
- 끝났다는 기준: 새 문서 경로, 반영한 근거 목록, 못 반영한 보고 목록을 보고에 적는다.
- 보고: reports/docs-pm.md

## T-3 [2026-12-06] 문서 최신화 2차 + 로드맵 갱신
- 목표: 아직 반영 안 된 보고를 docs/에 넣는다: qa T-2, designer T-2, security T-2, data-news T-2, frontend T-4·T-5, backend T-5(그 뒤 올라오는 것 포함). 로드맵을 새 계획에 맞게 고친다: 화면→API 연결(frontend T-6 진행 중) → 뉴스 자동 수집(data-news 설계 → backend 구현 → frontend 연결) → LLM 채팅(agent-llm 설계 → backend 프록시 → frontend 연결), 헤드리스(`claude -p`, 구독, API 키 없음) 방침과 그 한계(구독 한도 공유, 로컬 데모 전용), 가입 API 정책(계정 열거 방지, 항상 202), heater 항목 보류 결정, 좁은 화면은 최소 폭 안내만, 낮음 8개 미반영. 역할 표에 agent-llm을 추가한다.
- 범위/제약: 쓰기는 docs/와 reports/docs-pm.md만. 사실만 쓰고 확인 안 된 것은 그렇게 적는다. 아직 보고가 없는 작업은 "진행 중"으로 쓴다.
- 끝났다는 기준: 세 문서의 갱신 범위와 미반영 보고 목록이 보고에 있다.
- 보고: reports/docs-pm.md

## T-2 [2026-12-06] 문서 최신화 (QA·designer·frontend·backend 결과 반영)
- 결정(사용자): 백로그의 index.html 수정은 frontend가 반영한다(T-4). 너는 문서를 갱신한다.
- 목표: 새로 올라온 `reports/` 항목(qa 재검증, designer 검토, frontend T-2·T-3, security 재점검, backend 진행 상황)을 docs/CHANGELOG.md, requirements.md, roadmap.md에 반영한다. 이전 보고에서 어긋났던 것(security 요약 5개 중 4개 vs 표 5개 반영, frontend #7 "고침" vs qa "경로 남음")은 최신 보고 기준으로 정리하고 어떻게 정리했는지 적는다. 역할별 담당·일정은 reports/와 tasks/에 있는 것만 쓰고, 날짜를 모르는 건 "미정"으로 둔다. Backend는 Spring 전환·테스트 7개 중 3개 실패 후 수정 중임을 사실대로 적는다.
- 범위/제약: 쓰기는 docs/와 reports/docs-pm.md만. 이번에 새로 만들어지는 보고(data-news PRJ-10, qa·designer·security 재검증)는 아직 없을 수 있으니 있는 것까지만 반영하고, 반영하지 못한 보고를 보고에 목록으로 남긴다.
- 끝났다는 기준: 세 문서의 갱신 범위와 미반영 보고 목록이 보고에 있다.
- 보고: reports/docs-pm.md

## T-1 [2026-12-06] 변경 이력·요구사항·로드맵 문서화
- 목표: docs/CHANGELOG.md(날짜순 변경 이력), docs/requirements.md(완료/진행/미착수), docs/roadmap.md(남은 일정과 의존 관계)를 만든다.
- 범위/제약: 쓰기는 docs/와 reports/docs-pm.md만. index.html, design/, research/는 읽기만. 백로그 변경 필요 사항은 "master에게 요청"에 적는다. 확인 안 된 것은 확인 안 됐다고 적는다.
- 끝났다는 기준: 세 문서가 있고, reports/docs-pm.md에 요약이 있다.
- 보고: reports/docs-pm.md
