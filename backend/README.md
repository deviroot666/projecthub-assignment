# Project Hub API 서버 (Spring Boot)

## 채팅(LLM 프록시) API 요약 (frontend 연결용) — 기본 꺼짐

> **지금은 꺼져 있다(`app.llm.enabled=false`).** 켜려면 사용자 결정이 먼저 필요하다(구독 사용량 소모, 계정 이메일·PC 경로 노출 수용, 한도 임계값). 꺼진 동안 `GET /api/chat/status`는 `200 {available:false}`, `POST …/chat`은 `503 llm_unavailable`이다. 화면은 `available:false`면 입력창을 비활성화하면 된다. 이 서버는 `claude`를 실행하는 코드만 갖고 있고, **시험은 모두 가짜 claude 스텁으로 했다(실제 호출 0회).**

**`GET /api/chat/status`** 🔒 → `200 { available, mode:["planner","camp-safety"], queue, limits:{messageMax:2000, historyMax:10, perDay}, notice }`. 모델을 부르지 않는다.

**`POST /api/projects/:pid/chat`** 🔒 (Content-Type: application/json, 본문 64KB 이하)
```json
{ "mode":"planner", "message":"…(1~2000자)", "history":[{"role":"agent","text":"…"},{"role":"user","text":"…"}], "assessment":null }
```
- `mode` 기본 `planner`. `camp-safety`는 `assessment: { rules_version:"v0.2", checked:["river","rain","kids"] }`가 필수이고 **서버가 `checked`로 점수·등급을 다시 계산**한다(화면이 보낸 `score`·`final_grade`는 무시). `planner`에 `assessment`를 보내면 400.
- `history`는 최대 10개, 각 `role`은 `user`|`agent`만(아니면 400), `text` 1~2000자. 모르는 필드는 모두 400. 프로젝트 컨텍스트는 요청에 없다(서버가 DB에서 읽는다). 남의/없는 프로젝트는 404.
- **스트리밍**: `Accept: text/event-stream` → `200 text/event-stream; charset=utf-8` (`Cache-Control: no-store`). 화면은 `fetch`+`ReadableStream`으로 읽는다(`EventSource`는 POST·쿠키 때문에 못 씀). 이벤트(`event:` 줄 + `data:` 한 줄 JSON + 빈 줄), 순서 `queued`(선택) → `meta` → `delta`* → `done` | `error`:
  - `queued {position}`: 대기 순번(1부터). 대기가 끝나면 `meta`.
  - `meta {requestId, mode}`: 처리 시작.
  - `delta {text}`: **미검증 임시 텍스트**(이어 붙이기). 판정·URL·footer는 없다.
  - `done {text, footer, truncated, suspected, emergency, refusal}`: **`text`가 정본**(델타 합과 다르면 `text`로 교체). `footer`는 `camp-safety`일 때만 서버가 붙인 확정 3줄 문자열(줄바꿈 구분, 모델 출력과 무관). `emergency`=응급 한 줄(공백 정규화 후 일치)일 때 true, `refusal`=첫 줄이 정확히 `[거절]`이면 그 줄을 지우고 true, `planner`는 `null`. `truncated`는 1500자에서 잘렸다는 뜻.
  - `error {error:{code,message,details?}}`: 스트림 도중 오류. HTTP는 이미 200이니 이 이벤트로 판단. 이미 받은 델타는 남기고 "(응답이 중간에 끊겼어요)" 표시.
  - 15초마다 `: ping` 주석 줄.
- **JSON 폴백**: `Accept: application/json`(또는 생략) → 끝까지 기다렸다가 `200 { message:{ role:"agent", text, footer, truncated, emergency, refusal } }`.
- **스트림 시작 전 오류**(일반 JSON `{error:{code,message,details?}}`, 문구는 한국어 일반문): 400 `validation_error`(details.field) · 401 · 404 `not_found` · 429 `rate_limited`(+`Retry-After`, details `{scope:"user"|"global", retryAfterSec}`) · 503 `llm_busy`(대기열 가득, +`Retry-After`) · 503 `llm_unavailable`(꺼짐·CLI 문제·격리 검사 실패) · 503 `llm_quota_exhausted`(구독 한도 소진·선제 차단, +`Retry-After`). 스트림 중에는 `llm_timeout`(504 상당)·`llm_bad_output`(502 상당)·`internal_error`도 `error` 이벤트로 온다.
- 화면을 끊으면(`AbortController.abort()`) 서버가 claude 프로세스를 종료한다. 별도 취소 API는 없다. 사용자당 동시 1건이라 더블클릭·재전송은 429.
- 응답 텍스트는 **평문으로만 그린다**(마크다운·HTML 렌더링 금지). 서버가 이메일·`C:\Users\…` 경로를 마스킹하고, `<script>`·마크다운 이미지·입력에 없던 URL을 지운다.

**서버 제한(기본값, `app.llm.*`)**: 전역 동시 실행 2·대기열 5(대기 20초), 사용자 동시 1·10분 10회·하루 60회, 서버 전체 하루 100회(최대 300), 첫 출력 30초·전체 90초, 한도 사용률 선제 차단 5시간 0.70·7일 0.75.

**뉴스 분류 규칙**은 이제 V2(`src/main/resources/news-rules.json`)다. 응답 모양은 그대로이고, 한 기사에 키워드가 여럿 붙을 수 있으며 `cat`은 점수가 가장 높은 키워드의 분류다(규칙 파일만 바꾸면 V3로 교체된다).

## 화면(frontend) 연결 요약

**접속**: 서버를 띄우고 `http://127.0.0.1:3001/` 로 화면을 연다(서버가 index.html을 `/`로 내려준다). 같은 출처라 `fetch('/api/...', { credentials: 'same-origin' })`만 쓰면 되고 CORS 설정이 필요 없다. `file://`로 열면 쿠키가 안 붙는다. 다른 포트의 dev 서버를 쓰려면 서버를 `CORS_ORIGINS=http://127.0.0.1:5173` 처럼 띄우고 `credentials: 'include'`. Host는 `localhost`/`127.0.0.1`만 받는다(다른 이름은 400 `invalid_host`).

**인증 흐름** (쿠키 `sid`, HttpOnly·SameSite=Lax, 7일 — JS로 못 읽는다):
1. 앱 시작 시 `GET /api/auth/me` → 200이면 로그인 상태, 401이면 로그인 화면.
2. 가입: `POST /api/auth/signup` → **항상 202**(새 이메일이든 이미 있는 이메일이든 같은 응답, 쿠키 없음). 성공 후 화면이 이어서 `POST /api/auth/login`을 부른다. 이미 가입된 이메일이어도 같은 문구가 나오므로 "가입 요청을 받았어요, 로그인해 주세요"로 보여 주고, 로그인이 401이면 "이메일 또는 비밀번호가 맞지 않아요"를 그대로 보여 주면 된다.
3. 로그인 `POST /api/auth/login` → 200 `{ user }` + 쿠키. 실패는 401 `invalid_credentials`(계정이 없어도 같음), 5회 실패하면 429 + `Retry-After`(초).
4. 로그아웃 `POST /api/auth/logout` → 200. 이후 `me`는 401. 다른 API가 401이면 세션이 끝난 것이니 로그인 화면으로 보낸다.
5. 비밀번호 찾기 `POST /api/auth/forgot` → 항상 200과 같은 문구(메일은 실제로 안 간다).

**프로젝트 id 매핑 제안**: 서버의 프로젝트 id는 **숫자**(1, 2, …)이고 계정마다 다르다. 화면 목업의 `'p2'`(CAMP)는 서버에서 `key: "PRJ"`인 프로젝트다. 제안:
- 로그인 직후 `GET /api/projects`로 목록을 받아 `currentId`에 서버 숫자 id를 그대로 쓴다. 가입 직후 첫 프로젝트(`key === 'PRJ'`)가 CAMP + 이슈 11건이다.
- 화면 코드의 `CAMP.id === 'p2'` 비교는 `project.key === 'PRJ'`로 바꾸고, 새 프로젝트는 `POST /api/projects`(`key`는 대문자·숫자 2~5자)로 만든다.
- 화면의 `CAMP` 객체에서 id·key·name·short를 뺀 나머지(goals, requirements, arch, docs …)는 `project.profile` 안에 그대로 들어 있다. 이슈는 `GET /api/projects/:pid/issues`이고 필드명(`id`('PRJ-3'), `title`, `type`, `status`, `priority`, `assignee`, `sprint`, `desc`)이 목업과 같다. 상태 이동은 `POST .../issues/PRJ-3/move` `{ "status": "doing" }`.

**오류 응답 형식** (모든 실패 공통): `{ "error": { "code": "validation_error", "message": "한국어 안내", "details": { "field": "title" } } }` — `details`는 없을 수도 있다. 화면은 `message`를 그대로 보여 줘도 되고, 분기는 HTTP 상태와 `code`로 한다. 코드표는 아래 "응답 규칙". 성공 응답은 `{ user }`, `{ project }`, `{ projects }`, `{ issue }`, `{ issues }`, `{ ok: true }` 같은 객체다.

**화면이 지킬 것**: 서버는 title·desc·profile을 이스케이프 없이 저장·반환한다. 화면은 React 텍스트로만 렌더링하고(`dangerouslySetInnerHTML` 금지), 링크는 `safeUrl`을 통과시킨다. JSON 요청에는 `Content-Type: application/json`이 필요하고 본문은 64KB 이하.

## 뉴스 API 요약 (frontend 연결용)

언론사 RSS 8곳(연합 2, 경향, 한겨레, 동아, 매경, SBS, 뉴시스)을 서버가 15분(뉴시스 30분)마다 모아 규칙으로 분류한다. **LLM은 쓰지 않는다.** 기사 본문은 저장하지 않고 제목·원문 링크·140자 이하 요약만 저장한다. 화면은 로그인한 뒤 `GET /api/news`만 부르면 된다(둘 다 로그인 필요, 아니면 401).

`GET /api/news?date=2026-12-06&days=1&cat=&keyword=&limit=30` — 모두 선택. `date` 기본은 오늘(KST), `days`는 date부터 거슬러 올라가는 일수(1~3, 기본 1), `limit` 1~100(기본 30), `cat`은 `날씨·재난|사고|경제·산업|정치|사회|기타`, `keyword`는 `겨울 폭우|캠핑 안전|시공 품질·산업재해|대중교통 운행|북중 관계`. 값이 틀리면 400 `validation_error`.

```json
{
  "date": "2026-12-06",
  "updatedAt": "2026-12-06T16:11:50+09:00",
  "items": [
    { "id": "n3f9a1c2d4e5", "cat": "날씨·재난", "title": "…", "sum": "…", "url": "https://…", "src": "연합뉴스",
      "publishedAt": "2026-12-06T15:30:21+09:00", "keywords": ["겨울 폭우"], "alsoIn": ["경향신문"] }
  ],
  "keywords": [ { "k": "겨울 폭우", "n": 5 }, { "k": "캠핑 안전", "n": 0 } ],
  "sources": [ { "id": "yna-all", "name": "연합뉴스", "ok": true, "lastOkAt": "…", "stale": false, "failCount": 0, "lastError": null } ]
}
```
- 화면의 기존 `NEWS`와 같은 이름·형식: `id`(문자열 `n…`), `cat`, `title`, `sum`(없으면 `""`), `url`(항목마다 실제 원문 링크 → `NEWS_HUB` 불필요), `src`. 추가 필드는 `publishedAt`(KST ISO), `keywords`, `alsoIn`(같은 사건을 보도한 다른 언론사, 대표 기사는 가장 먼저 발행된 것).
- `cat`에 **`사회`·`기타`가 새로 생겼다.** 화면의 `CAT_TONE`에 두 값이 없으면 색이 비므로 추가해야 한다(기본값 처리 권장).
- `keywords`는 `[{k, n}]`이고 5개가 항상 모두 온다(0건 포함). 화면의 `KEYWORDS`(`[이름, 건수]`)로 쓰려면 `.map(x => [x.k, x.n])`. 건수는 `cat`·`keyword` 필터와 무관하게 같은 날짜 범위의 대표 기사 기준이다. **캠핑 안전은 RSS 특성상 0건인 날이 많다**(정상).
- `updatedAt`은 소스 중 마지막 성공 시각(아직 한 번도 성공 못 했으면 `null`, 이때 `items`는 빈 배열). `sources[].stale`은 마지막 성공이 1시간 넘었거나 없을 때 `true` → 화면은 "갱신 지연" 표시에 쓴다. `lastError`는 `http_503`, `timeout`, `parse_error`, `blocked_host` 같은 짧은 코드다.
- 서버를 켜면 약 10초 뒤 첫 수집이 돈다. 그 전·수집 실패 중에는 `items`가 비어 있을 수 있으니 빈 상태 화면을 둘 것.
- `POST /api/news/refresh`(본문 없음): 로그인한 누구나 부를 수 있고 **서버 전체에서 5분에 한 번만** 시작된다. 성공은 202 `{ok:true,message}`이고 수집은 백그라운드에서 돈다(완료 여부는 `GET /api/news`의 `sources`로 확인). 5분 안에 다시 부르면 429 + `Retry-After`(초), 수집 중이면 409 `refresh_running`.
- 이용 조건: SBS·노컷은 개인·비상업 사용만 허용하고 나머지 언론사 약관은 못 읽었다. 학습·개인 데모 용도로만 쓰고, 공개·상업 서비스로 바꾸면 언론사별 허락이 필요하다(`research/news-pipeline.md` §0).

---

로컬 데모용 백엔드. **Java 21 + Spring Boot 4.2 + Gradle**, Spring Web + JDBC, DB는 **MariaDB**(`h2` 프로필로 H2 파일 모드도 가능). 메일 발송·외부 연동 없음.
**127.0.0.1에만 바인딩**한다 (`application.properties`에 고정).

> **상태: 빌드·테스트(25개 통과)와 실제 서버 curl 검증 완료** (2026-12-06, JDK 21.0.13 / Gradle 9.9.3 래퍼(SHA-256 고정) / Spring Boot 4.2.0).
> 같은 API를 Node로 먼저 만든 초안이 `../server-node-draft/`에 있다(설계 참고용).

## 실행

필요: JDK 21 (Gradle은 래퍼가 받아온다). 셸 PATH에 java가 없으면 `JAVA_HOME`을 지정한다.

화면은 먼저 빌드한다(서버가 `frontend/dist`를 내려준다): `cd frontend; npm ci; npm run build`.

```powershell
$env:JAVA_HOME = 'C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot'
cd backend   # (저장소 맨 위에서)
.\gradlew.bat test        # 테스트 227개: 225 통과·2 skipped(node 필요)·실패 0
.\gradlew.bat bootRun     # http://127.0.0.1:3001  (화면 frontend/dist 를 / 와 /assets/** 로 내려준다)
```

| 환경변수 | 기본값 | 뜻 |
|---|---|---|
| `PORT` | 3001 | 포트 |
| `DB_HOST`·`DB_PORT`·`DB_NAME` | 127.0.0.1·3306·projecthub | MariaDB 주소 |
| `DB_USER` | projecthub | MariaDB 사용자 |
| `DB_PASSWORD` | (기본값 없음) | MariaDB 비밀번호. 파일에 쓰지 않고 환경 변수로만 준다(`h2` 프로필이면 필요 없음) |
| `DB_FILE` | `./data/apphub` | `h2` 프로필에서만: H2 파일 경로(확장자 `.mv.db`가 붙음). `data/`는 .gitignore |
| `INDEX_FILE` | `../frontend/dist/index.html` | `/`로 내려줄 화면 파일 (backend 폴더에서 실행한다고 가정) |
| `NEWS_SCHEDULER` | true | `false`면 자동 수집을 끈다(수동 새로고침은 가능) |
| `CORS_ORIGINS` | (없음) | 쿠키 포함 CORS를 허용할 출처, 쉼표 구분. 기본은 같은 출처만 |
| `COOKIE_SECURE` | false | `true`면 쿠키에 Secure (HTTPS 뒤에서만) |

화면은 `http://127.0.0.1:3001/` 로 열어야 쿠키가 같은 출처로 동작한다. `file://`로 연 index.html(빌드 결과)은 쿠키 인증이 안 된다.

### DB: MariaDB (D-95)
표 정의 원본은 저장소 맨 위 `db/schema.sql`(빌드 때 클래스패스로 복사), DB·계정 만들기 SQL은 `db/init.sql`, 이전·시험 DB 안내는 `db/README.md`.
기본은 MariaDB다. 설치 뒤 한 번만 DB와 사용자를 만든다(관리자 계정으로 접속해서).

```sql
CREATE DATABASE projecthub CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'projecthub'@'localhost' IDENTIFIED BY '<비밀번호>';
GRANT ALL PRIVILEGES ON projecthub.* TO 'projecthub'@'localhost';
```

```powershell
$env:DB_PASSWORD = '<비밀번호>'      # 파일에 쓰지 않는다
.\gradlew.bat bootRun               # 기동할 때 db/schema.sql 이 없는 표만 만든다
```

MariaDB 없이 실행·데모만 할 때는 H2 파일 DB 프로필을 쓴다: `.\gradlew.bat bootRun --args="--spring.profiles.active=h2"`.
시험(`gradlew.bat test`)은 메모리 H2의 MariaDB 호환 모드(`MODE=MariaDB;DATABASE_TO_LOWER=TRUE`)로 돌아 MariaDB가 없어도 된다. 진짜 MariaDB 시험은 설치 뒤 따로 한다.

#### 기존 H2 데이터를 MariaDB로 옮기기 (일회용)
서버를 끄고(H2 파일 잠금), 위에서 만든 빈 `projecthub` DB를 대상으로:

```powershell
$env:DB_PASSWORD = '<비밀번호>'
.\gradlew.bat migrateH2 -Ph2file=./data/apphub
```

표마다 원본·대상 행 수를 출력하고 하나라도 다르면 롤백한다. 대상 DB에 이미 행이 있으면 아무것도 쓰지 않고 거부한다. 원본 H2 파일은 읽기만 한다.

## 응답 규칙

- 성공: JSON 객체 (`{ user }`, `{ project }`, `{ issues }`, `{ ok: true }` 등). 만들기는 201.
- 실패: `{ "error": { "code": "...", "message": "한국어 안내", "details"?: { "field": "..." } } }`
- 모든 변경 요청은 `Content-Type: application/json`. 본문은 64KB 이하, 모르는 필드는 400.

| HTTP | code | 언제 |
|---|---|---|
| 400 | `validation_error` | 입력 검증 실패, JSON 깨짐 |
| 401 | `unauthorized` / `invalid_credentials` | 로그인 안 함 / 이메일·비밀번호 불일치 |
| 403 | `forbidden_origin` | 허용되지 않은 Origin의 변경 요청 |
| 404 | `not_found` | 없는 경로·없는 리소스·**남의 리소스** (구분 안 함) |
| 409 | `key_taken` / `conflict` | 프로젝트 키 중복 / 동시 수정 충돌 |
| 400 | `invalid_host` | 허용 목록(localhost, 127.0.0.1)에 없는 Host |
| 413 | `payload_too_large` | 본문 64KB 초과 (chunked 포함, 실제 읽은 바이트 기준) |
| 405 / 415 | `method_not_allowed` / `unsupported_media_type` | 메서드·Content-Type 오류 |
| 429 | `rate_limited` | 시도 횟수 제한 (`Retry-After` 헤더) |

## API

인증 필요 표시(🔒)가 없는 것은 공개. 쿠키 이름 `sid` (httpOnly, SameSite=Lax, 7일).

### 인증

| 메서드 경로 | 요청 | 응답 |
|---|---|---|
| `POST /api/auth/signup` | `{ email, password(8~72자, BCrypt 한계), name?(1~40자) }` | **202** `{ ok:true, message }` — 새 이메일이든 이미 있는 이메일이든 똑같다(계정 열거 방지). 쿠키·로그인 없음, 이어서 login을 부른다. 새 이메일이면 CAMP 프로젝트와 이슈 11건이 시드됨 |
| `POST /api/auth/login` | `{ email, password(72바이트 초과는 401)}` | 200 `{ user }` + 쿠키 (이전 세션은 폐기) |
| `POST /api/auth/logout` | 없음 | 200 `{ ok:true }` + 쿠키 삭제 (로그인 안 해도 200) |
| 🔒 `GET /api/auth/me` | - | `{ user }` |
| `POST /api/auth/forgot` | `{ email }` | 항상 200 `{ ok:true, message }`. 메일은 보내지 않음. 계정 유무와 무관하게 동일 |

제한: 로그인 실패 이메일별 5회/15분, IP별 30회/15분. 가입 IP별 10회/시간. forgot IP별 5회/시간. (메모리 저장이라 서버 재시작 시 초기화.)

### 프로젝트 🔒 (본인 것만)

| 메서드 경로 | 요청 | 응답 |
|---|---|---|
| `GET /api/projects` | - | `{ projects:[project] }` |
| `POST /api/projects` | `{ key(대문자·숫자 2~5자), name(1~100), short?(≤40), profile?(객체 ≤20KB) }` | 201 `{ project }` |
| `GET /api/projects/:pid` | - | `{ project }` |
| `PATCH /api/projects/:pid` | `{ name?, short?, profile? }` (1개 이상) | `{ project }` |
| `DELETE /api/projects/:pid` | - | `{ ok:true }` (이슈도 같이 삭제) |

`project` = `{ id, key, name, short, profile, createdAt }`. `profile`은 index.html의 CAMP 객체에서 id·key·name·short를 뺀 나머지(goals, requirements, arch, docs, activity, greeting …)를 그대로 담는 JSON.

### 이슈 🔒 (본인 프로젝트 것만)

| 메서드 경로 | 요청 | 응답 |
|---|---|---|
| `GET /api/projects/:pid/issues[?status=todo]` | - | `{ issues:[issue] }` (position 순) |
| `POST /api/projects/:pid/issues` | `{ title(1~200), type?, status?, priority?, assignee?, sprint?, desc? }` | 201 `{ issue }` (맨 뒤에 추가) |
| `GET /api/projects/:pid/issues/:iid` | - | `{ issue }` |
| `PATCH /api/projects/:pid/issues/:iid` | 위 필드 중 1개 이상 | `{ issue }` |
| `POST /api/projects/:pid/issues/:iid/move` | `{ status }` | `{ issue }` (칸반 이동) |
| `DELETE /api/projects/:pid/issues/:iid` | - | `{ ok:true }` |

`:iid`는 화면에 보이는 id (`PRJ-3`). 값 범위: `type` story/bug/task, `status` todo/doing/done, `priority` 높음/중간/낮음, `assignee` 문자열(기본 `미지정`), `sprint` `null` 또는 영숫자 20자 이하(예 `S1`), `desc` 5000자 이하.
`issue` = `{ id, title, type, status, priority, assignee, sprint, desc, createdAt, updatedAt }` (index.html 이슈 객체와 같은 필드명).
이슈 번호는 프로젝트별 `MAX+1`이다. 마지막 번호를 지우면 그 번호가 다시 쓰인다.

### 뉴스 🔒

| 메서드 경로 | 요청 | 응답 |
|---|---|---|
| `GET /api/news` | 쿼리 `date, days, cat, keyword, limit` (위 "뉴스 API 요약") | `{ date, updatedAt, items[], keywords[], sources[] }` |
| `POST /api/news/refresh` | 없음 | 202 `{ ok, message }` / 429 / 409 |

### 기타
`GET /api/health` → `{ status:"ok" }`, `GET /` → 빌드한 index.html, `GET /assets/**` → `dist/assets` 아래 파일만(읽기 전용, `..`·디렉터리 목록 거부).

## 데이터 모델 (MariaDB, 시험은 H2 호환 모드)

- `users(id, email UNIQUE, name, pw_hash, created_at)` — `pw_hash`는 BCrypt(비용 10, `spring-security-crypto`만 사용, Spring Security 전체는 안 씀).
- `sessions(token_hash PK, user_id→users, expires_at)` — 쿠키 값은 무작위 32바이트, DB에는 SHA-256만 저장. 7일.
- `projects(id, user_id→users, proj_key, name, short_name, profile LONGTEXT(JSON), created_at, UNIQUE(user_id,proj_key))`
- `issues(id, project_id→projects, num, title, type, status, priority, assignee, sprint, description, sort_pos, created_at, updated_at, UNIQUE(project_id,num))`

API의 `key`/`short`/`desc`는 DB에서 예약어 충돌을 피하려고 `proj_key`/`short_name`/`description` 컬럼이다. - `news_items(id, source_id, src, title, url, url_key UNIQUE, summary≤140자, cat, published_at, fetched_at, title_key, cluster_id)`, `news_keywords(news_id→news_items, keyword, score)`, `news_source_status(source_id PK, last_ok_at, last_try_at, fail_count, last_error, etag, last_modified, body_hash)` — 사용자와 무관한 공용 데이터. 14일이 지난 기사는 하루에 한 번 정리한다.

외래키는 `ON DELETE CASCADE`, 모든 쿼리는 파라미터 바인딩, 이슈 수정 SQL의 컬럼명은 화이트리스트에서만 만든다. 소유권은 항상 `user_id`로 확인하고 남의 것은 없는 것과 같은 404.

## 코드 구성 (`src/main/java/com/projecthub`)

| 파일 | 역할 |
|---|---|
| `App` | 진입점 |
| `WebConfig` | 보안 헤더·CORS·본문 크기(필터), Host 허용 목록, Origin 검사, 기본 거부 인증(`PUBLIC_PATHS` 밖의 `/api/**`는 로그인 필요)(인터셉터) |
| `ApiController` | 모든 경로, 로그인·가입 시도 제한, 쿠키 설정 |
| `HubService` | 사용자·세션·프로젝트·이슈 저장과 소유권 확인, CAMP 시드(`seed-data.json`) |
| `V` | 입력 검증 (모르는 필드 거부, 길이·enum) |
| `news/` (`FeedSource`, `HttpFeedFetcher`, `NewsText`, `NewsClassifier`, `NewsService`, `NewsCollector`, `NewsScheduler`, `NewsController`) | RSS 수집·파싱·분류·조회. 규칙은 `src/main/resources/news-rules.json` |
| `ErrorHandler`, `ApiException` | 오류 응답 형식 통일 |
| `RateLimiter` | 메모리 시도 제한 |

## 보안 메모

- 비밀값·API 키는 코드에 없다. (이후 LLM 프록시용 키는 환경변수로만 읽을 것.)
- CSRF: SameSite=Lax + 변경 요청의 Origin 검사. 같은 출처가 아닌 CORS는 `CORS_ORIGINS`에 적은 곳만.
- 로그인은 계정이 없어도 BCrypt 계산을 한 번 해서 타이밍으로 계정 존재를 알기 어렵게 했다.
- 뉴스 수집 보안: 접속 호스트는 코드에 고정한 7개 도메인 허용 목록(https·기본 포트·userinfo 없음, 리다이렉트도 매번 검사)이고 사용자 입력으로 URL을 받지 않는다. XML은 DOCTYPE 자체를 거부해 XXE·엔티티 폭탄을 막는다. 응답은 2MB·25초로 제한하고 쿠키를 보내지 않는다. 링크는 http/https만 저장한다.
- 기본 거부: 인터셉터가 `PUBLIC_PATHS`(health, signup, login, forgot, logout) 밖의 모든 `/api/**` 매핑 경로를 로그인 필요로 막는다. 새 엔드포인트를 추가해도 따로 표시하지 않으면 보호된다(회귀 테스트: 테스트 전용 `ZzTestController`).
- 본문 제한: 필터가 본문을 최대 64KB+1바이트까지 읽어 보고 넘으면 413. Content-Length가 없거나(chunked) 거짓이어도 적용된다.
- 가입 계정 열거: 가입 응답을 항상 같게 하고 자동 로그인을 없앴다. 남은 틈: 새 이메일은 시드 INSERT 때문에 응답이 수 ms 더 걸릴 수 있다(BCrypt 계산은 양쪽 모두 함). 사용자 경험상 "이미 가입된 이메일입니다"를 바로 알려 주지 못하는 대가다.
- 한계(데모): 시도 제한은 메모리 방식(재시작 시 초기화, 프록시 뒤에서는 IP가 같아질 수 있음, 남이 이메일 단위로 로그인을 15분 잠글 수 있음). HTTPS 아님. 비밀번호 변경·재설정 기능 없음. 이슈 번호는 `MAX+1`이라 마지막 번호를 지우면 재사용된다. 의존성은 2026-12-06에 Spring Boot 4.2.0으로 올렸고(OSV 조회 82개 0건), 이후 주기적으로 갱신할 것.

## LLM 프록시 구성 (`src/main/java/com/projecthub/llm`)

| 파일 | 하는 일 |
|---|---|
| `LlmArgs` | claude 인자 상수(`FIXED_ARGS`)·금지 플래그 목록·시작 자체 점검. 시스템 프롬프트의 `"`는 `'`로 바꿔 전달(Windows에서 Java가 인자 속 큰따옴표를 이스케이프하지 않아 잘리는 것을 시험으로 확인) |
| `CliGuard` | `claude.exe` 경로 검사(절대 경로·`..` 없음·`claude.exe`·일반 파일·서버/작업 폴더 밖), 작업 폴더 검사(비어 있음·서버/저장소와 안 겹침), 자식 환경변수 허용 목록 |
| `ProcessRunner` | 셸 없이 직접 실행, 환경 비운 뒤 허용 목록만, stdout 바이트 단위(줄 64KB·총 256KB), stderr 8KB, 자손부터 강제 종료, 서버 종료 시 정리 |
| `StreamParser` | stream-json 한 줄 해석(모르는 type 무시), `init` 격리 검사(fail-closed) |
| `LlmGate` | 켜짐·쿨다운·한도 선제 차단·사용자/전역 제한·동시 실행·대기열 |
| `ChatService` | 실행 상태 머신(init→첫 출력→전체 시한), 오류 분류, 출력 검증, 메타데이터 로그 |
| `ChatPrep` · `PromptKit` · `CampRules` · `OutputGuard` | 입력 검증·소유권·컨텍스트·정제·구분자 조립 / 규칙 v0.2 재계산 / 출력 마스킹·서식 제거·등급 일치 |
| `LlmController` · `LlmStartup` · `DebugLog` | 엔드포인트(SSE·JSON) / 시작 점검 / 대화 로그(기본 꺼짐) |

**켜기 전에 사용자가 정할 것**(켜지 않은 상태가 기본이고, 서버가 알아서 켜지 않는다): ① 구독 사용량 사용 승인 ② 계정 이메일·PC 사용자명 노출 수용(로컬 단일 사용자 전제, 다중 사용자·외부 공개 금지) ③ 한도 임계값(사용자 결정: 0.70/0.75) ④ 전역 일일 상한(기본 100). 그다음 `application.properties` 또는 환경변수로
```
app.llm.enabled=true
app.llm.cli-path=C:\Users\<사용자>\.local\bin\claude.exe   # 절대 경로, claude.exe
app.llm.work-dir=C:\Users\<사용자>\AppData\Local\ProjectHubAgent\cwd   # 서버·저장소 밖, 비어 있어야 함
```
시작 점검(경로·작업 폴더·모델 별칭 `sonnet|haiku|opus`·`effort low|medium`·전역 상한 ≤300)이 하나라도 실패하면 서버가 뜨지 않는다. `app.llm.cli-name`·`app.llm.cli-prefix-args`는 **시험 전용**(java.exe + 가짜 claude 클래스)이라 운영에서는 건드리지 않는다. `app.llm.debug-log=true`면 대화 내용이 `logs/llm-debug-날짜.jsonl`에 4000자로 잘려 남고 7일 뒤 지워진다(개인 기획 내용이 들어가므로 필요할 때만, `logs/`는 `.gitignore`).

시험: `LlmProcessTest`(스프링 없음, 실행기·게이트·정제·규칙 17건), `LlmApiTest`·`LlmLimitsApiTest`·`LlmDisabledApiTest`(실제 HTTP·임시 포트·가짜 claude). 가짜 claude는 `src/test/java/com/projecthub/llm/StubClaude.java`이고 `java.exe`를 `claude.exe` 대신 실행한다. 실제 claude는 시험에서 한 번도 실행하지 않는다.

## T-11 추가 (규칙·버전·링크)
- `app.llm.allowed-cli-versions`(기본 `2.1.337`, 쉼표 구분): 매 요청 init 의 `claude_code_version` 이 목록에 없으면 거부(`llm_unavailable`)·5분 쿨다운. 시작 시 `claude --version` 확인은 실제 실행이라 넣지 않았다.
- `camp-rules.json`: 규칙 v0.2(체크 12·등급 3·상향 4). 서버가 `checked`로 등급을 다시 계산하는 데 쓴다. `frontend/src/App.jsx` 와 같은 값인지는 `node scripts/check-camp-rules.mjs`(4096가지 조합 비교)와 `CampRulesSyncTest`가 검사한다. 규칙을 바꾸면 index.html 과 이 JSON 을 같이 고친다.
- 뉴스 링크: 소스별 도메인(`FeedSource.LINK_DOMAINS`) 및 하위 도메인이 아니면 그 항목은 저장하지 않는다.

## 개발 단계 로컬 관리자 모드 (`app.dev-admin`, 기본 꺼짐)

**보안 통제를 일부러 약화하는 기능이에요.** 켜면 로그인 없이 고정 관리자(`dev-admin@localhost.invalid`, `users.is_system=true`)로 모든 `/api/**` 가 열려요. 혼자 로컬에서 개발할 때만 쓰고, 수업 시연·공유·공개 배포에서는 끄세요. 명세: `docs/spec-dev-admin-mode.md`, 검토: `security/review-dev-admin-mode.md`.

**켜는 방법** — 설정 파일이나 명령 인자로만 켜져요. **환경변수·시스템 속성·`SPRING_APPLICATION_JSON` 으로는 켜지지 않아요**(무시하고 경고).

```powershell
.\gradlew.bat bootRun --args="--app.dev-admin=true"
```

**끄는 방법(시연 전)** — 인자를 빼고 재시작해요. 확인: 쿠키 없이 `GET /api/auth/me` 가 401, 화면에 로그인 화면·배너 없음, 기동 로그에 "로컬 관리자 모드 켜짐" 줄 없음, 영구 환경변수 점검(`Get-ChildItem Env:`, `[Environment]::GetEnvironmentVariable('APP_DEV_ADMIN','User')`·`'Machine'` 에 값 없음). 관리자 계정·데이터는 DB에 남지만 로그인할 수 없고 다른 사용자에게 안 보여요. 시연 DB를 따로 쓰려면 `DB_FILE`.

**켜기 전에 사용자가 확인할 것(R-1~R-5·R-10·R-11)**
- 이 PC를 나만 쓰고 화면을 잠가요(다른 Windows 계정·로컬 프로세스는 막지 못해요). 시연 PC에서는 켜지 않아요.
- 서버가 실제로 루프백에만 바인딩돼 있어요(아니면 기동 거부).
- 영구 환경변수·`setx` 로 켜 두지 않았어요.
- 프록시·터널(nginx·Caddy·ngrok·cloudflared·VS Code 포트 전달·dev tunnels)을 쓰지 않아요.
- `netsh interface portproxy show all`, WSL2·Docker 포트 게시, `ssh -R/-L` 로 이 포트를 밖에 열지 않았어요(헤더 없이 TCP 만 전달하는 것은 서버가 못 알아봐요).
- 시연 전에 끄고 위 확인을 했어요. 챗봇·개발 에이전트(`app.llm.exec.enabled`)는 각자의 체크리스트를 따라요(실행기가 켜져 있으면 관리자 모드는 기동 거부).
- **챗봇(`app.llm.enabled=true`)과 같이 켜면 기동 거부**예요(D-77). 로그인 없이 같은 PC의 프로세스가 구독 한도를 쓸 수 있어서요. 예외는 QA용 가짜 CLI(`java.exe` + 마지막 인자 `com.projecthub.llm.StubClaude`, `allow-test-cli=true`)뿐이고 이때는 WARN 한 줄만 남겨요.

**서버가 지키는 것**
- 기동 거부: 실제 바인딩 주소가 루프백이 아니거나 커넥터가 2개 이상, `app.cors-origins` 가 비어 있지 않음, `server.forward-headers-strategy`(none 제외)·`server.tomcat.remoteip.*`·`server.ssl.*`·`app.cookie-secure=true`·`prod|production|demo` 프로필·`ForwardedHeaderFilter`·`app.llm.exec.enabled=true`, 관리자 이메일을 일반 계정이 선점한 DB.
- 관리자로 처리하는 조건(하나라도 틀리면 "꺼진 것처럼" 기존 401): 원격 주소가 루프백(`InetAddress.isLoopbackAddress()`), 허용 Host, `Origin` 이 있으면 같은 출처, `Sec-Fetch-Site` 가 있으면 `same-origin`/`none`, 프록시·터널 흔적 헤더 없음(`X-Forwarded-*`, `Forwarded`, `X-Real-IP`, `Via`, `CF-Connecting-IP`, `True-Client-IP`, `X-Original-Forwarded-For`, `ngrok-*`), 변경 요청에는 `X-Hub-Client: web`(화면이 붙임). 유효한 세션 쿠키가 있으면 실제 사용자가 우선해요. 로그아웃해도 다시 관리자로 처리돼요.
- 관리자 계정은 로그인·세션 발급이 항상 거부되고(정상 BCrypt 해시라 응답 시간도 같아요), 가입은 예약 도메인(`*.invalid`·`*.localhost`) 이메일에 행을 만들지 않아요(응답은 여전히 202).
- `GET /api/auth/me` 는 관리자일 때만 `{ user, devAdmin:true }`(꺼진 서버·실제 사용자에는 `devAdmin` 필드 없음). 챗봇(`app.llm.enabled`)은 이 모드가 켜 주지 않고, LLM 한도도 관리자에게 똑같이 적용돼요.
- 로그: 기동 WARN 한 줄(실제 바인딩 주소·설정 출처), 관리자로 처리한 요청은 `devAdmin path=…`(쿼리·본문 없음), 거절은 사유 코드만(분당 1줄로 축약, 값은 줄바꿈 제거·80자).
- 첫 켜짐 때 관리자에게 예시 프로젝트를 가입과 같은 시드 함수로 넣어요(`app.dev-admin-seed=false` 로 끌 수 있음. 사용자 결정 Q-48② 대기 중이라 기본은 넣음).
- **부작용 있는 GET 엔드포인트를 만들지 않아요**(현재 GET 은 조회뿐, 뉴스 새로고침은 POST). 새 GET 을 추가할 때 이 규칙을 지켜요(ADM-017).

## 로컬 개발용 로그인 계정 자동 생성 (`app.dev-seed-account`, 기본 꺼짐, T-45)
가입→로그인 과정을 건너뛰고 바로 로그인하려는 **내 PC 개발용** 기능이다. `app.dev-admin`(로그인 없이 도는 관리자 모드)과는 별개이며 그것을 켜지 않는다. 만들어지는 계정은 일반 사용자 계정이다(서버에 별도 관리자 권한 체계 없음).
- 켜기: `APP_DEV_SEED_ACCOUNT=true`(또는 `-Dapp.dev-seed-account=true`) + 환경변수 3개 `APP_SEED_EMAIL`·`APP_SEED_PASSWORD`·`APP_SEED_NAME`. **값은 저장소·설정 파일에 쓰지 않는다**(셸에서 세션 환경변수로만 준다). 하나라도 비면 계정을 만들지 않고 비어 있는 변수 이름만 로그에 남는다.
- 규칙: 가입과 같은 검증(이메일 형식·비밀번호 8~72자/72바이트·이름 1~40자·예약 도메인 거부)과 같은 BCrypt 저장. 같은 이메일이 이미 있으면 **아무것도 바꾸지 않는다**(비밀번호 덮어쓰기 없음).
- `server.address`가 loopback(`127.0.0.1`·`localhost`·`::1`)일 때만 동작한다(기본값 127.0.0.1). 로그에는 비밀번호·해시를 찍지 않고 이메일은 마스킹한다.
- 끄기: 스위치를 빼면 된다(이미 만든 계정은 DB에 남는다).

## 운영 참고 (T-19)

- **기동 직후 첫 호출은 사람이 확인해야 해요(B-6).** 사용량 선제 차단(`quota-block-5h/7d`)은 CLI가 보내는 `rate_limit_event` 값으로 동작해요. 서버를 켠 뒤 첫 이벤트를 받기 전, 그리고 마지막 수신 30분 뒤에는 값이 없어 차단이 동작하지 않아요. 이때는 사람이 구독 사용량을 먼저 확인하세요. 차단 임계값은 사용자 결정 값이라 바꾸지 않았어요.
- **위급 표현 고정 안내(B-3).** `camp-safety` 질문에 `EmergencyDetector.KEYWORDS`(예시 초안, 목록 확정은 camp·agent-llm 담당)가 있으면 모델을 부르지 않고 `EMERGENCY_LINE`+푸터를 `emergency=true`로 응답해요. 한도는 차감하지 않아요(master 결정 전 기본값). 최선 노력이며 119 안내를 대체하지 않아요.
- **입력 총량(B-4).** 이력 합계 6,000자를 넘으면 오래된 턴부터 버리고 `done.truncatedHistory=true`, 모르는 점검 id 개수는 `done.ignoredIds`로 알려요.
- **제안 검증(S-1~S-4).** 제안은 `cid` 필수이고 근거 nid가 전부 그 묶음 것이어야 해요(아니면 폐기, 로그에는 규칙 ID만). `flags`: `self_ref`(S-2), `title_token`(S-3), `deploy_flagged`(S-4, 이슈에도 `deploy_flagged:true`). flag만 하고 폐기하지 않아요.

## 설계 에이전트·제안 입력 저장 (T-23~T-26)
- 설계 API(`POST/GET /api/projects/{pid}/designs`, `…/{id}/approve`, `…/{id}/discard`)는 **기본 꺼짐**: `app.llm.design-enabled=true`와 `app.llm.enabled=true`가 둘 다 있어야 열린다(아니면 503). 한도: 사용자 `design-daily`(3/일)·전체 `design-global-daily`(20, 상한 50), 같은 입력 재요청은 모델·한도 없이 `cached`.
- 승인(G2): `confirmKey`(프로젝트 key)+`contentHash` 필요, 한 트랜잭션에서 이슈 추가. 개발 단계 입력은 `DesignService.executorInput`(승인된 설계만, 재정제)이고 **개발 단계 엔드포인트는 아직 없다**.
- `app.llm.save-proposal-input=true`(기본 꺼짐)이면 제안에 쓴 묶음(cid·분류·제목·출처, 링크·사용자·nonce 없음)을 `proposal_inputs` 테이블에 저장하고 `app.llm.proposal-input-days`(기본 14, 1~30)가 지나면 지운다. 조회 API는 없다(DB 직접 확인).

## 개발 에이전트(실행기) 1단계 (T-27, 스위치 꺼짐 기본)
- `app.llm.exec.enabled=true`(+`app.llm.enabled=true`)와 `app.llm.exec.root`(필수, repo·홈·webui 안·드라이브 루트·네트워크 경로·서버 `data/`·`logs/` 형제는 기동 거부, 없는 폴더는 만들지 않음)가 있어야 열린다. 관리자 모드와 같이 켜면 기동 거부.
- 만들어 둔 것: 파일 검사(`ExecGuard`: 외부 주소·네트워크 쓰기·비밀 모양·제어문자는 폐기, 위험 호출·배포 문구는 경고, 문서의 명령 줄 제거, 이메일·경로 마스킹), 결과 폴더·쓰기·README 서버 템플릿·zip·삭제(`ExecStore`), 승인된 설계에서 만들 파일 목록(`ExecService.targets`), 읽기 API(`GET /api/projects/{pid}/exec/{runId}/files[/content?path=]`·`/archive`, `DELETE …/{runId}`).
- **T-29에서 추가**: 시작 `POST /api/projects/{pid}/exec` 본문 `{designId, confirmKey}`(프로젝트 키 확인, 여분 키 400). 승인된 설계 하나당 한 번만 시작(승인 소진, 이미 했으면 409 `exec_exists`, 승인 전 409 `design_not_approved`). 성공하면 SSE `meta`→`progress`*→`done`|`error`. 파일을 4개씩 묶어 `claude`를 부르고(모델은 도구 없이 `{files:[{path,content}]}`만 냄), 실행당 호출 8회·15분 이내, 나쁜 출력은 묶음마다 한 번만 다시 부른 뒤 `bad_output`으로 멈춘다. 한도: 사용자 하루 2회(`app.llm.exec.daily`)·전역 하루 10회(`.global-daily`, 하드 상한 20)·동시 1건(전역, 대기열 없음, `503 llm_busy`)·보관 5건(`.keep-runs`, 넘으면 409 `exec_limit`)·보관 7일(`.keep-days`, 시작할 때 정리). 일부만 되면 `partial`(missing·dropped 표시), 연결이 끊기거나 `DELETE …/{runId}`(실행 중 202)면 취소. 기동할 때 남은 `running`은 `interrupted`로 바꾼다. 목록 `GET …/exec`, 채택 표시 `POST …/{runId}/adopt`. G3(사용자 검토) 전까지만 한다 — 서버는 만든 파일을 실행하지 않는다.
- **아직 없는 것**: 실제 claude 호출 시험, 화면 연결, 보관 기간 타이머 정리(지금은 시작 때만).


## 작업 명세 내보내기 (D-89·D-90, D89-1~4) — 승인된 설계 → PAAP Execution
- D-89로 개발 단계는 PAAP Execution(Claude Code)에서 한다. 실행기(`app.llm.exec.*`)는 꺼 둔다. 서버는 **명세 텍스트(Markdown)만** 만든다: 파일을 쓰지 않고, claude CLI를 부르지 않고, 한도·승인 소진을 건드리지 않는다.
- 설정 `app.handoff.root`(기본 비어 있음): 명세의 수정 허용 범위가 되는 대상 폴더들의 부모 폴더. 저장소 안·사용자 홈·드라이브 루트·네트워크 경로·DB·로그 폴더이거나 없는 폴더면 내보내기를 `409 handoff_root`로 거부한다(폴더는 만들지 않는다). 대상 폴더는 `<root>/<프로젝트 key>-d<설계 id>`다. 시험용 `app.handoff.allow-test-root`는 시스템 임시 폴더일 때만 repo·홈 검사를 건너뛴다.
- 흐름: 설계 승인(G2) → `GET /api/projects/{pid}/designs/{id}/handoff?extra=`(승인된 최신 설계만, 설계 스위치를 따름)로 명세를 받는다 → 화면에서 미리보기·복사·`.md` 내려받기 → 사람이 `paap/`에서 `claude --add-dir "<대상 폴더>"`로 열어 붙여넣고, Execution의 계획 승인을 거친다. 모델이 쓴 문장은 nonce 데이터 블록 안에만 들어가고, 위험 등급은 R1, 승인은 "대기"로 고정이다.
- 기록: 내보낼 때마다 `design_handoffs`에 설계 id·contentHash·시각만 남긴다(본문 없음). `GET …/designs/{id}/handoffs`는 그 기록을 읽기만 한다(전체 개수, 최근 10개, 지금 설계와 같은지). 자세한 규칙은 `docs/api-reference.md`.
- **결과 자동 반영 (F-6, D-92)**: 명세가 Execution에게 대상 폴더 바로 아래 `paap-result.json`(`paap-result/1` 형식)을 쓰게 한다. 서버는 `<app.handoff.root>/<key>-d<설계 id>/paap-result.json` 한 곳만 읽는다(16KB 이하, 링크 거부, 엄격 JSON, `handoffId`·토큰·해시12 대조). 서버는 결과 폴더에 **쓰지 않고** CLI를 부르지 않는다. 조건이 모두 맞으면 충족 이슈를 `done`으로 자동 반영하고(승인 때 새로 만든 이슈만), 하나라도 의심되면 화면의 [반영]을 눌러야 적용한다. 되돌리기(undo) 있음. 결과는 Claude Code의 **자체 보고**라 독립 검증이 아니다.
- **루트 폴더 권한 (사용자 전용으로)**: `app.handoff.root`가 다른 사용자도 쓸 수 있는 권한(예: `Authenticated Users:(M)` 상속)이면 자동 적용을 끄고 확인 카드만 쓴다(`root_shared`). 서버는 권한을 바꾸지 않는다. 직접 좁히려면: `icacls <root> /inheritance:r /grant:r "%USERNAME%:(OI)(CI)F"`. 네트워크 드라이브·소유자가 다른 폴더도 확인 모드다. 하드링크 수는 Windows에서 판별할 수 없어 막지 못한다.

## PAAP 규칙 연결 (방식 A, 방법 1'-b) — 설계 프롬프트만

`DesignService` 의 시스템 프롬프트 = `agent-prompts/design.txt` + `design-paap-envelope.txt`(봉투) + `paap/.claude/agents/planning-planner.md` 의 `## 하는 일`·`## 하지 않는 일` 구획. 원본은 `paap/` 한 곳이고, 빌드(`processResources`)가 `paap-rules/` 로 복사한다. 설계: `docs/design-paap-link-A.md`.
- **빌드 경로 가정**: `server/` 기준 `../../paap/`(project_v1 안의 형제 폴더). `server/` 를 임시 폴더로 복사해 빌드하면(QA 스크립트) 환경변수 `PAAP_DIR` 로 `paap/` 위치를 준다(스크립트가 설정). 파일이 없으면 빌드가 실패한다.
- **PAAP 파일이 커지거나 구획 제목이 바뀌면 ProjectHub 시험이 실패한다**: 합친 프롬프트 8KB 미만(`PaapRulesTest` PR5), 구획 제목 존재(PR3). 시험을 느슨하게 고치지 말고 봉투를 줄이거나 PAAP 쪽 변경을 되돌려 상의한다.
- 규칙이 바뀌면 프롬프트 버전 해시가 바뀌어 같은 입력의 설계도 새로 만든다(B-12). 실제 모델 호출 효과는 확인하지 않았다(스텁 시험만).

## 로컬 1인 모드 (`app.local-single-user`, 기본 꺼짐, F-8·D-94)
- 켜는 법: `--app.local-single-user=true` (선택: `--app.local-user-email=<이메일>`). 켜면 로그인 없이 "나" 한 사용자로 동작한다. 사용자는 `local-user-email` 계정, 없으면 가장 먼저 만들어진 일반 계정(예약 도메인·`afk@projecthub.local` 제외), 하나도 없으면 `local@projecthub.local`을 만든다. 기동 로그(WARN)에 "로컬 1인 모드: 사용자 id N".
- 같은 출처(Origin) 검사·Host 허용 목록·속도 제한은 그대로다. `/api/auth/me`는 `localSingleUser:true`를 함께 준다. 가입·로그인·forgot API는 그대로 두며 이 모드에 영향이 없다.
- 기동 거부: 서버 바인딩이 루프백이 아닐 때, 관리자 모드(`app.dev-admin`)와 같이 켤 때.
- 켜질 때 `afk@projecthub.local` 계정의 프로젝트를 "나"에게 옮긴다(키가 겹치면 건너뛰고 WARN, 멱등).
- **위험:** 이 PC의 다른 프로그램이 로그인 없이 API를 부를 수 있다. 공유·시연 전에는 끈다.
