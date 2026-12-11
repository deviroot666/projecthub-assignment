# qa 작업 지시 (master만 씀, 맨 위가 최신)

## T-23 [2026-12-08] T-43·T-44 이후 전체 재시험 (사용자 승인)
- backend T-43(해외 지명 규칙 좁힘)과 T-44(로그 한글 깨짐 수정, `MaskingPrintStream`)가 끝났다(backend 보고: 원본 위치 255개 전부 통과). 최신 `server/`와 현재 `index.html`을 함께 복사한 사본(`qa/run-gradle-test.ps1`)으로 `gradlew test`(255개 기대, skip 0)와 `qa/run-all`을 다시 돌리고 `summary-latest.md`를 갱신한다. 사본은 저장소와 겹치지 않는 폴더 안쪽에 둔다. 사용자 서버(포트 3101, `%TEMP%\hub-qa-server`)는 건드리지 않고 다른 포트를 쓴다. 지금은 backend가 쉬는 중이니 다른 세션이 `server/build/`를 쓰지 않는지 확인하고 돌린다. 실제 `claude` 호출 금지, 서버·창·임시 폴더 정리, 커밋 금지.
- 보고: reports/qa.md

## T-22 [2026-12-08] 시험 사본에 index.html도 두기 (루프 자동 지시)
- 외부 보고: 서버만 임시 폴더로 복사하면 `CampRulesSyncTest`가 `user.dir` 부모의 `index.html`이 없어 건너뛰기로 바뀐다. 그래서 T-20·T-21의 "실패 0, skip 2"는 규칙 동기화 시험을 검증하지 않은 값일 수 있다. `qa/run-all.ps1`·`start-server.ps1`이 만드는 사본에서 서버 폴더의 부모에 현재 `index.html`을 함께 복사하게 고치고(원본은 건드리지 않음), `gradlew test`를 돌려 skip이 `node` 없음 사유 외에 남는지 확인한다. backend T-42가 끝난 뒤(`reports/backend.md` 맨 위가 T-42) 돌린다. `summary-latest.md`에 "규칙 동기화 시험 포함 여부"를 적는다. 실제 `claude` 금지, 임시 폴더 정리, 커밋 금지.
- 보고: reports/qa.md
## T-21 [2026-12-08] T-41 이후 서버(249개) 기준 재시험 (루프 자동 지시)
- T-20은 backend T-41(뉴스 가드 확장·V3.4) 반영 전 서버(245개)로 돌렸다. 최신 `server/`를 새로 복사해 원본 `build.gradle`(Java 17)로 `gradlew test`(249개 기대)와 `qa/run-all`을 다시 돌리고 `summary-latest.md`를 갱신한다. 사본은 저장소와 겹치지 않는 폴더 안쪽에 두고, backend가 작성 중인 시간대는 피한다(지금은 backend 쉬는 중). 실제 `claude` 호출 금지, 서버·창·임시 폴더 정리, 커밋 금지.
- 보고: reports/qa.md

## T-20 [2026-12-08] JDK 17 + 원본 build.gradle 기준 전체 재시험
- 이 PC에 JDK 17(Temurin 17.0.21)이 설치됐다(21도 같이 있음). 패치한 임시 복사본 말고 `server/build.gradle` 원본(Java 17 툴체인)으로 `gradlew test`와 `qa/run-all`을 돌려 PASS/FAIL를 낸다. backend T-38·T-39, frontend T-35·T-36 변경 포함. 실제 `claude` 호출 금지, 서버·창·임시 폴더 정리, 커밋 금지. `summary-latest.md` 갱신.
- 보고: reports/qa.md

## T-19 [2026-12-08] 전체 시험 재실행과 요약표 갱신
- `qa/run-all`로 전체를 스텁 서버 기준으로 재실행하고 `summary-latest.md` 갱신. T-18에서 고친 H07·H11 포함. 실제 `claude` 호출 금지, 서버·창·임시 폴더는 끝나면 정리, 커밋 금지. 안 되는 시험은 이유와 함께 보고.

## T-18 [2026-12-07] H07·H11 시험을 frontend 결정에 맞게 고침
- `team/reports/frontend.md` T-30 결정: H07은 화면이 기준('로그인이 끝났어요', 명세 §4), H11은 maxLength 없이 2001자 입력 시 '너무 길어요' 표시+전송 비활성·2000자 전송 가능이 기준. `qa/chat-ui.mjs`의 H07·H11을 그렇게 고쳐 그 항목만 두 번 돌려 통과 확인. 전체 재실행·summary 갱신은 하지 않는다. 보고는 `team/reports/qa.md` 맨 위.

## T-17 [2026-12-07] chat-ui H03 시험 쪽 결함 정리
- T-16 보고의 H03(시험이 서버를 …)은 시험 쪽이라고 했다. `qa/chat-ui.mjs`의 H03을 고쳐 두 번 돌려 통과시키고(H07·H11은 제품 쪽이라 그대로 두고 요청서에 남김), `summary-latest.md`를 갱신하지 말고(전체 재실행은 하지 않는다) 해당 시험만 확인한다. 끝나면 `team/reports/qa.md` 맨 위에 보고.

## T-16 [2026-12-07] 전체 시험 모음 한 번에 재실행·요약 (스텁 서버)
- `qa/`의 모든 시험(chat-ui, proposal-ui, dev-admin-ui, check-ask-ui, design-ui, dev-admin)을 한 서버 구성에서 순서대로 돌리는 `qa/run-all.ps1`(창 없음, 끝나면 종료)과 요약표를 `qa/summary-latest.md`에 만든다. T-15의 확인 필요 2건은 시험/제품 쪽을 정리해 frontend 요청서로 적는다. 실제 claude 실행 없음.

## T-15 [2026-12-07] 설계 단계 화면 시험 작성·실행 (frontend T-27 기준)
- frontend T-27이 연결한 설계 단계 화면(만들기·승인·버리기, 꺼짐 안내, 제외·거부 안내 d14·d17)을 `qa/design-ui.mjs`로 시험한다. 실제 설계 API가 스텁 서버에 있으면 그것으로, 없으면 가로채기로. 창 없는 기동 규칙, 끝나면 종료. 실패는 시험/제품 쪽 구분.

## T-14 [2026-12-07] 점검 설명(이유 물어보기) 화면 시험 작성·실행
- frontend T-24·T-26 구현(점검 칩·답변·응급·거절·꺼짐·프로젝트 없음, 재시도 시 점검 모드 유지 C-9, 거절 안내 문구 A1)을 `qa/check-ask-ui.mjs`로 시험한다(스텁 서버, 창 없는 기동 규칙, 끝나면 종료). `qa/frontend-requests-T13.md`의 미해결 항목이 반영됐는지도 확인한다. 실패는 시험 쪽/제품 쪽 구분해서 적는다.

## T-13 [2026-12-07] 시험 준비물 보강 후 proposal-ui·관리자 모드 화면 재시험
- T-12 보고의 못 한 것: `proposal-ui.mjs` 셀렉터·보드 시드 보강 후 다시 돌리고, 관리자 모드 화면 시험을 한다(스텁 서버, 창 없는 기동 규칙 지킴, 끝나면 반드시 종료). frontend가 `index.html`을 바꾸는 중이니 실패는 시험 쪽/제품 쪽으로 구분해 적는다. 문구 어긋남 2건·확인 필요 3건은 frontend에 요청서로 정리한다.

## T-12 [2026-12-07] 화면 회귀 시험 실행 (proposal-ui·chat-ui·관리자 모드 화면, 스텁 서버)
- 창 없는 스크립트로 스텁 서버를 띄우고 `qa/proposal-ui.mjs`·`chat-ui.mjs`를 실행해 PASS/FAIL 보고. frontend T-22(관리자 모드 화면)가 올라와 있으면 `dev-admin.mjs`의 화면 항목(SKIP이던 것)도. 실제 `claude` 실행 없음.

## T-11 [2026-12-07] 관리자 모드·제안 API 시험 실행
- backend T-16 서버 쪽 관리자 모드(`app.dev-admin`, 기본 꺼짐)의 시험 항목 T-ADM(`docs/spec-dev-admin-mode.md`)을 꺼짐/켜짐 두 구성으로 임시 서버에서 실행해 PASS/FAIL로 보고한다(프록시 헤더, Origin, 비루프백 거부 포함). 서버는 창 없이(T-10 반영) 띄우고 끝나면 종료한다. 실제 `claude` 실행 없음.

## T-10 [2026-12-07] 서버 실행 스크립트가 창을 띄우지 않게 고치기
- `qa/start-server.ps1`(과 stop)가 `cmd /c`·WMI로 서버를 띄워 사용자 화면에 `cmd` 창이 뜬다. `Start-Process -WindowStyle Hidden`으로 바꾸고 로그는 파일로, 종료 때 자식 `java`까지 정리하게 한다. 기존 시험 동작은 유지.

## T-9 [2026-12-07] 제안 카드 화면·API 시나리오 준비 (준비만, T-8 뒤)
- 시작 조건: T-8을 끝낸 뒤.
- 목표: `agent/product-flow.md` §2·§3-A(security P1~P6 반영본), `agent/prompts.md` §6·§7, `agent/backend-requirements.md` §H, designer 제안 시안(`design-notes/svg/proposal/`, 올라오면)을 읽고 `qa/api-scenarios.md`에 시나리오를 추가한다: `POST /api/proposals/generate`(스키마·키 형식·nid 출처·사용자당 5회/일·동시 1·AI 꺼짐 503), 채팅 응답의 ACTIONS(nonce 정확 일치·맨 끝 1개·뒤 텍스트 폐기·2블록·전각 구분자·델타 노출 없음·`done.text` 블록 제거본·`done.actions` 검증된 것만), history 위조, 남의 projectId·다른 프로젝트 id, 카드 projectId 고정·삭제 재확인·적용 중·실패·이미 바뀜 상태, 카드 `target` 제목이 보드·서버 값인지(P1), `reason`이 평문인지. 스텁 시나리오는 backend 스텁 방식으로 `qa/` 스크립트 틀(`proposal-contract.mjs`, `proposal-ui.mjs`)만 쓴다. 실행은 backend T-12·frontend 구현 뒤 별도 지시.
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. 실행 금지(준비만), `claude` 호출 금지. 커밋 금지.
- 끝났다는 기준: 추가한 시나리오 수, 스크립트 틀 경로, 실행 시 필요한 설정, 확인 못 한 것.
- 보고: reports/qa.md

## T-8 [2026-12-07] 채팅 서버 계약 시험 실행 (스텁 claude, 실제 호출 없음)
- 목표: backend T-8~T-10으로 LLM 프록시가 구현됐다(기본 꺼짐, 가짜 `claude` 스텁으로 시험). 네가 준비한 `qa/chat-contract.mjs`(C01~C59)를 임시 서버·임시 DB(포트 3101)에서 실행한다: `server/README.md` 맨 위 "채팅(LLM 프록시) API 요약"과 backend 보고의 스텁 설정 방법(`app.llm.enabled=true`, 스텁 실행 파일 경로, `app.llm.mask-literals` 가짜 값)을 읽어 서버를 스텁 모드로 띄운다. 먼저 AI 꺼짐(`available:false`, 503, 우선순위 401→Host→503→400)을 확인하고, 스텁 모드에서 SSE 이벤트 열·JSON 폴백·한도·대기열·동시 2번째 429 busy·마스킹·init 거부(`stub-test-spec.md` 시나리오 대응)를 판정한다. 케이스 번호와 스텁 시나리오 번호를 연결해 보고하고, backend 구현과 명세가 어긋난 곳은 목록으로. 화면 채팅 시나리오(`chat-ui.mjs`)는 frontend T-11 3번 이후라 이번에 하지 않는다.
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. `server/`·`index.html`은 읽기만(사본 실행). **실제 `claude` 실행 금지**(스텁만). 3001 서버를 건드리지 않는다. 임시 서버·DB·프로필은 끝나면 지운다. 커밋 금지.
- 끝났다는 기준: 케이스별 통과/실패, 실패 재현, 명세 어긋남 목록, 확인 못 한 것.
- 보고: reports/qa.md

## T-7 [2026-12-07] 화면 재검증 (frontend T-8~T-11 반영분)
- 목표: frontend가 올린 T-8·T-9(가입 흐름, 점검 시안 확정 문구, 이슈 추가 대기), T-10(뉴스 화면 API 연결), T-11 1·2번(점검 문구 정리, 렌더 시험 명세)을 `qa/run-ui.mjs`로 다시 검증한다. 포함: U09 재검증(응답 지연 시 대기 표시), 가입 새·기존 이메일 동일 안내와 자동 로그인 없음, 점검 시안 상태 6종 문구(점검 전·양호·주의·위험·경보 + 119 띠), 뉴스 화면 상태(성공·부분 실패·실패·빈 상태·필터·새로고침 429 안내, `sources[].lastError` 문구 매핑), 렌더 시험(G19: `<script>`·마크다운 이미지·`javascript:`가 DOM에 안 생김; frontend 보고의 selector·입력 사용), 이전 회귀 흐름. 가능하면 qa의 모의 RSS로 장애 상태를 만든다. **채팅 화면은 backend T-8·frontend T-11 3번이 끝난 뒤 별도 지시이므로 이번엔 하지 않는다.**
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. `index.html`·`server/`는 읽기만(사본으로 실행, 사본 시각 기록). 임시 서버·DB·Edge 프로필은 끝나면 지운다. 3001 서버를 건드리지 않는다. 커밋 금지.
- 끝났다는 기준: 항목별 통과/실패 수, 실패 재현, 확인 못 한 것.
- 보고: reports/qa.md

## T-6 [2026-12-06] 채팅 API·화면 시나리오 준비 (준비만)
- 목표: backend T-8(LLM 프록시, 기본 꺼짐·스텁)과 frontend T-11(채팅 연결)이 끝나면 바로 돌릴 수 있게 시나리오를 준비한다. `agent/api-proposal.md`, `agent/frontend-chat-spec.md` §14, `agent/stub-test-spec.md`를 읽고 `qa/api-scenarios.md`에 채팅 절을 추가한다: 비로그인 401·Host 차단, `GET /api/chat/status`(enabled=false 응답), `POST /api/projects/:pid/chat`의 `AI 꺼짐`·오류 형식·입력 검증(길이 2000, history/role 400), 스텁 서버 기준 SSE 이벤트 열(queued/meta/delta/done/error)과 JSON 폴백, 한도·대기열 오류 코드. 화면 시나리오(스텁 서버 기준 스크립트 틀): 말풍선 증분 갱신, 오류별 문구, 취소(abort), 마크다운·`<script>`·`javascript:`가 DOM에 안 생기는지(security G19). 스크립트는 `qa/`에 틀만 쓰고 실제 서버에는 돌리지 않는다. 이전 관찰 1(분류 오탐 "정당한"→정치)은 master가 data-news에 전달한다.
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. 실행 금지(준비만). `claude` 호출 금지. 커밋 금지.
- 끝났다는 기준: 추가한 시나리오 수, 스크립트 틀 경로, 실행 시 필요한 서버 설정, 확인 못 한 것.
- 보고: reports/qa.md

## T-5 [2026-12-06] 뉴스 API 검증 시나리오 작성 + 실행
- 목표: backend T-7로 생긴 `GET /api/news`·`POST /api/news/refresh`를 검증한다. (1) `qa/api-scenarios.md`에 뉴스 시나리오를 추가하고 `qa/api-contract.mjs`에 케이스(P46~)를 더한다: 비로그인 401, 응답 형식(id·cat·title·sum·url·src·publishedAt·keywords·alsoIn·updatedAt·sources), 중복 묶기, 카테고리 필터, 새로고침 호출 제한·연속 호출, 소스 장애 시 부분 실패 표현, 위험 스킴 URL이 없는지. 실제 RSS 대신 모의 RSS 서버(로컬)가 가능한지 `server/`의 설정을 읽어 확인하고 가능하면 그걸로, 아니면 실제 수집 결과를 읽기만(요청 간격 지킴). (2) 임시 서버·임시 DB(포트 3101)로 실행해 판정. (3) 이전 T-4 정리: 서버·Edge·cmd 창이 남아 있지 않은지 확인.
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. `index.html`·`server/`는 읽기만(사본 실행). 3001 서버를 건드리지 않는다. 임시 서버·DB·프로필은 끝나면 지운다. 커밋 금지. frontend가 `index.html`을 수정 중이니 화면 스크립트는 이번에 돌리지 않는다(U09 재검증은 frontend T-8·T-9 보고 후 별도 지시).
- 끝났다는 기준: 항목별 통과/실패 수, 실패 상세, 확인 못 한 것.
- 보고: reports/qa.md

## T-4 [2026-12-06] API 연결 정식 검증 (frontend T-6 판정)
- 결정(사용자): 준비한 시나리오로 실제 판정을 한다.
- 목표: `reports/frontend.md` 맨 위(T-6)와 backend T-6(Spring Boot 4.2.0 업그레이드 후) 상태를 기준으로 `qa/api-contract.mjs`(P01~P45)와 `qa/run-ui.mjs`(U00~U14)를 임시 서버·임시 DB(포트 3101)에서 실행한다. 실패는 재현 절차와 함께 적고, 스크립트 쪽 오류와 제품 오류를 구분한다. frontend가 적은 "내 실수 1건"(보고의 주의 항목)이 실제로 문제인지도 확인한다. 이전 T-2의 낮음 관찰 3건 현황도 한 줄씩.
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. `index.html`·`server/`는 읽기만(사본으로 실행). 3001 서버는 건드리지 않는다. 임시 서버·DB·Edge 프로필은 끝나면 지운다. 커밋 금지.
- 끝났다는 기준: 항목별 통과/실패 수, 실패 상세, 확인 못 한 것(스크린리더 등)이 보고에 있다.
- 보고: reports/qa.md

## T-3 [2026-12-06] API 연결 검증 시나리오 준비 (frontend T-6 대비)
- 목표: frontend가 화면을 Spring API에 연결하는 중이다(T-6). 끝나는 즉시 돌릴 수 있게 검증 시나리오와 스크립트를 준비한다. `webui/qa/api-scenarios.md`에 시나리오(단계, 기대 결과, 실패 판정)를, `webui/qa/`에 Edge CDP 스크립트가 있으면 같이 둔다. 시나리오: 가입(202)→로그인→캠핑 프로젝트·이슈 11건→이슈 추가·이동·수정·삭제→새로고침 후 유지→로그아웃→401 후 로그인 화면, 이미 있는 이메일로 가입해도 같은 안내, 잘못된 비밀번호와 없는 계정 같은 문구, 5회 실패 후 429 안내, 두 계정 간 데이터 분리, 제안에서 프로젝트 시작(key 충돌 포함), 서버 꺼졌을 때 화면 반응, `file://`로 열면 데모 모드 안내, 최소 폭 1100 안내와 상태 유지, 서버 응답이 느릴 때(대기 표시)와 오류 문구. 서버 기동·임시 DB 방법은 `server/README.md`를 따른다.
- 범위/제약: 쓰기는 `webui/qa/`와 `reports/qa.md`만. index.html·server/는 읽기만. 서버를 띄우면 임시 DB(`DB_FILE`)를 쓰고 끝나면 종료한다. 아직 frontend 작업 중이므로 실제 실행 결과는 판정하지 않고, 스크립트가 있으면 실행 가능 여부만 확인한다. 실행하지 못한 것은 못 했다고 적는다.
- 끝났다는 기준: 시나리오 문서와 실행 방법이 있고 보고에 준비 상태가 적혀 있다.
- 보고: reports/qa.md

## T-2 [2026-12-06] frontend T-2·T-3 재검증 (읽기 전용)
- 목표: frontend 보고(reports/frontend.md의 T-2 최소 폭 안내, T-3 designer 높음·중간·QA 반영)를 실제 조작으로 재검증한다. 항목: 폭 1099/1100px에서 안내 표시·해제와 상태 유지(선택한 프로젝트·열린 패널), 로그인·가입·비밀번호 찾기는 800·375px에서도 정상(카드 max-w), 이슈 패널 열 때 제목 포커스·닫을 때 연 카드로 복귀, 빈 제목 거부 문구와 복원, 사용자 메뉴(aria-expanded, Esc·바깥 클릭, 포커스 복귀), 채팅 role=log, 보드 안내 문구, 유형 아이콘 S/B/T, 사이드바 aria-current, 위험 결과 role=status. 지난번 통과 항목 중 회귀가 없는지도 대표 흐름(로그인→프로젝트 전환→이슈 이동→로그아웃)으로 확인한다.
- 범위/제약: 파일 수정 금지. 시작할 때 index.html을 임시 사본(_t*)으로 복사해 그 사본으로 검증하고, 끝나면 지운다(frontend가 같은 시간에 백로그 문구를 고치고 있을 수 있다. 사본을 뜬 시각을 보고에 적는다).
- 끝났다는 기준: 항목별 통과/실패와 재현 방법. 직접 확인한 것과 못 한 것을 구분한다.
- 보고: reports/qa.md

## T-1 [2026-12-06] 재검증 (읽기 전용)
- 목표: 최근 수정분을 재검증한다. (1) 위험 규칙 v0.2: O3 위험 상향, night/access/tree 항목, 저지대 단독 O1 "검증 필요" 배지. (2) QA #6~#11과 프로젝트 select aria-label. (3) 보안 수정분(로그아웃 초기화, 키보드 접근성, 다이얼로그 role).
- 범위/제약: 파일 수정 금지. 임시 복사본(_t*)은 쓰고 끝나면 지운다. 보드 드래그는 가능하면 실제 마우스 이벤트로 시도하고, 불가능하면 불가능하다고 적는다. 좁은 화면(폭 800 이하)도 한 번 확인한다.
- 끝났다는 기준: 항목별 통과/실패와 재현 방법이 reports/qa.md에 있다.
- 보고: reports/qa.md
