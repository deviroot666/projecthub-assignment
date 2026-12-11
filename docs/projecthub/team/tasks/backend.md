# backend 작업 지시 (master만 씀, 맨 위가 최신)

## T-45 [2026-12-08] 로컬 개발용 관리자 계정 자동 생성 (사용자 요청: "로그인 편하게 백엔드단에 관리자용 자동생성해놔")
- 목표: 서버를 띄울 때 로그인용 계정을 자동으로 만들어, 가입→로그인 과정을 건너뛰고 바로 로그인하게 한다. **보안 조건(어기면 하지 않는다)**: (1) 새 스위치(예: `app.dev-seed-account`)로만 동작, **기본 꺼짐**. (2) 이메일·비밀번호·표시 이름은 **코드·`application.properties`·저장소 파일에 쓰지 않고** 환경변수(예: `APP_SEED_EMAIL`·`APP_SEED_PASSWORD`·`APP_SEED_NAME`)나 저장소 밖 설정에서만 받는다. 하나라도 비어 있으면 만들지 않고 이유를 로그에 남긴다. (3) 비밀번호는 기존 가입과 같은 BCrypt·길이/복잡도 규칙으로 저장한다(규칙을 우회하지 않는다). 이미 같은 이메일이 있으면 아무것도 바꾸지 않는다(비밀번호 덮어쓰기 금지). (4) 로그나 응답에 비밀번호·해시를 찍지 않는다. 이메일은 로그 마스킹을 거친다. (5) 서버가 `127.0.0.1`에만 바인딩된 상태에서만 동작하게 한다(다른 주소로 열려 있으면 기동 거부 또는 만들지 않음). (6) 기존 `app.dev-admin`(로그인 없이 도는 개발 관리자 모드)과는 별개이며 그 모드를 켜지 않는다. 가입의 항상 202(계정 열거 방지)는 그대로 둔다.
- 이 계정은 일반 사용자 계정이다(별도 관리자 권한 체계가 서버에 없으면 새로 만들지 않고, 있으면 그 역할만 붙인다). 어떤 권한 체계인지 보고에 적는다.
- 시험 추가: 스위치 꺼짐이면 계정 없음, 켜짐+값 있음이면 로그인 성공, 값 비어 있으면 안 만듦, 이미 있으면 덮어쓰지 않음, 비밀번호가 로그에 안 나옴. 원본 위치에서 전체 `gradlew test` 결과 기재. `server/README.md`에 사용법(환경변수 이름만, 값은 쓰지 않음)을 짧게 적는다. 실제 `claude` 금지, 임시 복사본 정리, 커밋 금지. 사용자 서버(포트 3101, `%TEMP%\hub-qa-server`)는 건드리지 않는다.
- 보고: reports/backend.md

## T-44 [2026-12-08] 서버 로그 한글 깨짐 (사용자 승인)
- 이 PC에서 서버를 띄웠을 때 `server.log`의 `LlmStartup` 경고 줄 한글이 `?`로 깨져 보였다(예: `app.llm.enabled=true ?? cli=<HOME>\.localin\claude.exe model=sonnet (구독 ?...`). 서버가 stdout을 `server.log`로 리다이렉트하는데 JVM·logback이 쓰는 문자셋이 UTF-8이 아닌 것으로 보인다. T-40에서 넣은 `MaskingPrintStream`·FILE appender가 원인인지(문자셋 지정 누락), 아니면 콘솔 기본 문자셋(cp949) 문제인지 직접 재현해 가린다. 고칠 수 있으면 고치고(예: `logback-spring.xml` encoder charset, `MaskingPrintStream`의 인코딩, `file.encoding`/`stdout.encoding`), 시험을 추가한다(한글 로그 줄이 UTF-8 바이트로 나오는지). 안 되는 부분은 이유와 사용자가 할 대안(실행 옵션)을 적는다.
- 원본 위치(`index.html` 포함)에서 전체 `gradlew test` 결과를 적는다. 실제 `claude`·외부 요청 금지, 스위치 기본값 유지, 임시 복사본 정리, 커밋 금지. 이 PC에 사용자가 띄운 서버(포트 3101, `%TEMP%\hub-qa-server`)가 돌고 있으니 건드리지 말고 다른 포트·폴더를 쓴다.
- 보고: reports/backend.md

## T-43 [2026-12-08] V3.4 해외 지명 규칙 좁히기 (사용자 승인: "해외 지명 규칙 좁혀서 적용")
- 근거: `reports/data-news.md` 맨 위 T-34와 `research/` 안의 해당 제안 파일(좁힌 정규식). 실제 표본 2,003개에서는 새 제외 0건이지만, 합성 국내 제목 9건 중 6건이 잘못 제외돼 규칙을 좁힌다. 제안의 정규식을 그대로 쓰고 다르게 하면 이유를 적는다. 규칙 버전은 올릴지 판단해 적는다(V3.4 유지+수정이면 그 이유).
- 시험 추가: 합성 국내 9건이 더 이상 제외되지 않음, 해외 호우 제목은 계속 제외됨, 기존 V3.4 시험 유지. 전체 `gradlew test`를 **원본 위치**(`index.html` 포함)에서 돌려 통과·skip·실패 수를 적는다. `research/`는 읽기만.
- 외부 RSS·실제 `claude` 금지, 스위치 기본값 유지, 임시 복사본 정리, 커밋 금지.
- 보고: reports/backend.md

## T-42 [2026-12-08] CampRulesSyncTest 실패 1건 고치기 (사용자 승인: "시험 고쳐서 전부 통과")
- 원본 폴더(`webui/` 아래, `index.html` 포함)에서 `gradlew test`를 돌리면 249개 중 1건이 실패한다는 외부 보고가 있다. 원인 추정: `CampRulesSyncTest.constantsMatchIndexHtml`이 `src.indexOf("const GRADES")`로 첫 일치를 잡는데, `index.html` 2837행 샘플 코드(`export const GRADES = ["양호", ...]`)가 먼저 잡혀 실제 상수(3391행 근처)가 아니다. `const CHECKS = [`·`const OVERRIDES = [`도 같은 위험이 있는지 확인한다. 먼저 직접 돌려 실패 원인을 확인한 뒤 시험이 샘플 코드와 헷갈리지 않게 고친다(예: 줄 시작·들여쓰기까지 포함해 찾기). `index.html`은 건드리지 않는다(읽기만).
- **원본 위치에서** 전체 `gradlew test`를 돌려 통과·skip·실패 수를 적는다(임시 사본이면 `index.html`이 없어 이 시험이 건너뛰기로 바뀌므로 기준으로 쓰지 않는다). skip이 남으면 어떤 시험인지도 적는다. 다른 세션이 `server/build/`를 쓰는 중이 아닌지 확인하고 `--no-daemon`으로 돌린다. 실제 `claude` 금지, 커밋 금지.
- 보고: reports/backend.md
## T-41 [2026-12-08] 뉴스 클러스터 가드 확장 + V3.4 작은 수정 2건 (사용자 승인)
- 근거: `reports/data-news.md` 맨 위 T-33(클러스터 가드 확장 제안: 묶음 90개 중 3개가 목록·예보형 제목 오류, 회귀 새 오탐 0)과 T-32(`research/news_rules_v34_proposal.py`: 미탐 `포항 자명천 수위 상승…대피 안내`, 모호 오탐 `예상 강수량 5~10㎜` 보정). 보고에 적힌 정규식·규칙 문구를 그대로 쓰고, 다르게 하면 이유를 적는다. 임계값 0.45 유지.
- 시험 추가(각 규칙의 양·음 케이스, 기존 묶음 유지), 전체 `gradlew test` 결과 기재. 가능하면 `research/news_rules_regress.py` 표본과 서버 결과를 대조.
- 쓰기는 `server/`와 `reports/backend.md`만, `research/`는 읽기만. 실제 `claude`·외부 RSS 요청 금지, 스위치 기본값 유지, 임시 복사본 정리, 커밋 금지.
- 보고: reports/backend.md

## T-40 [2026-12-08] 로그 마스킹 남은 부분 (security LR-1, 사용자 승인)
- T-39 후에도 JVM이 직접 찍는 stderr 경고 줄과, 파일 로그를 켰을 때의 줄은 가려지지 않는다. 로깅 설정(logback 패턴·변환기 등)으로 가릴 수 있는지 확인해 가능한 만큼 적용하고, 불가능한 부분은 이유와 사용자가 할 수 있는 대안(실행 옵션 등)을 보고에 적는다. 시험 추가, 전체 `gradlew test` 결과 기재.
- 실제 `claude` 실행 금지, 스위치 기본값 유지, `server/` 밖 쓰기 금지, 임시 복사본 정리, 커밋 금지. 이 PC에 JDK 17이 새로 설치됐다(21도 있음) — `build.gradle` 원본 기준으로 돌릴 수 있으면 그렇게 하고 결과를 적는다.
- 보고: reports/backend.md

## T-39 [2026-12-08] 시작 로그 마스킹 (security LR-1, 사용자 승인)
- `security/accepted-risks-decision.md`의 LR-1: 서버 시작 로그에 PC 사용자명·폴더 경로가 그대로 찍힌다. 시작 점검 로그 몇 줄에서 사용자명·홈·작업 폴더 경로를 마스킹한다(예: 홈 아래는 `<HOME>`, 사용자명은 `<USER>`). 이미 있는 마스킹 함수(`mask-literals` 관련)가 있으면 재사용하고 새로 만들지 않는다. 시험을 추가하고(마스킹 전후, 경로가 없는 줄은 그대로) 전체 `gradlew test` 결과를 적는다.
- 같은 판단으로 다른 시작·오류 로그에 경로·계정명이 남는 곳이 더 있는지 `server/` 로그 호출을 훑어서 찾은 것은 목록으로 적고, 쉬운 것은 같이 고친다.
- 실제 `claude` 실행 금지, 스위치 기본값 유지, `server/` 밖 쓰기 금지, 임시 복사본 정리(막히면 목록). 커밋 금지.
- 보고: reports/backend.md

## T-38 [2026-12-08] 뉴스 클러스터 가드 + V3.3 규칙 적용 (사용자 승인: "가드 + V3.3 함께")
- 근거: `reports/data-news.md` 맨 위 T-31(권고: 클러스터 임계값 0.45 유지 + 기상 특보 가드)과 `research/` 안의 T-31 문서, `research/news_rules_v33_proposal.py`(V3.3 규칙 4가지: 해외·기후 제외어, 30㎜ 미만 일상 예보 제외, `철도파업`, `저수지`+유실·범람·대피).
- 목표: (1) 뉴스 사건 묶기(클러스터)의 정형 제목 가드에 지역별 `주의보`·`특보` 발효·해제 제목 패턴을 추가한다(보고에 적힌 정규식 수준 문구를 그대로 쓰고, 다르게 구현하면 이유를 적는다). 임계값은 0.45 그대로. (2) 뉴스 분류 규칙을 V3.3으로 올린다. (3) 시험을 추가한다: 가드(지역별 풍랑주의보 발효·해제는 묶이지 않음, 같은 사건 묶음은 유지), V3.3 규칙 4가지 각각의 양·음 케이스. `research/news_rules_regress.py`가 쓰는 표본으로 서버 분류 결과가 파이썬 규칙과 같은지 가능한 만큼 대조한다(못 하면 못 했다고 적는다). 전체 `gradlew test`를 돌려 통과·skip·실패 수를 적는다.
- 범위/제약: 쓰기는 `server/`와 `reports/backend.md`만. `research/`는 읽기만. 외부 RSS 요청이나 실제 `claude` 실행을 하지 않는다. 스위치 기본값 유지. 임시 복사본은 정리(삭제가 막히면 목록으로). 커밋 금지.
- 보고: reports/backend.md — 바뀐 규칙과 가드, 시험 수, 파이썬 규칙과의 대조 결과, 못 한 것. V3.3의 개선 효과는 데이터상 미확인이라는 점을 보고에 그대로 적는다.

## T-37 [2026-12-08] 미리보기 PI-2·3·5 재검토 (사용자 승인)
- T-36 보고에서 PI-2·3·5를 "안 함"으로 남겼다. `security/review-dev-preview-impl.md`의 PI-2·3·5와 T-36 보고의 사유를 다시 읽고, 각 항목을 (a) 지금 쉽게 고칠 수 있음 (b) 사유가 맞아 안 함 (c) 보류·사용자 결정으로 나눠 다시 판정한다. (a)는 고치고 시험을 추가하고 전체 `gradlew test`를 확인한다(통과·skip·실패 수 기록). (b)(c)는 근거를 한 줄씩 보고에 적는다.
- 실제 `claude` 실행 금지, 서버 스위치 기본값(꺼짐) 유지, `server/` 밖 쓰기 금지, 임시 복사본은 끝나면 정리(삭제가 막히면 목록으로 남긴다). 커밋 금지.
- 보고: reports/backend.md

## T-36 [2026-12-08] 미리보기 합치기 상한 (security PI-1)
- `security/review-dev-preview-impl.md` PI-1: `ExecPreview` 합치기에 참조 수·누적 크기 상한이 없어 반복 참조로 메모리가 불어날 수 있다. 참조 수 상한과 합친 문서 누적 크기 상한을 두고 넘으면 거부(또는 초과 참조는 인라인 안 함)해라. PI-2~5(하)는 같은 파일을 보고 쉬운 것만 같이 처리. 시험 추가, 전체 `gradlew test` 통과 확인, 실제 `claude` 실행 금지, 커밋 금지.

## T-35 [2026-12-07] 개발 결과 미리보기 서버 쪽 (security T-43 조건)
- `security/review-dev-preview.md` §3-2·§4(전용 미리보기 엔드포인트, 파일을 한 문서로 합쳐 내려줌, 응답 CSP `default-src 'none'`·`connect-src 'none'`·`form-action 'none'`·`sandbox`, `Sec-Fetch-Dest: iframe` 아니면 거부, `Permissions-Policy`) 와 R-5(앱 페이지 CSP `frame-src 'self'`)를 구현한다. 채택·실행 상태 규칙은 기존 리뷰 API와 같게(끝난 결과만), 소유자 검사, 크기 한도. 시험 추가(서버 단위 시험 §6), 전체 통과, 커밋 없음. 엔드포인트 경로·응답을 `team/reports/backend.md` 맨 위에 적어 frontend가 쓰게 한다.

## T-34 [2026-12-07] '한도 경고' 상태로 10분 쿨다운이 걸리는 문제 (사용자 보고)
- 증상: 실제 사용량은 5시간 5%·7일 78%인데 화면에 'AI 사용을 잠시 쉬어요, 16:01에 다시'가 뜬다. `LlmGate.noteRate`가 `rate_limit_event`의 status가 정확히 `allowed`가 아니면(예: `allowed_warning`) 무조건 10분 쿨다운(`quotaCooldownUntil`)을 건다. 이것 때문에 매 호출 뒤 10분을 기다리게 된다. 해야 할 일: (1) `claude` rate_limit_event의 status 값 종류를 코드·로그로 확인(상태 문자열 원문만, 개인정보 없이)하고 `rejected`·`blocked` 같은 실제 거절과 `allowed_warning`(경고)을 구분한다. (2) 경고 상태는 쿨다운을 걸지 않되 기존 임계값 검사(`quota-block-5h/7d`)는 그대로 쓴다. 실제 거절(또는 CLI 오류로 한도 도달)은 지금처럼 쿨다운. (3) 이 동작은 설정(`app.llm.quota-warning-cooldown`, 기본 true=현재 동작 유지)으로 두고 시험 서버에서만 false로 쓴다. 시험 추가·전체 통과, 커밋 없음, 실제 claude 실행 없음. 보고는 `team/reports/backend.md` 맨 위.

## T-33 [2026-12-07] 기획 도우미 실호출 3차 전 준비: B-13·B-14
- `security/live-run-3-prep.md` §5의 B-14(중간): 채팅 요청 처리 로그에 `histTurns=N histChars=M`(개수만, 내용 금지) 추가. B-13(낮음): `suspicion`이 개행 평탄화 전 원문에서 줄 시작 `role_label`·구분자 흉내를 검사하도록(또는 평탄화 시 패턴 보존). 시험 추가, 전체 통과 확인, 커밋 없음, 실제 claude 실행 없음. 끝나면 `team/reports/backend.md` 맨 위에 보고.

## T-32 [2026-12-07] 실행기 재대조 남은 것 (EX-5~7, XC-112)
- `security/review-executor-impl.md` 재대조의 XC-112(프로젝트 삭제 시 실행 폴더 고아, 새 EX-5 중)와 EX-6·EX-7(하)을 반영하고 시험을 추가한다. 보안 약화 변경 금지. 시험이 끝날 때까지 기다린 뒤 T-31·T-32 보고를 `team/reports/backend.md` 맨 위에 쓴다.

## T-31 [2026-12-07] 실행기 결과 리뷰 API·G3 정지 점검
- 실행기 결과(파일 목록·읽기)를 G3(결과 리뷰) 화면이 쓸 수 있게 필요한 API를 점검·보완하고(배포 없음), G3 승인 전에는 다음 단계로 안 넘어가는 시험을 추가한다. `app.llm.exec.root` 값은 사용자 결정 대기이니 설정으로만 받고 기본은 꺼짐. 전체 시험 통과 확인 후 보고를 `team/reports/backend.md` 맨 위에, 시험이 끝날 때까지 기다린 뒤.

## T-30 [2026-12-07] 실행기 보안 대조 결과 반영 (T-29 다음에)
- `security/review-executor-impl.md`의 미충족 2(마스킹 순서 XC-45/57)와 새 발견 EX-1~4를 반영하고 시험을 추가한다. 보안 통제를 약화하는 변경은 하지 말고, 판단이 필요하면 보고에 적는다. 전체 시험 통과 확인 후 보고.

## T-29 [2026-12-07] 실행기 남은 부분 (모델 호출 반복·시작 API)
- T-27 일부 완료로 남은 실행기 부분(모델 호출 반복, 시작 API, G3 전 정지)을 `security/executor-impl-checklist.md`의 단계 F/S 항목을 따라 구현한다. 스위치 기본 꺼짐 유지, 스텁 시험 추가, 전체 시험 통과 확인. 시험이 끝날 때까지 기다린 뒤 보고를 `team/reports/backend.md` 맨 위에 쓴다. 커밋·실제 claude 실행 없음.

## T-28 [2026-12-07] 프롬프트 ▲ 적용 표(P1~P12·D1~D5·X1~X4) 반영 (T-27 보고 뒤)
- `agent/prompts.md` 맨 위 '운영 적용 현황 한 장' 표의 미적용 ▲를 운영 파일 `agent-prompts/{proposal,design,exec_files}.txt`와 서버 검사에 반영하고(서버 검사 변경은 보안 약화가 아닌 것만), 시험을 추가해 전체 통과를 확인한다. 실호출은 하지 않는다. 보고는 `team/reports/backend.md` 맨 위에.

## T-27 [2026-12-07] 개발 에이전트(실행기) 서버 구현 1단계 — 스위치 꺼짐 기본, 배포 전까지
- `agent/executor-design.md`·`prompts.md` §14 v2·`threat-model-executor.md`·`security/review-executor-prompt-v2.md`를 따라 실행기(`app.llm.exec.enabled`, 기본 꺼짐) 1단계를 구현한다: G2 승인된 설계만 입력, 작업 폴더 격리, 출력 검사(외부 주소 폐기·xmlns 예외·위험 호출 경고·비밀·README 명령 줄 제거), README는 서버 생성, 출력 20KB, 배포·게시·git push 금지. 스텁 시험을 먼저 추가하고 전체 시험 통과를 확인. 커밋 없음, 실제 claude 실행 없음. 큰 일이면 보안 검사 부분(출력 검사·경로)부터 하고 나머지는 보고에 남긴다. 끝나면 보고를 반드시 `team/reports/backend.md` 맨 위에 쓴다.

## T-26 [2026-12-07] 입력 클러스터 저장 + 실명 제목 확인 (T-25 뒤)
- data-news 요청: 다음 실호출부터 제안에 쓴 입력 클러스터(cid·제목·출처, 개인정보 없음)를 저장해 채점에 쓸 수 있게 한다(저장 위치·보관 기간·접근은 보안 기준에 맞춰 최소로, 로그가 아니라 별도 파일/테이블). `research/live-run-3-cluster-review.md` 3-1처럼 뉴스 제목에 가해자 실명이 들어간 경우 입력 필터 대상인지 코드로 확인하고 결과를 보고한다(바꾸는 것은 보안 의견 뒤). 커밋 없음.

## T-25 [2026-12-07] 3차 후속 반영 (T-23·T-24 보고 뒤)
- 먼저 지금 하던 T-23·T-24 전체 시험 결과를 보고한다. 그다음: (1) `security/review-design-impl.md` 중간 3건(D-1 `(?i)`가 `\bDATA\b`에 걸림 등)과 낮음 6건 중 쉬운 것, (2) `research/merge-template-title-request.md`(정형 제목 합침 방지)·같은 출처 `[사진]` 연작, (3) `agent/prompts.md` §12.8·§12.2 `▲` 4곳(title_token 기준 상향, 새 주제 비율, 키 중복). 시험 추가·전체 통과 확인, 커밋 없음.

## T-24 [2026-12-07] 실호출 3차 후속 (T-23 보고를 먼저 쓴 뒤)
- 먼저 T-23(설계 에이전트 구현)의 진행 상태를 `team/reports/backend.md` 맨 위에 보고한다(끝났으면 완료, 아니면 일부 완료로 남은 것 표시). 그다음 `security/live-run-3-review.md`·`research/live-run-3-cluster-review.md`의 낮음 항목 반영: 근거 링크 utm 파라미터 제거, 키 폴백 `PRJ`가 기존 프로젝트·같은 응답 안에서 겹치지 않게, `deploy_flagged` 오탐 줄이기, mergeFragments가 정형 제목(`[…전적]` 같은 틀)을 합치지 않게(data-news 요청서가 있으면 따름). 시험 추가·전체 통과 확인, 커밋 없음.

## T-23 [2026-12-07] 설계 에이전트 서버 구현 1단계 (스위치 꺼짐 기본)
- `agent/design-agent-spec.md`와 `agent/prompts.md` 설계 프롬프트 v2, security F-1~F-7·DS-1~DS-5를 따라 설계 에이전트 API·검증을 구현한다. 스위치(`app.llm.design.enabled` 같은 이름은 spec을 따름)는 기본 꺼짐, 켜기는 사용자 결정이므로 켜지 않는다. G2 승인 전에는 개발 단계로 안 넘어가게 한다. 스텁 시험을 먼저 추가하고 전체 시험 통과 확인. 커밋 없음, 실제 claude 실행 없음. 큰 일이면 F-1~F-7 먼저 하고 나머지는 보고에 남긴다.

## T-22 [2026-12-07] V3.2 규칙·클러스터 임계값 0.45 적용 + 서버 단위 시험 W-1~W-4·W-6
- (1) `research/rules-v3.2-apply-request.md`대로 `news-rules.json`을 V3.2로(`북중부` 제외어) 바꾸고 관련 시험을 맞춘다. (2) `research/cluster-threshold-calibration.md` 권고대로 `news.cluster-similarity`를 0.45로 바꾸고 mergeFragments와 함께 `live-proposal-input-v2.json`으로 효과를 비교해 보고한다. (3) `security/unrun-live-replacements.md`의 W-1~W-4·W-6 시험과 스텁 시나리오를 추가한다. master 결정: 위급 고정 응답은 한도 차감 없음 유지, 컨텍스트 30건 상한은 현행 유지(화면 알림은 frontend). 커밋 없음, 실제 claude 실행 없음(PV 실호출은 master가 한다).

## T-21 [2026-12-07] 실호출 2차 반영: 제안 근거 묶음·프롬프트 v-next 적용 + 남은 B 항목
- agent-llm `prompts.md` §12 v-next(cid 한 묶음 규칙, 서버 검증 S-1~S-4)와 data-news 개선안(`research/live-run-1-score.md`·`live-proposal-input-v2.json`)을 `ClusterPicker`·제안 프롬프트에 반영하고 시험 PV-1~6을 추가한다. security `backend-requests.md`의 남은 항목(B-3·B-4·B-6 등)이 있으면 이어서. 시험은 줄이지 않는다.

## T-20 [2026-12-07] 관리자 모드 보안 후속 N-2·N-4
- `security/review-dev-admin-impl.md`의 N-2(프록시 헤더를 이름 목록뿐 아니라 접두 `X-Forwarded-`·`Forwarded`·`Via`·`X-Real-` 등으로 거부), N-4(설정 파일 `${…}` 자리표시자로 환경변수로 켜는 우회 차단)를 반영하고 시험을 추가한다. 관리자 모드+챗봇 동시 켜짐은 기동 경고 로그로 한다(거부는 사용자 결정 뒤).

## T-19 [2026-12-07] 남은 security 요청 + 프롬프트·클러스터 개선 반영
- T-17에서 못 한 B-3·B-4·B-6과 P3(B-7~12)를 우선순위대로 한다(`security/backend-requests.md`). 이어서 data-news T-16(`research/` 근거 혼합 개선안)과 agent-llm T-22(`agent/prompts.md` v-next)가 올라오면 `ClusterPicker`·기획 프롬프트에 반영한다. 시험은 줄이지 않는다.

## T-18 [2026-12-07] (T-17 뒤) 관리자 모드 구현 시작 신호
- T-17을 끝내면 T-16(관리자 모드)을 시작해도 된다. 개정 명세 `docs/spec-dev-admin-mode.md` 8-1장과 security A-1~A-13을 따른다. 커밋은 master가 한다.

## T-17 [2026-12-07] 실호출에서 나온 설정 문제 반영 + security 수정 요청 (T-15·T-16 뒤)
- master 실호출에서 `init-timeout-sec` 기본 5초로는 실제 `claude.exe` 기동(약 5.1초)이 init 시간 초과로 닫혔다. 기본값을 20초로 올리거나 첫 호출만 여유를 두는 방안을 검토해 적용하고 시험을 추가한다(검사 항목은 약화 금지).
- `security/backend-requests.md`(T-20)의 "챗봇 켜기 전" 항목 먼저, 나머지는 우선순위대로.

## T-16 [2026-12-07] 개발 단계 로컬 관리자 모드 구현 (T-15 뒤, security 검토 뒤)
- (master 추가 2026-12-07) 구현 전 `docs/spec-dev-admin-mode.md` **8-1장(초판과 다르게 해야 하는 12건)**과 `security/review-dev-admin-mode.md` A-1~A-13, 개정 명세 ADM-001~017·시험 26개를 따른다. 초판 문구보다 개정본이 우선이다. 실행기 스위치 이름은 `app.llm.exec.enabled`.
- 시작 조건: T-15를 끝내고, docs-pm T-16 명세(`docs/spec-dev-admin-mode.md`)와 security T-17 검토 보고가 올라온 뒤. master가 "T-16 시작"으로 알린다. 그 전에는 하지 않는다.
- 목표: 명세대로 구현한다. `app.dev-admin=false` 기본, 켜면 로그인 없이 고정 관리자로 처리, 루프백 바인딩·Host 허용 목록이 아니면 기동 실패, `me`에 `devAdmin`, 로그에 모드 표시, 비루프백·원격 Origin 요청 거부. 기존 로그인·가입 시험은 그대로 통과하고(꺼진 상태), 켜진 상태 시험을 추가한다(루프백이 아닐 때 기동 거부 포함). 단언을 줄이지 않는다.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 커밋 금지.
- 보고: reports/backend.md

## T-15 [2026-12-07] 뉴스 규칙 V3.1·클러스터 임계값 0.6 반영 (T-14 뒤)
- 시작 조건: T-14를 끝낸 뒤. data-news T-6이 `research/news-rules-v3.1.json`을 주면 그것을 쓰고, 아직 없으면 `research/news_rules_v3.py`의 V3.1을 `news-rules.json` 형식으로 옮긴다.
- master 결정(data-news T-5 요청 답): ① 규칙은 V3.1을 쓴다. 단 `김정은+중국` 조합은 북중 재현율을 못 쟀으니 넣지 않는다. ② 클러스터 자동 묶음 임계값은 0.8 → 0.6으로 내리고 `[프로농구 중간순위]`·`이 시각 헤드라인`·`12월7일 인사` 같은 정형 제목 가드를 둔다(`research/news-eval-t5.md` §6 제안 ②). 한 번 정해진 `cluster_id`는 재계산하지 않는다. 0.4~0.6 구간의 LLM 확인은 하지 않는다(꺼져 있으면 묶지 않음). ③ "수치 없는 일반 비 예보"는 겨울 폭우에 넣지 않는다(라벨 정의 유지). ④ 다중 키워드는 허용하되 집계(`cat`)는 점수 가장 높은 하나로 센다.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 커밋 금지(master가 한다). 실제 `claude` 실행 금지. 기존 테스트 통과 수 유지, 단언을 줄이지 않는다.
- 끝났다는 기준: 규칙 변경 전후 예시 제목 시험, 클러스터 임계값·가드 시험, 테스트 통과 수, 못 한 것.
- 보고: reports/backend.md

## T-14 [2026-12-07] 뉴스 클러스터 생성기 구현 (T-13 뒤, 기본 꺼짐·스텁만)
- 시작 조건: T-13을 끝낸 뒤.
- master 결정(agent-llm T-13 요청 답): **정치 분류는 후순위**(캠핑·안전 관련 분류 우선), **분류당 클러스터 3개 상한**, 오류 코드 `no_new_clusters` 추가 승인. 이미 제안·생성된 클러스터는 다시 제안하지 않는다.
- 목표: `agent/news-cluster-spec.md`(§11 구현 요구 포함)를 구현한다: 뉴스 `cat`·`keywords`·`alsoIn` 기준 클러스터(기간·최소 건수·키워드 조합·출처 수), 크기 상한(제목 수·글자 수), LLM 입력에는 제목·분류·건수·출처·`nid`만, 제목 속 지시문 오염 방어, 클러스터 없음 `no_news`·새 클러스터 없음 `no_new_clusters`, `POST /api/proposals/generate`가 이 생성기를 쓰게 연결. 명세와 현재 코드가 다른 곳은 보고에 목록. 시험은 합성 뉴스 데이터와 스텁으로(실제 `claude` 실행 금지). 기존 테스트 통과 수 유지, 단언을 줄이지 않는다. 품질 지표(data-news T-5)는 올라오면 임계값을 조정한다(없으면 명세 기본값).
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 커밋 금지. 임시 포트.
- 끝났다는 기준: 테스트 통과 수, 클러스터 예시 출력(가짜 데이터), 명세 불일치 목록, 못 한 것.
- 보고: reports/backend.md

## T-13 [2026-12-07] security 프록시 점검 반영 (T-12 뒤, 켜기 전 필수 1건 포함)
- 시작 조건: T-12를 끝낸 뒤(같은 `OutputGuard`·`ChatService`를 건드리므로 겹치지 않게).
- 목표(`reports/security.md` 맨 위 T-11, 점검 2026-12-07): **#1(중간, 켜기 전 필수)** `OutputGuard.finish`의 순서가 `mask → SCRIPT/MD/TAG 제거 → URL 필터`라 `ab<i></i>c@x.com`·`[a](u)b@x.com`처럼 쪼갠 이메일·경로가 제거 뒤에 되살아난다. 제거·필터 **뒤에** `mask`를 맨 마지막에 한 번 더 적용하고, 쪼갠 이메일·태그·마크다운 링크로 쪼갠 문자열 시험을 추가한다. 권장: **#3** `tool_use`·`assistant tool` 블록 감지와 init 뒤 두 번째 `init` 즉시 종료(+쿨다운), **#5** 클라이언트 끊김 시 `onCompletion/onError`에서 작업 중단·프로세스 kill(모델이 말 없는 동안에도 전역 슬롯 반환), **#8** `enabled=true`일 때 `cli-name==claude.exe`·`cli-prefix-args` 비어 있음을 기동 검사(`problemsWhenEnabled`)에 추가하고 최종 `cmd` 전체에 금지 플래그 검사. 추가: `LlmProcessTest.java:259` 시험 이름의 옛 임계 "7일 0.95 ≥ 0.90"를 "≥ 0.75"로, 설정 키는 `app.llm.cli-path`로 확정(문서는 agent-llm이 맞춘다). 낮음 나머지(#2, #4, #6~#10)는 쉬운 것만 같이 고치고 안 한 건 목록으로. 기존 테스트 통과 수 유지, 실제 `claude` 실행 금지.
- 추가(docs-pm): `server/README.md` 92행 근처의 "테스트 25개"를 현재 통과 수로 갱신.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 커밋 금지. 임시 포트.
- 끝났다는 기준: 고친 항목별 전→후 시험, 테스트 수, 못 한 것.
- 보고: reports/backend.md

## T-12 [2026-12-07] 프로젝트 제안 API(§6) + 기획 도우미 ACTIONS 파싱(§7) — T-11 다음에, 기본 꺼짐·스텁만
- 시작 조건: T-11을 끝낸 뒤.
- master 결정: 구현 순서는 뉴스→제안(§6) → 기획 도우미 액션(§7) → 실행기는 보류. 제안 생성 한도는 사용자당 5회/일·동시 1(전역 일일 100과 별도), 모든 LLM 출력에 같은 마스킹. `enabled=false` 기본 유지, 실제 `claude` 실행 금지(스텁만).
- 목표: `agent/prompts.md` §6·§7(확정본)과 `agent/product-flow.md` §2·§3, security `P1~P6`(`reports/security.md` T-10, `security/threat-model-product-flow.md`)을 구현 요구로: (1) `POST /api/proposals/generate`(뉴스 클러스터의 제목·분류·건수·출처만 입력, 링크 대신 `nid`, 서버가 스키마·길이·키 형식(2~5자)·nid 출처를 검증하고 링크는 서버가 복원, 키 형식 불일치는 서버가 처리), (2) 채팅 응답의 `<<<ACTIONS>>>` 파싱: nonce 정확 일치, 응답 맨 끝 1개만, 뒤에 텍스트가 있으면 폐기(P3), 스트리밍 델타에서 블록 시작부터 보류 필터(P2), `done.text`는 블록 제거본·`done.actions`는 서버가 검증한 액션만(id 집합은 `(projectId,id)`, P5), 클라이언트 `history`의 블록 패턴 제거·role 서버 부여(P4), 액션 수 상한. 카드 표시용 대상 제목은 서버가 보드 값으로 채워 내려준다(P1). (3) 스텁 시험 추가(키 형식 불일치, 가짜 블록·2개·전각 구분자, 없는 id, 다른 프로젝트 id, 델타 노출, history 위조). 기존 테스트 유지·단언 줄이지 않기.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 커밋 금지. 임시 포트.
- 끝났다는 기준: 테스트 통과 수, 위협별 시험 결과, frontend 연결용 응답 형식 요약(README 맨 위), 못 한 것.
- 보고: reports/backend.md

## T-11 [2026-12-07] 프록시 마무리 + 링크 호스트 제한 + 규칙 v0.2 서버 복제
- master 결정(T-8~T-10 보고 요청에 대한 답): ① 켜기 전 사용자 결정은 끝났다(이메일·PC 이름 노출 수용+마스킹, 한도 선제 차단 5시간 0.70/7일 0.75, 전역 일일 상한 100 유지, 모델 Bash 불허). 켜는 것(`enabled=true`)은 여전히 사용자 몫이니 기본 꺼짐 유지. ② 규칙 v0.2 단일 원본: 서버에 `camp-rules.json`을 두고(서버가 `checked`로 등급 재계산하는 데 쓴다) `index.html`의 규칙 상수와 **같은 값인지 확인하는 테스트·스크립트**를 둔다(상수 추출 방식은 `qa/`·`design/extract.js` 참고, index.html은 읽기만). 완전한 단일 원본화(화면이 서버 규칙을 받아 쓰기)는 후속. ③ `POST /api/news/analyze`는 **만들지 않는다**(뉴스 LLM 분석은 v1 범위 밖). ④ A-3 링크 호스트 제한은 한다: 소스 도메인(및 그 하위 도메인)과 실측으로 확인한 허용 호스트만. 먼저 지금 수집분의 불일치 건수를 세어 5% 미만이면 불일치 항목은 제외, 넘으면 허용 호스트 목록을 늘려 원인을 보고한다.
- 목표: (1) "못 한 것" 중 먼저 할 것: footer 3줄(서버가 붙임), 응급(`done.emergency`)·거절 플래그, CLI 버전 고정(B-3) — `agent/backend-requirements.md`·`stub-test-spec.md`(qa가 추가한 마커 반영)와 일치시킨다. (2) 위 ②·④. (3) 기존 68개 통과 유지, 단언을 줄이지 않는다. 실제 `claude` 실행 금지(스텁만).
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. `index.html`은 읽기만. 임시 포트, 3001 건드리지 않기. 커밋 금지.
- 끝났다는 기준: 테스트 통과 수, 불일치 건수, 규칙 일치 확인 결과, 못 한 것.
- 보고: reports/backend.md

## T-10 [2026-12-07] PC 사용자명 경로 치환 (T-9 뒤 한 번에)
- 보안(security T-8 중간 1건): `reports/backend.md`(약 139·145행 근처)와 `server/src/test/java/com/projecthub/llm/StubClaude.java`(약 102–103행)에 `C:\Users\<PC 사용자명>\...` 경로가 있다. 전부 `C:\Users\<username>\...` 같은 가짜 값으로 바꾼다. 코드의 경우 테스트가 실제 사용자명에 의존하지 않게(마스킹 시험은 가짜 이름으로) 고치고 테스트 통과 수를 유지한다. 실제 이메일·PC 사용자명은 `app.llm.mask-literals` 설정으로만 받는다(코드·문서에 쓰지 않는다). agent-llm이 만든 `agent/backend-requirements.md`(결정 반영본: AI 꺼짐 우선순위 401→Host→503→400, 동시 2번째 요청 429 busy)도 T-8 구현에 이미 반영됐는지 확인하고 어긋나면 고친다.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 커밋 금지. T-8·T-9 뒤에 한다.
- 끝났다는 기준: 치환 곳 수(파일·행), 테스트 통과 수, 반영 확인 결과.
- 보고: reports/backend.md

## T-9 [2026-12-06] 수집기 본문 읽기 시간 제한 보강 (security T-6 중간 1건) — T-8 다음에
- 시작 조건: T-8을 끝낸 뒤에 한다(같은 `server/`를 같이 수정하지 않기 위해).
- 목표: `reports/security.md` 맨 위(T-6) A-1: `HttpRequest.timeout`은 본문 읽기에 적용되지 않을 수 있어 본문 루프의 25초 deadline이 `in.read()` 블로킹 앞에서는 안 걸리고 수집기가 영구히 멈출 수 있다(추정). 로컬 가짜 서버(헤더만 보내고 멈춤, 한 바이트씩 느리게)로 재현 테스트를 먼저 쓰고, 워치독(별도 스레드 타임아웃으로 연결 닫기 또는 비동기 `ofInputStream` + 취소) 등으로 고친다. `running` 플래그가 풀리지 않는 경우도 방어. A-2(링크 호스트 제한)·A-3(Cf 문자 제거)·A-4(Error 처리)는 쉬운 것만 같이 고치고 안 한 건 목록으로. 수동 새로고침 정책(로그인 누구나, 전역 5분)은 유지.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 기존 테스트 통과 수 유지·단언 줄이지 않기. 임시 포트, 커밋 금지.
- 끝났다는 기준: 재현 테스트(수정 전 실패→후 통과), 테스트 수, 못 한 것.
- 보고: reports/backend.md

## T-8 [2026-12-06] 뉴스 규칙 V2 적용 + LLM 프록시 구현(기본 꺼짐, 스텁 시험만)
- master 결정: (1) 뉴스 분류는 data-news의 V2 기준으로 맞춘다(V1 아님). 한 기사에 키워드가 여러 개 붙는 것은 허용하되 `cat`은 점수가 가장 높은 하나로, `keywords`는 복수 허용. data-news T-5(새 표본)에서 V3가 나오면 규칙 파일(`news-rules.json`)만 바꾸면 되게 규칙과 코드를 분리해 둔다. (2) LLM 프록시를 구현한다. **`app.llm.enabled=false`가 기본**이고 실제 `claude` 호출은 이번에 하지 않는다. 테스트는 가짜 `claude` 스텁(스크립트)으로만 한다. 구독 사용량·보안 승인(이메일 노출 수용, 한도 임계값)은 사용자 결정 대기라 켜지 않는다.
- 목표 1(뉴스): `research/news_rules_eval.py`의 V2 규칙을 `news-rules.json`에 옮기고, 같은 제목 예시 몇 개로 V1과 V2의 결과가 다르게 나오는 단위 테스트를 추가. 다중 키워드 정책 테스트.
- 목표 2(프록시): `agent/proxy-design.md` §1·§1.1(인자 상수·단위 테스트, `--restricted --setting-sources ""`, 금지 플래그), §2.3(작업 폴더·경로·stdout 상한·`claude.exe` 절대경로 검사, **환경변수는 clear 후 허용 목록만**(security T-5 높음)), §3(동시성 전역 2·대기열 5·사용자 제한, 일일 상한 기본 100), §4.1.1(init 허용 집합 검사 fail-closed), §4.2·`api-proposal.md`(`POST /api/projects/:pid/chat` SSE: queued/meta/delta/done/error + JSON 폴백, `GET /api/chat/status`), §5(오류 분류·`rate_limit_event` 선제 차단 — 임계값은 설정값으로 두고 기본은 사용자 결정으로 5시간 0.70/7일 0.75), 출력 마스킹(이메일·`C:\Users\`), 로깅은 메타만(내용 저장 안 함). 스텁 시험은 `agent/` 문서의 13개 시나리오와 `agent/stream-json-samples.md` 실측 샘플을 쓴다(샘플에 개인 정보가 있으면 쓰지 말고 알린다). Host 허용 목록 통합 테스트 포함. 새 경로는 기본 거부로 로그인 필요. `.gitignore`에 `logs/`·시험 산출물 추가.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. `index.html`은 읽기만. 기존 테스트 25개 이상 통과 유지, 단언을 줄이지 않는다. 실제 `claude` 실행 금지(스텁만). 3001 서버를 건드리지 않고 임시 포트 사용. 커밋 금지.
- 끝났다는 기준: 테스트 통과 수, V1→V2 차이 테스트, 프록시 시험별 결과, 설계와 달라진 점, 못 한 것, frontend 연결용 응답 형식 요약(README 맨 위)이 보고에 있다.
- 보고: reports/backend.md

## T-7 [2026-12-06] 뉴스 자동 수집 구현 (data-news 설계 기반)
- 결정(사용자): 설계(`research/news-pipeline.md`)대로 backend가 구현한다. v1은 규칙 분류만 하고 LLM은 쓰지 않는다(약관 경계가 불분명하다는 data-news 의견 반영). 화면 연결은 이 일이 끝난 뒤 frontend가 한다.
- 목표: (1) `news_items`·`news_keywords`·`news_source_status` 테이블(schema.sql), (2) RSS 수집기: 채택 8개 소스, 15분 주기, 조건부 GET, 지수 백오프, XXE 차단, 도메인 allowlist(SSRF 방지), 요약 140자 절단(`content:encoded` 미저장), 링크 정규화+제목 유사 묶기, 14일 보관, (3) 규칙 분류(설계의 단어 조합·제외 규칙), (4) `GET /api/news`(기존 `NEWS` 형태 id·cat·title·sum·url·src와 호환, 마지막 갱신 시각·소스별 상태 포함)와 수동 새로고침 API(로그인 필요, 호출 제한). 새 경로는 기본 거부 정책에 따라 로그인 필요. 설계와 어긋나는 부분은 보고에 이유와 함께 적는다.
- 테스트: RSS는 실제 네트워크 대신 고정 샘플 XML로 단위 테스트(수집·중복·분류·실패·XXE·allowlist 위반). 기존 12개 통과 유지, 단언을 줄이지 않는다. 실제 RSS 호출은 개발 서버에서 소량만(요청 간격 지킴).
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. `index.html`은 읽기만. 기사 본문 저장 금지. 서버·데몬은 끝나면 종료, 테스트용 임시 포트 사용(3001 서버는 건드리지 않는다). 커밋 금지.
- 끝났다는 기준: 테스트 통과 수(추가분 포함), 실제 수집 1회 결과(소스별 건수), 설계와 달라진 점, 못 한 것, frontend 연결에 필요한 응답 형식 요약(README 맨 위)이 보고에 있다.
- 보고: reports/backend.md

## T-6 [2026-12-06] 의존성·래퍼 보안 정리 (security #9)
- 결정(사용자): 후보 중 #9를 먼저 한다. 로그인 잠금(#5)은 이번에 하지 않는다.
- 목표: (1) Spring Boot를 지원되는 최신 안정 라인으로 올릴 수 있는지 확인하고 올린다(호환 문제로 못 올리면 이유와 한 단계 낮은 대안을 보고). (2) Gradle 래퍼 `distributionSha256Sum` 고정, 래퍼 jar 신뢰 경계 정리(공식 체크섬과 대조). (3) OWASP dependency-check 또는 `gradlew dependencies` 기반으로 알려진 CVE를 한 번 점검하고 결과를 표로 남긴다(도구를 못 돌리면 못 돌렸다고 적는다).
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 올린 뒤 `gradlew test`가 기존 12개 이상 통과해야 한다. 단언을 줄이지 않는다. 의존성 내려받기는 Maven Central/Gradle 공식 배포처만. 서버·데몬은 끝나면 종료. 커밋 금지. frontend T-6이 서버를 쓰는 중일 수 있으니 포트 3001 서버를 건드리지 말고 테스트용 임시 포트를 쓴다.
- 끝났다는 기준: 버전 전후, 테스트 통과 수, 체크섬 대조 결과, CVE 점검 결과, 못 한 것을 보고에 적는다.
- 보고: reports/backend.md

## T-5 [2026-12-06] security 중간 3건 수정 (그다음 화면 연결 준비)
- 결정(사용자): "보안 수정 → 확인 → 화면 연결" 순서로 진행한다. 이 지시는 첫 단계다.
- 목표: `team/reports/security.md` 맨 위(T-2)의 중간 3건을 고친다. (1) chunked 요청에서 본문 64KB 제한이 우회되는 문제, (2) 가입 시 409로 계정 열거가 되는 문제(이메일 인증이 없어 불가피하다고 README에 적었던 부분이니, 완화 방법이 있으면 적용하고 없으면 근거를 보고에 남겨 사용자 판단을 받는다), (3) 인증 필요 경로가 기본 공개인 구조(기본 거부, 공개 경로는 허용 목록으로). 낮음 항목은 보고를 읽고 쉬운 것만 같이 고치고, 안 한 것은 목록으로 남긴다.
- 실행: `JAVA_HOME`을 지정해 `.\gradlew.bat test`를 직접 실행한다. 거부되면 우회하지 말고 사용자에게 실행을 요청한다. 고친 항목마다 회귀 테스트를 추가한다(chunked 64KB 초과 → 413 또는 400, 인증 없는 접근 → 401, 공개 경로 허용 목록).
- 이어서(준비만): 화면 연결에 필요한 정보를 README 맨 위에 모은다 — 접속 주소(`http://127.0.0.1:3001/`), 쿠키 방식, 프로젝트 id(숫자)와 화면 목업 id(`'p2'`) 매핑 제안, 오류 응답 형식. 화면 연결 작업 자체는 frontend 몫이다.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 서버는 끝나면 종료. 커밋 금지.
- 끝났다는 기준: 테스트 통과 수(추가한 테스트 포함), 항목별 고침/못 고침과 이유, 못 한 것을 보고에 적는다.
- 보고: reports/backend.md

## T-4 [2026-12-06] 테스트 실패 3건 고치기 (T-3의 이어서)
- 상황: 사용자가 `server/`에서 Gradle Wrapper를 만들고 `.\gradlew.bat test`를 직접 실행했다. 컴파일은 통과했고 7개 중 4개 통과, 3개 실패(23초). 보고서는 `server/build/reports/tests/test/index.html`(및 `build/test-results/test/*.xml`)에 있다.
  - 실패: `ApiTest.java:67`(가입→시드→이슈 추가·이동·수정·삭제→로그아웃 흐름), `ApiTest.java:175`(남의 데이터 404·원본 불변), `ApiTest.java:190`(프로젝트 생성·중복·수정·삭제). 모두 AssertionFailedError.
  - 테스트 이름이 한글이라 Windows 콘솔에서 깨져 보인다. 이름을 영문 메서드명 + `@DisplayName`으로 바꾸거나 `build.gradle`에 `-Dfile.encoding=UTF-8`을 줘서 읽히게 한다.
- 목표: 실패 원인을 test-results XML에서 읽어 찾고, 코드 결함인지 테스트 기대값 오류인지 구분해서 고친다. 테스트를 통과시키려고 검증을 약하게 만들지 않는다(기대값을 바꿀 때는 이유를 보고에 적는다).
- 실행: `JAVA_HOME`을 지정하고 `.\gradlew.bat test`를 직접 실행해 본다. 실행이 권한에서 거부되면 우회하지 말고 사용자에게 실행을 요청한다(이미 받아 둔 Gradle 배포판이 `~/.gradle`에 있다).
- 이어서: 7개 모두 통과하면 T-3대로 `bootRun` + curl 검증(쿠키 속성, 127.0.0.1 바인딩 포함)까지 하고, Node 초안과 달라진 API를 표로 적는다.
- 범위/제약: 쓰기는 `webui/server/`와 `reports/backend.md`만. 서버는 끝나면 종료. 커밋 금지.
- 끝났다는 기준: 테스트 통과 수, 고친 원인(코드/기대값 구분), curl 결과, 못 한 것을 reports/backend.md에 적는다.
- 보고: reports/backend.md

## T-3 [2026-12-06] JDK 설치됨 → Spring 빌드·실행 검증 (T-2 소스 작성이 끝난 뒤)
- 상황: 사용자가 JDK 21을 설치했다. 경로는 `C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`이고 `java -version`은 21.0.13으로 확인됐다. 이미 떠 있는 셸의 PATH에는 아직 없을 수 있으니 `JAVA_HOME`을 이 경로로 지정하거나 새 셸에서 실행한다.
- 목표: T-2에서 쓴 Spring 프로젝트를 빌드하고 실행해 T-1의 검증 기준을 Spring에서 다시 통과시킨다. 가입→me→시드 11건→이슈 추가→이동→수정→삭제→로그아웃→401, 틀린 비번과 없는 계정 동일 응답, 로그인 실패 횟수 제한(429), forgot 동일 응답, 잘못된 입력 400, 두 사용자 간 남의 데이터 404, 쿠키 속성(httpOnly, SameSite=Lax), 127.0.0.1 바인딩. 자동 테스트(`gradlew test`)로 남기고 실제 서버를 띄워 curl로도 한 번 확인한다.
- 범위/제약: Gradle 래퍼나 의존성 다운로드는 필요한 만큼만 한다. 이 PC에서 Gradle 설치가 없으면 Gradle Wrapper를 프로젝트에 생성하는 방식을 쓰고 시스템에는 설치하지 않는다. 쓰기는 `webui/server/`, `reports/backend.md`만. 서버는 끝나면 종료한다. 빌드 산출물(build/, .gradle/)은 `.gitignore`에 넣는다. 커밋 금지.
- 끝났다는 기준: 테스트 통과 수와 실제 서버 curl 결과, 못 한 것을 reports/backend.md에 적는다. Node 초안과 달라진 API가 있으면 표로 적는다. frontend 연결에 필요한 정보(주소, 쿠키, 프로젝트 id 형식)는 README에 갱신한다.
- 보고: reports/backend.md

## T-2 [2026-12-06] 스택 변경: Node → Spring Boot (T-1을 대체)
- 결정(사용자): Backend는 Spring Boot로 만든다. T-1의 목표·API 범위·보안 요건·검증 기준은 그대로이고 스택만 바뀐다.
- 목표: 진행 중이던 Node 서버는 멈춘다. 이미 만든 `webui/server/`의 Node 파일은 지우지 말고 `webui/server-node-draft/`로 옮겨 API 설계 참고용으로 둔다. 새 Spring 프로젝트는 `webui/server/`에 만든다(Java 21, Gradle, Spring Web, Spring Security 또는 직접 구현한 세션 인증, JDBC). DB는 로컬 단일 파일이면 되고, SQLite JDBC와 H2 파일 모드 중 설치·동작이 쉬운 쪽을 골라 이유를 적는다.
- 환경 제약: 이 PC에는 java·mvn·gradle이 없다. 설치(winget 등)는 직접 하지 말고, JDK 확인 결과를 보고의 "master에게 요청"에 적어 사용자 확인을 받는다. 설치 전까지는 소스·빌드 파일·README(API 목록, 데이터 모델)를 쓰는 데까지 하고, "빌드·실행 검증은 JDK 설치 후"라고 정직하게 적는다. 설치된 뒤 master가 다시 알려주면 검증한다.
- 범위/제약: 쓰기는 `webui/server/`, `webui/server-node-draft/`, `reports/backend.md`만. 그 외는 T-1과 같다(127.0.0.1 바인딩, 비밀번호 해시, httpOnly·SameSite 쿠키, 시도 횟수 제한, 비밀값을 코드에 넣지 않기, 커밋 금지).
- 끝났다는 기준: Spring 프로젝트 소스와 README가 있고, 검증한 것과 못 한 것이 구분돼 있다.
- 보고: reports/backend.md

## T-1 [2026-12-06] 로컬 API 서버 뼈대 (Node + Express + SQLite)
- 결정(사용자): 스택은 Node + Express + SQLite, 인증은 로컬 데모 인증(이메일+비밀번호 해시 저장, 세션 쿠키). 메일 발송·외부 서비스 연동 없음.
- 목표: webui/server/ 에 API 서버를 만든다.
  1. 인증: 회원가입, 로그인, 로그아웃, 내 정보. 비밀번호는 scrypt 또는 bcrypt로 해시. 쿠키는 httpOnly, SameSite=Lax. 로그인·가입 시도 횟수 제한. 비밀번호 찾기는 "메일이 발송되었다"는 동일 응답만 주고 실제 발송은 하지 않는다(계정 존재 여부 노출 금지).
  2. 데이터: 프로젝트, 이슈(상태·이동·수정·추가)를 SQLite에 저장. 사용자별로 분리. 초기 시드는 index.html의 CAMP 프로젝트와 CAMP_ISSUES(PRJ-1~11) 내용을 따른다.
  3. 서버는 127.0.0.1에만 바인딩. 입력 검증과 오류 응답 형식을 통일한다.
  4. webui/server/README.md에 실행법, API 목록(경로·요청·응답), 데이터 모델을 적는다.
  5. API 동작을 curl 또는 Node 테스트 스크립트로 검증한다(가입→로그인→이슈 추가→이동→로그아웃, 잘못된 입력, 남의 데이터 접근 거부).
- 범위/제약: 쓰기는 webui/server/ 와 reports/backend.md 만. index.html과 design/은 읽기만(frontend 소유). 화면을 API에 연결하는 일은 하지 않고, 필요한 변경은 "master에게 요청"에 쓴다. SQLite는 Node 내장(node:sqlite)이 되는지 먼저 확인하고, 아니면 설치가 쉬운 방법을 고르되 이유를 적는다. 의존성은 최소로. API 키·비밀값은 코드에 넣지 않는다. 커밋 금지, 임시 파일은 지운다.
- 끝났다는 기준: 서버가 뜨고, 위 흐름이 검증됐고, README가 있다. 검증하지 못한 항목은 못 했다고 적는다.
- 보고: reports/backend.md
