# 기능 명세: 개발 단계 로컬 관리자 모드 (dev-admin)

작성: docs-pm, 2026-12-06 (T-16), **같은 날 security 검토(`security/review-dev-admin-mode.md`, A-1~A-13)를 T-17에서 반영해 개정**. **상태(T-23 갱신): 서버 구현·시험은 끝났다(backend T-16, `DevAdmin.java`, ADM-001~011·017, 전체 134개 중 132 통과). 화면(ADM-012·016)은 구현 대기. 아래 본문의 "코드 없음" 서술은 작성 시점(2026-12-06) 기준이다.** `server/`·`index.html`·`docs/`·`team/`에서 `dev-admin`·`devAdmin`을 찾아 보니 서버·화면 코드에는 한 건도 없고 `team/`의 지시문·HANDOFF에만 있다(grep으로 확인). security T-17(명세 검토, **완료**) → docs-pm T-17(이 개정) → backend T-16(구현) → frontend T-16(화면) 순서로 진행한다(각 task 파일의 시작 조건). 이 문서는 구현 전 명세이고 서버를 실행해 확인한 것이 없다.

표기: **[확인]** 코드·문서로 확인, **[설계]** 이 명세가 정한 제안(security 검토에서 바뀔 수 있음), **[미확인]** 못 본 것. 결정 번호는 `decisions.md`(D-70, Q-48).

## 1. 한눈에

사용자 결정(2026-12-06 밤, `team/HANDOFF.md` "개발 단계 로컬 관리자 모드"): 수업 시연·여러 명이 쓰는 용도에서는 지금의 가입·로그인 구조를 유지한다. 개발 단계에서는 혼자 로컬에서만 쓰고 싶으므로 **로그인 없이 관리자로 동작하는 "관리자 모드"**를 추가한다. 보안 조건(master): 기본 꺼짐, 켜는 것은 서버 설정 하나(`app.dev-admin`), 루프백 바인딩·Host 허용 목록일 때만 켜짐(아니면 기동 거부), 화면에 항상 눈에 띄는 "관리자 모드(로컬)" 표시, 로그에 모드 기록, 켜져 있어도 원격 Origin·비루프백 요청은 거부, 시연 때는 꺼서 기존 로그인 흐름을 그대로 쓴다.

이 모드는 **보안 통제를 일부러 약화하는 기능**이다(로그인 없이 API 전부가 열린다). 그래서 위 조건이 모두 지켜질 때만 켜지게 만드는 것이 이 명세의 핵심이다. 로컬 데모 전용이고 공개 배포에서는 쓰지 않는다.

## 2. 지금 코드의 사실 (근거: 읽기만 함)

- 서버 이름의 `AuthFilter`는 **없다**. 인증은 `WebConfig`의 인터셉터가 한다: 쿠키 `sid`로 세션을 찾아 `USER_ATTR`에 사용자를 넣고, `PUBLIC_PATHS`(5개: `health`·`signup`·`login`·`forgot`·`logout`) 밖의 `/api/**`는 사용자가 없으면 `401 unauthorized`(기본 거부). [확인: `WebConfig.java`]
- 사용자 타입은 `HubService.User(id, email, name)`. 프로젝트·이슈 소유권은 항상 `user_id`로 확인한다. `GET /api/auth/me`는 `{ user:{id,email,name} }`. [확인]
- 바인딩: `application.properties`에 `server.address=127.0.0.1`. Host 허용 목록은 코드 상수 `localhost`·`127.0.0.1`·`[::1]`·`::1`(`ALLOWED_HOSTS`), 허용 밖은 `400 invalid_host`. 변경 요청에 `Origin`이 있으면 `http://<Host>`와 같거나 `app.cors-origins` 목록이어야 하고, 아니면 `403 forbidden_origin`. **Origin이 없는 요청과 GET은 이 검사를 통과한다.** [확인]
- `server.address`는 속성 파일 값이지만 환경변수·실행 인자로 바꿀 수 있는 일반 Spring 설정이다 → "파일에 고정돼 있으니 안전하다"고 가정하면 안 되고 기동 시 값을 검사해야 한다. [일반 지식, 이 서버에서 바꿔 시험하지 않음]
- 세션은 쿠키 의존이고 SameSite=Lax가 CSRF 1차 방어다(`server/README.md` 보안 메모). **관리자 모드는 쿠키 없이 동작하므로 이 방어가 사라진다** → 6장의 별도 요구사항이 필요하다.
- LLM 한도·제안 한도는 사용자 id 단위다(`LlmGate`). 관리자도 한 명의 사용자로 센다. [확인]

## 3. 요구사항

| 번호 | 요구사항 | 근거·비고 |
|---|---|---|
| ADM-001 | `app.dev-admin`(불리언)이 설정 키다. **기본값 `false`**. **환경변수로는 켜지지 않는다**: 설정 파일·명령 인자(`--app.dev-admin=true`)만 받는다. 기동 `WARN`에 **설정 출처**(어느 속성 소스인지)를 같이 쓴다. `src/main/resources`·`application*.properties`에 `app.dev-admin=true`가 **0건**임을 검사하는 시험을 둔다 | 사용자 결정·master 조건, security A-6 |
| ADM-002 | 꺼져 있으면 서버 동작·응답은 **이 기능이 없을 때와 완전히 같다**(`me`에 `devAdmin` 필드도 넣지 않는다 [설계]) | 기존 시험이 그대로 통과해야 함 |
| ADM-003 | 켜면 `PUBLIC_PATHS` 밖의 `/api/**`에서 유효한 세션이 없을 때 요청을 **고정 관리자 사용자**로 처리한다. 유효한 세션 쿠키가 있으면 그 실제 사용자가 우선한다 [설계, Q-48 ①] | 로그인·가입이 "그대로 동작"해야 한다는 조건 |
| ADM-004 | 관리자는 `users`의 **실제 행**이고 **고정 시스템 플래그**(`system=1` 등 별도 컬럼)를 가진다. 이메일은 가입이 불가능한 예약 형식(예 `dev-admin@localhost.invalid`). `pw_hash`는 비-BCrypt 문자열이 아니라 **버려진 무작위 비밀번호의 정상 BCrypt 해시**(로그인 시간이 정상 계정과 같아져 존재 여부가 시간차로 새지 않게). 로그인·세션 발급 경로에서 `system=1` 행은 **무조건 거부**. **가입 검증(`V.email`)은 예약 도메인(`.invalid`·`localhost`) 이메일을 거절**하되 가입 API 응답은 지금처럼 항상 202(행만 안 만듦). 기동 때 같은 이메일인데 플래그가 없는 행이 있으면 **기동 거부**(조용히 덮어쓰지 않음, 선점 방지) | security A-3. 시험에 로그인 시간차 비교 추가 |
| ADM-005 | 관리자의 데이터는 다른 사용자와 분리된다(기존 `user_id` 소유권 그대로). 첫 켜짐의 예시 프로젝트 시드는 **가입과 같은 시드 함수**를 쓰고 관리자 전용 분기를 만들지 않는다. 시드 여부 자체는 사용자 결정 대기(Q-48 ②) | security A-13 |
| ADM-006 | 켜졌을 때 `GET /api/auth/me`는 `{ user, devAdmin:true }`를 준다. 화면은 이 필드로 모드를 안다. 세션 로그인한 실제 사용자에게는 `devAdmin`을 넣지 않거나 `false`다 [설계] | 지시문 |
| ADM-007 | **기동 거부**(켜져 있을 때, 설정 문자열이 아니라 **실제 바인딩된 주소**를 본다: `WebServerInitializedEvent`의 커넥터 주소 또는 해석된 `server.address`가 `InetAddress.isLoopbackAddress()`). 거부 조건: ① 주소 없음(전체 인터페이스)·`0.0.0.0`·`::`·비루프백, `localhost`로 풀리면 모든 주소가 루프백인지 확인 ② `app.cors-origins`가 비어 있지 않음 ③ `server.forward-headers-strategy`≠`none`, `server.tomcat.remoteip.*` 설정, `ForwardedHeaderFilter` 빈 존재 ④ `server.ssl.*`·`COOKIE_SECURE=true`(외부 노출·https 가정) ⑤ 활성 프로필에 `prod`·`production`·`demo` ⑥ 커넥터가 둘 이상 ⑦ **도구 있는 개발 에이전트(실행기 A안)가 함께 켜져 있음**(스위치 이름은 **`app.llm.exec.enabled`**로 통일됨, 아래 8-1장) ⑧ 관리자 이메일 선점 행 발견(ADM-004). 이유는 한국어 로그로 | security A-2·A-5. Q-48 ③의 답 |
| ADM-008 | **관리자 신원 부여의 전제조건**(검사 실패를 "403"이 아니라 "관리자 모드가 꺼진 것처럼" 처리 → 보호 경로는 기존 `401 unauthorized`, `me`도 401, 모드 전용 거부 코드는 만들지 않는다): ① 원격 주소가 루프백 — **`InetAddress.getByName(addr).isLoopbackAddress()`만** 사용(`0:0:0:0:0:0:0:1`·`::ffff:127.0.0.1`·`127.0.0.2`·범위 ID 변형 시험), 파싱 실패는 거부 ② `Host`가 허용 목록 안(기존 `400 invalid_host`) ③ `Origin`이 있으면 같은 출처(메서드 무관) ④ `Sec-Fetch-Site`가 있으면 **`same-origin` 또는 `none`만**(`same-site`도 거부) ⑤ **프록시·터널 흔적 헤더가 하나도 없음**: `X-Forwarded-For/Host/Proto/Port`, `Forwarded`, `X-Real-IP`, `Via`, `CF-Connecting-IP`, `True-Client-IP`, `X-Original-Forwarded-For`, `ngrok-*` ⑥ **변경 요청에 사용자 지정 헤더 `X-Hub-Client: web`(고정 값)**이 있음(교차 출처는 preflight에서 막힘, 로컬 프로세스는 흉내 낼 수 있어 완전하지 않음). 단 `Origin`이 있고 다른 출처인 **변경 요청**은 지금처럼 `403 forbidden_origin`(기존 동작). 판정에 `X-Forwarded-*` 값을 쓰지 않는다(있으면 거부할 뿐). 운영 코드에 원격 주소를 바꾸는 속성·헤더를 만들지 않는다(시험은 하네스에서 주입) | security A-1·A-2·A-4·A-7·A-8·A-11. 지시문(T-16)과 달리 거부 응답 코드를 바꿨다 |
| ADM-009 | 로그인·가입·비밀번호 찾기·로그아웃 API는 켜져 있어도 **지금과 똑같이** 동작한다(이 경로들은 관리자 전제조건과 무관하다). 로그아웃은 실제 세션만 지우고, 그 뒤 요청은 다시 관리자로 처리된다(관리자 모드에서는 "로그아웃해도 관리자로 남는다") [설계] | 지시문 |
| ADM-010 | **로그**: ① 기동 `WARN` 한 줄(모드 켜짐·실제 바인딩 주소·설정 출처) ② 관리자로 처리한 요청: 고정 표식 `devAdmin`만(이메일·본문 없음), **경로만(쿼리 제외)** ③ 거부 사유는 코드(`remote`·`proxy_header`·`origin`·`fetch_site`·`client_header`)로만 남기고, 로그에 쓰는 `Host`·`Origin`·헤더 값은 **줄바꿈 제거·80자 절단**(로그 인젝션) ④ 같은 사유가 반복되면(LAN 스캔) N회당 1줄 또는 분당 상한(로그 폭주 방지) | security A-9 |
| ADM-011 | 켜진 동안 `app.llm.enabled`가 따로 꺼져 있으면 그대로 꺼져 있다. 이 모드가 챗봇을 켜지는 않는다. 켜져 있어도 LLM 한도(사용자·전역·선제 차단)는 관리자 사용자에게 똑같이 적용된다 | D-62 임계값 유지, `security/enable-llm-checklist.md` |
| ADM-012 | **챗봇과 같이 켜면 기동 거부**(D-77, 2026-12-11 구현, ADM-007 ⑦과 같은 방식으로 이유를 모아 한 번에 거부): `app.dev-admin=true`이고 `app.llm.enabled=true`이면 거부. 예외는 시험용 가짜 CLI뿐이며 넷이 모두 참일 때만 통과한다: `app.llm.allow-test-cli=true`, `app.llm.cli-name`=`java.exe`, `app.llm.cli-path` 파일 이름=`java.exe`, `app.llm.cli-prefix-args`를 `\|`로 나눈 마지막 칸=`com.projecthub.llm.StubClaude`(`DevAdmin.isStubCli`). 예외로 통과하면 WARN 한 줄("가짜 CLI(StubClaude)라 허용해요"). `allow-test-cli`만으로는 예외가 아니다(진짜 `claude.exe`도 돌릴 수 있어서). 오류 문구에는 설정 값(경로·이메일)을 넣지 않는다. 기동 때 `LlmStartup`(빈 생성)이 `DevAdmin`(웹서버 기동 뒤)보다 먼저 돌아 CLI 설정이 틀리면 그 사유가 먼저 나온다 | D-77, security N-6. 시험 `DevAdminStartupTest` F-4(a~e), qa `dev-admin.mjs` ADM28a·b, `dev-admin-ui`(스텁 예외 통과) |
| ADM-012 | **화면**: `me.devAdmin===true`면 로그인 화면을 건너뛰고 앱 안으로 들어간다. 모든 화면 상단에 **상시 배너 "관리자 모드(로컬)"**(닫기 불가, 눈에 띄는 색, 스크린리더가 읽는 텍스트)를 보인다. 모드가 꺼져 있으면(`devAdmin` 없음) 기존 흐름이 그대로다. 배너 스타일은 designer 시안이 있으면 따르고 없으면 기존 배너 스타일 | 지시문·master 조건 |
| ADM-013 | **끄는 절차**(수업 시연 전): 설정을 `false`(또는 키 제거)로 하고 재시작 → ① 쿠키 없이 `GET /api/auth/me`가 401 ② 화면에 로그인 화면, 배너 없음 ③ 기동 로그에 켜짐 줄 없음 ④ **영구 환경변수 점검**: `Get-ChildItem Env:`와 `[Environment]::GetEnvironmentVariable('APP_DEV_ADMIN','User')`(및 Machine)에 값이 없음 — `setx`·시스템 환경변수로 켜지 않는다는 규칙(ADM-001)의 확인. 관리자 계정·데이터는 DB에 남지만 로그인할 수 없고 다른 사용자에게 안 보인다. 시연 DB를 따로 쓰려면 `DB_FILE` | security A-6, 지시문 |
| ADM-014 | 켜는 방법·위험·끄는 절차를 `server/README.md`와 `user-guide.md`에 쓴다(backend·docs-pm, 구현 뒤) | 문서 정합 |
| ADM-015 | **켜기 전 사용자 확인 조건 R-1~R-5, R-10, R-11**(security/review-dev-admin-mode.md §3)를 `server/README.md`·`user-guide.md`에 그대로 적는다: 이 PC를 나만 쓴다·화면 잠금, 실제 루프백 바인딩, 영구 환경변수 없음, 프록시·터널(nginx·Caddy·ngrok·cloudflared·VS Code 포트 전달·dev tunnels) 없음, `netsh interface portproxy show all`·WSL2·Docker 포트 게시 없음, 시연 전 끄기 확인, 챗봇·개발 에이전트는 각자의 체크리스트를 따름 | security §3 |
| ADM-016 | 화면은 **서버가 준 `me.devAdmin`에서만** 배너·모드를 정한다(로컬 스토리지·쿼리·이전 응답 캐시 금지). 모드가 꺼진 서버로 바뀐 뒤 새로고침하면 401 → 로그인 화면, 이전 `devAdmin` 상태를 남기지 않는다(기존 `epoch`·`reset` 경로). 화면은 모든 `/api/**` 변경 요청에 `X-Hub-Client: web`을 붙인다(ADM-008 ⑥) | security A-10·A-2 |
| ADM-017 | 부작용 있는 GET 엔드포인트를 추가하지 않는다(현재 GET은 조회뿐, 뉴스 새로고침은 POST). 규칙을 `server/README.md`에 적는다 | security A-7 |

요구사항은 **17건**(ADM-001~ADM-017)이다(T-16 초판 14건 + security 검토로 3건 추가, 8건은 내용이 바뀜).

## 4. 동작 흐름 [설계]

1. 기동: 설정 읽기 → `app.dev-admin=true`면 ADM-007 점검(실제 바인딩 주소·`cors-origins`·forwarded/ssl/프로필/커넥터·실행기 A안·선점 행) → 실패하면 종료, 통과하면 `system` 플래그 관리자 행을 없으면 만들고 `WARN` 로그(출처 포함).
2. 요청: 필터(보안 헤더 → Host → CORS → 본문 제한)는 그대로. 인터셉터에서 Origin 검사 → 쿠키 세션 조회 → **세션이 있으면 그 사용자, 없고 모드가 켜져 있고 ADM-008 ①~⑥ 전제조건이 모두 맞으면 관리자** → 그 밖에는 사용자 없음 → `PUBLIC_PATHS` 밖이면 기존 401(전제조건 실패도 같은 401).
3. 화면: 시작할 때 `GET /api/auth/me` → `devAdmin:true`면 앱 진입 + 배너, 401이면 기존 로그인 화면.

## 5. 수용 기준·시험 항목

backend 시험(스텁·임시 포트, 기존 `ApiTest` 방식 [확인: 시험 파일 구조만 봄]). 단언을 줄이지 않는다.

| # | 항목 | 기대 |
|---|---|---|
| T-ADM-01 | 기본 설정에서 쿠키 없이 `GET /api/projects` | 401, `me`에 `devAdmin` 없음(ADM-002) |
| T-ADM-02 | 켜고 쿠키 없이 `GET /api/auth/me` | 200 `{user, devAdmin:true}` |
| T-ADM-03 | 켜고 프로젝트 만들기·이슈 CRUD | 성공, 관리자 소유 |
| T-ADM-04 | 켜고 가입→로그인한 사용자 A로 요청 | A의 데이터만 보임(관리자 데이터 아님), `devAdmin` 없음/false |
| T-ADM-05 | 관리자 이메일·임의 비밀번호로 `POST /api/auth/login` | 401 `invalid_credentials` (ADM-004) |
| T-ADM-06 | 관리자 이메일로 `POST /api/auth/signup` | 202, 관리자 계정에 영향 없음(기존 이메일 경로) |
| T-ADM-07 | 켜고 `server.address`를 환경변수·명령 인자·`SPRING_APPLICATION_JSON` 등 **여러 경로**로 `0.0.0.0`·비루프백으로 덮어 기동 | 모두 컨텍스트 로딩 실패, 이유 메시지(실제 바인딩 주소로 판정) |
| T-ADM-08 | 켜고 `app.cors-origins`가 비어 있지 않음 | 기동 실패 |
| T-ADM-09 | 켜고 `Host: evil.example` | 400 `invalid_host` |
| T-ADM-10 | 켜고 `Origin: http://evil.example`로 GET·POST | POST 403 `forbidden_origin`(기존), GET은 관리자 인정 안 됨(401) (ADM-008 ③) |
| T-ADM-11 | 켜고 `Origin: null`·`Sec-Fetch-Site: cross-site` | 변경은 403, 조회는 관리자 인정 안 됨 |
| T-ADM-12 | 켜고 원격 주소가 루프백이 아닌 요청(시험 하네스에서 주소 주입) | 관리자 인정 안 됨(401, ADM-008) |
| T-ADM-13 | 켜고 로그아웃 후 `me` | 다시 관리자(ADM-009) |
| T-ADM-14 | 켠 기동 로그에 WARN 한 줄, 끈 기동 로그에는 없음 | ADM-010·013 |
| T-ADM-15 | 켜고 `app.llm.enabled=false`에서 `GET /api/chat/status` | `available:false` 그대로(ADM-011) |
| T-ADM-16 | 기존 시험 전체(꺼진 상태) | 통과 수 불변(작성 시점 99개·2 skipped. 이후 backend 보고 기준 134개 → 141개 중 139 통과·실패 0, 직접 확인 안 함) |
| T-ADM-17 | 프록시 흔적 헤더 8종(각각 하나만 넣어서) | 관리자로 처리 안 됨(보호 경로 401) |
| T-ADM-18 | 루프백 변형 6종(`::1`·`0:0:0:0:0:0:0:1`·`::ffff:127.0.0.1`·`127.0.0.2`·`::1%1` + 비루프백 `192.168.x.x`) | 앞 5개 통과, 비루프백·파싱 실패 거부 |
| T-ADM-19 | 관리자 이메일을 미리 가입해 둔 DB로 켜서 기동 | 기동 거부(선점, ADM-004·007 ⑧) |
| T-ADM-20 | 예약 이메일(`.invalid`·`localhost`)로 가입 | 202, 행 안 생김 |
| T-ADM-21 | 관리자 로그인 시도: 시간이 존재하지 않는 이메일·정상 계정과 같은 수준 | 401, 시간차 임계 이내 |
| T-ADM-22 | 변경 요청에 `X-Hub-Client` 없음 / 있음 | 없음 → 관리자 인정 안 됨(401), 있음 → 처리 |
| T-ADM-23 | `Sec-Fetch-Site: same-site` | 관리자 인정 안 됨 |
| T-ADM-24 | 켠 상태 + 실행기 A안 스위치 켬 / forward-headers-strategy 설정 / `server.ssl`·`prod` 프로필 / 커넥터 2개 | 각각 기동 거부 |
| T-ADM-25 | 메인·시험 리소스에서 `app.dev-admin=true` 문자열 검색 | 0건(ADM-001) |
| T-ADM-26 | 거부 로그의 `Host`·`Origin`에 줄바꿈·긴 문자열 | 줄바꿈 없음·80자 이하, 반복 시 한 줄로 축약 |

frontend·qa(화면 검증은 구현 뒤): 켜면 로그인 화면이 한 번도 안 보이고 배너가 모든 화면에 있고 닫을 수 없다, 끄면 배너 없음·로그인 화면 [검증 방법은 구현 뒤 qa가 정함].

## 6. 위험과 한계

| # | 위험 | 대응 / 남는 것 |
|---|---|---|
| 1 | 켜 둔 채 외부 노출(바인딩 변경·역방향 프록시·터널·포트 포워딩) → 누구나 관리자 | **프록시·터널은 기본 설정 그대로 `Host: 127.0.0.1`과 루프백 주소로 보이게 만들어 통과하므로(security A-1 높음) 흔적 헤더 거부(ADM-008 ⑤)와 forwarded 설정 기동 거부(ADM-007 ③)로 막는다.** 못 막는 것: **헤더를 안 붙이는 순수 TCP 전달**(`netsh interface portproxy`·`ssh -R/-L`·WSL2·Docker 게시 포트) — 이때 LAN의 공격자가 `Host: localhost`를 직접 쓰면 통과한다. 사용자 점검(ADM-015)에 의존 |
| 2 | 사용자가 방문한 다른 웹페이지가 로컬 서버로 요청(CSRF·DNS 재바인딩) — 쿠키가 없어 SameSite 방어가 없음 | ADM-008 ③④(Origin·`Sec-Fetch-Site`), Host 허용 목록(재바인딩은 Host가 달라 400). `Origin`·`Sec-Fetch-Site`가 모두 없는 비브라우저 클라이언트는 막지 못한다 |
| 3 | 같은 PC의 다른 프로세스·**다른 Windows 계정**이 호출 | **못 막는다. 수용(사용자 결정 D-70 범위, 조건부)**: 켜기 전 필수 R-1 "이 PC를 나만 쓴다·화면 잠금·시연 PC에서는 켜지 않음". `X-Hub-Client` 헤더(ADM-008 ⑥)가 한 겹 더하나 비브라우저가 흉내 낼 수 있다 |
| 4 | 수업 시연 때 끄는 것을 잊음 | 끄는 절차(ADM-013) + 화면 상시 배너로 눈에 띄게. 자동으로 꺼 주는 장치는 없다 |
| 5 | 관리자 컨텍스트로 LLM 호출 → 구독 사용량·이메일·PC 사용자명 노출 | ADM-011: 챗봇 켜기·한도는 별개, `enable-llm-checklist.md` 그대로 |
| 6 | 모드를 켜면 `/api/**` 보호가 사라지는 정도가 크다(보안 통제 약화) | 사용자가 결정했고(D-70) 조건을 위 요구사항으로 고정. security T-17이 이 표를 다시 검토한다 |
| 7 | 관리자 계정이 DB에 남음 | 로그인 불가(ADM-004), 다른 사용자에게 안 보임. 완전 삭제 절차는 이 명세에 없다 [미확인] |
| 8 | **사람 승인 게이트 무력화**: 로그인이 없으면 `curl`·다른 앱이 제안 만들기·설계 승인·실행기 시작을 연속 호출할 수 있다. 권한 상승은 아니다(관리자는 평범한 사용자 행) | 도구 있는 실행기(A안)와 동시 기동 거부(ADM-007 ⑦), 변경 요청 사용자 지정 헤더(ADM-008 ⑥). C안 실행기·챗봇·제안은 허용하되 관리자 모드가 꺼져 있을 것을 권장(실행기 켜기 체크리스트에 명시). security A-2 |

## 7. Q-48 정리 (security 권고안, 사용자 결정 목록)

security 검토(A-13)가 답한 것은 이 명세에 반영했다. **사용자 결정으로 남기는 것**은 ①②뿐이다(나머지는 보안 판단이라 권고를 따른다).

| 항목 | 권고(이 명세의 현재 값) | 상태 |
|---|---|---|
| ① 세션이 있으면 실제 사용자 우선 | 우선(ADM-003) | 사용자 확인 대기 |
| ② 관리자에게 예시 프로젝트 시드 | 가입과 같은 시드 함수를 쓰되 시드 여부는 사용자 결정(ADM-005) | **사용자 결정 대기** |
| ③ 기동 거부 조건 목록 | ADM-007 ①~⑧ | 반영됨 |
| ④ 꺼짐일 때 `me`의 `devAdmin` | 필드 없음(꺼진 서버와 응답 동일, ADM-002) | 반영됨 |
| ⑤ 로그 표식·거부 코드 | 모드 전용 거부 코드를 만들지 않음, 로그 표식은 ADM-010 | 반영됨 |
| ⑥ 환경변수 | 받지 않음(ADM-001) | 반영됨 |
| ⑦ `Sec-Fetch-Site` 호환성 | `same-origin`·`none`만 인정(ADM-008 ④). 같은 출처 `fetch`는 `same-origin`, 직접 입력·`curl`은 `none`/없음이라 정상 사용은 안 막힘(브라우저 규격 지식, 실행 전 미확인) | 구현 뒤 확인 |

켜기 전 필수 조건 11개(R-1~R-11)는 `security/review-dev-admin-mode.md` §3에 있다. 사용자가 확인할 것(R-1~R-5·R-10·R-11)은 ADM-015로, 구현 조건(R-6~R-9)은 8장 요청으로 옮겼다.
## 8. 역할별로 넘길 일

| 역할 | 요청 |
|---|---|
| security(T-17) | **검토 완료**(`security/review-dev-admin-mode.md`). 구현 뒤 코드 점검(별도 task 없음) |
| backend(T-16, 검토 완료) | ADM-001~011·017 구현과 5장 시험 T-ADM-01~26, **8-1장의 초판 대비 변경 12건 반영**. 기존 시험은 그대로. `server/README.md`에 켜기·끄기·위험·R 조건 서술(ADM-014·015) |
| frontend(T-16, backend 뒤) | ADM-012·016: `me.devAdmin` 분기, 로그인 화면 건너뜀, 상시 배너(닫기 불가), 모든 변경 요청에 `X-Hub-Client: web`, 모드 꺼짐 뒤 새로고침 시험 |
| designer | 배너 시안(task 없음, 필요하면 master가 지시. 없으면 기존 배너 스타일) |
| qa | 구현 뒤 화면·계약 검증(task 없음) |
| docs-pm | 구현이 올라오면 `user-guide.md`·`api-reference.md`(`me` 응답)·이 명세 상태 갱신 |

### 8-1. backend가 구현할 때 이 명세의 **초판(T-16)과 다르게 해야 하는 곳** (security 검토 반영)

지시문·초판을 읽고 구현을 시작했다면 아래를 바꿔야 한다.

| # | 초판 | 개정 |
|---|---|---|
| 1 | 관리자 `pw_hash`는 비-BCrypt 값 | **정상 BCrypt 해시(버려진 무작위 비밀번호)** + `system` 플래그, 로그인 경로에서 플래그 행 거부 (ADM-004) |
| 2 | 관리자 행을 이메일로 없으면 만든다 | 같은 이메일의 **플래그 없는 행이 있으면 기동 거부**, 가입은 예약 도메인 이메일에 행을 안 만든다 |
| 3 | 비루프백 요청은 `403 forbidden_remote` | 모드 전용 코드 **삭제**. 전제조건 실패는 기존 `401`(꺼진 것처럼) |
| 4 | Origin 불일치 GET도 403 | **GET은 관리자 인정 안 됨(401)**, 변경 요청의 다른 출처만 기존 `403 forbidden_origin` |
| 5 | `Sec-Fetch-Site`가 `cross-site`면 거부 | `same-origin`·`none` 외에는 모두 거부(`same-site` 포함) |
| 6 | 기동 점검 = `server.address` 문자열·`cors-origins` | **실제 바인딩 주소** + forwarded·remoteip·ssl·`COOKIE_SECURE`·프로필·커넥터 수·실행기 A안·선점 행 |
| 7 | 환경변수도 받을지 backend가 정함 | **환경변수로는 켜지 않는다** |
| 8 | 프록시 흔적 검사 없음 | 헤더 목록 하나라도 있으면 인정 안 함 (ADM-008 ⑤) |
| 9 | 사용자 지정 헤더 없음 | 변경 요청에 `X-Hub-Client: web` 필수(frontend도 붙임) |
| 10 | 시험 T-ADM-01~16 | + T-ADM-17~26. 시험용 `true`는 클래스별 `@TestPropertySource`로만(공유 리소스 금지), qa·`start-server.ps1`은 켜지 않음 |
| 11 | 시드: 관리자 전용 경로 가능 | 가입과 같은 시드 함수만 |
| 12 | 로그: 경로·표식 | 쿼리 제외, 값 줄바꿈 제거·80자, 반복 축약 |

**실행기 스위치 이름은 `app.llm.exec.enabled`로 통일됐다**(기본 꺼짐, `app.llm.enabled`와 별개 — security K-8 반영, `agent/executor-design.md`·`security/threat-model-executor.md`에서 이 이름을 grep으로 확인). 관리자 모드의 기동 거부(ADM-007 ⑦)는 이 스위치와 A안 설정이 함께 켜진 경우를 본다.

## 9. 확인 못 한 것

- 서버를 실행하거나 시험을 돌리지 않았다. 기동 거부를 어떤 Spring 방식으로 구현할지, `getRemoteAddr`이 실제로 어떤 값을 주는지(IPv6 루프백 `0:0:0:0:0:0:0:1` 표기 포함)는 확인하지 않았다.
- `ApiTest`가 `me` 응답 전체를 비교하는지는 읽지 않았다(ADM-002의 근거는 설계 판단).
- 이 개정은 security 검토 문서를 읽고 옮긴 것이다. 프록시별 기본 헤더(nginx·Caddy·ngrok 등)와 `BCryptPasswordEncoder` 형식 불량 처리는 security도 이 PC에서 확인하지 못했다(일반 지식).
- 지시문이 언급한 `AuthFilter`는 코드에 없어 인터셉터(`WebConfig`)로 대신 읽었다.
- 사용자의 원문 결정은 HANDOFF에 적힌 문장만 확인했다.
