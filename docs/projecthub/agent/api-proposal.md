# 채팅 API 제안 (화면 ↔ Spring 서버)

작성: agent-llm, 2026-12-06 (T-1). **제안**이다. 구현·확정은 backend(서버)와 frontend(화면), 조정은 master.
기존 규칙을 따른다: 같은 출처 `http://127.0.0.1:3001`, 쿠키 세션 `sid`, 모든 변경 요청은 `Content-Type: application/json`·본문 64KB 이하, Origin 검사, 기본 거부 인증(새 `/api/**` 경로는 자동으로 로그인 필요), 오류 형식 `{ "error": { "code", "message", "details"? } }`.

## 1. 엔드포인트

| 메서드 경로 | 인증 | 용도 |
|---|---|---|
| `POST /api/projects/:pid/chat` | 🔒 | 채팅 한 턴. 스트리밍(SSE) 또는 JSON |
| `GET /api/chat/status` | 🔒 | 챗봇 사용 가능 여부(화면의 "온라인" 점) |
| `POST /api/news/analyze` | 🔒 (선택, 5.절) | 뉴스 1건 요약·분류. 데모용 |

`:pid`는 기존과 같은 숫자 프로젝트 id. 남의 프로젝트·없는 프로젝트는 404 `not_found`(기존 규칙: 구분 안 함).

## 2. `POST /api/projects/:pid/chat`

### 요청
```json
{
  "mode": "planner",
  "message": "점검 결과 화면에서 빠뜨리기 쉬운 게 뭘까?",
  "history": [
    { "role": "agent", "text": "캠핑 안전 점검 서비스 기획을 도와드릴게요…" },
    { "role": "user",  "text": "요구사항부터 볼까?" }
  ],
  "assessment": null
}
```

| 필드 | 필수 | 규칙 |
|---|---|---|
| `mode` | 아니오(기본 `planner`) | `planner` \| `camp-safety`. 그 외는 400 |
| `message` | 예 | 1~2,000자(공백만 불가) |
| `history` | 아니오 | 최대 10개, 각 `role`(`user`\|`agent`만, 그 밖은 400)·`text`(≤2,000자). `role`은 화면이 주장하는 값이라 **서버는 신뢰하지 않으며** 모델의 대화 역할로 쓰지 않고 JSON 인코딩한 데이터 블록으로만 넣는다(proxy-design §7). 모르는 필드(`system`, `tools` 등)는 400. 프로젝트 컨텍스트는 요청에 없다 — 서버가 DB에서 읽는다 |
| `assessment` | `camp-safety`일 때 | `{ rules_version:"v0.2", checked:[규칙 ID…], score, final_grade, overrides_hit:[{id,unverified}] }`. 서버가 ID를 화이트리스트로 검증하고, 가능하면 `checked`로 **다시 계산해 불일치 시 서버 계산값을 쓴다**(5.절 요청 참고). `planner`에서는 `null`/생략 |

모르는 필드는 400(기존 `noExtra` 규칙과 같음). `Content-Type: application/json` 필수.
스트리밍 요청: 헤더 `Accept: text/event-stream`. 없으면 JSON 응답(§4).

### 성공 — 스트리밍 (`200`, `text/event-stream; charset=utf-8`)

각 이벤트는 `event:` 줄 + `data:` 한 줄(JSON) + 빈 줄. **`data:`는 항상 개행 없는 JSON 한 줄**(모델 텍스트의 줄바꿈은 `
` 이스케이프)이고 `event:` 이름은 서버 상수뿐이다(프레임 주입 방지). **`delta`는 미검증 텍스트**이며 등급·URL·`footer`·`suspected`·구조화 필드는 담지 않는다. 안전 판단과 구조화 필드는 검증 후 `done`에서만 확정된다. 순서: `queued`(선택) → `meta` → `delta`* → `done` | `error`.

```
event: queued
data: {"position":2}

event: meta
data: {"requestId":"c1f0…","mode":"planner"}

event: delta
data: {"text":"결과 화면에서 빠지기 쉬운 건 "}

event: delta
data: {"text":"세 가지예요. …"}

event: done
data: {"text":"<전체 답변>","footer":null,"truncated":false,"suspected":false}
```

| 이벤트 | data | 설명 |
|---|---|---|
| `queued` | `{position}` | 전역 동시 상한 때문에 대기 중(1부터). 대기가 끝나면 `meta`가 온다. 대기 없으면 생략 |
| `meta` | `{requestId, mode}` | 처리 시작. 화면은 "응답 작성 중…" 표시 유지 |
| `delta` | `{text}` | **미검증** 증분 텍스트(이어 붙임, 화면은 임시 표시). 서버가 길이 상한 1,500자에서 멈추면 이후 delta 없이 `done`에 `truncated:true` |
| `done` | `{text, footer, truncated, suspected, emergency, refusal, actions?}`(`actions`는 `planner` 모드만, 아래 「제안 액션」) | `text`는 **검증을 마친 정본 전체 답변**(델타 합과 다르면 화면은 반드시 `text`로 교체; 서버가 등급 불일치 등으로 교체한 경우 포함). `footer`는 서버가 붙이는 면책·출처(`camp-safety`는 항상 문자열, `planner`는 `null`). `suspected`는 서버 휴리스틱이 입력에서 인젝션 의심을 봤다는 표시(화면은 무시해도 됨, 점검용) `refusal`은 모델 답변 첫 줄이 정확히 `[거절]`이었을 때 서버가 그 줄을 지우고 true로 둔다(없으면 false; prompts §4-2, 모델 준수는 [미확인]). `emergency`는 `done.text`가 응급 한 줄(`위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.`)과 일치할 때 true(그 밖은 false). 화면은 빨간 띠로 표시(frontend-chat-spec §10). `footer`의 확정 문구는 frontend-chat-spec §10 `footer.camp` |
| `error` | `{error:{code,message,details?}}` | 스트림 도중 오류. 이후 이벤트 없음. HTTP는 이미 200이므로 이 이벤트로 판단 |

15초 동안 보낼 게 없으면 `: ping` 주석 줄.

### 성공 — JSON (`Accept: application/json`, `200`)
스트리밍을 못 쓸 때의 대비(테스트·폴백). 완료까지 기다렸다가 한 번에 응답.
```json
{ "message": { "role": "agent", "text": "…", "footer": null, "truncated": false } }
```

### 스트림 시작 전 오류 (일반 JSON, 기존 형식)

| HTTP | code | 언제 | `details` |
|---|---|---|---|
| 400 | `validation_error` | 필드 검증 실패, `mode` 값 오류, `camp-safety`인데 `assessment` 없음 | `{field}` |
| 401 | `unauthorized` | 로그인 안 함 | |
| 403 | `forbidden_origin` | 허용되지 않은 Origin(기존) | |
| 404 | `not_found` | 없는/남의 프로젝트 | |
| 413 | `payload_too_large` | 본문 64KB 초과(기존) | |
| 415 | `unsupported_media_type` | JSON 아님(기존) | |
| 429 | `rate_limited` | 사용자·전역 호출 제한. `Retry-After` 헤더 | `{scope:"user"\|"global", kind:"burst"\|"day"\|"busy", retryAfterSec}` — `burst`=10분 창, `day`=일일, `busy`=사용자 동시 1 초과(화면 문구가 종류별로 다름, frontend-chat-spec §4) |
| 503 | `llm_busy` | 대기열 가득. `Retry-After` | `{retryAfterSec}` |
| 400 | `invalid_host` | 허용 목록(`127.0.0.1`, `localhost`)에 없는 Host — chat·status·analyze에도 적용(기존 규칙) | |
| 503 | `llm_unavailable` | `app.llm.enabled=false`, CLI 경로 검사 실패, 로그인 풀림, **`init` 격리 검사 실패(도구·MCP·슬래시 명령·플러그인이 빈 배열이 아님/필드 없음/init 없음·지연)**. 화면 문구는 일반문(내부 원인 비노출) | |
| 503 | `llm_quota_exhausted` | 구독 사용 한도 소진 감지 또는 **사용률 선제 차단**(5시간 0.70/7일 0.75, 쿨다운 포함). `Retry-After` 있으면 같이 | `{retryAfterSec?, resetAt?}` — `resetAt`은 CLI `rate_limit_event.resetsAt`(epoch초) [실측 필드] |

스트림 도중 `error` 이벤트로 나올 수 있는 code: `llm_timeout`(504 상당), `llm_bad_output`(502 상당), `llm_unavailable`, `llm_quota_exhausted`, `internal_error`(= 기존 일반 500 문구). 화면 문구는 proxy-design §5 표의 `message`를 그대로 쓰면 된다(서버가 한국어 문구를 내려준다).
모든 `message`는 사용자용 한국어 안내이고 내부 상세(stderr·경로)는 절대 담지 않는다.

### 검사 순서 (T-7, master 결정)
`POST /api/projects/:pid/chat`과 요약·분류 진입점은 다음 순서로 검사하고 **처음 걸린 것으로 끝낸다**: ① 인증(401 `unauthorized`) → ② Host(400 `invalid_host`) → ③ **AI 꺼짐**(`app.llm.enabled=false` → 503 `llm_unavailable`) → ④ 입력 검증(400 `validation_error`, 길이·`role`·필드) → ⑤ 프로젝트 존재·권한(404 `not_found`) → ⑥ 사용자 한도·동시(429 `rate_limited`) → ⑦ 전역 대기열(503 `llm_busy`) → ⑧ 선제 차단(503 `llm_quota_exhausted`). 기능이 꺼졌으면 입력 내용을 읽지도 로그에 남기지도 않는다. ⑤가 ③·④ 뒤인 것은 agent 제안(master 확인 필요).
**429와 503 구분**: 같은 사용자의 동시 2번째 요청 = **429 `rate_limited`(`details.kind:"busy"`)**, 503 `llm_busy`는 **전역 대기열이 가득 찼을 때만**.

### 제안 액션 (T-10, product-flow §3-A)
`planner` 모드의 `done`에는 `actions`가 추가된다: `[{op, id?, title?, type?, priority?, desc?, fields?, status?, reason}]`(서버가 검증·정제한 것만, 최대 5개, 삭제 최대 2개). **`done.text`는 ACTIONS 블록을 제거한 본문**이고, 스트리밍 `delta`에서는 서버가 `<<<` 이후를 내보내지 않는다(보류 필터). 대상이 기존 이슈인 액션(`remove|update|move`)에는 서버가 보드에서 읽은 **`target:{title,status}`**를 같이 내려 카드가 모델 말이 아닌 서버 값을 보여준다. 블록이 규칙(nonce 일치·맨 끝 1개·뒤 텍스트 없음)을 어기면 `actions:[]`이고 오류가 아니다. `reason`은 화면이 "AI 의견"으로 평문 표시한다.

### 사용자별 제한 (헤더)
성공·실패 모두 `X-RateLimit-Remaining-Day`(남은 일일 횟수) 헤더를 줄 수 있다(선택). 화면이 "오늘 N회 남음"을 보여 줄지는 frontend가 정한다.

### 중단
화면이 `AbortController.abort()` 하면 연결이 끊기고 서버가 `claude` 프로세스를 종료한다. 별도 취소 엔드포인트는 없다. 로그아웃·프로젝트 전환 시 화면이 진행 중인 요청을 abort한다.

## 3. `GET /api/chat/status`

```json
{ "available": true, "mode": ["planner", "camp-safety"], "queue": 0, "limits": { "messageMax": 2000, "historyMax": 10, "perDay": 60 }, "notice": "입력한 내용은 외부 AI 서비스로 전송돼요. 개인정보는 입력하지 마세요.", "resetAt": null }
```
`available:false`면 화면은 입력창을 비활성화하고 "온라인" 점을 회색으로 바꾼다. `llm.enabled=false`일 때도 200 + `available:false`. 모델을 호출하지 않는다(설정과 마지막 상태만 읽음). 서버 내부 정보(경로, 모델명, 한도 잔량)는 노출하지 않는다.

## 4. 화면(frontend) 연결 요약

현재 `useChatStore.send`의 목업 `setTimeout`(index.html:253~259)을 아래로 바꾼다. 구조(프로젝트별 `byProject`, `pending`, `epoch`)는 그대로 쓸 수 있다.
1. `send(text)`가 `fetch('/api/projects/'+pid+'/chat', { method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','Accept':'text/event-stream'}, body, signal })`.
2. 응답 `body.getReader()`로 읽어 `\n\n`으로 이벤트를 나누고 `event`/`data` 파싱. `delta`마다 마지막 agent 말풍선에 텍스트 추가(말풍선은 첫 `meta`/`delta`에 생성), `done`이면 `text`로 확정하고 `footer`를 말풍선 아래 작은 글씨(대비 gray-600 이상)로 표시.
3. HTTP가 4xx/5xx면 JSON 오류를 읽어 `error.message`를 **텍스트로** 말풍선(오류 스타일)에 표시. `401`이면 로그인 화면으로(기존 규칙).
4. `epoch` 비교로 로그아웃 후 도착한 이벤트를 버리고, 로그아웃·프로젝트 전환 시 `abort()`.
5. 렌더링은 지금처럼 React 텍스트(`whitespace-pre-wrap`)만. 마크다운 변환·`dangerouslySetInnerHTML` 금지.
6. 입력창에 글자 수 안내(`maxLength` 속성은 두지 않고 `onChange`에서 2000자 초과를 경고·전송 비활성, `frontend-chat-spec.md` §104행), 대기 중 전송 버튼 비활성(현재 동작 유지), `queued` 이벤트 때 "N번째 대기 중…".
7. `history`는 화면 상태 `byProject[pid]`의 마지막 10개(인사말 포함 가능, 오류·중단된 말풍선 제외).
8. 첫 사용 시 `notice`를 입력창 위에 한 줄 표시.
9. `camp-safety` 모드는 점검 시안의 결과 화면에서 "AI에게 이유 물어보기" 같은 진입점을 둘 때 `assessment`를 채워 호출한다(진입점 설계는 designer/frontend 몫).

## 5. 뉴스 요약 — 서버 내부 기능을 우선, 공개 엔드포인트는 선택

뉴스 본문은 외부 텍스트(인젝션 위험, proxy-design §8)라서 **사용자가 임의 본문을 올리는 공개 경로는 만들지 않는 것을 권한다.** 권고안:
- **권고**: 서버(또는 data-news 수집 결과)가 저장한 기사에 대해 서버가 직접 요약 호출 → 결과를 `news_items`에 `ai_summary`(JSON)로 저장 → 화면은 `GET /api/news`로 읽기만. 뉴스는 현재 index.html 상수(`NEWS`)라 서버 이관이 선행돼야 한다(backend/frontend 일).
- **대안(데모)**: `POST /api/news/analyze` 🔒
  - 요청 `{ "id":"n2", "title":"…", "src":"…", "body":"…(≤6000자)" }` — `url`은 받지 않는다(출력에 안 쓰므로).
  - 응답 `200 { "id":"n2", "analysis": { category, summary, keywords, camp_relevance, risk_tags, insufficient, injection_suspected, needs_review } }` — 형식은 prompts.md §3.
  - 오류: 위 표와 동일(`rate_limited` 한도는 사용자별 5회/시간. 프로젝트 **제안 생성**(product-flow §2)은 별개로 사용자당 5회/일·동시 1). 스트리밍 없음(JSON 한 번).
  - 서버는 본문을 DB에 저장하지 않는다.

## 6. 보안 체크 (security가 구현 후 볼 점)
- **선결**: Host 허용 목록(이름 비교, 포트는 비교하지 않음 — 현재 `WebConfig` 상수)이 chat 계열 경로에도 적용되는지 잘못된 Host 통합 테스트로 확인하기 전에는 `app.llm.enabled`를 켜지 않는다.
- `delta`에 판정·URL·구조화 필드가 없고, `data:`가 항상 JSON 한 줄인지(프레임 주입 스텁 시험).
- `init` 격리 검사가 fail-closed인지(스텁 7가지).
- 요청 본문에 `role`이 `user|agent` 밖이거나 모르는 필드가 있으면 400인지.
- 새 경로는 기본 거부 인증 인터셉터 안에 들어가는지(공개 목록에 추가 안 함).
- Origin 검사가 SSE `POST`에도 적용되는지.
- `pid` 소유권 확인을 컨텍스트 생성 **전에** 한다.
- 오류·로그에 stderr·경로·프롬프트 원문이 없는지, 요청 로그에 메시지 원문이 없는지.
- `Retry-After`·`rate_limited`가 사용자별로 격리되는지(남이 내 한도를 소진 못 하게).
- SSE 중간 끊김·중복 요청(더블클릭)에서 프로세스가 남지 않는지.
