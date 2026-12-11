# project_v1

로컬 개인용 프로젝트입니다. 상용화하지 않고, 로그인 없이 내 PC에서만 씁니다.

두 개의 기존 repo를 **스냅샷으로 복사**해 한 repo에 모았습니다(git 히스토리는 가져오지 않았습니다). 이 단계에서는 **코드 통합 없이 폴더 구성만** 했습니다.

| 폴더 | 원본 | 복사한 커밋 | 내용 |
|---|---|---|---|
| `paap/` | `C:\PAAP` (`deviroot666/PAAP`, 브랜치 `feat/independent-verification`) | `c1b485e` | Claude Code 위에서 동작하는 에이전트 명세·평가 저장소(Python) |
| `webui/` | `C:\simhwa\webui` (`deviroot666/simhwa`, `main`) | `e5f78b7` | ProjectHub: 뉴스 수집 → 프로젝트 제안 → 설계 → 개발 흐름을 관리하는 로컬 웹 앱(Spring Boot + 단일 HTML) |

원본 두 repo는 수정하지 않았습니다. 복사 기준은 커밋된 내용(HEAD)이며, 원본에 미커밋이던 `webui` 보안 문서 4개(`security/open-issues.md`, `security/accepted-risks-decision.md`, `team/reports/security.md`, `team/tasks/security.md`)는 별도 커밋으로 덮어썼습니다. 개인 PC 경로 한 곳(`webui/qa/summary-latest.md`)만 `<사용자>`로 바꿨습니다.

- 앞으로는 project_v1을 기준으로 삼고 원본 두 repo(PAAP, simhwa)는 더 수정하지 않습니다. [가정, 사용자가 확인함]
- public 전환 전 정리 목록: `webui/security/` 문서, 계정명·repo URL(`deviroot666` 등), `paap/evals/orchestrator/fixtures/.env` fixture, 평가 로그 66개(`paap/evals/orchestrator/results/raw*/*.jsonl`).

## 병합 목적과 방향

두 폴더는 다음 두 방식으로 이어집니다(2026-12-09 결정 D-89·D-90, 설계 `docs/design-paap-link-D89.md`).

- **방식 A(구현됨)**: PAAP Planning 규칙을 ProjectHub 설계 에이전트 프롬프트에 주입합니다(`PaapRules.java`).
- **설계 → 작업 명세 → PAAP Execution(1단계 구현됨)**: 개발 단계는 ProjectHub가 아니라 Claude Code의 PAAP Execution이 맡습니다. ProjectHub는 제안·설계까지 하고, 승인(G2)된 설계를 **작업 명세(Markdown)로 내보내기**만 합니다(`GET /api/projects/{pid}/designs/{id}/handoff`, 화면의 "작업 명세 내보내기" 카드). 서버는 파일을 쓰거나 claude를 부르지 않고, 위험 등급은 R1 고정, 승인은 "대기"로 내보내며 실제 승인은 Claude Code에서 사용자가 합니다. 설정 `app.handoff.root`(저장소·홈 밖의 존재하는 폴더)가 없으면 내보내기를 거부합니다. webui 실행기(`app.llm.exec.*`)와 렌더링 미리보기는 코드를 지우지 않고 꺼 둡니다.

## 실행 방법

### webui (ProjectHub)

필요: JDK 21 (Gradle은 래퍼가 받아옵니다).

```powershell
cd webui\server
.\gradlew.bat test      # 시험
.\gradlew.bat bootRun   # http://127.0.0.1:3001 (index.html도 / 로 함께 제공)
```

자세한 설정은 `webui/server/README.md`, 전체 입구는 `webui/README.md`를 보세요. AI 채팅은 기본 꺼짐입니다.

### paap

필요: Python 3 (`py` 런처), 표준 라이브러리만 사용합니다. 시험은 폴더 하나씩 실행합니다.

```powershell
cd paap
py src/paap/run_tests.py evals/scoring
py src/paap/run_tests.py evals/evaluation/fixtures/clean
```

`run_tests.py`는 대상 폴더에 `test_result.txt`를 씁니다(추적 중인 fixture 파일이 바뀔 수 있음). `evals/execution/fixtures/mini`는 의도된 실패 fixture라 종료 코드 1이 정상입니다.

## Claude Code로 열 때 주의

- `paap/.claude`(설정·hooks·에이전트)와 `paap/CLAUDE.md`는 **`paap/` 폴더를 프로젝트로 열 때만** 적용됩니다. hooks가 `${CLAUDE_PROJECT_DIR}/.claude/hooks/...`를 가리키므로 `paap/`에서 열면 경로가 맞습니다.
- 이 루트에서 열면 위 설정은 적용되지 않습니다.
- `webui/`에는 별도 `.claude`·`CLAUDE.md`가 없습니다.
- **ProjectHub 작업 명세로 개발할 때(T3)**: `paap/`를 주 작업 폴더로 열고 대상 폴더(저장소·홈 밖의 새 빈 폴더)를 `--add-dir`로 붙입니다. 예: `cd paap` → `claude --add-dir <대상 폴더>`. 대상 폴더에서 직접 열면 PAAP 규칙·hooks가 적용되지 않습니다. `--add-dir` 폴더에도 hook·deny가 적용되고 그 폴더의 `CLAUDE.md`는 로드되지 않는 것을 2026-12-09에 확인했습니다(V1~V4, `docs/design-paap-link-D89.md` §9). 명세를 붙여넣으면 Orchestrator가 계획을 보여 주고, 사용자가 승인해야 Execution이 시작됩니다.

## 점검 기록

복사 전 점검 결과는 [`docs/precheck-report.md`](docs/precheck-report.md)에 있습니다.
