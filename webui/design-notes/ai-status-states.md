# AI 꺼짐·한도·오류 상태 일람 (T-18)

채팅·제안·설계·개발 화면에서 서버가 내려줄 수 있는 AI 관련 상태를 한 장 표로 모았다. 문구는 `agent/frontend-chat-spec.md` §4·§10, `agent/frontend-proposal-spec.md`, 기존 시안(`svg/`)에서 그대로 가져왔다. 없던 시안 7장만 새로 그렸다(`svg/ai_status_states.py`). 시안 총 96쌍.

표기: **굵은 시안 이름**은 이번에 추가. `[제안 문구]`는 기존 문서에 없어서 내가 정한 문구(master 확인 필요).

## 1. 한 장 표

| 상태 | 서버 신호 | 채팅 | 제안 | 설계 | 개발 |
|---|---|---|---|---|---|
| AI 꺼짐 | 503 `llm_unavailable`, `chat/status.available:false` 또는 `enabled=false` | `chat/16-ai-off` ("기획 도우미가 꺼져 있어요" · 서버에서 AI 사용을 켜면 쓸 수 있어요. 회색 점·입력 비활성) | **`proposal/18-ai-off`** ("AI 제안이 꺼져 있어요" `[제안 문구]`) | **`pipeline/d09-ai-off`** ("AI 설계가 꺼져 있어요" `[제안 문구]`) | **`pipeline/v13-ai-off`** ("AI 개발이 꺼져 있어요" `[제안 문구]`) |
| 연결 확인 중(상태 응답 전) | `GET chat/status` 대기 | `chat/17-checking` | 해당 없음(제안 화면은 상태 점이 없음) | 〃 | 〃 |
| init 검사 실패·서비스 문제 | 503 `llm_unavailable`, `internal_error`, 5xx. 서버가 init 격리 검사(fail-closed)에서 요청을 거절한 경우도 같은 코드 | **`chat/18-error-server`** ("지금 응답을 만들 수 없어요" · 서비스에 문제가 생겼어요. 잠시 후 다시 시도해주세요.) | **`proposal/20-error-server`** ("제안을 만들지 못했어요" · 같은 본문) | **`pipeline/d09-ai-off`** 아래쪽 빨간 상자("설계를 만들지 못했어요" · 같은 본문 + 아무것도 저장되지 않았어요) | `pipeline/v09-failed` 3번째 상자("개발을 이어갈 수 없어요" · 서버에 연결하지 못했어요) |
| 형식 오류 | 502 `llm_bad_output` | **`chat/19-error-bad-output`** ("지금 응답을 만들 수 없어요" · 답변을 정리하지 못했어요. 다시 시도해주세요.) | `proposal/03-failed` ("AI의 답이 약속한 형식과 달라서 쓰지 않았어요") | `pipeline/d05-failed` 1번째 상자(같은 문구 + 아무것도 저장되지 않았어요) | 개발은 파일을 만드는 방식이라 형식 오류 화면이 없음. 실패는 `v09-failed` 로 |
| 시간 초과 | 504 `llm_timeout` | `chat/07-error-timeout` ("응답이 너무 오래 걸려요") | `proposal/03-failed` 와 같은 화면(`prop.failed`) | `pipeline/d05-failed` 2번째 상자("설계가 너무 오래 걸려 멈췄어요", 2분) | `pipeline/v09-failed` 1번째 상자(15분 `[가정]`) |
| 구독 한도 근접(5시간 0.70 / 7일 0.75, 서버가 미리 막음) | 503 `llm_quota_exhausted` + `details.resetAt` | `chat/11-quota-exhausted`(시각 있음), `chat/12-…-no-time`(없음). 다시 시도 비활성 | **`proposal/19-quota`** ("지금은 AI 사용을 잠시 쉬어요" · 15:30에 다시 받을 수 있어요) | `pipeline/d06-limit` | `pipeline/v11-limit` 1번째 상자 |
| 하루 횟수 소진 | 429 `rate_limited`, `details.kind:"day"` | `chat/06-error-rate-limit` | `proposal/04-limit`(하루 5회) | `pipeline/d12-limit-day`(하루 3회, T-22에서 추가) | `pipeline/v11-limit` 2번째 상자(2번 `[가정]`) |
| 잠깐 요청이 많음 | 429 `kind:"burst"` + `Retry-After` | `chat/13-burst`(남은 초 카운트다운) | 제안 화면에는 burst 화면이 없음(제안은 하루 5회·동시 1만 있음) | 〃 | 〃 |
| 대기열·동시 처리 중 | 503 `llm_busy`(+`Retry-After`), 429 `kind:"busy"`/`scope:"global"`, SSE `queued` | `chat/14-busy-queue`(순서 표시, 입력 가능), `chat/15-busy-retry`(다시 시도) | `proposal/15-busy`("이전 요청이 끝난 뒤에 다시 눌러주세요") | 설계 전용 화면 없음. `proposal/15` 와 같은 문구를 쓰는 것을 제안 | `pipeline/v11-limit` 3번째 상자("다른 개발이 진행 중이에요") |
| 서버 전체 하루 상한 | 429 `scope:"global"` | 사용자 일일 문구와 구분 없음 → §3 질문 2 | 〃 | 〃 | 〃 |
| 뉴스 없음 | 409 `no_news`·`no_new_clusters` | 해당 없음 | `proposal/16-no-news`, `proposal/05-empty` | 해당 없음 | 해당 없음 |
| 네트워크 끊김 | 브라우저 `fetch` 실패 | `chat/05-error-network` | 전역 배너 `banner/01-server-down` | 〃 | 〃 |
| 로그인 만료 | 401 | 로그인 화면으로(`banner/03-session-expired`) | 〃 | 〃 | 〃 |

## 2. 설계 원칙(새 시안이 따른 것)

1. **색만으로 구분하지 않는다.** 꺼짐은 파랑(안내 `indigo-50/200/800`), 문제는 빨강(`red-50/300/800`)이고 모두 제목 글자로도 구분된다.
2. **꺼짐은 오류가 아니라 안내 톤.** 사용자가 잘못한 것도 서버가 고장 난 것도 아니라 설정 상태이기 때문이다. 채팅의 `chat.disabled` 와 같은 파란 상자.
3. **막힌 버튼은 이유 옆에 둔다.** 꺼짐·한도에서는 시작 버튼이 비활성이고 같은 화면에 이유가 보인다. 한도는 시각을 함께 적는다(서버 `resetAt`·`Retry-After`로만 계산, 화면이 추측하지 않음).
4. **저장 여부를 적는다.** 설계 실패는 "아무것도 저장되지 않았어요". 프로젝트·설계·이슈는 그대로라고 안내한다.
5. **한도 두 종류(5시간·7일)는 화면에서 구분하지 않는다.** 서버는 어느 창인지 문구로 내려주지 않고 `resetAt` 하나만 준다. 사용자에게 필요한 것은 "언제 다시 되는가"뿐이라 화면 하나로 충분하다.
6. 접근성: 오류 상자 `role="alert"`, 꺼짐·한도 안내 `role="status"`, 비활성 이유는 `aria-describedby`. 포커스는 `다시 시도`처럼 안전한 동작에 둔다(스펙 `frontend-chat-spec.md` §11).

## 3. master에게 묻는 것

1. (**해결, T-22**: 설계 하루 3회 — `design-agent-spec.md` §6, 시안 `d12`) 설계 단계의 일일 한도가 명세에 없다고 봤으나 있었다. 개발은 하루 2번 `[가정]`인데 설계는? 제안 5회와 따로 세는지 정해야 `d06-limit` 에 "오늘 횟수" 줄을 넣을지 정할 수 있다.
2. **서버 전체 하루 상한**(`api-reference.md` 69행: 서버 전체 하루 100회)에 걸렸을 때 `rate_limited`의 `kind`·`scope` 값이 무엇인지, 사용자 문구를 따로 둘지. 지금은 사용자 일일 문구("오늘 쓸 수 있는 횟수를 다 썼어요")를 그대로 쓰는 것을 제안한다.
3. 제안·설계·개발의 "AI 꺼짐" 문구 3개(`[제안 문구]`)가 괜찮은지. 채팅의 `chat.disabled` 문구를 단계 이름만 바꿔 썼다.
4. 설계·개발 단계에도 채팅처럼 `status`로 꺼짐을 **미리** 알려줄지(버튼 비활성) 아니면 눌렀을 때 503을 받고 안내할지. 시안 `d09`·`v13` 은 미리 아는 경우로 그렸다. 후자라면 `d09` 아래쪽 빨간 상자 모양이 된다.

## 4. 정리한 것

- `chat/07-error-timeout` 설명의 "(30초)"는 낡은 표기였다. 명세 §12-4 에 따라 화면에는 자체 30초 타임아웃이 없고 서버 `llm_timeout`을 기다린다. 설명을 `(llm_timeout)`으로 고쳤다(그림은 그대로).
- 채팅 말풍선 안 오류 본문이 줄 끝에 마침표 하나만 남는 문제를 `msg_box(ww=)` 옵션으로 새 시안 두 장에만 풀었다(기존 시안은 그대로).

## 5. 추가·변경 파일

- 새 시안 7쌍: `svg/chat/18·19`, `svg/proposal/18~20`, `svg/pipeline/d09·v13`
- 생성기: `svg/ai_status_states.py`(새), `svg/build_states.py`(exec 한 줄, `msg_box` 옵션)
- `svg/manifest.json`·`svg/README.md`: 96쌍(= svg = png = README 행, 검사함)
