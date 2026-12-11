# backend 요구사항 한 장 요약 (agent/LLM → backend)

작성: T-6 (문서만, 모델 호출·`claude` 실행 없음). 근거 문서: `proxy-design.md`(§번호), `api-proposal.md`, `stub-test-spec.md`.
화면(frontend) 항목은 `frontend-chat-spec.md` §14를 본다. 이 문서는 서버 쪽만 다룬다.

## A. 프로세스 기동·격리 (proxy §1~§3)
1. 고정 인자만 사용: `-p --output-format stream-json --verbose --include-partial-messages --tools "" --disable-slash-commands --safe-mode --restricted --setting-sources "" --strict-mcp-config --no-chrome --no-session-persistence --permission-mode dontAsk --permission-prompts none --model sonnet --effort low --system-prompt <8KB 이하>`. 프롬프트는 stdin. `--bare`는 쓸 수 없다(API 키 필요).
2. 환경변수: `environment().clear()` 후 허용 목록(SystemRoot, USERPROFILE, HOME, APPDATA, LOCALAPPDATA, TEMP, TMP, PATH, HOMEDRIVE, HOMEPATH)만. `CLAUDE_*`·`ANTHROPIC_*`는 넘기지 않는다.
3. 작업 폴더는 빈 전용 폴더. 비어 있지 않으면 기동 거부. `.exe` 경로 검사(`.cmd`/`.bat` 거부).
4. 종료: 시한 초과·취소 시 자손 프로세스까지 종료(`descendants()`), 서버 종료 시 잔존 0.
5. stdout 한 줄 64KB, 전체 256KB 상한. stderr는 별도 스레드로 비우고 보관 8KB 이하, 로그에 원문 금지.
6. stdin 쓰기도 시한 안에서(안 읽는 자식에 막혀 영구 대기 금지).
7. **클라이언트 끊김 즉시 정리(T-11 #5)**: SSE 연결이 끊기면(말이 없는 동안에도) 작업을 취소해 프로세스 트리를 kill하고 슬롯을 반납한다(시나리오 59). `em.onCompletion/onError`에서 취소 플래그.
8. **기동 검사(T-11 #8)**: `enabled=true`이면 `cli-name`이 `claude.exe`여야 하고 `cli-prefix-args`는 비어 있어야 하며 최종 명령 전체에 금지 플래그 검사(시나리오 60·61). 시험용 훅은 `enabled=false`나 시험 프로필에서만.

## B. init 검증 — 실패 시 닫힘 (proxy §4.1.1)
1. `tools`·`mcp_servers`·`slash_commands`·`skills`는 정확히 `[]`. 완화 불가.
2. `agents`는 고정 5개, `plugins`는 내장 5개를 **이름·path(`builtin`)·source(`<이름>@builtin`) 세 값 모두** 정확 일치.
3. 필드 타입 검사(문자열·null·객체 혼동 거부), `apiKeySource:"none"`, `permissionMode:"dontAsk"`.
4. **`content_block_start`/`assistant`의 `tool_use`·`server_tool_use`, 재 init**은 즉시 종료+`unavailableCooldown`(security T-11 #3, 현재 구현에 없음 → 시나리오 23·24·58). init이 두 번 나오면 두 번째도 검사. `tool_use`/`server_tool_use` 블록 또는 비어 있지 않은 `permission_denials`가 보이면 즉시 종료(`done` 없음).
5. CLI 버전 고정: `app.llm.allowed-cli-versions=2.1.337`. 다르면 거부하고 로그에 허용 목록과 실제 값.

## C. 접근 제어·한도 (proxy §5~§6, api-proposal)
1. 인증 필수(401), Origin 검사(403 `forbidden_origin`), Host 상수 비교(400 `invalid_host`).
2. 동시 실행 전역 2, 대기열 5, 사용자당 동시 1. **같은 사용자 두 번째 동시 요청 = 429 `rate_limited`, `details.kind:"busy"`**.
3. 사용자당 10회/10분, 60회/일. 전체 일일 기본 100(최대 300). 초과 시 429 `rate_limited`, `details.kind: burst|day|busy`.
4. 구독 한도 선제 차단: 5시간 `utilization >= 0.70`, 7일 `>= 0.75`(`app.llm.quota-block-5h/7d`). 경계값 포함 차단.
5. 해제 로직: `status`가 `allowed`가 아니면 임계 미만이어도 차단. `resetsAt`이 지나면 해제. 값이 높으면 30분 TTL 후 **탐침 1회** 허용, 여전히 높으면 차단 유지. 값 누락·이상 값은 무효로 보고 직전 값 유지, 3회 연속이면 `quotaGuard:"blind"`를 `GET /api/chat/status`에 노출.
6. 한도 소진 응답은 `llm_quota_exhausted`(`details.retryAfterSec?`, `details.resetAt?`). 실제 문구 형식은 가정이라 **[미확인]**.

7. **검사 순서(T-7)**: 인증 401 → Host 400 → AI 꺼짐 503 → 입력 검증 400 → 프로젝트 404 → 사용자 한도 429 → 전역 대기열 503 `llm_busy` → 선제 차단 503 `llm_quota_exhausted`. 꺼짐이면 입력은 읽지 않는다(api-proposal 「검사 순서」, stub 시나리오 51~56).
8. 같은 사용자 동시 2번째 요청은 429 `busy`, 503은 전역 대기열 가득일 때만(시나리오 33·55).

## D. 입력 처리 (proxy §7~§8)
1. 길이 상한 초과는 400 `validation_error`(`details.field`): 메시지 2,000자, history 10개·턴당 2,000자, 뉴스 본문 6,000자.
2. history는 JSON 배열 문자열로 전달, `role`은 user|agent만(모델 role로 쓰지 않음), 모르는 필드·`system` role은 400.
3. 신뢰할 수 없는 글은 nonce 구분 블록에 넣고 제로폭·방향 제어·NUL·제어문자 제거. NFKC는 **탐지용 사본에만** 적용, 원문 보존.
4. `injection_suspected`는 서버가 규칙으로 계산(모델 출력과 무관), 로그에는 규칙 ID만.

## E. 출력 처리·SSE (proxy §4.2~§4.3, §8.4, api-proposal)
1. 이벤트: `queued`/`meta`/`delta`/`done`/`error`. `data:`는 JSON 한 줄. `delta`는 미확정, **정본은 `done.text`**.
2. `done` = `{text, footer, truncated, suspected, emergency, refusal}`.
3. `footer`는 서버가 붙인다: camp-safety는 확정 3줄, planner는 `null`. 모델 출력이 면책을 흉내 내도 무시.
4. 응급: 본문이 `위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.`(공백 정규화 후 일치)이면 `emergency:true`.
5. 거절: 첫 줄이 정확히 `[거절]`이면 그 줄 제거 후 `refusal:true`. 모델이 마커를 지키는지는 **[미확인]**.
6. 등급 불일치: 본문이 입력 `final_grade`와 다른 등급을 단정하면 교체문으로 바꾼다.
7. 마스킹(best-effort, proxy §8.4; **순서: mask → 제거·필터 → mask(최종)**, `done.text`·저장 필드는 최종 값만 정본, 쪼갠 이메일·태그·마크다운 링크 시험 필수, 3글자 미만 리터럴은 경로·이메일 맥락에서만 치환, T-11): `app.llm.mask-literals`(가짜 이름이 아닌 실제 계정 이메일·PC 사용자명은 **설정으로만**, 코드·문서에 쓰지 않음), 64자 보류 버퍼로 델타 분할 방어, 뉴스 저장 필드·오류 `message`에도 적용, history는 마스킹된 텍스트만 보관. 인코딩·분할 우회는 잔여 위험(proxy §0-7).
8. 서버는 대화를 저장하지 않는다(stateless).

## F. 설정 키 (proxy §10)
`app.llm.enabled`, `app.llm.cli-path`, `app.llm.allowed-cli-versions`, `app.llm.mask-literals`, `app.llm.quota-block-5h`(0.70), `app.llm.quota-block-7d`(0.75), 시한(첫 출력 30초·전체 90초), 일일 한도들.
(`cli-name`·`cli-prefix-args`는 **시험용 훅**이며 운영(`enabled=true`)에서는 `claude.exe`·빈 값만 허용 — 위 §A 8번. 키 이름은 코드 기준 `cli-path`로 통일.)

## G. 시험 (stub-test-spec.md)
스텁은 네이티브 exe(`csc.exe`로 컴파일, [미확인])이며 실행마다 `runs/run-<번호>-<PID>.json`을 남긴다. 시나리오 1~61, 마스킹 변형 27종(§5). 우선 시험 ★: 23, 24, 35, 36, 38, 41, 42, 48.

## H. 제안·기획 도우미 액션 (T-10, product-flow §3-A)
1. 컨텍스트는 **프로젝트 소유권 확인 뒤**에만 조회(없는/남의 프로젝트는 같은 404). 액션 id 집합은 `(projectId,id)`.
2. ACTIONS 파싱: nonce 정확 일치, 응답 맨 끝 1개, 뒤에 공백 외 텍스트가 있으면 전부 폐기, 정규화 사본에서 마커가 다른 곳에 보이면 액션 전부 폐기+그 지점 이후 `done.text`에서 제거. history의 블록은 파싱 안 함.
3. 액션 검증: 최대 5개, 삭제 ≤ 2, `op` 4종, id 정규식 `^[A-Z]{2,5}-[0-9]{1,6}$`+집합 포함, `fields` 키 `title|type|priority|desc` 정확 일치, 값은 `V.issueFields`와 같은 enum·길이, `reason` ≤ 120자. 어긴 액션은 그 건만(블록 구조 위반은 전부) 폐기.
4. 델타 보류 필터: `<<<`로 시작할 수 있는 끝부분을 보류하고 마커가 확정되면 이후 델타를 보내지 않음. `done.text`=블록 제거본, `done.actions`+`target`(서버가 보드에서 읽은 제목·상태).
5. history 정제: `<<<` 구분자 모양·`ACTIONS`·`END` 제거. 프롬프트 nonce는 요청마다 새로 만들고 응답에 노출하지 않음.
6. 제안 생성(§2): 사용자당 5회/일·동시 1(전역 일일 상한과 별도), 같은 마스킹을 제안 JSON·`analyze` 등 모든 LLM 출력에 적용, 제안 id는 `nid`, 링크는 서버가 복원, `key` 형식 불일치 시 서버가 5글자로 자르거나 화면이 수정하게 함(T-9 시험에서 6글자 출력 1회).

