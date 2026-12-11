# paap/tools: AFK 파이프라인 (D-93, 1단계)

`afk_pipeline.py` 한 번 실행 = 프로젝트 1개 x 설계 1개 x Execution 1번. 서버 밖 스크립트이며 표준 라이브러리만 쓴다.
설계: `docs/design-afk-pipeline.md`.

## 사용법 (PowerShell)
```
$env:PH_AFK_EMAIL = "<계정 이메일>"; $env:PH_AFK_PASSWORD = "<비밀번호>"   # 파일에 적지 않는다
py -I paap\tools\afk_pipeline.py --project-id 12          # 이미 있는 프로젝트
py -I paap\tools\afk_pipeline.py --from-news              # 뉴스 -> 제안 상위 1개 -> 프로젝트
py -I paap\tools\afk_pipeline.py --new "이름" --key ABC --goal "목표" --req "요구 1" --req "요구 2"
py -I paap\tools\afk_pipeline.py --project-id 12 --dry-run   # 계획만 출력(서버·claude 호출 없음)
```
서버는 먼저 떠 있어야 하고(스크립트가 켜지 않음) 챗봇·설계 스위치와 `app.handoff.root`가 설정돼 있어야 한다.
`--claude-cmd`로 가짜 claude를 줄 수 있다(시험용).

## 흐름
상태 확인(HALT·STOP·잠금·하루 상한) -> 로그인 -> [제안·적용] -> 설계 생성 -> 자동 승인(`auto:true`) -> 명세 내보내기 ->
대상 폴더 생성(빈 폴더만) -> PAAP 사본(`C:\paap-afk\paap`, 없으면 `evals/tools/build_eval_copy.py`로 만듦)에서 `claude -p` 2턴
(1턴 뒤 파일 변경이 0일 때만 고정 승인 문구로 2턴) -> 사후 검사 -> `sync` -> 보고서.

## 안전장치
- 하루 1회(`--max-per-day`, 최대 3), claude 30분 상한, 2턴만, 서버 오류 429·`llm_*`는 1번 재시도.
- `claude` 자식 환경에서 `PH_AFK_*`·`CLAUDE_PROJECT_DIR` 제거, `PYTHONUTF8=1`·`PYTHONIOENCODING=utf-8` 강제(hook이 한국어를 UTF-8로 읽게).
- WebFetch·WebSearch·MCP 끔, 셸은 `py -B -m unittest`만. 대상 폴더만 `--add-dir`.
- 사후 검사: 사본 안 대상 폴더 밖 변경, hook deny 1건 이상·ask 3건 이상, 외부 URL 문자열·점 파일·설치 파일 -> 발견되면 sync 전에 멈춤.
- 잔여 위험: 시험 명령은 모델이 쓴 코드를 실행한다. 결과물은 열기 전에 보고서의 외부 URL 검사를 먼저 본다.
- 명세 루트(`app.handoff.root`)의 ACL이 Everyone·Users·Authenticated Users에 쓰기를 주면 시작을 거부한다(권한은 바꾸지 않음. `icacls <루트> /inheritance:r /grant:r "%USERNAME%:(OI)(CI)F"`로 직접 좁힌다).

## 멈춤과 해제
- 멈추면 `C:\paap-afk\HALT`가 생기고 다음 실행을 거부한다. 보고서(`C:\paap-afk\reports\<날짜>-<키>.md`)와 `runs\<시각>\`의 로그를 본 뒤 **사람이 HALT 파일을 지워야** 재개된다.
- 중단하려면 `C:\paap-afk\STOP` 파일을 만든다(매 단계 확인, HALT는 만들지 않음). 끝나면 지운다.
- 같은 단계에서 같은 오류가 2회 연속이면 멈춘다(`state.json`).

## 시험
`py -B -m unittest discover -s paap/tools/tests`(가짜 서버·가짜 claude, 임시 폴더만 사용).

## 로그인 없이 실행 (로컬 1인 모드)
서버가 `--app.local-single-user=true`로 떠 있으면 `PH_AFK_EMAIL`·`PH_AFK_PASSWORD`를 모두 비워 두고 실행한다. 스크립트는 로그인을 건너뛰고 `GET /api/auth/me`로 확인만 하며, 실패하면 지금처럼 HALT한다. 둘 중 하나만 있으면 HALT(`no_credentials`).
