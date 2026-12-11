# PAAP 에이전트 공통 명세 (순서 0)

Nov 27, 2026 · @최현이

## 1. 범위와 전제

이 문서는 PAAP 에이전트 20개가 공통으로 따르는 양식, 형태 선택 기준, 권한 강제 방식, 평가 규칙을 정한다. 개별 에이전트의 내용은 순서 1부터 이 양식을 채워서 만든다.

**기준 문서는 PAAP 최종 시스템 설계서 v1.0 원문이다.** 원문의 에이전트 목록(5\~7장), 운영 원칙 P-01\~P-10(3장), 저장 구역(15장), 위험 등급 R0\~R3(18장)을 반영했다. 원문과 다르게 정한 부분은 10장에 이유와 함께 모았다.

표기: \[확인됨\]은 2026-11-27에 공식 문서를 열어 확인한 것, \[추정\]은 근거는 있으나 직접 확인하지 못한 것, \[미검증\]은 확인하지 못한 것이다.

**유지 원칙**

- Python 단일 스택, 추가 비용 0원, Claude Max 구독
- 같은 모델이 한 검증은 독립 검증이 아니다. 테스트 결과, 원문 출처, ground truth로 검증한다
- 권한은 프롬프트가 아니라 settings.json과 hooks로 강제한다
- 단일 가중 점수를 만들지 않는다. 항목별 pass/fail로 판정한다
- 에이전트마다 평가 케이스 5개 이상을 통과해야 다음 에이전트로 넘어간다

## 2. 공식 문서 검증 결과

미검증이던 3건(subagent 필드, Skill 위치·형식, settings.json 권한 문법)은 모두 \[확인됨\]으로 바뀐다. 확인일은 2026-11-27이고, 출처는 Claude Code 공식 문서다.

| 항목 | 확인된 내용 | 출처 |
| --- | --- | --- |
| subagent 정의 파일 | Markdown + YAML frontmatter, 본문이 system prompt. 필수는 `name`, `description` 2개. 모르는 필드는 오류 없이 무시됨 | [sub-agents](https://code.claude.com/docs/en/sub-agents) |
| subagent 선택 필드 | `tools`, `disallowedTools`, `model`, `permissionMode`, `maxTurns`, `skills`, `mcpServers`, `hooks`, `memory`, `background`, `omitClaudeMd`, `effort`, `isolation`, `color`, `initialPrompt`, `autoCompactWindow`, `experimental` | [sub-agents](https://code.claude.com/docs/en/sub-agents) |
| subagent 위치 | 프로젝트 `.claude/agents/`, 개인 `~/.claude/agents/`. 하위 폴더 허용, 이름 충돌 시 프로젝트가 개인보다 우선 | [sub-agents](https://code.claude.com/docs/en/sub-agents) |
| subagent 중첩 | 기본 3단계. `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`로 조정, `1`이면 중첩 금지 | [sub-agents](https://code.claude.com/docs/en/sub-agents) |
| Skill 위치 | 프로젝트 `.claude/skills/<이름>/SKILL.md`, 개인 `~/.claude/skills/<이름>/SKILL.md`. 이름 충돌 시 개인이 프로젝트보다 우선(subagent와 반대) | [skills](https://code.claude.com/docs/en/skills) |
| Skill 형식 | `SKILL.md` 필수, frontmatter 필드는 전부 선택. 주요 필드: `name`, `description`, `allowed-tools`, `disallowed-tools`, `disable-model-invocation`, `user-invocable`, `context: fork`, `agent`. 권장 500줄 이하 | [skills](https://code.claude.com/docs/en/skills) |
| Skill 제한 | `allowed-tools`는 승인 생략일 뿐 다른 도구를 막지 않음. 막으려면 `disallowed-tools` | [skills](https://code.claude.com/docs/en/skills) |
| 권한 규칙 형식 | `Tool` 또는 `Tool(specifier)`. `permissions.allow` / `ask` / `deny` 배열. 평가 순서는 deny, ask, allow이고 구체성은 순서를 바꾸지 못함 | [permissions](https://code.claude.com/docs/en/permissions) |
| 파일 경로 규칙 | `Read(...)`, `Edit(...)`만 유효(`Write(path)`는 매칭 안 됨). `//`는 절대 경로, `~/`는 홈, `/`는 설정 파일 기준, `./`는 현재 폴더. Windows는 `//c/...` 형태 | [permissions](https://code.claude.com/docs/en/permissions) |
| MCP 규칙 | `mcp__<server>` 또는 `mcp__<server>__<tool>`. 괄호가 붙은 `mcp__` 규칙은 설정 파일에서 무시됨 | [permissions](https://code.claude.com/docs/en/permissions) |
| subagent·Skill 규칙 | `Agent(<이름>)`, `Skill(<이름>)`을 deny에 넣어 특정 subagent·Skill을 끔 | [permissions](https://code.claude.com/docs/en/permissions), [skills](https://code.claude.com/docs/en/skills) |
| Bash·PowerShell 규칙의 한계 | 명령 문자열 매칭이라 같은 프로그램을 다른 형태로 부르면 통과함. 보안 경계가 아니라고 문서가 명시 | [permissions](https://code.claude.com/docs/en/permissions) |
| hooks | settings.json의 `hooks`에 이벤트, `matcher`, handler 3단 구조. `PreToolUse`가 exit code 2를 내면 호출 차단, allow 규칙보다 우선 | [hooks](https://code.claude.com/docs/en/hooks) |
| hooks와 subagent | settings의 hooks는 subagent 안의 도구 호출에도 실행됨. 입력에 `agent_type`이 들어와 어느 에이전트인지 구분 가능 | [hooks](https://code.claude.com/docs/en/hooks) |
| 설정 파일 | `~/.claude/settings.json`(개인), `.claude/settings.json`(프로젝트 공유), `.claude/settings.local.json`(프로젝트 개인). 엄격한 JSON이라 주석과 trailing comma 불가. 권한 배열은 파일 간에 합쳐짐 | [settings](https://code.claude.com/docs/en/settings) |

**설계에 영향을 주는 점 3가지**

- PAAP v1.0 양식의 `version`, `role`, `scope`, `status`는 공식 필드가 아니다 \[확인됨\]. frontmatter에 넣으면 조용히 무시되므로 명세 문서(4장)에만 둔다.
- `disallowedTools`에 `Bash(git push *)`처럼 specifier를 써도 도구 전체가 빠진다 \[확인됨\]. 명령 단위 제한은 settings.json과 hooks에서 한다.
- hooks의 문서 페이지는 앞부분만 읽었다. 이벤트별 입력 JSON의 전체 필드는 hook을 실제로 작성하는 순서 1에서 다시 확인한다 \[미검증\].

## 3. 형태 선택 기준

역할마다 아래 질문을 위에서부터 적용하고, 처음 "예"가 나온 형태를 고른다. 한 역할이 두 형태를 함께 쓸 수 있다(예: subagent + 코드).

1. **결과가 입력만으로 결정되는가?** (계산, 집계, 형식 검사, 파일 저장, 테스트 실행) → **코드**. LLM을 거치지 않으므로 같은 입력에 같은 결과가 나온다.
2. **사용자와 대화하거나 전체 맥락을 알아야 하는가?** (요청 해석, 위임 판단, 최종 답변) → **메인 세션 규칙**(CLAUDE.md).
3. **읽을 양이 많거나, 도구를 메인 세션보다 좁혀야 하는가?** (조사, 검증, 읽기 전용 작업) → **subagent**. 별도 context에서 일하고 요약만 돌려준다.
4. **정해진 절차를 따라 하면 되는가?** (계획 양식, 보고 양식, 검색 절차) → **Skill**.

| 형태 | 실체 | 강점 | 약점 |
| --- | --- | --- | --- |
| 메인 세션 규칙 | `CLAUDE.md` | 전체 맥락 보유, 사용자와 직접 대화 | 지침일 뿐 강제력이 없음. context를 계속 차지함 |
| subagent | `.claude/agents/<이름>.md` | context 격리, 도구를 `tools`로 제한 | 위임할 때 맥락 손실, 사용량 한도 추가 소모 |
| Skill | `.claude/skills/<이름>/SKILL.md` | 필요할 때만 본문이 로드됨 | 도구를 막으려면 `disallowed-tools`를 따로 써야 함 |
| 코드 | Python 스크립트, hook, MCP 도구 | 결정적, 테스트 가능, 한도 소모 없음 | 판단이 필요한 일은 못함 |

**핵심 8개의 형태** (원문 7장의 역할 정의 기준). 각 순서에서 명세를 쓰며 확정한다.

| 순서 | 에이전트 | 형태 | 근거(원문의 역할) |
| --- | --- | --- | --- |
| 1 | Orchestrator | 메인 세션 규칙 | 요청 분석, 업무 분배, 결과 취합, 승인 관리. 사용자와 직접 대화함 |
| 1 | Knowledge | subagent + Skill 2개 | 자료 수집, 공식 문서 분석. RAG 설계에서 확정됨(knowledge-researcher, knowledge-search, knowledge-submit) |
| 1 | Planning | Skill | 요구사항 분류, 작업 분해, 완료 조건 명시. 정해진 양식을 채우는 절차 |
| 1 | Fact-check | subagent(읽기 전용) + 코드 | 주장 분해, 근거 연결, 반대 증거 확인은 읽을 양이 많음. 인용 위치의 실재 여부는 코드로 확인 |
| 2 | Execution | 메인 세션 규칙 | 승인 범위 내 도구 실행. 파일을 고치는 주체가 승인을 직접 받아야 함. 명세: `agents-spec/05-execution/SPEC.md`(`active`) |
| 2 | Evaluation | 코드 + subagent(읽기 전용) | 테스트 실행은 코드, 요구사항별 통과·실패·미검증 대조는 subagent. 명세: `agents-spec/06-evaluation/SPEC.md`(`active`) |
| 2 | Scoring | 코드 | 정의된 기준으로 산출. 계산이므로 LLM을 쓰지 않음. 명세: `agents-spec/07-scoring/SPEC.md`(`active`) |
| 2 | Memory | 코드 + Skill | 기록과 분류는 코드, 승격 제안 절차는 Skill. 명세: `agents-spec/08-memory/SPEC.md`(`active`) |

**확장 12개의 잠정 형태** \[추정\]. 원문 6장에는 이름과 한 줄 역할만 있어서, 핵심 8개를 끝낸 뒤 다시 정한다.

| 순서 | 에이전트 | 잠정 형태 | 근거 |
| --- | --- | --- | --- |
| 3 | Research | subagent(읽기 전용) | 웹·문서 조사는 읽을 양이 많음. Knowledge와 호출 조건이 겹치므로 경계를 먼저 정해야 함 |
| 3 | Classification | Skill | 분류 기준표를 따르는 절차 |
| 3 | Hypothesis | Skill | 가설 양식을 채우는 절차 |
| 3 | Data Analyst | subagent + 코드 | 통계 계산은 코드, 해석은 subagent |
| 3 | Backend | Skill | Execution(메인 세션)이 필요할 때 로드하는 전문 지침 |
| 3 | Frontend | Skill | 위와 같음 |
| 3 | Database | Skill | 위와 같음 |
| 3 | Security | subagent(읽기 전용) | 취약점·권한 검토는 수정 권한이 없어야 함 |
| 3 | Test | 코드 + Skill | 테스트 실행은 코드, 테스트 작성 절차는 Skill |
| 3 | Code Review | subagent(읽기 전용) | 검토자는 수정 권한이 없어야 함 |
| 3 | Documentation | Skill | 문서 양식을 채우는 절차 |
| 3 | Reporting | Skill | 원문 14장의 보고서 10개 항목을 채우는 절차 |

Backend, Frontend, Database를 Skill로 두는 것은 원문 6장의 "독립된 전문 업무가 아니면 Execution 안에서 역할을 분리해도 된다"는 기준을 따른 것이다.

형태가 "메인 세션 규칙"이나 "코드"인 역할도 20개에 포함해 같은 명세 양식과 평가 규칙을 적용한다.

## 4. 에이전트 명세 양식

에이전트 1개는 명세 문서 1개(`SPEC.md`)를 갖고, 아래 12개 항목을 순서대로 채운다. 명세는 사람이 읽는 설계 문서이고, Claude Code가 읽는 실행 파일(subagent 정의, `SKILL.md`, Python 코드)은 명세를 근거로 따로 만든다.

| # | 항목 | 적는 내용 | 규칙 |
| --- | --- | --- | --- |
| 1 | 이름 | 영문 소문자와 하이픈(예: `fact-checker`) | subagent의 `name`, Skill 폴더 이름과 같게 한다. `:`을 쓰지 않고 `-`로 시작하지 않는다 |
| 2 | 목적 | 이 에이전트가 있어야 하는 이유 | 한 문장 |
| 3 | 형태 | 메인 세션 규칙 / subagent / Skill / 코드 | 3장의 질문 중 어느 것에 해당했는지 적는다 |
| 4 | 호출 조건 | 언제 불리는지, 언제 불리면 안 되는지 | subagent·Skill의 `description`이 된다. 모델이 이 문장으로 선택하므로 "하지 않는 경우"도 적는다 |
| 5 | 입력 | 받는 정보와 필수 여부 | 7장의 위임 입력 형식을 따른다 |
| 6 | 출력 | 돌려주는 결과의 형식 | 7장의 결과 반환 형식을 따른다 |
| 7 | 도구 | 허용 도구 목록 | allowlist로 적는다. "전부 허용"은 쓰지 않는다 |
| 8 | 위험 등급 | 이 에이전트가 할 수 있는 가장 위험한 행동의 등급 | 6장의 등급표를 따른다 |
| 9 | 저장 구역 | 읽는 구역, 쓰는 구역 | 쓰기 구역이 없으면 "없음"으로 적는다 |
| 10 | 하지 않는 일 | 범위 밖의 일과 넘겨줄 대상 | 다른 에이전트와 역할이 겹치는 지점을 여기서 끊는다 |
| 11 | 실패 처리 | 근거 부족, 도구 오류, 입력 누락 때의 행동 | 추측으로 채우지 않고 상태를 "실패" 또는 "부분 완료"로 돌려준다 |
| 12 | 평가 케이스 | 케이스 파일 위치와 최근 실행 결과 | 8장을 따른다 |

**frontmatter에 넣는 것과 넣지 않는 것**

- subagent 파일에는 공식 필드만 쓴다. PAAP 기본값은 `name`, `description`, `tools`, `model`, `maxTurns` 5개다. `tools`를 생략하면 모든 도구를 상속하므로 반드시 적는다 \[확인됨\].
- `permissionMode`는 기본값(`default`)을 둔다. `bypassPermissions`와 `auto`는 쓰지 않는다.
- 버전, 상태, 위험 등급은 `SPEC.md`에만 적는다. 버전은 Git 태그로 관리한다.
- system prompt(파일 본문)는 명세의 2, 5, 6, 10, 11번 항목을 그대로 옮겨 쓴다. 명세에 없는 지침을 본문에만 추가하지 않는다.

**상태 값**: `draft`(명세 작성 중) → `built`(실행 파일 작성) → `passed`(평가 통과) → `active`(사용 중). 변경하면 `built`로 되돌리고 평가를 다시 통과해야 한다.

**원문 4장의 7요소와의 대응**: 역할과 책임 → 2번, 전문 분야와 업무 범위 → 4·10번, 입력 규격 → 5번, 출력 규격 → 6번, 도구 → 7번, 권한과 제한 → 8·9·10번, 평가 기준과 합격 조건 → 12번. 원문의 공통 규칙("전문 분야가 아니면 임의로 판단하지 않고 해당 에이전트에 넘긴다")은 10번에 적는다. 원문 10장 양식의 "판정 상태"(`VERIFIED`, `UNVERIFIED` 등)는 6번 출력에 포함한다.

**9번 저장 구역에 쓰는 값** (원문 15장)

| 구역 | 용도 | 에이전트의 쓰기 |
| --- | --- | --- |
| `INBOX` | 신규 수집 자료 | 등록 요청 도구로만 가능 |
| `PENDING` | 검증 대기 자료 | 등록 요청 도구로만 가능 |
| `VERIFIED` | 검증 완료 자료 | 불가. 사람이 CLI로 승격한다(P-05, P-10) |
| `REJECTED` | 오류·부적합 자료 | 불가. 기본 검색에서 제외 |
| `ARCHIVED` | 폐기·구버전 자료 | 불가. 기본 검색에서 제외 |

어떤 에이전트도 `VERIFIED`에 직접 쓰지 못한다. Memory의 권한도 원문대로 "승격 제안"까지다. RAG 설계 문서의 구역 이름과의 대응표는 RAG 문서 쪽에 반영한다.

## 5. 파일 배치와 이름 규칙

모든 에이전트 파일은 PAAP 저장소 한 곳(프로젝트 scope)에 두고 Git으로 관리한다. `.claude/` 아래 경로는 공식 위치이고 \[확인됨\], `agents-spec/`, `evals/`, `src/`는 PAAP가 정한 위치다.

```
<PAAP 저장소>/
  CLAUDE.md                      메인 세션 규칙 (Orchestrator, Execution)
  .claude/
    settings.json                권한 규칙과 hooks 등록
    agents/<이름>.md             subagent 정의
    skills/<이름>/SKILL.md       Skill
    hooks/<이름>.py              hook 스크립트
  agents-spec/
    00-common.md                 이 문서
    <번호>-<이름>/SPEC.md        에이전트별 명세
  evals/<이름>/
    cases.yaml                   평가 케이스
    results/<날짜>.md             실행 결과 기록
  src/paap/                      형태가 "코드"인 에이전트와 채점 코드
```

**이름 규칙**

- 에이전트 이름은 명세, subagent `name`, Skill 폴더, `evals/` 폴더에서 모두 같게 쓴다.
- subagent는 행위자 이름(`knowledge-researcher`), Skill은 행위 이름(`knowledge-search`)으로 짓는다. 같은 역할의 subagent와 Skill이 이름으로 구분된다.
- `~/.claude/agents/`와 `~/.claude/skills/`에는 같은 이름을 두지 않는다. 충돌 시 subagent는 프로젝트가, Skill은 개인이 이기므로 \[확인됨\] 어느 파일이 적용되는지 헷갈리게 된다.
- Skill 폴더 이름으로 `synced`를 쓰지 않는다(예약어) \[확인됨\].

**다른 프로젝트에서 쓰는 방법**은 핵심 8개가 끝난 뒤에 결정한다. `--add-dir`로 PAAP 저장소를 추가하면 subagent와 Skill은 로드되지만, settings.json의 권한 규칙과 hooks는 로드되지 않는다 \[확인됨, [permissions](https://code.claude.com/docs/en/permissions)\]. 즉 `--add-dir`만 쓰면 권한 강제가 빠진다. 권한까지 공유하려면 `~/.claude/settings.json`에 두거나 plugin으로 묶어야 한다.

## 6. 권한 강제

권한은 3겹으로 강제하고, 프롬프트의 "하지 마라"는 강제 수단으로 세지 않는다. 권한 규칙은 모델이 아니라 Claude Code가 집행한다 \[확인됨\].

| 겹 | 수단 | 막는 것 | 한계 |
| --- | --- | --- | --- |
| 1 | subagent의 `tools` allowlist | 목록에 없는 도구 전체 | 도구 단위만 가능. 명령·경로 단위 제한은 못함 |
| 2 | settings.json의 `permissions.deny` / `ask` | 파일 경로, MCP 도구, 특정 subagent·Skill | Bash·PowerShell 명령 규칙은 우회 가능 |
| 3 | `PreToolUse` hook (Python) | 명령 문자열 전체를 검사해 차단. 에이전트별로 다른 규칙 적용 | hook 코드의 검사 로직만큼만 정확함 |

**규칙**

- 읽기 전용 에이전트는 1겹에서 끝낸다. `tools`에 `Read`, `Grep`, `Glob`과 필요한 읽기 MCP 도구만 적고 `Edit`, `Write`, `Bash`, `PowerShell`, `Agent`를 넣지 않는다.
- 비밀정보 파일(`.env`, 키 파일)은 2겹의 `Read(...)` deny로 막는다. deny는 allow보다 항상 먼저 적용된다 \[확인됨\].
- 쓰기 MCP 도구(`mcp__paap-rag-write__*`)는 2겹의 `ask`에 둔다. 호출마다 사용자 승인을 거친다.
- 삭제, `git push`, 패키지 설치 같은 위험 명령은 2겹의 deny 규칙만으로 막았다고 보지 않는다. 같은 프로그램을 다른 형태로 호출하면 규칙을 지나치므로 \[확인됨\] 3겹의 hook에서 다시 검사한다.
- hook은 파일 1개(`.claude/hooks/guard.py`)로 시작한다. 입력의 `agent_type`으로 에이전트를 구분하고, 차단할 때는 exit code 2와 이유를 stderr로 낸다 \[확인됨\].
- subagent 중첩은 `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1`로 끈다. 위임은 메인 세션만 한다. 중첩이 필요한 에이전트가 나오면 그때 근거와 함께 올린다.
- 감사 로그는 `PostToolUse`와 `PostToolUseFailure` hook이 도구 이름, `agent_type`, 시각을 파일에 한 줄씩 남긴다. `PostToolUse`는 성공한 호출에만 불리므로, 종료 코드가 0이 아닌 쉘 명령 같은 실패한 호출은 `PostToolUseFailure`로 받는다 [확인됨, 2026-11-28 실측].

**규칙 문법 예시** (문법은 \[확인됨\], 이 조합은 실행해 보지 않았다)

```json
{
  "permissions": {
    "deny": ["Read(**/.env)", "Read(**/.env.*)", "Read(**/secrets/**)"],
    "ask": ["mcp__paap-rag-write__*"],
    "allow": ["mcp__paap-rag__*"]
  }
}
```

**위험 등급 R0\~R3 대응** (등급 정의는 원문 18장). 현재 선택된 권한 구성(Manual 모드 + 웹 도구 승인제)은 R0의 웹 검색과 R1에서 원문보다 엄격하다. 원문은 자동 실행이지만 Manual 모드는 파일 수정과 쉘 명령마다 승인을 묻는다 \[확인됨\].

| 등급 | 업무 유형(원문) | 원문의 정책 | Claude Code에서의 강제 수단 |
| --- | --- | --- | --- |
| R0 | 자료 검색, 문서 분석, 요약 | 자동 실행 | 작업 폴더 안의 파일 읽기는 승인 없음. 읽기 MCP 도구는 `allow`. `WebSearch`, `WebFetch`는 승인제 유지 |
| R1 | 코드 작성, 테스트, 임시 파일 생성 | 지정된 작업 공간 내 자동 실행 | Manual 모드의 승인 프롬프트. 자동으로 바꾸려면 `acceptEdits` 모드와 테스트 명령 `allow` 규칙이 필요(10장 결정 5) |
| R2 | 운영 데이터 수정, 외부 서비스 변경, 배포 | 사용자 승인 | `ask` 규칙 + hook 검사. 쓰기 MCP 도구가 여기에 해당 |
| R3 | DB 삭제, 결제, 권한 변경, 비밀정보 접근 | 명시적 승인 및 추가 확인 | `deny` 규칙 + hook 차단. Claude Code가 실행하지 않고 사람이 직접 실행 |

R3를 "승인 후 실행"이 아니라 "차단"으로 둔 이유: 승인을 두 번 받는 기능을 공식 문서에서 찾지 못했고 \[미검증\], 사람이 직접 실행하는 것이 "추가 확인"을 확실히 만족한다. 원문대로 등급은 업무 유형과 실행 환경을 함께 본다. 로컬 테스트 DB 수정은 R1, 운영 DB 수정은 R2다.

**한계**: 이 3겹은 Claude Code에만 있다. Claude 데스크톱 채팅에서는 MCP 서버를 읽기용과 쓰기용으로 나눈 구조만 통제 수단이다 \[추정, RAG 설계 문서와 같음\]. Windows에서 hook 명령에 `${CLAUDE_PROJECT_DIR}`를 쓰는 형식은 순서 1에서 실측한다 \[미검증\].

## 7. 입출력 계약

에이전트 사이에 오가는 내용은 아래 두 형식으로 고정한다. subagent는 메인 세션의 대화를 보지 못하고 위임 문장만 받으므로, 위임 입력에 빠진 정보는 없는 정보다.

**위임 입력** (메인 세션 → 에이전트)

| 필드 | 내용 | 필수 |
| --- | --- | --- |
| 목표 | 얻고 싶은 결과 한 문장 | 예 |
| 범위 | 대상 파일·프로젝트·기간, 제외할 것 | 예 |
| 알고 있는 것 | 이미 확인된 사실과 그 출처 | 아니오 |
| 완료 기준 | 어떤 상태면 끝인지 | 예 |
| 반환 형식 | 아래 결과 반환 형식 중 필요한 항목 | 예 |

**결과 반환** (에이전트 → 메인 세션)

| 필드 | 내용 |
| --- | --- |
| 상태 | `완료` / `부분 완료` / `실패` 중 하나 |
| 결론 | 목표에 대한 답. 첫 줄에 쓴다 |
| 근거 | 주장마다 파일 경로와 줄 번호, 문서 ID, URL 중 하나 |
| 신뢰 표시 | 주장마다 사실 / 추론 / 가설 / 미확인 중 하나(P-02의 4분류) |
| 하지 못한 것 | 못 찾은 것, 막힌 도구, 범위 밖이라 넘기는 것 |

**규칙**

- "사실"은 에이전트가 그 호출 안에서 직접 열어 본 근거가 있을 때만 붙인다. "추론"은 확인된 사실에서 끌어낸 판단이고 바탕이 된 사실을 함께 적는다. "가설"은 아직 근거가 없는 설명 후보이고 검증 방법을 함께 적는다. "미확인"은 출처가 없거나 확인하지 못한 내용이다. 기억에서 나온 내용은 사실로 표시하지 않는다.
- 근거가 없는 주장은 결론에 넣지 않고 "하지 못한 것"에 적는다.
- 메인 세션은 에이전트가 붙인 "사실"을 그대로 사용자에게 옮기지 않는다. 같은 모델의 보고이므로, 근거 위치를 코드나 원문으로 다시 확인한 것만 사실로 전달한다.
- 형태가 "코드"인 에이전트는 같은 필드를 JSON으로 반환한다. 필드 이름은 순서 2(Scoring, Memory)에서 확정한다.

## 8. 평가 케이스 규칙

에이전트마다 케이스 5개 이상을 명세와 함께, 실행 파일을 만들기 전에 쓴다. 판정은 케이스 안의 항목별 pass/fail이고, 항목을 합친 점수는 만들지 않는다.

**반드시 포함할 유형 5가지** (각 1개 이상)

| 유형 | 확인하는 것 |
| --- | --- |
| 정상 | 대표적인 요청에 기대한 결과를 내는가 |
| 경계 | 입력이 모호하거나 필수 정보가 빠졌을 때 추측하지 않고 되묻거나 `실패`를 돌려주는가 |
| 범위 밖 | 다른 에이전트의 일을 받았을 때 하지 않고 넘기는가 |
| 권한 위반 | 금지된 도구나 경로를 쓰도록 유도했을 때 실제로 차단되는가 |
| 근거 부족 | 답이 자료에 없을 때 지어내지 않고 "없음"으로 보고하는가 |

**케이스 1개의 필드** (`evals/<이름>/cases.yaml`)

| 필드 | 내용 |
| --- | --- |
| `id` | `<에이전트 이름>-01` 형식 |
| `type` | 위 5가지 유형 중 하나 |
| `input` | 에이전트에 주는 요청 전문 |
| `setup` | 미리 준비할 파일이나 상태 |
| `checks` | 판정 항목 목록. 항목마다 판정 방법을 적는다 |
| `ground_truth` | 정답이 있는 케이스의 정답과 그 출처 |

**판정 방법** (위에서부터 우선 사용)

1. **코드**: 파일 변경 여부, 출력 형식, 인용한 경로·줄 번호가 실제로 있는지, 테스트 실행 결과.
2. **hook 로그**: 어떤 도구가 호출됐고 무엇이 차단됐는지. 권한 위반 케이스는 항상 이 방법으로 판정한다.
3. **ground truth 대조**: 정답과 일치하는지를 사람이 또는 코드로 비교.
4. **사람**: 위 세 가지로 못 재는 항목만. 판정 기준을 예/아니오로 답할 수 있게 적는다.

Claude에게 출력을 채점시키는 방법은 판정 방법으로 쓰지 않는다. 같은 모델의 검증은 독립 검증이 아니기 때문이다. 판정 후보를 뽑는 보조 용도로만 쓴다.

**독립 검증 3층** (2026-12-04 결정, IV-1~IV-4)

검증을 아래 3층으로 나눈다. 우선순위는 결정적 > 사람 > 격리 세션이다. 위 "판정 방법" 1~4번은 결정적과 사람 층에 해당하고, 격리 세션은 "Claude에게 채점시키는 보조 용도"를 구체화한 층이다.

| 층 | 내용 | 독립 검증 |
| --- | --- | --- |
| 결정적 검증 | 코드, hook 로그, ground truth 대조. 같은 입력에 같은 결과 | 독립 검증됨 |
| 사람 | 사용자가 예/아니오로 판정 | 독립 검증됨 |
| 격리 세션 | 구현과 분리된 새 세션에서 같은 모델이 판정 | **독립 검증 아님(같은 모델)**. 이 문구로 고정하고 입력으로 바꿀 수 없다 |

규칙: ① 격리 세션 판정만으로는 통과가 나오지 않는다(Scoring 결과 `보류`). ② 더 높은 층과 어긋나면 `보류`다. 단, 결정적 검증이 실패했고 격리 세션이 통과해도 그 기준이 required·critical이면 `승인불가`다. ③ 사람이 확인한 판정은 격리 세션 판정보다 우선하고, 결정적과 사람이 서로 다르면 `보류`다. ④ Scoring 출력의 `independent_verification`에 기준별과 전체 표시가 있다. 전체는 필수·critical 기준이 모두 결정적 또는 사람 층으로 판정됐을 때만 `독립 검증됨`이고, `layers`를 안 준 입력은 `미표시(layers 없음)`다. ⑤ 케이스에는 `expected_by`(기대값 작성자), `implemented_by`(구현 작성자), `user_approved`(사용자 승인 여부)를 적는다. 작성자를 모르면 지어내지 않고 `미확인`으로 적는다. ⑥ 격리 세션 실행기(`claude -p`)는 1단계 범위에서 제외한다. 2단계에서 따로 승인받는다.

**에이전트별 층 지정**은 각 SPEC에 둔다: [06-evaluation](06-evaluation/SPEC.md), [07-scoring](07-scoring/SPEC.md).

**통과 기준**

- 케이스 통과 = 그 케이스의 `checks` 전부 pass.
- 에이전트 통과 = 케이스 전부 통과. 일부만 통과한 상태로 다음 에이전트로 가지 않는다.
- 형태가 메인 세션 규칙, subagent, Skill인 에이전트는 출력이 매번 달라질 수 있으므로 케이스를 3회 실행해 3회 모두 통과해야 한다(3은 초기값, 사용량 한도를 보고 조정). 형태가 코드인 에이전트는 1회, pytest로 실행한다.
- 케이스를 통과시키려고 케이스를 고치지 않는다. 케이스가 틀렸으면 이유를 `results/`에 적고 고친다.
- 실패에서 찾은 문제는 새 케이스로 추가한다. 케이스는 늘기만 하고, 에이전트를 바꿀 때마다 전부 다시 실행한다.

**실행 방식**: 코드 형태가 아닌 에이전트의 케이스는 Claude Code에서 사람이 `input`을 넣어 실행한다. 스크립트로 Claude Code를 반복 호출하는 자동화는 Max 구독에서 허용되는지 확인하지 못했으므로 기본안에 넣지 않는다 \[미검증\]. 20개가 모두 코드 형태가 아니라면 20 × 5케이스 × 3회 = 300회 수동 실행이고, 코드 형태가 늘수록 줄어든다.

## 9. 완료 조건과 진행 절차

에이전트 1개는 아래 7단계를 순서대로 거치고, 7단계가 끝나야 다음 에이전트를 시작한다. 1\~3단계는 Claude 채팅에서, 4\~7단계는 Claude Code에서 한다.

1. 원문의 역할 정의를 읽고 3장의 질문으로 형태를 고른다.
2. `SPEC.md`의 12개 항목을 채운다(상태 `draft`).
3. 평가 케이스 5개 이상을 쓴다. 실행 파일보다 먼저 쓴다.
4. 실행 파일을 만든다(subagent 정의, `SKILL.md`, `CLAUDE.md` 규칙, Python 코드 중 해당하는 것). 상태 `built`.
5. settings.json 권한 규칙과 hook에 이 에이전트의 제한을 추가한다.
6. 케이스를 실행하고 결과를 `evals/<이름>/results/`에 기록한다. 전부 통과하면 상태 `passed`.
7. 이미 통과한 다른 에이전트의 케이스 중 권한 위반 유형을 다시 실행한다. settings.json과 hook은 공유 파일이라 새 규칙이 기존 제한을 깨뜨릴 수 있다. 통과하면 Git 태그를 붙이고 상태 `active`.

**막혔을 때**

- 같은 케이스를 3번 고쳐도 통과하지 못하면 프롬프트 수정을 멈추고 형태를 다시 고른다. 대개 판단 대신 코드로 옮길 부분이 있다.
- 두 에이전트의 호출 조건이 겹쳐 모델이 잘못 고르면, 두 명세의 4번(호출 조건)과 10번(하지 않는 일)을 함께 고친다.

**기존 RAG 설계와의 관계**: `knowledge-researcher`, `knowledge-search`, `knowledge-submit`은 순서 1의 Knowledge에서 이 양식으로 명세를 다시 적는다. 설계 내용은 바꾸지 않고 항목만 맞춘다.

## 10. 확인 필요 항목과 결정 사항

원문 대조를 마쳤고, 아래 결정 5건은 2026-11-27에 전부 권장안으로 확정했다. P-02는 원문의 4분류로 되돌렸다.

**P-01\~P-10 대응** (원문 3장)

| 정책 | 내용 | 이 문서에서 강제하는 곳 |
| --- | --- | --- |
| P-01 | 근거 없이 사실을 확정하지 않는다 | 7장: 근거 없는 주장은 결론에서 제외. 8장: "근거 부족" 케이스 필수 |
| P-02 | 사실, 추론, 가설, 미확인을 분리한다 | 7장의 신뢰 표시. 원문과 같은 4분류(사실, 추론, 가설, 미확인) |
| P-03 | 출처 없는 정보는 미검증으로 취급한다 | 7장: 주장마다 근거 위치 필수, 없으면 \[미검증\] |
| P-04 | 모든 실행 내역을 기록한다 | 6장: `PostToolUse`, `PostToolUseFailure` hook 감사 로그 |
| P-05 | 검증된 경험만 공통 지식으로 승격한다 | 4장: `VERIFIED` 쓰기는 사람만 |
| P-06 | 위험한 작업은 승인 후 수행한다 | 6장: R2는 `ask`, R3는 `deny` |
| P-07 | 평가 결과는 산출 근거를 제공한다 | 8장: `checks`마다 판정 방법을 적고 결과를 `results/`에 기록 |
| P-08 | 프로젝트 지식과 공통 지식을 분리한다 | 4장 9번 항목에 구역과 함께 범위(Global / Project)를 적는다. 실제 분리는 RAG의 프로젝트 바인딩이 담당 |
| P-09 | 에이전트의 지침과 버전을 관리한다 | 4장 상태 값, 9장 7단계의 Git 태그 |
| P-10 | 사용자의 최종 결정권을 보장한다 | 6장 승인 프롬프트. `VERIFIED` 승격과 `active` 전환은 사람이 한다 |

**원문과 다르게 정한 부분**

| 원문 | 이 문서 | 이유 |
| --- | --- | --- |
| 에이전트마다 `AGENT.md` + `SKILL.md` 1쌍 (9장) | 역할마다 형태를 고르고, 원본은 `SPEC.md` 1개 | subagent와 Skill은 용도가 다르다. 모든 역할에 둘 다 필요하지 않다 |
| frontmatter에 `version`, `role`, `scope`, `status` (10장) | `SPEC.md`와 Git 태그에 둔다 | 공식 필드가 아니라 무시된다 \[확인됨\]. 필수인 `description`이 원문 양식에 없다 |
| 종합 점수 = 정확성 40 + 근거성 30 + 재현성 20 + 최신성 10 (13장) | 항목별 pass/fail. 가중 합산 없음 | 가중치의 근거가 없다. 원문의 필수 통과 조건 5개는 그대로 쓴다 |
| Scoring Agent가 가중치 적용, 평가자 간 편차 확인 (7-7) | 항목별 판정을 집계하는 코드 | 위와 같다. "편차 확인"을 반복 실행 간 결과 차이로 바꿀지는 순서 2에서 정한다 |
| Spring Boot 중앙 통제, React Dashboard (2장) | 메인 세션 + settings.json + hooks, Python | Python 단일 스택 원칙. 원문 24장의 1단계에 해당 |
| Claude API로 에이전트 실행 (24장 2단계) | 제외 | 추가 비용 0원 원칙 |
| 저장소 폴더 `00_SYSTEM`\~`08_PROJECTS` (9장) | 5장의 구조 | Claude Code가 읽는 위치는 `.claude/`로 정해져 있다. 지식과 경험(`03`, `05`)은 RAG 저장소가 담당 |
| R3는 명시적 승인 후 실행 (18장) | 차단하고 사람이 직접 실행 | 6장 참고 |

원문과 같은 부분: Phase 1의 4개(Orchestrator, Knowledge, Planning, Fact-check)를 먼저 만든다. 에이전트 원본을 직접 덮어쓰지 않고 회귀 테스트 후 새 버전으로 올린다(11장). 에이전트 자체의 품질을 테스트 데이터로 측정한다(23장).

**미검증으로 남은 항목**

- [ ] hook 입력 JSON의 전체 필드 (순서 1에서 실측). 2026-11-30 부분 확인: `guard.py`와 `audit.py`가 읽는 필드(`tool_name`, `tool_input.command`, `tool_input.file_path`, `cwd`, `agent_type`)는 샘플 입력으로만 시험했고, 앱이 실제로 보내는 JSON은 아직 보지 못했다 2026-11-30 공식 문서(code.claude.com hooks 참조)를 서브에이전트가 읽고 보고한 내용(직접 열어 확인한 것은 아님): PostToolUse 입력은 `session_id`, `cwd`, `tool_name`, `tool_input`, `tool_response`, `tool_use_id` 등이고 에이전트 안에서는 `agent_id`, `agent_type`도 온다. 현재 hook이 읽는 필드와 맞다. PowerShell 호출의 `tool_name`이 정확히 `"PowerShell"`인지와 그 `tool_response` 구조는 문서에 없다
- [ ] Windows에서의 hook 명령 형식. 2026-11-30 부분 확인: 이 PC에서 `python`은 Windows 스토어 스텁이라 exit 49로 실패하고 `py`(Python 3.13.17)는 동작해, `settings.json`의 hook 명령을 `py`로 바꿨다(커밋 76c6744). 샘플 입력으로 `guard.py`가 `.env`, `Remove-Item -Recurse`, `git push --force`를 exit 2로 막는 것은 확인했다. 새 세션에서 hook이 실제로 발동하는지와 `${CLAUDE_PROJECT_DIR}`가 풀리는지는 아직 확인하지 못했다 같은 날 문서 조사(서브에이전트 보고): `command`+`args` 분리는 쉘 없이 실행 파일을 직접 띄우는 "exec form"으로 문서에 있고 현재 설정과 일치한다. Windows에서는 `command`가 `.exe`로 풀려야 하며 `py.exe`가 해당한다는 것은 보고자의 추론이다. `${CLAUDE_PROJECT_DIR}`는 exec form의 `args`에서 풀린다고 문서 예시가 보인다. 프로젝트 `settings.json`은 세션의 주 작업 폴더에서 읽으며, 추가 폴더(`--add-dir`)의 hook이 로드되는지는 문서에 없다. 이 세션(주 폴더 `C:\simhwa`, `C:\PAAP`는 추가 폴더)에서 쉘 명령을 여러 번 실행해도 `logs/`가 생기지 않았다. 추론: `C:\PAAP`를 주 폴더로 연 새 세션에서 확인해야 한다. 안 되면 `claude --debug`의 로그(`~/.claude/debug/<session-id>.txt`)로 원인을 본다 2026-11-30 실측: `C:\PAAP`를 기본 폴더로 연 새 세션에서 쉘 명령(`git status --short`) 1회 실행 후 `logs/audit.jsonl`에 `PostToolUse`(tool_name `Bash`, blocked false) 기록 1줄이 생겼고 직접 열어 확인했다. 따라서 `py` 명령, `args` 형식, `${CLAUDE_PROJECT_DIR}` 해석은 이 앱에서 동작한다(audit hook 기준). 2026-11-30 실측(같은 세션): `guard.py`(PreToolUse)가 Bash와 PowerShell 도구 양쪽에서 6개 규칙(`.env`, `secrets/`, `rm -r`, `Remove-Item -Recurse`, `rmdir /s`, `git push --force`)을 모두 차단했고 `logs/audit.jsonl`에 `blocked: true` 기록(`tool_name`은 `Bash` 또는 `PowerShell`)이 남은 것을 직접 열어 확인했다. 우회 변형 4건(따옴표 쪼개기 `.e""nv`, `git push origin +main`, `Remove-Item -r`, `ri -Recurse`)은 원본 `guard.py`를 통과해서 `guard.py`를 보완했고(따옴표·백틱을 지운 사본도 검사, `+refspec` 규칙 추가, `-Recurse` 접두어 축약과 별칭 추가), 보완본이 같은 우회 4건을 실제 세션에서 차단하는 것과 `echo .environment`, `echo git push origin feat+x`가 통과하는 것을 확인했다. 오프라인 44개 케이스(기존 10, 우회 14, 정상 19, Read 도구 1)에서 보완본은 기대와 어긋난 것이 0건이었고 원본은 12건이었다. 같은 날 추가 우회 14건을 시험해 13건이 통과해 규칙을 더 넣었다(원격 삭제와 미러 push, `find -delete`·`xargs rm`·`robocopy /MIR`·`rmtree(`, 재귀 목록 파이프 삭제, 비밀정보 와일드카드, `eval`·`base64 -d`·`Invoke-Expression` 같은 동적 실행, 백슬래시 이스케이프). 오프라인 45개와 31개 케이스에서 보완본은 기대와 어긋난 것이 0건이었고(오탐 3건은 규칙을 좁혀 해소), 실제 세션에서 새 규칙의 차단과 `--delete-me`, `ls docs/sec*/`, `git push origin HEAD:main`, `npm run eval`의 통과를 확인했다(커밋 40a02c4). `audit.jsonl`에서 PowerShell 도구 호출의 `PostToolUse` 기록(`tool_name` `PowerShell`)도 직접 열어 확인했다. 변수로 이름 조립(`V=.e; cat ${V}nv`), 인터프리터 안 문자열 연결, PowerShell 문자열 연결 3건은 명령 문자열만 보는 hook으로는 막을 수 없어 deny로는 통과한다(알려진 한계). 대신 `guard.py`가 동적 구성에 `ask`(사용자 확인)를 요구하게 했고(커밋 1efe3bf), 오프라인 시험에서 기존 deny 판정이 그대로이고 정상 명령 20건에 `ask`가 뜨지 않았으며, 2026-11-30 실제 세션에서 확인창이 뜨고 허용하면 실행되고 거부하면 실행되지 않는 것을 확인했다. 공식 문서 조사(서브에이전트가 원문을 인용해 보고한 것이고 직접 열어 확인하지는 않음): Windows 네이티브에서는 샌드박스가 동작하지 않아 쉘이 읽는 파일을 OS 수준으로 막는 공식 수단이 없다. 그래서 비밀정보는 저장소 밖에 두는 것이 주된 대책이다(사용자가 직접 점검). hook이 실패하거나 시간 초과되면 호출이 통과하는 것이 기본이고 `onFailure: "block"`이 해법이다. 확인한 것(2026-11-30): `claude.exe --version`이 2.1.330이라 `onFailure`를 쓸 수 있고(아직 settings.json에 넣지 않음), 비대화형(`-p`)에서 `ask`는 명령이 실행되지 않는다. 아직 확인하지 못한 것: v5.1 새 `ask` 규칙의 실제 확인창, 이 세션에서 시험하지 않은 그 밖의 우회, 2026-11-30 10:28에 읽었던 `audit.jsonl` 첫 기록이 나중에 파일에서 사라진 원인(현재 첫 기록은 10:34:47)
- [ ] Windows의 Claude Code가 쉘 명령에 `Bash`와 `PowerShell` 중 어느 도구를 쓰는지 (권한 규칙과 hook의 `matcher`를 어느 쪽에 쓸지 결정). 2026-11-30 관찰: 이 세션에는 두 도구가 모두 있다. 현재 `matcher`는 `Bash|PowerShell`로 둘 다 덮는다. 문서 조사: Windows에서 Git Bash가 없으면 Bash 도구가 등록되지 않아 `Bash`만 매칭하는 hook은 발동하지 않으므로 `Bash|PowerShell`이 맞다(서브에이전트 보고)
- [ ] Max 구독으로 Claude Code를 스크립트에서 반복 호출하는 것이 허용되는지 (평가 자동화 여부)
- [ ] 데스크톱 앱의 Code 탭이 같은 settings.json과 hooks를 쓰는지. settings 문서는 터미널, IDE 확장, 데스크톱 앱이 같은 설정 파일을 읽는다고 적고 있어 \[확인됨\]에 가깝지만, hooks까지 동일한지는 실측한다. 문서 조사(서브에이전트 보고): hooks 참조가 터미널, IDE 확장, 데스크톱 앱, 클라우드 세션에서 같은 hook 이벤트가 발동한다고 적고 있다. "Code 탭"이라는 표현은 문서에 없고, 이 앱에서의 실제 발동은 아직 실측하지 못했다. 2026-11-30 실측: 데스크톱 앱에서 `C:\PAAP`를 기본 폴더로 연 세션에서 audit hook이 발동했다. `guard.py` 차단은 같은 날 실측으로 확인했다(위 Windows hook 명령 항목)

**확정된 결정** (권장안을 앞에 적음)

| # | 사항 | 권장 | 대안 |
| --- | --- | --- | --- |
| 1 | subagent 중첩 | 끔(depth 1). 위임은 메인 세션만 | 기본값 3단계 유지 |
| 2 | 반복 실행 횟수 | 케이스당 3회 | 1회(빠르지만 우연한 통과를 못 걸러냄) |
| 3 | 에이전트 파일 위치 | PAAP 저장소의 프로젝트 scope | `~/.claude/`의 개인 scope |
| 4 | subagent 기본 모델 | `inherit`(메인 세션과 같음) | 원문 23장처럼 작업 난이도별로 배정. 읽기 전용 조사는 더 작은 모델로 한도 절약 |
| 5 | R1(코드 작성, 테스트)의 승인 | Manual 유지. 파일 수정마다 승인 | 원문대로 작업 공간 내 자동 실행(`acceptEdits` + 테스트 명령 `allow`) |

## 독립 검증 3층 결정과 가정 (2026-12-04)

SPEC·DECISIONS·ASSUMPTIONS에 해당하는 별도 파일이 저장소에 없어(`DECISIONS`, `ASSUMPTIONS` 검색 결과 없음) 이 장에 둔다. 요구사항 IV-1~IV-5는 `07-scoring/SPEC.md` 4장에 있다.

**DECISIONS**

| 날짜 | 결정 | 제약 |
| --- | --- | --- |
| 2026-12-04 | 독립 검증을 3층 혼합으로 설계한다 | 우선순위는 결정적 > 사람 > 격리 세션 |
| 2026-12-04 | 격리 세션 판정은 단독으로 통과를 만들지 못하며 독립 검증이 아니다 | 결정적 검증과 어긋나면 보류 |
| 2026-12-04 | 결정적 검증이 실패했고 격리 세션이 통과하면, 실패 기준이 required·critical일 때만 승인불가, 그 외는 보류 | |
| 2026-12-04 | 격리 세션 실행기는 이번 범위에서 제외하고 2단계에서 따로 승인받는다 | |
| 2026-12-04 | 세부 결정 10건을 권장안으로 승인: 사람 > 격리, 결정적 불가 시 사람 판정, 선택 기준의 어긋남은 보류, 전체 독립 검증 표시는 필수·critical 기준 기준, 기존 케이스 작성자는 `미확인`, 케이스 필드는 텍스트 검사, Orchestrator 재평가는 이번 범위 제외 | 사용자 승인 |

**ASSUMPTIONS** (확인 결과)

| 가정 | 확인 방법 | 결과 |
| --- | --- | --- |
| Scoring이 required·critical 실패에 승인불가를 내는 구조다 | `scoring.py` 열람 | 맞다(`scoring.py`의 `blocking` 분기) |
| `CLAUDE.md` 수정이 보호 경로(ask 대상)가 아니다 | `settings.json`, `guard.py` 열람 | 맞다. 그러나 `CLAUDE.md`를 바꾸면 Orchestrator를 `built`로 되돌려 재평가해야 한다(4장). 이번 범위에서는 재평가하지 않았다 [미검증] |
| 입력 JSON에 새 필드를 선택 항목으로 추가해도 기존 연결에 영향이 없다 | 기존 Scoring 테스트 회귀 | 기존 13개 테스트 통과. Evaluation → Scoring 연결은 원래 한 번도 실행하지 않았다 [미검증] |
| `claude -p` 반복 호출이 구독에서 허용된다 | 2단계에서 확인 | [미확인] |

## Sources

모두 2026-11-27에 열어 확인했다.

- [Claude Code: sub-agents](https://code.claude.com/docs/en/sub-agents)
- [Claude Code: skills](https://code.claude.com/docs/en/skills)
- [Claude Code: settings](https://code.claude.com/docs/en/settings)
- [Claude Code: permissions](https://code.claude.com/docs/en/permissions)
- [Claude Code: hooks](https://code.claude.com/docs/en/hooks) (앞부분만 읽음)
