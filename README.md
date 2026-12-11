# ProjectHub + PAAP

**뉴스를 모아 AI가 만들 프로젝트를 제안하고, 자리를 비워도(AFK) 설계부터 개발까지 끝내 주는 시스템**입니다. 뉴스가 없어도 아이디어를 직접 넣으면 같은 흐름으로 진행됩니다. 마지막은 사람이 결과물을 보고 확인·수정합니다.

로컬 개인용입니다. 상용 서비스가 아니며 내 PC(127.0.0.1)에서만 동작합니다.

## 왜 만들었나

- 기획 단계가 막막했고, 뉴스에 담긴 사회 문제마다 해결 방안을 프로젝트로 만들어 보고 싶었습니다.
- AI를 혼자 두면 범위 밖 파일을 고치거나 결과를 부풀려 보고할 수 있어 불안했습니다. 그래서 **AI가 일하는 규칙과 안전장치**를 함께 만들었습니다.

## 세 부분

| 부분 | 역할 |
|---|---|
| **ProjectHub** (관리 사이트) | 오늘의 뉴스, 프로젝트 제안, 개요, 할 일 목록, 스프린트 보드, 요구사항, 설계, 화면 설계, 문서 |
| **PAAP** (AI 규칙·안전장치) | 에이전트 역할 규칙, 허락된 파일만 고치게 하는 hook, 위험 명령 차단, 기록, 평가 |
| **AFK 파이프라인** (자리 비움 실행기) | 제안 → 심사 → 설계 → 작업 지시서 → 무인 개발 → 사후 검사 → 결과 반영을 사람 없이 이어서 실행 |

## 실제 사례: TNLC

AFK 파이프라인이 뉴스에서 고른 제안 하나를 사람 없이 끝까지 진행해 파일 13개를 만들었습니다(범위 밖 쓰기 0, 외부 주소 0). AI가 보고서에 "확인 못 함" 항목을 남겨서, 서버는 자동 반영하지 않고 **사람 확인 대기**로 두었습니다. 의도한 동작입니다.

## 구성

| 폴더 | 내용 | 기술 |
|---|---|---|
| `frontend/` | **ProjectHub 화면**(개요·백로그·스프린트 보드·설계·뉴스·AI 제안) | **React 18 + Vite** + Tailwind |
| `backend/` | **ProjectHub 서버** (REST API, 뉴스 수집, AI 제안·설계, 작업 명세 내보내기) | Java 17, Spring Boot 4.2, Spring JDBC |
| `db/` | `schema.sql`(표 정의 원본), `init.sql`(DB·계정 만들기), `README.md`(MariaDB 준비·H2 이전) | **MariaDB** |
| `qa/` | API 계약·화면 시험 스크립트(`run-all.ps1`) | Node.js, PowerShell |
| `paap/` | **PAAP**(Personal AI Agent Platform): AI 에이전트 규칙, 안전장치(hook), 평가 체계, AFK 파이프라인 | Python 3(표준 라이브러리), Claude Code |
| `docs/` | 설계 문서(연동·결과 반영·AFK 파이프라인 등). ProjectHub 문서·결정 기록·보안 검토는 `docs/projecthub/` | |
| `archive/` | 쓰지 않는 옛 초안(`server-node-draft/`) | |

## 전체 흐름

```
뉴스 자동 수집 → AI 프로젝트 제안 → 실사용 심사 → 프로젝트·이슈 생성
  → AI 설계 → AI 자동 승인(표시·되돌리기 가능) → 작업 명세 내보내기
  → Claude Code가 무인으로 개발(PAAP 규칙·범위 제한)
  → 사후 검사 → 결과 파일(paap-result.json) → ProjectHub가 이슈 상태·진행률에 반영
  → 사람이 결과물과 보고서를 보고 수정
```

설계 원칙: **웹 서버는 AI를 실행하지 않습니다.** 서버는 명세를 만들고 결과 파일을 읽기만 하고, AI 실행은 서버 밖 스크립트(`paap/tools/afk_pipeline.py`)가 맡습니다.

## 실행 방법 (Windows)

### 1. 준비물
- JDK 17 (Gradle은 래퍼가 받아옵니다)
- Node.js 20 이상 (화면 빌드)
- MariaDB 11.x — 또는 MariaDB 없이 `h2` 프로필로 파일 DB 사용
- Python 3 (`py` 런처), AI 기능을 쓸 때만 Claude Code CLI

### 2. DB 만들기 (MariaDB)
```sql
CREATE DATABASE projecthub CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'projecthub'@'localhost';            -- 로컬 전용. 비밀번호를 쓰려면 IDENTIFIED BY '...' 후 DB_PASSWORD 환경 변수
GRANT ALL PRIVILEGES ON projecthub.* TO 'projecthub'@'localhost';
```
(같은 SQL이 `db/init.sql`에 있습니다. 시험 DB·H2 이전은 `db/README.md`.) 표는 서버가 처음 뜰 때 `db/schema.sql`로 만듭니다. 접속 설정은 환경 변수 `DB_HOST`·`DB_PORT`·`DB_NAME`·`DB_USER`·`DB_PASSWORD`(기본 127.0.0.1:3306/projecthub, 사용자 projecthub, 비밀번호 없음).

### 3. 화면 빌드와 서버 실행
```powershell
cd frontend
npm ci
npm run build                 # dist/ 생성 → 서버가 / 와 /assets/** 로 내려줌

cd ..\backend
.\gradlew.bat bootRun         # http://127.0.0.1:3001
# MariaDB 없이:  .\gradlew.bat bootRun --args="--spring.profiles.active=h2"
# 혼자 쓰는 PC에서 로그인 없이: --args="--app.local-single-user=true"
```
AI 기능(챗봇·제안·설계)은 기본 꺼짐입니다. 켜는 법과 모든 설정은 `backend/README.md`를 보세요.

### 4. AFK 파이프라인 (선택, Claude Code 필요)
```powershell
# 서버를 로컬 1인 모드 + AI 켬 + app.handoff.root 지정으로 띄운 뒤
py -I paap\tools\afk_pipeline.py --from-news                     # 뉴스에서 시작
py -I paap\tools\afk_pipeline.py --new "이름" --key ABC --goal "목표" --req "요구 1"   # 직접 만든 프로젝트
py -I paap\tools\afk_pipeline.py --project-id 12 --dry-run       # 계획만 출력
```
보고서는 `C:\paap-afk\reports\`에 남습니다. 사용법·안전장치·멈춤 해제는 `paap/tools/README.md`.

## 시험

```powershell
cd backend;       .\gradlew.bat test                  # 서버 시험(시험은 H2 MariaDB 호환 모드)
cd qa;           .\run-all.ps1                       # API 계약·화면 시험(크롬 필요)
cd paap;          py -B -m unittest discover -s tools/tests       # AFK 파이프라인(가짜 서버·가짜 AI)
cd paap;          py -B -m unittest evals.hooks.test_scope        # 범위 hook
```

## 안전장치 요약

- **범위 hook**(`paap/.claude/hooks/scope.py`): AI는 명세에 적힌 파일만 고칠 수 있고, 범위 밖 쓰기는 무인 실행에서 자동 거부됩니다.
- **위험 명령 차단**(`guard.py`), **모든 도구 호출 기록**(`audit.py`).
- AFK: 웹 접근 끔, 셸은 Python 시험 명령만, 하루 실행 상한, 30분 제한, 사후 검사(폴더 밖 변경·외부 URL·점 파일·설치 파일), 멈춤 파일(HALT).
- 결과 반영: 결과 파일을 엄격하게 검사하고(크기·형식·허용 목록·링크 거부·폴더 권한), 조건이 깨끗할 때만 자동 반영, 아니면 사람 확인. 되돌리기 가능.
- 모든 AI 보고에 신뢰 표시(사실/추론/가설/미확인)와 독립 검증 여부를 붙입니다. 같은 AI의 자기 확인은 "독립 검증 아님"입니다.

## 한계

- AI의 "충족" 보고는 자기 보고입니다. 서버는 파일 존재·범위·종료 코드만 결정적으로 확인합니다.
- 정적 웹 결과물은 무인 환경에서 화면 동작 시험을 못 해 "미검증"으로 남습니다.
- AI가 쓴 시험 코드를 실행하는 것은 남은 위험입니다(격리 실행은 다음 단계).
- 지원하는 결과물 종류: 정적 웹, Python(표준 라이브러리), 문서.

## 더 읽을 곳

- 설계 결정 기록: `docs/projecthub/docs/decisions.md` (D-1 ~ D-95)
- 결과 자동 반영 설계: `docs/design-paap-result-sync.md`
- AFK 파이프라인 설계: `docs/design-afk-pipeline.md`
- ProjectHub ↔ PAAP 연동 설계: `docs/design-paap-link-D89.md`
- PAAP 에이전트 규칙: `paap/CLAUDE.md`, `paap/agents-spec/`

## Claude Code로 열 때

`paap/.claude`(설정·hook)와 `paap/CLAUDE.md`는 **`paap/` 폴더를 프로젝트로 열 때만** 적용됩니다. ProjectHub 작업 명세로 개발할 때는 `paap/`에서 열고 대상 폴더를 `--add-dir`로 붙입니다(예: `cd paap` → `claude --add-dir <대상 폴더>`).
