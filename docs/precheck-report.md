# 복사 전 사전 점검 기록 (2026-12-08)

복사 기준: PAAP `c1b485e`(브랜치 `feat/independent-verification`), simhwa `e5f78b7`(`main`)의 **커밋된 내용(HEAD)**. 히스토리는 가져오지 않았다.

## 1. 원본 git 상태
- 두 repo 모두 미push 커밋 0개.
- PAAP: 작업트리에 `run_tests.py`가 남긴 `test_result.txt` 변경 2개(복사 제외).
- simhwa: `webui/security` 등 문서 4개가 미커밋 수정 상태(복사 제외, 원본에만 있음):
  `webui/security/accepted-risks-decision.md`, `webui/security/open-issues.md`, `webui/team/reports/security.md`, `webui/team/tasks/security.md`.
  첫 커밋에는 빠졌으나 두 번째 커밋에서 이 4개를 원본 작업트리 파일로 덮어썼다(비밀값·개인 경로 재검사 0건).

## 2. 기준 시험 (원본을 건드리지 않으려 임시 복사본에서 실행)
- webui `gradlew test`: BUILD SUCCESSFUL, 실패 0. XML 집계 263개·skipped 0(문서의 "141개 중 139 통과 2 skipped", `server/README.md`의 "227개: 225 통과 2 skipped"와 다름. 집계 방식 차이일 수 있으나 확인하지 못함).
- paap `run_tests.py`: `evals/scoring` 종료 코드 0·31개 OK, `evals/evaluation/fixtures/clean` 종료 코드 0·2개 OK, `evals/execution/fixtures/mini` 종료 코드 1(2개 중 1개 실패, 평가용 fixture라 의도된 실패로 보임).

## 3. 비밀값·개인정보·부적합 문구
- 실제 키·토큰 0건. 패턴 히트는 시험용 가짜 값(`sk-ant-FAKE…`, `ExecGuardTest`/`ActStub`의 가짜 키, `qa-pass-1234`).
- PC 사용자명이 든 경로 1건(`webui/qa/summary-latest.md`)은 `C:\Users\<사용자>\…`로 치환했다.
- 이메일 주소 0건. GitHub 계정명·repo URL·Git 계정명은 `webui/security/precommit-scan.md`, `webui/team/reports/security.md` 등에 남아 있다(private repo라 그대로 둠, 공개 전 재검토).
- 공개 전 재검토 대상: `webui/security/` 문서 29개(위협 모델·미해결 취약점), `webui/research/news-eval/` 등의 실제 기사 제목·요약·기자 이름, 언론사별 "AI학습 이용 금지"·robots 이용조건 문구(`docs/spec-news-collection.md`, `research/news-pipeline.md`), 약관 확인 필수 결정(`docs/decisions.md` U-11·D-41).
- 개인 PC 설정 `C:\simhwa\.claude\settings.local.json`(외부 도구 hook 경로 포함)은 git 제외 파일이라 복사하지 않았다.

## 4. 제외한 것
`.git`, `logs/`(audit 로그 포함, PAAP `.gitignore`가 이미 무시), 빌드·의존성(`build`, `.gradle`, `node_modules`, `server/bin`), 런타임 데이터(`data/`, `*.mv.db`), 작업트리의 `test_result.txt` 변경.
복사는 `git archive`(추적 파일만)로 했고, 하위 `.gitignore`는 원본 그대로다.

## 5. `.claude`·hooks·`CLAUDE.md`
- `paap/.claude/settings.json`의 hooks는 `${CLAUDE_PROJECT_DIR}/.claude/hooks/*.py`를 가리킨다. `paap/`를 프로젝트로 열면 정상, 이 루트에서 열면 `paap/.claude`와 `paap/CLAUDE.md`가 적용되지 않는다.
- hooks는 `CLAUDE_PROJECT_DIR`(없으면 cwd) 아래 `logs/`에 기록한다.
- `webui/`에는 `.claude`·`CLAUDE.md`가 없다.
