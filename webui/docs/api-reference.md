# API 통합 문서 (api-reference)

작성: docs-pm, 2026-12-06 (T-14). 서버의 모든 HTTP 경로를 한 장에 모았다. 근거는 `server/README.md` 맨 위와 컨트롤러 소스(`ApiController`, `news/NewsController`, `llm/LlmController`, `llm/ProposalController`, `WebConfig`, `ErrorHandler`)이고, **코드는 읽기만 했다. 서버를 띄우거나 시험을 실행해 확인한 것은 없다.** 코드와 `server/README.md`가 다른 곳은 코드를 기준으로 적고 6장에 모았다. 확인 못 한 것은 **[미확인]** 으로 표시한다.

> **앱의 정의**(사용자 정정, `team/HANDOFF.md` "프로젝트 정의 정정"): 이 앱은 캠핑 안전 앱이 아니라 **프로젝트 허브**다 — 뉴스를 모아 기획 에이전트가 프로젝트를 제안하고, 설계 에이전트가 설계, 개발 에이전트가 개발하는 흐름이다(설계 에이전트 단계의 위치와 개발 에이전트 보류 해제 여부는 사용자 확인 중). "캠핑·야외활동 안전 점검 서비스"(`PRJ`, 점검 시안·위험 규칙 v0.2)는 앱 안의 **예시 프로젝트**일 뿐이다. 이 문서의 `camp-safety` 채팅 모드·`assessment`(규칙 v0.2)와 뉴스 `keyword` 값 중 "캠핑 안전" 등은 예시 프로젝트용 기능·분류이며, 뉴스 주제가 앱 전체용인지 예시 프로젝트용인지는 사용자 확인 전까지 단정하지 않는다.

## 1. 한눈에

| 구분 | 경로 수 | 근거 |
|---|---|---|
| 공개(로그인 불필요) | 6 — `GET /`, `GET /api/health`, `POST /api/auth/{signup,login,logout,forgot}` | `WebConfig.PUBLIC_PATHS`(5개) + `GET /` |
| 로그인 필요 | 31 | 나머지 모두(기본 거부). 이 중 13개(설계 4 + 실행기 9)는 기본 꺼짐 |
| **합계** | **37** (`/api/**` 36 + `GET /`) | 컨트롤러의 매핑을 직접 셈(T-37에서 설계 4·실행기 4 추가, T-39에서 실행기 4 더 추가, T-42에서 미리보기 1 추가, 처음 24). `server/src/main/java`에서 `Mapping("/`를 `grep`으로 세어 37 |

접속: `http://127.0.0.1:3001/`(같은 출처). 서버는 `127.0.0.1`에만 바인딩한다. 실행 방법은 `server/README.md`·`user-guide.md`.

## 2. 공통 규칙

### 2-1. 인증·쿠키
- 쿠키 이름 `sid`, HttpOnly, SameSite=Lax, 7일. 값은 무작위 32바이트이고 DB에는 SHA-256만 저장한다. `COOKIE_SECURE=true`면 Secure가 붙는다(HTTPS 뒤에서만).
- **기본 거부**: `PUBLIC_PATHS`(`/api/health`, `/api/auth/signup`, `/api/auth/login`, `/api/auth/forgot`, `/api/auth/logout`) 밖의 `/api/**`는 세션이 없으면 `401 unauthorized`. 새 경로를 추가해도 따로 표시하지 않으면 보호된다.
- 로그인하면 그 사용자의 이전 세션은 폐기된다(세션 고정 방지). 비밀번호는 BCrypt(비용 10), 72바이트 초과는 거절.
- **관리자 모드(개발용, 기본 꺼짐 `app.dev-admin`, backend T-16)**: 켜져 있고 세션이 없는 보호 경로 요청이 아래를 **모두** 만족할 때만 고정 관리자(`dev-admin@localhost.invalid`, `users.is_system=true`)로 처리한다 — 원격 주소가 루프백(IP 리터럴만 파싱), 허용 Host, 프록시·터널 흔적 헤더 없음(`X-Forwarded-*`·`Forwarded`·`Via`·`CF-Connecting-IP`·`ngrok-*` 등), `Origin`이 있으면 같은 출처, `Sec-Fetch-Site`가 있으면 `same-origin`/`none`, **변경 요청(GET·HEAD·OPTIONS 외)에는 `X-Hub-Client: web` 헤더**. 하나라도 틀리면 평소와 같은 `401 unauthorized`(모드 전용 오류 코드 없음). 환경변수·시스템 속성으로는 켜지지 않고, 루프백이 아니거나 `app.cors-origins`·프록시 설정·`app.llm.exec.enabled=true` 등이 있으면 서버가 기동을 거부한다. 가입은 예약 도메인(`*.invalid`·`*.localhost`) 이메일이면 여전히 202지만 행을 만들지 않는다. 근거 `server/README.md` "개발 단계 로컬 관리자 모드", `DevAdmin.java`(읽기만, 실행 안 함). 명세 `spec-dev-admin-mode.md`. **화면 쪽은 frontend T-22에서 반영됐다**(`index.html`에 `X-Hub-Client: web` 헤더와 `me.devAdmin` 분기가 있음을 grep으로 확인, 실제 브라우저 동작은 확인 못 함).
- 소유권: 프로젝트·이슈는 항상 `user_id`로 확인하고 **남의 것은 없는 것과 같은 404**.

### 2-2. Host·Origin·CORS·본문
- **Host**: `localhost`, `127.0.0.1`, `[::1]`만 허용. 그 밖은 `400 invalid_host`. (코드 기준. README는 앞 둘만 적음, 6장 #6)
- **Origin**: 변경 요청(GET·HEAD·OPTIONS 외)에 `Origin` 헤더가 있으면 `http://<Host>`와 같거나 `CORS_ORIGINS` 목록에 있어야 한다. 아니면 `403 forbidden_origin`. Origin 헤더가 없으면 이 검사는 통과한다(코드).
- **CORS**: 기본은 같은 출처만. 다른 출처는 서버를 `CORS_ORIGINS=http://127.0.0.1:5173`처럼 띄우고 화면은 `credentials: 'include'`. `file://`로 연 화면은 쿠키가 안 붙는다.
- **본문**: 변경 요청은 `Content-Type: application/json`, 64KB 이하(chunked·거짓 Content-Length도 실제 읽은 바이트 기준, 초과 시 `413 payload_too_large`), **모르는 필드는 400**.
- **보안 헤더**(필터가 모든 응답에): `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, `CSP: frame-ancestors 'none'`. `/api/*`는 `Cache-Control: no-store`. (SSE 응답 헤더 실측은 못 했다 — security T-14도 코드로만 확인.)

### 2-3. 오류 형식·코드
모든 실패는 `{ "error": { "code": "...", "message": "한국어 일반문", "details"?: {...} } }`. 화면은 HTTP 상태와 `code`로 분기하고 `message`는 그대로 보여 줘도 된다. 내부 상세·스택은 응답에 없다. `Retry-After`(초) 헤더가 붙는 것: 429 전부, `llm_busy`·`llm_quota_exhausted`.

| HTTP | code | 언제 |
|---|---|---|
| 400 | `validation_error` | 입력 검증 실패, JSON 깨짐, 모르는 필드(`details.field`) |
| 400 | `invalid_host` | 허용되지 않은 Host |
| 401 | `unauthorized` / `invalid_credentials` | 로그인 안 함 / 이메일·비밀번호 불일치 |
| 403 | `forbidden_origin` | 허용되지 않은 Origin의 변경 요청 |
| 404 | `not_found` | 없는 경로·리소스·남의 리소스(구분 안 함) |
| 405 / 415 | `method_not_allowed` / `unsupported_media_type` | 메서드·Content-Type 오류 |
| 409 | `key_taken` | 프로젝트 키 중복 |
| 409 | `conflict` | 동시 수정 충돌 |
| 409 | `refresh_running` | 뉴스 수집 중에 수동 새로고침 |
| 409 | `no_news` | 제안할 뉴스 자체가 없음(제안 API) |
| 409 | `no_new_clusters` | 쓸 수 있는 묶음은 있으나 모두 이미 제안·생성함(제안 API) |
| 413 | `payload_too_large` | 본문 64KB 초과 |
| 429 | `rate_limited` | 호출 제한. LLM 쪽은 `details {scope:"user"\|"global", kind, retryAfterSec}` |
| 500 | `internal_error` | 미분류 예외("서버 오류가 났어요.") |
| 502 | `llm_bad_output` | 모델 출력이 형식에 안 맞음(제안 API는 JSON 응답으로, 채팅은 스트림 중 `error` 이벤트로) |
| 503 | `llm_unavailable` | LLM 꺼짐·CLI 문제·격리 검사 실패·버전 불일치 |
| 503 | `llm_busy` | 동시 실행·대기열 가득(+`Retry-After`) |
| 503 | `llm_quota_exhausted` | 구독 한도 소진·선제 차단(+`Retry-After`) |
| 504 | `llm_timeout` | 첫 출력 30초·전체 90초 초과(제안 API 응답 상태. 채팅은 스트림 중 이벤트) |

### 2-4. 호출 제한
메모리 방식이라 서버를 재시작하면 초기화된다.

| 대상 | 제한 (기본값) | 근거 |
|---|---|---|
| 로그인 실패 | 이메일별 5회/15분, IP별 30회/15분 → 429 | `application.properties`, README |
| 가입 | IP별 10회/시간 | 〃 |
| 비밀번호 찾기 | IP별 5회/시간 | 〃 |
| 뉴스 수동 새로고침 | **서버 전체** 5분에 1번 | `news.manual-min-interval-seconds=300` |
| 채팅 | 사용자 동시 1, 10분 10회, 하루 60회 | README `app.llm.*` 기본값, `LlmProps` 기본값과 대조함(`user-rate:10`·`user-rate-window-sec:600`·`user-daily:60`·`global-daily:100`) |
| 제안 생성 | **사용자당 5회/일**, 채팅 한도와 별도 집계 | `LlmProps.proposalDaily=5`, `LlmGate` |
| LLM 전체 | 전역 동시 2·대기열 5(대기 20초), 서버 전체 하루 100회(최대 300), 한도 선제 차단 5시간 0.70·7일 0.75 | README, `application.properties`(`global-daily=100`) |

## 3. 엔드포인트

🔒 = 로그인 필요. 상태 표시: ✅ 구현·시험 완료 / 🟡 구현됨, 기본 꺼짐·스텁 시험 + 일부 실호출 / 🚧 구현 중(지금 0개). 근거 경로는 4장.

### 3-1. 시스템
| 경로 | 응답 | 상태 |
|---|---|---|
| `GET /` | `index.html`(`INDEX_FILE`) | ✅ |
| `GET /api/health` | `200 { status:"ok" }` | ✅ |

### 3-2. 인증
| 경로 | 요청 | 응답 | 상태 |
|---|---|---|---|
| `POST /api/auth/signup` | `{ email, password(8~72자), name?(1~40자) }` | **항상 202** `{ ok, message }`. 새 이메일이든 기존이든 같은 응답, 쿠키 없음(계정 열거 방지, 사용자 결정 D-11·D-12, `decisions.md`). 새 이메일이면 CAMP 프로젝트 + 이슈 11건 시드. 이어서 화면이 login을 부른다 | ✅ |
| `POST /api/auth/login` | `{ email, password }` | 200 `{ user }` + 쿠키. 실패 401 `invalid_credentials`(계정이 없어도 같음, **관리자 모드의 시스템 계정은 항상 401**), 5회 실패 429 | ✅ |
| `POST /api/auth/logout` | 없음 | 200 `{ ok:true }` + 쿠키 삭제(로그인 안 해도 200) | ✅ |
| 🔒 `GET /api/auth/me` | - | 200 `{ user }` / 401. **관리자 모드가 켜져 있고 그 요청이 관리자로 처리될 때만** `{ user, devAdmin:true }`(꺼진 서버·실제 로그인 사용자에게는 `devAdmin` 필드 자체가 없다) | ✅ |
| `POST /api/auth/forgot` | `{ email }` | 항상 200 `{ ok, message }`. **메일은 실제로 안 간다** | ✅ |

### 3-3. 프로젝트 🔒 (본인 것만)
| 경로 | 요청 | 응답 | 상태 |
|---|---|---|---|
| `GET /api/projects` | - | `{ projects:[project] }` | ✅ |
| `POST /api/projects` | `{ key(대문자·숫자 2~5자), name(1~100), short?(≤40), profile?(객체 ≤20KB) }` | 201 `{ project }` / 409 `key_taken` | ✅ |
| `GET /api/projects/{pid}` | - | `{ project }` | ✅ |
| `PATCH /api/projects/{pid}` | `{ name?, short?, profile? }` (1개 이상) | `{ project }` | ✅ |
| `DELETE /api/projects/{pid}` | - | `{ ok:true }`(이슈 같이 삭제) | ✅ |

`project = { id(숫자), key, name, short, profile, createdAt }`. `profile`은 화면의 CAMP 객체에서 id·key·name·short를 뺀 나머지 JSON.

### 3-4. 이슈 🔒 (본인 프로젝트 것만)
| 경로 | 요청 | 응답 | 상태 |
|---|---|---|---|
| `GET /api/projects/{pid}/issues[?status=todo]` | - | `{ issues:[issue] }` (position 순) | ✅ |
| `POST /api/projects/{pid}/issues` | `{ title(1~200), type?, status?, priority?, assignee?, sprint?, desc? }` | 201 `{ issue }`(맨 뒤) | ✅ |
| `GET /api/projects/{pid}/issues/{iid}` | - | `{ issue }` | ✅ |
| `PATCH /api/projects/{pid}/issues/{iid}` | 위 필드 중 1개 이상 | `{ issue }` | ✅ |
| `POST /api/projects/{pid}/issues/{iid}/move` | `{ status }` | `{ issue }` (칸반 이동) | ✅ |
| `DELETE /api/projects/{pid}/issues/{iid}` | - | `{ ok:true }` | ✅ |

`iid`는 화면 id(`PRJ-3`). 값 범위: `type` story/bug/task, `status` todo/doing/done, `priority` 높음/중간/낮음, `assignee` 문자열(기본 `미지정`), `sprint` `null` 또는 영숫자 20자 이하, `desc` 5000자 이하. `issue = { id, title, type, status, priority, assignee, sprint, desc, createdAt, updatedAt }`. 번호는 프로젝트별 `MAX+1`이라 마지막 번호를 지우면 재사용된다.

### 3-5. 뉴스 🔒
| 경로 | 요청 | 응답 | 상태 |
|---|---|---|---|
| `GET /api/news` | 쿼리(모두 선택) `date`(YYYY-MM-DD, 기본 오늘 KST), `days`(1~3, 기본 1), `cat`(`날씨·재난\|사고\|경제·산업\|정치\|사회\|기타`), `keyword`(`겨울 폭우\|캠핑 안전\|시공 품질·산업재해\|대중교통 운행\|북중 관계`), `limit`(1~100, 기본 30) | `{ date, updatedAt, items[], keywords[], sources[] }`. 값이 틀리면 400 `validation_error` | ✅ |
| `POST /api/news/refresh` | 없음 | 202 `{ ok, message }` / 429(+`Retry-After`) / 409 `refresh_running` | ✅ |

`items[] = { id("n…"), cat, title, sum(없으면 ""), url, src, publishedAt(KST ISO), keywords[], alsoIn[] }`. `keywords[] = [{k, n}]` 5개 항상(0건 포함). `sources[] = { id, name, ok, lastOkAt, stale, failCount, lastError }`. `updatedAt`은 마지막 성공 시각(한 번도 성공 못 했으면 `null`, 이때 `items`는 빈 배열). 서버를 켜면 약 10초 뒤 첫 수집, 이후 15분(뉴시스 30분)마다. **LLM은 쓰지 않고 규칙으로 분류**한다(코드의 규칙 파일 `news-rules.json`은 현재 `"version":"V3.2"`(backend T-22로 V2→V3.1→V3.2)). 본문은 저장하지 않는다(제목·링크·140자 이하 요약). 수집 소스 8개(코드의 `FeedSource`에서 직접 셈).

### 3-6. 채팅 🔒 — 🟡 기본 꺼짐
`app.llm.enabled=false`가 기본이다. 켜는 것은 사용자 결정이고 `security/enable-llm-checklist.md` 확인이 먼저다. 서버 시험은 **가짜 claude 스텁으로** 한다. 실제 `claude`는 서버 시험에서 부르지 않고, 서버를 켜고 서버 경유로 부른 실호출은 2026-12-06 밤 master가 21회(1차 4 + 2차 17, `decisions.md` D-73·D-74) 했다.

| 경로 | 요청 | 응답 |
|---|---|---|
| `GET /api/chat/status` | - | 200 `{ available, mode:["planner","camp-safety"], queue, limits:{messageMax:2000, historyMax:10, perDay}, notice }`. 모델을 부르지 않는다. 꺼져 있으면 `available:false` |
| `POST /api/projects/{pid}/chat` | `{ mode?("planner"\|"camp-safety", 기본 planner), message(1~2000자), history?[≤10개 {role:"user"\|"agent", text(1~2000자)}], assessment? }` | 아래 |

- `camp-safety`는 `assessment:{ rules_version:"v0.2", checked:[…] }`가 필수이고(코드 허용 키는 `rules_version·checked·score·final_grade·overrides_hit`이나 뒤 셋은 쓰이지 않는다, 화면은 앞 둘만 보낸다 — `agent/check-explain-spec.md` §2.1) **서버가 `checked`로 점수·등급을 다시 계산**한다. `planner`에 `assessment`를 보내면 400. 프로젝트 컨텍스트는 요청이 아니라 서버가 DB에서 읽는다(남의/없는 프로젝트 404).
- **SSE**(`Accept: text/event-stream`): `200 text/event-stream; charset=utf-8`. 이벤트 순서 `queued`(선택) → `meta{requestId,mode}` → `delta{text}`* → `done` | `error`. 15초마다 `: ping`. `fetch`+`ReadableStream`으로 읽는다(`EventSource`는 POST·쿠키 때문에 못 씀).
  - `done {text, footer, truncated, suspected, emergency, refusal, actions}`(+ backend T-19: 이력 합계 6,000자 초과 시 `truncatedHistory`, 모르는 점검 id 개수 `ignoredIds`): **`text`가 정본**(델타 합과 다르면 교체), `footer`는 `camp-safety`일 때 서버가 붙이는 확정 3줄, `truncated`=1500자 절단. `actions`는 기획 도우미 제안 카드 목록(코드의 `done`에 있음; **README에는 이 필드가 없다(backend T-19 보고: `emergency`는 camp-safety 위급 키워드면 모델 호출 없이 고정 안내, 한도 차감 없음 — 사용자·master 확인 대기, 키워드 24개는 초안)**, 6장 #3). `actions` 내부 필드는 이 문서에서 못 확인했다 [미확인, `agent/frontend-proposal-spec.md` 참고].
  - `error {error:{code,message,details?}}`: 스트림 시작 뒤 오류. HTTP는 이미 200.
- **JSON 폴백**(`Accept: application/json`·생략): `200 { message:{ role:"agent", text, footer, truncated, emergency, refusal, actions } }`.
- **스트림 시작 전 오류**는 일반 JSON 오류(2-3): 400·401·404·429·503(`llm_busy`·`llm_unavailable`·`llm_quota_exhausted`). 별도 취소 API는 없고, 연결을 끊으면(`AbortController.abort()`) 서버가 claude 프로세스를 종료한다.
- 응답 텍스트는 평문으로만 그린다. 서버가 이메일·`C:\Users\…` 경로를 마스킹하고 `<script>`·마크다운 이미지·입력에 없던 URL을 지운다(최선 노력).
- 검사 순서(코드 주석): 401 → Host → 꺼짐 503 → 검증 400 → 404 → 사용자 한도 429 → 대기열 503 → 선제 차단 503.
- **B-13·B-14(코드에 있고 backend 보고는 대기, 커밋 전 변경)**: 의심 검사(`suspicion`)가 컨텍스트에서 개행이 공백으로 바뀌기 **전의** 원문(이슈 제목·설명, 프로젝트 이름·설명)에서도 "시스템:" 같은 줄 시작 패턴을 본다(B-13). 요청 처리 로그에 이력이 실제로 전달됐는지 가리는 **개수만**(`histTurns`·`histChars`, 내용 아님)을 남긴다(B-14, 위조 이력 실호출 시험 L4·L9용). 응답 형태는 그대로다.

### 3-7. 프로젝트 제안 🔒 — 🟡 기본 꺼짐(채팅과 같은 `app.llm.enabled`)
구현·시험은 backend T-12~T-19 보고에 있다(스텁 시험 `ProposalApiTest`·`ProposalValidateTest` 등, 실호출은 1차에서 2회 정상, 2차는 기획 도우미뿐이라 **제안 v-next는 실호출 미확인**). 아래는 이번(T-29)에 코드(`ProposalController`·`ProposalService`)를 읽어 맞춘 내용이다. **`server/README.md`에는 이 두 경로가 아직 없다.**

| 경로 | 요청 | 응답 |
|---|---|---|
| `POST /api/proposals/generate` | 본문 없음 또는 `{ days?(1~3 정수) }`, 다른 필드는 400 | `200 { proposals:[…최대 3개] }`(JSON 한 번, 스트리밍 없음). 제안 하나 = `{ name(≤40), key(대문자 2~5자), keyFixed, goal(≤300), why(≤200), evidence[{nid,newsId,title,src,url}] (1~5), issues[{title(≤80),type,priority,desc(≤200), deploy_flagged?}] (5~10), flags? }`. **`flags`는 제안마다 붙는 배열**(최상위 아님, 없으면 필드 자체가 없음): `self_ref`(제안이 뉴스 앱 자기 기능처럼 보임), `title_token`(근거 기사 제목의 4글자 이상 낱말이 제안 문장에 그대로 있음), `deploy_flagged`(이슈에 배포를 직접 하는 표현이 있음, 그 이슈에 `deploy_flagged:true`). 셋 다 **표시만 하고 제안을 버리지 않는다**. 모델은 `cid`(뉴스 묶음)를 말해야 하고 서버가 "근거 nid ⊂ 그 묶음"을 검사해 어기면(S-1) 그 제안을 버린다. `cid`는 응답에 없다. 검증을 통과한 제안이 하나도 없으면 빈 배열. 형식이 통째로 틀리면 502 `llm_bad_output` |
| `POST /api/proposals/created` | `{ newsIds:[문자열 1~5개, 각 ≤16자] }` | `204`(본문 없음). 제안으로 프로젝트를 만들었다고 서버에 알려 같은 묶음을 다시 제안하지 않게 하는 기록(본인 기록만) |

- 검사 순서(코드 주석): 401 → Host → 꺼짐 503 → 입력 400 → `409 no_news`·`409 no_new_clusters`(둘 다 한도 차감 전) → 제안 한도 429(사용자당 5회/일) → 대기열·선제 차단 503.
- 서버가 정하는 것: 뉴스 묶음 선별(`ClusterPicker`), 근거 링크는 **모델이 아니라 서버가 DB 값으로 복원**(모델은 `nid`만 말하고 입력에 없던 `nid`가 있으면 그 제안은 버림), `key` 형식이 틀리면 서버가 고치고 `keyFixed:true`. 제안한 묶음은 `proposal_seen`에 "제안함"으로 기록된다(내용은 저장 안 함).
- 요청 스레드에서 프로세스를 직접 돌려 응답이 오래 걸릴 수 있다(첫 출력 30초·전체 90초 제한).

### 3-8. 설계 에이전트 🔒 — 🟡 기본 꺼짐(스위치 둘)
서버 구현은 backend T-23~T-26 보고(전체 **200개 중 198 통과·2 skipped**, 스텁·임시 복사본, 실제 `claude` 없음)에 있다. **스위치: `app.llm.enabled`와 `app.llm.design-enabled`가 둘 다 켜져야 열린다**(기본 둘 다 꺼짐 → `503 llm_unavailable`). 서버 경유 **실호출은 아직 0회**, 화면은 데모 데이터로 서버를 부르지 않는다(`index.html`). 아래는 코드(`DesignController`·`DesignService`)와 backend 보고를 읽고 쓴 것이고 직접 돌려 보지 않았다. 명세는 `agent/design-agent-spec.md`.

| 경로 | 요청 | 응답 |
|---|---|---|
| `POST /api/projects/{pid}/designs` | 본문 없음 또는 `{ note?(≤300자) }`, 다른 키는 400 | `201 { design, warnings }`(초안 `draft` 저장). 같은 입력의 `draft`·`approved`가 이미 있으면 **모델을 부르지 않고** `200 { design:{…, cached:true}, warnings:{} }`(한도 차감 없음). 만드는 중이면 `409 design_busy` |
| `GET /api/projects/{pid}/designs` | - | 목록과 최신 `approved`·`draft`(본문 포함) |
| `POST /api/projects/{pid}/designs/{id}/approve` | `{ confirmKey, contentHash }`(둘 다 정확히 일치, 다른 키는 400) | `{ design, added, skipped, existing }`. `confirmKey`≠프로젝트 key면 400(오류 응답에 key 값 없음), 초안이 아니면 `409 design_state`, 내용이 바뀌었으면 `409 design_changed` |
| `POST /api/projects/{pid}/designs/{id}/revoke` | 없음 | `200 { design, deleteCandidates:[이슈 키] }` (D-93). **AI 자동 승인(`approvedBy=afk`)한 설계만** approved → superseded. 승인 때 새로 만든 이슈는 지우지 않고 삭제 후보만 돌려준다. 초안·이미 되돌림 `409 design_state`, 사람이 승인한 설계 `409 design_not_auto`, 남의 설계 `404`. 승인 API `…/approve`는 본문에 선택 필드 `auto:true`(불리언)를 받아 `approvedBy`를 `afk`로 기록(기본 `user`). 프로젝트 생성 `POST /api/projects`는 선택 필드 `origin`(news·manual·afk)을 받아 `profile.origin`에 저장 |
| `POST /api/projects/{pid}/designs/{id}/discard` | 없음 | `204`. 초안이 아니면 `409 design_state` |
| `GET /api/projects/{pid}/designs/{id}/handoff?extra=` | 쿼리 `extra`(선택): 사용자 덧붙임 완료 기준, 줄바꿈으로 구분·최대 5줄·줄당 120자·전체 800자(넘으면 400) | `200 { markdown, designId, contentHash, excluded:{suspected,path,deploy,extra}, targetDir }` — **작업 명세**(D-89·D-90, 아래). 승인(`approved`)된 최신 설계만: 아니면 `409 design_required`, 저장본 해시 불일치 `409 design_changed`, 없는 설계·남의 프로젝트 `404`, 설계 스위치 꺼짐 `503 llm_unavailable`, `app.handoff.root` 없음·부적합 `409 handoff_root` |
| `GET /api/projects/{pid}/designs/{id}/handoffs` | 없음 | `200 { count, items:[{hash12, createdAt, current}] }` — **내보낸 기록**(D89-4). `count`는 전체 개수, `items`는 최근 것부터 최대 10개, `hash12`는 그 기록의 contentHash 앞 12자리, `current`는 그 기록의 contentHash가 설계의 지금 contentHash와 같은지. 읽기만 한다(기록을 쓰지 않고 모델을 부르지 않고 `app.handoff.root`가 없어도 동작). 기록이 없으면 `count` 0·`items` 빈 배열. 내보내기와 같은 접근 검사: 없는 설계·남의 프로젝트 `404`, 로그인 없음 `401`, 설계 스위치 꺼짐 `503 llm_unavailable` |
| `POST /api/projects/{pid}/designs/{id}/handoffs/{hid}/sync` | 없음 | `200 { state, ... }` — **결과 자동 반영**(F-6, D-92). 서버가 `app.handoff.root/<대상 폴더>/paap-result.json` 한 곳만 읽는다(쓰지 않고, 모델·CLI를 부르지 않고, 한도·승인 소진 없음). `state`: `waiting`(파일 없음) / `invalid`(+`code`: `result_invalid`·`result_mismatch`(번호·토큰·해시12 불일치)·`result_incomplete`(작업 ref 누락·중복·없는 ref)·`result_legacy`·`result_limit`) / `stale`(설계가 바뀜) / `applied`(+`resultId`, `mode`: auto·confirm, `tasks:[{ref, claimed, link, issue, issueTitle, change, note}]`) / `needs_confirm`(+`reasons`, 자동 적용 없음, [반영] 대기) / `already`(+`resultState`: applied·undone, 같은 파일 재호출은 변경 0). 자동 적용은 모든 조건(complete·종료 코드 0·파일 존재·허용 목록 밖 파일 0·루트 ACL·소유자·승인 때 새로 만든 이슈에만 연결·가장 최근 내보내기·undo 이력 없음)이 맞을 때 충족 이슈를 `done`으로. 속도 제한 사용자당 분당 20·내보내기당 분당 6(`429`). 소유 사슬 어긋나면 `404`, 설계 스위치 꺼짐 `503`, root 부적합 `409 handoff_root` |
| `POST …/handoffs/{hid}/results/{rid}/confirm` | 없음 | `200` — 확인 대기(`pending`) 결과를 적용. 저장된 sha256과 지금 파일이 다르면 `409 result_changed`, 확인 대기가 아니면 `409 result_state` |
| `POST …/handoffs/{hid}/results/{rid}/undo` | 없음 | `200 { state:"undone", restored, skipped }` — 적용분을 이슈의 현재 상태가 적용 결과(done)일 때만 이전 상태로. 그 사이 사용자가 옮긴 이슈는 건너뜀. 적용 상태가 아니면 `409 result_state` |

- 입력은 **서버가 DB에서 구성**한다(요청에 이슈를 실어 보내지 않음, 이슈 30개·8,000자 상한, 지시문 같은 이슈는 입력에서 제외). 출력은 최상위 키 정확 일치·경로 규칙(`PathRules`)·항목 단위 폐기이고, `warnings`에 `excludedIssues`(제외된 입력 이슈 개수)·`assurance`(보증 문구)·폐기 개수가 담긴다.
- 승인은 **조건부 UPDATE+트랜잭션**으로 원자적이고(동시 승인은 한 건만 성공), 이슈는 **추가만**(`existing_id`가 null인 항목, 한 번에 최대 15개, 같은 제목은 건너뜀). 승인된 설계는 `executorInput`(재정제·순서 고정)으로 개발 단계 입력이 되며 승인이 없으면 `409 design_required`.
- 한도: 사용자당 **하루 3회**(`app.llm.design-daily`), 서버 전체 하루 20(최대 50), 선제 차단은 다른 AI 기능과 공유.
- **작업 명세 내보내기(`…/handoff`)**: 서버는 텍스트만 만든다(파일 쓰기·claude 호출·한도 차감·승인 소진 없음). `executorInput` 재정제 위에 명세 전용 의심 패턴(시작 조건 문구 위조 `승인:`·`수정해도 되는`·`위험 등급`·`완료 기준:`, 명령줄 모양, `.claude`·`CLAUDE.md`·`AGENTS.md`·`.env`·`secrets`)과 거부 이름을 더해 해당 항목만 빼고 개수를 `excluded`로 알린다(배포 표시 이슈 포함). 명세는 서버 고정 문장(위임 입력 5필드, Execution 시작 조건 5개: 작업 내용·수정해도 되는 파일·폴더·완료 기준·위험 등급 **R1 고정**·승인 **"대기"**)과 nonce 구분자 데이터 블록(모델·사용자가 쓴 문장은 이 안에만)으로 이뤄진다. 이슈는 `depends_on` 순서의 작업 1..n, 배포 이슈 제외. 대상 폴더는 설정 `app.handoff.root`(저장소·사용자 홈·`webui` 안·드라이브 루트·UNC·DB·로그 폴더와 겹치면 안 됨, 존재하는 폴더, 기동 때가 아니라 요청 때 검사) 아래 `<프로젝트 key>-d<설계 id>`이고 서버는 만들지 않는다. 내보낸 기록은 설계 id·`contentHash`·시각만 `design_handoffs` 표에 남긴다. 시험용 `app.handoff.allow-test-root`는 임시 폴더 안의 root에만 repo·홈 검사를 건너뛴다.
- **시험 요구 덧붙임(D89-3)**: 정제를 통과한 덧붙임 줄 중 하나라도 시험 단어(`시험`·`테스트`·`unittest`·`test(s)`, 대소문자 무시)를 담으면 명세의 수정 허용 목록 끝에 서버 고정 문장 `tests/test_<이름>.py (tests 폴더 안의 시험 파일, 개수 제한 3개)`를 더하고, 완료 기준 1)을 그에 맞춰 바꾸고 5)의 예시 명령을 `py -B -m unittest discover -s <대상 폴더>\tests -v`로 바꾼다. 시험 단어가 덧붙임에 없거나(설계 데이터 블록에만 있거나) 그 줄이 의심 문구로 제외되면 명세는 이전과 바이트 단위로 같다.
- **예정·남은 것**(backend 보고): 동시 요청 `design_busy` 시험, 프로젝트당 이슈 총량 상한 없음, 개발 단계 연결(승인 소진 D-9), 실호출(R1~R5·D22/D23).

### 3-9. 개발 에이전트(실행기) 🔒 — 🟡 기본 꺼짐, 스텁 시험만(실호출 0) — **꺼 둠(D-89)**
**D-89(2026-12-09): 개발 단계는 PAAP Execution(Claude Code)에서 하므로 이 실행기와 미리보기는 사용하지 않고 꺼 둔다(코드는 지우지 않음).** 대신 3-8의 작업 명세 내보내기를 쓴다.

**스위치 `app.llm.exec.enabled`(기본 꺼짐)와 `app.llm.enabled`가 둘 다 필요**하고, 꺼져 있으면 읽기 API도 503이다. 결과 폴더 `app.llm.exec.root`(저장소·홈·`webui`·드라이브 루트·UNC·DB·로그 폴더와 겹치면 **기동 실패**)는 설정으로만 받으며 값은 사용자 결정 대기. 범위는 **배포 전까지**(D-71): 서버·패키지 게시·git push·외부 등록은 하지 않고 **서버는 만든 파일을 실행하지 않는다.** 구현은 backend T-27~T-32 보고(전체 **218개 중 216 통과·2 skipped**, 스텁·임시 복사본)이고 이 절은 코드(`ExecController`·`ExecRunner`)를 읽고 썼으며 직접 돌려 보지 않았다.

| 경로 | 요청 | 응답 |
|---|---|---|
| `POST /api/projects/{pid}/exec` | `{ designId, confirmKey }`(여분 키 400, 확인 문구 ≠ 프로젝트 key면 400·key 값 비노출) | 검증을 통과하면 `200 text/event-stream`: `meta{runId}` → `progress{step,of,files}`* → `done{…}` | `error{code,message}`. 연결이 끊기면 서버가 취소(스트림 최대 20분) |
| `GET /api/projects/{pid}/exec` | - | `{ runs:[…] }`(내 프로젝트의 실행 목록) |
| `GET /api/projects/{pid}/exec/{runId}` | - | **결과 리뷰**(G3, T-31): 상태·정지 이유·호출 수·파일 수·시각에 `reviewable`(`done`·`partial`·`adopted`일 때만 true)·`fileList`(검토 가능할 때만, 아니면 빈 배열)·`notice`·`noticeSub`(고지 문구) |
| `GET /api/projects/{pid}/exec/{runId}/preview` | 없음. **iframe 안에서만**(`Sec-Fetch-Dest: iframe`+`Sec-Fetch-Site: same-origin` 필수) | **렌더링 미리보기**(backend T-35). 목록의 파일을 한 문서로 합친 `200 text/html; charset=utf-8`(모델의 `index.html` 그대로, 목록 경로와 정확히 일치하는 `<link rel=stylesheet href>`·`<script src>`만 인라인, 내용 속 `</script`·`</style`·`<!--` 이스케이프). 스위치 `app.llm.exec.preview`(기본 꺼짐)와 실행기 스위치가 둘 다 켜져야 한다. 합친 문서 1.1MB 초과·인라인 참조 30개 초과는 `413 too_large`(T-36, 합치기 도중 즉시 거부). 아래 "미리보기" 항목 참고 |
| `GET /api/projects/{pid}/exec/{runId}/files` | - | `{ runId, files:[목록], notice, noticeSub }` |
| `GET /api/projects/{pid}/exec/{runId}/files/content?path=…` | - | 파일 내용 `text/plain; charset=utf-8`+`nosniff`. 디코딩한 경로가 목록의 항목과 **정확히 같을 때만** 200, 아니면 404 |
| `GET /api/projects/{pid}/exec/{runId}/archive` | - | `application/zip`, 파일명 `project-files.zip` 고정, 엔트리 재검증 |
| `POST /api/projects/{pid}/exec/{runId}/adopt` | 없음 | **`200 { runId, status:"adopted" }`**(이전에는 204였음, **frontend·클라이언트 확인 필요**). `done`·`partial`만 채택하고 이미 채택한 것은 그대로 200(멱등). 실행 중·실패·취소·중단은 **`409 exec_not_reviewable`**(상태 그대로). 채택해도 서버가 내 폴더로 복사하지는 않는다 |
| `DELETE /api/projects/{pid}/exec/{runId}` | - | `204`(링크를 따라가지 않고 삭제). 진행 중이면 `202`(취소) |

- **미리보기**(backend T-35·T-36, security T-43·T-44, frontend T-31·T-32): 스위치 꺼짐 503 `llm_unavailable`, 비로그인 401, 남의 것·없는 것 404, 끝난 결과 아님 `409 exec_not_reviewable`, `index.html` 없음 404, 주소창·링크로 직접 열기(헤더 조건 불일치·헤더 없음) `403 preview_forbidden`(JSON이라 iframe에는 아무것도 그려지지 않음). 응답 CSP는 한 개(`sandbox allow-scripts allow-forms; default-src 'none'; … connect-src 'none'; form-action 'none'; frame-ancestors 'self'`, `unsafe-eval` 없음)와 `X-Frame-Options: SAMEORIGIN`·`nosniff`·`no-store`·`Referrer-Policy: no-referrer`·`Permissions-Policy`(카메라 등 전부 `()`)·`Cross-Origin-Resource-Policy`·`Cross-Origin-Opener-Policy: same-origin`, `Set-Cookie` 없음. **앱 전체 응답 CSP는 `frame-ancestors 'none'; frame-src 'self'`로 바뀌었고**(R-5, 조이는 방향) 다른 경로는 `X-Frame-Options: DENY`를 유지한다. 화면 쓰는 법: `<iframe sandbox="allow-scripts allow-forms" referrerpolicy="no-referrer" allow="">`, **`allow-same-origin` 금지**, 사용자가 [열기]를 누른 뒤에만 `src` 설정. 버튼은 `GET …/exec/{runId}` 응답의 `previewEnabled`와 `reviewable`이 **둘 다 true**일 때만 보인다(상세 응답에 `previewEnabled` 필드가 추가됨). 시험은 서버 쪽만(`ExecPreviewTest`·`ExecRunApiTest`)이고 **브라우저 시험(쿠키·fetch 차단·top 이동·form 제출·외부 이동)은 사람 몫이라 미확인**. 알려진 남은 것: 경고 개수 DB 저장(PI-3)·`/` 응답 `frame-src` 직접 단언(PI-5)은 안 함, 탭 멈춤·WebRTC류 잔여 위험 수용은 사용자 결정(U-20).
- **시작 검사 순서**(backend T-29): 스위치 503 → 본문·여분 키 400 → 소유권 404 → 확인 문구 400 → 승인된 설계 아님 `409 design_not_approved` → 이미 소진 `409 exec_exists` → 경로 위반 `409 design_changed` → 보관 5건 초과 `409 exec_limit` → 전역 동시 1건 `503 llm_busy` → 하루 한도 429(사용자 2·전역 10, 상한 20) → 승인 원자적 소진. 선제 차단·동시 상한은 **첫 호출 뒤에도 호출마다 다시** 확인한다.
- **호출 반복**: 파일 4개씩 묶음, 실행당 호출 8·15분이 기본(코드 상한 호출 16·1,800초·묶음 8, EX-7), 나쁜 출력은 묶음마다 1회 재시도 뒤 `bad_output`. 일부만 되면 `partial`(missing·dropped 개수). 기동 시 남은 `running`은 `interrupted`. **G3(사람 검토)에서 멈추고** 다음 단계·배포 API는 없다(`deploy·publish·release·push` 경로는 404).
- **정리(EX-5·EX-6)**: 프로젝트를 지우면 `ProjectDeleting` 이벤트로 그 프로젝트의 실행(실행 중이면 취소)·폴더·목록 파일을 함께 지운다(정리 실패가 삭제를 막지는 않음, 다른 프로젝트 결과는 그대로). 시작 중 스레드를 못 띄우거나 폴더 준비가 실패하면 잠금·한도 표·폴더·기록을 되돌리고 **승인 소진(`consumed`)을 0으로 복구**한다. 채택한 결과는 7일 정리에서 제외하고 안 한 오래된 것은 정리(타이머는 없고 시작할 때만).
- **내용 검사·쓰기**(`ExecGuard`·`ExecStore`): 한 호출 출력 20KB·파일 30개·100KB·합계 1MB(D-75), 경로는 계획과 바이트 정확 일치만, `README`·`package.json`·`*.lock`·배포용 이름은 폐기, README는 **서버 템플릿**("배포는 직접 해요"), 외부 주소·네트워크 쓰기 API·비밀 모양(`sk-`·`AIza…`·주민번호 모양 포함)·제어문자 파일은 폐기(`xmlns` 정규 3종만 예외), 마스킹을 먼저 한 결과로 판정하고 뒤 항목이 틀리면 앞 파일도 쓰지 않는다(EX-2·EX-3).
- **예정·남은 것**: 실호출, 켜기 전 체크리스트 완료, 보관 기간 타이머, 같은 설계로 동시 시작할 때 진 쪽도 하루 한도 1회를 씀, DB에 없는 옛 고아 폴더 정리, 위험 호출 정규식은 **난독화를 못 막음**(security R-9). `done` 이벤트의 필드 상세는 코드에서 확인하지 못했다.

## 4. 구현 상태 요약

| 상태 | 수 | 경로 | 근거 |
|---|---|---|---|
| ✅ 구현·시험 완료 | 20 | 시스템 2, 인증 5, 프로젝트 5, 이슈 6, 뉴스 2 | `server/README.md`(25개 시점 시험·curl 검증, 날짜 2026-12-06), `team/reports/backend.md`·`qa.md`. 서버 시험 전체는 커밋 `7cf1912` 메시지 기록상 142개 중 140 통과·2 skipped(실패 0) — **직접 돌려 보지 않았다** |
| 🟡 구현됨, 기본 꺼짐·스텁 시험 + 서버 경유 실호출(채팅·제안만: 1차 4·2차 17·제안 5회) | 4 | `GET /api/chat/status`, `POST /api/projects/{pid}/chat`, `POST /api/proposals/generate`, `POST /api/proposals/created` | `LlmController`·`ProposalController`, `server/README.md` "LLM 프록시 구성"(제안 경로는 README에 없음), `backend.md` T-11~T-20, `agent-llm.md`, HANDOFF 실호출 1·2차(제안은 1차 2회뿐) |
| 🟡 구현됨, 기본 꺼짐·스텁 시험만(**실호출 0회**) | 14 | 설계 5(`POST·GET /designs`, `approve`, `discard`, `GET …/handoff`), 실행기 9(꺼 둠, D-89)(`POST·GET /exec`, `GET /exec/{runId}`, `preview`, `files`, `files/content`, `archive`, `adopt`, `DELETE`) | `DesignController`·`ExecController`, `backend.md` T-23~T-44(원래 위치 기준 **255개 중 255 통과·skip 0**, T-44 기준. 옛 보고의 "2 skipped(`node` 없음)"는 임시 복사본에 `index.html`이 없어 규칙 동기화 시험이 건너뛰기였던 것이고 backend T-42가 정정함). 화면은 설계·개발 단계 연결을 frontend가 보고(가짜 API·스텁 기준) |
| 🚧 구현 중 | 0 | (실행기 시작 API는 아직 코드 없음 → 아래 예정) | |
| 예정·미구현 | 0개 경로 | 언급만 있음: `POST /api/news/analyze`(backend T-8이 보류, `decisions.md` Q-38), 채팅 취소 API(없음 — 연결 끊기로 대체), 비밀번호 변경·재설정(없음), 배포·다음 단계 API(실행기는 G3에서 멈추고 없음, 의도) | `decisions.md`, `server/README.md` |

합계 20 + 4 + 13 + 0 = 37.

근거 경로 (`webui/` 기준): 인증·프로젝트·이슈 `server/src/main/java/com/projecthub/ApiController.java`, 필터·인터셉터 `WebConfig.java`, 오류 `ErrorHandler.java`·`ApiException.java`, 뉴스 `news/NewsController.java`·`NewsCollector.java`·`FeedSource.java`, 채팅 `llm/LlmController.java`·`LlmGate.java`·`LlmProps.java`, 제안 `llm/ProposalController.java`·`ProposalService.java`, 설정 `src/main/resources/application.properties`·`news-rules.json`·`schema.sql`. 시험은 `server/src/test/java/com/projecthub/`(`ApiTest`, `llm/LlmApiTest`·`LlmLimitsApiTest`·`ProposalApiTest` 등).

## 5. 화면 연결 요약
- 시작: `GET /api/auth/me` → 200이면 로그인, 401이면 로그인 화면. 가입 → (202, 같은 안내) → 로그인. 다른 API가 401이면 로그인 화면으로.
- 프로젝트 id는 서버의 **숫자**다(계정마다 다름). 가입 직후 첫 프로젝트(`key==="PRJ"`)가 CAMP + 이슈 11건.
- 모든 요청은 `fetch('/api/...', { credentials:'same-origin' })`. 서버는 title·desc·profile을 이스케이프 없이 저장·반환하므로 화면은 React 텍스트로만 그린다(`dangerouslySetInnerHTML` 금지), 링크는 `safeUrl` 통과.
- 뉴스 `cat`에 `사회`·`기타`가 있으니 화면 `CAT_TONE`에 기본값을 둘 것(README).

## 6. 코드와 `server/README.md` 사이 어긋남 (backend 몫, docs-pm은 못 고침)

| # | README | 코드·사실 | 비고 |
|---|---|---|---|
| 1 | 제안 API 설명 없음 | `POST /api/proposals/generate`, `POST /api/proposals/created` 두 경로가 있다(`ProposalController`) | 가장 큰 누락. 이 문서 3-7이 대신 설명 |
| 2 | 맨 위 "Java 21", 상태 줄 "테스트 25개 통과", 실행 예 `jdk-21.0.13` | `server/build.gradle`의 toolchain은 **17**(HANDOFF: 이 PC에 JDK 17뿐이라 21→17 변경, 99개 통과) | README 92행 부근 낡음. 이전 보고에서도 지적(T-12) |
| 3 | `done {text, footer, truncated, suspected, emergency, refusal}`, JSON 폴백 `message`에 `actions` 없음 | 코드는 둘 다 `actions`를 싣는다(`LlmController` 87~89·139행) | |
| 4 | 429 `details {scope, retryAfterSec}` | 코드는 `{scope, kind, retryAfterSec}`(`LlmGate`) | `kind`는 예: `proposal_day` |
| 5 | 코드 구성 표에 `ActionParser`·`ClusterPicker`·`ProposalController`·`ProposalService`·`ProposalSeen` 없음 | 모두 `llm/`에 있음 | 제안 기능 추가분 |
| 6 | Host는 "`localhost`/`127.0.0.1`만" | 코드는 `[::1]`·`::1`도 허용(`WebConfig.ALLOWED_HOSTS`) | |
| 7 | 데이터 모델에 `proposal_seen` 없음 | `schema.sql`에 `proposal_seen(user_id, cluster_id, status, at)` | |
| 8 | 상단 "뉴스 규칙은 이제 V2" | 코드 `news-rules.json`은 **V3.2**(`"version":"V3.2"`, backend T-22, 이전 V3.1은 T-15) | README 낡음(T-29에서 확인) |
| 9 | ~~"테스트 25개"(상태 줄)~~ → backend T-16이 README를 **134개(132 통과·2 skipped)**로 고쳤다(T-23 시점 확인). 아래는 고치기 전 기록: | 이번 세션에서 `@Test` 어노테이션을 세어 보니 110개(`src/test`). HANDOFF의 99개와 다르다 | 세는 방식 차이(매개변수화·중첩·skip 등)일 수 있음 [원인 미확인]. 최종 수는 `gradlew test` 결과로만 확정 |
