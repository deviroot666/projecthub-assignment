# 커밋 대비 목록 (commit-plan)

작성: docs-pm, 2026-12-06 밤 (T-20) → **2026-12-07 새벽 T-30에서 현재 변경분(커밋 `b12d342` 이후) 기준으로 갱신**. 커밋은 **master가 한다**(D-64, 역할 세션은 커밋하지 않음). 이 문서는 "무엇을 올리고 무엇을 뺄지" 목록과 커밋 직전 점검 절차이고, **나는 `git add`·`commit`을 하지 않았다.** 수치는 갱신 시점의 `git status` 기준이며, 다른 역할 세션이 계속 파일을 바꾸므로 **커밋 직전에 아래 7장 명령으로 다시 센다.** 개인 경로·이메일은 이 문서에 쓰지 않는다.

## 1. 한눈에

| 항목 | 값 (T-30 시점) | 근거 |
|---|---|---|
| git 저장소 루트 | `C:simhwa`(`webui/`는 하위 폴더) | `git status` 경로가 `webui/…`로 나옴 |
| 마지막 커밋 | `b12d342`(HANDOFF 경로 일반 표기). 앞선 커밋: `7cf1912`(관리자 모드·실호출 2차, 138개), `31cdcab`(제안 API·클러스터·V3.1, 171개), `249ba49`(1차) | `git log` |
| **T-32 시점 갱신** | 커밋 `87a0192`(142개, 서버 시험 151개 중 149 통과·2 skipped, 비밀·개인 경로 검사 0건 — 커밋 메시지)로 아래 78·53개는 **대부분 올라갔다**. 그 뒤 `webui/` 안 미커밋은 8개(`index.html`, `team/tasks/*` 7개), `webui/` 밖 5곳은 그대로 | `git log`, `git status` |
| **T-36 시점 재집계(커밋 `87a0192` 이후)** | `webui/` 안 변경 **305항목 = 수정 269 + 신규 36**(삭제 0). 폴더별 수정/신규: `design-notes/` 227/8, `team/` 15/0(지시·보고), `server/` 14/8, `docs/` 7/1, `agent/` 1/6, `research/` 1/7, `security/` 1/4, `qa/` 2/2, 루트 `index.html` 1/0. 신규 36개 합계 약 **0.56MB**. 서버 신규는 설계 에이전트 코드·시험(`DesignController`·`DesignService`·`DesignValidator`·`PathRules`·`agent-prompts/design.txt`·`DesignApiTest`·`DesignGateTest`·`DesignValidatorTest`). `server/bin/`은 계속 무시됨 | `git status --short`, `git ls-files --others --exclude-standard`, `git check-ignore` |
| T-36 비밀·개인 정보 검사 | 변경·신규 중 텍스트 194개(PNG 등 이진 111개 제외)를 정규식으로 검사: 실제 키·토큰·개인 키 0건, 사용자 폴더 경로 0건(보안 보고의 `c:/users/…`는 자리표시), 이메일 형태는 모두 시험용 가짜(`a@b.com`·`c@x.com`·`me@x.com`·`fake.user@corp.test`), 가짜 키 문구 1건(`sk-test-canary-not-real`, `team/reports/security.md`), 사용자 계정 이메일·계정 이름 0건. **검사는 정규식이라 사람이 읽은 검토가 아님** | 스크립트(임시 폴더, 저장소 밖) |
| T-36 시험 수 | **미보고**: `team/reports/backend.md` 맨 위는 T-22(2026-12-06, 151개 중 149 통과)이고 **T-23~T-26 시험 결과는 올라오지 않았다**. 설계 API 코드·시험 3개 파일이 신규로 있으나 통과 여부는 모른다. 화면 회귀 194/194는 frontend T-26 보고 | `team/reports/backend.md` 맨 위 |
| T-36 눈여겨볼 점 | ① `design-notes/` 수정 227개는 시안 재생성(T-30 때 39개)이라 PNG·SVG 쌍 변경이 많음, 줄바꿈 변환(`core.autocrlf=true`)이 섞였는지는 확인 못 함 ② `webui/` 밖 변경(`fde/`·`rag/`·`triage/`·`fde-lecture/`)은 이 목록에 없음(위 2장) ③ **서버 시험 결과를 받은 뒤** 커밋하고, 커밋 직전 비밀값 검사를 다시 돌릴 것 | `git status` |
| 수정된 추적 파일 | (T-30 시점) **78개**(삭제 0) | `git status --short webui` |
| 새 파일(`.gitignore` 적용 후) | **53개**, 합계 약 1.4MB | `git ls-files --others --exclude-standard webui` |
| 비밀·키·개인정보 | 0건(시험용 가짜 값만, 4장) | 정규식 검사 |
| 이전 판의 쟁점 | `server/bin/`은 `.gitignore`에 `server/bin/`가 들어가 **해소**, 삭제됐던 `design-notes/svg/chat/05-error-network.png`는 **파일이 있고 추적 중**(해소) | `.gitignore` 30행, `git ls-files` |

## 2. 반드시 제외 (올리면 안 되는 것)

| 대상 | 이유 | 처리 |
|---|---|---|
| **`webui/server/bin/`**(→ **T-30: `.gitignore`에 추가돼 신규 목록에 안 나옴, 해소**. 이전 설명: 124개: `main/…/*.class`, `main/*.json`·`*.sql`·`application.properties` 사본, `test/…`) | IDE(Eclipse/VS Code Java)가 만든 **빌드 산출물**이다. 소스(`src/`)의 복사본이라 중복이고 `git check-ignore`로 확인하니 지금 `.gitignore`에 걸리지 않는다. 앞선 커밋 `249ba49`에도 `server/bin`은 없다(추적 파일에 `/bin/` 없음) | **`webui/.gitignore`에 `**/bin/`(또는 `server/bin/`) 한 줄 추가를 권고**(`.gitignore`는 master 소유라 내가 못 고침). 추가하기 전에는 `git add webui` 같은 통째 추가를 쓰지 말 것 |
| `webui/server/.gradle/` | 빌드 캐시 | 이미 `.gitignore`가 거름(`git status --ignored`로 확인) |
| `server/build/`, `**/data/`, `*.mv.db`, `**/logs/`, `*.log`, `*.jsonl`, `**/_t*`, `*.tmp`, `*.bak`, `.env*`, `*.pem`·`*.key` | 빌드·런타임·임시·비밀 | 이미 `.gitignore`에 있음(D-61). 이번에 `webui/`에서 `_t*` 파일·`data/`·`logs/`는 **찾지 못했다** |
| `C:\simhwa\fde-lecture/` | 제3자 저장소 사본 | HANDOFF·D-64: 올리지 않음. `webui/` 밖 |
| `C:\simhwa`의 다른 변경: `fde/수업정리_01-07.md`, `rag/contest/runs_run10_err.txt`·`runs_run10_out.txt`, `triage/` | `webui/` 밖의 다른 작업. 이번 목록 대상 아님 | master가 `webui` 커밋과 따로 판단(경로만 `git add webui/…`로 지정하면 섞이지 않음) |

## 3. 올릴 것 (폴더별, T-30 시점)

수정은 M, 신규는 A. `git status` 집계이고 시안 PNG·SVG는 쌍으로 늘어난다.

| 폴더 | M | A | 내용 | 메모 |
|---|---|---|---|---|
| `server/` | 9 | 2 | 뉴스 묶음 합치기(`ClusterPicker.mergeFragments`)·제안 프롬프트·시험 등 backend T-21 이후 변경, 새 시험 파일 | backend(시험 143개 중 141 통과·2 skipped 보고) |
| `index.html` | 1 | 0 | 점검 설명 화면(frontend T-24) 등 | frontend(회귀 170/170 보고) |
| `agent/` | 4 | 0 | 설계 에이전트 프롬프트 v2(§13)·제안 Q군 입력·점검 설명 정합 | agent-llm |
| `security/` | 1 | 3 | 통합 장부 갱신, `live-run-3-prep.md`, 미실행 시험 대체 설계 등 | security |
| `research/` | 1 | 6 | V3.2 요청서·클러스터 임계값 보정안·규칙 회귀 표본 갱신 | data-news |
| `design-notes/` | 39 | 42 | 개발 에이전트 시안 `v14~v17` 등 시안·문서·생성 스크립트(114쌍 보고) | designer |
| `qa/` | 2 | 0 | 서버 시작·종료 스크립트(창 없이 실행) | qa |
| `docs/` | 7 | 0 | api-reference·user-guide(5-5 신설)·decisions(U-16, D-74)·done-definition·README·CHANGELOG·overnight-summary, 이 문서 | docs-pm |
| `team/` | 14 | 0 | `reports/*.md`·`tasks/*.md` | **마지막에 커밋**(보고가 계속 바뀜) |

## 4. 비밀·개인정보 점검 결과 (T-30 시점)

대상: 위 변경·신규 파일 131개 중 텍스트 97개(PNG 등 이진 제외). 방법: 정규식 검사(내가 직접 돌림, 사람이 읽은 것은 아님).

| 검사 | 결과 |
|---|---|
| API 키·토큰 모양(`sk-…`, `ghp_`, `AKIA`, 개인 키 블록) | **실제 키 0건**. `sk-`로 시작하는 일치는 모두 `sk-validation`·`sk-literals`·`sk-no-project` 같은 **문서·시안의 항목 이름**. 이전 판의 가짜 키 `agent/fixtures/exec-files.json`의 `sk-ant-FAKE…`는 이미 커밋된 파일이라 이번 변경분에 없음 |
| PC 사용자명이 든 `C:Users<이름>` 경로 | **0건**(`<사용자>` 자리표시자만) |
| 이메일 | 실제 계정 0건. 일치는 모두 시험용 가짜(`b@x.com`·`fake.user@corp.test`·`yna.co.kr@evil.com` 등) |
| 임시·백업·로그·데이터·`_t*` 파일, `server/bin`·`server/build` | 신규 목록에 **0건** |

한계: 정규식은 흔한 모양만 잡는다. 이 검사 이후에 바뀐 파일은 커밋 직전에 다시 검사해야 한다(7장 4번, security `precommit-scan.md` 방식).

## 5. master가 결정·확인할 것

| # | 항목 | 내용 | 권고 |
|---|---|---|---|
| C-1 | ~~`server/bin/` 제외~~ | **해소**: `.gitignore` 30행에 `server/bin/`가 있고 신규 목록에 안 나온다 | 조치 없음 |
| C-2 | ~~삭제된 추적 파일 `05-error-network.png`~~ | **해소**: 파일(png·svg)이 있고 추적 중이다. 사유는 여전히 모른다 | 조치 없음 |
| C-3 | `server-node-draft/`(12개, 이미 커밋됨) | D-02로 대체된 Node 초안. 이번 변경에는 없음. 빼려면 `git rm`이 필요(사용자 결정 U-13·Q-42) | 사용자 결정 대기 |
| C-4 | `design/` 생성 PNG | 이미 커밋됨(U-13·Q-43). 이번에 `design-notes/` PNG 약 60개가 더 늘어남 | 용량(수십 KB씩)은 허용 범위로 보이나 사용자 취향 |
| C-5 | 줄바꿈 경고 | `core.autocrlf=true`라 `LF will be replaced by CRLF` 경고가 수십 줄 나온다. `.gitattributes`는 없다. 동작에는 문제 없으나 다른 PC(LF)와 오갈 때 diff가 커질 수 있음 | 필요하면 master가 `.gitattributes` 결정 |
| C-6 | 챗봇을 켠 뒤의 로그 | `app.llm.debug-log=true`면 `logs/llm-debug-*.jsonl`이 생기지만 `.gitignore`가 거른다. 켜면 `logs/`가 커밋 후보에 안 오르는지 다시 확인 | `git status`로 확인 |
| C-7 | 작업 트리가 계속 바뀜 | 이 목록을 갱신하는 동안에도 파일 수가 바뀔 수 있다(T-30: 수정 78·신규 53) | **역할 세션을 멈춘 뒤** 마지막에 다시 세어 커밋 |
| C-8 | 커밋 직전 재검사 | 이 문서의 비밀 검사(4장) 이후 바뀐 파일, 특히 `team/reports/`·`team/tasks/`(보고가 계속 늘어남)는 다시 검사 | security `precommit-scan.md` 방식 |
| C-9 | `webui/` 밖의 변경 | `fde-lecture/`(제3자 사본, 올리지 않음)·`fde/수업정리_01-07.md`·`rag/contest/runs_run10_*.txt`·`triage/`가 `git status`에 보임. 이번 범위 아님 | master가 따로 판단 |

## 6. 문서 정합 점검 결과 (T-20 작성, T-26·T-28·T-29에서 재점검)

방법: `docs/*.md` 전체에 대해 스크립트로 ① D-/Q- 번호가 `decisions.md`에 정의돼 있는지 ② 백틱 파일 경로가 실제로 있는지 ③ 건수·시험 수 문장을 점검했다.

| 점검 | 결과 | 조치 |
|---|---|---|
| D- 번호 | 참조된 번호가 전부 정의돼 있다. 정의된 것 **74건**(D-01~D-74, T-30 시점 재확인은 T-29·T-28 점검 기준) | 이상 없음 |
| Q- 번호 | 참조된 번호 전부 정의. **50건**(Q-01~Q-50) | 이상 없음 |
| 건수 문장 | `README.md` "결정 74건·열린 질문 50건·남은 일 50개", `decisions.md` 합계 줄(74건·50건), `done-definition.md` 합계(50개)가 서로 일치(T-28 확인) | 이상 없음 |
| 시험 수 "72개/25개" | `requirements.md`·`roadmap.md`·`done-definition.md`·`spec-llm-chat.md`에서 "72개"가 시점 표기 없이 남아 있었다 | **고침**: "72개(T-11 시점, 이후 99개)"로 |
| 시험 수 | 최신 보고는 backend T-21 **143개 중 141 통과·2 skipped**(커밋 `7cf1912`는 142개 중 140). 직접 `gradlew test`를 돌리지 않았다. 문서마다 시점 표기가 달라(99·134·141·142) 같은 숫자로 맞추지 않았다 | 커밋 직전 7장 5번으로 확정 |
| 파일 경로 | 못 찾은 것: ① `CHANGELOG.md`의 `_t.html`·`check/README.md`(과거에 만들었다 지운 임시 파일 서술) ② `enable-exec-checklist.md`(`decisions.md`·`done-definition.md`, **아직 안 쓴 문서**로 "예정" 표기됨) ③ `api-reference.md`의 `NewsCollector.java`·`FeedSource.java`·`LlmGate.java`·`LlmProps.java`·`ProposalService.java`(하위 폴더 `news/`·`llm/`를 생략한 약식 표기) | ①②는 의도된 것이라 그대로. ③은 약식 표기라 둠(4장 "근거 경로" 문단이 폴더를 밝힘) |
| 링크 `08-docs.png` | `user-guide.md`의 `design/screens/p2-캠핑안전/…08-docs.png`는 실제로 있다 | 이상 없음 |
| 앱 정의 표현 | 소개 문장 3곳은 고쳤으나 `spec-llm-chat.md`·`spec-news-collection.md`·`requirements.md` 본문의 "캠핑 안전" 기능 서술은 아직 전수 정리 안 함 | 못 고침(커밋을 막을 문제는 아님) |

## 7. 커밋 직전 절차 (master용 명령)

1. 역할 세션이 모두 멈췄는지 확인(작업 트리가 안 바뀌어야 함).
2. `.gitignore`에 `**/bin/` 추가(C-1) 후 확인:

```powershell
git -C C:\simhwa status --short -uall webui | Select-String "server/bin"
```
결과가 비어야 한다.

3. 올릴 파일 수·용량 재확인:

```powershell
git -C C:\simhwa add -n webui | Measure-Object
```

4. 비밀·개인정보 재검사(security에게 요청하거나 직접):

```powershell
git -C C:\simhwa diff HEAD --name-only -- webui
```
출력된 파일과 새 파일에서 `sk-ant-`·`C:\Users\<사용자명>`·이메일을 다시 찾는다(4장 방식).

5. 서버 시험을 직접 돌려 시험 수를 확정한다(`server/`에서 `.\gradlew.bat test`). 이번에는 실행하지 않았다.
6. 커밋은 폴더별로 나눠 올리는 것을 권한다(되돌리기 쉬움): ① `server/`(+시험) ② `index.html` ③ `agent/`·`security/`·`research/`·`qa/` ④ `design-notes/` ⑤ `docs/`·`team/`(**마지막**, 보고가 계속 바뀜). 경로를 `git add webui/<폴더>`처럼 **webui 하위로만** 지정해 `C:\simhwa` 다른 폴더(2장 마지막 줄)가 섞이지 않게 한다.
7. 푸시는 master가 한다(D-64). 제3자 사본 `fde-lecture/`는 올리지 않는다.

## 8. 확인 못 한 것

- 위 개수는 작성 시점 값이고 실시간으로 바뀐다.
- `gradlew test`·앱 실행·SVG/PNG의 내용 검토는 하지 않았다. 삭제된 PNG(C-2)의 사유도 모른다.
- 정규식 비밀 검사는 사람의 읽기를 대신하지 못한다. 문서 안의 `C:\Users\<사용자>` 같은 자리표시자는 개인정보가 아니라고 판단했다.
- `webui/` 밖(`C:\simhwa` 나머지)의 변경은 이번 범위가 아니라 내용을 열어 보지 않았다.
