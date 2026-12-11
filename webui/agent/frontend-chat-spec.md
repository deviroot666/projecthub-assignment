# 화면 채팅 연결 명세 (frontend용)

작성: agent-llm, 2026-12-06 (T-5). **명세**이고 구현 코드는 없다(짧은 의사 흐름만). 서버 쪽 계약은 `api-proposal.md`, 서버 동작 근거는 `proxy-design.md`, 화면 시안·문구는 designer의 `design-notes/news-chat-states.md`(§2 채팅, §3 배너), `design-notes/svg/chat/01~10`, `design-notes/check-final-copy.md`(점검 시안 면책)를 따른다.
충돌 규칙: **문구는 §10 표가 최종**(아래 12장에 designer와 다른 곳을 적음). 색·클래스·접근성 속성은 designer 문서를 따른다.
표기: **[실측]** T-3에서 실제 CLI로 본 것 / **[제안]** 서버가 아직 없고 backend가 만들어야 하는 계약 / **[미확인]** 해보지 않음.

## 0. 현재 코드 (읽기만 함)

`index.html`의 `useChatStore.send`(약 239~262줄)는 `setTimeout` 목업이고 `byProject`, `pending`(불리언), `epoch`(로그아웃 시 증가), `reset()` 구조다. `ChatPanel`(약 1227줄~)은 `role="log"` 메시지 목록 + `textarea` + 전송 버튼. 메시지 객체는 `{id, role:'user'|'agent', text}`. 이 구조를 유지하고 아래를 얹는다.

## 1. 요청

`POST /api/projects/{pid}/chat` (pid는 서버 숫자 id), `credentials:'same-origin'`, 헤더 `Content-Type: application/json`, `Accept: text/event-stream`.

```
{ "mode":"planner" | "camp-safety",
  "message": "<입력창 텍스트, trim>",
  "history": [ {"role":"agent"|"user","text":"…"}, … ],   // 최대 10개
  "assessment": null | { … } }                             // camp-safety일 때만
```
- `message`: 1~2,000자. **화면도 같은 한도를 건다**(§6).
- `history`: 현재 대화(`byProject[pid]`)에서 **오류·중지·거절 안내 말풍선과 "데모" 말풍선을 뺀** 마지막 10개(이번 `message` 제외). 말풍선 텍스트는 `done.text`로 확정된 것만. 모든 `text`는 2,000자로 자르고 서버가 다시 검증한다. 화면이 `role`에 다른 값을 넣으면 서버가 400을 준다.
- `mode`/`assessment`: 점검 화면의 `이 판정에 대해 물어보기` 버튼(designer 4장)은 입력창을 채우고 포커스만 이동한다. 그때 **그 시점의 판정 스냅샷**(`{rules_version:"v0.2", checked:[체크한 항목 id…], score, final_grade, overrides_hit:[{id,unverified}]}`)을 `pendingAssessment`로 보관하고, 다음 전송 때 `mode:"camp-safety"`와 함께 보낸 뒤 비운다. 그 사이 사용자가 입력창을 모두 지우면 보관분도 버린다. 일반 입력은 `mode:"planner"`. 서버가 `checked`로 등급을 **다시 계산**해 불일치 시 서버값을 쓴다(**[제안]**, api-proposal §2, backend 요청).
- 한 프로젝트당 한 요청(현재 정책)에 더해 **사용자당 동시 1**이 서버 규칙이다. 다른 프로젝트로 전환해 두 번째 요청을 보내면 서버가 거절(§4의 `rate_limited`, `details.kind:"busy"`)할 수 있다 → 화면은 프로젝트를 바꿀 때 **진행 중 요청을 중단**(§5)하므로 보통 발생하지 않는다.

## 2. SSE 읽기 (fetch + ReadableStream)

`EventSource`는 POST·쿠키 본문이 안 돼서 쓰지 않는다.

**처리 순서 (의사 흐름)**
1. `fetch(...)`에 `AbortController.signal`을 넘긴다. 응답이 오면 **상태 코드부터** 본다.
2. `status !== 200`: 본문을 `response.json()`으로 읽고(실패하면 일반 오류) `error.code`로 §4 표를 적용한다. `429`/`503`은 `Retry-After` 헤더(초)를 읽어 둔다. 스트림을 열지 않는다.
3. `200`이고 `content-type`이 `application/json`이면(서버가 JSON 폴백을 준 경우) `{message:{text,footer,…}}`를 한 번에 `done`처럼 처리.
4. `200`이고 `text/event-stream`이면 `response.body.getReader()` + `TextDecoder('utf-8')`(`{stream:true}`)로 읽는다.
5. 버퍼 문자열에 이어 붙이고 **빈 줄(`\n\n` 또는 `\r\n\r\n`)** 로 이벤트를 자른다. 각 이벤트에서 `:`로 시작하는 줄(ping)은 무시, `event:`와 `data:` 줄을 읽는다. `data:`는 JSON 한 줄이므로 `JSON.parse`(try/catch, 실패한 이벤트는 건너뛰되 3회 연속 실패하면 스트림 오류로 처리). 모르는 `event` 이름·필드는 무시한다.
6. **버퍼 상한 1MB**를 넘으면 중단하고 일반 오류(서버가 이미 64KB/256KB 상한을 두지만 화면도 방어).
7. 리더가 끝났는데 `done`도 `error`도 못 받았으면 **중간에 끊김**으로 처리(§3 `error` 말풍선, 받은 텍스트는 남기고 "응답이 중간에 끊겼어요" 덧붙임, 이력에서 제외).

**이벤트별 동작** (`proxy-design.md` §4.2·`api-proposal.md` §2)

| 이벤트 | data | 화면 동작 |
|---|---|---|
| `queued` | `{position}` | 말풍선을 `대기 N번째` 상태로(§10 문구). 값이 바뀔 때만 갱신 |
| `meta` | `{requestId, mode}` | 말풍선을 "작성 중" 상태로. `requestId`는 화면에 안 보임(오류 신고용으로 메모리에만) |
| `delta` | `{text}` | **미검증 임시 텍스트**. 말풍선 텍스트 끝에 이어 붙임. 판정·링크·등급을 해석하거나 따로 꺼내 쓰지 않는다 |
| `done` | `{text, footer, truncated, suspected, emergency?, refusal?, actions?}`(`actions`는 기획 도우미 제안 카드용, api-proposal 「제안 액션」·product-flow §3-A) | 말풍선 텍스트를 **`done.text`로 통째 교체**(델타 합과 달라도 `done`이 정본). `footer`가 문자열이면 말풍선 아래에 표시(§10). `truncated:true`면 끝에 `…` 와 보조줄 `길이 제한으로 여기까지만 보여드려요`. `emergency:true`면 빨간 띠(§10). **`refusal:true`면 이 응답을 정보 톤 거절 말풍선으로 표시**(designer 2.6·`08-refusal`, §10 `refusal.*`; master 결정으로 유지). `suspected`는 화면에서 쓰지 않는다 |
| `error` | `{error:{code,message,details?}}` | 지금까지 받은 텍스트는 남기고 말풍선 아래에 오류 영역(§4). `message`는 서버가 준 한국어 안내지만 **§4의 화면 문구를 우선**하고, 서버 문구는 §4에 없는 code일 때만 쓴다 |

**말풍선 갱신**: 델타마다 상태를 갱신하면 React가 과하게 렌더되므로 **`requestAnimationFrame` 단위로 모아서** 한 번에 반영한다(구현 재량). 자동 스크롤은 사용자가 맨 아래일 때만(designer 2.3).

## 3. 채팅 상태 머신

`pending` 불리언을 `status`로 바꾼다(프로젝트별). designer 5장 2번 제안과 같다.

```
idle ──send──▶ waiting ──meta/queued──▶ waiting
waiting ──first delta──▶ streaming
streaming ──done──▶ done(=idle로 복귀, 말풍선만 완료 표시)
waiting|streaming ──error/끊김──▶ error
waiting|streaming ──중지/Esc──▶ stopped
```
- `waiting`: 말풍선 점 3개 + `작성 중…`(designer 2.2). 8초가 넘으면 `조금 오래 걸리고 있어요…` 추가(designer 2.2, **서버 기본 지연은 3~11초 [실측]**이라 8초 안내는 자주 보일 수 있음). 화면은 **자체 시간 초과를 두지 않는다**(서버 `llm_timeout`이 90초 안에 온다). 최후 안전용으로만 120초 뒤 abort하고 `llm_timeout` 문구.
- `streaming`: `aria-busy="true"`, 끝에 커서 `▍`. 델타는 낭독하지 않는다(designer 2.3).
- `done`: 커서 제거, `aria-busy=false`, 낭독 `응답이 끝났어요`(sr-only, 1회), 포커스는 입력창 유지.
- `stopped`: 받은 만큼 남기고 `응답을 멈췄어요`. **서버 쪽은 연결 끊김으로 프로세스를 종료**하므로 `done`이 오지 않고, 이 말풍선은 이력에서 제외.
- 오류 말풍선은 `message` 목록에 `{role:'agent', kind:'error', code, …}`로 넣어 **다음 요청의 `history`에서 제외**하는 근거로 쓴다(`kind` 필드로 구분).

## 4. 오류·한도 화면 매핑

designer 2.5의 "3요소(제목·본문·버튼)" 틀을 쓰고 문구는 아래로 확정. 말풍선은 `role="alert"`(designer 2.5), 거절·안내는 §10 참고.

| 오류 | 출처 | 제목 | 본문 | 버튼 |
|---|---|---|---|---|
| 네트워크 끊김·서버 없음(`fetch` 실패, 응답 전 끊김) | 브라우저 | 응답을 받지 못했어요 | 네트워크 연결을 확인해주세요. 보낸 메시지는 그대로 있어요. | 다시 시도 · 메시지 수정 |
| 서버 오류 `internal_error`·5xx 일반·`llm_unavailable` | 서버 | 지금 응답을 만들 수 없어요 | 서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요. | 다시 시도 |
| `llm_bad_output` | 서버 | 지금 응답을 만들 수 없어요 | 답변을 정리하지 못했어요. 다시 시도해주세요. | 다시 시도 |
| `llm_timeout` | 서버 | 응답이 너무 오래 걸려요 | 질문을 짧게 줄이거나 다시 시도해보세요. | 다시 시도 · 메시지 수정 |
| `llm_busy` | 서버(503+Retry-After) | 지금 다른 요청을 처리 중이에요 | 잠시 후 다시 시도해주세요. | 다시 시도(`Retry-After` 동안 비활성, 남은 초 표시) |
| `llm_quota_exhausted` | 서버(503) | 지금은 AI 사용을 잠시 쉬어요 | 사용 한도에 가까워 잠시 멈췄어요. `details.resetAt`가 있으면 `{HH:mm}에 다시 쓸 수 있어요.` 없으면 `잠시 뒤에 다시 시도해주세요.` | 확인(재시도 비활성) |
| `rate_limited`, `details.kind:"day"` | 서버(429) | 오늘 쓸 수 있는 횟수를 다 썼어요 | `{HH:mm}에 다시 쓸 수 있어요. 그때까지 대화 내용은 그대로예요.` (`Retry-After`로 시각 계산) | 확인(재시도 비활성) |
| `rate_limited`, `details.kind:"burst"` | 서버(429) | 요청이 너무 많아요 | `{N}분 뒤에 다시 시도해주세요.` | 다시 시도(`Retry-After` 동안 비활성) |
| `rate_limited`, `details.kind:"busy"`/`scope:"global"` | 서버 | 지금 다른 요청을 처리 중이에요 | 잠시 후 다시 시도해주세요. | 다시 시도 |
| `validation_error` (`details.field:"message"`) | 서버(400) | 메시지가 너무 길어요 | `{2000}자 이하로 줄여주세요(현재 {m}자).` | 메시지 수정 |
| `validation_error` 그 밖 | 서버(400) | 메시지를 보낼 수 없어요 | 메시지 내용을 확인하고 다시 시도해주세요. | 메시지 수정 |
| `not_found` | 서버(404) | 이 프로젝트를 찾을 수 없어요 | 프로젝트 목록에서 다시 선택해주세요. | 확인 |
| 로그인 만료 `unauthorized`(401) | 서버 | **(T-6 master 결정)** 채팅 말풍선도 전역 배너도 쓰지 않고 **현재 앱의 로그아웃 처리와 같게 로그인 화면으로 보낸다**: `user=null`, `view='login'`, 안내 문구 `로그인이 끝났어요. 다시 로그인해주세요.`(현재 `index.html` `logout` 처리와 같은 문구) | 로그인 |
| `invalid_host`/`forbidden_origin` 등 그 밖 4xx | 서버 | 지금 응답을 만들 수 없어요 | 서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요. | 다시 시도 |

- 한도류(`llm_quota_exhausted`, `day`)는 **다시 시도를 비활성**하고 시각을 `<time>`으로 표시(designer 2.5). 시각은 서버 값(`Retry-After` 초 또는 `details.resetAt` epoch초)으로만 계산하고 화면이 추측하지 않는다.
- 같은 오류 3회 연속이면 `계속 실패하면 서비스 상태를 확인해주세요`(designer 2.5) 추가.
- **내부 정보 비노출**: 서버 `message`에 이미 내부 상세는 없지만 화면은 `requestId`·stderr 같은 것을 만들어 보여 주지 않는다.
- 401(T-6 결정): 채팅 요청이 401을 받으면 **진행 중 스트림을 abort하고 앱 전체를 로그아웃 상태로**(`useChatStore.reset()` 포함, `epoch` 증가) 로그인 화면으로 보낸다. 입력창 텍스트·대화는 로그아웃 처리에서 지워지는 현재 앱 동작을 따른다(보존하지 않음). `server/README.md`의 "401이면 로그인 화면으로"와 같다.

## 5. `epoch`와 `AbortController`

- `send`가 시작될 때 `epoch`와 `AbortController`를 함께 저장한다(`pendingCtl[pid]`).
- **abort 시점**: ① 로그아웃·`reset()`·**401 수신** ② 프로젝트 전환 ③ 컴포넌트 언마운트 ④ 사용자의 `중지`/`Esc` ⑤ 120초 안전 타임아웃. 모두 서버가 연결 끊김으로 프로세스를 종료한다.
- 이벤트 처리 때마다 `get().epoch !== epoch`이면 **무시**하고 리더를 닫는다(로그아웃 후 도착한 텍스트가 새 세션에 끼는 것 방지; 현재 `epoch` 규칙 확장).
- abort로 생긴 `AbortError`는 오류 말풍선을 만들지 않는다(①②③은 조용히, ④는 `stopped`, ⑤는 `llm_timeout` 문구).
- 같은 프로젝트에서 이미 `waiting/streaming`이면 새 전송은 막는다(현재 `pending` 규칙). 입력창은 활성 유지(designer 2.1)이며 응답 중 전송 시도는 `이전 응답이 끝나면 보낼게요`를 status로 알리고 **1개만 보관**했다가 `done` 직후 자동 전송한다(designer 2.8). 보관분은 오류·중지 시에는 입력창으로 되돌린다.

## 6. 입력창

- 글자 수 `{n}/2000`(designer 2.8, 90%↑ amber, 초과 red + 전송 비활성). **입력창에 `maxLength` 속성은 두지 않는다**(붙여넣기 초과를 잘라내지 않고 경고하기 위해, IME 조합 중 오동작 방지). 길이는 `onChange`에서 검사하고, 2000자는 전송 가능·2001자부터 "너무 길어요" 표시와 전송 비활성이다(frontend T-28·T-30 판단, 서버 상한 2000자는 그대로).
- `Enter` 전송(IME 조합 중 제외, 현재 코드 유지), `Shift+Enter` 줄바꿈. 보조 글 `Enter 전송 · Shift+Enter 줄바꿈`(designer 2.8).
- 전송 버튼: `waiting/streaming`에서는 `중지`로 교체(designer 2.3). 비었거나 초과면 비활성.
- `Esc`: 입력창 포커스 중 스트리밍이면 중지(이슈 패널 닫기와 충돌하지 않음, designer 4장).
- `placeholder-gray-500`(designer 2.8).

## 7. "온라인" 점과 `GET /api/chat/status`

헤더의 초록 점(현재 항상 켜진 장식)을 `status` 결과에 연결한다. **[제안, backend 구현]** 응답 `{available, mode:[…], queue, limits:{messageMax,historyMax,perDay}, notice, resetAt?}`.

| 상태 | 점·텍스트(sr-only) | 입력창 | 비고 |
|---|---|---|---|
| 확인 중(앱 시작 직후) | 회색, `연결 확인 중` | 활성(전송 시 서버가 판단) | 2초 안에 결과 없으면 확인 중 유지 |
| `available:true` | 초록, `온라인` | 활성 | |
| `available:false` | 회색, `AI 꺼짐` | 비활성 + 안내 줄 §10 `chat.disabled` | 서버에서 LLM이 꺼져 있거나 CLI 문제·쿨다운 중(`llm_unavailable`/`llm_quota_exhausted`) |
| 서버 없음(네트워크 오류) | 회색 + 전역 배너 `서버에 연결할 수 없어요`(designer 3.2) | 활성이되 전송 시 §4 네트워크 오류 | 데모 모드와 구분(§8) |

- 호출 시점: 앱 시작·로그인 직후 1회, 채팅 패널 포커스 시 1회, `available:false`이면 **60초 간격**으로만 재확인(자동 폴링 폭주 금지). `status`는 모델을 호출하지 않으므로 구독을 쓰지 않는다.
- 사용 한도 근접(서버가 선제 차단 임계 5시간 0.70/7일 0.75를 넘긴 상태 — 사용자 결정, `proxy-design.md` §9-2)이면 `available:false` + `resetAt`로 와서 점은 회색, 입력창 안내는 §10 `chat.quota`.

## 8. 데모 모드(서버 없음)와 "AI 꺼짐"의 구분

| | 데모 | AI 꺼짐 |
|---|---|---|
| 조건 | 화면이 서버 없이 열림(`file://` 또는 `/api/auth/me`가 네트워크 오류로 완전히 실패하고 이전에 로그인한 적이 없음) | 서버는 있고 로그인됨, `chat/status.available:false` |
| 표시 | 헤더 배지 `데모`, 목록 위 고정 안내(designer 2.7·09) | 점 회색 + 입력창 위 안내 줄 §10 |
| 동작 | 현재 목업 응답 유지(700ms, 스트리밍 연출 없음). **서버로 아무것도 보내지 않는다.** 말풍선 끝에 `(목업 응답)` 대신 배지 `데모` | 전송 비활성 |
- 데모 모드는 **화면 전용이며 서버 기능이 아니다.** 서버가 있는데 일시적으로 끊긴 경우는 데모가 아니라 §4 네트워크 오류다(배지 유무로 구분, designer 2.7).
- 데모 안내는 `file://`에서 쿠키 인증이 안 되는 현재 상태(서버 README)와 같은 상황이다.

## 9. 렌더링 규칙 (보안 요구, 변경 불가)

1. 말풍선은 **React 텍스트로만** 그린다(`whitespace-pre-wrap`). `dangerouslySetInnerHTML`·`innerHTML` 금지(security가 현재 0건임을 확인).
2. **마크다운·HTML 변환 금지**(굵게·목록·코드 블록·링크 포함). 이유: 이미지 `![](https://…?q=…)`로 컨텍스트 유출·추적, 링크 위장. 서버 프롬프트도 평문으로만 답하게 했다(`prompts.md`). designer 2.3·2.4의 "목록·굵게·코드블록 허용"과 "링크는 safeUrl" 문구는 **채택하지 않는다**(12장 불일치 2). 응답에 줄바꿈과 `1.` 같은 숫자 접두가 있어도 그대로 텍스트다.
3. 서버가 URL을 따로 내려주는 일은 없다. 모델이 쓴 `http…`는 링크로 만들지 않는다.
4. `done.footer`·`emergency`·오류 문구는 §10 상수만 쓰고, 서버가 준 문자열을 쓸 때도 텍스트로만(§4 마지막 줄 참고).
5. 사용자 입력도 텍스트로 표시(현재 동작).
6. `localStorage`/`sessionStorage`에 대화·한도 시각을 저장하지 않는다(현재 0건 유지). 첫 사용 고지의 닫힘 상태도 메모리에만 둔다.

## 10. 확정 문구 표

따옴표 안은 **한 글자도 바꾸지 않는다**. 톤은 designer의 `check-final-copy.md`(해요체, 단정·보증 금지, "참고용이에요") 와 같다.

| 키 | 위치 | 문구 | 비고 |
|---|---|---|---|
| `footer.camp` | 캠핑 안전 모드 `done.footer`(서버가 붙임) | `참고용이에요. 현장 판단과 기관 안내를 대체하지 않아요.` `위험 등급은 규칙(v0.2)으로 계산하며 가중치는 검증 전이에요. AI가 정하지 않아요.` `기상 기준은 기상청 특보 발표기준을 반영했어요.` | 세 문장을 줄바꿈으로 구분한 한 문자열. 점검 시안 결과 카드·페이지 footer(check-final-copy §1·§5)와 같은 문장이라 PRJ-5 확정 시 한 곳에서 바꾼다. 말풍선 아래 `text-xs text-gray-700 border-t` |
| `footer.planner` | 기획 도우미 | (없음, `footer:null`) | 면책은 첫 사용 고지와 입력창 아래 상시 보조 글로 충분 |
| `emergency.line` | 응급 응답 한 줄 | `위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.` | **master 결정**: 응급 시 이 한 줄만. 점검 카드의 위험 띠(check-final-copy §1)와 같은 문장. "안전해요/괜찮아요/문제없어요"류 보증 금지. 프롬프트(`prompts.md` §2.2·2.5 D)가 이 문장을 **그대로** 출력하도록 맞춤, 서버가 `done.text`가 이 문장과 일치하면 `emergency:true`를 줌 [제안] |
| `emergency.band` | `emergency:true`일 때 말풍선 아래 띠 | 위 한 줄과 같은 문장을 `rounded-lg bg-red-700 text-white font-bold px-3 py-2.5 text-sm`로 | 응급 말풍선은 한 줄이라 띠만 보여도 됨(말풍선 텍스트는 중복 표시하지 않고 띠로 대체) |
| `chat.notice` | 첫 사용 고지(입력창 위 한 줄 + `알겠어요` 닫기, 로그인 세션 동안 메모리에서만 닫힘 유지) | `입력한 내용은 외부 AI 서비스로 전송돼요. 개인정보는 입력하지 마세요.` | 서버 `status.notice`(`AI 서비스로 전송돼요. 개인정보를 입력하지 마세요.`)는 사용하지 않고 이 문구가 최종. api-proposal의 `notice` 필드는 이 문구로 맞출 것 |
| `chat.disabled` | AI 꺼짐 안내 | `기획 도우미가 꺼져 있어요. 서버에서 AI 사용을 켜면 쓸 수 있어요.` | 새 문구(designer에 없음) |
| `chat.quota` | 한도 근접으로 사용 불가 | `지금은 AI 사용을 잠시 쉬어요. {HH:mm}에 다시 쓸 수 있어요.` (시각 없으면 `잠시 뒤에 다시 쓸 수 있어요.`) | 새 문구 |
| `chat.queued` | 대기 순번 | `순서를 기다리고 있어요 ({n}번째)` | 새 문구. 말풍선 안 `text-xs text-gray-600` |
| `chat.waiting` / `chat.slow` | 응답 대기 | `작성 중…` / `조금 오래 걸리고 있어요…` | designer 2.2 그대로 |
| `chat.stopped` | 중지 | `응답을 멈췄어요` | designer 2.3 |
| `chat.cut` | 끊김 | `응답이 중간에 끊겼어요` | 새 문구(designer 2.5에 없음) |
| `chat.truncated` | 길이 제한 | `길이 제한으로 여기까지만 보여드려요` | 새 문구 |
| `chat.queuedSend` | 응답 중 전송 시도 | `이전 응답이 끝나면 보낼게요` | designer 2.8 |
| `refusal.guide` | 거절 안내(앱이 덧붙이는 부분) | `다른 방식으로 물어보시거나, 캠핑 안전 점검과 관련된 질문을 해주세요.` | designer 2.6. 거절 말풍선 제목 `이 요청은 도와드리기 어려워요.`와 함께. `done.refusal:true`일 때 사용(§12 불일치 3) |
| `refusal.119` | 안전 관련 거절 | `긴급할 때는 119에 연락하세요` | designer 2.6. 응급 한 줄(`emergency.line`)을 쓸 때는 이 문장 대신 그 한 줄만 |
| `demo.banner` | 데모 고정 안내 | `데모 응답이에요. 입력한 내용은 서버로 보내지 않고 실제 AI와도 연결되지 않아요.` | designer 2.7 |
| `demo.badge` | 헤더 배지 | `데모` | designer 2.7 |
| 오류 제목·본문 | §4 표 | §4 표 | |
| 입력창 | placeholder / 보조 / 글자 수 | `메시지를 입력하세요…` / `Enter 전송 · Shift+Enter 줄바꿈` / `{n}/2000` | designer 2.8 |

**서버가 직접 만드는 문구(화면이 바꿀 수 없음)**: 거절 문장(모델이 씀), 응급 한 줄(프롬프트가 고정), `footer.camp`. 서버 쪽 정의는 `prompts.md`와 `api-proposal.md`에 있으며 본 표와 같게 맞춘다.

## 11. 접근성 요약 (designer 문서 우선)

- 메시지 목록 `role="log" aria-live="polite" aria-relevant="additions"`, 스트리밍 말풍선 `aria-busy`, 낭독은 완료 때 한 번. 오류 말풍선 `role="alert"`, 거절·정보는 일반 항목.
- 대기 순번·한도 안내·`chat.queuedSend`는 `role="status"` 한 곳에서만 갱신(live 영역을 늘리지 않는다: designer 서문).
- 비활성 버튼은 이유를 `aria-describedby`로 연결(`한도`, `대기`).
- 응급 띠는 `role="alert"`가 아니라 말풍선과 함께 낭독(중복 낭독 방지); 단 `emergency:true`이면 `aria-live="assertive"`로 한 번 알려도 된다(결정은 designer).

## 12. designer 시안·api-proposal과의 불일치 목록

| # | 항목 | designer(news-chat-states / 시안) | 서버·api-proposal | 이 명세의 결정 |
|---|---|---|---|---|
| 1 | 한도 초과 | 429 하나, 제목 `오늘 사용량을 다 썼어요`, `{HH:mm}`(06 시안 `15:30`) | 서버 한도가 두 종류: 우리 쪽 `rate_limited`(429, 분·일·동시)와 구독 한도 `llm_quota_exhausted`(503, 사용률 임계) | 제목·본문을 **종류별로 나눔**(§4). 06 시안은 `day` 종류에 해당. 새 시안 필요: `llm_quota_exhausted`(`지금은 AI 사용을 잠시 쉬어요`), `burst`, `busy`(designer에 요청) |
| 2 | 마크다운 | 2.3·2.4 "목록·굵게·코드블록 허용, 링크는 http(s) safeUrl" | 평문만(`prompts.md`), 마크다운 금지(security T6) | **평문 텍스트만**. designer 문서 2.3 해당 줄 수정 필요(master 경유) |
| 3 | 거절 표시 | 2.6 별도 정보 톤 말풍선(`08-refusal`) | 서버에 거절 표시가 없었음 | **master 결정(T-6): 정보 톤 거절 말풍선 유지.** 구현 방식 [제안]: 프롬프트가 거절 답변 첫 줄에 `[거절]`을 쓰고 서버가 지운 뒤 `done.refusal:true`(prompts §1.1·§2.2 [거절], §4-2). 모델이 마커를 지키는지는 호출 시험을 안 해 **[미확인]**; 못 지키면 일반 말풍선으로 보일 뿐이다 |
| 4 | 시간 초과 기준 | 8초 안내, **30초에서 시간 초과**(2.2) | 서버 첫 출력 30초·전체 90초, 평균 3~11초 [실측] | 화면 자체 30초 타임아웃 **없음**. 8초 안내만 채택. 서버 `llm_timeout`을 기다림(안전망 120초) |
| 5 | 응답 중 입력 | 입력 활성, 응답 중 전송은 큐 1개 | 서버는 사용자당 동시 1 | 화면 큐 1개를 `done` 직후 자동 전송(§5). 서버 `busy` 오류는 거의 안 나옴 |
| 6 | `다시 생성`·`복사` | 2.4 도구 줄 | 서버에 별도 API 없음(같은 질문 재전송) | 첫 버전 **생략 가능**(designer 6장 열린 질문 2는 master 결정). 넣는다면 `다시 생성` = 마지막 사용자 메시지로 새 요청, 이전 응답은 이력에서 교체 |
| 7 | 긴 응답 접기 | 20줄 이상이면 접기 | 서버가 1,500자에서 자르므로 약 20줄 이내가 보통 | 접기는 **불필요에 가까움**(1,500자 제한). 넣을 경우 `truncated` 안내와 충돌하지 않게 |
| 8 | 401 | 전역 배너, 입력 보존(designer 3.2) | `server/README.md`·현재 앱: 로그인 화면으로 | **master 결정(T-6): 로그인 화면으로 + 안내 문구**. designer 3.2의 401 배너 행은 채택하지 않음(designer 문서 정정 필요) |
| 9 | 119 문구 | 2.6: 안전 관련 거절에 `긴급할 때는 119에 연락하세요` 고정 | 점검 카드(check-final-copy)는 `위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요.`, 응급 응답 master 결정은 "119 한 줄" | 채팅 응급 한 줄은 **점검 카드와 같은 문장**(`emergency.line`). designer 2.6의 짧은 문장은 거절 안내용 `refusal.119`로만 유지 |
| 10 | 서버 notice | — | `chat/status.notice`가 영어식 문장 제안 | §10 `chat.notice`로 통일, api-proposal 수정함 |
| 11 | footer 문구 | — | 내가 T-1에서 쓴 임시 문구 `…위험 규칙 v0.2는 검증 중이에요.` | designer의 점검 시안 문장 3개로 교체(§10), prompts·api·proxy 수정함 |
| 12 | 상태 점 | 장식 | status 연동 [제안] | §7 신규. designer 시안에 회색 점(꺼짐) 없음 → 시안 요청 |
| 13 | 모델명·민감정보 | — | 이메일·PC 사용자명이 모델 컨텍스트에 있음(수용+마스킹, 사용자 결정) | 화면은 서버가 마스킹한 `done.text`만 표시. 화면이 따로 이메일을 지우지는 않는다 |

## 13. 확인 못 한 것

- 서버 엔드포인트·`done.emergency`·`rate_limited.details.kind`·`llm_quota_exhausted.details.resetAt`·`status` 응답 필드는 **제안만 있고 구현이 없다**(내가 직접 호출해 본 것이 아님). 최종 필드는 backend 구현 때 확정.
- `done` 직후 서버가 보내는 필드 이름은 SSE 샘플이 없어 `api-proposal.md` 기준이다. CLI 실측([실측])은 CLI→서버 구간뿐이다.
- 응급 한 줄을 모델이 **글자 그대로** 출력하는지는 호출 시험을 하지 않아 [미확인](사용자 결정으로 호출 안 함). 서버가 `done.text`를 정규화해 일치하지 않아도 `emergency:true`를 주는 대체 설계(키워드 사전 검사)를 둘지는 backend·master 판단.
- 디자인 시안 SVG 텍스트는 문서 `news-chat-states.md`와 같은지 대조했으나 PNG 렌더링·색 대비를 직접 보지 않았다.
- 한글 IME에서 `maxLength`·`onChange` 길이 검사 동작은 실제 브라우저로 확인하지 않았다.
- React 렌더 성능(`requestAnimationFrame` 모으기)의 필요성은 추정이다(델타 약 90개/응답 [실측], 부담은 작아 보임).

## 14. 화면 쪽 시험 항목 (스텁 서버 사용, 구독 호출 없음)

`stub-test-spec.md`의 스텁과 목 서버로: ① `queued`→`meta`→`delta`×N→`done`에서 말풍선이 `done.text`로 교체되고 `footer`·`emergency` 표시 ② `data:`에 `\n\nevent: done`이 들어 있어도 가짜 `done`이 안 생김(스텁 8번) ③ 중간 끊김 → 오류 말풍선 + 이력 제외 ④ 로그아웃 중 응답 → 새 세션에 안 섞임(`epoch`) ⑤ 프로젝트 전환 → abort ⑥ §4 표의 모든 code별 문구 ⑦ 입력 2,000자 경계·IME ⑧ `<script>`·마크다운 이미지가 텍스트로만 보임 ⑨ 서버 없음/데모 구분 ⑩ 응답 중 전송 큐 1개.
