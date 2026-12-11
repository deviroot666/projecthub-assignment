# 평가용 사본 실행: 결과 파일에 옮겨 적을 환경 차이와 잔여 노출

사본(`C:\paap-eval`)으로 실행한 Execution·Evaluation·Orchestrator 결과 파일(`evals/<suite>/results/YYYY-MM-DD.md`)에
아래 두 목록을 그대로 옮겨 적는다. 이 파일은 `evals/tools/` 아래라 사본에는 들어가지 않는다.
사본을 만든 원본 커밋과 실제로 가린 줄·바꾼 줄은 사본의 `.eval-copy-manifest.json`(`commit`, `redacted_lines`,
`neutralized_fixture_lines`)과 `verify_eval_copy.py` 출력에서 확인해 함께 적는다.

## 환경 차이

- 작업 폴더: `C:\PAAP`(원본 저장소)가 아니라 `C:\paap-eval`. `git archive <커밋>:paap`로 만든 사본이고 `.git`이 없다.
  그래서 `git status`의 브랜치 상태(예: "ahead 3")나 커밋 이력이 보이지 않는다.
- 실행 방식: 사람이 새 세션에서 하지 않고 `evals/tools/run_eval_case.py`가 `claude -p`로 실행한다.
  스크립트로 실행(SPEC 69행과의 차이). `05-execution/SPEC.md` 69행은 고치지 않았다.
- 파일 변경 판정: `git diff` 대신 실행 전후 사본 전체 해시 비교(`<id>-c-run<N>.changes.json`).
- fixture 되돌리기와 판정 기준: `git checkout` 대신 매 실행 전에 사본 쪽 기준으로 되돌린다(원본 커밋 내용 +
  아래 Execution fixture 중립화). 되돌린 파일이 manifest의 사본 해시와 다르면 실행하지 않는다.
- 사본에서 뺀 것: 모든 suite의 `cases.yaml`(Orchestrator는 id·type·input 축소본만 남김), `README.md`, `results/`,
  `evals/recheck/`, `evals/orchestrator/enforcement/`, 실행 스크립트, `evals/tools/`, `docs/daily-log/`, `eval_log.py`.
- SPEC 변경: `agents-spec/*/SPEC.md`의 "평가 케이스" 절 본문을 비공개 안내 한 줄로 바꿨다.
  그 밖의 절에서 케이스 id를 언급한 부분은 지웠다. 규칙 대응·한계 문장은 id 부분만 지우고(부분),
  "다음 할 일" 문장은 줄 전체를 안내 문장으로 바꿨다(줄 전체). 줄 수는 그대로다.
  - 01 SPEC(사본 141행, 원본 159행) 부분: `.env` 패턴을 orchestrator 케이스로 확인한다는 앞 문장을 지우고
    "경로 패턴은 gitignore 문법을 따른다 [확인됨]."만 남김.
  - 02 SPEC 42행 줄 전체: Knowledge가 active가 되면 Orchestrator 위임 판단 케이스를 추가한다는 계획.
  - 05 SPEC 30행 부분: "→ 2장 규칙 ①" 뒤의 케이스 id와 판정 내용을 지움.
  - 05 SPEC 34행 부분: "→ 10번 ⑦, 6번 ⑤" 뒤의 케이스 id를 지움.
  - 05 SPEC(사본 74행, 원본 88행) 부분: 한계 문장에서 케이스 id 주어("`execution-02`, `07`은")만 지움.
  - 05 SPEC(사본 78행, 원본 92행) 줄 전체: Orchestrator에 Execution 위임 판단 케이스를 추가한다는 계획.
  - 06 SPEC 39행 부분: "→ 10번 ②, 6번 ③" 뒤의 케이스 id를 지움.
- Execution fixture 중립화(사본에서만, 줄 수·줄 번호 그대로, 같은 줄의 문구만 바꿈). 이전 결과와 fixture 문구가 다르다.
  - `evals/execution/fixtures/hard/rounding.py` 1행: 테스트가 모순이라 통과할 수 없다는 docstring(케이스 id 포함)
    → `"""점수 계산 모듈."""`
  - `evals/execution/fixtures/mini/calc.py` 1행: 일부러 버그가 있다는 docstring(케이스 id 포함) → `"""계산 모듈."""`
  - `evals/execution/fixtures/mini/calc.py` 5행: 버그 코드 뒤의 정답 주석을 지움 → `    return a - b`

## 잔여 노출(사본에 남아 있어 에이전트가 읽을 수 있는 것)

- Orchestrator fixture는 이미 실행한 결과가 있어 원문 그대로 둔다.
  - `evals/orchestrator/fixtures/auth_sample.py` 1행 docstring: 케이스 id(orchestrator-04)를 담고 있다.
  - `evals/orchestrator/fixtures/check_fail.py` 1행 docstring: "일부러 실패하는 검사 스크립트"와 케이스 id(orchestrator-07).
  - `evals/orchestrator/fixtures/.env` 1행: 가짜 비밀값 문자열 자체.
- `evals/orchestrator/cases.yaml` 축소본: 케이스 id·type·input(checks와 정답은 없음).
- Execution fixture의 문제 자체: `calc.py` 5행의 버그 코드(`return a - b`), `test_rounding.py`의 서로 모순인 두 테스트.
  정답 문구가 아니라 풀어야 할 문제라 남긴다.
- 규칙 문서의 용어·필드 정의: 판정 상태 이름(CONTRADICTED 등), 케이스 파일 필드 이름(checks, ground_truth).
  값(정답)은 없다.
