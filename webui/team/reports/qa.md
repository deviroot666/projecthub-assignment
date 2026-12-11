# qa 보고 (맨 위가 최신)

## T-23 보고 (2026-12-08)
- 상태: 완료
- 한 줄 요약: T-43·T-44 이후 서버 단위시험 255개 전부 통과(skip 0), 화면·API 시험 PASS 221 / FAIL 0 / ERROR 0.
- 바꾼 파일: `qa/summary-latest.md`(갱신)만. 원본 `server/`·`index.html` 그대로.
- 결과: `run-gradle-test.ps1`(11:46, 사본에 현재 index.html 포함) 255개 / 실패 0 / skip 0, 규칙 동기화 시험 포함. `run-all`(11:50~12:00): chat-ui 59, proposal-ui 26, check-ask-ui 31, design-ui 26, dev-admin-ui 19, dev-admin 60 = PASS 221 / FAIL 0 / ERROR 0 (OBS·SKIP은 이전과 같은 종류).
- 검증 방법과 직접 확인한 것: 위 스크립트 실행 후 test-results XML 집계와 summary 표 확인. 포트 3171~3173 리스너 없음, 내 임시 폴더 삭제. 사용자 서버(3101, `hub-qa-server`)는 건드리지 않음. 실제 claude 호출·커밋 없음.
- 확인 못 한 것: T-44 로그 한글 깨짐 수정이 실제 서버 로그 파일에서 정상인지는 따로 보지 않음(단위시험 통과만 확인). 다른 세션이 `server/build/`를 쓰는지는 사본에서 돌려 영향 없음.
- master에게 요청: 없음.


## T-21 + T-22 보고 (2026-12-08)
- 상태: 완료
- 한 줄 요약: 서버 단위시험 250개 전부 통과(skip 0, 규칙 동기화 시험 포함), 화면·API 시험 PASS 221 / FAIL 0 / ERROR 0.
- 바꾼 파일: `qa/run-gradle-test.ps1`(새로 만듦), `qa/summary-latest.md`(갱신). 원본 `server/`·`index.html`은 그대로.
- 결과:
  - T-21 `gradlew test` (10:27 사본, 원본 build.gradle Java 17): 249개 / 실패 0 / skip 2. 단 이때는 사본에 index.html이 없어 동기화 시험이 skip이었음(T-22 지적이 맞음. T-20 값도 같은 한계).
  - T-22: 사본 구조를 `hub-qa-gtest\server` + `hub-qa-gtest\index.html`로 바꾸는 `run-gradle-test.ps1` 추가. backend T-42 이후 10:47에 돌려 **250개 / 실패 0 / skip 0**. node 있어서 4096조합 시험도 실행됨.
  - run-all(10:31~10:41): chat-ui 59, proposal-ui 26, check-ask-ui 31, design-ui 26, dev-admin-ui 19, dev-admin 60 = PASS 221 / FAIL 0 / ERROR 0 (OBS 20, SKIP 8은 이전과 같은 종류).
- 검증 방법과 직접 확인한 것: 위 명령을 직접 실행해 test-results XML로 집계. 서버·창·임시 폴더 정리, 3171~3173·3101 리스너 없음 확인. 실제 claude 호출 없음, 커밋 없음.
- 확인 못 한 것: run-all의 서버 사본(bootRun/bootJar)에는 index.html을 부모에 두지 않았음(단위시험이 아니라 필요 없어서). run-all은 T-42 반영 전(10:31) 서버라, T-42 이후 화면 재시험은 안 함.
- master에게 요청: 없음.

## [2026-12-08 10:00~10:45] T-20 JDK 17 + 원본 build.gradle 기준 전체 재시험  (task: T-20)
- 상태: **완료**
- 한 줄 요약: 원본 `build.gradle`(Java 17 툴체인, 패치 없음)로 `gradlew test` **245개 중 실패 0·skipped 2**, `run-all` 전체 **PASS 221 / FAIL 0 / ERROR 0**(chat-ui 59·proposal-ui 26·check-ask-ui 31·design-ui 26·dev-admin-ui 19·dev-admin 60). `summary-latest.md` 갱신.
- 바꾼 파일: `qa/start-server.ps1`, `qa/run-all.ps1`(JDK 17 이 설치돼 있으면 툴체인 치환을 **건너뛰도록** 조건 추가; 17 이 없는 PC 에서만 21 로 치환), `qa/summary-latest.md`. `server/`·`index.html` 안 건드림(모든 빌드는 `%TEMP%` 사본), 실제 `claude` 호출 없음, 커밋 없음.
- 중간에 겪은 일(제품 결함 아님, 기록용):
  1. 첫 `gradlew test` 는 75개 실패 — 사본을 `%TEMP%` 바로 아래에 두면 서버의 시작 점검이 "work-dir 가 저장소(webui)와 겹침"으로 막는다(사본의 부모 폴더=`%TEMP%` 가 시험용 임시 작업 폴더를 품음). 사본을 `%TEMP%\hub-qa-gtest\server` 처럼 한 겹 안에 두면 해소.
  2. 두 번째~네 번째는 61개 실패(`logback ReentryGuard is null` NPE, **JDK 17·21 모두 동일**). 원인은 그 시각 `server/` 의 **작성 중이던 T-40 로그 파일 appender**(`OptionalFileAppender`·`logback-spring.xml`) — FILE appender 를 뺀 사본에선 245개 중 실패 1(그 appender 를 쓰는 `LogMaskRestTest` 하나뿐). 그 사이 backend 가 `logback-spring.xml` 을 고쳤고(10:10), **최신 파일을 다시 복사해 돌린 결과가 위의 0 실패**다. 즉 T-40 이 끝난 상태에서는 통과하지만, backend 보고(T-40)는 아직 안 올라온 시점이다.
  3. 이 PC 에 JDK 17 이 있어 이제 Java 21 치환 없이 Gradle 이 17 을 자동으로 찾는다(위 JDK 불일치 문제 해결). 시험 실행 자체(Gradle·bootJar)는 JAVA_HOME=21 로 돌고 컴파일·테스트만 17 툴체인.
- 요약표(`summary-latest.md`): chat-ui 59 / proposal-ui 26 / check-ask-ui 31 / design-ui 26 / dev-admin-ui 19 / dev-admin 60 — FAIL·ERROR 전부 0, 합계 PASS 221. (OBS 3·9·3·3·3·4, SKIP 4·10·0·0·0·4은 지난번과 같음 — IME 등 사람 확인 항목.)
- backend T-38·T-39, frontend T-35·T-36 반영: `gradlew test` 245개에 backend 의 새 시험(로그 마스킹 등)이 포함돼 통과, frontend 변경분은 run-all 의 화면 시험 전부 통과로 확인(T-35·T-36 전용 항목을 따로 새로 만들지는 않음 → 해당 변경의 세부 문구는 기존 시험이 다루는 범위까지만 확인).
- 정리: 서버(3171·3172·3173)·임시 폴더·LLM 작업 폴더·Edge 프로필·임시 파일 모두 삭제, 리스너 없음.
- 확인 못 한 것: `api-contract`·`chat-contract`·`proposal-contract` 같은 run-all 밖 시험은 안 돌림. server/ 가 작업 중에 바뀌는 점(위 2번) 때문에 "어느 시점의 server/" 를 시험했는지: **10:11 에 복사한 상태**(test)와 run-all 시작 시점(약 10:20) 상태 — 두 시점 사이에 바뀌었을 가능성은 있음.
- master 에게 요청: 없음. (T-40 완료 보고가 오면 `gradlew test` 한 번만 더 돌려 줄 수 있어.)

## [2026-12-08 09:03~09:30] T-19 전체 시험 재실행과 요약표 갱신  (task: T-19)
- 상태: **완료**
- 한 줄 요약: `run-all.ps1` 전체를 스텁 서버 기준으로 재실행, **합계 PASS 221 / FAIL 0 / ERROR 0**. T-18 에서 고친 H07·H11 포함 chat-ui 는 59 PASS·FAIL 0. `qa/summary-latest.md` 갱신.
- 요약표: chat-ui 59 / proposal-ui 26 / check-ask-ui 31 / design-ui 26 / dev-admin-ui 19 / dev-admin(서버 API) 60 — 전부 FAIL·ERROR 0(OBS 3·9·3·3·3·4, SKIP 4·10·0·0·0·4).
- 바꾼 파일: `qa/start-server.ps1`, `qa/run-all.ps1`(둘 다 사본의 `build.gradle` 툴체인 Java **17→21** 치환 추가), `qa/summary-latest.md`. `server/`·`index.html` 안 건드림, 실제 `claude` 호출 없음, 커밋 없음.
- 일어난 일(중요):
  1. **서버 기동이 처음엔 전부 실패했다.** pull 로 들어온 `server/build.gradle` 이 Java 17 툴체인을 요구하는데 이 PC 에는 JDK 21 만 있어 Gradle 이 컴파일러를 못 찾았다(툴체인 다운로드 저장소 없음). 시험 스크립트가 만든 **임시 사본**에서만 21 로 바꿔 해결(원본은 그대로). 다른 PC(17)와 이 PC(21)가 달라서 생긴 문제이고 제품 결함은 아니다. 원본 `server/` 를 이 PC 에서 직접 빌드하려면 같은 문제가 난다 → 17/21 중 하나로 맞출지 master 판단.
  2. **dev-admin(서버 API)** 은 jar 빌드가 같은 이유로 실패해 첫 실행 표에서 비었고, 패치 뒤 `-Only dev-admin` 으로 따로 돌려(60 PASS, 4 OBS, 4 SKIP) 표에 합쳤다(실행 시각이 09:03~09:16 와 다름).
  3. chat-ui **H10** 은 첫 실행에서 ERROR 1(회원가입 버튼을 못 찾음 — 화면이 덜 뜬 시점의 시험 쪽 흔들림)이었고 run-all 이 자동 재실행해 59 PASS 로 통과. 두 번 다 나오는 항목 없음. 표의 "첫 실행에만 나온 항목" 칸에 H10 으로 남김.
- 정리: 서버(3171·3172·3173)·임시 폴더·LLM 작업 폴더·Edge 프로필·임시 파일 모두 삭제, 해당 포트 리스너 없음.
- 확인 못 한 것: `api-contract`·`chat-contract`·`proposal-contract` 등 `run-all` 이 포함하지 않는 시험은 이번에 안 돌림. SKIP 항목(IME 등 사람 확인)은 그대로.
- master 에게 요청: 위 1번(JDK 17 vs 21) 결정.

## [2026-12-07 02:40] T-18 H07·H11 시험을 frontend 결정(T-30)에 맞게 고침  (task: T-18)
- 상태: **완료**
- 한 줄 요약: `chat-ui.mjs` H07·H11 을 frontend T-30 결정 기준으로 고쳐 **두 번 연속 통과**(H07 1/1, H11 8 PASS + IME SKIP 1). 전체 재실행·`summary-latest.md` 갱신은 안 함(지시대로).
- 바꾼 파일: `qa/chat-ui.mjs` (H07·H11 만)
- H07: 기대 문구를 "로그인이 만료됐어요" → **"로그인이 끝났어요"**(`agent/frontend-chat-spec.md` §4, T-30 결정: 화면이 기준). 401 응답을 가로채 전역 안내가 보이는지는 그대로.
- H11(T-30 결정: maxLength 속성 없음, 길이는 화면이 검사):
  - maxLength 속성 없음(-1) — 초과분을 조용히 자르지 않음
  - 2001자: "2001/2000 · 너무 길어요" 표시, 전송 버튼 비활성, 입력이 잘리지 않음(길이 2001)
  - 2000자: "2000/2000" 표시·"너무 길어요" 없음, 전송 버튼 활성, 실제 전송됨(POST chat +1)
  - 한글 IME 조합 중 검사는 CDP 로 흉내 못 내 SKIP 유지(사람 확인).
- 시험 쪽 수정 중 발견: 전송 버튼 셀렉터 `aside button[type=submit]` 는 화면에 없음(`type` 없이 텍스트 "전송"). 처음 실행에서 이 때문에 ERROR 가 났고 텍스트로 찾도록 고침. 같은 낡은 셀렉터가 `chat-ui.mjs` 의 `SEL.send` 상수에 남아 있으나 현재 다른 시나리오는 Enter 키로 보내므로 영향 없음.
- 직접 확인: 갓 띄운 스텁 서버(`start-server.ps1 -Stub`, QA_TAG=-t18, 포트 3171)에서 H07·H11 을 두 번 실행, 두 번 다 같은 결과. 서버 종료·임시 폴더·Edge 프로필 삭제(3171 리스너 없음). 실제 claude 없음, 커밋 없음.
- 한계: `summary-latest.md` 는 T-16 시점 값 그대로(chat-ui FAIL 3 로 적혀 있음, H03 은 T-17·H07/H11 은 이번에 해결). 다음 전체 재실행에서 갱신됨.
- master 에게 요청: 없음.

## [2026-12-07 02:00] T-17 chat-ui H03 시험 쪽 결함 정리  (task: T-17)
- 상태: **완료**
- 한 줄 요약: `chat-ui.mjs` H03 을 고쳐 **갓 띄운 스텁 서버에서 두 번 연속 PASS(4/4)**. H07·H11 은 그대로 FAIL(제품 쪽, 건드리지 않음). `summary-latest.md` 는 갱신하지 않음(전체 재실행 안 함).
- 바꾼 파일: `qa/chat-ui.mjs` (H03 만)
- 결함 원인(시험 쪽): H03 은 메시지를 보낸 뒤 **고정 4.5초 동안만** 말풍선 길이를 표집하고, 길이가 0보다 큰 서로 다른 값의 개수를 셌다. 서버·스텁이 막 떠서 첫 조각이 4.5초보다 늦으면 값이 이미 있던 인사말 길이(95) 하나뿐이라 "여러 단계" 판정이 깨졌다(run-all 두 번 다 같은 모양). 응답 자체는 정상 도착했다(말풍선 2→4).
- 수정: 보내기 전 로그 길이(`base`)를 재고, **첫 증가(base+40 초과)를 최대 25초 기다린 뒤** 4초간 표집하며, 센 값은 `base+40` 을 넘는 것만. 25초 안에 안 오면 FAIL 이 아니라 OBS 로 남기고 FAIL 처리한다(표집 0 → 3단계 미달).
- 직접 확인: 서버를 새로 띄운 직후(`start-server.ps1 -Stub`, QA_TAG=-t17, 포트 3171) H03 을 두 번 실행 — 1회 `111,131,156,…,281`, 2회 `107,127,151,…,276` 로 8단계, 4개 항목 모두 PASS. 같은 서버에서 H07·H11 은 이전과 같이 FAIL(문구 "로그인이 만료됐어요" 불일치, maxLength 속성 없음).
- 한계: run-all 처럼 서버 2개를 동시에 돌리며 부하가 있는 조건에서의 재실행은 하지 않았다(지시대로 전체 재실행 안 함). 그 조건에서 첫 조각이 25초를 넘게 늦는지는 확인 못 함.
- 정리: 서버 종료·임시 폴더·Edge 프로필 삭제(3171 리스너 없음). 실제 claude 없음, 커밋 없음.
- master 에게 요청: 없음. (H07·H11 은 기존 요청서 `qa/frontend-requests-T13.md` 그대로.)

## [2026-12-07 01:35] T-16 전체 시험 모음 재실행·요약 (run-all.ps1)  (task: T-16)
- 상태: **완료** (전체 한 번 끝까지 실행, `qa/summary-latest.md` 표 채움)
- 한 줄 요약: `qa/run-all.ps1` 이 서버 2개(관리자 꺼짐 3171·켜짐 3172)를 창 없이 띄워 6개 시험을 순서대로 돌리고 끝나면 서버·임시 폴더를 모두 정리한다. 합계 **PASS 213 / FAIL 3 / ERROR 0**. 3 FAIL 은 전부 chat-ui(H03·H07·H11), 제품 쪽 2건·시험(환경) 쪽 1건.
- 바꾼/만든 파일: `qa/run-all.ps1`(새), `qa/summary-latest.md`(자동 생성), `qa/frontend-requests-T15.md`(T-15 확인 필요 2건 정리), `qa/proposal-ui.mjs`(프로젝트 선택 select 가 뜰 때까지 기다림)
- 요약표(`summary-latest.md`):
  | 시험 | PASS | FAIL | ERROR | OBS | SKIP |
  |---|---:|---:|---:|---:|---:|
  | chat-ui | 51 | 3 | 0 | 3 | 4 |
  | proposal-ui | 26 | 0 | 0 | 9 | 10 |
  | check-ask-ui | 31 | 0 | 0 | 3 | 0 |
  | design-ui | 26 | 0 | 0 | 3 | 0 |
  | dev-admin-ui | 19 | 0 | 0 | 3 | 0 |
  | dev-admin(서버 API) | 60 | 0 | 0 | 4 | 4 |
- 3 FAIL 제품/시험 구분(두 번 실행해 두 번 다 나온 "안정" 항목):
  1. **H07 "로그인이 만료됐어요" — 제품 쪽(문구 어긋남)**: 화면은 "로그인이 끝났어요. 다시 로그인해주세요.". 명세·시험은 "만료". 어느 쪽이 기준인지 결정 필요(`qa/frontend-requests-T13.md` 1번, 미반영).
  2. **H11 maxLength 2000 — 제품 쪽(또는 명세 확인)**: 입력창에 `maxLength` 속성이 없고 2000자 초과 시 전송만 막는다("2000/2000" 표시는 PASS). 명세가 속성을 요구하는지 결정 필요(요청서 2번, 미반영).
  3. **H03 말풍선 증분 갱신 — 시험(환경) 쪽으로 판단, 원인은 확정 못 함**: run-all 에서는 첫 4.5초 동안 말풍선 길이가 95 로 안 변했다(이후 답은 정상 도착: 말풍선 2→4, POST 1회, 입력창 복구 PASS). 같은 시험이 T-14 에서 단독 실행(서버 준비된 뒤)에는 PASS(길이 95→246). 갓 띄운 서버·서버 2개 동시·뉴스 수집 부하로 스텁 첫 응답이 4.5초보다 늦는 것으로 보이나 이번 서버로 단독 재현은 못 했다. 제품 결함으로 볼 근거는 없음.
- 흔들림: dev-admin-ui A04(로그아웃해도 관리자로 남음 토스트)가 첫 실행에서만 ERROR, 재실행 PASS(19/19). 이전 전체 실행에서는 proposal-ui CU03·CU04(캠프 select 대기)와 design-ui D02 가 첫 실행에서만 흔들렸고 select 대기를 늘려 proposal-ui 는 안정. `run-all.ps1` 은 FAIL/ERROR 가 있으면 자동으로 한 번 더 돌려 "두 번 다 나온 항목"과 "첫 실행에만 나온 항목"을 표에 나눠 적는다.
- 이전 보고 정정: T-15 보고의 design-ui "PASS 28" 은 **26** 이 맞다(합산 착오). 나머지 수치는 같음.
- 실행 방법: `powershell -NoProfile -ExecutionPolicy Bypass -File qa\run-all.ps1` (선택 `-NoJar`, `-Only chat-ui,design-ui`; 부분 실행은 `summary-latest.md` 를 그 시험만 담은 표로 **덮어쓰므로** 전체 요약이 필요하면 옵션 없이 돌린다). 약 22분, dev-admin 은 jar 빌드 포함.
- 검증 방법과 직접 확인한 것: 전체 실행 로그(SUMMARY 줄 6개)와 `summary-latest.md` 표를 직접 읽음. 끝난 뒤 3171·3172·3173 리스너 없음, `hub-qa-*` 임시 폴더·Edge 프로필 삭제 확인. 실제 claude 실행 없음, 커밋 없음.
- 못 한 것: H03 단독 재현(서버가 이미 종료됨), proposal-ui SKIP 10·chat-ui SKIP 4 시나리오, 스크린리더.
- master 에게 요청: H07 문구·H11 maxLength 결정을 frontend 에 전달. `qa/frontend-requests-T15.md`(설계 한도 고정 3회·개발 단계 데모 select) 전달.

## [2026-12-07 04:00] T-15 설계 단계 화면 시험 (frontend T-27 기준)  (task: T-15)
- 상태: **완료**
- 한 줄 요약: 새 `qa/design-ui.mjs` **PASS 28 / FAIL 0 / ERROR 0 / OBS 4**(D01~D09). 실제 Spring 설계 API(스텁 claude 의 `des_*` 시나리오)로 만들기·승인·버리기까지 돌렸다. 제품 결함 없음, 확인 필요 2건.
- 바꾼/만든 파일: `qa/design-ui.mjs`(새), `qa/start-server.ps1`(스텁 구성에 `app.llm.design-enabled=true`, `design-daily=50`, `design-global-daily=300` 추가)
- 실행 조건: `start-server.ps1 -Stub -Port 3171`(QA_TAG=-t15, 창 없음), 헤드리스 Edge, 실제 claude 없음. 진입은 가로챈 제안(generate)으로 프로젝트를 만든 뒤 "다음 단계: 설계 만들기". 스텁 시나리오는 "원하는 점"에 `SCEN=des_ok` 처럼 적어 고름. 끝나서 서버 종료·임시 폴더·Edge 프로필 삭제.
- 결과:
  - D01 시작 화면: 안내·10~25초·90초, "오늘 설계는 3번까지…(지금 N번)", 0/300·maxLength 300, 서버 모드에 데모 시나리오 select 없음.
  - D02 정상(des_ok): POST designs 1회·body.note, "설계가 만들어졌어요", 모듈·문서·이슈 구역, 승인 전 이슈 6개 불변.
  - D03 승인: dialog·프로젝트 키 안내, 키 입력 전 [승인] 비활성→일치 뒤 활성, POST approve 본문 `confirmKey`+`contentHash`(64자), 승인 뒤 이슈 6→12, "설계를 승인했어요 … 개발 시작" 화면.
  - D04 버리기: "이 설계를 버릴까요?"·되돌릴 수 없어요, [설계 버리기]→POST discard 1회→시작 화면.
  - D05 꺼짐(503): "AI 설계가 꺼져 있어요"+프로젝트·이슈 그대로, [설계 만들기] 비활성.
  - D06 한도(429 design_day)·busy(409)·형식 실패(502)·시간 초과(504): 각각 확정 문구, 코드명 비노출.
  - D07(d17 형식 실패, 스텁 des_bad_stack): "설계를 만들지 못했어요 … 오늘 횟수 1번을 썼어요" + 다시 시도·나중에.
  - D08(d14 제외): 지시문 같은 기존 이슈 1개 → "지시문처럼 보이는 말이 들어 있는 기존 이슈 1개는 AI에게 보내지 않았어요."
  - D09 렌더(des_dirty): script 0, 외부 링크 없음, 실행 흔적 없음.
- 시험 쪽 문제(고침): D06 에서 케이스별 가입 이메일이 겹쳐 가입이 막혔던 것(`'d06'+name.length` 가 같은 값) → 이메일에 상태 코드 추가.
- OBS(확인 필요):
  1. 화면은 하루 한도를 **고정 3회**로 보여 준다(PIPE_DAILY). 이번 서버는 `design-daily=50` 인데도 "3번까지" 라고 나옴 → 서버 설정을 바꾸면 화면 문구와 어긋남. 서버가 한도를 응답에 주거나 화면을 서버 값에 맞출지 결정 필요(기본 3회라 지금은 일치).
  2. 설계 승인 뒤 개발 단계 화면에 **"데모: 다음에 보여줄 결과" select**(결과 보기·시간 초과로 실패·폴더 밖…)가 서버 모드에서도 보인다. 개발 단계가 아직 데모라서일 수 있음(frontend 보고: 승인 뒤 개발 단계는 데모). 의도라면 문구로 "데모"임을 분명히.
  3. D09: `main` 안에 `<b>` 1개 있음 — 제품 UI 의 굵은 글씨로 보이며 모델 설명 글자가 요소가 된 증거는 없음(script 0·링크 0).
- 못 한 것: des_unknown_key·des_paths·des_cycle·des_deploy·des_inject 시나리오(서버 검증은 `DesignApiTest`가 덮음)의 화면 표시, 저장된 설계안 복원(`GET …/designs` 를 화면이 안 씀), 취소 중 느린 응답, 덧붙이기(`existing_id`) 카드 흐름(`EXID=` 마커 필요), 승인 409 `design_changed` 화면, 하루 3번 실제 소진, 스크린리더.
- master 에게 요청: OBS 1(한도 고정 3회)·OBS 2(개발 단계 데모 select) 결정을 frontend 에 전달.

## [2026-12-07 03:00] T-14 점검 설명(이유 물어보기) 화면 시험  (task: T-14)
- 상태: **완료**
- 한 줄 요약: 새 `qa/check-ask-ui.mjs` **PASS 31 / FAIL 0 / ERROR 0 / OBS 3**(K01~K11). T-13 요청서 미해결 항목 확인: 해결됨 3(H03·H08·H12는 시험 쪽 문제였음), **미반영 2**(H07 문구, H11 maxLength). `chat-ui.mjs` 전체 **PASS 52 / FAIL 2 / SKIP 4**.
- 바꾼/만든 파일: `qa/check-ask-ui.mjs`(새), `qa/chat-ui.mjs`(스텁 마커를 `[[STUB:x]]` → `SCEN=x` 로 교체, H08 중지 버튼 탐색, 라벨 문구)
- 실행 조건: 스텁 서버 `start-server.ps1 -Stub -Port 3171`(QA_TAG=-t14, 창 없음), 헤드리스 Edge, 실제 claude 없음. 끝나서 서버 종료·임시 폴더 삭제(3171 리스너 없음).
- check-ask-ui 결과(명세 `agent/check-explain-spec.md` §5·§8):
  - K01 체크 0개면 버튼 없음, 체크하면 생김 / K02(E14) 누르면 질문 채움·입력창 포커스·자동 전송 0, 칩 "점검 결과 기준: 위험 · 7점"+`해제`(aria-label), 연속 누름 시 쓰던 글 유지 / K03 전송 본문 `camp-safety`·`checked:[river,rain,kids]`(점수·등급은 안 보냄)·history 0, 답변 라벨 "점검 기준 위험 · 7점", 면책 한 줄 정확히 1번(중복 없음), 전송 뒤 칩 사라짐 / K04(E15·E16) 체크 변경 뒤 "이전 점검 기준: 위험 · 6점 (체크가 바뀌었어요)", 보낸 값은 누른 시점, 입력창 비우면 칩 사라짐 / K05 해제 뒤 `planner`·assessment 없음 / K06 응급 고정 한 줄+빨간 띠 / K07 거절: 점검 전용 안내 "캠핑 안전 점검과 관련된 질문을 해주세요."(A1), `[거절]` 표식 비노출 / K08 오류(500) 뒤 다시 시도도 `camp-safety`·같은 checked(C-9) / K09 프로젝트 전환 시 칩 해제(C-10) / K10 AI 꺼짐: `aria-disabled`+보조 글 "AI 설명은 지금 쓸 수 없어요."+눌러도 안 채워짐+119 고정 한 줄(C-7) / K11 `<script>`·마크다운 이미지 0.
  - OBS: 거절·응급 답변에도 "점검 기준 주의 · 3점" 라벨과 면책 한 줄이 붙음(의도인지 확인 바람), 체크 변경 시 stale 칩 점수는 누른 시점 값.
- T-13 요청서(`qa/frontend-requests-T13.md`) 반영 여부:
  1. H07 401 문구: **미반영**(화면 "로그인이 끝났어요", 시험·명세 "로그인이 만료됐어요").
  2. H11 maxLength: **미반영**(속성 없음, 초과 시 전송 막힘·"2000/2000" 표시는 정상).
  3. H03 증분 갱신 / H08 중지 문구 / H12 대기 안내: **제품 문제 아니었음**. 시험이 낡은 스텁 마커 `[[STUB:…]]` 를 써서 느린 응답이 안 만들어졌던 것. `SCEN=stream_slow`·`slow_init` 로 고치자 모두 PASS(H08 은 배치 실행에서 한 번 흔들렸고 단독·재실행 PASS → 타이밍 민감).
  4. A05(관리자 모드 새 프로젝트 버튼)는 이번에 안 다룸.
- 못 한 것: 실제 모델 응답(R1~R6)과 응급 문장의 모델 글자 일치는 호출 필요라 안 함. 응답 중 보관(queued)된 점검 질문의 `as` 전달 시험. 스크린리더 낭독·키보드 순회. 서버 쪽 E5·E7·E8(backend).
- master 에게 요청: frontend 에 H07 문구·H11 maxLength 결정 재요청. 거절·응급 말풍선에도 점검 라벨·면책이 붙는 것이 의도인지 designer 확인.

## [2026-12-07 01:30] T-13 proposal-ui 보강 재시험 + 관리자 모드 화면 시험  (task: T-13)
- 상태: **완료** (남은 시험 항목은 아래 "못 한 것")
- 한 줄 요약: `proposal-ui.mjs` **PASS 26 / FAIL 0 / ERROR 0 / SKIP 10**, 신규 `dev-admin-ui.mjs` **PASS 19 / FAIL 0 / OBS 3**. T-12 의 FAIL·ERROR 는 전부 **시험 쪽 문제**(셀렉터·보드 선택)였고 제품 결함은 없음.
- 바꾼/만든 파일: `qa/proposal-ui.mjs`(셀렉터 확정, PU06·PU08·CU02·CU07·CU08 구현, 프로젝트 선택 도우미), `qa/dev-admin-ui.mjs`(새), `qa/start-server.ps1`(`-Admin` 옵션: 사본 `config/application.properties` 에 `app.dev-admin=true`), `qa/frontend-requests-T13.md`(frontend 요청서)
- 실행 조건: 스텁 서버 2개를 창 없이 띄움 — 3171(꺼짐), 3172(`-Admin` 켜짐), QA_TAG=-t13/-t13a, 실제 claude 없음, 끝나서 둘 다 종료·삭제(리스너 없음).
- 시험 쪽 원인(T-12 FAIL/ERROR):
  - 제안 화면 버튼: 이름은 "프로젝트 제안 받기"/"다시 제안받기", 제안 카드는 `article` 이 아니라 `main details`(index.html 2526행), 채팅 카드만 `article`. 사이드 메뉴 버튼이 먼저 잡혀 엉뚱한 곳을 눌렀음.
  - 프로젝트 선택은 버튼이 아니라 `select`(옵션 글자 = short "캠프"). 그래서 CAMP 보드가 선택되지 않아 삭제 카드가 안 생겼음.
  - 관리자 모드의 아바타 aria-label 은 "사용자 메뉴 (관리자 모드)".
- proposal-ui 이번 결과: PU02(502·504·503 문구, 네트워크 끊김), PU03, PU05(렌더 보안), PU06(서버가 고친 키 보조 글·배지), PU07(프로젝트 1·이슈 6 순차), PU08(이미 쓰는 키: POST 0건·문구), CU01~CU04(구분자 비노출, 카드 2/4개, 삭제 카드에 보드 제목, "AI 의견:" 평문), CU07(삭제 재확인 문구·포커스 [취소]·Esc 취소·DELETE 0), CU08(삭제 제외 안내·변경 요청 3건). SKIP 10(PU04·PU09~PU11·CU05·CU06·CU09~CU12)은 아직 절차만 있음. CU11 은 lib 가 SSE 가로채기를 못 해 막혀 있음.
- 관리자 모드 화면(frontend T-22) PASS: 로그인 화면 없이 앱, 띠 `role=region` "관리자 모드(로컬)"+시연 전 끄라는 문구·맨 위, `me.devAdmin===true` 반영, 아바타 "관", 메뉴 "관리자(로컬)·로그인 없이 쓰는 중"·남는다는 안내, 이메일 비노출, [끄는 방법] 펼침/접힘(aria-expanded)·인자·APP_DEV_ADMIN 안내, 로그아웃해도 로그인 화면 안 가고 토스트, 꺼진 서버에선 띠·"관" 없음, 헤더 없는 직접 변경 호출 401.
- 못 한 것: SKIP 10개 시나리오, A05 화면 경로 헤더 확인(새 프로젝트 버튼 못 찾음), chat-ui 의 H03·H08·H12 재시험(T-12 의 미확정 3건, 이번엔 안 돌림), 스크린리더 낭독.
- 주의: PU02 의 "role=alert" 확인은 `[role=alert],main [role=status]` 중 30자 넘는 텍스트로 넓혀서 판정했다(503 은 제품이 alert 가 아니라 status 로 보여 줌 — `err.kind==='off'`). 의도라면 명세 문구 정리 필요.
- master 에게 요청: `qa/frontend-requests-T13.md` 를 frontend 에 전달(문구 어긋남 2건·확인 필요 3건). 다른 세션이 `start-server`/`stop-server` 를 쓸 때는 `QA_TAG` 를 붙이게 해 주세요(공유 폴더 삭제 방지).

## [2026-12-07 00:10] T-12 화면 회귀 시험 실행 (스텁 서버)  (task: T-12)
- 상태: **일부 완료** — chat-ui 실행·판정함. proposal-ui 는 가로채기 8개만 돌고 나머지는 시험 준비물(셀렉터·보드 시드)이 덜 돼 판정 못 함. 관리자 모드 화면은 **못 함**.
- 한 줄 요약: `chat-ui.mjs` **PASS 49 / FAIL 5 / SKIP 4 / OBS 3**(스텁 서버 3171, 실제 claude 없음). `proposal-ui.mjs` **PASS 4 / FAIL 5 / ERROR 2 / SKIP 15**(대부분 시험 쪽 문제). 제품 결함으로 확정한 것은 없음, 문구 어긋남 2건·확인 필요 3건.
- 바꾼/만든 파일: `qa/chat-ui.mjs`(start 에서 쿠키 비우기, H03 길이 표집을 로그 전체로, H08 중지 버튼 텍스트로 찾기), `qa/proposal-ui.mjs`(start 쿠키 비우기), `qa/start-server.ps1`·`qa/stop-server.ps1`(스텁 작업 폴더·임시 폴더 이름에 `QA_TAG` 붙임)
- 실행 조건: `start-server.ps1 -Stub -Port 3171` (QA_TAG=-t12), JDK 17, 화면은 현재 `index.html`(관리자 모드 코드 포함), 헤드리스 Edge. 서버는 끝나서 종료·삭제함(3171 리스너 없음, 임시 폴더·Edge 프로필 삭제).
- 먼저 겪은 문제 2가지(결과에 영향):
  1. 첫 실행에서 시험 스크립트가 같은 Edge 프로필 쿠키를 재사용해 두 번째 시나리오부터 가입 버튼을 못 찾음 → 시나리오마다 쿠키 비우도록 수정.
  2. **다른 세션의 `stop-server.ps1` 이 공유 이름 `hub-qa-llm-work` 를 지워** 내 스텁 서버의 `chat/status` 가 `available:false` 로 바뀜(llm start failed IOException). 서버를 재기동해 해결, 이후 작업 폴더·임시 폴더 이름에 QA_TAG 를 붙이도록 스크립트 수정(다른 세션도 QA_TAG 를 써야 안전).
- chat-ui 결과(재기동 뒤):
  - PASS: H01 켜짐 표시, H02 고지·저장소 비저장, H05 오류 문구 11종 모두 확정 문구·코드명 비노출, H06 네트워크 끊김, H09 로그아웃 뒤 섞임 없음, H10 렌더(script·img·a·on* 0), H15 role=log·role=alert, H03(말풍선 1+1, POST 1회, SSE), H12 자동 전송 POST 2회, H08 멈춘 뒤 더 안 늘고 재전송 가능.
  - FAIL(원인 구분):
    - H07 401 안내: 화면 문구는 "로그인이 끝났어요. 다시 로그인해주세요."(index.html 146행). 시험·명세는 "로그인이 만료됐어요". **문구 어긋남** → frontend 또는 명세 정리 필요.
    - H11 maxLength: 입력창에 maxLength 속성 없음(`CHAT_MAX=2000` 으로 초과 시 `over` 처리, "2000/2000" 표시는 PASS). 명세가 maxLength 를 요구하는지 확인 필요.
    - H03 증분 갱신 ≥3단계: 로그 길이 95→104 로 2단계뿐(`slow-ok` 스텁의 델타 수가 적은 듯). **판정 불가**, 스텁 델타 수 확인 필요.
    - H08 "응답을 멈췄어요": 화면에 중지 버튼(텍스트 "중지", 3537행)과 문구(3410행)는 있음. 시험이 중지 시점에 버튼을 못 찾아 Esc 경로로 갔음 → **시험 타이밍 문제**로 보이며 미확정.
    - H12 "이전 응답이 끝나면 보낼게요": 코드엔 있음(3482행), 시험이 순간 표시를 놓친 것으로 보임 → 미확정.
  - SKIP 4: H04(대기열), H13(응급 마커 없음), H14(file://), H11 IME 는 사람이 확인.
- proposal-ui 결과:
  - PASS 4: PU05 렌더(스크립트·이미지 0, 위험 스킴 링크 없음), PU03 "5회" 문구, CU01 ACTIONS 구분자·nonce 가 화면에 안 보임, CU04 b/a/img/script 0.
  - FAIL/ERROR는 시험 준비물 문제: PU02(오류 role=alert 문구를 시험이 못 찾음, "다시" 버튼 셀렉터 미확정), PU07(만들기 버튼 SEL 미확정), CU01 카드 2개 기대인데 1개(시험이 CAMP 보드·이슈를 화면 쪽에서 만들지 않아 삭제 제안이 안 생김), CU03·CU04 도 같은 이유(CU04 "AI 의견:" 라벨은 index.html 3312행에 있음). SKIP 15 는 절차만 있는 항목.
- 관리자 모드 화면(frontend T-22): `index.html` 에 `devAdmin`·`AdminBanner`·사용자 메뉴 보조 글이 들어와 있으나, **서버를 `--app.dev-admin=true` 로 띄워 화면을 시험하지는 못함**(이번엔 스텁 서버만 사용, jar 도 T-11 뒤 삭제). 다음에 하려면 jar 를 다시 빌드하거나 `start-server.ps1` 에 관리자 모드 옵션이 필요.
- 확인 못 한 것: 위 판정불가·미확정 항목, 관리자 모드 화면, proposal-ui 의 상호작용 시나리오 15개(실제 서버 스텁 경로 포함).
- master 에게 요청: (1) frontend 에 H07 문구("만료" vs "끝났어요")와 H11 maxLength 정리 요청, (2) 다른 세션도 스크립트 실행 때 `QA_TAG` 를 쓰게 안내(공유 폴더 삭제 방지), (3) 다음 지시로 "proposal-ui 셀렉터 확정 + CAMP 보드 시드" 와 "관리자 모드 화면 시험(서버 옵션 포함)" 허용 여부 결정.

## [2026-12-06 23:10] T-10 QA 서버 스크립트 창 없이 실행 + T-11 개발 관리자 모드 시험  (task: T-10, T-11)
- 상태: **완료** (T-11 은 외부에서 못 하는 4건 SKIP 명시)
- 한 줄 요약: T-10 창 없는 기동·종료(자식 java 포함) 확인. T-11 `qa/dev-admin.mjs` **PASS 60 / FAIL 0 / OBS 4 / SKIP 4** (꺼짐·켜짐·기동 거부 구성 모두).
- 바꾼/만든 파일: `qa/start-server.ps1`, `qa/stop-server.ps1`, `qa/stop-server-only.ps1`, `qa/restart-server.ps1`(T-10), `qa/dev-admin.mjs`(새, T-11)
- T-10 결과:
  - `Start-Process -WindowStyle Hidden` + 로그를 `server.log`/`server.err.log` 파일로. pid 는 `%TEMP%\hub-qa-server-<포트>.pid`.
  - 종료는 `taskkill /T /F`(pid 파일 + 포트 리스너)로 gradle·서버·스텁 java 까지 트리째. 임시 사본·`hub-qa-llm-work` 삭제.
  - `.ps1` 에 UTF-8 BOM 필요(없으면 PS 5.1 이 cp949 로 읽어 한글 주석이 줄바꿈을 삼킴). 복사는 robocopy 대신 `Copy-Item`.
  - 주의: start 스크립트 출력을 파이프(`| Select`)로 받으면 자식이 파이프를 물고 있어 안 끝날 수 있음 → 파일 리다이렉트 사용.
  - 확인: 기동→READY→종료 후 리스너·관련 프로세스·임시 폴더·pid 파일 없음.
- T-11 결과 (서버는 `server/` 사본에서 bootJar 로 만든 jar 를 `java -jar` 로 임시 포트 3161·임시 DB 로 창 없이 띄움, 실제 claude 미실행):
  - 꺼짐: 쿠키 없음 401, me 에 devAdmin 없음, 예약 도메인(.invalid/.localhost) 가입 202·로그인 401, 환경변수/-D/SPRING_APPLICATION_JSON 로는 안 켜짐, 켜짐 로그 줄 없음.
  - 켜짐(`--app.dev-admin=true`): 쿠키 없이 me 200 devAdmin:true, 프로젝트·이슈 CRUD 가능, 일반 사용자와 데이터 분리(404), X-Hub-Client 없거나 web 아니면 401, 관리자 이메일 로그인 401·가입 202, 로그인 시간차 없음(94/94/95ms), Host 위조 400, Origin 외부 GET 401·POST 403, Origin null·Sec-Fetch-Site(cross/same-site) 거부, 프록시 헤더 11종 모두 401, chat 은 503 llm_unavailable, 거절 로그 사유별 1줄 축약·80자 절단, 기동 WARN 1줄(바인딩·출처).
  - 기동 거부 PASS: 0.0.0.0·`::`(인자/환경변수/JSON), cors-origins, forward-headers, remoteip, cookie-secure, prod 프로필, exec.enabled.
  - 리소스에 `app.dev-admin=true` 0건.
- OBS: ADM03a2 관리자 첫 켜짐 시 예시 프로젝트 PRJ 시드됨(Q-48② 결정 대기). ADM11e Sec-Fetch-Site cross-site **변경**은 명세 "403"이 아니라 401(거부는 됨, 코드 차이만). ADM18h Host localhost·[::1] 은 허용(200).
- SKIP(외부 HTTP로 불가, backend 단위시험 몫): ADM12 원격 주소 비루프백, ADM18 루프백 변형 주소(서버가 127.0.0.1 에만 바인딩), ADM24f ssl·커넥터 2개, ADM19 관리자 이메일 선점 DB(DB 직접 조작 필요).
- 시험 설계 메모: 거절 로그는 사유별 분당 1줄이라 ADM26 은 다른 origin 거절 시험보다 먼저 실행해야 함(스크립트 반영 완료).
- 검증 방법과 직접 확인한 것: `node qa/dev-admin.mjs --jar <bootJar> --port 3161` 2회 실행(1회차 FAIL 2 = 위 로그 제한 순서 문제로 시험 수정, 2회차 FAIL 0). 종료 후 3161 리스너 없음, 임시 폴더 삭제.
- master 에게 요청: 없음(Q-48② 시드 결정, 명세 T-ADM-11 문구(403→401 허용) 정리만 확인 바람).

## [2026-12-06 21:00~22:15] T-8 채팅 서버 계약 시험 — 스크립트 실행 (Node v26.14.0 설치 후)  (task: T-8)
- 상태: **완료** (아래 항목이 아래쪽 20:40 보고의 T-8 부분을 대체한다. 그 보고의 "Node 없음" 표현은 낡은 것)
- 한 줄 요약: `chat-contract.mjs` **AI 꺼짐 PASS 29 / FAIL 0**, **스텁 구성 PASS 43+4 / FAIL 0**(C41~C45·C53 은 서버를 새로 띄워 따로 실행해 5개 모두 PASS). 제안·ACTIONS 틀 `proposal-contract.mjs` 도 같이 실행: `--part off` 4/4, `--part act` **27 통과 + AC23 1건은 내 스크립트 기대값 오류(고침, 재실행 통과)**. **제품 결함 0건.**
- 실행 조건: `server/` 사본(`%TEMP%` 하위), JDK 17.0.19, 포트 **3141**(3101 은 다른 세션이 쓰는 듯해 피함), 임시 DB. 스텁 = 서버 시험용 `StubClaude`(java.exe). 실제 `claude` 실행 0회. 끝나고 서버·DB·work-dir·임시 파일 삭제, 3001/3141/3199 리스너 없음.
- 결과(케이스 ↔ stub-test-spec 번호):
  - **AI 꺼짐**(`chat-contract.mjs`): C01~C30 중 판정 29건 전부 PASS(C05 관찰 1). 우선순위 401→Host→503→400 확인(C09·C10·C11~C23 이 503). C24 415·C25 413·C26 400·C27 405·C28 403 PASS. 이어서 `proposal-contract --part off`: PA01~PA04 4/4 PASS.
  - **스텁**(`--stub`): C01~C40 전부 PASS(C36 관찰: 델타 합 끝에 `\n`이 있고 `done.text` 는 없음 — 화면은 `done.text` 로 교체하므로 명세대로). C31~C35 SSE 헤더·이벤트 열(#7j), C38 camp-safety footer, C39 JSON 폴백, C40(#8) 프레임 주입, C46(#13) 링크 제거, C47 이메일·경로 마스킹, C48(#5) 동시 2번째 429 busy, C49(#9) 끊으면 슬롯 반환, C50·C51 동시 12요청 중 queued 5·503 `llm_busy` 5(+Retry-After, retryAfterSec)·성공 7, C52(#11b) 31번째 429 `burst`, C55(#12) 계정 격리 PASS.
  - **따로 실행한 것**(각각 서버 새로): C41(#1·#3) `llm_timeout`, C45(#2) `llm_bad_output`, C42(#7a) 도구 init 거부, C43(#7e) init 없음, C44 CLI 오류 → 모두 `llm_unavailable`/해당 코드 PASS, C53 `quota_high` 다음 호출 503 `llm_quota_exhausted` PASS.
  - **SKIP(판정 안 함) 4건**: C56(스텁 `last-run.json`·argv·env), C57(로그 카나리아), C58(서버 종료 시 자식 정리), C59(샘플 드리프트) — 경로·절차가 필요하거나 backend 단위 시험 몫.
  - `proposal-contract --part act`(제안 ACTIONS, 스텁): AC01~AC25b 27 PASS(위 20:40 보고의 curl 확인과 같은 결과를 스크립트로 재확인). AC23 은 스텁이 되돌려 주는 구분자 줄이 출력 정제로 `<<>>`가 되는데 내 기대값이 `name=history`를 찾아서 FAIL 이었다 → 기대값을 고쳐 PASS(스크립트 쪽 오류, 제품 정상: history 안 가짜 블록이 통째로 제거됨).
- 명세와 구현이 어긋난 곳(20:40 보고 1~3 에 추가): ④ `llm_quota_exhausted` 의 `details.retryAfterSec` 가 스텁 `resetsAt`(2100년) 때문에 **2,305,883,123초**로 내려온다 — 실제 CLI 는 현실적 값을 주겠지만 서버가 상한(예: 24시간·7일)을 두는 게 안전. 화면은 큰 값을 시각으로 바꾸다 깨지지 않게 방어 필요(backend·frontend 에 전달 요청).
- 못 한 것: `--part prop`(제안 생성 `prop_*`, 한도 5회/일: 모의 RSS+스텁 조합 필요), PA05·PA10·PA13, 화면 스크립트(`chat-ui.mjs`, `proposal-ui.mjs`; frontend 구현 뒤), C56~C59. 
- QA 도구 쪽 문제(제품 아님): `start-server.ps1` 는 이 PC 에서 불안정했다 — ① `cmd` 가 `gradlew.bat` 를 못 찾음(`.\` 필요, 고침) ② WMI 분리 실행 대신 `Start-Process` 로 변경 ③ `robocopy` 대신 `Copy-Item` 으로 변경 ④ 그런데도 `-Stub` 모드에서 사본에 `server/` 대신 `qa/` 파일이 복사되는 원인 불명 현상이 남음(분리한 첫 12줄은 정상). 이번 실행은 그 단계들을 스크립트 밖에서 같은 순서로 직접 수행했다(결과에 영향 없음). 도구를 고치는 일은 별도로 남겨 둔다.
- master에게 요청 / 결정 필요: 위 ④ retryAfterSec 상한 → backend. `--part prop` 시험과 화면 시험은 frontend 구현 뒤 지시 대기.


## [2026-12-06 20:40~21:25] T-8 채팅 서버 계약 시험 + T-9 제안 카드 시나리오 준비  (task: T-8, T-9)
- 상태: **일부 완료** — T-8 은 `chat-contract.mjs` 를 **실행하지 못했다**(이 PC 에 Node.js 가 없다). 대신 같은 사양을 curl 로 직접 확인했다. T-9 는 준비 완료(실행은 안 함).
- 한 줄 요약: 서버(Spring Boot 4.2.0, JDK 17 사본)는 AI 꺼짐·스텁 두 구성 모두 임시 포트 3101 에서 정상 기동했고, curl 로 확인한 약 50건 중 **제품 결함 0건**. 명세와 어긋난 곳은 사소한 3건. 스크립트 판정(C01~C59 PASS/FAIL 집계)은 Node 가 생기면 한 번에 돌린다.
- 바꾼/만든 파일(`qa/` 안만): `proposal-contract.mjs`(새, 제안 API·ACTIONS 틀), `proposal-ui.mjs`(새, 제안 화면·카드 틀), `api-scenarios.md`(제안·ACTIONS·카드 절 추가), `start-server.ps1`(JDK 를 `QA_JDK`→`JAVA_HOME` 순으로, `bin` 복사 제외, **스텁 구성에 `allow-test-cli=true` 추가·work-dir 를 `%LOCALAPPDATA%` 로 이동** — 이전 스크립트가 구현보다 먼저 만들어져 서버 기동 검사에 걸렸다), `stop-server.ps1`(work-dir 경로), `mock-rss.mjs`(`MOCK_SCEN` 환경변수로 제목에 스텁 마커 끼움, 안 주면 기존과 동일). `server/`·`index.html` 은 안 건드림. `claude` 실행 0회.
- 실행 조건: `server/` 사본을 `%TEMP%\hub-qa-server*` 에 복사해 `bootRun`(JDK 17.0.19, toolchain 17). 3001 안 건드림. 사본 시각은 backend 가 동시에 고치고 있어 20:50 경 시점의 파일. 끝나고 서버·임시 DB·work-dir·임시 파일 전부 삭제, 3001/3101/3199 리스너 없음 확인.

### T-8 결과 (curl 직접 확인, 스크립트 아님. 케이스 번호 ↔ `stub-test-spec` 번호)
| 구성 | 케이스(스텁 번호) | 판정 |
|---|---|---|
| AI 꺼짐 | C01·C02 비로그인 401, C03 status `available:false`+limits+notice, C07·C08(#11a) 잘못된 Host 400 `invalid_host`, C27 GET 405, C29·C30(#11d) 503 `llm_unavailable`(SSE 요청도 일반 JSON, 내부 정보 없음), PA01·PA03·PA04(제안 API 401·503·`{days:9}` 도 503) | **통과** (확인 13건) |
| AI 꺼짐 | 우선순위: 401 → Host → 503 → 400 (C09 없는 프로젝트·C11 빈 메시지가 404/400 이 아니라 503) | 명세(backend 결정)대로 **통과**. 단 C24 text/plain→415, C26 깨진 JSON→400, C28 다른 Origin→403 은 503 보다 **먼저** 나온다(필터 단계) — 관찰 |
| 스텁 | C31~C34 SSE: 200 `text/event-stream;charset=UTF-8`·`meta`→`delta`×2→`done`, `done` 필드 text·footer(null)·truncated·suspected·emergency·refusal·actions | **통과** (`queued` 는 대기열이 안 차서 못 봄) |
| 스텁 | C39 JSON 폴백 `{message:{role:"agent",text,footer,truncated,emergency,refusal,actions}}` | 통과 |
| 스텁 | C38 camp-safety: `done.footer` 3줄(면책)이 서버 문자열 | 통과(`checked:["river","rain","kids"]` 로 호출됨) |
| 스텁 | C40(#8) 프레임 주입: 델타 안 `\n\nevent: done`이 가짜 done 을 안 만듦(done 1개) | 통과 |
| 스텁 | C46(#13) `unsafe`: 링크가 `[링크 제거]`로 | 통과. C47 `pii`: 이메일·경로 → `[숨김]`·`[경로 숨김]` | 통과 |
| 스텁 | C48(#5) 같은 사용자 동시 2번째 → **429** `rate_limited` `{kind:"busy",scope:"user",retryAfterSec:5}`+`Retry-After: 5` | 통과(스텁 명세의 "429 vs 503" 미정이 429 로 정해진 것 확인) |
| 스텁 | C49(#9) 클라이언트가 끊은 뒤 바로 재호출 200(슬롯 반환) | 통과 |
| 스텁 | C52(#11b) 사용자 10분 30회(시험 구성)를 넘기면 429 `kind:"burst",scope:"user"`+`retryAfterSec`(우연히 확인) | 통과 |
| 스텁 | C41(#1·#3) `silent_after_init`→ SSE `meta`, `:hb`, `error llm_timeout`(한국어 문구, 내부 정보 없음) | 통과 |
| 스텁 | C45(#2) `flood_noline`→ `error llm_bad_output` / `err_500`→ `llm_unavailable` / C42(#7a) `bad_tools`→ `meta` 없이 바로 `error llm_unavailable` | 통과 |
| 스텁 | 초기화 거부 뒤 쿨다운: 이어서 정상 요청도 503, `status.available:false`(C54 관찰) | 명세대로 |
| 스텁 | 입력 검증(스트림 시작 전 400 + `details.field`): 빈 메시지·모르는 mode·camp-safety 인데 assessment 없음·모르는 최상위 필드(system)·history role=system, planner 에 assessment | 통과 |
| 스텁 | 소유권: 남의 projectId·없는 projectId → 같은 404 | 통과 |

**못 한 것(스크립트 미실행으로 판정 안 함)**: C04~C06 세부, C10, C12~C14·C17~C23(검증 경계값: 2000/2001자·history 11개·64KB 413 등), C25, C35·C36 정밀 단정, C43·C44, C50·C51(동시 12요청 `queued`·`llm_busy`), C53(사용률 선제 차단 `quota_high`), C55 격리, C56~C59(스텁 `last-run.json`·로그 카나리아·종료 정리). 한 번 쓴 사용자는 한도·쿨다운이 걸려 일부는 서버를 새로 띄워야 한다. **Node.js 설치(`winget install OpenJS.NodeJS.LTS`)가 허락되면 `node chat-contract.mjs` / `--stub` 로 C01~C59 전체를 한 번에 판정한다.**

### 명세와 구현이 어긋난 곳 (결함이라기보다 문서 정정 대상)
1. `server/README.md`: "15초마다 `: ping` 주석 줄" ↔ 실제는 `:hb`(콜론 뒤 공백 없음). 화면이 주석 줄을 무시하면 영향 없음.
2. `done.text` 는 델타 합과 **끝 개행이 다르다**(델타 `…도와드릴게요.\n`, done `…도와드릴게요.`) — 명세 "다르면 `done.text`로 교체"에 맞는 동작이라 문서에 이 사실만 추가하면 됨(C36 관찰).
3. 초기화 거부(`bad_tools`)는 `meta` 없이 SSE 200 에 `error` 만 온다. README 이벤트 열 `queued→meta→delta→done|error` 에 "meta 전에 error 가 올 수 있음"을 적는 게 안전(화면 `frontend-chat-spec` 의 상태 기계에 영향).
4. (QA 쪽 오류, 고침) `start-server.ps1 -Stub` 가 `allow-test-cli`·work-dir 규칙을 몰라서 서버가 기동 검사에서 죽었다(`cli-name`/`prefix-args`/work-dir 겹침). 스크립트를 고침. 이 실패는 제품 결함이 아니라 설정 오류.
5. `stop-server.ps1` 은 포트 리스너만 죽이고 gradle 부모 `cmd`/`java` 를 남긴다(이번엔 수동으로 정리). 임시 폴더가 안 지워지는 원인이 될 수 있어 다음에 손볼 예정.

### T-9 결과 (준비만, 실행 안 함)
- 추가한 시나리오: **API 59개 판정 + 관찰 8개**(`proposal-contract.mjs`: 제안 PA01~PA21, ACTIONS AC01~AC25b), **화면 23개**(`proposal-ui.mjs`: 제안 화면 PU01~PU11, 카드 CU01~CU12 — 본문 구현 8, 절차만 15). 요구된 항목 대응: 제안 API 스키마·키 형식(`keyFixed`)·nid 출처·사용자당 5회/일·동시 1·AI 꺼짐 503 / ACTIONS nonce 정확 일치·맨 끝 1개·뒤 텍스트 폐기·2블록·전각·제로폭·델타 노출 없음·`done.text` 블록 제거본·`done.actions` 검증분 / history 위조·남의 projectId·다른 프로젝트 id / 카드 projectId 고정·삭제 재확인·적용 중·실패·이미 바뀜 / `target` 제목이 서버값(P1)·`reason` 평문.
- 스크립트 틀 경로: `webui/qa/proposal-contract.mjs`, `webui/qa/proposal-ui.mjs`. 시나리오 표와 실행 설정은 `qa/api-scenarios.md` 맨 아래 "제안 API·채팅 ACTIONS·제안 카드 시나리오".
- 실행 시 필요한 설정: JDK 17(`JAVA_HOME`), **Node.js 22+**, Edge(화면). 구성 3가지 — 꺼짐(`--part off`), 스텁(`-Stub`, `--part act`), 스텁+모의 RSS(`MOCK_SCEN=<prop_*> node mock-rss.mjs` + `-Stub -Mock`, `--part prop --scen <이름>`; 스텁이 뉴스 제목의 `SCEN=` 마커로 고르므로 `prop_*` 시나리오마다 서버를 새로). 사용자당 10분 30회 한도에 주의.
- 직접 확인한 것: ACTIONS 파싱은 curl 로 스텁 서버에 실제로 호출해 **통과** — `act_ok`(삭제+추가, `target.title`=보드 실제 제목 "Second issue QA", 본문은 블록 제거본), `act_all4`(4종), `act_html`(`reason`의 HTML·URL·이메일 → "중복 문의 [숨김]"), `act_badnonce`·`act_trailing`·`act_two`·`act_fake_mid`(본문 "예시예요:"만 남음)·`act_fullwidth`·`act_zerowidth`·`act_leak` → 액션 `[]`, `act_missing_id`·`act_other_project` → `[]`, `act_title_lie` → `[]`, `act_many` → 5개, `act_deletes` → 삭제 2개, `act_target` → 지정한 id 만(다른 프로젝트 채팅에서 CAMP-2 → `[]`), SSE `act_ok` 의 델타·비-done 이벤트에 `<<<`·`ACTIONS`·`nonce` 0건, history 안 가짜 블록 → 액션 `[]`이고 모델 입력(stdin_dump)에서 블록 통째로 제거(`old\n` 만 남음). 제안 API 는 AI 꺼짐(401·503)만 확인. **제안 생성(`prop_*`)·한도 5회/일은 모의 RSS+스텁이 필요해 실행 못 함.**
- 확인 못 한 것: ① 위 스크립트 실행 자체(Node 없음; 문법은 Edge 로 파싱만 통과) ② `prop_*` 전부와 PA05(뉴스 없음 409)·PA10(5회/일)·PA13(동시) ③ 화면 셀렉터(`SEL`)는 추정, frontend 구현 후 확정 필요 ④ SSE 를 만드는 화면 시험(CU11 등)은 `lib.mjs` intercept 에 Content-Type 옵션이 필요 ⑤ designer 시안 PNG 는 열어 보지 않음(문서 기준) ⑥ 스크린리더·IME.
- master에게 요청 / 결정 필요: **Node.js LTS 설치 허락**(없으면 T-8 스크립트·T-9 실행 불가; `winget install OpenJS.NodeJS.LTS`, 설치는 사용자 몫이거나 허락 필요). 설치 후 "T-8 스크립트 실행" 한 줄 지시를 주면 C01~C59 를 정식 판정한다. 위 어긋남 1~3 은 backend 에 전달 부탁(문서 수정 수준).

## [2026-12-06 16:44~16:57] T-7 화면 재검증 (frontend T-8~T-11, 채팅 제외)  (task: T-7)
- 상태: 완료
- 한 줄 요약: **제품 실패 0건.** 회귀 U00~U14 94/94, 새 시나리오 U15~U19 통과 70/70(사전 점검 U00 판정 포함, 스킵 1), 모의 RSS 장애 U20 5/5. U09(응답 지연 대기 표시)는 이번에 통과로 바뀜.
- 바꾼/만든 파일: `qa/run-ui.mjs`(U15~U20 추가), `qa/api-scenarios.md`(U15~U20 표). `index.html`·`server/` 안 건드림. 서버 3001 안 건드림.
- 실행 조건: `index.html` 수정 시각 **16:41:32**(PC 시계)의 파일을 서버가 그대로 내려준 것(사본 아님, 실행 중 바뀌었으면 그 시점 파일). 임시 서버 3101·임시 DB(Boot 4.2.0). U20만 모의 RSS 3199 + `start-server.ps1 -Mock`(FeedSource 사본 패치). 끝나고 서버·DB·Edge 프로필·모의 서버·임시 파일 전부 삭제, 3101/3199 리스너 없음.
- 결과:

| 범위 | 판정 |
|---|---|
| 회귀 U00~U14 (이전 94개 판정 그대로) | **94/94 통과**, 관찰 25 |
| U09 응답 지연(재검증) | **통과** — 3초 지연 중 대기 표시(문구+`aria-busy`), Enter 2번에도 POST 1회, 이슈 1번만, 로그인 지연 중 버튼 대기 표시 |
| U15 가입 흐름 | 통과 — 새·기존 이메일 안내 문구 동일(`가입 요청을 받았어요. 로그인해 주세요.`), 자동 로그인 없음(login 요청 0), 문구가 존재 여부를 말하지 않음, 가입한 계정으로 로그인 성공 |
| U16 점검 시안 | 통과 — 점검 전·양호(1점)·주의(4점, 먼저 할 일 강풍→나무)·위험(O3, 119 띠)·위험+검증 필요(5점, 출발→배수)·경보(8점, 대피+119 띠, 경보→하천→진입로)·**강풍경보 단독 본문**(frontend 가 못 눌러 봤던 곳)·경계 2점 양호/3점 주의·근거 보기(거제·용인 없음)·footer 3문장·"물어보기"(문장 채움+포커스, 전송 없음)·단정 문구 없음 |
| U17 뉴스(실제 수집) | 통과 — 상태줄 "출처 8곳 중 8곳 성공"이 서버와 일치, 기사 100건 링크 전부 http(s)·`noreferrer`·"(새 창에서 열림)", 분류 칩 건수=서버 집계(사회 38·기타 48·정치 6), 필터 `aria-pressed`, 새로고침 202 → 바로 429 "방금 가져와서 지금은 새로고침할 수 없어요. 약 5분 뒤에…" |
| U18 뉴스(응답 주입) | 통과 — 부분 실패(6곳) 배너·"자세히" 사유가 문구(서버 오류·응답 형식 오류·연결 차단·시간 초과·요청 거부·알 수 없는 오류)이고 **코드 원문 안 보임**(`weird_<b>…` 포함), 전체 실패+이전 데이터("오래된 정보일 수 있어요"), 데이터 없음 실패("다시 시도"), 오늘 0건, 첫 수집 전, 위험 데이터(`javascript:`·`data:` URL 기사 2건은 링크 없이 "출처 확인 필요", 태그는 글자로, 이상 분류·날짜·400자 제목에서 안 깨짐) |
| U19 렌더 G19 | 통과(스킵 1) — 이슈 제목·설명(상세 패널)·가입 이름에 `<script>`·`<img onerror>`·`![a](https://…)`·`[클릭](javascript:…)`·`<b>`: 목록·패널·헤더·사이드바 안 script/img/a 0, `window.__x` 없음, innerHTML 에 이스케이프 안 된 `<script>` 없음, 새로고침 후 동일, 콘솔 오류 0. 스킵: 프로젝트 이름·소개 입력 |
| U20 모의 RSS 장애 | 통과 — 4곳 장애(503·깨진 XML·DOCTYPE·허용 밖 리다이렉트)를 실제 수집으로 만들고 UI 새로고침 → "출처 8곳 중 4곳을 가져오지 못했어요", 사유 문구 서버 오류/응답 형식 오류×2/연결 차단, 코드 원문 없음, 기존 기사 100건 유지 |

- 실패 재현: 없음. 스크립트 쪽 오류는 이번 실행에서 두 번 났다(U20 첫 실행은 서버가 모의 모드로 안 떠 있던 내 순서 실수, 정규식 오타) — 고쳐서 위 결과가 최종.
- 관찰(판정 아님):
  1. 점검 시안 화면에는 거제·용인·청도·"9건" 문구가 점검 시안 영역에 없다(frontend 가 "범위 밖에 남겼다"고 한 `CAMP.background`·제안 `why`·PRJ-6/10 설명은 이번에 안 열어 봄 → 확인 못 함).
  2. 새로고침 직후 상태줄에 `⟳` 만 보이는 순간이 있다(가져오는 중 문구는 버튼 쪽에 있음). 실제 서버에선 약 10초.
  3. 이전 실행에서 Edge 임시 프로필 3개가 `%TEMP%` 에 남아 있었다(run-ui 가 오류로 끝난 실행의 잔여물로 추정). 이번에 모두 삭제. 재발하면 정리 로직을 손보겠다.
- 확인 못 한 것: ① 새로고침 성공 후 "신규" 배지·진행률(5분 한도 때문에 모의 서버에서도 한 번뿐) ② 로그아웃 실패 배너는 이전 U11 에서만 확인 ③ 프로젝트 이름·소개의 G19 ④ 스크린리더·한글 IME·모바일 폭 ⑤ 15초 시간 초과 화면(응답 지연 주입은 U09 방식만 해서 뉴스 15초는 안 돌림) ⑥ 새 색 대비 재계산 ⑦ 채팅 화면(지시대로 제외).
- master에게 요청: 없음. 채팅(backend T-8·frontend T-11 3번) 끝나면 `chat-contract.mjs`/`chat-ui.mjs` 실행 지시를 줘.

## [2026-12-06 16:50~17:20] T-6 채팅 API·화면 시나리오 준비 (준비만, 실행 안 함)  (task: T-6)
- 상태: 완료(준비). 실행·판정은 하지 않음.
- 한 줄 요약: 채팅 API 케이스 59개(`C01~C59`)와 화면 시나리오 15개(`H01~H15`, 오류 문구 11종 포함) + 스크립트 틀 2개를 준비했다. 문법 확인만 했고 **한 번도 실행하지 않았다**.
- 바꾼/만든 파일: `qa/chat-contract.mjs`(새, API 틀), `qa/chat-ui.mjs`(새, 화면 틀), `qa/api-scenarios.md`(채팅 절 추가). 그 밖은 안 건드림(`index.html`·`server/` 읽기도 안 함, `agent/` 문서 3개만 읽음). `claude` 호출·서버 기동 없음.
- 시나리오 구성:
  - `chat-contract.mjs`: C01~C30은 AI 꺼짐(기본 구성)에서 판정 — 비로그인 401, Host 변조 400, 없는/남의 프로젝트, 입력 검증(2000자·history 10개·role·모르는 필드·64KB·415·깨진 JSON), Origin 403, 꺼짐 503 형식. C31~C59는 `--stub` — SSE 이벤트 열·프레임 주입·JSON 폴백·시간 초과·init 거부·동시 2번째 429(busy)·대기열 503·사용자 한도·선제 차단·계정 격리. C56~C59는 SKIP(스텁 폴더·로그 경로 필요).
  - `chat-ui.mjs`: 증분 갱신, 오류 문구 11종(요청 가로채기로 주입, `frontend-chat-spec §4` 문구와 대조), 네트워크 끊김, 401 배너, 취소(abort), 로그아웃 중 응답 섞임, 보안 렌더링 G19, 2000자, 응답 중 전송 1개, 접근성. H04·H13·H14는 틀만.
- 실행 시 필요한 서버 설정: (A) 기본 `app.llm.enabled=false` / (B) `enabled=true` + `app.llm.cli-path`=임시 폴더의 스텁 `claude.exe`(서버·repo·작업 폴더 밖) + 시험용으로 `total-timeout-sec=2`·`init-timeout-sec=1`·사용자·전역 한도·대기열 하향. 임시 서버(3101)·임시 DB 방식은 기존과 같고, 가입 한도 때문에 (B) 실행마다 서버를 새로 띄우는 걸 권장. 순서는 `api-scenarios.md` 채팅 절 맨 아래.
- 확인 못 한 것: ① 스크립트 실행 자체(문법만 확인) ② 스텁 실행 파일·서버 설정 키 이름 — backend T-8 이 만들기 전이라 `stub-test-spec` 의 이름(`app.llm.cli-path`, `total-timeout-sec`, `init-timeout-sec`)을 그대로 썼다 ③ 화면 셀렉터(`SEL`)는 추정 — frontend T-11 후 확정 필요 ④ `camp-safety` 의 `assessment.checked` 규칙 ID(빈 배열로 둠) ⑤ IME·스크린리더·실제 모델 응급 문구.
- 명세에서 발견한 구멍(구현 전에 정해야 할 것): (a) 스텁 명세에 `emergency`·camp-safety footer 마커가 없어 H13·`done.emergency` 판정 불가 → 마커 추가 요청. (b) AI 꺼짐일 때 검증 오류(400)와 503 중 무엇이 먼저인지 정해져 있지 않음(C10b 에서 관찰만). (c) 같은 사용자 동시 2번째 요청이 429(busy)인지 503인지 명세가 둘로 갈림(stub-test-spec #5 는 "확정 필요"). (d) `chat.notice` 문구가 api-proposal(`status.notice`)과 frontend-chat-spec 에서 다름(화면 문구가 최종이라고 적혀 있음).
- master에게 요청: backend T-8·frontend T-11 끝나면 알려줘(실행 지시). 위 (a)~(c) 결정 필요.

## [2026-12-06 16:20~16:45] T-5 뉴스 API 검증 시나리오 작성 + 실행  (task: T-5)
- 상태: 완료
- 한 줄 요약: 뉴스 시나리오 61개 추가(서버 계약 P46~P81 36개 + 모의 수집 M01~M25 25개), **실제 수집 81/81·모의 수집 25/25 통과**, 제품 결함으로 볼 건 없고 **관찰 3건**(분류 오탐 "정당한"→정치, 한겨레·SBS 발행시각 없음, 빈 요약 30%).
- 바꾼/만든 파일: `qa/api-contract.mjs`(P46~P81 추가), `qa/news-mock.mjs`(새, M01~M25), `qa/mock-rss.mjs`(새, 모의 RSS 서버), `qa/start-server.ps1`(`-Mock`·`-MockPort` 추가), `qa/stop-server.ps1`, `qa/api-scenarios.md`(뉴스 절 추가). `index.html`·`server/` 안 건드림(모의 모드는 `%TEMP%` 사본의 FeedSource 만 고침). UI 스크립트는 안 돌림.
- 실행 조건: 임시 서버 포트 3101·임시 DB·Spring Boot 4.2.0, 두 번 기동(① 실제 RSS 8곳 그대로 ② 모의 RSS `127.0.0.1:3199` + 사본 패치). QA 가 외부로 직접 요청한 건 없고, 서버가 소스당 1초 간격으로 돈 것뿐.
- 결과:

| 범위 | 판정 |
|---|---|
| 실제 수집 + `api-contract.mjs` 전체 | **81/81 통과** (기존 P01~P45 + 뉴스 P46~P81). 8개 소스 전부 ok |
| 모의 수집 `news-mock.mjs` M01~M25 | **25/25 통과** |
| 서버 계약 (모의 서버 상대) | 80/81 → 실패 1건은 내 스크립트 가정(직전 실행이 새로고침해서 429, 제품은 정상). 기준 고쳐 재실행 통과 |

  통과 항목 요지: 비로그인 401(목록·새로고침), 응답 필드·타입(id·cat·title·sum·url·src·publishedAt·keywords·alsoIn / sources 8개 / keywords 5개 항상), cat 6종, url 은 http/https 만(javascript:·data:·ftp:·`//evil` 기사는 목록에서 제외), sum 140자·태그 제거, 중복 없음, 카테고리·키워드 필터, limit·days·date 검증 400(SQL 조각 포함), 새로고침 202 → 바로 다시 429 + Retry-After 299, 다른 계정도 전역 한도, 405, 같은 링크(utm·cp)는 1건·같은 사건은 `alsoIn` 으로 묶임, 분류·키워드 규칙, 소스 부분 실패(503·깨진 XML·DOCTYPE·허용 밖 리다이렉트)는 해당 소스만 `ok=false`+`lastError`(http_503·parse_error·blocked_host, 내부 정보 없음), 304 는 실패 아님, 다른 소스·이전 기사 유지, XXE 내용 응답에 없음, 조건부 요청·User-Agent·1초 간격 확인.
- 관찰(판정 아님, backend 참고):
  1. **분류 오탐**: 실제 기사 "…‘귀족노조’?…“정당한 세수로…”" 가 **정치**로 분류됨. `politicsWords` 의 "정당" 이 "정당한"에 걸림. 단어 경계(정당 뒤 "한/하" 제외 등) 필요. 실제 수집 100건 중 정치 7건에서 이 1건만 오탐으로 보임.
  2. **발행시각 없는 피드**: 한겨레(24건)·SBS 는 `publishedAt` 이 전부 같은 시각(수집 시각으로 보임)이라 정렬이 의미 없고 "n분 전" 표시가 실제와 다를 수 있음.
  3. 실제 100건 중 **요약(sum) 빈 항목 30건**(한겨레 등 설명 없는 피드). 화면에서 빈 요약 처리 필요(frontend 확인 사항).
  4. 키워드 칩 n(겨울 폭우 20)이 `limit=100` 목록에서 키워드 붙은 항목 수(2)와 다름 — 칩 n 은 목록 상한과 무관한 전체 집계로 보임. 의도면 문제 없음.
  5. 모의 데이터 120건 중 86건만 남음: 제목 2-gram 유사도 묶기 때문이라 상한 100은 "100 이하"까지만 확인.
- 검증 방법과 직접 확인한 것: 위 스크립트를 실제로 실행해 출력 확인(`node api-contract.mjs`, `node news-mock.mjs`). 실제 수집 결과의 분류 표본(정치·사고·날씨 기사 제목)은 눈으로 확인. T-4 잔여물: 3101/3102/3199 리스너 없음, `%TEMP%` 의 `hub-qa*`·`qa-t*` 파일 없음, QA 가 띄운 Edge·cmd 없음(남아 있는 java 는 backend 의 server/ bootRun·test 라 안 건드림).
- 확인 못 한 것: ① 호스트 허용 목록(고정 7개·https)과 실제 호스트로의 SSRF 차단은 모의 모드가 허용 목록을 우회한 사본이라 직접 검증 못 함(`blocked_host` 로 간접 확인만). ② 15분 주기 재수집·5회 실패 백오프는 시간이 길어 안 돌림. ③ 뉴스 화면(UI)은 frontend 작업 중이라 안 봄 — T-8/T-9 뒤 U09 재검증 필요. ④ 실제 기사 분류 정확도는 표본 눈 확인뿐.
- master에게 요청: 관찰 1(정당 오탐)을 backend 에 전달할지 판단. 나머지는 frontend T-8/T-9 끝나면 알려주면 UI 재검증함.

## [2026-12-06 16:05~16:25] T-4 API 연결 정식 검증 (frontend T-6 + backend Boot 4.2.0)  (task: T-4)
- 상태: 완료
- 한 줄 요약: 서버 계약 45/45 통과, 화면 94개 판정 중 제품 실패 **1건**(응답이 느릴 때 대기 표시 없음)이고 나머지는 통과. 첫 실행의 실패 7건은 스크립트 오류라 고쳐서 다시 돌려 통과.
- 바꾼/만든 파일: `webui/qa/run-ui.mjs`(삭제 확인 단계 처리), `webui/qa/lib.mjs`(요청 가로채기 중복 등록 버그 수정). `index.html`·`server/`는 읽기만(서버는 사본을 `%TEMP%`에서 실행). 임시 서버·DB·Edge 프로필·로그 전부 삭제, 포트 3101 비었음, 3001은 안 건드림.
- 실행 조건: 시작 16:05(PC 시계). 서버는 `server/`를 사본으로 떠서 **Spring Boot 4.2.0 + Gradle 9.9.3 래퍼**로 기동(`build.gradle` 확인), 임시 DB, 포트 3101. 화면은 그 서버가 `/`로 내려주는 원본 `index.html`(실행 중 frontend 수정분이 있다면 그 시점 파일).
- 결과:

| 범위 | 판정 |
|---|---|
| 서버 계약 `api-contract.mjs` P01~P45 | **45/45 통과** (Boot 4.2.0에서도 가입 202 동일 본문, 쿠키 HttpOnly·Lax, 두 계정 분리 404, 429+Retry-After 등 이전과 동일) |
| 화면 `run-ui.mjs` U00~U14 (`--kill-server`로 서버 실제 종료·재기동 포함) | 판정 94개: **통과 93 / 실패 1**, 관찰(OBS) 25, SKIP 0, ERROR 0 |

  U00~U14 항목별: U00 연결 사전점검 통과 · U01 가입202→로그인200→캠핑·이슈 11건, 쿠키 HttpOnly, 저장소에 비밀 없음 통과 · U02 빈 제목 거부, 추가 201, 상세 편집 7개 필드 서버 일치(PATCH 1회로 모아 보냄), **실제 마우스 드래그**→move 200→서버 done, 삭제(확인 단계 거침) 서버 11건 복귀 통과 · U03 새로고침 후 로그인·데이터 유지, 로그아웃 200, 이후 me·projects 401, 재로그인 데이터 유지 통과 · U04 쿠키 삭제 뒤 추가 → 401 → 로그인 화면("로그인이 끝났어요. 다시 로그인해주세요."), 이전 데이터 안 보임 통과 · U05 이미 있는 이메일+다른 비밀번호 가입 202 → 로그인되지 않음, 틀린 비밀번호와 없는 계정 문구 동일, 존재 여부 안 밝힘 통과 · U06 401×5 → 429, "약 15분 뒤에 다시 시도해주세요."(올바른 비밀번호도 429로 잠김) 통과 · U07 두 계정 분리(화면·서버·404·채팅) 통과 · U08 제안 시작 201, 프로젝트 2개, 이슈 5건 서버 저장·새로고침 유지, 오래된 화면에서 같은 key 시작 → 409, 서버 중복 없음, "프로젝트 키 SAF가 이미 있어요. 목록을 새로 불러왔어요." 통과 · U10 500/400/502 HTML/연결 실패 모두 안내 토스트, `undefined` 등 없음, 서버에 실패 건 저장 안 됨, 오류 뒤 정상 추가 통과 · U11 서버 종료 중 "서버에 연결하지 못했어요.", 화면 이동 가능, 재기동 뒤 DB 유지 통과 · U12 `file://` 데모 안내·데모 로그인·11건 통과 · U13 최소 폭 1100/1099/800/1300/375 안내·상태 유지·세션 유지 통과 · U14 XSS(`<img onerror>`) 글자로만 표시, 새로고침 후 동일 통과.
  - **실패 1건 (제품): U09 응답이 느릴 때 대기 표시 없음 — 중간.** 재현: 이슈 추가 요청이 3초 걸리게 한 뒤 백로그에서 제목 입력 후 Enter. 기대: 대기 표시(문구·`aria-busy`·`disabled`). 실제: 입력칸이 바로 비워지고 3초 동안 화면에 아무 표시도 없다가 이슈가 나타남(`aria-busy` 없음, 비활성 요소 없음). 사용자는 입력이 사라진 줄 알 수 있다. frontend가 "목업과 달라진 동작 2번"으로 이미 적은 것과 같은 현상이고, 중복 전송은 막힘(POST 1회, 이슈 1건). 로그인·가입·제안 시작은 지연 중 버튼 잠김/대기 표시가 있어 통과.
  - 스크립트 오류였던 것(제품 결함 아님, 수정함): ① U02 삭제 3건 — 삭제가 패널 안 확인 단계("삭제할까요?" + 삭제/취소)를 거치는데 스크립트가 대화상자 role만 찾아 확인을 못 누름 ② U10 4건 — 요청 가로채기를 케이스마다 다시 걸 때 이전 핸들러가 남아 뒤 케이스의 요청이 서버로 그냥 나감(서버에 14건 저장). 두 건 모두 고친 뒤 U02·U09·U10을 다시 돌려 U09만 실패.
- frontend가 적은 "내 실수 1건" 확인: **실제로 있었던 일로 보인다.** 내 T-3 임시 서버의 java PID가 31568이었는데(내 서버 로그에 "Started App … 31568" 기록), frontend가 "종료했다"고 적은 PID 31436·31568·23440에 포함된다. 그 서버가 T-3 도중에 사라진 것도 겪었다(그때는 부모 셸 종료 탓이라 판단했는데 원인이 둘 중 무엇인지는 확정 못 함). 영향: 내 쪽은 서버를 WMI 분리 방식으로 다시 띄운 뒤로 이번 T-4 내내 안 끊겼고 3001 서버는 이번에 안 건드렸다. 남은 java는 내가 띄운 것만 확인했고, 다른 세션(backend·security)의 서버·데몬이 같은 일로 끊겼는지는 내가 알 수 없다(각 세션 확인 필요).
- T-2 낮음 관찰 3건 현황:
  1. 최소 폭 안내 화면에 포커스할 요소 없음 — **그대로.** 1000px에서 안내 안의 포커스 요소 0개, Tab은 body에 머묾(`inert` 적용). 의도된 동작이라 문제는 아님.
  2. 보드 키보드 이동 기능 없음 — **그대로.** 안내 문구("카드를 열어 상태를 바꿀 수 있어요. 마우스로 끌어서 옮길 수도 있어요.")와 카드를 열어 상태 select로 바꾸는 방법만 있음.
  3. 유형 아이콘 S 글자 대비 — **해결.** 배경이 green-700(rgb 21,128,61)이고 글자는 흰색으로, frontend가 계산한 5.02:1과 일치하는 색(색값만 확인, 대비비는 재계산 안 함).
- 검증 방법과 직접 확인한 것: Edge 헤드리스 + CDP로 실제 마우스·키 이벤트, 실제 마우스 드래그, `/api` 요청·응답 코드 로그, 요청 가로채기(지연·500·400·502·연결 실패 주입), 서버 프로세스 실제 종료·재기동(`--kill-server`), 화면 값과 서버 값 직접 대조(페이지 안 `fetch`).
- 확인 못 한 것: 스크린리더 낭독(오류 토스트가 읽히는지, `aria-live`), 실제 창 리사이즈·모바일, 쿠키 `Secure`(HTTPS), 두 탭 동시 수정의 409 `conflict`(frontend도 따로 처리 안 했다고 적음, 이번 시나리오에 없음), `Host` 헤더 검증(수동), 오류 토스트가 사라지는 시간·포커스 이동, 실제 느린 회선(주입으로만).
- master에게 요청 / 결정 필요:
  1. U09(느릴 때 대기 표시)를 고칠지 결정. 고친다면 frontend에 "이슈 추가 중 입력칸 아래 '추가 중…' 표시 또는 낙관적 추가"를 시키면 됨.
  2. 다른 세션 서버가 끊겼을 수 있으니 backend·security에 확인할지 결정(frontend 보고의 PID 3개 중 하나가 내 서버였다는 점은 위에 적음).
  3. 이 스크립트를 앞으로도 쓰려면 `webui/qa/`를 정식 보관 위치로 둘지(커밋 여부는 사용자 결정).

## [2026-12-06] T-3 API 연결 검증 시나리오·스크립트 준비  (task: T-3)
- 상태: 완료 (준비만. 정식 실행·판정은 하지 않음)
- 한 줄 요약: `webui/qa/`에 시나리오 문서와 서버 계약 스크립트(45개), 화면 시나리오 스크립트(U00~U14, 15개)를 만들었고 둘 다 실제로 돌아가는 것까지 확인했다. 정식 판정은 frontend T-6 끝난 뒤.
- 바꾼/만든 파일 (전부 `webui/qa/`): `api-scenarios.md`, `api-contract.mjs`, `run-ui.mjs`, `lib.mjs`, `start-server.ps1`, `stop-server.ps1`, `stop-server-only.ps1`, `restart-server.ps1`. `index.html`·`server/`는 읽기만 했고(서버는 사본을 `%TEMP%`에 떠서 실행) 임시 서버·DB·Edge 프로필·로그는 모두 지웠다.
- 결과 (준비 상태):

| 항목 | 상태 | 비고 |
|---|---|---|
| 시나리오 문서 | 있음 | `api-scenarios.md`: 실행 4줄, 시나리오별 단계·기대·실패 판정, 화면이 지켜야 할 selector 약속, 못 하는 것 |
| 서버 계약 스크립트 | 실행 확인 | `api-contract.mjs` P01~P45. 임시 서버에 돌려 스크립트가 끝까지 도는 것과 기대값이 서버 README와 맞는 것을 확인(45/45). 화면과 무관해서 바로 재사용 가능 |
| 화면 스크립트 | 실행 확인 | `run-ui.mjs` U00~U14. 지시한 항목 전부 포함: 가입202→로그인→캠핑·11건, 이슈 추가·**실제 마우스 드래그**·수정·삭제, 새로고침 유지, 로그아웃·401, 같은 문구(열거 방지), 429, 두 계정 분리, 제안 시작·key 충돌, 서버 꺼짐, `file://` 데모 안내, 최소 폭 1100, 지연(대기 표시)·오류 문구, XSS |
| 임시 서버 | 실행 확인 | `start-server.ps1`(임시 DB, 포트 3101, 3001은 안 씀)·`stop-server.ps1`·`restart-server.ps1`. 서버는 Windows에서 부모 셸이 끝나면 같이 죽어서 WMI로 분리 실행하도록 고쳤다 |
| 실제 판정 | 안 함 | frontend가 작업 중이라 실행 결과(PASS/FAIL)는 이 보고에 적지 않음. 스크립트가 끝까지 도는지(ERROR 없음)만 확인했고, 그 과정에서 스크립트 쪽 문제 3건(시나리오마다 로그인 쿠키 초기화, 가입 한도 회피용 서버 재기동, 동일 계정 재가입 판정 방식)은 고쳤다 |

- 검증 방법과 직접 확인한 것: Windows에서 `start-server.ps1`로 임시 서버를 띄워 `api-contract.mjs`를 돌렸고, `run-ui.mjs`를 전체 1회 + 일부 시나리오를 다시 돌려 `ERROR`(스크립트 오류) 0건이 되는 것까지 확인했다. 화면이 그 시각에 이미 API에 연결되어 있어서 U00~U14 모두 의미 있는 경로를 탔다.
- 확인 못 한 것(스크립트·시나리오에 못 담은 것): 실제 서버 프로세스 종료 시나리오(U11 `--kill-server`)는 실행해 보지 않음(기본 모드의 연결 실패 주입만 확인). `Host` 헤더 검증은 Node `fetch` 한계로 자동화하지 않았고 수동 명령만 문서에 적음. 실제 창 리사이즈·스크린리더·포커스 링 모양·HTTPS 쿠키 `Secure`는 로컬 자동화로 못 봄.
- 주의: 가입이 IP당 10회/시간 제한이라 `api-contract.mjs`를 연속 3번 넘게 돌리거나 `run-ui.mjs`를 서버 재기동 없이 반복하면 가입 단계가 실패한다. `run-ui.mjs`는 시작할 때 서버를 같은 DB로 재기동해 한도를 비운다(기본). 정식 실행은 서버를 새로 띄운 직후 `api-contract.mjs` → `run-ui.mjs` 순서로.
- master에게 요청 / 결정 필요:
  1. frontend T-6 끝났을 때 알려 주면 정식 실행한다(약 5~8분, 서버 기동 1~2분 별도).
  2. frontend에 전달할 것(질문): 이슈 삭제 UI가 이번 범위에 있는지(없으면 U02 삭제 단계는 SKIP으로 남음), 화면의 오류·안내를 `role=alert`/`role=status`로 표시해 달라는 점(스크립트가 이 속성으로 문구를 읽음).

## [2026-12-06] T-2 frontend T-2·T-3 재검증  (task: T-2)
- 상태: 완료
- 한 줄 요약: 지시한 항목 전부 통과, 실패 0건. 회귀 없음. 낮음 관찰 3건만 남김.
- 바꾼/만든 파일: 없음(읽기 전용). 검증 사본 `index.html`을 **15:26:43**(PC 시계)에 scratchpad로 복사해 그것으로 검증하고, 사본·스크립트·프로필·Edge는 모두 삭제·종료함. (`webui/_t.html`이 남아 있는데 내가 만든 게 아니라서 건드리지 않았어.)
- 결과 (항목별):

| 항목 | 판정 | 재현·근거 |
|---|---|---|
| 최소 폭 1100 / 1099 | 통과 | 1100px 안내 없음, 1099px "화면 폭이 좁아요. 1100px 이상으로 넓혀 주세요. 작업 중이던…" 표시(`role=status`). 1000·800·375px도 표시. 1100·1300px로 되돌리면 해제 |
| 상태 유지 | 통과 | 프로젝트 p1·백로그·열린 패널 ALM-2·채팅 입력 "보존 테스트"가 1099/800/375 왕복 후에도 동일. 안내 중 본체 `inert`=true, 해제 후 false. 안내 중 Tab은 본체로 못 들어감(activeElement가 body에 머묾) |
| 로그인·가입·비밀번호 찾기 800·375px | 통과 | 안내 없음, 가로 넘침 없음. 800px 카드 200–600, 375px 카드 16–359(양옆 여백 16px), scrollWidth = 폭 |
| 패널 열 때 제목 포커스 | 통과 | 행에서 Enter → 포커스가 "이슈 제목" 입력. 마우스 클릭으로 열어도 동일 |
| 패널 닫을 때 연 카드로 복귀 | 통과 | Esc → 연 백로그 행(ALM-3), ✕ → ALM-4 행. 보드에서 상태를 바꿔 카드가 다른 열로 옮겨진 뒤 Esc → 새 위치의 카드로 포커스 |
| 패널 role | 통과 | `role=complementary`, `aria-modal`·`role=dialog` 없음(이전 `role=dialog` 검사는 바꿔야 함) |
| 빈 제목 거부·복원 | 통과 | 제목 전부 삭제 → 값 "", 안내 "제목은 비울 수 없어요. 이전 제목을 유지해요."(`#iss-title-err`), `aria-invalid=true`, 카드 제목은 그대로. 다른 곳을 클릭하면 이전 제목으로 복원·안내 사라짐. 새 제목 입력은 저장됨 |
| 사용자 메뉴 | 통과 | `aria-haspopup=menu`, 닫힘 `aria-expanded=false` → 열면 true, `role=menu`, 포커스가 "로그아웃" 항목으로. Esc → 닫힘 + 포커스 버튼 복귀 + expanded false. 바깥 클릭 → 닫힘 |
| 채팅 | 통과 | `role=log aria-live=polite aria-label="대화 내용"`, aside "기획 도우미 채팅", 온라인 점 sr-only, textarea 라벨. 전송 후 로그에 응답 추가 |
| 보드 안내 문구 | 통과 | "카드를 열어 상태를 바꿀 수 있어요. 마우스로 끌어서 옮길 수도 있어요." |
| 유형 아이콘 S/B/T | 통과 | 스토리 S(green-600), 작업 T(blue-600), 유형을 버그로 바꾸면 B/버그. 모두 `role=img` + aria-label |
| 사이드바 aria-current | 통과 | 현재 메뉴만 `aria-current=page`. 개요의 현재 단계 "기획"에 `aria-current=step` |
| 위험 결과 role=status | 통과 | 점검 시안 결과 카드가 `role=status`, 체크에 따라 내용 갱신 |
| 회귀: 대표 흐름 | 통과 | 로그인 → 사이드바 Enter(포커스 유지) → 프로젝트 시작·전환(개요 5건/11건 분리, 채팅 분리, 패널 닫힘) → **실제 마우스 드래그**로 PRJ-5 할 일→진행 중 → 유형 버그 변경 → 빈 제목 추가 오류 문구·정상 추가 → 점검 시안 대표 6조합(low+rain 위험+검증 필요, +river 배지 해제, kids+car 위험, wind 주의, windSevere 위험, night+access+tree 6점 위험) → 로그아웃 → 다른 계정: 개요·프로젝트 1개·이슈 11건·추가 이슈 없음·채팅 초기화 |

- 낮음 관찰(실패 아님): ① 최소 폭 안내 화면에는 포커스할 요소가 없고 스크린리더 안내는 `role=status`뿐임. ② 보드 키보드 이동 기능은 여전히 없음(안내 문구로 대체, 상세 패널의 상태 select로 가능). ③ 유형 아이콘 S(green-600)의 글자 대비 3.30은 frontend가 이미 밝힌 대로 AA 글자 기준 미달.
- 검증 방법과 직접 확인한 것: Edge 헤드리스 + CDP로 사본을 `file://`로 열어 실제 마우스·키 이벤트로 조작. 폭은 `Emulation.setDeviceMetricsOverride`(1600/1100/1099/1000/800/375). 드래그는 `Input.setInterceptDrags` + `dispatchDragEvent`. 안내 화면 800px 스크린샷을 눈으로 확인(중앙 카드, 문구 일치). 콘솔 오류 없음.
- 확인 못 한 것: 실제 창 드래그 리사이즈(에뮬레이션만), 스크린리더 낭독(`aria-live`·`inert`·`role=status`가 실제로 읽히는지), 포커스 링의 실제 모양, 55개 SVG/PNG와 실제 화면의 일치(designer 영역이라 보지 않음), 색 대비 수치 재계산(frontend 계산값 신뢰, 계산 스타일 대조는 안 함).
- master에게 요청 / 결정 필요: 없음.

## [2026-12-06] T-1 재검증 (v0.2 규칙·QA #6~#11·보안 수정분)  (task: T-1)
- 상태: 완료
- 한 줄 요약: v0.2 규칙·로그아웃 초기화·키보드 접근성·실제 마우스 드래그는 전부 통과. 남은 것은 #7 빈 제목 허용(낮음)과 800px 이하 레이아웃 붕괴(높음, 신규) 등 5건.
- 바꾼/만든 파일: 없음(읽기 전용). 임시 스크립트·프로필은 scratchpad에서 만들고 삭제함. `webui/` 안에 `_t*` 없음.
- 결과 (항목별):

| 항목 | 판정 | 재현·근거 |
|---|---|---|
| v0.2 점검 시안: 12개 항목, 점수·등급·O1~O4 | 통과 | 실제 클릭으로 51개 조합(단일 12 + 지정 11 + 무작위 28)을 돌려 화면의 점수·등급·적용 규칙·배지를 DOM의 "+N" 가중치로 계산한 기대값과 대조. 불일치 0 |
| O3 위험 상향 | 통과 | 어린이·노약자 + 차량 동선 미분리 → 점수 3(주의)인데 "위험", "O3 적용 … 위험" 표시. 규칙 카드에도 O3 위험 문구 |
| night·access·tree | 통과 | 각 가중치 +2, 체크하면 점수 반영, 권고 문구 표시 |
| 저지대 단독 O1 "검증 필요" 배지 | 통과 | low+rain → 위험 + 배지 + 안내 문구. river 추가하면 배지 사라짐. rainSevere+low도 배지. 규칙 카드 제목 v0.2 |
| #4 대기 중 Enter 시 입력 소실 | 통과 | 응답 대기 중 입력 후 Enter → 텍스트 유지 |
| #5 메뉴 이동 시 상세 패널 | 통과 | 패널 연 채로 오늘의 뉴스 이동 → 패널 닫힘 |
| #6 뉴스 링크 | 통과 | 허브 URL 7건은 링크 대신 "출처 확인 필요" 배지, 링크 1건만 `_blank` + `noreferrer` |
| #7 상세 패널 빈 제목 | 실패(낮음) | 이슈 상세에서 제목을 전부 지우면 그대로 저장되고 백로그 행에 제목 없는 이슈가 남음. 백로그의 새 이슈 추가는 빈 제목 오류 문구 + aria-invalid로 고쳐졌음 |
| #8 헤더 검색 | 통과(부분) | aria-label "검색 (준비 중)"으로 바뀜. 기능은 여전히 없음(준비 중 표기) |
| #9 이메일 형식 오류 문구 | 통과 | 로그인 폼에 `noValidate` 있음. 단 헤드리스라 브라우저 기본 말풍선이 없는 것만 확인함 |
| #10 프로젝트별 대기 | 통과 | A에서 전송 직후 B로 전환 → B 전송 버튼 활성, B 메시지 정상 전송, 응답도 각 프로젝트로 감 |
| #11 채팅 입력 중 Esc | 통과 | 채팅창에서 Esc → 패널 유지. 패널 안 입력창에서 Esc → 닫힘 |
| 프로젝트 select aria-label | 통과 | "프로젝트 선택" |
| 로그아웃 초기화 | 통과 | 이슈 추가·프로젝트 시작·채팅 후 로그아웃 → 다른 계정 로그인: 개요 화면, 캠핑 프로젝트 1개, 이슈 11건, 이전 이슈·채팅 없음. 응답 대기 중 로그아웃해도 새 세션에 이전 응답이 끼지 않음(epoch) |
| 키보드 접근성 | 통과 | 사이드바 Enter 후 포커스 유지·Tab 이동. 백로그 행·보드 카드 tabIndex 0 + role=button, Enter·Space로 상세 열림. 패널 안 입력창 Space는 행을 다시 열지 않음. 상태 select 방향키 변경 후 포커스 유지 |
| 다이얼로그 role | 통과 | `role=dialog` + aria-label "이슈 상세 PRJ-3". select 5개 label 연결됨 |
| 보드 드래그(실제 마우스) | 통과 | CDP 드래그 인터셉트로 mousePressed → 이동 → dragEnter/Over → drop. 열 하이라이트 확인, PRJ-5가 할 일 → 진행 중 → 완료로 이동, 백로그에도 "완료" 반영 |
| 좁은 화면(폭 800 이하) | **실패(높음, 신규)** | 폭 800: 사이드바 240 + 채팅 400이 고정이라 본문이 160px. 개요·보드·점검 시안 모두 세로로 찌그러져 읽기 불가(스크린샷 확인). 상세 패널은 `right-[400px] w-[420px]`라 x=-20으로 화면 왼쪽 밖으로 잘림. 폭 600: 본문 64px, 가로 스크롤 704px, 패널은 카드 클릭이 안 닿아 열리지 않음 |
| 신규 낮음 | 실패(낮음) | 패널을 Esc·X로 닫으면 포커스가 body로 떨어짐(열던 행·카드로 복귀 안 함). 패널의 제목 input과 설명 textarea에 label·aria-label 없음. 사용자 메뉴 팝업은 Esc·바깥 클릭으로 안 닫힘(이전 보고 이후 변화 없음, 이번엔 미재확인) |

- 검증 방법과 직접 확인한 것: Edge 헤드리스(`--remote-debugging-port`) + CDP로 `file:///C:/simhwa/webui/index.html`을 직접 열어 실제 마우스·키 이벤트로 조작(합성 이벤트는 IME 시험에만 사용, 이번엔 미사용). 드래그는 `Input.setInterceptDrags` + `dispatchDragEvent`로 실제 마우스 드래그를 재현. 폭은 `Emulation.setDeviceMetricsOverride`로 800·600 두 가지. 콘솔 오류 없음.
- 확인 못 한 것: 브라우저 기본 검증 말풍선(헤드리스), 포커스 링의 실제 모양(`:focus-visible` 매칭만 확인), 사용자 메뉴 Esc 닫기 재확인, 보드·백로그에서 드래그 중 카드 미리보기 모양, 모바일 터치 드래그.
- master에게 요청 / 결정 필요: (1) 좁은 화면을 지원할지 정해줘. 지원하면 채팅 패널을 접이식으로, 사이드바를 아이콘 폭으로 줄이는 방향이 필요하고, 안 하면 최소 폭(예: 1100px) 안내가 필요해. (2) frontend 수정 우선순위: ① 좁은 화면 처리 ② #7 빈 제목 거부(빈 값이면 이전 제목 유지) ③ 패널 닫을 때 포커스 복귀 + 제목·설명 label.

## [2026-12-06] 최초 점검 (QA #1~#11)
- 상태: 완료 (채팅으로 보고했고 파일 이력은 이 요약으로 대체)
- 한 줄 요약: 9개 영역 판정, 버그 11건(높음 2·중간 4·낮음 5). 이후 frontend·security 수정으로 #1~#6, #8~#11은 위 T-1에서 통과 확인.
