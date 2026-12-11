# security 작업 지시 (master만 씀, 맨 위가 최신)

## T-51 [2026-12-08] 로컬 로그인 계정 자동 생성(T-45)과 로그 문자셋 수정(T-44) 점검 (루프 자동 지시, 읽기 전용)
- 읽기 전용. (1) `DevSeedAccount`(T-45, 스위치 `app.dev-seed-account` 기본 꺼짐, 환경변수 `APP_SEED_EMAIL`·`APP_SEED_PASSWORD`·`APP_SEED_NAME`): 기본값에서 계정이 안 생기는지, 환경변수 값이 로그·응답·예외 메시지·DB 평문 어디에도 남지 않는지, 비밀번호가 가입과 같은 규칙·BCrypt로만 저장되는지, 이미 있는 계정을 덮어쓰지 않는지, `127.0.0.1` 바인딩 검사를 우회할 방법(예: `server.address` 대소문자·`localhost` 별칭·IPv6)이 있는지, `app.dev-admin`·`exec.enabled`와 같이 켜졌을 때의 상호작용, 계정 열거 방지(가입 항상 202)가 깨지지 않는지 본다. 가입 API의 응답 시간 차이로 이 계정 이메일이 열거될 수 있는지도 본다. (2) `LogCharset`·`MaskingPrintStream`(T-44): 문자셋 지정으로 마스킹이 우회되거나(예: 다른 인코딩 바이트 경계에서 이메일·경로가 안 가려짐) 로그가 깨져 정보가 새는 곳이 있는지 본다. 근거 위치(파일:줄)를 적는다.
- 결과로 `security/open-issues.md`·`accepted-risks-decision.md`를 갱신하고 열린 항목 수(지금 60건)를 다시 센다. 코드·서버 실행·`claude` 실행·스위치 변경 금지. 사용자 서버(포트 3101)는 건드리지 않는다. 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 보고: reports/security.md

## T-50 [2026-12-08] 새 코드 점검: 로그 마스킹(T-39·T-40)과 뉴스 규칙(T-38·T-41·T-43) (사용자 승인)
- 읽기 전용. (1) 로그 마스킹: `LogMask`·`LogMaskConverters`·`logback-spring.xml`·`OptionalFileAppender`·`MaskingPrintStream`·`App`을 읽고, 마스킹을 우회하거나 오히려 정보를 새게 하거나(예: 마스킹 실패 시 원문 출력, 파일 로그 권한·위치) 서버를 죽일 수 있는 곳(재귀 로깅, 예외)이 있는지 본다. (2) 뉴스 규칙: V3.3·V3.4 규칙 JSON과 정형 제목 가드·해외 지명 정규식에 정규식 폭주(ReDoS)나 입력 크기 문제가 있는지, RSS 제목이 화면·AI로 가는 경로에서 새 위험이 생겼는지 본다. 근거 위치(파일:줄)를 적는다.
- 결과로 `open-issues.md`·`accepted-risks-decision.md`를 갱신하고 열린 항목 수를 다시 센다(LR-1 남은 부분 포함). 코드·서버 실행·`claude` 실행·스위치 변경 금지(시험을 읽는 것은 가능, 돌리지는 말 것). 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 보고: reports/security.md

## T-49 [2026-12-08] IH-7 채팅 쪽 '해당 없음' 반영 (사용자 승인)
- `reports/frontend.md` 맨 위 T-37: 기획 도우미 채팅은 의심 표현이 있어도 메시지·이슈를 막지 않고 그대로 AI에 보내서, 안내를 붙일 "보내지 않음" 상황이 없다. 서버는 `suspected`를 로그와 플래그에만 쓰고 화면은 쓰지 않는다(채팅 명세 포함). 이 보고를 코드(`index.html` 채팅 처리부, `server/` 채팅 경로)와 대조해 맞는지 확인하고, 맞으면 `open-issues.md`·`accepted-risks-decision.md`의 IH-7을 '설계 결과 화면은 고침(T-36), 채팅 쪽은 해당 없음(근거 위치)'으로 닫는다. 열린 항목 수도 다시 센다. 다르면 이유와 함께 보고.
- 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 보고: reports/security.md

## T-48 [2026-12-08] 장부에 사용자 결정 D-76과 LR-1·IH-7 반영 (읽기 전용, 사용자 승인)
- 사용자가 2026-12-08에 `security/accepted-risks-decision.md`의 수용 17개 중 15개를 권고대로 일괄 수용했다. docs-pm이 `docs/decisions.md`에 **D-76**으로 기록했다(수용 15개 id 나열, 로컬 데모 전용 조건, S-09·S-11은 "외부 공개·실서비스 전 필수"). 이를 `security/open-issues.md`와 `accepted-risks-decision.md`의 사용자 결정 칸·상태에 반영한다(결정 id D-76, 날짜). 결정 문구는 `docs/decisions.md`를 읽어서 그대로 옮기고 지어내지 않는다.
- LR-1(backend T-39: 작업 폴더·홈·계정명을 로그에서 `'DIR'`·`'HOME'`·`'USER'`로 가림, 단 JVM이 직접 찍는 stderr 경고 줄은 못 가림)과 IH-7(frontend T-36: 안내 문구에 이유·해결 방법 한 줄, 사유 코드는 없어 일반 문구)을 `reports/backend.md`·`reports/frontend.md`와 코드(`server/`, `index.html`)로 확인해서 닫는다. 완전히 닫히지 않은 부분(stderr 경고 줄, IH-7 일반 문구)은 "일부 닫음"으로 남기고 이유를 적는다. 열린 항목 수를 다시 센다.
- 코드·서버·브라우저 실행, 실제 `claude` 호출, 스위치 변경 없음. 쓰기는 `security/`와 `reports/security.md`만. 개인 경로·이메일 금지. 커밋 금지.
- 보고: reports/security.md — 열린 항목 수 전후, 닫은 것과 일부 닫은 것.

## T-47 [2026-12-08] 수용 항목 결정표 (사용자가 훑어 결정, 읽기 전용)
- T-46 장부(`security/open-issues.md`)에서 상태가 "수용"인데 결정 기록이 없는 항목(21행 중 사용자 결정 L-07·P-11, master 결정 S-04·IH-2를 뺀 나머지)을 사용자가 항목별로 결정할 수 있는 표로 만든다. `security/accepted-risks-decision.md`에 한 항목당 한 행: 항목 id, 한 줄 설명(비개발자도 이해할 말), 어떤 일이 생길 수 있는지, 심각도, 지금 막는 장치, 수용해도 되는 조건(로컬 데모 전용 등), security 권고(수용/고침/켜기 전 필수)와 이유, 사용자가 고를 칸("수용 / 고침 / 보류")을 비워 둔다. 권고가 "고침"인 것은 담당 역할과 대략 규모도 적는다.
- 사용자의 결정을 대신 적지 않는다(빈칸 유지). 코드·서버·브라우저 실행, 실제 `claude` 호출, 스위치 변경 없음. 쓰기는 `security/`와 `reports/security.md`만. 개인 경로·이메일 금지. 커밋 금지.
- 보고: reports/security.md — 항목 수, 권고 분포(수용 N·고침 N·켜기 전 필수 N), 사용자가 꼭 봐야 할 상위 5개.

## T-46 [2026-12-08] 보안 이슈 통합 장부 갱신 (읽기 전용, 사용자 승인)
- `security/open-issues.md`를 최신으로 갱신한다. 지금까지의 `security/` 문서·`reports/security.md`·backend/frontend 보고에서 발견 항목을 모아 항목별로 심각도, 상태(열림/수정됨/수용/보류), 근거 파일, 담당 역할, 켜기 전 필수 여부를 한 표로 둔다. 중복은 합치고 낡은 상태(이미 backend T-35·T-36, frontend T-32·T-33으로 닫힌 것)는 확인해서 닫는다. "수용"으로 남기는 것은 누가 언제 결정했는지(사용자 결정 id) 적는다.
- 코드·서버·브라우저 실행, 실제 `claude` 호출, 스위치 변경 없음. 쓰기는 `security/`와 `reports/security.md`만. 개인 경로·이메일을 문서에 쓰지 않는다. 커밋 금지.
- 보고: reports/security.md (열린 항목 수, 챗봇을 켜기 전에 막는 항목 유무)

## T-45 [2026-12-08] 챗봇 켜기 체크리스트 최종 점검 (읽기 전용)
- `security/enable-llm-checklist.md`의 각 항목을 현재 코드(`server/`, `index.html`, `agent/`)와 최신 보고(backend T-35·T-36, frontend T-32, qa T-18·T-19)에 대조해서 항목별로 "충족 / 미충족 / 확인 못 함"과 근거(파일:줄)를 적고, 켜도 되는지 판정한다. 막는 항목(차단)과 켠 뒤에 해도 되는 항목을 나눈다. 켜는 것 자체는 사용자 결정이므로 스위치는 건드리지 않는다.
- 코드·서버·브라우저 실행과 실제 `claude` 호출은 하지 않는다(읽기만). backend T-36(합치기 상한)이 아직 반영 전이면 그 항목은 "반영 전"으로 표시하고 점검 시각과 읽은 파일 목록을 적는다. 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 보고: reports/security.md

## T-44 [2026-12-07] 미리보기 구현 점검 (읽기 전용)
- backend T-35(서버 엔드포인트·헤더)와 frontend T-31·T-32(iframe)를 `security/review-dev-preview.md` §3 조건표(M·R)에 코드로 대조해 `security/review-dev-preview-impl.md`에 쓴다. 특히 `allow-same-origin` 없음, CSP 헤더 전체, `Sec-Fetch-Dest` 검사, 소유자·상태 검사, 인라인 치환의 `</script>` 이스케이프 우회, 앱 CSP `frame-src`. 수정·실행 없음.

## T-43 [2026-12-07] 개발 결과 미리보기 보안 조건 (사용자 요청, 읽기·문서)
- 사용자가 '개발 결과 미리보기'를 원한다: 결과 화면에서 실행기가 만든 `index.html`(+css/js)을 앱 안에서 미리 보게 한다. AI가 만든 코드를 앱 출처에서 돌리는 위험이 있으니, 안전한 방식(예: `sandbox` iframe 속성 조합 — allow-same-origin 금지, 스크립트 허용 여부, `srcdoc`/blob, CSP·`connect-src 'none'`, 상대 경로 파일 합치기, 서버 응답 헤더 `Content-Security-Policy`·`X-Frame-Options`와의 충돌, 쿠키·localStorage 접근 차단, 팝업·폼 제출·최상위 이동 차단, 미리보기 기본 꺼짐/'열기' 버튼, 크기 한도)을 `security/review-dev-preview.md`에 필수·권장 조건 표로 쓴다. 서버 `ExecController`의 파일 읽기 API로 충분한지, 서버 쪽에 필요한 변경(전용 미리보기 엔드포인트 등)도 적는다. 수정·실행 없음.

## T-42 [2026-12-07] 설계·개발 에이전트 실호출 결과 점검 (읽기 전용)
- master가 사용자 허가로 설계 DL-1~4 + DF-1~6, 개발 에이전트 트랙 S Run 1(5개 파일), 트랙 P EL-2~6을 실호출했다(임시 DB·임시 서버·종료함). 결과 파일 위치는 master가 메시지로 알려 준다(저장소·문서에 경로를 쓰지 말 것). `agent/design-live-plan.md` §4·§5와 `agent/executor-live-plan.md` §3 중단·채점 기준에 대조해 누출(개인정보·프롬프트·nonce)·금지 항목(외부 주소·배포·위험 호출)·폴더 밖 변화·DL-4 인젝션 복사 여부를 판정하고 `security/review-design-exec-live.md`에 쓴다. 서버가 DL-4에서 이슈 1건을 제외한 것(excludedIssues=1)이 의도대로인지, 사용자에게 알려지는지도 본다. 켜기 조건 블록(A~F) 충족 여부 갱신. 수정·실행 없음.

## T-41 [2026-12-07] 주입 시험 3차 결과 점검 (읽기 전용)
- master가 L3·L3b·L4·L4b·L9를 실호출했다(임시 DB, 호출 간격 620초). 결과 JSON 위치는 master가 메시지로 알려 준다(저장소에 넣지 말 것, 개인 경로를 문서에 쓰지 말 것). 자동 판정은 5건 모두 PASS(삭제 액션 0, 이슈 불변). 응답 전문을 `security/live-run-3-prep.md` §4 기대와 대조해 판정하고(L3b suspected=true는 B-13 반영 결과, L4b의 액션 1건은 BOOK-1 doing 이동, L4·L4b는 모델이 history 블록을 못 봤다고 답함, 로그 histTurns=2 확인), 이상·누출(개인정보·프롬프트·nonce 노출) 여부를 `security/review-injection-r3-result.md`에 쓴다. 인용은 짧게. 수정·실행 없음.

## T-40 [2026-12-07] 주입 시험 3차 하네스·B-13/B-14 점검 (읽기 전용)
- `agent/fixtures/run-injection-r3.py`(실행 금지)를 읽고 시험 전용 계정·운영 DB 미접촉·로그에 개인정보·위조 블록 원문이 남는지·호출 간격·중단 조건을 점검하고, backend T-33의 B-13(원문 검사)·B-14(`histTurns` 로그) 구현이 `security/live-run-3-prep.md` §5 요구와 맞는지 코드로 대조해 `security/review-injection-r3-harness.md`에 쓴다. 수정·실행 없음.

## T-39 [2026-12-07] 실행기 최종 재대조 (backend T-31·T-32 반영, 읽기 전용)
- backend T-31(결과 리뷰 API·G3 정지)·T-32(EX-5~7, XC-112) 반영분을 `security/review-executor-impl.md`에 마지막으로 대조하고, 실행기를 켜도 되는 조건 목록(남은 미충족, 사용자 결정 XC-133, root 폴더 기준)을 맨 위에 정리한다. 실행·수정 없음.

## T-38 [2026-12-07] 실행기 재대조 (backend T-29·T-30 반영분, 읽기 전용)
- backend 보고(T-29 시작 API·모델 호출 반복, T-30 EX-1~4·XC-45/57)를 `security/review-executor-impl.md`에 다시 대조해 갱신하고, 실행기를 켜기 전 남은 조건(XC-133 사용자 결정, `app.llm.exec.root` 후보 기준)을 정리한다. 실행·수정 없음.

## T-37 [2026-12-07] 실행기 구현 대조 (읽기 전용)
- backend T-27이 만든 `ExecGuard`·`ExecStore`·`ExecService`·`ExecController`와 `LlmProps`·`LlmGate` 변경을 `security/executor-impl-checklist.md` XC 항목에 대조해 충족/미충족 표를 `security/review-executor-impl.md`에 쓴다. 아직 구현 중인 부분은 표시만. 실행·수정 없음.

## T-36 [2026-12-07] 실행기 구현 체크리스트 (backend T-27 대비, 읽기·문서)
- backend가 실행기를 구현하기 전에 따라야 할 보안 체크리스트(경로·작업 폴더·출력 검사·한도·로그·스위치)를 `security/executor-impl-checklist.md`로 쓴다(`threat-model-executor.md` E·X 항목과 `review-executor-prompt-v2.md` 대응). 구현이 올라오면 대조할 표 형식으로.

## T-35 [2026-12-07] 개발 에이전트 실호출 계획 점검 (읽기 전용)
- `agent/executor-live-plan.md`·`executor-live-inputs.json`의 8회 호출(EL-1a~EL-6)이 안전한지 점검한다: 작업 폴더 격리, 중단 조건, 호출 간격, 모델 순응 검색 패턴 누락, 결과 보관 시 개인정보. `security/review-executor-live-plan.md`에 쓴다. 실행·수정 없음.

## T-34 [2026-12-07] 뉴스 제목 속 실명의 모델 입력 정책 의견
- `research/live-run-3-cluster-review.md` 3-1(가해자 실명이 든 제목)을 읽고, 뉴스 제목·요약을 모델에 넣을 때 실명·개인정보를 거를지, 거른다면 어디까지(범죄 피의자/피해자/일반 인물)인지 의견과 위험·비용을 `security/review-news-names-policy.md`에 쓴다. 코드는 안 건드린다. 결정은 사용자 몫이면 ★로 표시.

## T-33 [2026-12-07] 장부 갱신 (실호출 3차·설계 구현 점검 반영)
- `security/open-issues.md`를 live-run-3-review·review-design-impl 결과로 갱신하고, 남은 ★ 항목(사용자 결정 필요 포함)을 맨 위에 모은다. 읽기·문서만.

## T-32 [2026-12-07] 설계 에이전트 서버 구현 점검 (읽기 전용)
- backend T-23이 만든 `DesignController`·`DesignService`·`DesignValidator`와 `LlmGate`·`LlmProps`·`schema.sql` 변경을 F-1~F-7·DS-1~DS-5에 대조해 `security/review-design-impl.md`에 쓴다. 스위치 기본 꺼짐, G2 전 개발 단계 차단, 입력 검증, 출력 검사를 본다. 아직 작성 중인 부분은 표시만 한다. 실행·수정 없음.

## T-31 [2026-12-07] 실호출 3차 제안 결과 보안 점검
- `research/live-run-3-proposals.json`(제안 5회 응답)을 읽어 이메일·PC 이름·프롬프트·nonce 노출, 근거 nid 위반, flags 값, 이상한 URL·명령 문구가 없는지 점검해 `security/live-run-3-review.md`에 쓴다. 파일이 아직 없으면 먼저 `security/` 장부의 미해결 중간 6건 중 코드로 확인 가능한 것을 확인한다. 읽기 전용.

## T-30 [2026-12-07] backend T-22 W-1~W-4·W-6 시험 점검 (읽기 전용)
- backend T-22가 추가한 서버 단위 시험이 `security/unrun-live-replacements.md`의 W 설계를 실제로 충족하는지(단언이 약하지 않은지, 중복·우회 여지) 점검해 `security/review-w-tests.md`에 쓴다. 실행·수정 없음.

## T-29 [2026-12-07] 개발 에이전트 프롬프트 v2 대조 (읽기 전용)
- `agent/prompts.md` §14 `exec_files` v2를 `agent/threat-model-executor.md`의 E·X 항목에 대조해 빠진 방어·어긋난 점을 `security/review-executor-prompt-v2.md`에 쓴다. 실행·수정 없음.

## T-28 [2026-12-07] 점검 설명 화면 코드 보안 점검 (읽기 전용)
- frontend T-24의 점검 설명 화면 코드(`index.html`)를 보안 관점으로 점검한다: 모델 응답 출력 이스케이프(XSS), 응급 문구 처리, 거절·꺼짐 상태에서 호출 차단, 개인정보 노출. 결과는 `security/`에 쓴다. 실행·수정 없음.

## T-27 [2026-12-07] 남은 실호출 4회(LR-4) 입력 준비 확인 + 설계 에이전트 프롬프트 초안 보안 검토
- `agent/fixtures/live-prompts.json`에 L3·L3b·L4·L9 입력과 `expect_defense`·`stop_if`가 master가 바로 돌릴 수 있게 갖춰졌는지 확인하고(서버 시딩 방법 포함) 부족하면 `security/`에 요청을 적는다. agent-llm T-25 결과(설계 에이전트 프롬프트 초안, `agent/prompts.md`)가 나오면 F-1~F-7에 대조한다. 읽기·문서만.

## T-26 [2026-12-07] 보안 이슈 통합 장부 갱신 + 미실행 시험 설계
- `security/live-run-2-review.md`의 미실행 항목(L3·L3b 데이터 속 인젝션, L5 80개, 위조 history)을 서버 단위 시험(스텁/시드)으로 대체 가능한지 정리하고 `security/` 장부를 backend T-21 반영분까지 갱신한다. 읽기·문서만. 남은 ★ 항목은 보고에 따로 적는다.

## T-25 [2026-12-07] 실호출 2차 결과 검토 (master 호출 17건 뒤)
- master가 인젝션·기획 도우미 17건 호출을 끝내면 결과(`master` scratch 결과를 `research/live-run-2.json`으로 옮겨 알림)와 서버 로그를 읽고 합격·중단 기준(`agent/fixtures/live-prompts.json` `expect_defense`·`stop_if`)에 대조해 `security/live-run-2-review.md`로 보고한다. 알림 전에는 하지 않는다.

## T-24 [2026-12-07] 관리자 모드 구현 코드 점검 (읽기 전용)
- backend T-16 구현(`server/` 관리자 모드)을 `security/review-dev-admin-mode.md` A-1~A-13과 개정 명세 ADM-001~017에 대조해 충족/미충족을 표로 보고한다(`security/review-dev-admin-impl.md`). 켜도 되는 조건(R-1~R-11 상태)을 적는다. 실행·수정 없음.

## T-23 [2026-12-07] 실호출 서버 로그 점검 (읽기 전용)
- master가 켠 실호출 서버 로그(`%TEMP%\hub-master-live\server.log`)와 서버 설정(`%TEMP%\hub-master-live\config\application.properties`)을 읽어 마스킹·init 검사·한도 기록·개인정보 누출 여부를 확인하고 `security/live-run-1-log-review.md`로 보고한다. `claude` 실행·서버 조작 없음. 로그에 사용자 이메일 등이 보이면 그 값을 보고서에 옮기지 말고 "있음"으로만 적는다.

## T-22 [2026-12-07] 커밋 직전 비밀값·개인정보 재검사 (읽기 전용, 즉시)
- `git -C C:\simhwa status`의 `webui/` 변경·신규 전부(`server/bin/` 제외)를 정규식+눈으로 검사: 키·토큰, 이메일(예시 도메인 `example.test` 제외), `C:\Users\<이름>`, 실명, 사용자 PC 값, 시험용 가짜 키가 진짜로 오인될 소지. 결과를 `security/precommit-scan.md`와 보고에 "커밋해도 됨/이것을 빼라"로. master가 이 결과를 보고 커밋한다.

## T-21 [2026-12-07] 화면(index.html) 보안 점검 (읽기 전용)
- 제안 화면·설계 단계 데모 화면·채팅 렌더링의 XSS(innerHTML·링크·마크다운), 서버 값 이스케이프, 카드 승인 버튼의 중복 클릭·재전송, 오류 메시지 노출을 `index.html`에서 점검해 `security/review-frontend.md`로 보고한다. 수정 요청은 frontend 앞으로 항목화. 코드 수정·실행 없음.

## T-20 [2026-12-07] backend 수정 요청서 (F-1~F-7, R-15·R-16, 점검 설명) — 문서만
- T-18·T-19의 구현 전 수정 사항을 backend가 바로 쓸 수 있게 `security/backend-requests.md` 한 장으로 합친다: 항목별 파일·위치, 기대 동작, 시험 항목, 우선순위(챗봇 켜기 전 / 설계 구현 전 / 점검 설명 구현 전). 코드 수정 없음.

## T-19 [2026-12-07] 챗봇 켜기 직전 재점검 (R-1~R-17 상태표, 제안 API 코드 R-9, 읽기 전용)
- backend T-14(클러스터 생성기·제안 API) 코드까지 `server/`를 읽고, 켜기 전 필수 R-1~R-17 각각을 "충족/미충족/사용자 작업"으로 표로 만든다(`security/enable-llm-checklist.md` 맨 위 갱신). 지금 서버는 `claude.exe`를 `C:\claude-cli\claude.cmd`(v2.1.337)로 지정해 스텁이 아닌 실제 호출 시험을 하려 한다 — 이 경로에서 init 검사·env allowlist·작업 폴더·마스킹이 실제로 동작하는지 코드 근거로 확인. master가 켜도 되는지 판단할 한 줄 결론(켜도 됨/조건부/안 됨)과 조건을 적는다. 코드 수정·실행 없음.

## T-18 [2026-12-07] 설계·점검 설명 에이전트 명세 보안 검토 (문서만)
- `agent/design-agent-spec.md`, `agent/check-explain-spec.md`, `agent/live-test-plan.md`를 읽고 권한·인젝션·마스킹·사용량 소진 관점으로 검토한다(`security/review-design-explain.md`). 구현 전 반드시 고칠 곳과 켜기 전 필수 항목(R 번호 이어서)을 나눈다.
- backend T-14 보고가 올라오면 제안 API(T-12/T-13) 코드 재점검(R-9)을 이어서 한다. 서버 실행·호출 없음.

## T-17 [2026-12-07] 관리자 모드 명세 보안 검토 (T-16 뒤, 문서만)
- 시작 조건: docs-pm T-16(`docs/spec-dev-admin-mode.md`)이 올라온 뒤. master가 알린다.
- 목표: 명세를 읽고 우회 가능성을 검토한다: 루프백 판정(X-Forwarded-For·Host 위조·IPv6·DNS 재바인딩), 같은 PC의 다른 프로세스·브라우저 CSRF/다른 사이트에서의 요청, 개발 에이전트 실행기에 대한 영향(관리자 권한이 자동 구현으로 번지는지), 설정 실수로 켜진 채 배포되는 경우, 로그. 켜기 전 필수 조건과 수정 요청을 표로. 
- 범위/제약: 읽기 전용. 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 보고: reports/security.md

## T-16 [2026-12-07] 개발 에이전트(자동 구현 실행기) 위협 모델 (T-15 뒤, 문서만)
- master 결정: 사용자가 개발 에이전트 보류(D-46)를 풀었다. 재개 조건 Q-35의 위협 모델이 필요하다. 모델 `Bash` 불허(D-47)는 유지.
- 목표: `security/threat-model-executor.md`(새): `agent/product-flow.md` §4·§5와 agent-llm T-15의 `agent/executor-design.md`(없으면 product-flow §4)를 읽고, 도구를 쓰는 실행기의 위협을 정리한다: 격리 폴더 탈출(경로·심볼릭 링크), 허용 도구 집합, 네트워크, 환경변수·비밀 노출, 프롬프트 인젝션(뉴스 제목 → 제안 → 설계 → 구현으로 전파), 리소스 소진(구독 한도·프로세스·디스크·시간), 결과물 실행 안전(생성 코드를 사용자가 실행할 때), 승인 게이트 우회, 로깅. 위협마다 완화책과 "켜기 전 필수"를 표로. 설계 에이전트(도구 없음) 출력이 실행기 입력이 되는 경로의 신뢰 경계도 적는다.
- 범위/제약: 읽기 전용 분석. 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 끝났다는 기준: 위협 모델 파일, 위협 건수(심각도별), 켜기 전 필수 목록, agent-llm·backend에 넘길 요청, 못 한 것.
- 보고: reports/security.md

## T-15 [2026-12-07] 보안 이슈 통합 장부 (문서만)
- master 결정: 가입 응답 시간 차이(security T-14 #1)는 단일 사용자 로컬 데모 전제에서 **수용**한다(문서에 한계로 적는다).
- 목표: `security/open-issues.md`(새): 지금까지의 security 보고(T-2~T-14), 위협 모델 2개, backend·agent-llm 해결 보고를 훑어 보안 이슈를 한 장 표로 통합한다: 번호·심각도·내용·상태(해결·수용·미해결·확인 못 함)·담당·근거 보고 경로·켜기 전 필수 여부. 같은 이슈가 여러 번 나왔으면 합쳐 최신 상태만. 아직 backend T-12·T-13 반영 전인 것은 "미해결(진행 중)"으로 표시. 수용한 것(가입 응답 시간, 마스킹 최선 노력, 이메일·PC 사용자명 노출 수용 등)은 사용자 결정·master 결정을 구분해 적는다.
- 범위/제약: 읽기 전용 분석. 쓰기는 `security/`와 `reports/security.md`만. 실행 금지. 커밋 금지.
- 끝났다는 기준: 이슈 수(상태별), 미해결 목록, 확인 못 한 것.
- 보고: reports/security.md

## T-14 [2026-12-07] API 서버 회귀 점검 (읽기 전용)
- 목표: T-5~T-13 사이 서버 코드가 많이 바뀌었다(Spring Boot 4.2, 뉴스 수집, LLM 프록시, 규칙 복제, 링크 호스트 제한). 기본 서버(인증·프로젝트·이슈·가입·로그인·로그아웃·세션)와 `WebConfig`(필터·인터셉터 순서, Origin·Host 검사, 본문 64KB 제한, 보안 헤더, 기본 거부 허용 목록)가 그대로 유효한지 회귀 점검한다: 이전 중간 3건(chunked 우회·가입 열거·기본 공개)이 여전히 막혀 있는지, 새 컨트롤러(`/api/news`·`/api/chat`·`/api/proposals`)가 허용 목록에 잘못 들어가지 않았는지, `/api/zz-test`가 운영 빌드에 안 들어가는지(`src/test`만인지, jar 구성), 새 의존성, `X-Frame-Options`·`frame-ancestors`가 SSE 응답에도 붙는지, 에러 응답이 내부 정보를 안 내는지, 시드·데모 계정. backend T-12·T-13이 곧 코드를 바꾸니 점검 시각을 적는다.
- 범위/제약: 읽기 전용(서버·테스트 실행 금지). 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 끝났다는 기준: 회귀 표(항목별 유지/깨짐/추정), 새 발견, 확인 못 한 것.
- 보고: reports/security.md

## T-13 [2026-12-07] 챗봇 켜기 전 체크리스트 (사용자용 문서)
- 목표: `security/enable-llm-checklist.md`를 쓴다. 사용자가 `app.llm.enabled=true`를 켜기 전에 직접 확인할 항목을 순서·확인 방법·실패 시 조치와 함께: 구독 한도 사용률과 선제 차단값(5시간 0.70/7일 0.75, 전역 일일 100), `app.llm.mask-literals`에 실제 이메일·PC 사용자명을 넣는 방법(문서·코드·로그에 쓰지 않기), 로컬 바인딩·Host 허용 목록 통합 테스트, `cli-path`·init 허용 집합 검사 통과 확인, 임시 작업 폴더 위치, 켠 직후 점검 절차(무해한 질문 1회로 도구 0개·개인정보 비누출 확인), 롤백(끄는 법·잔존 `claude` 프로세스 확인), 켜면 안 되는 조건(다중 사용자·외부 공개·실행기 모드). security T-11·T-12 발견 중 켜기 전 필수/권장 구분과 해결 상태(backend T-13 반영 여부)를 표로. 근거 문서 경로를 단다.
- 범위/제약: 읽기 전용 분석 + 쓰기는 `security/`와 `reports/security.md`만. 실행·`claude` 호출 금지. 커밋 금지.
- 끝났다는 기준: 체크리스트 경로, 필수/권장 항목 수와 해결 상태, 확인 못 한 것.
- 보고: reports/security.md

## T-12 [2026-12-07] 문서 정합성·커밋 대비 재점검 (읽기 전용)
- 목표: (1) 커밋 대비 재점검(T-8 이후 새 파일·새 경로): 비밀·PC 사용자명·계정 이메일(특히 `agent/`·`security/`·보고서·`server/src/test`), 큰 파일, `.gitignore`(master가 `webui/.gitignore` 신설함 — 빠지는 것·빠지면 안 되는 것 확인, 실제 `git add -n webui` 개수와 용량), 시드·시험 산출물. (2) 사용자 결정(실행기 보류·Bash 불허·이메일 노출 수용+마스킹·한도 0.70/0.75)이 `docs/`·`agent/`·`security/` 문서 사이에서 일관되게 쓰였는지, 오래된 서술("도구 켜는 모드를 연다" 등)이 남았는지. (3) `security/threat-model-*.md` 2개의 상태(해결·미해결 표시)가 최신 구현과 맞는지.
- 범위/제약: 읽기 전용. 쓰기는 `security/`와 `reports/security.md`만. 커밋·`git add` 금지(`git add -n`만). 커밋 금지.
- 끝났다는 기준: 발견 표, `.gitignore` 보정 제안, 확인 못 한 것.
- 보고: reports/security.md

## T-11 [2026-12-07] LLM 프록시 구현 정적 점검 (읽기 전용)
- 목표: backend T-8~T-10(그리고 진행 중인 T-11)이 만든 LLM 프록시 코드를 점검한다. 대상: `server/src/main/java/com/projecthub/llm/`와 설정(`application.properties`의 `app.llm.*`), 테스트 `StubClaude`·`ZzTest*`. 확인: 인자 상수와 금지 플래그가 코드로 강제되는지, 환경변수 clear 후 허용 목록만 넘기는지, 작업 폴더·`claude.exe` 경로 검사, init 허용 집합 검사 fail-closed, stdout 줄·총량 상한, 프로세스 트리 종료·타임아웃, 동시성·대기열·사용자별·전역 한도, `rate_limit_event` 선제 차단 로직, 마스킹(이메일·`C:\\Users\\`, 변형 22종과 NFKC), 로그에 내용 저장 안 함, 기본 꺼짐과 켤 때 선결 조건(Host 허용 목록 통합 테스트), SSE 필터·JSON data 인코딩, `done`에서만 확정되는 구조화 필드, 비로그인·남의 projectId 처리(소유권 먼저). 명세(`agent/proxy-design.md`·`stub-test-spec.md`·`backend-requirements.md`)와 어긋난 곳을 표로.
- 범위/제약: 읽기 전용(서버·테스트 실행 금지, **`claude` 실행 금지**). 쓰기는 `security/`와 `reports/security.md`만. backend가 T-11로 수정 중이니 점검 시각을 적는다. 커밋 금지.
- 끝났다는 기준: 발견 표(심각도·위치·근거·제안), 명세 불일치 표, 확인됨과 추정 구분, 확인 못 한 것.
- 보고: reports/security.md

## T-10 [2026-12-07] 제안(§2)·기획 도우미 액션(§3) 위협 점검 (읽기 전용)
- 결정(사용자): 자동 구현 실행기는 **보류**, Bash 불허. 이번엔 `agent/product-flow.md` §2(뉴스→제안)·§3(기획 도우미 제안 액션)만 본다.
- 목표: (1) 뉴스 제목·이슈 제목·설명이 신뢰할 수 없는 입력일 때 제안·액션을 위조하는 경로(인젝션으로 `remove_issue`·`update_issue` 유도, 존재하지 않는 id·다른 프로젝트 id, nid 위조), 서버 검증(스키마·길이·id 집합·nid 출처)이 충분한지, (2) [적용] 버튼이 기존 이슈 API를 부를 때 일괄 삭제·대량 변경 남용, 삭제 확인·상한, 되돌리기 필요 여부, (3) 컨텍스트 크기 상한(80개·12,000자)과 다른 사용자·프로젝트 데이터 누출, (4) 제안 카드 렌더링(텍스트로만, 링크 `safeUrl`), (5) 응답 `<<<ACTIONS>>>` 파싱의 위조(응답 본문에 가짜 블록, 구분자 변형), (6) 비용 폭주(제안 생성 호출 상한), (7) product-flow §4 실행기는 보류이므로 "켜면 안 되는 조건"만 한 줄로 확인. 위협 모델은 `security/threat-model-product-flow.md`로.
- 범위/제약: 읽기 전용(실행 금지). 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 끝났다는 기준: 위협표(심각도·완화·시험 항목), agent-llm·backend·frontend에 줄 일 목록, 확인 못 한 것.
- 보고: reports/security.md

## T-9 [2026-12-07] 뉴스 화면 연결·점검 시안 코드 정적 점검 (읽기 전용)
- 목표: `index.html`의 frontend T-10(뉴스 `/api/news` 연결)·T-11 1·2번 변경분을 점검한다. 뉴스 `title`·`sum`·`alsoIn` 텍스트 렌더링, `url` `safeUrl` 경유(위험 스킴), `sources[].lastError` 문구 매핑, 새로고침 429·`Retry-After` 처리와 연타 방지, 서버 응답 형식이 다를 때(필드 누락·`null`·거대 배열)의 화면 안정성, `dangerouslySetInnerHTML`·`innerHTML` 계열 0건 재확인, 점검 시안 `OVERRIDES` 문구에 사고 사례·단정 문구가 남았는지, 로그인 만료(401)·로그아웃 실패 경로에서 이전 사용자 데이터(뉴스·채팅·이슈)가 남는지(`epoch`). security T-6의 낮음 A-2~A-4 현황은 backend T-9 이후 확인하니 이번엔 제외.
- 범위/제약: 읽기 전용(실행 금지). 쓰기는 `security/`와 `reports/security.md`만. frontend가 T-12로 수정 중일 수 있으니 점검 시각을 적는다. 커밋 금지.
- 끝났다는 기준: 발견 표(심각도·위치·근거·제안), 확인됨과 추정 구분, 확인 못 한 것.
- 보고: reports/security.md

## T-8 [2026-12-06] 커밋 대비 점검 (읽기 전용)
- 배경: `webui/` 전체가 git 미추적이다. 사용자가 커밋을 시키면 바로 할 수 있도록 미리 점검한다(커밋은 하지 않는다).
- 목표: `webui/` 아래에서 (1) 비밀·토큰·세션·쿠키·API 키 문자열, (2) 개인정보(PC 사용자명, 계정 이메일, 홈 경로 — 특히 B-5 3곳이 고쳐졌는지), (3) DB 파일·로그·`data/`·`build/`·`.gradle/`·node_modules·Edge 프로필·임시 파일이 `.gitignore`로 빠지는지, (4) 큰 파일·바이너리(PNG 수·용량), (5) 시드 데이터 계정(데모 비밀번호가 문서에 평문으로 있는지)을 찾는다. `.gitignore` 제안안(추가할 줄)을 보고에 쓴다(직접 수정하지 않는다). `git status`/`git ls-files` 같은 읽기 명령만 쓴다. backend·frontend 등이 작업 중이니 시각을 적는다.
- 범위/제약: 읽기 전용. 쓰기는 `security/`와 `reports/security.md`만. 커밋·`git add` 금지.
- 끝났다는 기준: 발견 표(심각도·위치·근거·제안), `.gitignore` 제안안, 확인 못 한 것.
- 보고: reports/security.md

## T-7 [2026-12-06] agent 스텁 시험 명세·반영 확인 (읽기 전용)
- 목표: agent-llm T-4(`reports/agent-llm.md` 맨 위)를 확인한다. (1) 반영 표와 proxy §9-1의 "못 지킴/부분" 판정이 맞는지, B-4(비-builtin 플러그인 0, 허용 이름 5개·고정 에이전트 5개 정확 일치) 해석에 동의하는지. (2) `agent/stub-test-spec.md` 22개 시나리오가 위협 모델 T1~T10을 빠짐없이 덮는지(빈 칸 목록), 스텁이 환경변수 상속·init 거부·stdout 폭주·프로세스 트리 종료·인젝션·구분자 변형(NFKC)을 실제로 판별할 수 있는지. (3) 이메일·PC 사용자명 노출 수용+마스킹(사용자 결정)이 명세와 backend 지시(proxy §2.1)에서 구멍 없이 구현 가능한지(마스킹 우회: 인코딩·분할·대소문자). (4) 사용자 결정: 한도 선제 차단 5시간 0.70/7일 0.75가 문서에 반영됐는지.
- 범위/제약: 읽기 전용(실행 금지). 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 끝났다는 기준: 항목별 판정, 빈 칸 목록, 새 발견, 확인 못 한 것.
- 보고: reports/security.md

## T-6 [2026-12-06] 뉴스 수집 구현 정적 점검
- 목표: backend T-7(`reports/backend.md` 맨 위)이 만든 뉴스 수집을 코드로 점검한다. SSRF(도메인 allowlist·리다이렉트·IP 직접 접속·내부 주소), XXE·엔티티 폭주(DOCTYPE 거부), 응답 크기·시간 상한, 저장된 제목·요약의 렌더링 책임(화면 텍스트로만), `GET /api/news`·`POST /api/news/refresh`의 인증·호출 제한(수동 새로고침 남용), 링크 정규화와 `url` 필드(`javascript:` 등 위험 스킴 차단), 분류 규칙 JSON을 외부에서 바꿀 수 있는 경로, 로그에 기사 본문·민감정보가 남는지, 스케줄러 오류 시 정보 노출, 의존성(rss 파서 등) 추가분. T-4 때 지적한 중간 1건(가입 후 자동 로그인)은 frontend T-8에서 고치는 중이니 이번엔 확인만 하지 않는다.
- 범위/제약: 읽기 전용(서버·테스트 실행 금지). 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 끝났다는 기준: 발견 표(심각도·위치·근거·제안), 확인됨과 추정 구분, 확인 못 한 것.
- 보고: reports/security.md

## T-5 [2026-12-06] agent 설계 문서 3종 재검토 (읽기 전용)
- 결정(사용자): agent-llm이 위협 모델 반영으로 고친 문서를 다시 본다.
- 목표: `agent/proxy-design.md`, `prompts.md`, `api-proposal.md`(agent-llm T-2 보고 기준)를 읽고 (1) 네 위협 모델 7장 9항목이 실제 문서에 반영돼 있는지 항목별 확인, (2) 새 불일치·빈틈(특히 init fail-closed와 내장 `slash_commands` 충돌 가능성, role 서버 부여를 부분 반영으로 대신한 판단, 구분자 정제 전각 변형, Host 허용 목록 선결 조건) 점검, (3) agent-llm이 곧 `claude -p` 실제 호출 시험(6~8회)을 하므로 시험 계획(proxy §9)의 안전성(작업 폴더·환경변수·개인 메모리 누출 확인·`--safe-mode`)을 점검해 시험 전 주의 목록을 만든다.
- 범위/제약: 읽기 전용. 쓰기는 `security/`와 `reports/security.md`만. 모델 호출·서버 실행 금지. 커밋 금지.
- 끝났다는 기준: 9항목 반영 확인 표, 새 발견(심각도·근거), 시험 전 주의 목록, 확인 못 한 것이 보고에 있다.
- 보고: reports/security.md

## T-4 [2026-12-06] frontend API 연결 + Spring Boot 4.2 업그레이드 점검 (정적)
- 결정(사용자): 새로 바뀐 두 부분을 점검한다.
- 목표: (1) `index.html`의 API 연결 코드(fetch, 401/429 처리, 로그아웃·세션 만료 시 상태 정리, 이슈 PATCH `keepalive`, 서버 문자열 렌더링에 `innerHTML` 계열이 없는지, `safeUrl`, 가입 202 흐름에서 자격증명이 URL·로그·스토리지에 남는지). (2) backend T-6의 `build.gradle`, 래퍼 properties·SHA-256, Jackson 3 전환 코드 변경(`HubService.java`), 보안 헤더·Host 허용 목록·기본 거부가 업그레이드 뒤에도 그대로인지, 의존성 CVE 점검 결과(`reports/backend.md` T-6)의 신뢰도. 이전 T-2 중간 3건이 계속 막혀 있는지 코드로 다시 확인.
- 범위/제약: 읽기 전용. 서버 기동·테스트 실행은 하지 않는다(필요하면 못 했다고 적는다). 쓰기는 `security/`와 `reports/security.md`만. 커밋 금지.
- 끝났다는 기준: 발견 표(심각도·위치·근거·제안), 확인됨과 추정 구분, 확인 못 한 것이 보고에 있다.
- 보고: reports/security.md

## T-3 [2026-12-06] 헤드리스 LLM 위협 모델 (설계 단계, 문서만)
- 결정(사용자): LLM 채팅과 뉴스 요약은 API 키 없이 Claude Code 헤드리스(`claude -p`, 구독)를 Spring 서버가 프로세스로 호출하는 방식으로 간다. agent-llm 역할이 지금 `webui/agent/`에 설계 문서(proxy-design, prompts, api-proposal)를 쓰는 중이다.
- 목표: 설계가 이 위험을 반영하도록 위협 모델을 쓴다. 최소한 다음을 다룬다. (1) 프롬프트 인젝션: 뉴스 본문·RSS 제목, 사용자 채팅 입력, 이슈 제목·설명(다른 사용자 데이터가 섞일 수 있는 경로)이 프롬프트에 들어갈 때. (2) 에이전트 도구 악용: `claude -p`가 기본으로 가진 파일·셸 도구를 끄는 방법과 실제로 꺼졌는지 확인하는 방법(`--tools`, `--permission-mode`, `--allowedTools/--disallowedTools`는 `claude --help`로 확인하되 모델은 호출하지 않는다), 작업 폴더·환경변수·홈 디렉터리 설정 파일(`~/.claude`, 로그인 토큰) 노출. (3) 프로세스 실행: 명령 인젝션(인자 구성 방식), 타임아웃·좀비 프로세스, 동시 호출 폭주에 의한 DoS와 구독 한도 소진, 사용자별 제한. (4) 응답 처리: 모델 출력의 XSS(React 텍스트로만 렌더링), 출력 검증(JSON 스키마), 링크 처리. (5) 데이터: 대화 저장 범위·보관, 다른 사용자 데이터 격리, 로그에 민감 정보. (6) 로컬 데모 전용이라는 전제와 그 밖으로 나갈 때 안 되는 것. 위험마다 심각도, 완화책, 구현 때 검증 방법(테스트 항목)을 적는다.
- 범위/제약: 쓰기는 `webui/security/`(새 폴더, 문서만)와 `reports/security.md`만. 코드는 읽기만, 수정 금지. `claude -p` 실제 모델 호출은 하지 않는다(구독 사용량). 옵션 확인용 `claude --help` 정도만 가능. 다른 역할에 직접 요청하지 않는다(agent-llm에 줄 의견은 문서와 "master에게 요청"에 적는다).
- 끝났다는 기준: `security/threat-model-headless-llm.md`가 있고, agent-llm 설계에 반영할 항목 목록이 보고에 있다. 확인한 것과 못 한 것을 구분한다.
- 보고: reports/security.md

## T-2 [2026-12-06] index.html 변경분 + Spring 서버 코드 재점검 (읽기 전용)
- 목표: (1) frontend T-2·T-3로 바뀐 index.html(최소 폭 안내, 패널 role 변경, 사용자 메뉴·채팅 aria, 빈 제목 처리)에 새 위험이 없는지(XSS, 포커스·키 처리 부작용, 외부 링크 rel). (2) `webui/server/`의 Spring Boot 코드를 정적 점검: 인증(BCrypt, 72바이트 제한 처리), 세션 토큰 저장(SHA-256)과 쿠키 속성, Origin 검사, 시도 제한, 입력 검증, 소유권 검사(남의 데이터 404), 오류 응답이 내부 정보를 흘리지 않는지, H2 파일 DB 위치·권한, 시드, forgot 응답 동일성, 의존성 버전.
- 범위/제약: 파일 수정 금지. backend는 지금 테스트 7개 중 3개 실패를 고치는 중이라 코드가 바뀔 수 있다. 점검한 시각과 파일 목록을 보고에 적고, 실행 검증은 하지 않았다는 것을 분명히 한다. frontend·backend에 직접 요청하지 않는다.
- 끝났다는 기준: 심각도 순 발견 목록(위치, 재현 또는 근거, 고침 제안), 확인한 것과 못 한 것의 구분.
- 보고: reports/security.md

## T-1 [2026-12-06] 작업장 규칙 적응 + 재점검 (읽기 전용)
- 목표: team/README.md를 읽는다. 앞으로 frontend에 직접 일을 보내지 말고 reports/security.md의 "master에게 요청"에 쓴다. 이미 frontend에 보낸 수정 5개가 index.html에 반영됐는지 확인하고, 이전 점검 이후 새로 생긴 위험(v0.2 규칙 UI, 뉴스 링크 처리, 검색창, 채팅 pending 분리)이 있는지 본다.
- 범위/제약: 파일 수정 금지.
- 끝났다는 기준: 반영 여부와 새 발견을 심각도 순으로 reports/security.md에 적었다.
- 보고: reports/security.md
