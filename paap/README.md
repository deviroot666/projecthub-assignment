# PAAP

Claude Code 위에서 동작하는 에이전트 20개의 명세 저장소입니다. 에이전트의 양식, 권한 강제 방식, 평가 규칙을 문서로 정하고, 에이전트마다 명세 → 평가 케이스 → 실행 파일 순서로 만들어 갑니다.

> 현재 단계(2026-12-10): 핵심 8개가 모두 `active`입니다. 최근 변경: Execution v1.1.0(케이스 9개, 승인 범위를 hook `.claude/hooks/scope.py`로 강제, 태그 `execution-v1.1.0`). 상태와 근거는 각 `agents-spec/*/SPEC.md` 첫 절에 있습니다. 확장 12개는 아직 시작하지 않았습니다.

## 유지 원칙

- Python 단일 스택, 추가 비용 0원 (Claude Max 구독)
- 같은 모델이 한 검증은 독립 검증이 아니다. 테스트 결과, 원문 출처, ground truth로 검증한다
- 권한은 프롬프트가 아니라 `settings.json`과 hooks로 강제한다
- 단일 가중 점수를 만들지 않는다. 항목별 pass/fail로 판정한다
- 에이전트마다 평가 케이스 5개 이상을 통과해야 다음 에이전트로 넘어간다

## 문서

| 경로 | 내용 |
| --- | --- |
| [`agents-spec/00-common.md`](agents-spec/00-common.md) | 공통 명세: 공식 문서 검증 결과, 형태 선택 기준, 명세 양식 12항목, 파일 배치, 권한 강제, 입출력 계약, 평가 규칙, 진행 절차 |
| [`agents-spec/01-orchestrator/SPEC.md`](agents-spec/01-orchestrator/SPEC.md) | Orchestrator 명세: `CLAUDE.md` 규칙 초안, 권한 설정(`settings.json`, hook 2개), 평가 케이스 7개 |

## 에이전트 목록

형태는 역할마다 정합니다. 질문을 위에서부터 적용해 처음 "예"가 나온 형태를 고릅니다: 결정적인 일은 **코드**, 대화와 전체 맥락이 필요하면 **메인 세션 규칙**, 읽을 양이 많거나 도구를 좁혀야 하면 **subagent**, 정해진 절차면 **Skill**.

**핵심 8개**

| 순서 | 에이전트 | 형태 |
| --- | --- | --- |
| 1 | Orchestrator | 메인 세션 규칙 (`active`, v1.1.0) |
| 1 | Knowledge | subagent + Skill 2개 (`active`, v1.1.0) |
| 1 | Planning | Skill (`active`, v1.1.0) |
| 1 | Fact-check | subagent(읽기 전용) + 코드 (`active`) |
| 2 | Execution | 메인 세션 규칙 + 범위 강제 hook (`active`, v1.1.0) |
| 2 | Evaluation | 코드 + subagent(읽기 전용) (`active`, v1.0.0) |
| 2 | Scoring | 코드 (`active`, v1.0.0) |
| 2 | Memory | 코드 + Skill (`active`, v1.0.0) |

**확장 12개 (잠정)**: Research, Classification, Hypothesis, Data Analyst, Backend, Frontend, Database, Security, Test, Code Review, Documentation, Reporting. 핵심 8개를 끝낸 뒤 형태를 다시 정합니다.

## 권한 강제 (3겹)

| 겹 | 수단 | 막는 것 |
| --- | --- | --- |
| 1 | subagent의 `tools` allowlist | 목록에 없는 도구 전체 |
| 2 | `settings.json`의 `permissions.deny` / `ask` | 파일 경로, MCP 도구, 특정 subagent·Skill |
| 3 | `PreToolUse` hook (Python) | 쉘 명령 문자열 검사. 에이전트별 규칙 |

위험 등급은 R0(검색·분석) → R1(코드 작성·테스트) → R2(운영 변경·배포, 승인 필요) → R3(DB 삭제·결제·비밀정보, 차단하고 사람이 직접 실행)입니다. 어떤 에이전트도 `VERIFIED` 저장 구역에 직접 쓰지 못합니다.

## 진행 절차

에이전트 1개는 7단계를 거치고, 끝나야 다음 에이전트를 시작합니다.

1. 역할을 읽고 형태를 고른다
2. `SPEC.md` 12항목을 채운다 (`draft`)
3. 평가 케이스 5개 이상을 쓴다 (실행 파일보다 먼저)
4. 실행 파일을 만든다 (`built`)
5. `settings.json`과 hook에 제한을 추가한다
6. 케이스를 실행하고 결과를 기록한다 (`passed`)
7. 기존 에이전트의 권한 위반 케이스를 다시 실행하고 Git 태그를 붙인다 (`active`)

## 예정된 저장소 구조

아래는 공통 명세 5장의 구조입니다. 2026-12-11 기준으로 모두 있습니다: `.claude/agents/` 4개(knowledge-researcher, planning-planner, fact-checker, evaluation-reviewer), `.claude/skills/` 3개(knowledge-search, knowledge-submit, memory-propose), `.claude/hooks/` 3개(`guard.py`, `audit.py`, `scope.py`), `src/paap/` 4개(`eval_log.py`, `memory.py`, `run_tests.py`, `scoring.py`), `evals/` 아래 에이전트 8개의 평가.

```
CLAUDE.md                      메인 세션 규칙
.claude/
  settings.json                권한 규칙과 hooks 등록
  agents/<이름>.md             subagent 정의
  skills/<이름>/SKILL.md       Skill
  hooks/<이름>.py              hook 스크립트
agents-spec/                   에이전트별 명세
evals/<이름>/                  평가 케이스(cases.yaml)와 결과(results/)
src/paap/                      형태가 "코드"인 에이전트와 채점 코드
```

## 다음 할 일

핵심 8개는 모두 `active`입니다(위 현재 단계). 남은 일은 아래와 같습니다.

1. 범위 hook v5(`cd`·`Set-Location` 허용) 뒤 Execution 재평가
2. 확장 12개 중 무엇을 만들지 정하기(아직 시작 전)
3. ProjectHub(`../backend`·`../frontend`) 쪽 남은 일은 저장소 최상위 `SPEC.md`와 `docs/followups-2026-12-08.md`에 있습니다

## 미검증 항목

- hook 입력 JSON의 전체 필드(hook이 읽는 필드만 확인함)
- Max 구독으로 Claude Code를 스크립트에서 반복 호출하는 것이 허용되는지
- 데스크톱 앱의 Code 탭이 같은 `settings.json`과 hooks를 쓰는지

확인된 항목:
- Windows에서의 hook 명령 형식(exec 형식, `py`). 근거는 Orchestrator 명세 3장 "주의할 점"입니다.
- 쉘 도구: 이 PC에서는 `Bash`와 `PowerShell` 둘 다 쓰입니다. 그래서 hook `matcher`를 `Bash|PowerShell`로 둡니다(2026-11-30 `audit.jsonl` 실측, 공통 명세 10장).

자세한 내용은 공통 명세 10장을 참고하세요.
