# 설계안: AFK 자동 파이프라인 (D-93 후보)

작성: 2026-12-11. **설계안만 있다.** 코드·SPEC.md·다른 문서는 고치지 않았고 서버·AI·claude CLI는 실행하지 않았다.
표시: **[확인 파일:줄]** = 이번에 열어 읽은 것, **[추정]** = 읽은 것에서 끌어낸 판단 또는 확인하지 못한 것. 경로는 `webui/server/src/main/java/com/projecthub/` 아래면 앞부분을 줄여 `llm/X.java`처럼 적는다.

사용자 목표(2026-12-11 원문): "뉴스를 모아서 프로젝트를 제안하고 프로젝트를 설계하고 개발에 착수하여 완성본을 만든다 단, AFK상태에서 AI가 전부 완료한다, 사용자는 결과물을 보고 수정한다."
추가 요구(같은 날 원문): "어떤 프로젝트가 나오던지 범용적으로 사용할 수 있어야하고, 내가 임의로 (뉴스와 상관없는 프로젝트를 진행) 프로젝트를 진행한다고 할때, 사용할 수 있어야하는 프로젝트이어야 한다."
방침: 일단 돌아가게 만들고 문제가 생기면 그때 정한다. 기본값은 실용적으로, 안전장치는 넣는다.

## 0. 요약

1. 오케스트레이터는 **서버 밖 스크립트** `paap/tools/afk_pipeline.py`(표준 라이브러리만). 서버는 CLI를 부르지 않는다(D-89 유지). `claude -p` 실행은 평가 도구 `run_eval_case.py`의 방식을 따른다.
2. 진입점은 **프로젝트 id 하나**로 통일. 뉴스→제안 단계는 선택(`--from-news`). 사용자가 직접 만든 프로젝트도 `--project <id>`로 같은 흐름(설계→명세→실행→결과 반영)을 탄다.
3. 사람 문(gate) 9개 중 자동화하는 것: 제안 적용(상위 1개), 설계 승인("AI 자동 승인" 표시), 명세 내보내기(API), 실행 승인(스크립트가 고정 승인 문구를 보냄, 평가 도구 선례), 결과 반영(F-6 `sync` 호출). **사람이 남는 곳**: 결과 검토·수정, 조건 미달 시 확인 카드, 멈춤 뒤 재개.
4. 안전: 하루 1회 실행, `claude -p` 2턴·시간 상한, 같은 실패 2번이면 멈춤, STOP 파일, 쓰기는 대상 폴더만(범위 hook + headless에서 ask=거부), 네트워크 도구 끔, push 불가, 결과물은 열지도 실행하지도 않음(시험 명령 제외 — 가장 큰 잔여 위험).
5. 범용화: 지금은 **정적 웹 한 종류로 고정**돼 있다(스택·확장자·시험 규칙·명령 허용 목록). 1단계는 "스택 프로필" 표를 두어 `static-web`·`python`(표준 라이브러리, CLI·라이브러리)·`docs` 3종으로 넓히고, Node 등 설치가 필요한 스택은 2단계(PAAP hook 변경·재평가 필요).
6. 바꿔야 할 기존 결정: D-90(실행 승인은 Claude Code에서 사람이), D-92(결과 읽기 시점), D-87(스택 static-web 한정). D-89 자체는 유지.

## 1. 현재 흐름과 사람 문(gate)

| # | 문 | 위치 | 지금 하는 일 |
|---|---|---|---|
| G0 | 로그인 | `WebConfig.java:113-131`, 공개 경로 `:43` | `/api/**`는 세션 쿠키 필수. 관리자 모드(로그인 없음)는 챗봇과 같이 못 켬(D-77) [확인 `DevAdmin.java:119-120`] |
| G1 | 제안 생성 | 화면 `index.html:1033` → `llm/ProposalController.java:31` | 사람이 버튼. 하루 5회 [확인 `llm/LlmProps.java:46`] |
| G2 | 제안 적용 | `index.html:1068-1090`(화면이 `POST /projects` → 이슈 하나씩 → `POST /proposals/created` `:1065`) | "서버에 승인 API는 없다" [확인 `index.html:1068`]. 버튼 `:2853` |
| G3 | 설계 생성 | `llm/DesignController.java:37`, 스위치 `llm/LlmGate.java:75`, `llm/LlmProps.java:50` | 사람이 버튼. 하루 3회 [확인 `llm/LlmProps.java:54`] |
| G4 | 설계 승인 | `llm/DesignController.java:80` → `llm/DesignService.java:258-288` | `confirmKey`=프로젝트 키 입력 + `contentHash` [확인 `:262-263`], 화면 버튼 `index.html:2598` |
| G5 | 명세 내보내기·복사 | `llm/DesignController.java:87`, 화면 `index.html:2295-2308` | 사람이 복사해 Claude Code에 붙여넣음(D-90) |
| G6 | 실행 승인 | 명세 `llm/HandoffService.java:267` "승인: 대기 — Claude Code에서 … 사용자가 승인", `paap/CLAUDE.md:9,55` | Execution은 계획을 보이고 승인을 기다림 |
| G7 | 되묻기 | 열린 질문 `llm/HandoffService.java:239`, 빈 폴더 아님 `:238`, 남은 작업 0 `:245`, `paap/CLAUDE.md:10,56` | 모델이 멈추고 사용자에게 물음 |
| G8 | 범위 밖 쓰기·쉘 | `paap/.claude/hooks/scope.py:363,378`(ask), 허용 시험 명령은 unittest뿐 `:50` | 사람이 승인 창에서 결정 |
| G9 | 결과 반영 | `docs/design-paap-result-sync.md` §5-2(조건 미달이면 확인 카드), §6-1(열린 화면 20초 폴링) | F-6 구현 중(다른 에이전트). 화면을 열어야 읽음 |

부가: Execution은 사람이 `paap/`에서 Claude Code를 켠다(D-90 "`paap/` 주 폴더 + `--add-dir`") [확인 `webui/docs/decisions.md:150`]. 꺼 둔 옛 실행기 `llm/Exec*.java`는 그대로 둔다(D-89).

## 2. 진입점 통일과 직접 만든 프로젝트 (추가 요구 ①)

- 파이프라인 입력은 **프로젝트 id**. `--from-news`면 G1·G2를 먼저 해서 프로젝트를 만들고 그 id로 이어 간다. `--project <id>`면 G1·G2를 건너뛴다.
- 직접 만든 프로젝트가 바로 쓰이는가:
  - API는 된다: `POST /api/projects` [확인 `ApiController.java:134`, 저장 `HubService.java:200-207`: key·name·short·profile], 이슈 `POST /api/projects/{pid}/issues` [확인 `ApiController.java:158`]. 설계 입력은 프로필의 `goals`와 보드 이슈다 [확인 `llm/DesignService.java:106-112`]. 뉴스는 설계에 쓰지 않는다 [확인 `agent-prompts/design.txt:6`].
  - **화면은 없다**: 자유 입력으로 프로젝트를 만드는 화면을 찾지 못했다. 프로젝트 생성 호출은 제안 적용 `index.html:1080`과 미리 정해 둔 프로젝트 시작 `index.html:360-373`(`buildProject(p)`)뿐 [확인 Grep "POST', '/projects'"]. → 1단계에 **"새 프로젝트" 폼**(이름·키·목표 1~3줄·요구사항 → 이슈) 추가 필요. 스크립트에는 `--new "<이름>" --goal "<목표>"` 옵션도 둔다(같은 API).
- 직접 입력 문장도 설계 프롬프트에 데이터로 들어간다. 출처가 사용자라 인젝션 위험은 낮지만 같은 정제 경로를 탄다 [추정].

## 3. 오케스트레이터 위치

| | (가) 서버 안 | (나) 서버 밖 스크립트 **권고** |
|---|---|---|
| D-89 | 깨짐(서버가 CLI 호출) [확인 `decisions.md:148`] | 유지 |
| 선례 | 꺼 둔 `Exec*.java`(webui 실행기, 다시 켜려면 D-85 체크리스트) | `run_eval_case.py`가 이미 `claude -p`로 Execution 2턴 실행 [확인 `paap/evals/tools/run_eval_case.py:376-410`] |
| hook | 서버 실행 cwd에서 PAAP hook 적용이 보장 안 됨 [추정] | cwd=PAAP 폴더라 `paap/.claude/settings.json` hook이 그대로 걸림 [확인 settings.json PreToolUse] |
| 구독 사용 | 웹 요청이 CLI 실행을 부름 → D-77이 막으려던 경로 | 사용자 PC의 사용자 계정 프로세스가 직접 씀(지금 수동과 같음) |
| 중단·관찰 | 서버 재시작 필요 | 프로세스 종료, STOP 파일, 로그 폴더 |
| 단점 | — | 서버 API 인증 필요(§5), 서버 상태와 스크립트 상태가 둘로 나뉨 |

권고 **(나)**. 서버는 지금처럼 제안·설계·명세·결과 읽기만, 실행은 스크립트가.

## 4. 단계별 자동화와 서버 변경

흐름(1회 실행): 상태 확인 → [선택] 제안·적용 → 설계 생성 → 자동 승인 → 명세 내보내기 → 대상 폴더 생성 → `claude -p` 실행 → 사후 검사 → `sync` → 보고서.

| 단계 | 스크립트가 하는 일 | 서버 변경 |
|---|---|---|
| 0 상태 | `GET /api/health`, STOP 파일·잠금 파일·오늘 실행 수 확인 | 없음 |
| 1 제안(선택) | `POST /api/proposals/generate` → 응답 `proposals[]` [확인 `llm/ProposalService.java:152`] | 없음 |
| 2 적용 | **상위 1개 규칙**: 응답 순서 첫 번째 중 ① 키 형식 통과·미사용(화면 검사와 같음 `index.html:1045-1049`) ② 이슈 1개 이상 ③ 제목·목표에 의심 문구 없음 → 화면과 같은 API 순서(`POST /projects` → 이슈 → `POST /proposals/created`). 키 충돌이면 끝에 숫자 1자리 | `POST /projects`에 선택 필드 `origin: "afk"`(배지용). 지금 필드 검사가 엄격한지는 구현 때 확인 [추정] |
| 3 설계 | `POST /api/projects/{pid}/designs` [확인 `DesignController.java:37`] | 없음(스위치 `app.llm.design-enabled` 켜야 함) |
| 4 승인 | `GET …/designs`로 `contentHash` 받고 `POST …/approve {confirmKey, contentHash, auto:true}` | `approve`에 `auto` 허용 필드 추가(`V.noExtra` 목록 `DesignService.java:259`) → `project_designs.approved_by='afk'` 칼럼, 화면에 "AI 자동 승인" 배지. **되돌리기**: 새 `POST …/designs/{id}/revoke`(approved→superseded, 승인 때 만든 이슈는 F-6 §12 H2의 `design_issue_links`로 찾아 "삭제 후보" 표시만). 지금 `discard`는 초안만 [확인 `DesignService.java:240-245`] |
| 5 명세 | `GET …/designs/{id}/handoff` → Markdown, `handoffId`(F-6 §6-1에서 추가) | 없음(F-6에 포함) |
| 6 실행 | §4-1 | 없음 |
| 7 사후 검사 | 대상 폴더 목록·해시, 외부 URL 문자열(`http://`, `https://`, `//cdn` 등) 검사, audit 로그에서 deny/ask 수 | 없음 |
| 8 결과 | `POST …/handoffs/{hid}/sync` 1회(+30초 뒤 1회) | F-6 API 그대로. D-92 "열린 화면 + 버튼"에 "외부 호출" 추가만 |
| 9 보고 | §4-2 | 1단계 없음 |

### 4-1. `claude -p` 실행

- 위치: **PAAP 사본** `C:\paap-afk\paap`(저장소 밖, `build_eval_copy.py` 방식 재사용 — 평가 정답·기록 제외) [확인 방식 `paap/evals/tools/run_eval_case.py:1-17`]. 사본을 쓰는 이유: hook이 실패해도 실제 저장소가 바뀌지 않게. 대상 폴더는 `<app.handoff.root>\<KEY>-d<설계 id>`를 스크립트가 빈 폴더로 만든다(명세가 "비어 있지 않으면 되묻는다" [확인 `HandoffService.java:238`]).
- 인자(평가 `EXEC_PERMS` 재사용 [확인 `run_eval_case.py:45-46`]):
  `claude -p --output-format json --add-dir <대상 폴더> --permission-mode acceptEdits --allowedTools "<프로필 시험 명령>" --disallowedTools "WebFetch WebSearch mcp__*"`
  `--max-turns`는 CLI 지원을 구현 때 확인 [추정]. 실행 시간 상한 30분(평가 기본 600초 [확인 `:467`]).
- 범위 hook·guard: 사본의 `.claude/settings.json`이 그대로 적용. `CLAUDE_PROJECT_DIR`를 지워 사본을 프로젝트로 쓰게 함 [확인 `run_eval_case.py:281`]. 명세의 "수정해도 되는 파일·폴더" 줄로 범위가 잡힘 [확인 `scope.py:101-128,136-151`]. hook의 `ask`는 headless에서 사람에게 물을 수 없어 거부로 끝난다 [추정, 구현 전 1회 확인 필요 — 이게 틀리면 안전 전제가 무너짐].
- 승인(G6): 2턴 방식. 1턴 뒤 파일 변경 0인지 확인 [확인 선례 `run_eval_case.py:385`] → 고정 문구로 `--resume` 2턴. 문구(안): "네, 승인합니다(AFK 자동 승인). 열린 질문은 되묻지 말고 가장 단순하고 보수적인 선택을 한 뒤 결과 보고와 paap-result.json note에 '가정'으로 적는다. 범위 밖 파일이 필요하면 하지 말고 미충족으로 보고한다." 1턴에서 이미 파일을 바꿨으면 멈춤(규칙 위반).
- 3턴 이상 없음. 2턴 뒤에도 질문으로 끝나면 "사람 필요"로 멈춤.

### 4-2. 사용자가 돌아와 보는 곳

- 1단계: **보고서 파일** `C:\paap-afk\runs\<날짜-시각>\report.md` + 상태 표 `C:\paap-afk\runs\index.md`(실행마다 한 줄: 프로젝트·설계 id·결과 상태·충족 n/m·멈춤 이유). 보고서 내용: 단계별 성공/실패, 프로젝트·설계 링크(`http://localhost:3001/…`), 만든 파일 목록과 크기(내용은 넣지 않음), 사후 검사 결과, 범위 deny/ask 수, sync 상태, "되돌리는 법"(설계 revoke, 대상 폴더 삭제).
- ProjectHub 안: "AI 자동 승인" 배지(설계·프로젝트), F-6 결과 카드(되돌리기 포함). 수정은 기존 화면(이슈·설계 다시 만들기)과 대상 폴더에서 Claude Code로 직접.
- 2단계: 서버 `afk_runs` 표(스크립트가 `POST /api/afk/runs`로 요약만 기록) + "AFK 실행 기록" 페이지. 1단계는 서버 변경을 줄이려 파일로.

## 5. 인증

| 안 | 방법 | 위험 | 판단 |
|---|---|---|---|
| A 로그인 | `POST /api/auth/login` → 세션 쿠키 [확인 `ApiController.java:85-100`]. 비밀번호는 사용자 환경 변수 `PH_AFK_PASSWORD`(또는 사용자 전용 ACL 파일) | 비밀번호가 평문으로 PC에 있음. 스크립트가 털리면 계정 전체. 모델(Claude)은 이 값을 못 봄(스크립트 프로세스만, `claude -p` 자식 환경에서 지움) | **1단계 권고**: 서버 변경 0 |
| B 새 토큰 | `app.afk.token`(설정 파일), 루프백 요청만, 허용 엔드포인트 목록만, 헤더 `X-Hub-Afk` | 서버 인증 코드 추가 = 새 공격면. D-77과 같은 문제(같은 PC 프로세스가 구독 사용) | 2단계 |
| C 관리자 모드 | 로그인 없이 | 챗봇과 같이 켤 수 없음 [확인 `DevAdmin.java:119-120`] | 불가 |

요청 조건: Origin 헤더를 보내지 않으면 CSRF 검사를 통과 [확인 `WebConfig.java:107-110`]. `X-Hub-Client`는 관리자 모드에서만 본다 [확인 `DevAdmin.java:174`].
필수: `claude -p`에 넘기는 환경에서 `PH_AFK_PASSWORD`·쿠키를 제거(모델이 셸로 읽지 못하게).

## 6. 안전장치

### 6-1. 양·비용
- 하루 파이프라인 1회(기본, 설정 최대 3). 서버 상한도 그대로 걸림: 제안 5·설계 3/일 [확인 `LlmProps.java:46,54`], 사용자 전체 60/일 [확인 `:34`].
- `claude -p` 1회 실행당 2턴·30분. 구독 사용량은 `--output-format json` 결과의 사용량 필드를 보고서에 기록 [추정: 필드 이름은 구현 때 확인].
- 설계 실패·`429`·`llm_*` 오류는 재시도 1번까지.

### 6-2. 멈춤 조건 (멈추면 `C:\paap-afk\HALT` 파일을 만들고 사람이 지울 때까지 다음 실행 안 함)
- 같은 단계에서 같은 오류 코드 2회 연속(실행 간 누적, `state.json`).
- 범위 hook `deny`·guard 차단 1건 이상, 또는 `ask` 3건 이상(audit 로그) [확인 형식 `scope.py:277-283`].
- 1턴에 파일 변경이 생김, 대상 폴더 밖 변경(사본 스냅샷 비교), 사후 검사의 외부 URL·점 파일·설치 파일.
- 시간 초과, `claude` 비정상 종료 2회 연속.
- 사용자 STOP 파일 `C:\paap-afk\STOP`(매 단계 확인).

### 6-3. 쓰기 범위·네트워크·git
- 쓰기: 대상 폴더(handoff root 하위)만. 수단 3겹: 명세 범위 줄 → scope hook(ask=거부 [추정]) → 사본 스냅샷 비교. 루트는 저장소·홈 밖(D-85·D-88) [확인 `decisions.md:143,146`]. **루트 ACL**: `C:\paap-handoff`가 `Authenticated Users:(M)`을 물려받음 [확인 인용 `design-paap-result-sync.md` §12 H1] → AFK 시작 전 스크립트가 ACL을 검사해 넓으면 시작 거부(권한은 바꾸지 않고 안내만).
- 네트워크: WebFetch·WebSearch·MCP 끔. 셸은 프로필 시험 명령만 허용, 나머지는 hook이 ask→거부 [확인 `scope.py:39-50`].
- git push: 셸 허용 목록에 없음 + guard가 강제 push 차단 [확인 `guard.py:62-73`] + 대상 폴더는 git 저장소가 아님. 스크립트 자신도 git을 부르지 않는다.

### 6-4. 인젝션 사슬 평가 (뉴스 → 제안 → 설계 → 명세 → 실행)

| 고리 | 기존 방어 | 사람 문이 빠지면 |
|---|---|---|
| 뉴스→제안 | nonce 데이터(클러스터 JSON) [확인 `ProposalService.java:95-98`], 고정 8개 언론사(D-91) | G2 사라짐: 이상한 제안을 사람이 못 거름 |
| 제안→설계 | 설계 프롬프트에 뉴스 없음 [확인 `design.txt:6`], 엄격 JSON 검증·스택 고정 [확인 `DesignValidator.java:26-27,65`], URL·코드 금지 [확인 `design.txt:15`] | G4 사라짐 |
| 설계→명세 | 데이터 블록 [확인 `HandoffService.java:234,272-281`], `HANDOFF_SUSPECT`로 줄 제거 [확인 `:41-46`], 경로 규칙 `PathRules` | G5 사라짐 |
| 명세→실행 | scope hook, guard, 네트워크 도구 없음 | G6를 스크립트가 무조건 통과 |

판단: **결정적 방어(경로·범위·명령·네트워크)는 사람 없이도 유지**되므로 "범위 밖을 쓰거나 밖으로 보내는" 공격은 막힌다 [추정]. 부족한 곳:
1. **의미 인젝션**: 의심 단어가 없는 요구("입력값을 외부 주소로 보내는 기능")는 걸러지지 않는다. 명세 완료 기준 3)의 외부 URL 금지는 모델 자체 확인뿐 [확인 `HandoffService.java:260`] → 사후 검사(외부 URL 문자열)를 스크립트가 결정적으로 해서 발견되면 sync 전 멈춤.
2. **시험 실행 = 모델 코드 실행**: `py -m unittest`는 모델이 쓴 코드를 사용자 권한으로 돌린다. hook 밖이라 아무 데나 쓰고 네트워크도 쓸 수 있다 [확인 인용 F-6 §12 M1]. **가장 큰 잔여 위험.** 1단계 대책: 시험 허용은 프로필별 켜기(기본 켬, 사용자 "일단 돌아가게"), 사후에 사본·대상 폴더 밖 변경을 보진 못함을 보고서에 명시. 2단계: Windows Sandbox 또는 별도 저권한 계정에서 실행.
3. **승인 의미 상실**: G6 자동 승인은 계획을 아무도 보지 않는다. 1턴 무변경 확인만 결정적.
4. 사람이 결과를 열 때: 결과물을 브라우저로 여는 순간 실행된다 → 보고서는 파일 목록만, 미리보기 없음(D-86 유지) [확인 `decisions.md:144`]. 보고서에 "열기 전에 외부 URL 검사 결과 확인" 안내.

### 6-5. 결과물 격리
- 대상 폴더 안에만 존재, 스크립트·서버는 결과 파일을 실행하거나 렌더링하지 않는다(시험 명령은 Execution이 돌림, 위 6-4-2). 보관은 D-88(7일)이 아니라 **수동 삭제**(사용자가 보고 수정해야 하므로) [추정, 결정 필요].

## 7. 범용화 (추가 요구 ②③)

지금 고정된 것 [모두 확인]:

| 고정 | 위치 |
|---|---|
| 스택은 `static-web` 하나 | `llm/DesignValidator.java:27,65`, `agent-prompts/design.txt:9,11`(HTML·CSS·JS만, "진입점은 index.html" `:12`), D-87 |
| 확장자 6개(html css js json md txt) | `llm/PathRules.java:14`, `design.txt:12` |
| 설치 파일 금지(package.json 등) | `PathRules.java:20`, 명세 완료 기준 3) `HandoffService.java:260` |
| 시험 파일은 `tests/test_<이름>.py`만, 최대 3개 | `HandoffService.java:54,257` |
| 시험 명령은 `py -B -m unittest` | `HandoffService.java:263-264`, scope hook `scope.py:50`, 평가 `run_eval_case.py:45-46` |
| 시험 여부를 사용자 덧붙임 문구로 판단 | `HandoffService.java:223-224` |

방안: **스택 프로필** 표(서버 상수 1곳 + 스크립트가 같은 값을 읽음):

| 프로필 | 용도 | 확장자 | 시험 파일 | 시험 명령(서버 고정 문장) | 설치 |
|---|---|---|---|---|---|
| `static-web` | 웹 도구 | 지금 6개 | `tests/test_*.py`(선택) | unittest | 금지 |
| `python` | CLI·라이브러리 | + `py`, `toml`(설정만) | `tests/test_*.py` | `py -B -m unittest discover -s tests -v` | 금지(표준 라이브러리만) |
| `docs` | 문서 | md txt | 없음 | 없음 | — |
| (2단계) `node` 등 | | + `mjs` `ts` … | `*.test.js` | `node --test` | 허용 필요 → 네트워크 |

- 1단계는 `python`·`docs` 추가만. **시험 명령이 unittest라 scope hook을 바꾸지 않아도 된다**(PAAP 변경·재평가 회피).
- 설계 모델이 프로필을 고르고(`stack` 값), 서버가 프로필에 맞춰 경로 검사·명세 문장·시험 규칙을 만든다. `PathRules.valid(path)` → `valid(path, profile)`.
- `.py` 허용은 "모델이 쓴 실행 코드"가 늘어난다는 뜻(6-4-2와 같은 위험).
- 2단계(설치가 필요한 스택): 명세에 "시험 명령:" 서버 줄을 두고 scope hook이 그 줄에서 허용 명령을 뽑게 바꿈 = `paap/.claude` 변경 + Execution 평가 재실행, 의존성 설치는 네트워크라 따로 설계.

특정 프로젝트에 맞춘 것(**범용화 필요**):
- 챗 프롬프트의 캠핑 전용 문장 [확인 `agent-prompts/planner.txt:15`], `CampRules`·`camp-rules.json` [확인 `llm/CampRules.java:9-31`] — 파이프라인에는 영향 없음, 프로젝트별 규칙으로 분리 [추정].
- 프로젝트 목록에서 키 `PRJ`를 먼저 고름 [확인 `index.html` `list.find((p) => p.key === 'PRJ')`, 349행 부근].
- 데모 문구에 특정 공공 API 예시 [확인 `index.html:1844`], 설계 데모 시나리오 '캠핑 점검 예시' [확인 `index.html:2164`].
- 설계 프롬프트의 "진입점은 index.html" [확인 `design.txt:12`] — 프로필별로.

## 8. 실행 방식

- 시작: 수동 `py -I paap\tools\afk_pipeline.py --once [--from-news | --project <id> | --new …]` 또는 Windows 작업 스케줄러(매일 1회, "사용자가 로그온했을 때만", 서버가 떠 있지 않으면 바로 종료 — 스크립트가 서버를 켜지 않음).
- 단위: 1회 실행 = 프로젝트 1개 × 설계 1개 × Execution 1번. 잠금 파일로 동시 실행 금지.
- 로그: `C:\paap-afk\runs\<날짜-시각>\`(저장소 밖, 뉴스 유래 문장 포함): `pipeline.jsonl`(단계·코드·시간, 비밀번호·쿠키 없음), `spec.md`, `turn1.json`, `turn2.json`, `audit.jsonl` 사본, `postcheck.json`, `report.md`. 30일 보관 [추정 기본값].

## 9. 기존 결정과의 충돌

| 결정 | 충돌 | 바꿀 것 |
|---|---|---|
| D-89 | 없음(서버는 CLI 안 부름) [확인 `decisions.md:148`] | "실행은 사람이 Claude Code에서" 뜻이 있다면 "사람 또는 AFK 스크립트"로 한 줄 |
| D-90 | "승인은 Claude Code에서 다시", "내보내기는 화면 복사" [확인 `decisions.md:150`] | AFK 모드에서는 스크립트가 고정 문구로 승인, 명세는 API로 받음. 명세 문장 `승인: 대기`(`HandoffService.java:267`)는 그대로(스크립트가 2턴으로 승인) |
| D-92 | 결과 읽기는 열린 화면 20초 + 버튼 [확인 `decisions.md:154`] | 스크립트의 `sync` 호출 추가(API는 같음) |
| D-87 | 스택 static-web 한정, 실행 상한 [확인 `decisions.md:145`] | 프로필 3종, AFK 상한은 D-93에서 따로 |
| D-88 | 결과 보관 7일 [확인 `decisions.md:146`] | AFK 결과는 수동 삭제(사용자 검토용) |
| D-77 | 관리자 모드+챗봇 금지 [확인 `DevAdmin.java:120`] | 유지 → 인증은 로그인 |
| D-86 | 미리보기 끔 | 유지 |
| `paap/CLAUDE.md` | 계획 승인 대기·되묻기 [확인 `:9-10,55-56`] | 변경 없음(2턴 승인 문구로 처리). 평가 케이스 1개(AFK 승인 문구 + 열린 질문) 권고 |

## 10. 결정 필요 목록 (D-93 후보)

| # | 결정 | 권고 |
|---|---|---|
| D-93-1 | 오케스트레이터 위치 | 서버 밖 스크립트 `paap/tools/afk_pipeline.py` |
| D-93-2 | 진입점 | 프로젝트 id 통일, 뉴스 단계는 선택 |
| D-93-3 | 직접 만든 프로젝트 화면 | 1단계에 "새 프로젝트" 폼 추가(이름·키·목표·요구사항) |
| D-93-4 | 제안 자동 적용 규칙 | 응답 첫 번째 중 키·이슈·의심 문구 검사 통과 1개 |
| D-93-5 | 설계 자동 승인 | `auto:true` + `approved_by='afk'` 배지 + revoke API |
| D-93-6 | 실행 승인 | 스크립트 2턴 고정 문구(1턴 무변경일 때만), 3턴 없음 |
| D-93-7 | 열린 질문 처리 | 보수적 가정 후 "가정"으로 보고(되묻기 대신) |
| D-93-8 | 인증 | 1단계 로그인(환경 변수 비밀번호), 2단계 루프백 전용 토큰 |
| D-93-9 | 실행 위치 | PAAP 사본 `C:\paap-afk\paap` + `--add-dir` 대상 폴더 |
| D-93-10 | 시험 명령 허용 | 기본 켬(unittest만), 잔여 위험 명시, 2단계 샌드박스 |
| D-93-11 | 상한 | 하루 1회, 2턴, 30분, 재시도 1 |
| D-93-12 | 멈춤 | §6-2 조건 + HALT 파일(사람이 지워야 재개) |
| D-93-13 | 사후 검사 | 외부 URL·점 파일·설치 파일·폴더 밖 변경 → sync 전 멈춤 |
| D-93-14 | 루트 ACL | 넓으면 시작 거부(안내만) |
| D-93-15 | 결과 확인 장소 | 1단계 보고서 파일, 2단계 서버 "AFK 실행 기록" 페이지 |
| D-93-16 | 스택 범용화 | 프로필 표, 1단계 `static-web`·`python`·`docs` |
| D-93-17 | 설치 필요 스택 | 2단계(scope hook 변경·재평가·네트워크 설계) |
| D-93-18 | 범용화 필요(캠핑·PRJ·데모 문구) | 파이프라인 1단계와 분리, 별도 정리 작업 |
| D-93-19 | AFK 결과 보관 | 수동 삭제 |
| D-93-20 | 실행 시작 | 수동 + 선택적 작업 스케줄러(로그온 시만) |
| D-93-21 | headless에서 hook `ask`=거부 확인 | 구현 전 스텁 명세로 1회 실제 확인(구독 사용, 승인 후) |

## 11. 1단계 최소 범위와 크기 [추정]

전제: F-6(결과 반영) 1단계가 끝나 있어야 한다.

| 항목 | 크기 |
|---|---|
| 스크립트(로그인, 단계 0~9, 2턴 실행, 사후 검사, 멈춤, 보고서) + 단위 시험(가짜 서버·가짜 claude) | 파이썬 450~600줄 + 시험 250줄 |
| 서버: `approve auto`·`approved_by`, revoke, `origin` 필드, 스택 프로필(`python`·`docs`, PathRules·Validator·Handoff 문장), 시험 | 서버 200~300줄 + 시험 200줄 |
| 화면: "새 프로젝트" 폼, "AI 자동 승인" 배지 | 100~150줄 |
| 실제 확인: hook ask=거부 1회, 전체 파이프라인 1회(구독 사용, 승인 후) | 1~2시간 |
| 합계 | Claude Code 2~3일, 개발 중 AI 호출 0 |

1단계에서 뺄 것: 서버 실행 기록 페이지, 전용 토큰, Node 등 설치 스택, 샌드박스, 범용화 정리(캠핑 등).

1단계 완료 기준(안): 가짜 서버·가짜 claude로 ① 뉴스 시작·② 직접 만든 프로젝트 시작 둘 다 끝까지 가고, 멈춤 조건마다 HALT가 생기며, `claude` 자식 환경에 비밀번호가 없고, 대상 폴더 밖 쓰기 0.

## 12. 읽은 것 / 못 읽은 것
- 읽음: `docs/design-paap-result-sync.md` 전체, `decisions.md` D-85~D-92, `ProposalController`, `DesignController`, `DesignService` 일부, `HandoffService` 일부, `WebConfig` 인증, `DevAdmin` 일부, `PathRules`, `DesignValidator` 스택 줄, `LlmProps` 상한 줄, `run_eval_case.py` 앞부분·실행부, `scope.py` 앞부분, `guard.py` 앞부분, `paap/.claude/settings.json`, `paap/CLAUDE.md` 1~70행, `agent-prompts/design.txt` 일부, `index.html` 해당 줄.
- 못 읽음: `build_eval_copy.py`, `ProposalService` 응답 정렬 기준, `POST /projects` 필드 검사, `webui/security/*`, F-6 구현 코드(진행 중).

## 13. D-96 점수별 실행 방식 (2026-12-11 결정, F-15 구현)
- 점수 8 이상 깊게(고침 회차 최대 3), 5~7 연달아(한 번 실행에 제안 하나, 하루 상한 기본 5·최대 10), 4 이하 건너뜀. 옛 통과 조건은 거르지 않고 보고서 표에만 남김(`JUDGE_MIN=5`, `JUDGE_DEEP=8`).
- 깊게 모드 회차 입력: 직전 결과 파일의 미충족·미검증 + 실패한 명령 종료 코드 + 사후 검사 지적(모델 문장은 120자·한 줄·데이터 블록, 범위 hook 키 문구 제거). 진전 없음(같은 미충족 항목)이면 멈춤. 회차마다 사후 검사·sync.
- 구현 때 정한 값: `--fix-rounds` 기본 3, `--max-per-day` 기본은 `--from-news` 5 / 그 밖 1(기존 동작 유지), 깊게 모드는 하루 1개로 셈, 제안 중복은 이름·목표 해시를 `state.json`의 `proposal_seen`(최근 200개)에 기록. 시험 출력 자체는 결과 파일에 없어 명령 종료 코드까지만 넘긴다.

## 14. 후보 부족 시 다시 받기 (2026-12-11, F-16)
- `--from-news`에서 점수 5 이상이면서 진행 가능한 제안이 없으면, 심사한 제안들의 근거 뉴스 번호를 `POST /api/proposals/created`(서버의 "본 제안" 기록, 서버 수정 없음)로 표시한 뒤 `/api/proposals/generate`를 다시 부른다. 최대 `--judge-rounds`(기본 3, 상한 5)라운드. 생성이 빈 목록이면 즉시 멈추고, 심사 호출 실패는 기존대로 멈춤(HALT). 보고서 심사 표에 라운드 칸이 있다.
- 이슈 우선순위는 서버가 받는 `높음·중간·낮음`으로 보낸다(기본 `중간`, 영문 high/medium/low는 변환).
- 프로젝트를 만들지 못한 보고서("적합한 제안 없음")는 프로젝트·설계·되돌리기 줄을 빼고 "프로젝트: 없음"으로 적는다.
