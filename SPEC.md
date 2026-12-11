# SPEC.md — 채팅↔Claude Code 공유 작업 명세 (project_v1)

이 파일은 설계(채팅 또는 spec-designer)와 개발(dev-implementer)의 단일 기준이다. 설계 변경은 이 파일만 고친다.
표시: [확인] 파일·명령으로 확인함 / [문서] 2026-12-08 문서의 기록, 이번에 재실행 안 함 / [가정] 사용자 확인 필요.

## 1. 현재 상태 (재확인 기준일 2026-12-09)
- 구성: `paap/`(Python, 에이전트 명세·평가), `webui/`(ProjectHub: Spring Boot + 단일 HTML). 로컬 개인용, 상용화 없음. [확인: README]
- 방식 A 구현 완료: PAAP Planning 규칙 → DesignService 주입(`PaapRules.java`, `design-paap-envelope.txt`). [문서: followups §5]
- 기준 시험 값: `gradlew test` 269개 통과, `qa run-all` PASS 221 / FAIL 0 / ERROR 0. [문서, 미재실행 — 루프 첫 단계에서 재측정]
- 알려진 낡음: `webui/server/README.md`와 `paap/README.md`의 일부 수치·상태가 낡았을 수 있음. [문서]

## 2. 이번 작업 범위
### 작업 D89-1: 승인된 설계를 PAAP Execution 작업 명세로 내보내기 (1단계, 2026-12-09 사용자 결정 D-89·D-90)
- 설계 기준: `docs/design-paap-link-D89.md` 전체(특히 §2 명세 형식, §4 내보내기 A, §5 보안, §6-1·6-2 webui 변경, §7 결정, §9 확인 결과). 설계안과 다르게 해야 하면 멈추고 §6에 제안만 적는다.
- 할 일:
  1. 서버: `GET /api/projects/{pid}/designs/{id}/handoff` — 승인된(G2) 설계만, 설계 스위치(`app.llm.design-enabled`)를 따름. 명세 텍스트(Markdown)를 돌려준다. 서버는 파일을 쓰지 않고 CLI를 부르지 않는다.
  2. 명세 렌더러: `executorInput` 재정제 재사용. 서버 고정 문장(작업 내용·수정 허용 범위·완료 기준·위험 등급 R1·승인 "대기" — Execution 시작 조건 5개, 위임 입력 5필드)과 nonce 데이터 블록(모델이 쓴 문장은 이 안에만). 이슈는 `depends_on` 순서로 작업 1..n, 배포 이슈 제외. 수정 허용 범위는 설정 `app.handoff.root`(repo·홈 밖, 없거나 잘못되면 내보내기 거부) 아래 프로젝트 폴더. 시험 명령은 `py -c`를 쓰지 않는 형태. 사용자 덧붙임 완료 기준(선택, 길이 제한·정제).
  3. 보안: `DesignValidator.suspicious`·`scrubField`·`PathRules`·루트 검사 재사용, 명세 전용 의심 패턴(시작 조건 문구 위조 "승인:", "수정해도 되는", 명령줄 모양, `.claude`·`CLAUDE.md`·`.env`·`secrets`) 처리. 설계안 §5의 `CLAUDE.md` 이름이 `PathRules.valid`를 통과하는 빈틈은 시험으로 먼저 확인하고, 사실이면 내보내기 경로에서 막는다(실행기 코드 동작 변경이 필요하면 §6 제안).
  4. 내보낸 기록 저장: 설계 id·`contentHash`·시각만.
  5. 화면(`webui/index.html`): 설계 승인 카드 자리에 "작업 명세 내보내기" 카드(미리보기, 복사, `.md` 내려받기, Claude Code 실행 안내: `paap/`에서 열고 `--add-dir <대상 폴더>`).
  6. 시험: 서버 시험 12~15개(정상, 미승인 거부, 스위치 꺼짐, root 없음·잘못됨, 인젝션 문장 데이터 블록 격리, 시작 조건 위조 문구, 금지 이름, 배포 이슈 제외, depends_on 순서, 덧붙임 정제, 기록 저장), qa 항목 2~3개(기존 qa 스크립트 방식).
  7. 문서: 설계안 §6-3 표의 문서들(README 17-19·47-51행, done-definition G 절, roadmap, requirements, api-reference, design-agent-spec §1).
- 수정 허용: `webui/server/src/**`, `webui/server/src/main/resources/application*.properties`, `webui/index.html`, `webui/qa/*.mjs`(새 파일 또는 기존 design-ui 확장), `webui/qa/run-all.ps1`(새 qa 연결 시), 위 7의 문서, 이 SPEC의 §6·§7.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(269 + 새 시험), `qa\run-all.ps1` FAIL 0·ERROR 0, 새 시험 12개 이상 통과. 실제 AI 호출 0회. 실행기(`app.llm.exec.*`)·미리보기 동작은 바꾸지 않는다.

### 작업 D89-2: PathRules에서 지시·비밀 파일 이름 막기 (2026-12-09 사용자 결정)
- 배경: D89-1에서 `PathRules.valid`가 `CLAUDE.md`, `AGENTS.md`, `secrets/keys.json`, `docs/claude.md`를 통과시키는 것을 시험(HandoffApiTest H8)으로 확인했다. 내보내기 경로(`HandoffService.pathOk`의 `BAD_NAME`)에서만 막고 있다.
- 할 일: `HandoffService.BAD_NAME`과 같은 거부 규칙(대소문자 무시, 경로의 모든 칸: claude, agents, gemini, copilot-instructions, secret(s), .env 계열)을 `PathRules.valid`와 `PathRules.validDoc`으로 옮겨 설계 검증(`DesignValidator`), 설계 승인 입력(`DesignService`), 실행기(`ExecService`, `ExecStore`) 모두에 적용한다. `HandoffService`는 PathRules를 쓰게 정리(중복 제거)하되 동작은 같게. 거부되면 각 호출부의 기존 처리(검증 실패·drop·409)를 그대로 따른다.
- 시험: PathRules 단위 시험(막을 이름 대소문자 변형·하위 폴더·확장자 변형, 막지 말아야 할 정상 이름 예: `claudette.js`? 등 경계는 설계에서 정하고 근거를 §7에), DesignValidator가 해당 파일이 든 설계를 거부하는 시험, 실행기 경로 1개. 기존 시험 기대값은 바꾸지 않는다(바꿔야 하면 멈추고 §6).
- 수정 허용: `webui/server/src/**`, `webui/docs/api-reference.md`(해당 시), 이 SPEC의 §6·§7.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(283 + 새 시험), `qa\run-all.ps1` FAIL 0·ERROR 0. 실제 AI 호출 0회.

### 작업 D89-3: 시험을 요구하는 덧붙임이 있으면 명세에 시험 파일 허용 (2026-12-09 사용자 결정)
- 배경: 1.5단계 시험(`docs/design-paap-link-D89.md` §10)에서 사용자 덧붙임 완료 기준(U)이 unittest를 요구했지만 수정 허용 목록에 시험 파일이 없어 PAAP가 충돌을 되물었다.
- 할 일: `HandoffService`에서 정제된 덧붙임 줄 중 하나라도 시험 요구 단어(대소문자 무시: 시험, 테스트, unittest, test)를 담으면, 수정 허용 목록에 `tests/` 아래 `test_*.py` 파일(이름 규칙을 명세 문장으로 고정, 예: "tests/test_<이름>.py (tests 폴더 안의 시험 파일, 개수 제한 3개)")을 서버 고정 문장으로 더하고, 완료 기준 5)의 예시 명령을 `py -B -m unittest discover -s <대상 폴더>\tests -v`로 바꾼다. 완료 기준 1)("목록 밖 파일 0개")과 모순이 없게 문장을 맞춘다. 덧붙임에 시험 요구가 없으면 지금 명세와 바이트 단위로 같아야 한다. 허용 경로는 `PathRules`를 통과해야 한다.
- 시험: 시험 요구 있음(한국어·영어·대소문자), 없음(기존 명세와 동일), 시험 단어가 데이터 블록에만 있고 덧붙임에는 없음(허용 추가 안 함), 덧붙임이 의심 문구로 제외된 경우(추가 안 함).
- 수정 허용: `webui/server/src/**`, `webui/docs/api-reference.md`, `docs/design-paap-link-D89.md`(§10 관찰 항목에 반영 표시), 이 SPEC의 §6·§7.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(287 + 새 시험), `qa\run-all.ps1` FAIL 0·ERROR 0. 실제 AI 호출 0회. 기존 시험 기대값은 바꾸지 않는다.

### 작업 D89-4: 내보낸 기록 화면 표시와 남은 문서 (2단계 중 webui 부분, `docs/design-paap-link-D89.md` §8)
- 배경: D89-1이 내보낼 때마다 `design_handoffs`(설계 id·`contentHash`·시각)에 기록하지만 읽는 곳이 없다. D89-1 진행 기록의 "남은 문제" 문서 4개가 아직 옛 흐름(실행기)을 설명한다. PAAP 평가 케이스 추가(`execution-08`)는 사용자 승인 대상이라 이 작업에 넣지 않는다.
- 할 일:
  1. 서버: `GET /api/projects/{pid}/designs/{id}/handoffs` — 내보내기(`/handoff`)와 같은 접근 검사(로그인·프로젝트 접근·설계가 그 프로젝트 것)와 설계 스위치를 따른다. 응답 `{ "count": 전체 개수, "items": [{ "hash12": contentHash 앞 12자리, "createdAt": 시각, "current": 그 기록의 contentHash가 설계의 지금 contentHash와 같은지 }] }`, 최근 것부터 최대 10개. 기록을 쓰지 않고, 모델을 부르지 않고, `app.handoff.root`가 없어도 동작한다(읽기만). 기록이 없으면 `count` 0, `items` 빈 배열.
  2. 화면(`webui/index.html`): "작업 명세 내보내기" 카드에서 "작업 명세 만들기" 위에 한 줄 — 기록 없음: "아직 내보낸 적이 없어요." / 있음: "지금까지 N번 내보냈어요. 마지막: <시각>" + 마지막 기록의 `current`가 false면 "(그 뒤 설계가 바뀌었어요)". 명세를 만든 뒤 다시 불러 갱신한다. 기록 조회가 실패하면 이 줄만 숨기고 내보내기는 막지 않는다.
  3. 시험: 서버 시험 5개 이상(기록 없음, 내보내기 2번 뒤 count 2·최근순·current true, 다른 사용자·다른 프로젝트 거부, 스위치 꺼짐, 조회가 기록을 늘리지 않음), qa `design-ui.mjs`에 항목 1~2개(기존 방식).
  4. 문서: `webui/docs/api-reference.md`(새 엔드포인트), `webui/server/README.md`(`app.handoff.root` 설정과 내보내기 흐름이 없으면 추가), `webui/docs/user-guide.md`(설계 승인 뒤 "작업 명세 내보내기" 사용법 절), `webui/docs/spec-product-flow.md` 머리말과 `webui/agent/executor-design.md` 머리말에 "D-89로 개발 단계는 PAAP Execution에서 한다. 실행기는 꺼 둠" 배너 한 줄(본문은 바꾸지 않음).
- 수정 허용: `webui/server/src/**`, `webui/index.html`, `webui/qa/design-ui.mjs`, 위 4의 문서, 이 SPEC의 §6·§7.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(290 + 새 시험), `qa\run-all.ps1` 종료 코드 0·FAIL 0·ERROR 0(종료 코드는 파이프 없이 따로 기록). 실제 AI 호출 0회. 기존 시험 기대값은 바꾸지 않는다. 실행기·내보내기 명세 본문은 바꾸지 않는다(H17 바이트 동일 유지).

### 작업 D89-5: 내보내기 카드에 PAAP 범위 강제 안내, 명세 형식과 범위 hook을 묶는 계약 시험 (2026-12-10 사용자 결정 "ProjectHub에 범위 표시 연결")
- 배경: PAAP에 범위 강제 hook(`paap/.claude/hooks/scope.py`, 설계 `docs/design-paap-scope-hook.md`)이 생겼다. 사용자 메시지에서 "수정해도 되는 (파일|폴더)" 줄과 그보다 더 들여쓴 `- <경로>` 목록을 읽어 세션 범위를 정하고, 범위 밖 쓰기와 허용 목록 밖 쉘 명령을 확인창(ask)으로 올린다. `===== 설계 데이터 시작` 뒤는 읽지 않는다. 키 줄이 여럿이면 범위를 고르지 않는다. 그래서 내보내기 명세의 해당 부분 형식이 바뀌면 hook이 조용히 범위를 못 잡는다.
- 할 일:
  1. 화면(`webui/index.html`): "Claude Code에서 실행하는 방법" 상자의 번호 목록 아래에 안내 한 문단(`data-testid="ho-scope-note"`): "PAAP는 이 명세의 '수정해도 되는 파일·폴더' 목록을 읽어, 목록 밖 파일을 고치거나 파일을 쓰는 명령을 실행하려 하면 확인창을 띄워요. 목록에 없는 파일이 꼭 필요할 때만 허용하세요. 같은 대화에서 목록을 바꿔 붙여넣어도 처음 목록 밖 파일은 계속 확인을 받아요."
  2. 서버 계약 시험(새 파일 `HandoffScopeContractTest`, 시험만, 서버 코드 변경 없음): 기존 HandoffApiTest 방식으로 승인된 설계를 내보내 받은 markdown에 대해 (a) `===== 설계 데이터 시작` 앞에서 정규식 `수정\s*해도\s*되는\s*(?:파일|폴더)`에 맞는 줄이 정확히 1개, (b) 그 줄이 `2. 수정해도 되는 파일·폴더: <targetDir> (`로 시작(들여쓰기 0, targetDir은 응답의 값), (c) 그 다음 줄부터 `3. 완료 기준` 전까지 모든 줄이 정규식 `^ {3}- (\S+)(?: \(.*\))?$`에 맞고 경로 칸에 공백이 없음, (d) 데이터 블록 안에 키 정규식에 맞는 줄 0개(설계 문장에 "수정해도 되는 파일"을 넣어도), (e) 시험 요구 덧붙임이 있으면 목록에 `   - tests/test_<이름>.py (`로 시작하는 줄이 있음. 시험 클래스 주석에 scope.py와 설계 문서 경로를 적는다. 3~5개.
  3. qa `design-ui.mjs`: 명세가 보일 때 `ho-scope-note`가 보이고 문구에 "수정해도 되는 파일·폴더"가 든다(항목 1개, 기존 방식).
  4. 문서: `webui/docs/user-guide.md` 6-4-1 절에 범위 확인창 안내 두세 문장.
- 수정 허용: `webui/index.html`, `webui/server/src/test/**`, `webui/qa/design-ui.mjs`, `webui/docs/user-guide.md`, 이 SPEC의 §6·§7.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(296 + 새 시험), `qa\run-all.ps1` 종료 코드 0·FAIL 0·ERROR 0(종료 코드는 파이프 없이 따로 기록). 실제 AI 호출 0회. `webui/server/src/main/**` 변경 0(명세 본문 바이트 동일, H17 유지). 기존 시험 기대값은 바꾸지 않는다.

### 작업 F-1: followups 정리 — 옛 문구 문서, qa TODO 3개, proposal-contract 낡은 기대 4개 (2026-12-10 사용자 위임 "추천대로 계속")
- 배경: `docs/followups-2026-12-08.md` 3-1절에서 "후속"으로 둔 항목들. 근거와 갱신안은 그 문서 1~3장에 있다.
- 할 일:
  1. 문서 옛 문구: `webui/agent/frontend-proposal-spec.md` 98행, `webui/design-notes/proposal-flow-states.md` 68행의 실패 문구를 실제 동작(연결 실패 = "적용하지 못했어요. 서버에 연결할 수 없어요.", 5xx = "적용하지 못했어요. 서버에 문제가 생겼어요. 잠시 뒤에 다시 시도해주세요.")으로 나눠 적는다. 실제 문구는 `webui/index.html`에서 확인.
  2. qa `webui/qa/proposal-ui.mjs`의 TODO 3개(CU06, CU10, CU12)를 실제 확인 항목으로 바꾼다. CU06: 삭제 카드 생성 뒤 다른 곳에서 대상 이슈 수정 → [적용]·[삭제] 시 DELETE 0건과 "그 사이 이슈가 바뀌어서" 안내(N-1 수정 동작). CU10: 다음 채팅 요청 본문의 history에 카드·actions·데이터 구분자가 없다. CU12: 적용 성공 뒤 포커스가 다음 카드 [적용](없으면 채팅 입력)으로, 실패 뒤 [다시 시도]로 간다. 기존 항목의 방식(스텁 SCEN, 요청 가로채기)을 따른다. 확인 결과 제품이 기대와 다르면 **제품을 고치지 말고** FAIL로 두고 §7에 적는다.
  3. `webui/qa/proposal-contract.mjs`의 PA07·PA07b·PA18·PA08을 followups 2장 "시험 갱신안"대로 고친다. 각 check의 원래 의도는 유지한다: PA07 = 근거 항목 키와 형식(`newsId` 추가, `n`+영숫자 형식 검사), PA07b = 지어낸 링크 없음(양쪽 `utm_*` 제거 후 비교, 목록에 없으면 호스트 허용 목록 검사로 대체), PA18 = 내부 정보 노출 없음(근거 제목 필드만 SCEN 마커 검사에서 제외), PA08 = `{days:2}` 허용(새 사용자의 첫 호출로). 바꾼 이유를 각 check 옆 주석에 한 줄씩. 낡은 기대를 고치는 것이며 제품 결함을 가리는 변경이 아님을 §7에 근거와 함께 적는다.
- 수정 허용: 위 두 문서, `webui/qa/proposal-ui.mjs`, `webui/qa/proposal-contract.mjs`, 이 SPEC의 §6·§7. 제품 코드(`webui/index.html`, `webui/server/src/main/**`) 변경 0.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(300), `qa\run-all.ps1` 종료 코드 0·FAIL 0·ERROR 0(proposal-ui 포함, 종료 코드는 파이프 없이 따로 기록). `proposal-contract.mjs --part prop --scen prop_ok`와 `--part act`를 followups 2장의 방식(모의 RSS `MOCK_SCEN=prop_ok` + 스텁 + 관리자 모드)으로 실행해 FAIL 0(실행 방법을 못 찾으면 실행하지 못했다고 적는다). 실제 AI 호출 0회. `qa/summary-latest.md`에 사용자 폴더 경로 0건.

### 작업 F-2: qa proposal-ui 남은 TODO 7개를 실제 확인으로 (2026-12-10 사용자 위임 "추천대로 계속")
- 대상: `webui/qa/proposal-ui.mjs`의 TODO PU04, PU09, PU10, PU11, CU05, CU09, CU11. 각 TODO의 설명과 셋째 인자(확인 방법)를 따르고, F-1에서 CU06·CU10·CU12를 바꾼 방식(스텁 SCEN, 응답 가로채기·지연, 요청 기록)을 쓴다.
- CU05: `docs/followups-2026-12-08.md` N-4에 따르면 "다른 프로젝트에서 만든 제안" 문구는 화면 조작으로 나타나지 않는다(카드는 프로젝트별 채팅에만 보임). 화면 조작으로 재현할 수 없으면 실제로 확인되는 동작(프로젝트 전환 뒤 대기 카드가 닫히고 버튼이 사라짐)을 PASS 항목으로, 문구 자체는 OBS로 두고 이유를 적는다.
- 기대와 다른 제품 동작은 **제품을 고치지 않고** FAIL로 두고 §7에 적는다. 기대를 느슨하게 하지 않는다. 흔들림(타이밍)은 대기 조건(요소·요청 기다리기)으로 풀고 고정 시간 대기는 최소로.
- 수정 허용: `webui/qa/proposal-ui.mjs`, 이 SPEC의 §6·§7. 제품 코드 변경 0.
- 완료 기준: §4 webui 시험 종료 코드 0·실패 0(300), `qa\run-all.ps1` 종료 코드 0·FAIL 0·ERROR 0(종료 코드는 파이프 없이 따로 기록, 제품 결함 FAIL이 나오면 그 항목만 예외로 §7에 근거와 함께), proposal-ui TODO 0개. 실제 AI 호출 0회. `qa/summary-latest.md`에 사용자 폴더 경로 0건.

### 작업 F-3: run-all에 계약 시험 3종 넣기 (2026-12-11 사용자 결정 "run-all에 계약 시험 넣기(추천)")
- 배경: `docs/followups-2026-12-08.md` 3장 — `run-all.ps1`이 `proposal-contract.mjs`, `chat-contract.mjs`, `api-contract.mjs`를 돌리지 않는다. 이 셋은 지금 사람이 서버를 따로 띄워 실행한다(F-1에서 proposal-contract를 서버 3181 + 모의 RSS 3189 `MOCK_SCEN=prop_ok` + 스텁 + 관리자 모드로 실행, `--part prop --scen prop_ok` 와 `--part act` FAIL 0, `--part off` 미실행. §7 F-1). [문서]
- 설계 기준 (파일에서 읽은 요구, 모두 [확인: 2026-12-11 spec-designer가 파일을 읽음, 실행은 안 함]):
  - `proposal-contract.mjs`: `--part off`는 AI 꺼진 서버만(켜져 있으면 종료 코드 3), `--part prop`/`--part act`는 스텁 서버만(꺼져 있으면 종료 코드 3). `prop`은 모의 RSS가 `MOCK_SCEN=prop_ok`로 떠 있고 서버가 `-Mock`으로 그 포트를 보며 **첫 뉴스 수집이 끝난 뒤**여야 한다(수집 전이면 PA05 409만 나오고 나머지를 판정하지 않음). `--scen` 값 하나당 서버를 새로 띄워야 한다. 사용자 한도(제안 하루 5회 등)는 새 이메일로 피한다.
  - `chat-contract.mjs`: 옵션 없음 = AI 꺼진 서버, `--stub` = 스텁 서버. `--stub`에서 C41~C45·C53은 서버를 새로 띄워야 해서 `--only` 없이는 SKIP으로 나온다(스크립트 설계). 가입 12명을 만들고 한도(429)를 일부러 건드리므로 다른 시험과 서버를 같이 쓰지 않는다.
  - `api-contract.mjs`: 화면 불필요. 가입 IP 한도(기본 10회/시간)·로그인 IP 한도(기본 30회/15분)를 쓰고, 뉴스 시험(P48~P81)은 서버의 첫 수집을 최대 90초 기다린다. P42는 계정당 로그인 5회 실패 뒤 429(기본 `app.rate.login-max=5`)를 기대하므로 이 값은 올리지 않는다. 마지막 줄이 `SUMMARY n/m pass` 형식이라 `run-all.ps1`의 `^SUMMARY ` 파서(`PASS n`·`FAIL n`)가 읽지 못한다.
  - 세 스크립트 모두 FAIL이 있으면 종료 코드 1, 서버가 없으면 2, 구성이 안 맞으면 3. 현재 `Run-Test`는 `SUMMARY`가 없으면 합계에 0을 더해 조용히 지나간다.
  - `start-server.ps1`: `-Stub`은 스텁 설정과 가입·로그인·찾기 IP 한도 1000을 쓰고, `-Mock`은 사본의 `FeedSource`가 `127.0.0.1:<MockPort>`를 보게 하며, `-Admin`은 `app.dev-admin=true`만 더한다. `-Stub` 없이는 한도 완화가 없다. 세 스크립트 어디에도 관리자 모드를 요구하는 코드는 없다.
- 설계 결정:
  1. 새 서버 3대를 `run-all.ps1`이 띄우고 끝에 모두 멈춘다(기존 3171·3172·3173과 겹치지 않는 포트, 매개변수로 바꿀 수 있게): 
     - OFF 서버(기본 3174): AI 꺼짐 + `-Mock`. 쓰는 곳: `proposal-contract --part off`, `chat-contract`(옵션 없음), `api-contract`. 가입·로그인 IP·찾기 한도만 환경변수(`APP_RATE_SIGNUP_MAX`, `APP_RATE_LOGIN_IP_MAX`, `APP_RATE_FORGOT_MAX`)로 1000으로 올려 서버에 전달하고(셋 계약 시험 합산 가입이 10회를 넘음), `app.rate.login-max`는 건드리지 않는다. 뉴스는 모의 RSS로 받아 외부 사이트 요청을 새로 늘리지 않는다. [가정: Spring 환경변수 바인딩이 이 속성에 먹힘. 안 먹으면 start-server.ps1에 설정 파일로 주는 작은 스위치를 더한다]
     - PROP 서버(기본 3175): `-Stub -Mock -Admin`(F-1 실행 구성과 같게). 쓰는 곳: `proposal-contract --part prop --scen prop_ok`, `--part act`. [가정: 관리자 모드는 필요 없을 수 있으나 F-1·followups가 이 구성으로 FAIL 0을 얻어 같게 둔다]
     - CHAT 서버(기본 3176): `-Stub`만. 쓰는 곳: `chat-contract --stub`. 한도를 건드리는 시험이라 따로 둔다. [가정: PROP 서버와 합쳐도 전역 하루 한도 300을 안 넘으면 합칠 수 있으나 429 시험이 뒤 시험을 흔들 수 있어 나눔]
  2. 모의 RSS는 `MOCK_SCEN=prop_ok node mock-rss.mjs <포트(기본 3179)>`를 `run-all.ps1`이 직접 띄운다(OFF·PROP 서버가 같이 본다. `-MockPort`로 전달). 끝에 프로세스 트리째 멈춘다.
  3. 서버가 뜬 뒤 첫 수집이 끝날 때까지 기다린다(시험용 새 계정으로 `/api/news`를 읽어 `updatedAt`이 null이 아닐 때까지, 최대 120초 [가정: 수집 약 20~30초]). 못 기다리면 그 시험을 돌리지 않고 ERROR 행으로 적는다. 이 대기 도우미는 `run-all.ps1` 안 함수 또는 새 작은 `webui/qa/wait-news.mjs`.
  4. 요약표 행은 6개: `api-contract`, `chat-contract`(OFF), `chat-contract-stub`, `proposal-contract-off`, `proposal-contract-prop`, `proposal-contract-act`. `-Only`는 이름 앞부분으로도 고를 수 있게(`-Only proposal-contract` 이면 셋 모두). 해당 시험이 선택되지 않으면 그 서버는 띄우지 않는다.
  5. 합계에 반드시 반영: 새 시험이 SUMMARY 없이 종료 코드가 0이 아니면(서버 없음 2, 구성 불일치 3, 서버 기동 실패, 대기 시간 초과) ERROR 1로 센다. `api-contract.mjs`는 마지막 줄을 `SUMMARY PASS n / FAIL m / ERROR 0 / OBS 0 / SKIP 0  FAIL/ERROR: <ids>` 형식으로 바꾼다(종료 코드·판정 로직은 그대로).
  6. 제외(요약표에 SKIP 행도 만들지 않고 이 절과 `api-scenarios.md`에 사유만 적는다): `proposal-contract`의 `--scen prop_key6`·`prop_key_bad`·`prop_bad_nid`·`prop_link`·`prop_few_issues`·`prop_empty`·`prop_garbage` 7개(시나리오마다 서버와 모의 RSS를 새로 띄워야 해 서버 7대·각 1~2분이 더 듦. AI 호출은 스텁이라 0회지만 시간 비용 때문에 이번엔 제외, 후속 후보). `chat-contract --stub`의 C41~C45·C53(서버를 새로 띄워 `--only`로 따로 돌리도록 스크립트가 설계됨, 기본 SKIP 그대로 둠). 실제 AI(`claude`)를 부르는 구성은 어떤 것도 넣지 않는다.
  7. `run-all.ps1` 종료 코드: 합계 FAIL+ERROR > 0 이면 1, 아니면 0(지금은 FAIL이 있어도 0이라 F-1 기록처럼 따로 표를 읽어야 함). (2026-12-11 사용자 결정: 1로 바꿈)
- 할 일:
  1. `webui/qa/run-all.ps1`: 위 결정 1~5·7 구현. 헤더 주석(사용법·포트 목록)을 갱신. 새 서버는 기존처럼 `Start-Qa`(창 없이, 로그는 `%TEMP%\hub-qa-all…`)로 띄우고 `Wait-Health` 300초, 못 뜨면 `throw` 하지 말고 해당 시험 행을 ERROR로 적고 나머지는 계속한다. 새 서버 태그는 기존 `$tag`에 `c`·`d`·`e`를 붙인다. `finally`에서 새 서버 3대, 모의 RSS, 설정한 환경변수(`APP_RATE_*`, `MOCK_SCEN`)를 모두 정리한다.
  2. `webui/qa/api-contract.mjs`: 마지막 SUMMARY 줄 형식만 변경(결정 5).
  3. `Run-Test`: 새 시험의 ERROR 계산(결정 5). 기존 시험(chat-ui 등)의 판정·재실행 동작은 바꾸지 않는다. 재실행(첫 FAIL 뒤 한 번 더)은 새 시험에도 적용되지만 모두 새 이메일을 쓰므로 한도에 걸리지 않아야 한다(걸리면 §7에 적고 그 시험만 재실행에서 제외).
  4. 처음 돌렸을 때 새 시험이 FAIL이면: 원인을 F-1과 같은 방식으로 가린다. 시험 기대가 코드와 어긋난 낡은 기대(근거 파일·줄과 함께)면 그 check만 최소로 고치고 주석 한 줄과 §7에 근거를 적는다. 제품 동작 문제로 보이면 **제품을 고치지 않고** FAIL로 두고 §7에 적는다. 기대를 느슨하게 하지 않는다. `chat-contract`·`api-contract`·`proposal-contract --part off`는 최근 실행 기록이 없다(미확인)는 점을 감안한다.
  5. 문서: `webui/qa/api-scenarios.md`의 실행 순서(10행, 184~186행 근처)에 "run-all이 이 시험을 포함한다"와 제외 항목·사유를 적는다. `docs/followups-2026-12-08.md` 64행에 처리 표시 한 줄(허용 범위에 포함).
  6. 실행: `qa\run-all.ps1`을 출력 파일로 돌리고 `$LASTEXITCODE`를 따로 기록(전체 한 번). 다른 run-all·`start-server`가 같은 시각에 돌고 있지 않은지 먼저 확인한다(포트·`%TEMP%` 겹침 흔들림, §7 F-2 기록). 끝난 뒤 3174·3175·3176·3179가 응답하지 않는지, `hub-qa-all…`을 뺀 `hub-qa-server*`·`hub-qa-llm-work*` 새 폴더가 남지 않았는지 확인.
- 수정 허용: `webui/qa/run-all.ps1`, `webui/qa/api-contract.mjs`(SUMMARY 줄; 3번 결과에 따라 낡은 check 기대 최소 수정), `webui/qa/proposal-contract.mjs`·`webui/qa/chat-contract.mjs`(낡은 기대 최소 수정만, 위 4번 규칙), 필요 시 새 `webui/qa/wait-news.mjs`, `webui/qa/start-server.ps1`(위 1번 가정이 틀렸을 때 설정 파일 스위치 하나만; 기존 동작 불변), `webui/qa/api-scenarios.md`, `docs/followups-2026-12-08.md`, `webui/qa/summary-latest.md`(run-all이 다시 씀), 이 SPEC의 §6·§7. 제품 코드(`webui/index.html`, `webui/server/src/**`)·`lib.mjs` 변경 0. `lib.mjs`는 새 시험이 쓰지 않으므로 건드리지 않는다.
- 완료 기준: `.\gradlew.bat test` 종료 코드 0, 300개 통과(변화 없음). `qa\run-all.ps1` 전체 1회 종료 코드 0(출력 파일, 종료 코드 따로), 요약표에 새 시험 6행이 보이고 각각 FAIL 0·ERROR 0이며 합계 FAIL 0·ERROR 0(제품 결함 FAIL이 나오면 그 항목만 예외로 §7에 근거와 함께). 계약 시험의 FAIL이 요약표 숫자에 들어가는지 확인: 새 시험 하나를 `--only`가 아닌 방식으로 일부러 실패시키지는 말고(시험을 고치지 않는다), 가짜 입력으로 `Run-Test`의 SUMMARY 없음·종료 코드 2 경로가 ERROR 1로 세어지는지만 확인해 §7에 적는다(예: `-Only proposal-contract-off`에 존재하지 않는 포트). 이 스크립트가 띄운 서버 3대와 모의 RSS는 끝난 뒤 모두 종료. `qa/summary-latest.md`에 사용자 폴더 경로 0건. 실제 AI 호출 0회(스텁만). 기존 시험(chat-ui·proposal-ui·check-ask-ui·design-ui·dev-admin-ui·dev-admin)의 행·판정 변화 없음.

### 작업 F-4: 관리자 모드와 챗봇을 같이 켜면 기동 거부 (D-77 후속, 2026-12-11 사용자 결정 "관리자+AI 같이 켜면 기동 거부(추천)")
- 배경: D-77(`webui/docs/decisions.md` 135행)은 "관리자 모드와 챗봇을 같이 켜지 않는다"인데 서버는 `DevAdmin.java` 124~125행에서 WARN만 한다(security N-6, `security/review-dev-admin-impl.md` 54행). 실행기(`app.llm.exec.enabled`)와의 조합은 118·123행이 이미 거부한다. [확인: 2026-12-11 spec-designer가 파일을 읽음, 실행은 안 함]
- 설계 기준 (읽어서 확인한 사실):
  - QA 스텁 구성이 이 조합을 쓴다: `start-server.ps1 -Stub`은 `app.llm.enabled=true`, `app.llm.allow-test-cli=true`, `cli-path=<jdk>/bin/java.exe`, `cli-name=java.exe`, `cli-prefix-args=...|com.projecthub.llm.StubClaude`를 쓰고(40행, 39행), `-Admin`이 `app.dev-admin=true`를 더한다(45~47행). 쓰는 곳: `run-all`의 `dev-admin-ui`(3172, `dev-admin-ui.mjs` 3행 `-Stub -Admin`)와 F-3의 PROP 서버(3175). 그냥 거부하면 이 둘이 기동 실패로 ERROR가 된다.
  - `allow-test-cli`만으로 예외를 두면 안 된다: 이 값이 true면 `LlmStartup`이 `cli-name`·`cli-prefix-args` 검사를 끄고(43~44행) 진짜 `claude.exe`도 돌릴 수 있다(`enable-llm-checklist.md` 50행도 `allow-test-cli=true`를 위험 조합으로 둠). 그래서 이 값 하나로는 "진짜 구독을 안 쓴다"를 보장하지 못한다.
  - `StubClaude`는 서버 시험 소스(`src/test`)의 클래스이고 `start-server.ps1`이 시험 클래스패스를 `-cp`로 줘서 돌린다(28~39행). 운영 jar에는 없다. [가정: bootJar에 시험 클래스가 들어가지 않음 — 구현자가 `build.gradle`과 jar 목록으로 확인]
- 설계 결정:
  1. 거부 조건: `app.dev-admin=true` 이고 `app.llm.enabled=true`(현재 124행과 같은 판정)이며 **스텁 CLI가 아닐 때**. 거부는 기존 방식 그대로 `bad` 목록에 사유를 더해 123행의 `IllegalStateException`("관리자 모드(app.dev-admin=true)를 켤 수 없어요: …")으로 나간다. 124~125행의 WARN은 지운다(대신 아래 4번 로그).
  2. 스텁 CLI 예외(좁게): 아래 셋이 **모두** 참일 때만 예외. (a) `app.llm.allow-test-cli=true`, (b) `app.llm.cli-name`이 `java.exe`(대소문자 무시), (c) `app.llm.cli-prefix-args`를 `|`로 나눈 마지막 칸이 정확히 `com.projecthub.llm.StubClaude`. 판정은 `DevAdmin` 안의 작은 정적 함수(예: `isStubCli(Environment)`)로 두고 `LlmProps`·`LlmStartup`은 건드리지 않는다. 이유: 이 조합이면 CLI가 가짜 `java.exe StubClaude`라 구독을 쓰지 못하고, 진짜 `claude.exe`를 쓰는 구성은 (b)·(c)에서 걸러진다. 이 속성들은 설정 파일·명령 인자로 줄 수 있어 "일반 실행에서 도달 불가"는 아니지만, 도달하려면 가짜 CLI를 직접 구성해야 하고 그 서버는 챗봇이 가짜라 위협(N-6: 구독 한도 사용)이 성립하지 않는다. [가정: 사용자 설정 파일을 쓰는 사람은 이미 로컬 소유자라 추가 위협 아님. 더 좁히고 싶으면 `cli-path` 파일명이 `java.exe`인지도 검사할 수 있음]
  3. 오류 문구(고정 문장, 값은 넣지 않음): "관리자 모드와 챗봇(app.llm.enabled)이 함께 켜져 있어요. 로그인 없이 같은 PC의 프로세스가 구독 한도를 쓸 수 있어서 같이 켤 수 없어요(D-77). 둘 중 하나를 끄세요." 기존 사유 문장처럼 `bad`의 한 항목으로 들어간다.
  4. 예외로 통과하면 WARN 한 줄: "관리자 모드와 챗봇이 함께 켜져 있지만 가짜 CLI(StubClaude)라 허용해요. 시험 전용이에요." (실제 구독 호출 없음을 로그로 남김). 진짜 CLI로 거부될 때는 로그 대신 예외만.
  5. 검토한 대안과 버린 이유: (A) PROP 서버에서 `-Admin`만 빼기 — F-3의 `dev-admin-ui`(3172)는 `-Stub -Admin`이 본질(관리자 화면+스텁 챗봇)이라 `-Admin` 제거 불가. 그래서 서버 예외가 필요하다. 단 PROP 서버의 `-Admin`이 필요 없는지는 F-3이 미검증(§7 F-3 "남은 문제")이라 이번에 **함께 확인**하고, 필요 없으면 PROP에서만 `-Admin`을 빼 조합 자체를 줄인다(선택, 확인되면 이 작업 허용 범위에 포함). (B) `allow-test-cli` 하나로 예외 — 위 이유로 버림. (C) 별도 시험 전용 스위치(`app.dev-admin-allow-llm`) 추가 — 운영 설정에도 그대로 존재해 우회 스위치가 되므로 버림. (D) 스텁 시험을 `DevAdmin` 클래스패스 존재 검사(`Class.forName("com.projecthub.llm.StubClaude")`)로 판정 — 서버 클래스패스에는 없고 시험 프로세스(JVM `-cp`)에만 있어 서버 JVM에서는 못 봄. 버림.
- 할 일:
  1. 서버 `webui/server/src/main/java/com/projecthub/DevAdmin.java`: 위 결정 1~4 구현(118행 근처 `bad` 목록에 사유 추가, 124~125행 WARN 교체). 다른 파일 변경 없음.
  2. 시험 `webui/server/src/test/java/com/projecthub/DevAdminStartupTest.java`에 추가(기존 `assertRefused` 방식, 기존 기대값은 바꾸지 않음): (a) `--app.dev-admin=true --app.llm.enabled=true`(진짜 구성처럼 `allow-test-cli` 없음) → 거부, 메시지에 `app.llm.enabled` 포함. [가정: `LlmStartup`이 먼저 `cli-path` 부재 등으로 실패하면 사유가 달라질 수 있다. 그러면 `DevAdmin` 검사가 먼저 나오게 순서를 확인하거나, 빈·`cli-path` 설정으로 `LlmStartup`을 통과시켜 시험한다. 구현자가 실제 순서를 확인해 적는다], (b) `allow-test-cli=true`만 있고 `cli-name`이 `claude.exe` → 거부(진짜 CLI로 우회 불가), (c) `allow-test-cli=true` + `cli-name=java.exe` + 마지막 칸이 `StubClaude`가 아닌 prefix → 거부, (d) 스텁 구성 전부(a~c 충족) → 기동 성공, WARN 한 줄 포함, (e) `app.llm.enabled=false`(기본) + 관리자 → 기동 성공(기존), (f) 거부 문구에 값(경로·이메일)이 안 섞임. 기존 시험 중 관리자+`app.llm.enabled=true`를 함께 쓰는 것이 있으면(조사에서는 `DevAdminTest`·시험 클래스의 `llm` 속성 조합이 없음 — 구현자가 grep으로 재확인) 그 클래스만 이유와 함께 보고한다.
  3. qa `webui/qa/dev-admin.mjs`: ADM14b는 `--app.dev-admin=true`만 줘서 `app.llm.enabled` 기본값(false)이라 이 변경 영향이 없다(스크립트 3행 "app.llm.enabled 는 항상 꺼짐", 70행 `cli: ['--app.dev-admin=true']`). 따라서 ADM14b 기대는 **바꾸지 않는다**(요청서의 "WARN이 거부로 바뀜"은 N-6 경고가 대상이고 ADM14b가 보는 줄은 "관리자 모드 켜짐" WARN이라 별개. 구현자가 124행 WARN 문구가 ADM14b의 `관리자 모드 켜짐` 줄 수 1개 기대와 겹치지 않는지 확인). 새 확인 추가: `refuse('ADM28a', '--app.dev-admin=true --app.llm.enabled=true(진짜 구성)', …)`가 기동 거부 + 로그에 거부 문구, `ADM28b` 가짜 CLI 구성이 아님을 보이기 위해 `allow-test-cli=true` + `cli-name=claude.exe` 조합도 거부(기동 시 `LlmStartup`이 먼저 떨어지는 경우 사유가 다를 수 있어 "거부됨"만 확인하고 사유는 OBS). 스텁 예외 통과는 `dev-admin-ui`(3172)가 실제로 이 구성으로 뜨는 것으로 갈음한다. 기존 ADM 항목의 기대는 느슨하게 하지 않는다.
  4. `webui/qa/start-server.ps1`: 변경 없음이 원칙(스텁 구성이 위 조건 a~c를 이미 충족, 39~40행). 조건이 하나라도 안 맞으면 구성을 고치고 그 이유를 §7에 적는다.
  5. PROP 서버 `-Admin` 필요성 확인: `run-all.ps1`의 PROP 서버 구성과 `proposal-contract.mjs --part prop --scen prop_ok`·`--part act`를 `-Admin` 없이 직접 한 번 돌려 FAIL 0이면 PROP에서 `-Admin`을 뺀다(허용 범위에 `run-all.ps1` 포함). FAIL이면 그대로 두고 §7에 근거.
  6. 문서: `webui/docs/decisions.md` D-77 행 마지막 칸에 "2026-12-11 기동 거부 구현(스텁 CLI 예외)" 표시(0장 U-15 줄은 건드리지 않음), `webui/docs/spec-dev-admin-mode.md`(ADM-011 줄 근처에 새 요구 또는 ADM-007에 항목 추가: 챗봇 동시 켜짐 거부와 스텁 예외, 시험 ID), `webui/server/README.md`(관리자 모드 절에 "챗봇과 같이 켜면 기동 거부, 시험용 가짜 CLI만 예외" 한두 문장. 절이 없으면 `app.handoff.root` 절 옆), `webui/docs/user-guide.md`에 관리자 모드 안내가 있으면 같은 한 문장(없으면 안 만든다). 보안 문서(`webui/security/`)는 §3 금지라 **고치지 않는다**: `security/review-dev-admin-impl.md` N-6·`open-issues.md` 219행(AD-4 "기동 WARN만")은 낡아지므로 §6에 "보안 담당 갱신 요청"으로 적는다(구현자가 §6 제안만 적음).
- 수정 허용: `webui/server/src/main/java/com/projecthub/DevAdmin.java`, `webui/server/src/test/java/com/projecthub/DevAdminStartupTest.java`(필요 시 `DevAdminTest.java`는 추가만), `webui/qa/dev-admin.mjs`, `webui/qa/start-server.ps1`(위 4번 예외 시), `webui/qa/run-all.ps1`(위 5번 결과에 따라 PROP의 `-Admin`만), `webui/docs/decisions.md`(D-77 행), `webui/docs/spec-dev-admin-mode.md`, `webui/server/README.md`, `webui/docs/user-guide.md`(해당 시), `webui/qa/summary-latest.md`(run-all이 다시 씀), 이 SPEC의 §6·§7. 금지: `webui/security/` 문서, `LlmProps`·`LlmStartup`·그 외 `main` 코드, `index.html`, 기존 시험 기대값 변경.
- 완료 기준: `.\gradlew.bat test` 종료 코드 0, 실패·오류 0, 300 + 새 시험(최소 5개 이상, 개수는 §7에 적음). `qa\run-all.ps1` 전체 1회(출력 파일, `$LASTEXITCODE` 따로) 종료 코드 0, 요약표 모든 행 FAIL 0·ERROR 0(특히 `dev-admin-ui`·`proposal-contract-prop`·`proposal-contract-act`가 기동 거부 없이 통과, `dev-admin`은 새 ADM 항목 포함 FAIL 0). 다른 run-all·start-server가 같은 시각 돌지 않는지 먼저 확인(§7 F-2·F-3 기록). 끝난 뒤 3170~3200 리스너 0개. 실제 AI 호출 0회(스텁만). 구현자는 commit하지 않는다. `qa/summary-latest.md`에 사용자 폴더 경로 0건.

### 작업 F-5: 제출용 저장소에서 실제 언론 기사 내용 제거 — 지어낸 문장으로 교체 (2026-12-11 사용자 결정)
- 배경: 이 프로젝트를 학교 과제로 GitHub 저장소 링크로 제출한다. 실제 언론 콘텐츠(기사 제목, 요약·리드 문장, 기사 URL, "(서울=연합뉴스) 홍길동 기자 =" 같은 바이라인, 기자 이메일)가 들어 있으면 안 된다. 사용자가 **작업 저장소 안에서 직접** 지어낸 문장으로 바꾸기로 했다(제출본과 작업 코드를 같게 유지). [문서: 사용자 결정 2026-12-11]
- 범위 밖 (이 작업이 아님, 나중 단계): 제출용 사본에서 `webui/research/`, `webui/security/`, `webui/team/reports/security.md`, 디자인 시안 그림 `webui/design/screens/**`·`webui/design-notes/svg/**` 폴더 전체를 뺀다. 그래서 F-5는 **제출본에 남는 파일**만 고친다. 이 폴더들의 파일은 이번에 건드리지 않는다.
- 조사 목록 (읽기 전용 조사 결과, 줄 번호는 대략. 구현자가 각 파일을 직접 열어 확인하고 §7에 실제 건수를 적는다) [가정: 목록이 전부가 아닐 수 있음, 마지막 7번 전체 검색으로 보완]:
  - `webui/index.html` 1863~1876행 근처 상수 `NEWS`·`NEWS_HUB`: 실제 기사 7건(2026-12-06 Nate 제목·요약)과 nate URL 2개.
  - `webui/design/data.json`(`design/extract.js`·`build.py`가 index.html에서 뽑음): 같은 7건·URL. `design/screens/`는 제출에서 빠지지만 `data.json`은 남는다.
  - `webui/server/src/test/resources/news-rules-testcases.json`(약 126건), `news-rules-testcases-add.json`(약 36건), `cluster-guard-testcases-t31.json`(13건, 기상특보 제목): 실제 제목·요약·바이라인. `news-rules-v1.json`·`news-rules-v2.json`도 실제 문장이 있는지 확인한다.
  - 시험 소스: `NewsRulesTest.java`(약 33·45~51·113행, V3.1 회귀 129·143·167·197행, T-22 179행의 "알려진 불일치" 목록, T-38 222행, T-41), `NewsTest.java`(약 172~176행의 짧은 실제 사건 문구, 251행 유사도 0.6~0.8·sameEvent 쌍, 정형 제목 2개 "[사진] 타나차, …"·"[프로농구 중간순위] 6일" 꼴).
  - `webui/server/src/main/java/com/projecthub/news/NewsText.java` 220행 근처 주석의 실제 제목.
  - `webui/agent/prompts.md` 299~302행 근처 실제 기사 인용 예시.
  - 실제 사건 이름: `index.html`의 `CAMP.background`("12/6 청도 캠핑카 고립" 꼴), `webui/server/src/main/resources/seed-data.json`과 `webui/server-node-draft/src/seed-data.json`("청도 캠핑카 고립, 거제 캠핑장 SUV 사고"), 제안 `why` 문장. 시험이 이 문자열을 단언하는지 grep으로 먼저 본다.
  - `webui/team/reports/data-news.md`(실제 제목 인용 약 7곳), `webui/team/reports/backend.md`(약 1곳).
  - `docs/followups-2026-12-08.md` 74행의 개인 경로 `C:\Users\<사용자 이름>` → `<사용자>`.
  - `docs/CHANGELOG.md` 등 다른 md의 짧은 인용은 7번 검색으로 찾는다. 이미 지어낸 자료(`qa` 모의 RSS·proposal-ui·design-ui·news-mock)와 `FeedSource.java`·RSS 피드 주소 목록은 대상 아님. `paap/`에는 기사가 없어 대상 아님.
- 교체 원칙:
  1. 지어낸 문장은 실제 사건·기관·인물·지명과 겹치지 않게 쓴다(가공의 지명·사건, 예: "가나다시 …"). 실제 기자 이름·이메일·언론사 바이라인 형식은 쓰지 않는다. URL은 `https://example.invalid/…`로 한다.
  2. 시험 입력을 바꿀 때 **시험의 원래 의도를 지킨다**: 같은 규칙 경로·분기를 지나가게 하고(제목 접두 `[사진]`·`[속보]`, 대괄호·말머리, 기상특보 같은 같은 종류 반복, 유사도 구간 0.6~0.8 + sameEvent 등), 양성·음성 건수가 의미가 있는 곳은 건수를 유지한다. 기대값은 새 입력에 맞게 다시 쓰되 **확인을 지우거나 느슨하게 하지 않는다**. 의도가 바뀌는 곳은 §7에 이유와 함께 적는다. 규칙 데이터 파일(testcases json)을 바꾸면 그 파일을 읽는 시험의 건수 단언도 같이 맞춘다.
  3. `NewsText.java`는 **주석 한 줄만** 바꾼다(코드 변경 0).
  4. 사건 이름은 일반화한다("캠핑 중 고립 사고" 꼴). 시험이나 qa가 옛 문자열을 단언하면 새 문자열에 맞춰 기대만 바꾼다. `qa/run-ui.mjs`가 관찰하는 문자열(거제·용인·청도·"9건" 등, 관찰만)이 새 데이터와 어긋나면 그 관찰 값만 맞춘다(§3 "테스트를 고치지 않는다"의 예외: 데이터 교체로 인한 입력 문자열 보정만, 판정 기준은 안 바꿈. 그 줄을 §7에 적음).
  5. `design/data.json`은 `extract.js` 또는 `build.py`를 실행할 수 있으면 index.html에서 다시 뽑고, 아니면 해당 7건·URL을 손으로 index.html과 같은 값으로 바꾼다. 어느 쪽인지 §7에 적는다. 두 스크립트가 `design/screens`를 다시 만들면(그림 파일 변경) 그 결과는 되돌린다(범위 밖이라 `git status`로 확인).
  6. 개수가 바뀌는 단언(예: "9건")은 새 데이터의 실제 개수로 맞추되 이유를 적는다.
  7. 마지막 전체 검색(제출본에 남는 파일 대상, `webui/research/`·`webui/security/`·`webui/team/reports/security.md`·`webui/design/screens/`·`webui/design-notes/svg/`·`build/`·`.git` 제외): (a) 언론 기사 URL 0건 — `yna.co.kr/view`, `newsis`, `news.nate.com`, 그 밖의 기사 개별 주소(피드 엔드포인트 주소는 허용), (b) 바이라인 0건 — `=연합뉴스`, `기자 =`, `특파원 =`, (c) 제거될 연구 샘플 제목 0건 — `webui/research/news-eval/*.json`에서 제목 목록을 뽑아(읽기만, 목록은 임시 폴더에 두고 저장소에 남기지 않음) 앞 14자 접두로 grep, (d) 개인 경로 `C:\Users\<사용자 이름>` 0건, (e) 기자 이메일 모양 0건(`example.*`·`.test`·`.invalid` 시험용 값 제외). 남는 항목은 §7에 파일·줄·사유로 적고 임의로 두지 않는다. 판단이 애매한 짧은 일반 구절은 [가정]으로 적어 사용자에게 넘긴다.
- 수정 허용: `webui/index.html`(상수 `NEWS`·`NEWS_HUB`·`CAMP` 등 기사·사건 데이터 문자열만, 로직 변경 0), `webui/design/data.json`(`extract.js`·`build.py`는 읽기·실행만, 코드 변경 0), `webui/server/src/test/resources/` 아래 testcases·규칙 json, 시험 소스 `NewsRulesTest.java`·`NewsTest.java`(입력·기대값 교체, 위 2번 규칙) 및 위 4번에 따라 옛 문자열을 단언하는 시험 소스·`webui/qa/run-ui.mjs`, `webui/server/src/main/java/com/projecthub/news/NewsText.java`(주석만), `webui/agent/prompts.md`, `webui/server/src/main/resources/seed-data.json`, `webui/server-node-draft/src/seed-data.json`, `webui/team/reports/data-news.md`, `webui/team/reports/backend.md`, `docs/followups-2026-12-08.md`(74행), 7번 검색에서 나온 md의 인용 문구, 이 SPEC의 §6·§7. 금지: `webui/research/`·`webui/security/`·`webui/team/reports/security.md`·`webui/design/screens/**`·`webui/design-notes/svg/**`(제출에서 빠질 폴더, 이번에 안 고침), `FeedSource.java`·`main` 코드 로직, `paap/`, 이미 지어낸 qa 자료(7번 검색에서 실제 기사가 나올 때만 예외), 시험 삭제·약화. `webui/server/build/` 산출물은 손대지 않는다(빌드가 다시 만들며 추적 대상 여부는 `git ls-files`로 확인해 §7에 적음).
- 완료 기준: `.\gradlew.bat test` 종료 코드 0, 실패·오류 0, 개수 305개(변화 없음. 달라지면 이유를 §7에 적음). `qa\run-all.ps1` 전체 1회(출력 파일, `$LASTEXITCODE` 따로) 종료 코드 0, 요약표 모든 행 FAIL 0·ERROR 0. 다른 run-all·start-server가 같은 시각 돌지 않는지 먼저 확인하고 끝난 뒤 3170~3200 리스너 0개. 위 7번 전체 검색 (a)~(e)가 0건(허용 예외는 §7에 근거). 시험 의도 유지 증거: 바꾼 시험별로 바꾸기 전·후 입력 건수와 단언 개수를 §7에 표로 적는다(단언 개수 감소 0). 실제 AI 호출 0회(스텁·모의만). 구현자는 commit하지 않는다. `qa/summary-latest.md`에 사용자 폴더 경로 0건.

### 작업 F-6: PAAP Execution 결과 자동 반영 1단계 (2026-12-11 사용자 결정 D-92 "자동 연동", 전달 방식 결과 파일)
- 설계: `docs/design-paap-result-sync.md` 전체. **§12(보안 검토 반영)가 §2~§6보다 우선**한다. 결정 표는 §9(D-92-1~12, 모두 권고안), `webui/docs/decisions.md` D-92.
- **검증 방식 (2026-12-11 사용자 결정, §4·§5보다 우선):** 작업 중에는 **컴파일만** 확인한다(`cd webui\server` → `.\gradlew.bat compileJava compileTestJava` 종료 코드 0). 시험 코드는 기능과 함께 **작성**하되 `gradlew test`·`qa run-all`·브라우저 확인은 **돌리지 않는다**(마지막 통합 검증 단계에서 한 번에). §5의 "3회 재시도"는 컴파일 실패에만 적용.
- 구현 내용 (서버 `webui/server`):
  1. 스키마: `design_handoffs`에 토큰(20자, `SecureRandom` 영숫자)·허용 목록(소문자, 줄바꿈 구분)·대상 폴더 이름 칼럼 추가. 새 표 `design_issue_links(design_id, ref, issue_id)`(§12 H2, `approve()`에서 **새로 만든 이슈만** 기록), `design_handoff_results`(UNIQUE(handoff_id, file_sha256)), `design_handoff_result_items`(§5-5). 기존 DB에 안전하게 추가되는 방식(기존 스키마 관리 방식 따름, `IF NOT EXISTS`/`ALTER … ADD COLUMN IF NOT EXISTS`).
  2. `HandoffService.export`: 토큰 발급·저장, 명세 서버 문장에 §4의 1~4(반환 형식 문장, 허용 목록에 `paap-result.json`, 완료 기준 항목, 데이터 블록 **밖**에 handoffId·token·해시12와 JSON 예시). "수정해도 되는" 문구는 기존 한 곳만(§3-1). `HANDOFF_SUSPECT`에 §12 M5 패턴 추가. 응답에 `handoffId`.
  3. 새 클래스(예: `HandoffResultService`)와 엔드포인트 §6-1 세 개(`sync`·`confirm`·`undo`), 기존 `GET …/handoffs` 항목에 `id`·결과 요약. 파일 읽기는 §12 M2, 파싱은 §3-2 + §12 L3, 폴더 검사는 §12 M3·L5, 자동 조건은 §5-2 ①~④ + §12 H1(ACL·소유자·원격 드라이브)·H2·M4·M6, 이슈 변경·undo는 §12 M6, 소유 사슬 §12 L2, 속도 제한 §12 L6, 오류·로그 §12 L4. 서버는 결과 폴더에 **쓰지 않고** CLI를 부르지 않는다.
  4. 화면(`webui/index.html`): §6-2 내보내기 카드 상태줄·[반영]·[되돌리기]·"자체 보고" 라벨, 카드가 보일 때 20초 폴링(§12 L6, 최대 2시간, 반영되면 중지). 추가로 **프로젝트 개요에 들어갈 때** 그 프로젝트의 최근 내보내기(최신 승인 설계, 결과 미반영)마다 `sync`를 1회 호출해 반영되면 진행률이 바로 오르게 한다(사용자 보고: 개요 화면에서 연동이 안 보였음). 데모 모드는 호출 안 함. 모델 문장은 textContent로만.
  5. 시험 작성(실행은 통합 검증 때): 서버 단위·API 시험 — 정상 자동 적용, 토큰·해시·handoffId 불일치, 중복 키·뒤 토큰·문자열 id·실수 exit·BOM·16KB 초과, 링크/junction 폴더(가능한 범위, Windows 권한 없으면 건너뜀 표시), 목록 밖 파일·점 파일·깊이 초과, exit≠0 → 확인 모드, existing_id 연결 이슈 → 확인 모드, 공유 ACL 루트 → 확인 모드(ACL 판정 함수를 분리해 가짜 ACL 목록으로 단위 시험), 멱등(같은 sha), undo 뒤 재적용 안 됨, confirm 때 sha 바뀌면 거부, 소유 사슬 어긋남 404, 속도 제한 429. 명세 문장 변경으로 깨질 기존 시험(덧붙임 번호, `HandoffScopeContractTest` 등)은 **의도를 유지하며** 새 문장에 맞춘다(약화 금지, 바꾼 단언은 §7에 표로). qa `design-ui.mjs`에 카드 상태줄 확인 항목 추가(실행은 나중).
  6. 문서: `webui/docs/api-reference.md`(새 엔드포인트), `webui/server/README.md`(결과 파일, 루트 ACL 안내 §12 H1의 icacls 명령 — 서버는 권한을 바꾸지 않음), `webui/docs/user-guide.md`(자동 반영 사용법·한계 "자체 보고"), `docs/design-paap-link-D89.md` §1-1·D5에 "결과 되돌리기는 design-paap-result-sync.md로 대체" 한 줄.
- 수정 허용: `webui/server/src/**`(main·test·resources), `webui/index.html`, `webui/qa/design-ui.mjs`, 위 6번 문서, 이 SPEC §6·§7. 금지: `paap/`(규칙·hook 변경 없음, D-92-10), `webui/security/`, 결과 폴더(`C:\paap-handoff`)에 쓰기, 실제 AI 호출, 시험 삭제·약화.
- 완료 기준: `.\gradlew.bat compileJava compileTestJava` 종료 코드 0. §7에 바뀐 파일 목록, 새 시험 목록(이름·확인 내용), 바꾼 기존 단언 표, 설계와 다르게 한 점·미구현 항목(이유)을 적는다. 구현자는 commit하지 않는다.

### 작업 F-7: AFK 전체 파이프라인 1단계 (2026-12-11 사용자 결정 D-93)
- 설계: `docs/design-afk-pipeline.md` 전체, 특히 §4(단계·서버 변경), §4-1(`claude -p` 실행), §5(인증), §6(안전장치), §7(범용화·스택 프로필), §10(결정 목록, 모두 권고안), §11(1단계 범위). 사용자 결정 보충: 시험 명령은 허용 + 사후 검사, **하루 1개 프로젝트**로 시험 운영. 결과 반영은 F-6(`HandoffResultService`, `POST …/handoffs/{hid}/sync`)을 쓴다.
- **검증 방식(사용자 결정, §4·§5보다 우선):** 작업 중엔 컴파일·구문만 확인한다(`.\gradlew.bat compileJava compileTestJava`, `py -B -m py_compile <새 py 파일들>`, `node --check`). 시험은 작성만 하고 실행은 통합 검증 때. 실제 `claude` 호출 0회(가짜 claude만 작성).
- 구현 내용:
  1. 스크립트 `paap/tools/afk_pipeline.py`(+ 필요 시 `paap/tools/afk/` 모듈): 진입점 `--project-id N` 또는 `--from-news`, 단계 0~9(설계 §4), 로그인(비밀번호는 환경 변수, `claude` 자식 환경에서 제거), PAAP 사본 `C:\paap-afk\paap` 준비(`evals/tools/build_eval_copy.py` 방식 재사용 또는 호출), 대상 폴더 빈 폴더 생성, 2턴 `claude -p`(§4-1, 1턴 변경 0일 때만 2턴 고정 문구), 사후 검사(폴더 밖 변경·외부 URL·점 파일·설치 파일), sync 호출, 멈춤 조건과 `C:\paap-afk\HALT`(§6-2), 하루 1회 상한, 실행 시간 상한 30분, 보고서 파일(`C:\paap-afk\reports\<날짜>-<key>.md`: 무엇을 했는지·가정·결과·멈춘 이유·사용자가 볼 곳), 로그. `--dry-run`(claude·서버 쓰기 없이 계획만 출력). `--claude-cmd`로 가짜 claude 주입 가능.
  2. 단위 시험 `paap/tools/tests/test_afk_pipeline.py`(가짜 서버·가짜 claude): 뉴스 시작·직접 만든 프로젝트 시작 둘 다 끝까지, 멈춤 조건마다 HALT 생성, 자식 환경에 비밀번호 없음, 대상 폴더 밖 쓰기 0, 하루 상한, 1턴 변경 시 멈춤.
  3. 서버: 설계 `approve`에 자동 승인(`auto:true` → `approved_by='afk'`), revoke API, 프로젝트 `origin`(news/manual) 필드, 스택 프로필 `static-web`·`python`·`docs`(PathRules·DesignValidator·Handoff 명세 문장·design 프롬프트의 정적 웹 고정 부분을 프로필별로; 시험 명령은 `py -m unittest` 그대로라 `paap/.claude` hook 변경 없음), 시험 작성.
  4. 화면(`webui/index.html`): "새 프로젝트" 폼(이름·키·목표·요구사항 자유 입력, 뉴스 무관), 설계에 "AI 자동 승인" 배지와 되돌리기.
  5. 문서: `paap/tools/README.md`(또는 기존 README 절) 사용법·안전장치·멈춤 해제, `webui/docs/api-reference.md`, `webui/docs/user-guide.md`, `webui/docs/decisions.md`의 D-87·D-90·D-92 행에 "D-93로 일부 변경" 표시.
- 수정 허용: `paap/tools/**`(새 폴더), `webui/server/src/**`, `webui/index.html`, `webui/server/src/main/resources/**`(design 프롬프트 포함), 위 5번 문서, 이 SPEC §6·§7. 금지: `paap/.claude/**`·`paap/CLAUDE.md`(PAAP 규칙 변경 없음), `webui/security/`, 실제 `claude` 실행, `C:\paap-handoff`·`C:\paap-afk` 실제 쓰기(시험은 임시 폴더), git push, 시험 삭제·약화.
- 완료 기준: 위 컴파일·구문 확인 종료 코드 0. §7에 바뀐 파일, 새 시험 목록, 설계와 다르게 한 점, 미구현(이유)을 적는다. commit하지 않는다.

### 작업 F-8: 로컬 1인 모드(로그인 없음) (2026-12-11 사용자 결정 "로컬환경에서 나만 사용하기 때문에 계정도 필요없긴 해")
- 배경: AFK 실행이 전용 계정으로 돌아 사용자 화면에 결과가 안 보였다. 혼자 쓰는 로컬 환경이므로 로그인 없이 한 사용자로 동작하는 모드를 둔다. **기본값 꺼짐**(제출본·기존 동작 그대로).
- **검증 방식(사용자 결정):** 작업 중엔 컴파일만(`.\gradlew.bat compileJava compileTestJava`, `py -B -m py_compile`). 시험은 작성하되, 이번 작업에서 새로 쓴 시험 클래스와 `paap/tools/tests`만 돌려 확인해도 된다(전체 qa는 통합 검증 때).
- 구현:
  1. 설정 `app.local-single-user`(기본 false), `app.local-user-email`(선택). 켜지면 서버 기동 시 "나" 사용자를 정한다: `local-user-email`이 있으면 그 계정, 없으면 `users` 중 가장 먼저 만들어진 계정(예약 도메인·`afk@projecthub.local` 제외), 하나도 없으면 `local@projecthub.local`을 만든다. 기동 로그에 "로컬 1인 모드: 사용자 id N" 한 줄(WARN).
  2. 켜져 있으면 인증 인터셉터가 세션 없는 요청을 그 사용자로 처리한다(`/api/auth/me`도 그 사용자). 같은 출처(Origin) 검사·Host 허용 목록·속도 제한은 **그대로** 둔다. 서버 바인딩 주소가 루프백(127.0.0.1/localhost/::1)이 아니면 **기동 거부**. 관리자 모드(DevAdmin)와 같이 켜면 기동 거부. `/api/auth/signup`·`login`·`forgot`은 켜져 있으면 404 또는 그대로 두되 영향 없게(구현자 판단, §7에 적음).
  3. 화면(`webui/index.html`): `/api/auth/me`가 성공하면 지금처럼 로그인 화면 없이 들어간다(대개 이미 그 흐름이면 변경 최소). 로컬 1인 모드면 로그아웃 버튼을 숨기거나 눌러도 무해하게.
  4. 기존 데이터 합치기: 켜질 때 `afk@projecthub.local` 계정이 있으면 그 계정의 프로젝트를 "나"에게 옮긴다(프로젝트 키가 겹치면 옮기지 않고 WARN 로그). 한 번만, 멱등.
  5. AFK 스크립트(`paap/tools/afk_pipeline.py`): `PH_AFK_EMAIL`·`PH_AFK_PASSWORD`가 없으면 로그인을 건너뛰고 `/api/auth/me`로 확인만 한다(로컬 1인 모드 전제, 실패하면 지금처럼 HALT). 시험 추가(가짜 서버에서 로그인 없이 진행).
  6. 시험: 꺼짐 기본 동작 불변(로그인 없으면 401), 켜짐이면 세션 없이 200·같은 사용자, 비루프백 바인딩 거부, 관리자 모드와 같이 켜면 거부, Origin 다른 POST는 여전히 거부, afk 계정 프로젝트 이전(키 충돌 시 건너뜀).
  7. 문서: `webui/server/README.md`(켜는 법과 위험: 이 PC의 다른 프로그램이 로그인 없이 API를 부를 수 있다), `webui/docs/user-guide.md`, `paap/tools/README.md`(로그인 없이 실행), `webui/docs/decisions.md`에 D-94 행.
- 수정 허용: `webui/server/src/**`, `webui/index.html`, `paap/tools/**`, 위 문서, 이 SPEC §6·§7. 금지: `paap/.claude`, `webui/security/`, 실제 DB 파일 직접 수정, 실제 claude 호출, push.
- 완료 기준: 컴파일 종료 코드 0, 새 시험과 `paap/tools/tests` 통과, §7 기록. commit하지 않는다.

### 작업 F-9: DB를 MariaDB로 전환 (2026-12-11 사용자 결정 D-95 "풀스택 구조(Java Spring + React), DB는 MariaDB")
- 배경: 지금은 H2 파일 DB(`application.properties` `spring.datasource.url=jdbc:h2:file:…`), Spring JDBC 직접 SQL(`schema.sql` 약 170줄, Java 9개 파일). MariaDB는 사용자가 설치 중이다(`projecthub` DB, `projecthub@localhost` 사용자, 비밀번호는 환경 변수 `DB_PASSWORD`). **설치 전에도 코드 전환은 끝낼 수 있게** 한다.
- **검증 방식(사용자 결정):** 작업 중엔 컴파일과 바뀐 부분 시험만. 서버 시험은 H2 **MariaDB 호환 모드**(`jdbc:h2:mem:…;MODE=MariaDB;DATABASE_TO_LOWER=TRUE` 등)로 돌린다. 진짜 MariaDB 시험은 설치 뒤 통합 검증 때.
- 구현:
  1. 의존성: `org.mariadb.jdbc:mariadb-java-client`(runtimeOnly). H2는 시험(`testRuntimeOnly`)과 기존 데이터 이전 도구용으로만 남긴다.
  2. 설정: 기본 프로필 = MariaDB `jdbc:mariadb://${DB_HOST:127.0.0.1}:${DB_PORT:3306}/${DB_NAME:projecthub}`, 사용자 `${DB_USER:projecthub}`, 비밀번호 `${DB_PASSWORD}`(기본값 없음, 파일에 비밀번호를 쓰지 않는다). `h2` 프로필(`--spring.profiles.active=h2`)로 기존 H2 파일 DB를 계속 쓸 수 있게 둔다(MariaDB 없을 때 실행·데모용). 시험은 H2 MariaDB 모드.
  3. 스키마: MariaDB 문법 `schema.sql`(InnoDB, utf8mb4, `BIGINT AUTO_INCREMENT`, `CLOB`→`LONGTEXT`, `IF NOT EXISTS`, 인덱스·UNIQUE·FK 유지, `ALTER … ADD COLUMN IF NOT EXISTS`는 MariaDB 지원). 같은 파일이 H2 MariaDB 모드에서도 돌아야 한다. 안 되는 구문이 있으면 `schema-h2.sql`을 따로 두되 차이는 최소, 두 파일의 표·칸 이름이 같은지 비교하는 시험 1개.
  4. Java SQL: H2 전용 구문(`MERGE INTO`, `FETCH FIRST`, 시퀀스·IDENTITY 조회, 날짜 함수 등)을 둘 다에서 되는 표준·MariaDB 구문으로. `GeneratedKeyHolder` 키 이름 대소문자(H2 `ID` vs MariaDB `id`/`GENERATED_KEY`)를 안전하게(`getKey()`/`getKeys()` 대소문자 무시). `SELECT *`의 칼럼 이름 대소문자에 기대는 시험(예: H12 `List.of("ID", …)`)은 대소문자 무시 비교로(의도 유지).
  5. 데이터 이전 도구: 기존 H2 파일(`webui/server/data/apphub.mv.db`)을 읽어 MariaDB로 옮기는 일회용 명령(예: `--app.migrate-from-h2=<경로>` 기동 옵션 또는 별도 main 클래스). 표마다 행 수를 비교해 출력, 대상 DB가 비어 있지 않으면 거부(덮어쓰지 않음). 원본 H2 파일은 읽기만.
  6. 문서: `webui/server/README.md`(MariaDB 설치·DB/사용자 만들기·`DB_PASSWORD`·`h2` 프로필·이전 명령), `webui/docs/decisions.md` D-95 행(풀스택: Spring + React(Vite) + MariaDB, F-9·F-10), `.env.example`류가 있으면 키 이름만.
- 수정 허용: `webui/server/**`(build.gradle, src, resources, README), `webui/docs/decisions.md`, `webui/qa/*`의 서버 실행 인자(필요 시 `h2` 프로필 지정만), 이 SPEC §6·§7. 금지: `webui/index.html`(F-10에서), `paap/`, 실제 데이터 파일 수정·삭제, 비밀번호를 파일에 쓰기, push.
- 완료 기준: 컴파일 0, H2 MariaDB 모드로 `gradlew test` 전체 통과(이번엔 서버 시험 전체를 돌린다: DB 전환이라 회귀 위험이 큼), 바꾼 시험 단언 표를 §7에. commit하지 않는다.

### 작업 F-10: 프론트를 정식 React 프로젝트(Vite)로 분리 (D-95, F-9 다음)
- 배경: 지금 화면은 `webui/index.html` 한 파일(약 4,200줄)에 React + 브라우저 안 Babel 변환(CDN importmap). 이것을 `webui/frontend/`(Vite + React, JSX 파일로 분리)로 옮기고 빌드 결과를 Spring이 내보낸다. **화면 동작·문구·API 호출은 바꾸지 않는다**(순수 구조 이전).
- 구조: `webui/frontend/`에 Vite + React 18 + zustand 4 + Tailwind 3(npm, PostCSS; CDN·importmap·Babel standalone 제거). `npm run build` 결과 `webui/frontend/dist/`. `package-lock.json` 커밋, `node_modules`·`dist`는 `.gitignore`. 버전은 지금 CDN과 같은 메이저(react 18.3.x, zustand 4.5.x, tailwind 3.4.x).
- 옮기는 순서(턴 절약·안전): ① 지금 `<script type="text/babel">` 본문을 거의 그대로 `src/App.jsx`(+`main.jsx`)로 옮겨 빌드·실행되게 한다(전역 의존·`window` 사용은 import로 바꿈) → 커밋 가능한 상태 확인 → ② 큰 덩어리부터 파일로 나눈다(`src/api.js`(fetch 래퍼), `src/store.js`, `src/components/*`, `src/pages/*`(개요·백로그·보드·설계·제안·뉴스 등), 상수 데이터 `src/data/*`). 나누기는 동작 변화 없는 이동만. 턴이 모자라면 ①까지 + 나눈 만큼만 하고 남은 것은 §7에.
- 화면 동작·문구·DOM 구조·API 호출은 바꾸지 않는다(qa UI 시험이 그대로 통과해야 함). `<head>`의 보안 메모·포커스 스타일·`meta referrer`는 유지(CSS는 `src/index.css`로). 빌드 후 인라인 스크립트가 없어지므로 기존 "CSP 못 건다" 메모는 갱신.
- 서버 연결: `app.index-file` 기본값을 `../frontend/dist/index.html`로, 정적 파일 `GET /assets/**`를 `dist/assets` 아래에서만 읽기 전용으로 내려준다(경로 정규화·`..` 거부·디렉터리 목록 없음, MIME 지정, 캐시 헤더 선택). `spring.web.resources.add-mappings=false`는 유지하고 전용 핸들러로. 개발용으로 Vite dev 서버가 `/api`를 3001로 프록시하게 `vite.config.js` 설정.
- 옛 `webui/index.html`을 읽는 코드 정리: `CampRulesSyncTest`·`server/scripts/check-camp-rules.mjs`(캠핑 규칙 동기화 확인), `ApiTest`(index 응답), `design/extract.js`·`design/build.py`(디자인 데이터 추출), `qa/run-ui.mjs`·`start-server.ps1`·`restart-server.ps1`·`run-gradle-test.ps1`·`dev-admin.mjs`(index 경로 인자), `HubService`·`ExecService`·`ExecPreview`·`ExecController`·`CampRules` 등 Java의 `index.html` 언급(대부분 PathRules류 파일 이름이면 건드리지 않음 — 의미를 보고 판단). 새 소스 위치(`frontend/src/...`)나 빌드 산출물을 보게 바꾸되 확인 의도는 유지. 다 옮긴 뒤 옛 `webui/index.html`은 지운다(git 기록에 남음).
- 문서: `webui/README.md`·`webui/server/README.md`(빌드·실행 순서: `cd webui\frontend; npm ci; npm run build` → 서버 실행), `webui/docs/user-guide.md` 실행 절, `webui/docs/decisions.md` D-95 행에 F-10 표시.
- 검증(구조 이전이라 예외적으로 실행 확인): `npm run build` 종료 코드 0, `.\gradlew.bat compileJava compileTestJava` 0, 바뀐 서버 시험(`ApiTest`·`CampRulesSyncTest` 등)만 통과, 그리고 `h2` 프로필로 서버를 띄워 qa `run-ui.mjs` 한 번(화면이 뜨고 기존 확인이 통과하는지; 포트는 3001 말고 31xx 빈 포트). 전체 qa는 통합 검증 때.
- 수정 허용: `webui/frontend/**`(새), `webui/index.html`(이동 후 삭제), `webui/server/src/**`, `webui/server/scripts/**`, `webui/design/extract.js`·`build.py`(경로만), `webui/qa/**`(경로·실행 인자만, 판정 기준 변경 금지), `.gitignore`, 위 문서, 이 SPEC §6·§7. 금지: `paap/`, `webui/security/`, 3001 서버·`webui/server/data/`, push.

## 3. 수정 허용 범위
- 허용: 이번 작업 절(§2)에 적힌 파일·폴더만.
- 금지: `.git`, `.env*`, `secrets/`, `webui/security/` 문서, 원본 repo(`C:/PAAP`, `C:/simhwa`), `paap/.claude`(설정·hooks).
- 테스트를 통과시키려고 테스트를 고치거나 지우지 않는다.

## 4. 완료 기준과 검증 (명령은 실행 후 종료 코드를 기록)
- webui 시험: `cd webui\server` → `.\gradlew.bat test` 종료 코드 0, 실패 0. [가정: 기준 269개 이상]
- paap 시험: `cd paap` → `py -B -m unittest discover -s evals/scoring`, `py -B -m unittest discover -s evals/evaluation/fixtures/clean` 종료 코드 0(결과 파일을 쓰지 않는다. `run_tests.py`는 기본으로 대상 폴더에 `test_result.txt`를 써서 추적 중인 fixture를 바꾸므로 여기서 쓰지 않는다. 2026-12-09 사용자 결정). `evals/execution/fixtures/mini`는 종료 코드 1이 정상.
- 작업별 완료 기준은 §2에 함께 적는다.

## 5. 루프 규칙
1. dev-implementer는 §2 작업만 구현하고 §4 명령으로 검증한다.
2. 실패하면 원인을 보고 수정 후 재검증한다. **최대 3회.** 3회 후에도 실패면 멈추고 실패 내용을 §7에 적어 보고한다.
3. 같은 오류가 연속 2회면 방법을 바꾸지 말고 멈추고 보고한다.
4. 설계 변경이 필요하면 구현을 멈추고 §6에 제안만 적는다. SPEC §1~§5 수정은 사용자 승인 후에만 한다.
5. R2(외부 서비스 변경, 배포, push)와 R3(비밀정보, 강제 푸시, DB 삭제)는 하지 않는다. 구독을 쓰는 실제 AI 호출은 승인 후에만 한다.

## 6. 설계 변경 제안 (승인 대기)
- 없음. (D89-2의 H8 단언 뒤집기 제안은 2026-12-09 사용자가 승인했고 메인 세션이 반영했다. §7 참고)
- 보안 담당 갱신 요청 (F-4, 설계 변경 아님, `webui/security/`는 §3 금지라 구현자가 고치지 않음): D-77 기동 거부가 구현돼(2026-12-11, `DevAdmin.java`, 스텁 CLI 예외 있음) 아래 문서가 낡았다. 낡은 부분: `security/review-dev-admin-impl.md` N-6("기동 WARN만", 54행 근처)과 `security/open-issues.md` 219행(AD-4 "기동 WARN만"). 갱신안: "관리자 모드 + `app.llm.enabled=true`는 기동 거부. 예외는 `allow-test-cli=true` + `cli-name=java.exe` + `cli-path` 파일명 `java.exe` + `cli-prefix-args` 마지막 칸 `com.projecthub.llm.StubClaude`일 때뿐(시험 전용 가짜 CLI). 설정 파일·명령 인자로 줄 수 있어 도달 불가는 아니지만 챗봇이 가짜라 구독 한도 위협이 성립하지 않음". 시험: `DevAdminStartupTest` F-4(a~e), qa `dev-admin.mjs` ADM28a·b.

## 7. 진행 기록 (dev-implementer가 갱신, 시도 횟수·명령·종료 코드·남은 문제)
- 작업 D89-1 (2026-12-09, 시도 1회, 실패 없음)
  - 기준(전): `webui\server`에서 `.\gradlew.bat test` 종료 코드 0, 269개 통과.
  - 구현: `HandoffService`(새), `DesignController`(GET handoff), `DesignService.refined`(executorInput 동작 그대로, 이슈 ref·제외 사유별 개수 추가), `ExecGuard.COMMAND_LINE` 가시성만 package-private, `schema.sql`(`design_handoffs`), `index.html` 카드 교체, `qa/design-ui.mjs` D10~D12, `qa/run-all.ps1`(환경변수 `APP_HANDOFF_ROOT`·`APP_HANDOFF_ALLOW_TEST_ROOT`로 임시 root 전달), 문서 6종.
  - 후: `.\gradlew.bat test` 종료 코드 0, 283개(269 + `HandoffApiTest` 14), 실패 0·오류 0.
  - `powershell -NoProfile -ExecutionPolicy Bypass -File qa\run-all.ps1` 종료 코드 0: PASS 237 / FAIL 0 / ERROR 0 (design-ui 26 -> 42). `qa/summary-latest.md`에 사용자 폴더 경로 없음 확인.
  - `PathRules.valid("CLAUDE.md")`는 true(빈틈 사실, 시험 H8로 확인). `PathRules`·실행기는 그대로 두고 내보내기 경로(`HandoffService.pathOk`)에서만 막음.
  - 실제 claude 호출 0회. paap 시험은 이번 작업 범위 밖이라 실행하지 않음.
  - 남은 문제: `webui/server/README.md`·`user-guide.md`·`spec-product-flow.md`·`executor-design.md` 배너는 §2 허용 문서 목록에 없어 고치지 않음. 1.5단계(처음부터 끝까지 한 번)는 미확인.
- 작업 D89-2 (2026-12-09, 시도 1회, 기존 시험 1개 충돌로 중단)
  - 구현: `PathRules`에 `BAD_NAME`(`(?i)^(?:claude|agents|gemini|copilot-instructions|secrets?|\.?env)(?:\..*)?$`)을 옮겨 `valid` 각 칸에 적용(`validDoc`은 `valid`를 거치므로 함께). `HandoffService.BAD_NAME` 제거, `pathOk`는 `PathRules.valid` 위임. 호출부(DesignValidator·DesignService·ExecService·ExecStore)는 이미 `PathRules`를 쓰므로 코드 수정 없음, 기존 처리(폐기·거부·409) 그대로.
  - 오탐 경계 결정: 칸 전체가 이름이거나 "이름."으로 시작할 때만 막는다(HandoffService 기존 범위와 동일). 근거: 지시 파일은 정확한 이름(CLAUDE.md, AGENTS.md)으로만 Claude Code가 읽고, 비밀은 secrets 폴더·secret(s).* 이름이 관례다. `claudette.js`, `agentsList.js`, `secretary.md`, `environment.js`, `claude-notes.md`는 통과(시험 P2). 반대로 `claude.min.js`, `env.js`, `claude/x.md`는 막는다(P1).
  - 시험 추가: `PathRulesNameTest` 4개(P1 막을 이름 변형, P2 오탐 경계, P3 DesignValidator 거부, P4 실행기 ExecStore 폐기). 전부 통과.
  - `.\gradlew.bat test` 종료 코드 1: 287개 중 1 실패(기존 `HandoffApiTest` H8 255행, 빈틈이 존재한다는 단언). 나머지 286 통과. 기존 시험은 고치지 않았다 -> §6 제안.
  - `qa\run-all.ps1`은 시험이 빨간 상태라 실행하지 않음(미검증). 실제 AI 호출 0회. paap 미수정.
  - 메인 세션 반영(2026-12-09, 사용자 승인): H8 255행 단언을 assertFalse로 뒤집고 시험 이름 문구를 고쳤다. H8의 나머지 줄은 그대로 통과. `.\gradlew.bat test` 종료 코드 0, 287개 통과(실패·skip 0). `qa\run-all.ps1` 종료 코드 0, PASS 237 / FAIL 0 / ERROR 0, `summary-latest.md` 사용자 경로 0건.
- 작업 D89-3 (2026-12-09, 시도 1회 + 시험 보정 후 통과, 기존 시험 기대값 변경 없음)
  - 구현: `HandoffService`. 정제를 통과한 덧붙임 줄(`userCriteria`) 중 하나라도 정규식 `(?iu)시험|테스트|unittest|(?<![a-z])tests?(?![a-z])`에 걸리면 `wantsTests`. 이때만 (a) 수정 허용 목록 끝에 `   - tests/test_<이름>.py (tests 폴더 안의 시험 파일, 개수 제한 3개)` 추가, (b) 완료 기준 1)을 "위 파일이 대상 폴더에 모두 있고, 목록 밖 파일은 0개다(목록에 적힌 tests/test_<이름>.py 시험 파일 최대 3개는 목록 안이다)."로, (c) 5)의 예시 명령을 `py -B -m unittest discover -s <대상 폴더>\tests -v 로 한다.`로 바꾼다. 아니면 기존 문장 그대로(바이트 동일).
  - 경로 검사: `PathRules.EXT`에 `py`가 없어(설계 파일 규칙이라 안 바꿈) 예시 경로의 확장자만 `.txt`로 바꾼 사본을 `PathRules.valid`에 통과시키는 `testExampleOk()`로 확인한다. 못 통과하면 허용을 더하지 않는다.
  - 시험 추가: `HandoffApiTest` H16(시험 요구 6가지 변형), H17(요구 없음: 덧붙임 없음 vs 시험 단어 없는 덧붙임, nonce·덧붙임 줄 외 문자열 동일), H18(설계 이슈 문장에만 있음·의심 문구로 제외된 줄에서는 추가 안 함). 3개.
  - `webui\server`에서 `.\gradlew.bat test --tests *HandoffApiTest` 종료 코드 0 -> 전체 `.\gradlew.bat test` 종료 코드 0, 290개(287 + 3), 실패·오류·skip 0.
  - 문서: `webui/docs/api-reference.md` 3-8에 규칙 추가, `docs/design-paap-link-D89.md` §10 관찰 항목에 반영 표시. 실제 AI 호출 0회, `paap/`·`webui/security/` 미수정.
  - `powershell -NoProfile -ExecutionPolicy Bypass -File qa/run-all.ps1`: PASS 237 / FAIL 0 / ERROR 0 (요약표 기준; 스크립트 자체 종료 코드는 grep 에 가려져 기록하지 못함). `qa/summary-latest.md`에 사용자 폴더 경로 0건(`%TEMP%` 표기만). qa 항목은 이번 작업에서 추가하지 않음(§2 시험 목록은 서버 시험만).
- 작업 D89-4 (2026-12-10, 시도 1회, 실패 없음, 기존 시험 기대값 변경 없음)
  - 구현: `HandoffService.history`(새, 읽기만: `hub.getProject`·`designs.view`로 내보내기와 같은 접근 검사, `design_handoffs`에서 count와 최근 10개를 `id DESC`로 읽음, root 검사 없음), `DesignController`(`GET .../designs/{id}/handoffs`, `requireDesignEnabled`), `index.html`(`ho.hist`·`loadHoHist`, 승인 직후와 명세 생성 뒤 갱신, "작업 명세 만들기" 위 한 줄 `data-testid="ho-hist"`, 조회 실패면 `hist=null`로 줄만 숨김), `qa/design-ui.mjs`(D13·D14 추가. 기존 `HO_RE`를 `/handoff(\?|$)`로 좁혀 `/handoffs` 조회가 D10~D12의 내보내기 호출 수 단언에 섞이지 않게 함, 기존 단언 내용은 그대로).
  - 시험: 서버 `HandoffHistoryApiTest` 6개(HH1 기록 없음, HH2 내보내기 2번 뒤 count 2·최근순·current true, HH3 current false·최대 10개·count 전체, HH4 다른 사용자·다른 프로젝트·없는 설계 404와 401, HH5 스위치 꺼짐 503, HH6 조회가 기록을 늘리지 않음·root 없어도 200).
  - `webui\server`에서 `.\gradlew.bat test --rerun-tasks` 종료 코드 0, 296개(290 + 6), 실패·오류·skip 0.
  - `powershell -NoProfile -ExecutionPolicy Bypass -File qa\run-all.ps1`(출력을 파일로 돌리고 `$LASTEXITCODE`를 따로 기록) 종료 코드 0: PASS 242 / FAIL 0 / ERROR 0 (design-ui 42 -> 47). `qa/summary-latest.md`에 사용자 폴더 경로 0건.
  - 문서: `webui/docs/api-reference.md`(새 엔드포인트 행), `webui/server/README.md`(`app.handoff.root`·내보내기 흐름 절 추가, 기존에 없었음), `webui/docs/user-guide.md`(6-4-1 절), `spec-product-flow.md`·`executor-design.md` 머리말 배너 한 줄(본문 불변). 내보내기 명세 본문·실행기 불변(H17 포함 기존 시험 통과).
  - 실제 claude 호출 0회. paap·commit 없음. 남은 문제: 없음(`execution-08` 평가 케이스는 범위 밖).
- 작업 D89-5 (2026-12-10, 시도 1회 + 시험 입력 보정 2회 후 통과, 기존 시험 기대값 변경 없음)
  - 구현: `webui/index.html` 실행 방법 상자에 `data-testid="ho-scope-note"` 안내 문단, `webui/server/src/test/.../HandoffScopeContractTest.java`(새, S1~S4), `webui/qa/design-ui.mjs` D15, `webui/docs/user-guide.md` 6-4-1 범위 확인창 안내. `server/src/main/**` 변경 0.
  - 시험 보정: 처음 S3는 이슈 제목·설명에 "수정해도 되는"을 넣어 `T1 제목:` 존재를 단언했으나, 서버가 이 문구를 의심 문구(HANDOFF_SUSPECT)로 보고 이슈를 뺀다. 그래서 요약·기술 메모·위험·질문 칸에 문구를 넣고 데이터 블록 키 줄 0개·앞 키 줄 1개만 단언하도록 고침(서버 동작은 그대로).
  - `.\gradlew.bat test` 종료 코드 0, 300개(296 + 4) 통과, 실패·오류·skip 0.
  - `qa\run-all.ps1`(출력 파일, `$LASTEXITCODE` 따로) 종료 코드 0: PASS 244 / FAIL 0 / ERROR 0 (design-ui 49). `qa/summary-latest.md`에 사용자 폴더 경로 0건.
  - 실제 AI 호출 0회. paap·commit 없음. 남은 문제: 없음.
- 작업 F-1 (2026-12-10, 시도 2회: 1회차 CU12 시험 타이밍 FAIL 2건 -> 클릭 전 대기 추가 후 통과, 제품·기존 기대 변경 없음)
  - 문서: `webui/agent/frontend-proposal-spec.md` 98행, `webui/design-notes/proposal-flow-states.md` 68행을 연결 실패 / 5xx 문구로 나눠 적음(실제 문구는 `index.html` 819·851행에서 확인).
  - `qa/proposal-ui.mjs`: CU06(다른 곳에서 CAMP-2 제목 수정 뒤 [삭제 적용]->[삭제]: 이슈 목록 GET만 나가고 DELETE 0건, "그 사이 이슈가 바뀌어서" 안내와 지금 제목, 서버에 이슈 남음), CU10(다음 채팅 요청 history 항목이 role·text뿐이고 `<<<`·ACTIONS·nonce·actions 없음), CU12(act_all4에서 적용 성공 시 포커스 다음 카드 [적용] -> 마지막은 채팅 textarea, 5xx 실패 시 [다시 시도]와 5xx 문구)를 TODO에서 실제 항목으로 교체. 모두 PASS. 제품이 기대와 다른 곳 없음. 1회차 CU12 FAIL 2건은 stream 직후 바로 눌러 클릭이 빗나간 시험 타이밍 문제로 보여(첫 카드가 적용되지 않아 이후 포커스가 어긋남) 클릭 전 1.5초 대기만 추가함. 제품 포커스 코드(`focusNextCard`)는 그대로 기대와 일치.
  - `qa/proposal-contract.mjs`: PA07(키 `newsId,nid,src,title,url` + newsId `n`+영숫자), PA07b(양쪽 `utm_*` 제거 후 비교, 목록 밖이면 호스트 허용 목록 7개 + https 검사; 이번 실행 목록 일치 1/2), PA18(근거 제목 필드만 비우고 SCEN= 등 검사), PA08(새 사용자 첫 호출로 `{days:2}`). 각 check 위에 갱신 이유 주석 한 줄. 근거: followups 2장(직접 재현으로 제품 결함이 아님을 확인한 기록, ClusterPicker `PROPOSED_DEMOTE_HOURS=24`·evidence `newsId`·서버가 utm 제거). 완화가 아니라 기대를 코드에 맞춘 것이고 원래 의도(키·형식, 지어낸 링크 없음, 내부 정보 없음, days:2 허용)는 유지. 제품 코드 변경 0.
  - `.\gradlew.bat test --rerun-tasks` 종료 코드 0, 300개 통과(실패·오류·skip 0).
  - `qa\run-all.ps1`(출력 파일, 종료 코드 따로): 1회차 PASS 254 / FAIL 2(CU12) / ERROR 0, 스크립트 종료 코드 0(스크립트 종료 코드는 FAIL을 반영하지 않음). 2회차 PASS 256 / FAIL 0 / ERROR 0(proposal-ui 38 PASS), 종료 코드 0. `qa/summary-latest.md`에 사용자 폴더 경로 0건.
  - proposal-contract(서버 3181, 모의 RSS 3189 `MOCK_SCEN=prop_ok`, 스텁, `-Admin`, `QA_TAG=-f1`): `--part prop --scen prop_ok` 종료 코드 0, PASS 19 / FAIL 0 / OBS 1. `--part act` 종료 코드 0, PASS 28 / FAIL 0 / OBS 4. `--part off` 미실행.
  - 직접 띄운 서버(3181)와 모의 RSS(3189)는 멈춤. 다른 세션 서버·`hub-qa-all-all1439/1551`은 건드리지 않음. 실제 AI 호출 0회, commit 없음. `qa/summary-latest.md`는 run-all이 다시 써서 수정 상태로 남음(허용 목록 밖이라 커밋 여부는 사용자 판단).
  - 남은 문제: 없음.
- 작업 F-2 (2026-12-10, 시도 1회 + 시험 코드 보정 4건 후 통과, 제품 코드·기존 기대 변경 없음)
  - `webui/qa/proposal-ui.mjs`: TODO 7개(PU04·PU09·PU10·PU11·CU05·CU09·CU11)를 실제 확인으로 교체하고 TODO 도우미 제거(TODO 0개). 새 도우미 `pickProj`. PU11(응답 지연+가짜 본문)·CU11(SSE done 의 id 바꾸기)은 lib.mjs 가 못 해서 페이지 안 fetch 덮개를 썼다(lib.mjs 미수정).
  - PU04 PASS(빈 상태 → 포커스 채팅 입력창, 채팅 POST 0). PU09 PASS(3번째 이슈 500 → 실패한 1개 다시 만들기가 해당 제목 1건만 재전송, 서버 이슈 6개·중복 0, 프로젝트 열기 → pid 선택). PU10 PASS(느린 이슈 POST 중 화면 이동 → 새 POST 0, 프로젝트 남음, 새로고침 뒤 카드 0). PU11 PASS(로그아웃 중 5초 지연 응답 도착 후에도 로그인 화면·유령 제안 문구 없음, 재로그인 뒤 카드 0, 401 응답도 로그인 화면). CU09 PASS(aria-busy, 다른 카드·모두 적용 비활성, 연타해도 요청 불변, 5xx·네트워크 문구와 [다시 시도]·[무시], 401 → 로그인 화면). CU11 PASS(id "../x"·"camp-2"·"CAMP-2/../../x" 3개 버려지고 추가 카드 1개만, 변경 요청 0).
  - CU05 PASS + OBS: 전환 뒤 돌아오면 카드 2개가 "닫힌 제안이에요"·버튼 0·이슈 변경 요청 0. "다른 프로젝트에서 만든 제안이에요" 문구는 followups N-4대로 화면 조작으로 못 만들어 OBS(코드 방어만).
  - CU09 OBS: 적용 중 카드는 버튼을 비활성이 아니라 화면에서 없앤다(눌릴 수 없다는 목적은 충족, 기대를 "눌릴 버튼 0개"로 읽음). 제품 FAIL 없음.
  - 시험 보정(시험 쪽 오류): PU10 이름 검사가 생성된 프로젝트 이름과 겹침(main 안 목표 문장으로), PU11 지연 덮개가 401 가로채기를 가림(덮개 해제), CU11 변경 요청 집계에 준비 단계 POST 포함(시작 시점 이후만), CU09 [모두 적용] 버튼 글자("추가·수정·이동 N개 모두 적용")를 못 잡아 검사가 비어 있었음(정규식 수정, 이제 1개 이상 비활성 확인).
  - 직접 띄운 서버(3191, QA_TAG=-f2) `proposal-ui.mjs --only` 개별 확인 뒤 전체 한 번: PASS 74 / FAIL 0 / ERROR 0 / OBS 11 / SKIP 0, 종료 코드 0. 서버는 stop-server.ps1 로 멈춤(3191 응답 없음 확인).
  - `.\gradlew.bat test --rerun-tasks` 종료 코드 0, 300개 통과(실패·오류·skip 0).
  - `qa\run-all.ps1`(출력 파일, 종료 코드 따로) 종료 코드 0: proposal-ui PASS 74 / FAIL 0, chat-ui 59, check-ask-ui 31, design-ui 49, dev-admin-ui 19 모두 FAIL 0. 단 dev-admin 에서 ADM14b(기동 WARN 로그 한 줄) FAIL 1이 재실행에서도 반복(PASS 59 / FAIL 1). 이 시험은 서버 시작 로그 문구만 보며 이번 변경(qa 파일 하나)과 무관. 같은 시각 다른 세션 run-all(all1717)이 돌고 있어 로그 수집이 겹쳤을 가능성이 있고, `run-all.ps1 -Only dev-admin` 단독 재실행은 종료 코드 0, PASS 60 / FAIL 0이라 흔들림으로 판단(확정은 아님). 이 단독 실행이 `qa/summary-latest.md`를 dev-admin 한 줄짜리로 덮어씀 -> 완료 기준의 전체 요약표는 위 전체 실행 수치로 대신 적음. 사용자 폴더 경로 0건.
  - 실제 AI 호출 0회, commit 없음. 남은 문제: dev-admin ADM14b 흔들림 의심(위), summary-latest.md 가 부분 실행 결과 상태.
- F-2 메인 세션 재확인(2026-12-10): 다른 run-all이 돌지 않는 상태에서 `qa\run-all.ps1` 전체 재실행 종료 코드 0, PASS 292 / FAIL 0 / ERROR 0(proposal-ui 74, dev-admin 60). ADM14b는 이번에 통과. 앞선 FAIL은 같은 시각 다른 run-all과 로그 수집이 겹친 흔들림으로 추정(확정 아님, 재현 안 됨).
- 작업 F-3 (2026-12-11, 시도 2회: 1회차 전체 실행에서 api-contract P77 흔들림 -> 재실행에서 통과 -> wait-news 대기 조건 강화 후 2회차 전체 실행 통과. 제품 코드·`lib.mjs`·기존 시험 기대 변경 없음)
  - 구현: `webui/qa/run-all.ps1`(새 서버 OFF 3174·PROP 3175·CHAT 3176, 모의 RSS 3179 `MOCK_SCEN=prop_ok`를 직접 띄우고 `finally`에서 서버 3대·모의 RSS 프로세스 트리·환경변수(`APP_RATE_*`, `MOCK_SCEN`)를 정리, 종료 코드 합계 FAIL+ERROR>0 이면 1, `-Only` 계약 시험 앞부분 일치, 매개변수 `-OffPort -PropPort -ChatPort -MockPort`, 선택되지 않은 서버는 안 띄움, 서버·모의 RSS가 안 뜨거나 포트가 이미 쓰이면 해당 행 ERROR 1로 적고 계속, `Run-Test -strict`: SUMMARY 없음 또는 SUMMARY에 실패가 없는데 종료 코드 0이 아니면 ERROR 1), `webui/qa/api-contract.mjs`(마지막 줄만 `SUMMARY PASS n / FAIL m / ERROR 0 / OBS 0 / SKIP 0  FAIL/ERROR: <ids>`), 새 `webui/qa/wait-news.mjs`, `webui/qa/api-scenarios.md`("run-all 포함 범위" 절과 실행 순서 주석), `docs/followups-2026-12-08.md` 64행 처리 표시. `start-server.ps1`·`proposal-contract.mjs`·`chat-contract.mjs` 변경 없음.
  - [가정] 확인 결과: (1) `APP_RATE_SIGNUP_MAX`·`APP_RATE_LOGIN_IP_MAX`·`APP_RATE_FORGOT_MAX`는 Spring 환경변수 바인딩이 먹었다(`@Value("${app.rate.signup-max}")`). OFF 서버 한 대에서 wait-news 1 + chat-contract 12 + api-contract 등 가입 합계가 기본 한도 10회를 넘는데도 가입 429 없이 통과했고, `app.rate.login-max`는 그대로라 P42(계정당 5회 실패 뒤 429)도 통과. 그래서 `start-server.ps1`에 설정 파일 스위치를 더하지 않았다. 환경변수는 `Remove-Item Env:`로 지운다(빈 문자열로 두면 Spring이 빈 값을 읽어 실패할 수 있어서). 서버 시작 직전에 걸고 바로 지우므로 다른 서버(PROP·CHAT)는 상속하지 않는다. (2) `-Admin`: 세 스크립트 어디에도 관리자 모드를 요구하는 코드가 없음(grep으로 `admin` 0건)을 확인했다. 단 PROP 서버는 결정 1대로 F-1 구성과 같게 `-Admin`을 그대로 두었고 `-Admin` 없이는 실행해 비교하지 않았다(미검증). (3) 수집 시간: 첫 수집 대기에 최대 120초를 두었고 두 번의 전체 실행에서 모두 그 안에 끝났다.
  - 대기 도우미 보강: 처음엔 `updatedAt`이 null이 아니면 끝난 것으로 봤다. 1회차 전체 실행에서 api-contract P77(다른 계정 새로고침 429 또는 409 기대, 실제 202)이 한 번 흔들렸다. 소스 8개를 1초 간격으로 도는 동안 P75·P76은 수집 중 409를 받고 P77 시점에는 수집이 끝나 202가 된 타이밍 경쟁이다(첫 소스가 끝나면 updatedAt이 채워짐). `wait-news.mjs`가 모든 소스에 `lastOkAt` 또는 `lastError`가 생길 때까지(`news-mock.mjs`와 같은 기준) 기다리도록 바꿨다. 시험 기대는 그대로. 이후 전체 재실행에서 흔들림 없음. 제품 결함 아님.
  - `webui\server`에서 `.\gradlew.bat test --rerun-tasks` 종료 코드 0, 300개, 실패·오류·skip 0.
  - 계약 시험 단독 실행(`run-all.ps1 -Only api-contract,chat-contract,proposal-contract`, 출력 파일, 종료 코드 따로) 종료 코드 0: 새 6행 모두 FAIL 0·ERROR 0.
  - `qa\run-all.ps1` 전체 1회(다른 run-all·start-server·bootRun·mock-rss 프로세스 없음, 3170~3200 리스너 없음 확인 뒤 시작, 출력 파일, `$LASTEXITCODE` 따로) 종료 코드 0, 합계 PASS 496 / FAIL 0 / ERROR 0. 새 6행: api-contract PASS 81 / FAIL 0 / ERROR 0; chat-contract(OFF) PASS 29 / FAIL 0 / OBS 2 / SKIP 29; chat-contract-stub PASS 43 / FAIL 0 / OBS 8 / SKIP 10; proposal-contract-off PASS 4 / FAIL 0 / OBS 1; proposal-contract-prop PASS 19 / FAIL 0 / OBS 1; proposal-contract-act PASS 28 / FAIL 0 / OBS 4. 기존 6행 변화 없음(chat-ui 59, proposal-ui 74, check-ask-ui 31, design-ui 49, dev-admin-ui 19, dev-admin 60 모두 FAIL 0). 바로 앞 1회차 전체 실행은 합계 PASS 496 / FAIL 0 / ERROR 0이지만 api-contract가 재실행에서 통과해 표에 흔들림 P77이 남았다(위 보강 전).
  - ERROR 계산 경로 확인: `run-all.ps1`의 `Run-Test`를 AST로 꺼내 가짜 입력으로 호출. `proposal-contract-off`를 없는 포트 3199로 -> SUMMARY 없음, 종료 코드 2 -> 행 ERROR 1(ids `exit-2`), 한 번 재실행 뒤에도 같음. `api-contract`를 없는 포트로 -> 종료 코드 1·SUMMARY 없음 -> ERROR 1. 새 시험을 일부러 실패시키지는 않음.
  - 정리 확인: 끝난 뒤 3171~3176·3173·3179 리스너 0개. 이번 실행의 `hub-qa-server*`·`hub-qa-llm-work*` 폴더 남음 없음(`%TEMP%\hub-qa-server`와 `hub-qa-server-3101.pid`는 이번 실행 전부터 있던 다른 세션 것이라 건드리지 않음). `qa/summary-latest.md`에 사용자 폴더 경로 0건(`%TEMP%` 표기만).
  - 제품 쪽 FAIL: 없음. 첫 실행이라 낡은 기대를 고칠 일도 없었다(proposal-contract·chat-contract 시험 코드 변경 0). 실제 AI 호출 0회, commit 없음.
  - 남은 문제: PROP 서버의 `-Admin` 필요 여부 미검증(위). 제외한 시나리오(prop_key6 등 7개, chat C41~C45·C53)는 후속 후보. 전체 실행 시간이 약 15분(계약 시험 서버 3대 기동·대기 포함).
- F-3 메인 세션 재확인(2026-12-11): 다른 run-all이 없고 3170~3200 리스너 0개인 상태에서 `qa\run-all.ps1` 전체 재실행, 종료 코드 0, 12행 모두 FAIL 0 / ERROR 0(합계 PASS 496). 끝난 뒤 3170~3200 리스너 0개, `qa/summary-latest.md` 사용자 폴더 경로 0건. 서버 코드 변경이 없어 `gradlew test`는 재실행하지 않음(구현 세션 기록 300개 통과).
- 작업 F-4 (2026-12-11, 시도 1회 + qa 시험 입력 보정 1회, 제품 쪽 기존 기대 변경 없음)
  - 구현: `DevAdmin.java` — `bad` 목록에 "관리자 모드와 챗봇(app.llm.enabled)이 함께 켜져 있어요 … (D-77) 둘 중 하나를 끄세요" 추가(값 미포함), 124~125행 WARN 삭제, 새 정적 함수 `isStubCli(Environment)`(스텁 예외), 예외 통과 시 WARN "가짜 CLI(StubClaude)라 허용해요. 시험 전용이에요." `LlmProps`·`LlmStartup`·그 외 main 변경 0.
  - [가정] 확인 결과: (1) bootJar에 시험 클래스 없음: `gradlew bootJar` 종료 코드 0 뒤 `jar tf`에서 `StubClaude` 0건(`DevAdmin` 1건). (2) `-Stub`은 `cli-path=<jdk>/bin/java.exe`를 쓰므로(start-server.ps1 38·40행) 예외 조건에 "cli-path 파일명 java.exe"를 넷째로 더했다(대소문자 무시). `LlmStartup`/`CliGuard`가 이미 파일명=cli-name을 요구해 중복이지만 좁히는 쪽이라 둠. (3) 순서: `LlmStartup`은 `@PostConstruct`(빈 생성)라 `DevAdmin`(WebServerInitializedEvent)보다 먼저 돈다. `app.llm.enabled=true`만 주면 `LlmStartup`이 "cli-path 가 비어 있음"으로 먼저 실패하므로, 시험 (a)는 LlmStartup을 통과하는 구성(빈 `claude.exe` 파일의 절대 경로, 서버·저장소 밖 작업 폴더)을 줘서 DevAdmin 사유가 나오게 했고 "LLM 설정 점검 실패"가 없음도 단언. qa ADM28은 서버 cwd의 부모를 저장소로 보는 `checkWorkDir` 때문에 처음엔 tmpRoot 안 작업 폴더로 LlmStartup에서 실패했고(시험 입력 오류), tmpRoot 밖 임시 폴더로 고쳐 통과. (4) 기존 서버 시험 중 dev-admin과 llm.enabled 조합 0건(grep: `dev-admin` 쓰는 파일은 DevAdminStartupTest·DevAdminTest·DevSeedAccountTest뿐, llm 속성은 DevAdminStartupTest의 exec 거부 1줄·DevAdminTest 이름만). (5) PROP 서버를 `-Admin` 없이(`run-all.ps1 -Only proposal-contract`) 종료 코드 0, proposal-contract-off PASS 4 / prop PASS 19 / act PASS 28, 모두 FAIL 0 -> `run-all.ps1`에서 PROP의 `-Admin` 제거(주석·헤더 갱신).
  - 시험: `DevAdminStartupTest` 5개 추가(F-4 a·b·c·d·e; (f) 값 미포함은 (a)에 포함, (c)는 prefix 변형 3종과 `isStubCli` 단위 경계 포함). `.\gradlew.bat test --rerun-tasks` 종료 코드 0, 305개(300 + 5), 실패·오류·skip 0. 기존 시험 기대 변경 없음. qa `dev-admin.mjs`에 ADM28a·ADM28b 추가(`--only` 단독 실행 PASS 2, 종료 코드 0), ADM14b 등 기존 항목 변경 없음.
  - 문서: `decisions.md` D-77 행, `spec-dev-admin-mode.md` ADM-012(새), `server/README.md` 관리자 절, `user-guide.md` 6-5. 보안 문서는 §6에 갱신 요청만.
  - `qa\run-all.ps1` 전체 1회(다른 run-all·서버 없음, 3170~3200 리스너 0 확인 뒤, 출력 파일, `$LASTEXITCODE` 따로) 종료 코드 0, 12행 모두 최종 FAIL 0 / ERROR 0: chat-ui 59, proposal-ui 74, check-ask-ui 31, design-ui 49, dev-admin-ui 19(기동 거부 없이 통과), dev-admin PASS 62(1회차 PASS 61 / FAIL 1 ADM14b, 재실행 FAIL 0), api-contract 81, chat-contract 29, proposal-contract-off 4, chat-contract-stub 43, proposal-contract-prop 19, proposal-contract-act 28. 끝난 뒤 3170~3200 리스너 0개, `qa/summary-latest.md` 사용자 폴더 경로 0건.
  - 남은 문제: ADM14b가 1회차에서 FAIL 1(재실행 통과) — F-2에도 있던 흔들림과 같은 항목이며 이번 변경은 그 WARN 줄("관리자 모드 켜짐")을 건드리지 않았고(단독 `--only ADM14b` PASS), 원인 확정은 못 함. 실제 AI 호출 0회, commit 없음, 직접 띄운 서버 없음(run-all이 띄운 것은 끝에 모두 정리됨).
- F-4 메인 세션 재확인(2026-12-11): `gradlew test --rerun-tasks` 종료 코드 0, 305개(실패·오류·skip 0). 이어 `qa\run-all.ps1` 전체 종료 코드 0, 12행 모두 FAIL 0 / ERROR 0(dev-admin 62, ADM14b 재실행 없이 통과). `qa/summary-latest.md` 사용자 폴더 경로 0건.

- F-5 (2026-12-11, dev-implementer, 시도 1회, 작업 저장소 안에서 지어낸 문장으로 교체)
  - 방법: 규칙 시험 json은 스크립트로 변환(임시 폴더, 저장소에 안 남김). `news-rules-testcases.json`·`-add.json` 케이스 123건(87+36)은 규칙 낱말만 남기고 나머지 낱말을 가공 낱말로 바꾸고 바이라인은 제거(2건 T5-2:3268, T4:129, T4:291은 손으로 보정). `clusterPairs` 34쌍과 `cluster-guard-testcases-t31.json` 13건은 정형 제목·특보 낱말의 글자만 남기고 나머지 글자를 일대일 글자 치환(2-gram 유사도·길이·가드 판정이 그대로, 원본/변환본 유사도 차이 0건 확인). 그래서 제목이 뜻 없는 글자열로 보이는 곳이 있다(시험용). meta의 "실제 기사" 설명도 지어낸 문장으로 고침.
  - 바꾼 파일: `webui/index.html`(NEWS·NEWS_HUB·CAMP 문자열만, 기사 URL → `https://example.invalid/news/…`, 출처명 → `예시 뉴스`), `webui/design/data.json`(`node design/extract.js` 실행으로 index.html에서 다시 뽑음, screens 변경 없음 `git status` 확인), 시험 resources 3개 json(+ add json), `NewsRulesTest.java`, `NewsTest.java`, `NewsText.java`(주석 한 줄 `울산`→`가나시`), `webui/agent/prompts.md`(예시 A), 두 `seed-data.json`(`12/6 캠핑카 고립 사고, 캠핑장 차량 사고`), `team/reports/data-news.md`·`backend.md`(실제 제목·실명·사건명을 가상 표기로), `docs/followups-2026-12-08.md` 74행(`<사용자>`). `qa/run-ui.mjs`는 고치지 않음: 349행 확인은 옛 문자열이 "없음"을 단언해 그대로 PASS, 350행은 관찰(obs)뿐이라 판정 영향 없음(메인 세션 예외 허용은 쓰지 않음).
  - 시험 의도 표(바꾸기 전 → 후, 단언·입력 건수 동일, 감소 0): V3.1 회귀 `v31Regression` 케이스 87 → 87, 단언 ruleKeywords 비교 87 → 87 · `v32AddedRegression` 36 → 36(알려진 3건 제외 비교 동일, `assertEquals(36,n)` 유지) · `clusterPairs` 쌍 34 → 34(expectedMergeAt0_6 일치, guardMatters ≥1 유지) · `clusterPairsAt045`(merged ≥5, ambiguous 0) 동일 · `templateGuard` 0.6~0.8 같은 사건 쌍 수 동일 · `weatherAlertGuard` 13건·가드 8건 유지 · `v2CatchesWhatV1Misses` 7건 · `v2RejectsWhatV1Accepts`·`multiKeywordTopScoreCat`·`v33*`·`v34*`·`listBracketGuard`·`forecastGuard`·`guardKeepsRealClusters` 모두 문자열 입력만 교체, `assertTrue/False` 호출 수 변화 0. `NewsTest.clusterThresholdAndGuard`: `[사진]` 제목 인물명 교체, `[프로농구 중간순위]`→`[가상농구 중간순위]`(묶음 7개·2건 묶음 1개 단언 그대로). 의도 변경 0, §6 제안 0. 확인: 임시 비교 시험으로 변환본이 ruleKeywords/expectedKeywords·합의 판정과 불일치 0건(처음 2건 T5-2:3268·T4:129를 손으로 고침), 비교용 시험은 삭제.
  - 명령·종료 코드: `gradlew.bat test --tests *NewsRulesTest --tests *NewsTest` BUILD SUCCESSFUL(2회). 전체 `gradlew.bat test` BUILD SUCCESSFUL, 305개 통과·실패 0·오류 0·skip 0(개수 변화 없음). `qa\run-all.ps1`(출력 파일, 다른 run-all 없음 확인) 종료 코드 0, 12행 모두 FAIL 0·ERROR 0(chat-ui 59, proposal-ui 74, check-ask-ui 31, design-ui 49, dev-admin-ui 19, dev-admin 62, api-contract 81, chat-contract 29, proposal-contract-off 4, chat-contract-stub 43, proposal-contract-prop 19, proposal-contract-act 28). 끝난 뒤 3170~3200 리스너 0개, `hub-qa-server*`·`hub-qa-llm-work*` 새 폴더 0, `qa/summary-latest.md` 사용자 경로 0건. 실제 AI 호출 0회, commit 없음. `webui/server/build/`는 `git ls-files` 0건(추적 안 됨).
  - 최종 검색 (제외 폴더 빼고, `git grep`): (a) 기사 URL: `news.nate.com`·`newsis.com/view` 등 0건, `yna.co.kr/view` 약 40줄 남음 — 전부 가짜 ID(`/view/A1`·`D1` 꼴)이고 호스트 허용 목록 시험(`linkAllowed`·`safeLink`·`normalizeUrl`)이라 호스트가 필요한 시험·qa 모의 자료(`NewsTest`·`ProposalApiTest`·`NewsHardeningTest`·qa mock 계열, 이미 지어낸 자료). 사용자 판단 [가정]. (b) 바이라인 0건. (c) 연구 샘플 제목 앞 14자: 2줄 남음 — `NewsRulesTest.java:283`의 `[전국 주요 신문 톱뉴스]…` 정형 틀 문구, `data-news.md:21`의 같은 틀 문구(기사 내용 아닌 목록형 말머리). [가정] 사용자 판단. `ClusterPickerTest.java:201`의 `[프로농구 중간순위]`는 허용 범위 밖이라 안 고침(정형 틀, 아래 참조). (d) 개인 경로 0건. (e) 기자 이메일 모양 0건(실명 아님): `a@b.com`·`me@x.com`·`someone@x.com` 같은 한 글자·x.com 자리표시 값이 시험 소스·docs에 있음 — 예외 목록(example/.test/.invalid가 아님). 사용자 판단 [가정].
  - 남은 문제: 위 (a)(c)(e) 예외. `webui/design/build.py` 789행 배너 문구에 출처명 `네이트 뉴스`(기사 내용 아님, 허용 범위 밖이라 그대로). `news-rules.json`(main)의 국내 표지 목록 `영덕·청도·거제`는 규칙 낱말이라 그대로. `webui/research/` 등 제외 폴더는 손대지 않음. 시험 json 제목은 일부가 뜻 없는 글자열.
- F-5 메인 세션 재확인(2026-12-11): `gradlew test --rerun-tasks` 305개 통과, `qa\run-all.ps1` 종료 코드 0·12행 FAIL 0 / ERROR 0. 메인 세션의 별도 검색(표본 제목 1,928개 앞 14자)에서 남은 실제 정형 제목·실명을 더 바꿈: `ClusterPickerTest` 201~204행(실제 팀명·선수명 → 가나팀·다라팀·가나 선수), `NewsRulesTest` T-41 목록형 제목 4개(날짜·부처명 → 3일·가상부처, 대괄호 틀 유지라 같은 규칙 경로), `team/reports/data-news.md` 174행 제목 조각, SPEC의 개인 경로 표기. 이후 `gradlew test --rerun-tasks` 종료 코드 0, 305개(실패·오류·skip 0). 남긴 예외: 가짜 기사 ID의 언론사 호스트 URL(`/view/A1` 등, 호스트 허용 시험용), 정형 말머리 `[전국 주요 신문 톱뉴스]` 낱말 자체, 자리표시 이메일(`a@b.com` 등).
- F-6 구현 (dev-implementer, 2026-12-11, 시도 1회, 사용자 결정에 따라 컴파일만 확인 — 시험·qa·브라우저는 **실행하지 않음**):
  - 명령·종료 코드: `cd webui\server; .\gradlew.bat compileJava compileTestJava` → 종료 코드 0(최종, 서버·시험 코드 작성 뒤). 그 밖의 명령 없음.
  - 바뀐 파일: `webui/server/src/main/resources/schema.sql`(칼럼 4개 + 표 3개), `main/.../llm/HandoffService.java`(토큰·허용 목록·작업 ref 저장, 명세 문장 3곳 + 결과 파일 절, 응답 `handoffId`, 기록 조회에 `id`·`result`, HANDOFF_SUSPECT 패턴), `DesignService.java`(approve 가 design_issue_links 기록), `DesignController.java`(엔드포인트 3개), 새 `StrictJson.java`·`HandoffResultService.java`, `webui/index.html`(상태줄·[반영]·[되돌리기]·20초 폴링·개요 진입 sync), `webui/qa/design-ui.mjs`(D16), 시험 `HandoffApiTest.java`(바꾼 단언 2곳), 새 `HandoffResultApiTest.java`, 문서(`api-reference.md`, `server/README.md`, `user-guide.md`, `docs/design-paap-link-D89.md` 한 줄).
  - 새 시험 `HandoffResultApiTest` R1~R27(27개, 작성만·미실행): R1 정상 자동 적용 / R2 waiting / R3 토큰·id·해시 불일치 / R4 소유 사슬 404·401 / R5 형식 오류 11종(중복 키·뒤 토큰·문자열 id·실수 exit·알 수 없는 키·깊이·허용 밖 파일명·잘못된 UTF-8·16KB 초과·note 길이) / R6 ref 누락·중복·없는 ref / R7 BOM / R8 note 정제·미저장 / R9 exit≠0 → confirm / R10 partial / R11 폴더 검사(목록 밖·점 파일·깊이·201개) / R12 심볼릭 링크(못 만들면 건너뜀) / R13 연결 종류 / R14 공유 ACL·소유자·원격(가짜 ACL 목록 단위 시험 포함) / R15 멱등 / R16 done 역행 없음 / R17 undo·건너뜀·undo_before / R18 confirm 때 sha 바뀜 / R19 stale·재내보내기 / R20 속도 제한 / R21 폴더 쓰기 0 / R22 스위치·root / R23 명세에 토큰·handoffId·결과 절·키 줄 1개 / R24 의심 패턴 / R25 기록 조회 / R26 approve 연결 기록 / R27 StrictJson.
  - 바꾼 기존 단언(의도 유지): `HandoffApiTest` H11 `"6) 사용자 덧붙임: 데이터 U1 참조"` → `"7) …"`(완료 기준 6)이 결과 파일 항목이 돼 덧붙임 번호가 한 칸 밀림, 설계 §4-3 예고). H17 바이트 동일 단언 — 내보낼 때마다 새로 생기는 `"handoffId": N`·`"token": "…"` 두 값만 같게 맞춘 뒤(정규식 치환) 나머지는 한 글자도 다르지 않다고 비교, `6)`→`7)`. `HandoffScopeContractTest`는 고치지 않음(S1~S5는 새 문장에서도 맞을 것으로 보이나 **실행해 확인하지 못함**).
  - 설계와 다르게 한 점: (1) 결과 파일 오류는 HTTP 오류가 아니라 `200 { state:"invalid", code }`(20초 폴링이 오류를 반복하지 않게). (2) 하드링크: Windows에서는 링크 수를 알 수 없어(`unix:nlink` 미지원) 막지 않음. 판별되는 OS에서만 `hardlink` 이유로 확인 모드. 설계는 "판별 불가면 확인 모드"였으나 그러면 Windows에서 자동 적용이 영영 안 돼 이 한 항목만 완화(§6 제안 아님, 보고만). (3) 결과 파일 mtime 검사에 2초 여유. (4) `design_issue_links.kind` 로 `new`/`existing`/`title` 구분(설계의 "existing_id·제목 매칭은 항상 확인 카드"를 이 칼럼으로 구현). (5) 한 내보내기에서 결과 반영 최대 5회(`result_limit`). (6) 토큰 의심 패턴은 영문 단어 `token`만(한글 "토큰"은 정당한 설계 문장에 흔해 넣지 않음). (7) 프로젝트 개요 sync 는 최근 내보내기 최대 3개 중 결과 기록이 없는 것만.
  - 미구현·미검증: 시험·qa D16·화면(index.html JSX)은 **컴파일/구문 확인만 못 한 상태**(index.html 은 브라우저 번들이 없어 컴파일 대상이 아님, qa 는 `node --check` 만 통과). `HandoffScopeContractTest` 확장(설계 §7 15번)은 하지 않음(기존 S1·S2 가 새 목록 줄 `- paap-result.json`을 이미 검사). junction 시험은 없음(심볼릭 링크만). 평가 케이스 execution-08·1.5단계 실제 실행은 이 작업 범위 밖(사용자 승인 필요). 통합 검증에서 확인할 것: `gradlew test` 전체(새 27개 + 기존 H11·H17·ScopeContract), `qa design-ui`(D13 의 GET handoffs 1회 단언이 개요 sync 로 깨지지 않는지 포함), `qa run-all`, 실제 Windows ACL 판정(`root_shared`)이 이 PC 임시 폴더에서 어떻게 나오는지.
- 작업 F-7 (2026-12-11, 시도 1회, 컴파일·구문만, 시험 미실행)
  - 바뀐 파일: `paap/tools/afk_pipeline.py`, `paap/tools/README.md`, `paap/tools/tests/test_afk_pipeline.py`·`fake_claude.py`(새), 서버 `V.java`(origin), `llm/DesignService.java`(auto 승인·approvedBy·revoke), `llm/DesignController.java`(revoke), `llm/PathRules.java`·`DesignValidator.java`·`HandoffService.java`(스택 프로필), `schema.sql`(`approved_by`), `agent-prompts/design.txt`, 새 시험 `AfkApiTest.java`(AFK1~4), `webui/index.html`("새 프로젝트" 폼 `NewProjectForm`, `AfkApprovedBadge`), 문서 `api-reference.md`·`user-guide.md`·`decisions.md`(D-87·D-90·D-92 표시).
  - 명령: `py -B -m py_compile paap/tools/afk_pipeline.py paap/tools/tests/test_afk_pipeline.py paap/tools/tests/fake_claude.py` 종료 코드 0. `.\gradlew.bat compileJava compileTestJava` 종료 코드 0(첫 시도는 `V.java` List/Set 타입 오류로 실패, 고친 뒤 0). 시험·qa·브라우저·`node --check` 미실행(index.html은 브라우저 안 babel이라 구문 검사 못 함, JSX 미검증).
  - 새 시험(실행 전): `test_afk_pipeline.py` 18개(프로젝트 id·뉴스·새 프로젝트 시작, 자식 환경 비밀 없음·PYTHONUTF8=1, 1턴 변경·폴더 밖 쓰기·외부 URL·claude 비정상 종료 시 HALT, HALT·STOP·하루 상한·dry-run·ACL 판정·사후 검사 단위), `AfkApiTest` 4개.
  - 설계와 다르게 한 점: `origin`은 칸을 새로 만들지 않고 `profile.origin`에 저장. revoke는 `approved_by='afk'`만(사람 승인은 409). 명세 마지막 sync 응답은 `state` 기준. ACL 검사는 targetDir 상위 폴더에 icacls(읽기)로 하며 명세 내보내기 뒤에 한다. 사본이 없으면 `build_eval_copy.py`를 호출(저장소 git 필요).
  - 미구현·미확인: design 프롬프트의 python/docs 세부(진입점 등)와 HandoffService 명세 문장(완료 기준 3의 설치 파일 문구 등)은 프로필별로 다듬지 않음. DesignValidator·HandoffService 단위 시험에 python/docs 설계 입력 케이스 없음(PathRules만). `--max-turns` 미사용. 사용량 필드는 결과 JSON 키(total_cost_usd·num_turns·usage)만 보관. 화면 qa(`design-ui.mjs`) 항목 미추가. hook의 ask=거부 실측(D-93-21)은 미실시. 실행 시 `--add-dir`과 variadic `--allowedTools` 인자 순서는 실제 claude로 미확인.

- F-8 로컬 1인 모드 (dev-implementer, 1회 시도, 시험 포함 2026-12-11)
  - 바뀐 파일: 서버 `LocalSingleUser.java`(새), `WebConfig.java`(인터셉터·LOCAL_ATTR), `ApiController.java`(me에 `localSingleUser`), `HubService.java`(`localUser`·`moveAfkProjects`), `webui/index.html`(로그아웃 버튼 숨김), `paap/tools/afk_pipeline.py`(자격 증명 없으면 me 확인), 시험 `LocalSingleUserTest.java`(6개)·`test_afk_pipeline.py`(+2, 가짜 서버에 me), 문서 `server/README.md`·`user-guide.md`·`paap/tools/README.md`·`decisions.md`(D-94).
  - 명령: `.\gradlew.bat compileJava compileTestJava` 종료 코드 0. `.\gradlew.bat test --tests '*LocalSingleUser*'` 종료 코드 0. `py -B -m py_compile paap/tools/afk_pipeline.py` 0. `py -B -m unittest discover -s paap/tools/tests` 25개 OK, 0.
  - 설계와 다르게 한 점/판단: signup·login·forgot은 그대로 둠(영향 없음). 이메일만 있고 비밀번호가 없는(또는 반대) 경우 HALT. `local-user-email` 계정이 없으면 is_system 계정으로 생성. 세션 없는 요청은 루프백 원격 주소일 때만 "나"로 처리(추가 방어).
  - 미검증: 전체 gradlew test·qa는 돌리지 않음(통합 검증 때).
- F-9 (MariaDB 전환, 시도 1회 + 시험 단언 1건 수정 뒤 재실행)
  - 명령: `.\gradlew.bat test` 1차 종료 코드 1(343개 중 1 실패 H12 + 1 skipped) → 단언 수정 후 2차 종료 코드 0(전체 통과, 1 skipped). 새 `MigrateH2Test` 단독 종료 코드 0(전체 재실행엔 포함 안 됨, 단독 통과).
  - 바꾼 시험 단언: `HandoffApiTest` H12 — 칼럼 이름 목록 `List.of("ID",…)`를 소문자로 바꿔 대소문자 무시 비교(칸 목록·순서 의도 유지). 그 밖에 시험 파일 약 25개의 H2 URL에 `;MODE=MariaDB;DATABASE_TO_LOWER=TRUE` 추가, `HandoffResultApiTest`의 `MERGE INTO`는 `INSERT … ON DUPLICATE KEY UPDATE`로.
  - 바뀐 것: schema.sql(AUTO_INCREMENT, LONGTEXT, ENGINE=InnoDB utf8mb4), `MERGE INTO`→`ON DUPLICATE KEY UPDATE`(DesignService 3곳, NewsService 1곳), `getKeys().get("ID")`→`getKey()`(HubService, HandoffService), application.properties(MariaDB 기본) + application-h2.properties, src/test/resources/config/application.properties(시험용 sa 계정), build.gradle(mariadb 드라이버, `migrateH2` 작업), tools/H2ToMariaDb.java, README·decisions D-95, qa 스크립트 3개에 `SPRING_PROFILES_ACTIVE=h2`.
  - 설계와 다르게 한 점: schema-h2.sql은 만들지 않음(같은 schema.sql이 H2 MariaDB 모드에서 돌아서 필요 없음, 비교 시험도 없음). 이전 도구는 별도 main + gradle `migrateH2`.
  - 미검증: 진짜 MariaDB(설치 전), 이전 도구의 실제 MariaDB 대상 실행, qa 스크립트 실행.

### F-10 (2026-12-11, dev-implementer, 1차)
- 한 것(①): `webui/frontend/`(Vite 5 + React 18.3.1 + zustand 4.5.5 + Tailwind 3.4.17, package-lock 포함). `src/App.jsx`는 옛 index.html의 `<script type="text/babel">` 본문 그대로(들여쓰기만 4칸 줄임, `export default App`), `src/main.jsx`가 렌더, `src/index.css`가 head의 스타일(+tailwind 지시문). 서버: `ApiController`에 `GET /assets/**`(index 파일 옆 `assets/`만, `..`·`%`·`\`·디렉터리 거부, MIME·Cache-Control), `app.index-file` 기본 `../frontend/dist/index.html`. 경로 정리: CampRulesSyncTest·check-camp-rules.mjs·design/extract.js·build.py(→ `frontend/src/App.jsx`, 줄 시작 마커), qa(run-ui U12, dev-admin, start/restart-server, run-gradle-test). `.gitignore`에 node_modules·dist. 문서: webui/README, server/README, user-guide 2-2, decisions D-95. 옛 index.html 삭제.
- 설계와 다르게: 빌드를 `base './'` + IIFE + `<script defer>`(type=module 없음)로 냈다. qa U12가 `file://`로 dist/index.html을 열어 데모 모드를 보는데, module 스크립트는 file://에서 막혀서다. CSS는 별도 파일(`cssCodeSplit:false`).
- 명령·종료 코드: `npm run build` 0(js 351KB·css 26KB). `./gradlew.bat compileJava compileTestJava` 0. `gradlew test --tests *ApiTest *CampRulesSyncTest *PathRulesNameTest` 0(ApiTest 13, CampRulesSyncTest 3 모두 통과). `node design/extract.js` 0. `/assets/` 경로 이탈 4종 모두 404, 정상 파일 200 text/javascript. h2 프로필 서버 3101에서 `node run-ui.mjs` 종료 코드 0: PASS 145 / FAIL 2 / ERROR 2 / SKIP 2.
- run-ui 실패: U16 2건(근거 보기·물어보기)과 U08·U13 ERROR(`main button "이 제안으로 프로젝트 시작"` 없음)는 코드를 옮기기만 했으므로 F-7~F-9 때 바뀐 화면과 qa 시험이 어긋난 것으로 보인다(구현 이전 기준선과 비교하지 못했다, 미확인). 포트 3151로 처음 돌렸을 땐 restart-server.ps1이 3101 고정이라 가입 한도(429)로 연쇄 오류가 났다(포트 문제, 제품 결함 아님).
- 남은 일(②): 파일 나누기 전부 미착수(`api.js`, `store.js`, `components/*`, `pages/*`, `data/*`). 나누면 `CampRulesSyncTest`·`check-camp-rules.mjs`·`design/extract.js`가 읽는 위치(지금은 App.jsx 한 파일, 줄 시작 `const CHECKS` 등)를 새 파일로 같이 바꿔야 한다. 전체 서버 시험(`gradlew test` 전체)과 전체 qa는 통합 검증 때.
