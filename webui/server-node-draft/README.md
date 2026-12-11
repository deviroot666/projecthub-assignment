> **참고용 초안 (Node/Express).** 사용자가 Spring Boot로 스택을 바꿔 `../server/`가 새 구현이다. 이 폴더는 API 설계·테스트 참고용으로만 두며 더 이상 고치지 않는다. 다시 돌리려면 `npm install` 후 `npm test` (`node_modules`는 용량 때문에 지웠다).

# Project Hub API 서버

로컬 데모용 백엔드. Node + Express + SQLite(`node:sqlite`, Node 내장). 메일 발송·외부 연동 없음.
**127.0.0.1에만 바인딩**한다 (코드에 고정, 환경변수로 못 바꿈).

## 실행

필요: Node 22.5 이상 (확인한 버전: v26.13.1). 의존성은 `express` 하나.

```powershell
cd C:\simhwa\webui\server
npm install
npm start          # http://127.0.0.1:3001  (index.html도 / 로 같이 내려준다)
npm test           # API 검증 8개 (메모리 DB, 파일 안 남김)
```

| 환경변수 | 기본값 | 뜻 |
|---|---|---|
| `PORT` | 3001 | 포트 |
| `DB_FILE` | `server/data/app.db` | SQLite 파일 (`data/`는 .gitignore) |
| `CORS_ORIGINS` | (없음) | 쿠키 포함 CORS를 허용할 출처, 쉼표 구분. 기본은 같은 출처만 |
| `COOKIE_SECURE` | 0 | `1`이면 쿠키에 Secure (HTTPS 뒤에서만) |

화면은 `http://127.0.0.1:3001/` 로 열어야 쿠키가 같은 출처로 동작한다. `file://`로 연 index.html은 쿠키 인증이 안 된다.
`node:sqlite`는 Node에서 아직 실험 기능이라 실행 시 경고가 한 줄 나올 수 있다.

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
| 409 | `email_taken` / `key_taken` | 중복 |
| 413 | `payload_too_large` | 본문 64KB 초과 |
| 429 | `rate_limited` | 시도 횟수 제한 (`Retry-After` 헤더) |

## API

인증 필요 표시(🔒)가 없는 것은 공개. 쿠키 이름 `sid` (httpOnly, SameSite=Lax, 7일).

### 인증

| 메서드 경로 | 요청 | 응답 |
|---|---|---|
| `POST /api/auth/signup` | `{ email, password(8~128자), name?(1~40자) }` | 201 `{ user:{id,email,name} }` + 쿠키. 가입 시 CAMP 프로젝트와 이슈 11건이 시드됨 |
| `POST /api/auth/login` | `{ email, password }` | 200 `{ user }` + 쿠키 (이전 세션은 폐기) |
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

### 기타
`GET /api/health` → `{ status:"ok" }`, `GET /` → index.html.

## 데이터 모델 (SQLite)

- `users(id, email UNIQUE, name, pw_hash, created_at)` — `pw_hash`는 `scrypt$N$r$p$salt$hash` (N=16384, r=8, p=1).
- `sessions(token_hash PK, user_id→users, expires_at)` — 쿠키 값은 무작위 32바이트, DB에는 SHA-256만 저장.
- `projects(id, user_id→users, key, name, short, profile JSON, created_at, UNIQUE(user_id,key))`
- `issues(id, project_id→projects, num, title, type, status, priority, assignee, sprint, desc, position, created_at, updated_at, UNIQUE(project_id,num))`

외래키는 `ON DELETE CASCADE`. 모든 쿼리는 파라미터 바인딩. 소유권은 항상 `user_id`로 확인하고, 남의 것이면 없는 것과 같은 404.

## 보안 메모

- 비밀값·API 키는 코드에 없다. (이후 LLM 프록시용 키는 환경변수로만 읽을 것.)
- CSRF: SameSite=Lax + 변경 요청의 Origin 검사. 같은 출처가 아닌 CORS는 `CORS_ORIGINS`에 적은 곳만.
- 로그인은 계정이 없어도 scrypt 계산 시간을 맞춰 타이밍으로 계정 존재를 알기 어렵게 했다.
- 한계(데모): 가입 시 이메일 중복은 409로 알려준다(이메일 인증이 없어서 피할 수 없음). 시도 제한은 메모리 방식. HTTPS 아님. 비밀번호 변경·재설정 기능 없음.
