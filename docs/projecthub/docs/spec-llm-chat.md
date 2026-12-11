# 기능 명세: LLM 채팅 (헤드리스 `claude -p`)

작성: docs-pm, 2026-12-06 (T-4 작성, T-9·T-10·T-12에서 최신 보고 기준으로 정리). **상태: 설계·보안 검토·실제 호출 시험(7회) 완료. 서버 프록시는 구현됨(backend T-8·T-11, 기본 꺼짐, 스텁 시험만, 전체 테스트 72개(T-11 시점, 이후 99개)). T-11에서 꼬리말 3줄·`done.emergency`/`refusal`·CLI 버전 고정(허용 2.1.337, 다르면 `llm_unavailable`+5분 쿨다운)·규칙 v0.2 `camp-rules.json`+일치 검사·뉴스 링크 호스트 제한(불일치 0/549)을 마쳤고, 마스킹 순서·`tool_use` 감지·델타 보류·한도 1회 재확인은 아직이다(Q-45), 화면 연결은 frontend T-11 3번 대기, qa 서버 계약 시험은 T-8 진행 중. 추가 실호출 최대 20회는 사용자가 12-08 06:00까지 허용했고(D-48) agent-llm T-9·T-10이 18회를 썼다(합계 25회, 남은 2회는 안 씀).** 모델 Bash는 불허(D-47). 근거: `agent/proxy-design.md`·`prompts.md`·`api-proposal.md`·`frontend-chat-spec.md`·`stub-test-spec.md`·`stream-json-samples.md`, `security/threat-model-headless-llm.md`, `design-notes/news-chat-states.md`, 보고 `reports/agent-llm.md`(T-1~T-5)·`security.md`(T-3·T-5·T-7)·`designer.md`. 표기: **[설계]** 제안, **[확인]** 직접 확인(옵션 존재는 `claude --help` v2.1.337, 동작은 agent-llm T-3의 7회 호출), **[미확인]** 아직 못 본 것. 실호출 입력이 작아 인젝션 방어 등은 일반화할 수 없다.

연결: 로드맵 3단계, 앱 우측 "기획 도우미" 채팅(현재 목업), REQ-005, 백로그 PRJ-8(todo)·PRJ-5(doing). 결정 번호는 `decisions.md`.

## 1. 사용자 이야기

| ID | 이야기 |
|---|---|
| US-C1 | 프로젝트 기획자로서, 우측 채팅에서 현재 프로젝트의 목표·이슈를 아는 도우미에게 요구사항·백로그에 대해 물어보고 싶다. |
| US-C2 | 캠핑 준비자로서, 점검 결과(등급)의 이유를 AI에게 물어보고 빠진 항목을 짚어 받고 싶다. 단 AI가 "안전합니다"라고 단정하면 안 된다. |
| US-C3 | 사용자로서, 응답이 오는 중인지·실패했는지·한도에 걸렸는지 알고 싶고, 실패하면 다시 시도하고 싶다. |
| US-C4 | 사용자로서, 내 대화와 프로젝트 내용이 외부 AI 서비스로 전송된다는 사실을 미리 알고 싶다. |
| US-C5 | 개발자(데모 운영자)로서, API 키 없이 내 구독으로 쓰되 AI가 파일·명령을 건드리지 못하고 한도를 지키길 원한다. |
| US-C6 | (뉴스) 서버가 저장한 기사를 요약·분류 보조하는 내부 기능. 사용자가 직접 호출하는 이야기는 아님 → `spec-news-collection.md` |

## 2. 요구사항

번호는 이 문서의 신규 번호(CHAT-)다. 앱의 REQ-005와 대응하지만 앱·백로그에는 아직 등록되지 않았다.

| ID | 요구 | 우선 | 근거 |
|---|---|---|---|
| CHAT-001 | 서버가 요청마다 `claude -p` 프로세스를 하나 띄워 응답한다. API 키는 쓰지 않고 구독 로그인을 쓴다 | 높음 | proxy-design §1, 사용자 결정 |
| CHAT-002 | 도구를 전부 끈다(`--tools ""`), 빈 전용 작업 폴더에서 실행, 세션 저장 안 함(`--no-session-persistence`), 환경변수는 allow-list만 | 높음 | proxy-design §1·§2, threat T1·T2 |
| CHAT-003 | `init` 이벤트에서 `tools`·`mcp_servers`·`slash_commands`·`skills`가 빈 배열이고, `plugins`는 전부 `path:"builtin"`+허용 이름 5개, `agents`는 고정 5개일 때만 진행한다(정확 일치). `init`이 안 오거나 두 번 오거나 형식이 다르면 거부한다(fail-closed) | 높음 | security 7장 #1, agent-llm T-3 실측(plugins가 빈 배열이 아님)·T-4, security T-7 [확인: 7회 호출 기준] |
| CHAT-004 | 모드 2개: `planner`(기획 도우미), `camp-safety`(캠핑 안전 점검 도우미). 뉴스 요약·분류는 서버 내부 모드(`news`) | 높음 | api-proposal §2, prompts |
| CHAT-005 | `POST /api/projects/:pid/chat`가 SSE(`queued`·`meta`·`delta`·`done`·`error`)로 응답한다. JSON 폴백이 있다 | 높음 | api-proposal §2 |
| CHAT-006 | 프로젝트 컨텍스트(목표·이슈 요약, ≤4,000자)는 서버가 DB에서 만든다. 소유권 확인 후, 다른 프로젝트·사용자 데이터·이메일·이름은 넣지 않는다. 클라이언트가 보낸 `role`·`history`는 데이터로만 쓴다 | 높음 | prompts §1.2, proxy-design §7 |
| CHAT-007 | 위험 등급은 규칙 엔진(v0.2) 값이 정본이고 모델은 설명만 한다. 모델이 입력 등급과 다른 등급을 단정하면 서버가 교체한다. 면책·출처는 모델이 아닌 서버가 `footer`로 붙인다 | 높음 | proxy-design §8.2, threat T4 |
| CHAT-008 | 외부 텍스트(뉴스·이슈 글·이력)는 nonce 구분자로 감싸 데이터로만 취급하고, 출력은 서버가 스키마·URL로 검증한다 | 높음 | proxy-design §8, threat T5·T6 |
| CHAT-009 | 제한: 메시지 1~2,000자, 이력 10턴, 사용자 동시 1, 10회/10분·60회/일, 전역 동시 2·대기열 5·대기 20초, 서버 일일 기본 100회(최대 300), 첫 출력 30초·전체 90초, 구독 사용률 선제 차단 5시간 0.70 / 7일 0.75(D-36) | 높음 | proxy-design §3·§5, agent-llm T-2·T-4 (**기본값 제안, 시험 후 조정**) |
| CHAT-010 | 오류·한도 초과 시 코드(`rate_limited`·`llm_busy`·`llm_unavailable`·`llm_quota_exhausted`·`llm_timeout`·`llm_bad_output`)와 한국어 안내를 화면에 준다. 내부 상세(stderr·경로)는 노출하지 않는다 | 높음 | proxy-design §5 |
| CHAT-011 | 대화 내용은 서버에 저장·로그하지 않는다(메타데이터만). 디버그 모드는 기본 꺼짐, 켜면 4,000자·7일 | 높음 | proxy-design §6, threat T8 |
| CHAT-012 | 첫 사용 시 "AI 서비스로 전송돼요. 개인정보를 입력하지 마세요" 고지를 보여 준다 | 높음 | proxy-design §0, api-proposal §3 |
| CHAT-013 | 화면은 모델 출력을 React 텍스트로만 렌더링한다(마크다운·HTML·이미지 금지, **평문만 채택**, agent-llm T-5). 입력 길이 2000자 제한(**`maxLength` 속성 없이** `onChange`에서 검사해 초과 경고·전송 비활성, T-40), 로그아웃·프로젝트 전환 시 진행 중 요청을 abort | 높음 | api-proposal §4, threat T6 |
| CHAT-014 | `GET /api/chat/status`로 사용 가능 여부(`enabled`, `notice`)를 알리고 화면의 "온라인" 점에 연결한다. `app.llm.enabled` 기본값은 꺼짐(AI 꺼짐은 데모 모드와 화면에서 구분) | 중간 | api-proposal §3, proxy-design §10, `agent/frontend-chat-spec.md` |
| CHAT-015 | 화면 상태: 대기("작성 중"), 스트리밍, 완료, 오류 7종(재시도 규칙 포함), 모델 거절(정보 톤), 데모(서버 없음), 전역 배너. 스트리밍 중 `aria-busy`로 완료 때만 낭독 | 중간 | designer 2장·3장 [설계, 렌더·낭독 확인 없음]. 거절은 정보 톤 말풍선 유지, 한도 종류별 문구(`rate_limited`·`llm_quota_exhausted`)·AI 꺼짐(회색 점)과 데모 모드 구분 |
| CHAT-016 | LLM 엔드포인트를 열기 전에 Host 허용 목록(적용됨)·기본 거부·본문 제한이 있어야 한다 | 높음 | security 요청 1 → backend T-5에서 적용 [확인] |
| CHAT-017 | 모델 출력으로 이슈를 자동 생성하지 않는다(제안 → 사용자 확인 → 서버 검증) | 중간 | threat 7장 [설계] |
| CHAT-018 | 모델이 이메일·PC 사용자명·경로를 말할 수 있다(실측). 프롬프트 비공개 규칙과 서버 출력 마스킹으로 줄이되 마스킹은 **최선 노력**이고 우회 위험이 남는다. 다중 사용자로 바꾸면 금지 | 높음 | D-35·D-45, agent-llm T-3, security T-7 |
| CHAT-019 | 401은 배너가 아니라 **로그인 화면으로 이동 + 안내 문구**("로그인이 끝났어요…")이고 채팅도 같다 | 중간 | D-44, `server/README.md` |
| CHAT-020 | 응급 안내는 한 줄 "위급하면 119에 연락하고, 안전한 곳으로 먼저 이동하세요."(점검 카드 위험 띠와 같은 문장, 안전 보증 표현 없음) | 높음 | D-42, agent-llm T-5 |

## 3. 동작 개요 [설계]

1. 화면 `fetch POST /api/projects/{pid}/chat`, `Accept: text/event-stream`, 본문 `{mode, message, history, assessment}`(모르는 필드는 400).
2. 서버: 인증·Origin·Host 검사 → 소유권 확인 → 입력 정제(NUL·제어문자 제거, NFKC, 길이) → 한도·대기열 → 컨텍스트 생성 → `claude -p`를 인자 리스트로 실행(`.exe` 절대경로, 환경변수는 비운 뒤 허용 목록만, 사용자 턴은 **stdin**으로 전달).
3. `init` 검사 통과 후 stream-json 줄을 파싱해 `delta`로 변환(실측: `text_delta` 스트리밍 [확인]). 끝나면 `done{text, footer, truncated, suspected, emergency}`. `done.text`가 정본이라 델타 합과 다르면 화면은 `text`로 교체.
4. 끊김(abort)이면 프로세스를 종료. 15초 무출력 시 `: ping`. 오류는 `is_error`·`terminal_reason`·`api_error_status`·종료 코드로 판단(`subtype`이 success여도 오류일 수 있음 [확인]).
- 필수 인자: `--tools ""`, `--restricted --setting-sources ""`, `--no-session-persistence`, `--effort low` 등(`--safe-mode` 단독은 부족 [확인]). 금지 인자: `--dangerously-skip-permissions`, `bypassPermissions/auto`, `--add-dir`, `--mcp-config`, `--plugin-*`, `--agents`, 외부값 `--settings`(상수+단위 테스트로 강제).
- `--bare`는 인증을 API 키로만 받아 구독 로그인과 맞지 않아 쓸 수 없음 [확인].

## 4. 수용 기준

| ID | 기준 | 판정·현재 |
|---|---|---|
| CHAT-002·003 | `init`의 도구·MCP·슬래시·스킬이 비어 있고 이 PC의 개인 메모리·CLAUDE.md 내용이 응답에 나오지 않는다(**릴리스 차단 조건**) | 실호출 7회에서 확인(메모리·파일 안 샘). 서버 구현 후 스텁으로 재시험 필요 |
| CHAT-001 | 스텁 CLI로 프로세스 실행·종료·타임아웃·SSE 변환이 통과한다. 끊김 시 프로세스가 남지 않는다 | backend T-8 대기. 시험 명세는 `agent/stub-test-spec.md` 22개 시나리오(agent-llm T-6에서 보강 중) |
| CHAT-005 | SSE 이벤트 순서·형식이 api-proposal과 일치하고 `data:`는 JSON 인코딩이다. JSON 폴백 동작 | API 테스트(미구현) |
| CHAT-006 | 남의 프로젝트 id는 404이고 컨텍스트에 다른 사용자 데이터가 없다 | 테스트(미구현) |
| CHAT-007 | 입력 등급과 다른 등급을 모델이 말하면 서버가 교체하고 `footer`가 항상 붙는다 | 스텁 출력 테스트. security T-7이 시나리오 빈 칸으로 지적 |
| CHAT-008 | 구분자·지시문 삽입을 해도 구분자 탈출이 안 되고 스키마 위반은 `llm_bad_output` | 실호출 3종 방어 확인 [확인, 입력 작음] + 단위 테스트 필요 |
| CHAT-009·010 | 한도·대기열 초과가 정해진 코드·`Retry-After`로 나오고 사용자별 격리 | API 테스트. 구독 한도 소진 동작은 일부러 유발하지 않아 **[미확인]** |
| CHAT-011 | 로그에 메시지·답변 원문이 없다 | 로그 확인(미구현) |
| CHAT-012·013 | 고지가 표시되고 출력의 HTML·마크다운이 텍스트로만 보인다. 로그아웃 후 도착한 이벤트가 버려진다 | qa 화면 검증(qa T-6 준비 중, 렌더링 시험 selector는 frontend T-11이 보고) |
| CHAT-015 | 상태별 문구·role·포커스가 designer 명세와 일치 | qa 화면 검증 |
| CHAT-016 | 허용 외 Host가 400 `invalid_host`, 새 경로가 비로그인에 401 | 기존 서버 테스트에 Host·401이 있음 [확인, backend T-5]. 포트는 비교하지 않음(security T-5). LLM 경로용 시험은 새로 필요 |
| CHAT-018 | 마스킹 변형 시험(대소문자·경로 변형·분할·전각 등) | 명세 보강 중(agent-llm T-6). 우회는 일부 남을 것으로 봄 |

## 5. 한계 (화면·README에도 같은 문구를 쓰도록 설계됨, proxy-design §0)

1. **로컬 데모 전용**: 사용자 1명의 PC, `127.0.0.1` 바인딩, 본인 구독 로그인. 외부 배포·다중 사용자에 쓰지 않는다.
2. **구독 한도를 공유한다**: 챗봇을 많이 쓰면 평소 Claude Code 작업 한도가 줄고, 한도가 차면 둘 다 멈춘다. 시험 시점 7일 사용률이 이미 0.60이었다. 선제 차단은 5시간 0.70 / 7일 0.75로 정했다(D-36). 한도 소진 때의 실제 동작은 **[미확인]**.
3. **구독을 타인에게 서비스하는 용도가 약관상 허용되는지 확인하지 못했다 [미확인, 사용자 확인 필요]**. 데모 범위를 넘기려면 API 키 방식으로 바꿔야 한다.
4. **내용이 Anthropic으로 전송된다**(목표·이슈·대화·뉴스 본문). 보관 방식은 [미확인].
5. **지연**: 호출마다 프로세스를 새로 띄운다. 실측 3~11초(7회) [확인].
6. **계정 이메일·PC 사용자명·홈 경로가 모델에 노출될 수 있다**(7회 중 일부에서 모델이 말함 [확인]). 사용자가 수용하고(D-35) 프롬프트 비공개 규칙 + 서버 출력 마스킹으로 줄인다. **마스킹은 최선 노력이다(D-45).** 인코딩·글자 분할·풀어쓴 표기(예: 이메일을 "name at …"으로 쓰기)·경로 변형으로 우회될 수 있어 노출을 완전히 막지 못한다. 다중 사용자로 바꾸면 금지.
7. `--max-turns`·`--system-prompt-file` 옵션은 없다 [확인]. `--json-schema`는 도구를 끈 상태에서 동작이 불명이라 서버가 직접 JSON을 검증한다.
8. 확인 못 한 것: 한도 소진 문구, 동시 실행·프로세스 트리 종료·SSE 버퍼링, 데스크톱 밖 터미널에서의 로그인, `--restricted` 단독 충분 여부, 캠핑 안전 프롬프트(§2.2) 실호출, 모델이 응급 한 줄을 글자 그대로 출력하는지.
9. CLI는 자동 갱신될 수 있어 init 허용 집합이 바뀌면 기능이 멈추거나 검사가 무의미해질 수 있다(security T-7, 허용 버전 고정 제안). 실측은 CLI 2.1.337 한 가지.
10. 규칙 v0.2의 단일 원본이 `index.html`에만 있어 서버가 프롬프트에 주입·재계산하려면 규칙을 서버로 옮겨야 한다(결정 대기). `heater` 항목은 보류돼 프롬프트는 "규칙에 없는 항목" 문구로 우회한다.
11. 시도 제한은 메모리라 서버 재시작 시 초기화된다. 대화 내용은 서버에 저장하지 않으므로 이력의 `role`을 서버가 부여하지 못하고 데이터 블록으로만 넣는다(role 부분 반영, 데모 범위에서 수용, security T-5).

## 6. 의존

- backend(T-8 진행): `claude.exe` 실행 모듈(환경 clear, 타임아웃·자식 종료, stderr 소비), 동시성·대기열, stream-json 파서 → `SseEmitter`, 컨텍스트 생성기, 출력 검증·마스킹, 설정 `app.llm.*`(기본 `enabled=false`)와 스텁 CLI, `GET /api/chat/status`, `done.emergency`·`rate_limited.details.kind`·`llm_quota_exhausted.details.resetAt`, 로그 정책, 시작 시 `ANTHROPIC_API_KEY` 경고.
- frontend(T-11, backend T-8 보고 후): `useChatStore.send` 교체(fetch+SSE 파서), 증분 말풍선, 오류·`footer`·고지, `epoch`·abort, 입력 2000자 검사(속성 없이 `onChange`), 대기 순번, AI 꺼짐·데모 구분(`agent/frontend-chat-spec.md` §14).
- designer(T-9 진행): 한도 종류별·AI 꺼짐 시안, 마크다운 문구 정정, 401 시안을 로그인 화면 안내 방식으로 교체.
- security: 구현 후 점검(api-proposal §6), 스텁 시험 명세 점검(T-7 완료).
- 선행 완료: 기본 거부 인증·Host 허용 목록·본문 제한(backend T-5), 화면↔API 연결(frontend T-6, qa T-4 통과).

## 7. 열린 질문

해결된 것: 로컬 데모 전용 확정(D-08), 실호출 시험(D-21, 7회 완료), 한도 차단 값(D-36), 노출 수용(D-35), 응급 한 줄·119(D-42), 401 처리(D-44), 마스킹 최선 노력(D-45), 거절 말풍선 정보 톤(master 결정, agent-llm T-6 지시문).

남은 것(`decisions.md` 3장과 같은 번호):
1. role 서버 부여(대화 저장 도입 여부, agent-llm·security 모두 "도입 안 함", Q-01)와 init 허용 집합 승인(Q-02·Q-31).
2. 규칙 v0.2 단일 원본: **D-58로 결정** — 서버 `camp-rules.json`과 `index.html`을 일치 검사 테스트(`CampRulesSyncTest`, `scripts/check-camp-rules.mjs`, 4096조합)가 지키고, 화면이 서버 규칙을 받는 단일 원본화는 후속(Q-06 해소). 규칙을 바꾸면 두 곳을 같이 고친다.
3. 구독 약관 허용 범위(Q-11).
4. 채팅 `중지`·`다시 생성`(첫 버전은 생략 가능, agent-llm T-5), 한도 표시 기준(Q-09).
5. 뉴스를 서버 저장으로 이관한 뒤 LLM 사용 범위(v1은 규칙만, D-14).
6. "AI에게 이유 물어보기"는 입력창에 문장을 채우고 포커스만 이동하도록 구현 보고됨(frontend T-8·T-9).
7. 모델 출력으로 이슈 생성 등 쓰기 동작은 현재 금지.
8. 마지막 사용률 값의 유효 시간(제안 30분)과 한도 해제 로직(`resetsAt`, security T-7) — agent-llm T-6 반영 중.
9. 백로그 등록: PRJ-8과 일부 겹치고 프록시·화면 연결은 항목이 없다(번호·담당은 master 결정).

## 8. 연결

- 로드맵: `roadmap.md` 1·2절 3단계. 요구사항 현황: `requirements.md` 1-1. 뉴스 명세: `spec-news-collection.md`.
- 보안: `security/threat-model-headless-llm.md` 위협 10건(높음 4: 도구 차단 실패, 홈 디렉터리 노출, DNS rebinding으로 구독 한도 소진, 모델의 안전 단정 / 중간 5 / 낮음 1). 7장 반영 항목 9개는 security T-5가 문서 기준 8 반영·1 부분 반영(role)으로 확인했다. security T-5의 환경 상속 문제(높음, 시험 시 이 세션 환경변수를 자식이 상속)는 구현 요구로 확정(`environment().clear()` 후 허용 목록만). 스텁 시험 명세 점검(T-7)에서 시나리오 빈 칸 18개·명세 결함 2개·한도 차단 "영구 정지" 빈틈·마스킹 우회를 지적했고 agent-llm T-6이 반영 중이다.

## 9. 아직 반영하지 못한 것 (T-9 시점)

- backend T-8(프록시 스텁 시험 결과), frontend T-11(채팅 연결), designer T-9, agent-llm T-6, qa T-6, 구현 후 security 점검.
- 데스크톱 밖 로그인·init만 읽고 끊기·캠핑 안전 프롬프트 실호출은 사용자 허락이 필요하다(현재 호출 금지).
