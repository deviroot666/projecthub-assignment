# Project Hub (프로젝트 허브)

뉴스를 모아서 **새 프로젝트를 제안**받고, 그 제안을 **설계**하고, 설계를 **개발**하는 흐름을 한 화면에서 관리하는 **로컬 데모 앱**이다. 각 단계는 사람이 [승인]해야 다음 단계로 넘어간다. 개발 단계의 범위는 **배포 전까지**(격리 폴더에서 코드 생성·로컬 빌드·시험)이고, 서버에 올리기·패키지 게시·git push·외부 서비스 등록은 하지 않는다(사람이 한다).

> 앱 안에 들어 있는 "캠핑·야외활동 안전 점검 서비스"(점검 시안, 위험 규칙 v0.2)는 **예시 프로젝트(샘플 데이터)** 이지 이 앱의 본체가 아니다.

이 파일은 처음 보는 사람을 위한 입구다. 사실은 `docs/`와 `team/reports/`에 근거하고, 이 README를 쓰면서 앱·서버를 직접 실행해 확인한 것은 없다(아래 "확인 못 한 것").

## 1. 흐름과 구현 상태

```
뉴스 수집 → 기획 에이전트(프로젝트 제안) → [승인] → 설계 에이전트(프로젝트 설계) → [승인] → 개발 에이전트(구현, 배포 전까지)
```

| 단계 | 상태 | 자세히 |
|---|---|---|
| 뉴스 수집·화면 | 구현됨(언론사 RSS 8곳, 규칙 분류) | `docs/spec-news-collection.md` |
| 계정·프로젝트·이슈 | 구현됨(가입·로그인·칸반). 혼자 쓰는 PC용 **로컬 1인 모드**(로그인 없음, 기본 꺼짐) | `docs/api-reference.md`, `backend/README.md` |
| 기획 에이전트: 제안·기획 도우미 채팅 | 구현됨(**기본 꺼짐**, Claude Code CLI 필요) | `docs/spec-llm-chat.md`, `docs/spec-product-flow.md` |
| 설계 에이전트 | 구현됨(기본 꺼짐). 사람 승인 또는 AFK 자동 승인(표시·되돌리기) | `docs/decisions.md` D-85~D-93 |
| 개발 | **PAAP Execution(Claude Code)이 맡음**: 승인된 설계를 작업 명세로 내보내고, 결과 파일(`paap-result.json`)을 읽어 이슈에 반영. 무인 실행은 `paap/tools/afk_pipeline.py` | `../docs/design-paap-link-D89.md`, `../docs/design-paap-result-sync.md`, `../docs/design-afk-pipeline.md` |
| 옛 ProjectHub 실행기(`app.llm.exec.*`) | 꺼 둠(D-89로 개발은 PAAP로) | `agent/executor-design.md` |

정확한 달성도와 남은 일은 `docs/done-definition.md`, 사용자가 정할 것은 `docs/decisions.md` 맨 위 "사용자 결정 대기"에 있다.

## 2. 폴더 지도

> F-13(2026-12-11)로 폴더가 바뀌었다. 코드는 저장소 맨 위의 `frontend/`·`backend/`·`db/`·`qa/`, 이 문서들은 `docs/projecthub/` 아래에 있다. 아래 표와 본문의 `docs/`·`agent/`·`security/`·`team/` 같은 상대 이름은 모두 `docs/projecthub/` 기준이다.

| 폴더·파일 | 내용 | 쓰는 쪽 |
|---|---|---|
| `frontend/` (저장소 맨 위) | 앱 화면(Vite + React 18 + zustand + Tailwind). `npm run build`가 만든 `dist/`를 서버가 `/`와 `/assets/**`로 내려줌 | frontend |
| `backend/` (저장소 맨 위) | Spring Boot API 서버(MariaDB, `h2` 프로필로 파일 DB도 가능). `backend/README.md`가 API·실행의 기준 | backend |
| `db/` (저장소 맨 위) | `schema.sql`(표 정의 원본), `init.sql`(DB·계정 만들기), `README.md`(MariaDB 준비·H2 이전·시험 DB) | backend |
| `qa/` (저장소 맨 위) | 서버 계약·화면 시험 스크립트와 시나리오 | qa |
| `archive/server-node-draft/` (저장소 맨 위) | 예전 Node 초안(참고용, 쓰지 않음) | backend |
| `docs/` | 사용자 가이드·요구사항·로드맵·결정 로그·명세·API 문서. 시작은 `docs/README.md`(문서 지도) | docs-pm |
| `agent/` | AI 에이전트 설계(프록시·프롬프트·기획/설계/개발 에이전트) | agent-llm |
| `security/` | 위협 모델·켜기 전 체크리스트·검토 | security |
| `research/` | 뉴스 분류 규칙·정확도 검증·특보 API 조사 | data-news |
| `design/`, `design-notes/`, `components/` | 화면 SVG·PNG와 상태 시안 | designer·frontend |
| `team/` | 역할별 지시(`tasks/`)·보고(`reports/`)·`HANDOFF.md`. 규칙은 `team/README.md` | master |

## 3. 실행 방법 (Windows, PowerShell)

필요한 것: **JDK 17**(서버 `build.gradle` toolchain 기준). Gradle은 `backend/gradlew.bat` 래퍼가 알아서 받는다(처음 한 번 인터넷 필요).

```powershell
cd backend   # 저장소 맨 위에서
.\gradlew.bat bootRun
```

- 서버가 뜨면 브라우저에서 **`http://127.0.0.1:3001/`** 을 연다(포트는 `PORT`로 바꿈, 서버는 `127.0.0.1`에만 바인딩). 빌드한 `frontend/dist/index.html`을 `file://`로 직접 열면 서버 없이 **데모 모드**로 동작하고 데이터가 저장되지 않는다.
- `java`를 못 찾으면 `JAVA_HOME`을 JDK 17 설치 폴더로 지정한다.
- JDK가 없으면 `winget install EclipseAdoptium.Temurin.17.JDK`(패키지 이름은 확인하지 못했다).
- 가입 → 로그인 → 프로젝트·이슈 → 뉴스 순으로 써 본다. 자세한 사용법은 `docs/user-guide.md`.
- 시험(개발용): `.\gradlew.bat test`. 통과 수(99개, 2 건너뜀, 실패 0)는 `team/HANDOFF.md` 기록이고 README를 쓸 때 다시 돌리지 않았다.

### AI(LLM)는 기본 꺼짐
- 서버 설정 `app.llm.enabled=false`가 기본이다. 꺼져 있으면 채팅 상태는 `available:false`이고 채팅·제안 요청은 `503 llm_unavailable`이다. **서버 시험은 실제 `claude` 대신 가짜 스텁만 쓴다.**
- 켜는 것은 사용자 결정이다(구독 사용량을 쓰고, 이메일·PC 사용자명이 모델에 보일 수 있어 가리기는 최선 노력). **켜기 전에 `security/enable-llm-checklist.md`를 먼저 본다.** 방법은 `server/README.md` "LLM 프록시 구성"과 `docs/user-guide.md` 6-2.
- 구독 한도는 평소 Claude Code 작업과 공유되고, 서버가 5시간 0.70·7일 0.75에서 미리 막는다(`docs/user-guide.md` 6-6).

### 로컬 관리자 모드
아직 **구현돼 있지 않다**(예정). 구현되면 서버 설정 `app.dev-admin`(기본 꺼짐)으로만 켜지고, 내 PC 안에서만 동작하며, 켜면 화면에 "관리자 모드(로컬)" 배너가 항상 보인다. 시연 땐 끈다. 켜기 전 조건·끄는 절차는 `docs/spec-dev-admin-mode.md`.

## 4. 알아둘 한계

- **로컬 데모 전용**이다(HTTPS 없음, 공개 배포 금지, 메일 발송 없음). 실제 비밀번호를 넣지 않는다.
- 뉴스는 언론사 RSS에서 제목·링크·짧은 요약만 쓴다. 공개·상업 서비스로 바꾸려면 언론사별 허락이 필요하다.
- 화면은 최소 폭 1100px 기준이다(좁은 화면은 안내만).
- AI 답변은 판단의 근거가 아니다. 예시 프로젝트의 점검 시안도 안전을 보증하지 않는다.

## 5. 어디서부터 읽을까

| 알고 싶은 것 | 문서 |
|---|---|
| 써 보고 싶다 | `docs/user-guide.md` |
| 문서가 많다, 지도가 필요하다 | `docs/README.md` |
| 지금 어디까지 됐나, 남은 일 | `docs/done-definition.md`, `docs/roadmap.md` |
| 왜 이렇게 정했나, 내가 정할 것 | `docs/decisions.md` |
| API를 붙이고 싶다 | `docs/api-reference.md`, `backend/README.md` |
| 팀이 어떻게 일하나 | `team/README.md`, `team/HANDOFF.md` |
| 커밋 전에 볼 것 | `docs/commit-plan.md` |

## 확인 못 한 것

- 이 README를 쓰면서 서버를 띄우거나 시험을 돌리지 않았다. 실행 명령은 `backend/README.md`·`docs/user-guide.md` 기준이다.
- `winget` 패키지 이름, 이 PC의 JDK 설치 폴더, 테스트 99개는 직접 확인하지 못했다.
- 설계·개발 에이전트와 관리자 모드는 문서만 있고 구현 보고가 없다.
