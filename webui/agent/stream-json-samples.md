# `claude -p` 실제 출력 형식 샘플 (T-3 시험, 2026-12-06, Claude Code 2.1.337)

개인 정보·경로·ID는 `…`로 지웠다. 필드는 실제 출력에서 옮겼고, 값이 긴 것은 줄였다. 전체 인자 조합은 proxy-design.md §1과 §11(실측 결과).

## 호출 방식 (실제로 동작한 것)
- stdin에 UTF-8 텍스트를 쓰고 닫으면 프롬프트로 읽힌다(인자 없음).
- 시스템 프롬프트는 `--system-prompt <여러 줄·따옴표·한글 포함 3KB>` 인자로 정상 전달(Windows, 리스트 인자).
- 최소 환경변수(`SystemRoot, USERPROFILE, HOME, APPDATA, LOCALAPPDATA, TEMP, TMP, PATH, HOMEDRIVE, HOMEPATH`)만으로 구독 로그인 동작. `apiKeySource:"none"`.
- 종료 코드 0, stderr 비어 있음. 소요 3~11초(출력 길이에 따라; 3글자 답 3.3~5.3초, 800자 답 8~11초).

## 줄 종류 (한 줄 = JSON 1개)
`system:init` → `system:status`(requesting) → `stream_event`(message_start, content_block_start, **content_block_delta** × N, content_block_stop, message_delta, message_stop) 사이에 `assistant`(누적 메시지)와 `system:thinking_tokens`가 섞임 → `rate_limit_event` → `result`.
`--include-partial-messages`가 있으면 `text_delta`가 토큰 묶음 단위로 온다(800자 답에 90개 안팎).

### init (필드 요약)
```json
{"type":"system","subtype":"init","cwd":"…","session_id":"…","tools":[],"mcp_servers":[],"model":"claude-sonnet-5-5",
 "permissionMode":"dontAsk","slash_commands":[],"apiKeySource":"none","claude_code_version":"2.1.337",
 "agents":["claude","Explore","general-purpose","Plan","web-fetch"],"skills":[],
 "plugins":[{"name":"cc-plugin-agents-md","path":"builtin","source":"cc-plugin-agents-md@builtin"}, …],
 "capabilities":[…25개…], "analytics_disabled":false, "served_by_anthropic":true, …}
```
- `--safe-mode`만 쓴 경우 `plugins`에 사용자 설치 플러그인(`superpowers`, path가 홈 아래)이 **6개째로 나타났다**. `--restricted --setting-sources ""`를 더하면 사라지고 `path:"builtin"` 5개만 남는다.
- `agents`는 내장 서브에이전트 이름 5개가 항상 나온다(도구가 없어 실행 못 함). 

### 텍스트 증분
```json
{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"2"}},"session_id":"…","parent_tool_use_id":null,"uuid":"…","written_at":"…"}
```
`assistant` 줄의 `message.content`에는 `thinking`(빈 문자열+서명)과 `text` 블록이 따로 온다(`--effort low`에서도 thinking 블록이 올 수 있음).

### 한도 정보 (모델 호출마다 1줄)
```json
{"type":"rate_limit_event","rate_limit_info":{"status":"allowed","resetsAt":<epoch초>,"rateLimitType":"five_hour",
 "overageStatus":"rejected","overageDisabledReason":"org_level_disabled","isUsingOverage":false,
 "unifiedWindows":{"five_hour":{"utilization":0.17,"resetsAt":…,"status":"allowed"},"seven_day":{"utilization":0.6,"resetsAt":…,"status":"allowed"}}}}
```
`utilization`은 0~1 비율로 보인다(시험 시점 5시간 창 0.17, 7일 창 0.60 — 모두 이 시험 이전 사용량 포함). 한도 소진 시 `status`가 어떻게 바뀌는지는 일부러 유발하지 않아 **확인 못 함**.

### result (성공)
```json
{"type":"result","subtype":"success","is_error":false,"result":"<최종 텍스트>","stop_reason":"end_turn","num_turns":1,
 "duration_ms":9242,"duration_api_ms":9035,"total_cost_usd":0.0216,
 "usage":{"input_tokens":…,"cache_creation_input_tokens":…,"output_tokens":…,…},"modelUsage":{…},"permission_denials":[],
 "terminal_reason":"completed","session_id":"…"}
```
`total_cost_usd`는 정가 환산 추정이다(구독에서는 실제 청구 아님, `costBasis:"list"`). 시험 7회 합계 약 $0.05.

### 오류 (존재하지 않는 모델명 시험)
- 종료 코드 **1**, stderr 한 줄(`[claude-code:unrecognized_model] {"model":"…","query_source":"sdk"}`), stdout에는 init·status·`assistant`(model:`<synthetic>`)·`result`가 온다.
- `result`: `"is_error":true`, **`"subtype":"success"`(!)**, `"terminal_reason":"api_error"`, `"api_error_status":404`, `result`에 영어 안내문, `total_cost_usd:0`.
- 즉 **`subtype`으로는 오류를 구분할 수 없고 `is_error`와 `terminal_reason`·`api_error_status`·종료 코드로 판단**해야 한다. 오류 문구는 영어이므로 화면에 그대로 보내지 않는다.
