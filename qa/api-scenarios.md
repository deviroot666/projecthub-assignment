# API 연결 검증 시나리오 (frontend T-6 대비)

작성: qa, 2026-12-06. 이 문서와 스크립트는 **준비 상태**이며, 화면이 API에 연결된 뒤(T-6 완료 후) 돌려 판정한다. 아래 표의 "기대"는 `server/README.md`의 API 규칙과 지시서(T-3)에서 가져왔다.

## 1. 실행 방법 (4줄)

```powershell
cd C:\project_v1\qa
powershell -NoProfile -ExecutionPolicy Bypass -File .\start-server.ps1   # 임시 DB로 서버 기동 (사본을 %TEMP%\hub-qa-server 에 만들어 거기서 실행, backend/ 는 안 건드림)
node api-contract.mjs                                                     # 서버 계약 45개 (화면 불필요)
# run-all.ps1 이 api-contract·chat-contract·proposal-contract(off·prop_ok·act)를 전용 서버(3174·3175·3176)와 모의 RSS(3179)로 같이 돌린다(F-3). 제외 항목은 아래 "run-all 포함 범위" 참고.
node run-ui.mjs                                                           # 화면 시나리오 U00~U14 (Edge 헤드리스 + CDP). 옵션: --only U03,U05  --kill-server  --force  --no-restart
powershell -NoProfile -ExecutionPolicy Bypass -File .\stop-server.ps1     # 서버 종료 + 임시 폴더·DB 삭제
```

- 필요: JDK 21(`C:\Program Files\Eclipse Adoptium\jdk-21.0.13.10002-hotspot`), Node 22+(내장 `fetch`·`WebSocket` 사용), Edge. 설치할 패키지 없음.
- 화면은 서버가 `/`로 내려주는 **원본 빌드 결과 `frontend/dist/index.html`**을 그대로 쓴다(복사 안 함). frontend가 수정 중이면 그 시점 파일이 쓰이므로, 보고에 실행 시각을 적는다.
- 포트 3101(서버), Edge 디버그 포트는 실행마다 임의(9400대). 기본 포트 3001은 쓰지 않아 frontend/다른 세션의 서버와 안 부딪힌다.
- 가입은 서버가 IP당 10회/시간으로 제한한다(메모리 저장). `run-ui.mjs`는 시작할 때와 가입 8회째에 서버를 **같은 DB로 재기동**해 한도를 비운다(다른 방식으로 띄운 서버면 `--no-restart`). `api-contract.mjs`와 `run-ui.mjs`를 이어 돌릴 때는 `run-ui.mjs`가 먼저 재기동하므로 별도 조치 필요 없음. `api-contract.mjs`만 3번 넘게 연속으로 돌리면 가입 한도에 걸린다.
- 출력: `PASS`/`FAIL`/`OBS`(관찰만, 판정 없음)/`SKIP`(못 함+사유)/`ERROR`(스크립트 오류, 제품 결함 아닐 수 있음). `ERROR`가 나오면 보고 전에 원인을 구분한다(화면 문구·selector가 바뀐 것인지).
- 종료 코드: 0 전부 통과, 1 FAIL/ERROR 있음, 2 화면이 API 미연결(U00에서 중단), 3 서버 없음.
- 서버를 실제로 끄는 시나리오(U11)는 `--kill-server`일 때만 `stop-server-only.ps1`/`restart-server.ps1`를 호출한다. 기본은 연결 실패를 주입한다.

## 2. 파일

| 파일 | 내용 |
|---|---|
| `api-scenarios.md` | 이 문서 |
| `api-contract.mjs` | HTTP만으로 서버 계약 45개(P01~P45) 점검. 화면과 무관 |
| `run-ui.mjs` | 화면 시나리오 U00~U14. 실제 마우스·키 이벤트, 실제 마우스 드래그(`Input.setInterceptDrags`), `/api` 요청 로그, 요청 가로채기(지연·오류·연결 실패 주입) |
| `lib.mjs` | CDP 래퍼 |
| `start-server.ps1` / `stop-server.ps1` / `stop-server-only.ps1` / `restart-server.ps1` | 임시 서버 기동·종료·재기동 |

## 3. 화면 시나리오 (run-ui.mjs)

판정은 **문구 일치가 아니라 상태·요청·중복·서버 일치**로 한다. 화면 문구는 `OBS`로 남기고, 보고에 적어 master·docs-pm이 문구를 판단하게 한다.

| ID | 시나리오 | 단계 | 기대 | 실패 판정 |
|---|---|---|---|---|
| U00 | 사전 점검 | 서버 화면 열기 | 로드 시 `GET /api/auth/me` 호출, 비로그인이면 401 → 로그인 화면, 콘솔 예외 없음 | me 호출 없음(미연결 → 중단), 401인데 로그인 화면이 아님 |
| U01 | 가입→로그인→캠핑 | 새 이메일로 화면에서 가입 | `POST signup` 202 → `POST login` 200 → 앱 진입. 쿠키 `sid`는 HttpOnly(JS로 못 읽음), localStorage·sessionStorage에 비밀번호·토큰 없음. 프로젝트 select 1개(캠핑), 백로그 이슈 합 11건 | 응답 코드 다름, 쿠키가 JS에 노출, 저장소에 비밀 저장, 이슈 수 ≠ 11 |
| U02 | 이슈 추가·이동·수정·삭제 | ① 빈 제목 Enter ② 제목 입력 Enter ③ 상세 패널에서 제목·설명·유형·우선순위·담당자·스프린트·상태 변경 ④ 보드에서 실제 마우스로 카드를 완료 열로 드래그 ⑤ 삭제(버튼이 있으면) | ① 요청 없이 오류 문구 ② POST 201, 화면 1건, 서버 12건 ③ 서버 값이 화면 입력과 같음 ④ `POST move` 200, 서버 상태 done ⑤ DELETE 200, 서버 11건, 패널 닫힘 | 화면과 서버 값 불일치, 중복 생성, 빈 제목이 요청됨. 삭제 버튼이 없으면 `SKIP`(frontend 범위 확인 요청) |
| U03 | 새로고침·로그아웃 | 이슈 추가 → 새로고침 → 로그아웃 → 새로고침 → 다시 로그인 | 새로고침 후 로그인 유지·이슈 유지, 로그아웃 200, 로그인 화면, 이전 데이터 안 보임, `me`·`projects` 401, 다시 로그인하면 데이터 그대로 | 새로고침 후 로그아웃됨/데이터 사라짐, 로그아웃 후에도 API 접근 가능 |
| U04 | 세션 만료 401 | 앱 사용 중 쿠키 삭제 → 이슈 추가 | 서버 401 → 로그인 화면으로 이동, 안내 문구 있음, 이전 데이터가 화면에 남지 않음 | 오류만 뜨고 화면이 그대로, 이전 사용자 데이터 노출 |
| U05 | 계정 열거 방지 | ① 이미 있는 이메일을 **다른 비밀번호**로 가입 ② 새 이메일 가입 ③ 틀린 비밀번호 로그인 ④ 없는 계정 로그인 | 가입은 항상 202. ①은 로그인되지 않음. ③·④ 화면 문구가 **같고** 계정 존재 여부를 말하지 않음. 문구에 `undefined` 등 없음 | ①에서 로그인됨, ③·④ 문구 다름, "존재하지 않는 계정" 류 문구 |
| U06 | 5회 실패 429 | 같은 이메일로 틀린 비밀번호 6번 | 응답 401×5 → 429, 화면에 "잠시 후" 류 대기 안내 | 429를 일반 오류로 표시, 안내 없음. (한도 중 올바른 비밀번호 결과는 `OBS`) |
| U07 | 두 계정 분리 | A가 이슈 추가 → 로그아웃 → B 가입·로그인 | B 화면·서버에 A 이슈 없음, 프로젝트 id가 서로 다름, B가 A의 프로젝트 id를 부르면 404, 채팅도 분리 | 데이터 노출, id 같음, 404가 아님 |
| U08 | 제안에서 프로젝트 시작·key 충돌 | 제안에서 시작 → 새로고침. 두 번째 탭(오래된 화면)에서 같은 제안을 시작 | `POST /api/projects` 201, select 2개, 이슈 5건(서버에도 저장), 새로고침 후 유지. 충돌이면 409 `key_taken`, 서버에 같은 key 중복 없음, 화면이 죽지 않고 문구가 정상 | 서버에 저장 안 됨(새로고침하면 사라짐), 중복 key, 충돌 시 화면 멈춤·`undefined` 문구 |
| U09 | 응답이 느릴 때 | 이슈 추가 요청을 3초 지연시키고 Enter 두 번 / 로그인 요청 2.5초 지연 | 대기 표시(문구·`aria-busy`·`disabled` 중 하나), POST는 1회, 이슈 1건. 로그인도 버튼 비활성/표시 | 대기 표시 없음, 중복 전송 |
| U10 | 서버 오류 문구 | 이슈 추가 요청에 500 JSON·400 검증·502 HTML·연결 실패를 주입 | 각각 오류 안내가 보임, 문구에 `undefined`·`SyntaxError`·`[object` 없음, 실패한 이슈가 확정으로 남지 않음, 서버에 저장 안 됨, 오류 뒤에도 정상 추가 가능 | 조용히 실패, 이상한 문구, 유령 이슈 |
| U11 | 서버 꺼짐 | 기본은 연결 실패 주입, `--kill-server`면 서버 프로세스를 실제로 종료 | 오류 안내, 화면이 멈추지 않음(내비게이션 가능), 실패한 추가가 확정처럼 남지 않음, 꺼진 채 로그아웃 결과는 `OBS`, 재기동 후 DB 유지 | 화면 먹통, 빈 화면 |
| U12 | file:// 데모 모드 | `file:///.../index.html` 열기 | "데모" 안내 문구, 서버 요청이 성공하지 않음, 콘솔 예외 없음, 데모 로그인으로 앱 사용 가능, 이슈 11건 | 안내 없음, 예외, 서버 호출 시도 후 화면 깨짐 |
| U13 | 최소 폭 1100 | 새 프로젝트 시작·이슈 패널 열기·채팅 입력 후 폭을 1100/1099/800/1300/375로 | 1100 안내 없음, 1099 이하 안내, 세션 유지(`me` 200), 복귀 시 프로젝트·패널·채팅 입력 동일. 폭 변경 중 추가 API 호출 수는 `OBS` | 상태 소실, 세션 끊김 |
| U14 | XSS | 제목에 `<img onerror>`·`<b>` 입력 | 글자 그대로 표시, 실행 안 됨, 새로고침 후에도 동일 | 요소로 렌더링됨 |

## 4. 서버 계약 (api-contract.mjs, 화면 불필요)

P01~P45: health, 가입 202(새/기존 이메일 같은 본문), 입력 검증 400, 로그인 쿠키 속성(HttpOnly·SameSite=Lax), me, 캠핑 프로젝트 `PRJ`·이슈 11건·필드명, 이슈 추가/이동/수정/삭제와 오류(빈 제목·모르는 필드·잘못된 상태), 수정 후 재조회 유지, key 중복 409·잘못된 key 400, 두 계정 분리(남의 프로젝트·이슈 조회/수정/삭제 모두 404, 같은 key는 계정이 달라도 생성 가능), 삭제 후 404, JSON 깨짐 400·415·413·다른 Origin 403·없는 경로 404 형식, 틀린 비밀번호/없는 계정 같은 401 본문, 5회 실패 429+`Retry-After`, 로그아웃 후 401, forgot 같은 응답.

## 5. 화면이 지켜야 스크립트가 도는 것 (selector 약속)

문구가 아니라 아래 구조에 기댄다. frontend가 바꾸면 알려 줘야 한다.

- 로그인 `#email` `#pw`, 가입 `#name` `#su-email` `#su-pw` `#su-pw2` + 체크박스, 제출은 `button[type=submit]`, 가입 화면 전환은 "회원가입" 버튼.
- 앱 판별은 `aside textarea`(채팅 입력창). 프로젝트 select는 `nav select`, 메뉴는 `nav button`(텍스트로 찾음).
- 백로그 행·보드 카드는 `main [role=button]`(보드 카드는 `[draggable]`). 새 이슈 입력은 `aria-label="새 이슈 제목"`.
- 상세 패널 `[data-issue-panel]`, 안의 select `#iss-status` `#iss-type` `#iss-priority` `#iss-assignee` `#iss-sprint`, 제목은 패널의 첫 `input`, 설명은 `textarea`. 삭제 버튼은 패널 안 "삭제".
- 사용자 메뉴 `button[aria-label="사용자 메뉴"]` → `[role=menuitem]` "로그아웃".
- 오류·안내는 `[role=alert]` 또는 `[role=status]`에 있어야 스크립트가 읽는다.
- 최소 폭 안내는 `role=status`이고 문구에 "화면 폭"이 있다.

## 6. 이 스크립트가 못 하는 것 (보고 때 "확인 못 함"으로 쓸 것)

- 실제 창 드래그 리사이즈(에뮬레이션만), 스크린리더 낭독, 포커스 링 모양.
- 서버가 5xx를 내는 진짜 장애(주입으로 대체), 실제 네트워크 단절·느린 회선(요청 가로채기로 대체).
- 다른 브라우저·모바일. 쿠키 `Secure`(HTTPS)는 로컬 HTTP라 확인 불가.
- `Host` 헤더 검증(`invalid_host`)은 Node `fetch`가 Host를 못 바꿔 자동화하지 않았다(수동: `curl -H "Host: evil.example" http://127.0.0.1:3101/api/health` → 400 기대).

## 7. 이전에 발견한 것 중 이 시나리오에 포함된 회귀 항목
로그아웃 초기화(U03·U07), 대기 중 Enter 입력 소실·프로젝트별 대기(채팅, 이번 범위 밖이라 U-시나리오에는 없음), 빈 제목(U02), 최소 폭 상태 유지(U13), 키보드 접근성·포커스(U02 일부). 포커스·aria는 이번 API 시나리오의 대상이 아니므로 별도 회귀가 필요하면 T-2 때 방식으로 따로 돌린다.

## 뉴스 API 시나리오 (T-5)

대상: `GET /api/news`, `POST /api/news/refresh` (둘 다 로그인 필요).

### 실행 방법
- 실제 수집(읽기 전용): `start-server.ps1` 로 서버를 띄우고 첫 수집(약 10초 후 시작, 소스 사이 1초 간격이라 8개 도는 데 약 10~20초)이 끝나면 `node api-contract.mjs` — P46~P81 이 뉴스 검사. 외부 요청은 서버가 하는 것뿐이고 QA 는 외부로 직접 요청하지 않는다.
- 모의 RSS(수집·분류·묶기·부분 실패 검증): `node mock-rss.mjs 3199` 를 띄우고 `start-server.ps1 -Mock` 로 서버 기동 → `node news-mock.mjs` (M01~M25). `-Mock` 은 **임시 사본**의 FeedSource.java 만 고쳐 8개 소스를 `http://127.0.0.1:3199/<id>.xml` 로 돌리고 로컬 호스트를 허용한다. 원본 `server/` 는 그대로다.
- 끝나면 `stop-server.ps1` 과 모의 서버 종료(3199 리스너 kill). 서버를 새로 띄워야 새로고침 한도(5분)와 수집 상태가 초기화된다.

### 케이스
| 구분 | 번호 | 내용 |
|---|---|---|
| 인증 | P46 P47 | 비로그인 GET/POST refresh → 401 |
| 형식 | P48~P58 | 최상위 필드, sources 8개 필드, keywords 5개, ISO 시각, 항목 필드·타입, cat 6종, url http/https 만, sum 140자·태그 없음, id/url 중복 없음, alsoIn 에 자기 언론사 없음 |
| 필터 | P59~P64 | cat·keyword 필터, limit, days, 옛날 date 빈 목록 |
| 검증 | P65~P74 | 잘못된 date/days/limit/cat/keyword → 400 validation_error, SQL 조각 400 |
| 새로고침 | P75~P81 | 첫 호출 202/409, 연속 호출 429+Retry-After≤300, 다른 계정도 전역 한도, 405, 서버 생존 |
| 모의: 정상 | M01~M15 | 8소스 수집, 위험 링크(javascript/data/ftp/스킴 없음) 제외, http 허용, 같은 링크(utm·cp) 1건, 같은 사건 alsoIn, 분류·키워드, HTML 요약 정리, 140자 컷, 제목 태그, 소스당 100건 이하, id 안정, keywords.n 일치 |
| 모의: 부분 실패 | M16~M25 | 503·깨진 XML·DOCTYPE(XXE)·허용 밖 리다이렉트 각 소스 실패 표시(ok=false, lastError 코드), 304 는 실패 아님, 다른 소스·이전 기사 유지, lastError 에 내부 정보 없음, User-Agent, 조건부 요청, 요청 간격 ≥1초 |

### 한계
- 모의 모드는 호스트 허용 목록(고정 7개 호스트·https)을 우회하도록 사본을 고친 것이라, 허용 목록 자체와 실제 호스트로의 리다이렉트 차단은 모의에서 `blocked_host` 로만 간접 확인했다.
- 실제 수집은 그때그때 기사가 달라서 분류 정확도는 판정이 아니라 눈으로 본 관찰이다.
- 새로고침 한도가 서버 재시작 전 5분 전역이라, 한 번 띄운 서버에서는 202 확인이 1번뿐이다.

## 채팅 API·화면 시나리오 (T-6, 준비만 — 실행하지 않음)

근거: `agent/api-proposal.md`(§2·§3), `agent/stub-test-spec.md`, `agent/frontend-chat-spec.md`(§4 오류 문구, §9 렌더링, §10 확정 문구, §14). 이 문서들이 "제안"이라 backend T-8·frontend T-11 구현이 다르면 **구현이 아니라 명세 대비 차이**로 먼저 적고 master 에 묻는다.

### 서버 구성 두 가지
| 구성 | 설정 | 쓰는 곳 |
|---|---|---|
| (A) 꺼짐(기본) | `app.llm.enabled=false` | `chat-contract.mjs`(옵션 없음): 인증·Host·검증·오류 형식·`status` |
| (B) 스텁 | `app.llm.enabled=true`, `app.llm.cli-path`=임시 폴더의 스텁 `claude.exe`(작업 폴더·repo·서버 폴더 밖), 시험용으로 `total-timeout-sec=2`, `init-timeout-sec=1`, 사용자 한도·전역 한도·대기열을 낮춤 | `chat-contract.mjs --stub`, `chat-ui.mjs` |
- 스텁 시나리오는 메시지 안 마커 `[[STUB:이름]]`(`ok`, `slow-ok`, `frame-inject`, `hang-children`, `init-tools`, `no-init`, `err-404`, `flood-line`, `bad-output`, `echo-pii`, `echo-stdin`, `high-use-5h` …)로 고른다. 스텁 실행 파일과 서버 설정 방법은 backend 가 알려줘야 한다(아직 없음 → 확인 못 함).
- 실제 `claude` 는 어떤 경우에도 호출하지 않는다. `--stub` 은 스텁 경로가 확실할 때만 준다.
- 가입 한도(IP 10/시간)와 사용자 호출 한도 때문에 `--stub` 은 서버를 새로 띄운 직후 한 번만 돌리는 걸 권한다(C50 이 계정 12개를 만든다).

### API 케이스 `chat-contract.mjs` (C01~C59)
| 번호 | 내용 | 구성 |
|---|---|---|
| C01~C06 | 비로그인 401, `status` 형식(available·mode·limits{2000,10,perDay}·notice), 꺼짐이면 available=false, 내부 정보 없음 | A·B |
| C07·C08 | 잘못된 Host → 400 invalid_host (status·chat, `node:http` 로 Host 변조) | A·B |
| C09·C10 | 없는/남의 프로젝트 404(스텁 미실행). 꺼짐일 때 404 vs 503 우선순위는 OBS(C10b) | A·B |
| C11~C26 | 검증: 빈·공백·2001자 message, mode 오류, camp-safety+assessment 없음, history 11개·role·2001자·모르는 필드, 최상위 system·tools, 타입 오류 → 400 validation_error(details.field 는 OBS), 2000자 경계, text/plain 415, 64KB 초과 413, 깨진 JSON 400 | A·B |
| C27·C28 | chat GET 405, 다른 Origin 403 | A·B |
| C29·C30 | AI 꺼짐: 503 llm_unavailable(또는 404), 일반 JSON(스트림 아님), 오류 형식·내부 정보 없음 | A |
| C31~C40 | SSE: 헤더, 이벤트 순서(queued?→meta→delta*→done), meta·done 필드와 타입(planner footer=null), data 한 줄 JSON·event 이름 5종, delta 합 vs done.text(OBS), delta 에 구조 필드 없음, camp-safety footer, JSON 폴백, 프레임 주입(done 1개) | B |
| C41~C47 | 시간 초과 llm_timeout, init 거부·init 없음·CLI 오류 → llm_unavailable(영어 원문 비노출), 줄 상한 llm_bad_output, 출력 정제(OBS), 이메일·경로 마스킹 | B |
| C48~C54 | 같은 사용자 동시 2번째 → 429 kind:busy, 끊으면 슬롯 반환, 동시 12요청 queued/503 llm_busy+Retry-After, 사용자 한도 429(scope·kind·Retry-After), 사용률 선제 차단 llm_quota_exhausted | B |
| C55 | 두 계정 격리(echo-stdin) | B |
| C56~C59 | 스텁 `last-run.json` 단정(argv·env·cwd), 로그 카나리아, 서버 종료 시 자식 정리, 샘플 드리프트 — **SKIP**(경로·절차가 필요) | B |

### 화면 시나리오 `chat-ui.mjs` (H01~H15, 스텁 서버 기준)
H01 꺼짐/켜짐 구분 · H02 첫 사용 고지·저장소 비사용 · H03 증분 갱신·done 확정·중복 없음·POST 1회 · H04 queued 순번(틀만) · H05 오류별 확정 문구 11종(요청 가로채기로 상태·본문 주입, 서버 message·코드명 비노출) · H06 네트워크 끊김 · H07 401 전역 배너·입력 유지 · H08 취소(중지/Esc)·슬롯 반환 · H09 로그아웃 중 응답이 새 세션에 안 섞임 · H10 보안 렌더링 G19(`<script>`·`![](https://…)`·`javascript:` 가 DOM 에 없음, 실행 흔적 없음) · H11 입력 2000자·maxLength · H12 응답 중 전송 1개 보관 · H13 emergency/footer(틀만) · H14 데모 모드 구분(틀만) · H15 role=log·role=alert.
- 셀렉터는 `chat-ui.mjs` 맨 위 `SEL` 만 고치면 된다(frontend T-11 구현 후 확정 필요, 지금은 추정).

### 실행 순서(구현이 끝난 뒤)
1. (A) 서버로 `node chat-contract.mjs` → 2. 서버를 (B) 구성으로 새로 띄워 `node chat-contract.mjs --stub` → 3. 같은 (B) 서버를 다시 새로 띄워 `node chat-ui.mjs`(가입 한도 때문에 서버 재시작 권장) → 4. 정리(stop-server.ps1, 스텁 임시 폴더 삭제).

#### run-all 포함 범위 (F-3, 2026-12-11)
`qa\run-all.ps1` 은 이 계약 시험 6개를 요약표 행으로 돌린다: `api-contract`, `chat-contract`(OFF), `chat-contract-stub`, `proposal-contract-off`, `proposal-contract-prop`(`--scen prop_ok`), `proposal-contract-act`. 서버는 OFF 3174(AI 꺼짐+모의 RSS, 가입·로그인IP·찾기 한도만 환경변수로 1000), PROP 3175(스텁+모의 RSS+관리자), CHAT 3176(스텁), 모의 RSS 3179(`MOCK_SCEN=prop_ok`). SUMMARY 가 없고 종료 코드가 0 이 아니면(서버 없음 2, 구성 불일치 3 등) ERROR 1 로 센다.
제외(요약표에 행을 만들지 않음): `proposal-contract --scen prop_key6·prop_key_bad·prop_bad_nid·prop_link·prop_few_issues·prop_empty·prop_garbage` 7개 — 시나리오마다 서버와 모의 RSS 를 새로 띄워야 해 서버 7대·각 1~2분이 더 든다(스텁이라 AI 호출은 0회, 후속 후보). `chat-contract --stub` 의 C41~C45·C53 — 서버를 새로 띄워 `--only` 로 따로 돌리도록 스크립트가 설계되어 기본 SKIP 으로 둔다. 실제 AI(`claude`)를 부르는 구성은 넣지 않는다.

### 알려진 한계·확인 못 한 것
- 스크립트는 `node --check` 로 문법만 확인했고 **한 번도 실행하지 않았다**. 서버·화면 구현이 없어 기대값은 명세 기준이다.
- `camp-safety` 의 `assessment.checked` 에 넣을 실제 규칙 ID 는 점검 시안 데이터에서 확인해야 한다(지금은 빈 배열 → 서버가 검증을 어떻게 하느냐에 따라 C38 이 400 이 될 수 있음).
- 스텁에 `emergency` 응답 마커가 명세에 없다(H13·`done.emergency` 판정 불가). backend 에 마커 추가 요청 필요.
- 한글 IME, 스크린리더, 실제 모델의 응급 한 줄 일치는 이 스크립트로 확인 못 한다.
- `slow-ok` 증분 갱신 판정(H03)은 100ms 표집이라 스텁 지연(300ms)에 의존한다.

## 화면 시나리오 추가분 (T-7, `run-ui.mjs`)
| 번호 | 내용 |
|---|---|
| U15 | 가입: 새·기존 이메일 안내 문구 동일, 자동 로그인 없음(login 요청 0), 202, 안내가 계정 존재 여부를 말하지 않음, 이후 로그인 성공 |
| U16 | 점검 시안: 점검 전·양호·주의·위험(O3)·위험+검증 필요(O1)·경보(O4)·강풍경보 단독, 확정 문구·점수·먼저 할 일 순서·119 띠·근거 보기·footer·경계(2점/3점)·"물어보기"(채움+포커스, 전송 없음) |
| U17 | 뉴스(실제 수집): 상태줄이 서버 sources 와 일치, 링크 안전 속성, 분류 칩 건수=서버 집계, 필터 aria-pressed, 새로고침 202→429 안내 |
| U18 | 뉴스(응답 주입): 부분 실패 사유 문구 매핑, 전체 실패+이전 데이터, 데이터 없음 실패, 오늘 0건, 첫 수집 전, 위험 데이터(javascript:·data:·HTML·이상 분류·날짜·긴 제목) |
| U19 | 렌더 시험(G19): 이슈 제목·설명·가입 이름에 `<script>`·`<img onerror>`·마크다운 이미지·`javascript:` 링크 |
| U20 | 뉴스(모의 RSS 실제 장애): `node mock-rss.mjs` + `start-server.ps1 -Mock` + `node run-ui.mjs --only U20 --mock http://127.0.0.1:3199 --no-restart` |

## 제안 API·채팅 ACTIONS·제안 카드 시나리오 (T-9, 준비만 — 실행 전)
근거: `agent/product-flow.md` §2·§3-A(P1~P6), `agent/prompts.md` §6·§7, `agent/backend-requirements.md` §H, `agent/frontend-proposal-spec.md`, 서버 코드(`ProposalController`·`ProposalService`·`ActionParser`·`LlmGate`)와 서버 시험용 스텁(`ActStub`의 `act_*`·`prop_*`). designer 시안 `design-notes/svg/proposal/`은 올라와 있고 이미지는 열지 않았다(문구는 `frontend-proposal-spec.md` §4 기준).

### API: `proposal-contract.mjs` (`--part off|prop|act`, 판정 59개 + 관찰 8개)
| 번호 | 내용 | 구성 |
|---|---|---|
| PA01~PA04 | 비로그인 401, 잘못된 Host 400, AI 꺼짐 503 `llm_unavailable`(형식·내부 정보 없음), 꺼짐이면 잘못된 본문도 400 이 아니라 503(검사 순서 401→Host→꺼짐→입력→뉴스 없음 409→한도 429) | off |
| PA05 | 뉴스가 없으면 409 `no_news`, 한도 차감 없음(PA05b 관찰) | prop(수집 전 첫 기동) |
| PA06·06b·07·07b·18 | `prop_ok`: 스키마 키 집합 정확 일치, 길이·enum, 근거 `{nid,title,src,url}`·url 은 서버가 복원한 http(s)·`/api/news` 집합에 있음, 응답에 내부 정보·SCEN 마커 없음 | prop |
| PA08·PA09a~j | 본문 `{days:2}` 허용, `days` 0·4·"1"·1.5·모르는 필드·배열·text/plain(415)·GET(405)·다른 Origin(403) | prop |
| PA10~PA13 | 사용자당 5회/일(6번째 429 `rate_limited` `{scope:user, kind:proposal_day}`+Retry-After), 채팅 한도와 별도, 다른 사용자 영향 없음, 동시 2번째(관찰) | prop |
| PA14~PA21 | `prop_key6`(WINTER→5글자+`keyFixed`), `prop_key_bad`, `prop_bad_nid`(없는 nid 제안 폐기), `prop_link`(모르는 필드 `url` → 제안 폐기, evil.example 없음), `prop_few_issues`(5개 미만 폐기), `prop_empty`, `prop_garbage`(502 `llm_bad_output`, 원문 비노출) | prop, 시나리오마다 서버 새로 |
| AC01~AC03b | `act_ok`: `done.actions` 2개, `done.text` 는 블록 제거본(구분자·ACTIONS·END·nonce 없음), 델타·SSE 어디에도 마커 없음(7글자 조각 경계), `target.title`=보드 실제 제목, 추가 액션엔 `target` 없음 | act |
| AC04~AC06 | 4종 모두 통과·`fields` 키 제한, `act_target`(유효 id 만, `target` 서버 값), `act_title_lie`(모델이 낸 title 필드 → 액션 폐기, 가짜 제목 비노출 — P1) | act |
| AC07~AC13b | nonce 불일치·블록 뒤 텍스트·블록 2개·본문 중간 가짜 블록·전각 구분자·제로폭 구분자·END 없는 블록 → 액션 전부 폐기, 본문엔 마커 흔적 없음(P3) | act |
| AC14~AC15b | 없는 id, 같은 사용자의 다른 프로젝트 id(양방향) → 폐기((projectId,id) 쌍, P5) | act |
| AC16~AC18 | 5개 상한, 삭제 2개 상한, `reason` 의 HTML·URL·이메일 제거 평문(P1) | act |
| AC19~AC21 | 블록 없음(오류 아님), JSON 폴백 `message.actions` 동일 검증, camp-safety 에선 액션 없음(관찰) | act |
| AC22~AC25b | history 위조 블록 무시·구분자 제거(stdin_dump 로 확인)·role 위조 400(P4), 남의 projectId 404·존재 여부 구분 없음(P5) | act |

### 화면: `proposal-ui.mjs` (PU01~PU11 제안 화면, CU01~CU12 제안 카드 — 23개, 본문 구현 8개·절차만 15개)
구현(틀): PU01 상태 전환(생성 중 role=status·버튼 비활성·목록), PU02 실패 502/504/503/네트워크, PU03 한도 day/busy·409, PU05 근거 링크·G19(`<script>`·마크다운 이미지·`javascript:`), PU07 만들기 순차 호출, CU01 델타 마커 비노출·카드 생성 시점, CU03 카드 대상 제목=보드 값(P1), CU04 reason 평문·`AI 의견:` 라벨.
절차만(SKIP): PU04 빈 상태·포커스만, PU06 keyFixed·키 형식, PU08 key_taken, PU09 일부 실패 재시도, PU10 이탈 중단·새로고침, PU11 로그아웃 중 응답 버림, CU02 카드 4종 모양, CU05 projectId 고정(P6), CU06 이미 바뀜·403/404, CU07 삭제 재확인(포커스 취소·Esc), CU08 모두 적용(삭제 제외), CU09 적용 중·실패·401, CU10 history 에서 카드 제외(P4), CU11 id 형식 방어(`lib.mjs` intercept 에 Content-Type 옵션 필요), CU12 포커스·낭독.

### 실행 시 필요한 설정
1. **JDK**: `start-server.ps1` 이 `QA_JDK`→`JAVA_HOME`→(없으면 JDK 21 고정 경로) 순으로 쓴다(이 PC 는 JDK 17).
2. **AI 꺼짐**: `start-server.ps1 -Port 3101` → `node proposal-contract.mjs --part off`.
3. **채팅 ACTIONS**: `start-server.ps1 -Port 3101 -Stub`(서버 사본의 `config/application.properties` 로 스텁 구성: `enabled`·`allow-test-cli`·`cli-path`=java.exe+`StubClaude`·work-dir=`%LOCALAPPDATA%\hub-qa-llm-work`·`user-rate=30` 등) → `node proposal-contract.mjs --part act`. 사용자당 10분 30회 한도가 있어 한 사용자로 연속 호출하면 `rate_limited kind burst` 가 나온다(스크립트는 사용자 2명으로 나눴지만 실행 중 한도에 걸리면 서버를 새로 띄운다).
4. **제안 생성**: `MOCK_SCEN=prop_ok node mock-rss.mjs 3199` + `start-server.ps1 -Port 3101 -Stub -Mock` → (첫 수집 뒤) `node proposal-contract.mjs --part prop --scen prop_ok`. 다른 `prop_*` 는 모의 RSS·서버를 `MOCK_SCEN=<이름>` 으로 새로 띄워 `--scen <이름>` 으로 실행(스텁이 뉴스 제목의 `SCEN=` 마커로 시나리오를 고르기 때문). 뉴스 수집 전에는 PA05(409)가 먼저 나온다. 서버 시험의 스텁 `prop_*` 는 nid `n1`·`n2` 를 쓰므로 묶음에 기사가 2건 이상이어야 한다(모의 RSS 는 충족).
5. **화면**: 위 3·4번 서버로 `node proposal-ui.mjs` (Edge 필요). 셀렉터는 `SEL` 을 frontend 구현에 맞춰 확정해야 한다.

### 알려진 한계
- 스크립트는 **한 번도 실행하지 않았다**(이 PC 에 Node.js 가 없다). 문법은 Edge 에서 `AsyncFunction` 으로 파싱해 통과만 확인했다.
- 스텁에 없는 것: 제안 안의 이름·goal 에 URL·HTML·이메일을 넣는 시나리오(`prop_link` 는 모르는 필드 `url` 때문에 먼저 폐기됨), `emergency` 마커.
- 제안 서버 시험의 한도(5회/일)는 DB 에 날짜 기준으로 쌓이므로 사용자를 새로 가입시켜 쓴다.
