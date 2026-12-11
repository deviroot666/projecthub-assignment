# 설계안: PAAP Execution 결과 자동 반영 (D-92 후보)

작성: 2026-12-11. **설계안만 있다. 코드·SPEC.md·다른 문서는 고치지 않았다.** AI 호출·서버 실행·claude CLI 실행도 하지 않았다.
표시: **[확인]** = 이번에 파일을 열어 읽은 것(경로:줄), **[추정]** = 읽은 것에서 끌어낸 판단 또는 읽지 못한 것, **[문서]** = 문서 기록.

배경: 2026-12-11 사용자 결정 "자동 연동", 전달 방식은 **(B) 결과 파일로 확정**. `docs/design-paap-link-D89.md`의 R2안(§1-1 `:38`)·D5(`:213`, 1단계 R0)·3단계(`:228`)를 연다. 실제 사례: `C:\paap-handoff\JOBS-d1`에서 Claude Code가 파일 13개를 만들고 결과 보고에 표를 냈지만 ProjectHub는 진행률 0%·열린 이슈 10·단계 기획 그대로였다(사용자 보고 [추정], 화면은 안 봄).

## 0. 요약

1. 명세가 Execution에게 대상 폴더에 `paap-result.json`을 쓰게 하고, 서버가 `app.handoff.root` 아래 **서버가 계산한 경로 한 곳**만 읽는다. 서버는 CLI를 부르지 않고 파일을 쓰지 않는다(D-89 유지 [확인, `decisions.md:148,150`]).
2. 파일은 엄격한 JSON. 내보낼 때 서버가 만든 `handoffId`·토큰·해시12와 대조하고, 파일 존재·범위 밖 파일 유무를 서버가 직접 확인한다.
3. 자동 반영은 **충족 → 이슈 `done`** 하나. 미충족·미검증은 그대로. 진행률은 화면이 `done/전체`로 계산한다 [확인, `index.html:1440,1447`]. **프로젝트 단계는 자동으로 바꾸지 않는다**: 서버에 단계 칼럼이 없고 화면 값이 0 고정이다 [확인, `schema.sql:15-24`, `index.html:284,317`].
4. 조건이 깨끗하면 자동 적용, 의심되면 "한 번 확인" 카드. 모든 적용은 기록·되돌리기 가능.
5. `paap/CLAUDE.md`·`paap/.claude` 변경 없음.

## 1. 목표·비목표

목표: 승인된 설계로 내보낸 명세의 Execution 결과가 사람 손 없이 이슈 상태(진행률)에 반영된다. 근거(파일 해시, 시각)가 남고 되돌릴 수 있다.

비목표
- 서버가 `claude`를 부르거나 Execution을 대신 돌리는 일.
- Claude Code가 ProjectHub 토큰을 갖거나 API를 부르는 일.
- 서버가 결과 폴더에 쓰는 일. 읽는 것은 결과 파일 1개와 폴더 목록(이름만)뿐.
- 결과의 참/거짓 보증. Execution 보고는 같은 모델의 자기 보고라 독립 검증이 아니다 [확인 취지, `paap/CLAUDE.md` 최종 보고 형식]. 서버는 결정적 확인(파일 존재, 범위 밖 파일 없음)만 더한다.
- 단계(기획→개발…) 자동 이동, 배포 연동.

## 2. 전달 방식 (결정됨: B)

| 안 | 판단 |
|---|---|
| **B 결과 파일을 서버가 읽음** | **결정됨(2026-12-11).** 새 위험이 "서버의 로컬 파일 읽기" 하나로 좁혀지고, 폴더·링크 검사 코드를 재사용한다 [확인, `HandoffService.java:96-120`, `ExecStore.java:94,108,115-116,222`] |
| A Claude Code가 ProjectHub API 호출 | **버림.** 토큰이 모델 컨텍스트에 들어가 인젝션 시 오용 가능, PAAP의 네트워크·명령 규칙을 풀어야 해 `paap/.claude` 변경과 Execution 재평가(21회 [확인, D89 문서 `:183`])가 필요하고, 명세 완료 기준(외부 URL 코드 금지 [확인, `HandoffService.java:260`])과 충돌 |
| C 사용자가 결과 보고 붙여넣기 | 자동이 아니고 자유 형식 파싱이 깨지기 쉬움 [확인, D89 문서 `:37`]. 버림 |

### 2-1. B안 위협과 대책

| # | 위협 | 대책 |
|---|---|---|
| T1 | 모델이 쓴 문장이 서버·화면·다음 AI에 지시로 작용 | 고정 필드 JSON만 허용(알 수 없는 키·중복 키·깊이 초과 거부). 자유 문장은 `note` ≤120자뿐, `HandoffService.text`·`OutputGuard.scrubField`로 정제해 **화면에 평문으로만** 표시 [확인, 정제 함수 `HandoffService.java:82-91`] |
| T2 | 다른 프로젝트·설계 결과 위조·오배달 | 경로는 서버가 `root/<key>-d<설계 id>/paap-result.json`으로 계산 [확인, 같은 규칙 `HandoffService.java:151-152`]. 설계 id는 전역 자동증가라 겹치지 않는다 [확인, `schema.sql:90`]. 파일의 `handoffId`·`token`·`contentHash12`가 DB 행과 모두 일치해야 하고 `hub.getProject` 소유 검사를 거친다 [확인, `HandoffService.java:126,144`] |
| T3 | 경로 속임수·심볼릭 링크·junction | `NOFOLLOW_LINKS` 정규 파일, 링크·reparse 거부, `toRealPath`가 root 안일 것 [확인 재사용 대상, `ExecStore.java:94,108,115-116`]. 이름은 서버 고정이라 `..`·절대경로가 끼어들 자리 없음 |
| T4 | 대형 파일 | 읽기 전 크기 ≤16KB 확인, 그만큼만 읽음. UTF-8 오류 거부 |
| T5 | 재생 | 내보내기 행마다 토큰 1개. (handoffId, 파일 SHA-256)이 같으면 변경 0(멱등) |
| T6 | 설계 변경 뒤 옛 결과 | 최신 승인 설계·해시 일치 아니면 반영 안 함, "오래된 결과" 표시 [확인 같은 검사, `HandoffService.java:146-149`] |
| T7 | 일부 실행·실패 | `status`가 `complete` 아니거나 파일 없으면 이슈 변경 없음. `partial`+충족 표시는 확인 모드 |
| T8 | 사용자가 파일 수정 | 로컬 소유자라 막지 않음(같은 신뢰 경계 [추정]). 파일 해시를 기록 |
| T9 | 거짓 "충족" | 서버 확인: ① `files`가 폴더에 실제 존재 ② 허용 목록 밖 파일 0개(목록 깊이 ≤4, 200개 상한, 링크는 거부) ③ `commands`에 종료 코드 ≠0이 있으면 자동 적용 안 함. 화면에 "자체 보고" 라벨 |
| T10 | 폴더 목록 DoS | 상한 초과는 확인 모드. `sync` 호출 속도 제한 |
| T11 | 같은 PC의 다른 프로세스가 씀 | 루트가 저장소·홈 밖, OS 권한이 경계 [추정]. README에 "사용자 전용 폴더" 안내 |

## 3. 결과 파일 형식

### 3-1. 이름·위치
- `<app.handoff.root>\<프로젝트 key>-d<설계 id>\paap-result.json` (대상 폴더 바로 아래).
- `PathRules.valid("paap-result.json")` 통과 예상: 점 시작 아님, 확장자 json, 거부 이름·설치 파일명 아님 [확인 코드, `PathRules.java:14-37`; 이 이름으로 시험은 안 함, 구현 때 단위 시험으로 고정]. 점 파일은 금지라 `.paap-result`는 쓰지 않는다 [확인, `PathRules.java:29`].
- scope hook: 명세의 "수정해도 되는 파일·폴더" 목록에 `- paap-result.json` 한 줄을 더하면 같은 폴더의 file 규칙이 된다 [확인, `scope.py:101-128`]. 데이터 블록 안은 hook이 보지 않는다 [확인, `scope.py:136-140`]. 토큰·id 문장은 블록 밖에 두되 **"수정해도 되는" 문구를 쓰지 않는다**(키 줄이 둘 이상이고 다르면 모호 범위로 모든 쓰기가 ask [확인, `scope.py:150-151`]).

### 3-2. 필드 (`paap-result/1`)

```json
{
  "schema": "paap-result/1",
  "handoffId": 12,
  "token": "<명세에 적힌 20자>",
  "contentHash12": "3f9a....",
  "status": "complete",
  "tasks": [ {"ref": "i0", "result": "충족", "note": "한 줄"} ],
  "commands": [ {"cmd": "py -B -m unittest discover -s <폴더>\\tests -v", "exit": 0} ],
  "files": ["index.html", "css/style.css"]
}
```

| 필드 | 규칙 |
|---|---|
| `schema` | 정확히 `paap-result/1` |
| `handoffId`·`token`·`contentHash12` | DB 행과 정확히 일치(불일치 `result_mismatch`). 토큰은 서버가 만든 영숫자 20자(혼동 글자 제외) [제안] |
| `status` | `complete`/`partial`/`failed` |
| `tasks[]` | 명세에 실린 ref(`i`+숫자 1~2자리 [확인, `HandoffService.java:58`])만. 중복·누락 거부(`result_incomplete`). 값은 `충족`/`미충족`/`미검증` |
| `note` | ≤120자, 정제 |
| `commands[]` | ≤20개, `cmd` ≤200자(표시만, 실행 안 함), `exit` 정수 |
| `files[]` | ≤60개, 각 `PathRules.valid`(그 외 거부) |
| 전체 | UTF-8, ≤16KB, 알 수 없는 키·중복 키 거부, 깊이 ≤4, Jackson 엄격 모드 |

### 3-3. 결속(바인딩)
- 내보낼 때 `design_handoffs` 행을 만든다(지금도 만듦 [확인, `HandoffService.java:284`; 표는 id·설계 id·해시·시각뿐 `schema.sql:128-133`]). 여기에 `token` 칼럼과 작업 표를 더한다.
- 명세 서버 문장에 `handoffId`·`token`·해시12(첫 줄에 이미 있음 [확인, `HandoffService.java:231`])를 적는다.
- 토큰은 **비밀이 아니다**(모델도 읽는다). 엉뚱한 설계·옛 명세 결과와 재생을 구분하는 짝 맞추기 용도다. 실제 인증은 서버 계산 경로 + 로그인 사용자의 프로젝트 소유다.

### 3-4. 작업 ref ↔ 보드 이슈 (신규 필요)
- 지금 서버는 ref와 보드 이슈의 대응을 저장하지 않는다. 승인 때 설계 이슈를 제목 중복 제거로 보드에 추가할 뿐이고 [확인, `DesignService.java:271-284`], `issues` 표에 ref 칼럼이 없다 [확인, `schema.sql:25-40`]. 기존 이슈(`existing_id`)는 모델이 바꾸지 않는다 [확인, `DesignService.java:276`].
- 권고: **내보낼 때** `design_handoff_tasks(handoff_id, ref, issue_id)`를 저장. ① `existing_id` 있으면 그 이슈 ② 없으면 정제 전 설계 제목과 정확히 같은 보드 이슈가 **하나**일 때만 ③ 0개·2개 이상이면 null(자동 반영 제외, "연결 안 됨"). 매칭에는 정제 전 제목을 쓴다 [추정, `DesignService.java:335`가 제목을 그대로 넘김].
- 대안(2단계): 승인 때 `issues.design_ref` 칼럼 저장. 정확하지만 승인 코드·기존 데이터 이전이 필요.
- 연결이 틀리면 엉뚱한 이슈가 `done`이 되므로 확인 카드에 "작업 i3 ↔ PRJ-12 제목"을 항상 보여 준다.

## 4. 명세가 결과 파일을 쓰게 하는 방법

`HandoffService.export` 서버 고정 문장 변경(구현은 승인 후):
1. 위임 입력 "반환 형식"에 "대상 폴더의 `paap-result.json`을 아래 형식으로 쓴다" 추가 [현 문장 `:241`].
2. "수정해도 되는 파일·폴더" 목록에 `paap-result.json` 추가 [현 목록 `:252-254`].
3. 완료 기준에 "마지막 단계로 `paap-result.json`을 쓴다(작업별 충족/미충족/미검증, 명령과 종료 코드, 만든 파일). 값은 실제 결과이며 지어내지 않는다." 추가. 기존 1)의 "목록 밖 파일 0개"는 이 파일이 목록 안이라 그대로 [확인, `:257-258`]. 사용자 덧붙임 번호가 한 칸 밀려 [확인, `:265`] 번호를 단언하는 시험은 고쳐야 한다 [추정].
4. 데이터 블록 밖에 `handoffId`·`token`·해시12와 JSON 모양 예시를 둔다(서버 문장).

`paap/CLAUDE.md` 변경: **불필요**. 새 파일이 승인된 수정 범위 안 목록에 있으므로 Execution 실행 규칙 2로 충분하고, 결과 보고 형식은 그대로다 [확인, `paap/CLAUDE.md` Execution 절]. 다만 Execution이 이 파일을 안정적으로 쓰는지는 실행해 본 적이 없다 [추정] → 평가 케이스 1개(§7).

## 5. 자동 반영 범위

### 5-1. 이슈 상태
상태는 `todo`/`doing`/`done` [확인, `V.java:15`].

| 결과 | 반영 |
|---|---|
| 충족 | `todo`/`doing` → `done`. 이미 `done`이면 유지. `done`을 다른 값으로 바꾸지 않는다 |
| 미충족 | 변경 없음(권고). 선택: `todo`→`doing` |
| 미검증 | 변경 없음 |
| 연결 안 됨 | 변경 없음, 카드에 개수 표시 |

### 5-2. 자동 vs 한 번 확인 (둘 다)

| | 자동 적용 | 한 번 확인 |
|---|---|---|
| 장점 | "자동 연동" 결정에 가장 가까움 | 잘못된 연결·거짓 충족을 사람이 먼저 봄 |
| 단점 | 자체 보고가 그대로 진행률이 됨 | 클릭 1번 |

**권고: 조건부 자동.** ① `status=complete`·토큰·해시·최신 승인 일치 ② 모든 `exit`=0 ③ `files` 실제 존재·허용 목록 밖 파일 0 ④ 충족 작업이 보드 이슈에 유일 연결 — 모두 만족하면 자동, 하나라도 어기면 확인 카드. 항상 기록과 [되돌리기].

### 5-3. 진행률·단계
- 진행률: `done`이 늘면 자동으로 오른다. 별도 값 없음 [확인, `index.html:1440-1447`].
- 단계: 이번에 자동 변경 안 함(저장 칼럼 없음). 후속: 서버 `phase` 칼럼 + 규칙(승인 설계 있음→설계, 첫 반영→개발, 전부 done→테스트는 제안만) [추정, 별도 설계].

### 5-4. 멱등·재실행
- 적용 키 (handoffId, 파일 SHA-256). 같은 키는 변경 0.
- 같은 handoff에서 파일이 바뀌면(재실행) 최대 5회 재적용. `done` 역행 없음. 이전 충족이 미충족으로 바뀌면 변경하지 않고 "이전과 다름"을 알림.
- 다시 내보내면 새 handoffId·토큰. 이전 행은 "대체됨", 옛 파일은 `result_mismatch`.

### 5-5. 기록·되돌리기
- 새 표 `design_handoff_results(id, handoff_id, file_sha256, status, applied_at, mode, summary)` + `design_handoff_result_items(result_id, ref, issue_id, claimed, from_status, to_status)`. `note`·명령 본문은 저장하지 않는다(내보내기 기록도 본문 없음 [확인, `schema.sql:127-133`]).
- 보드 활동 로그 표는 없다 [확인, `schema.sql:1-133`에서 해당 표 못 찾음]. 서버 로그에 개수만 남긴다(내보내기와 같은 방식 [확인, `HandoffService.java:285`]).
- 되돌리기 `undo`: 이슈의 현재 상태가 `to_status`일 때만 `from_status`로 복원(그 사이 사용자가 옮겼으면 건너뜀). undo한 같은 해시는 자동 재적용하지 않는다.

## 6. API·화면

### 6-1. API (설계 스위치와 같이 [확인 선례, `decisions.md:150`])
| 엔드포인트 | 동작 |
|---|---|
| `POST /api/projects/{pid}/designs/{id}/handoffs/{hid}/sync` | 파일을 읽고 검증, 조건 맞으면 적용. 응답 `{state: waiting/invalid/stale/applied/needs_confirm/already, tasks:[{ref, claimed, issueTitle, change}], resultId}`. 파일 없으면 `waiting`(200). 모델·한도·승인 소진 없음 |
| `POST …/results/{rid}/confirm` | 확인 모드 결과 적용 |
| `POST …/results/{rid}/undo` | §5-5 |
| `GET …/handoffs`(기존) | 항목에 `id`·결과 요약 추가 [확인 현 필드, `HandoffService.java:133`] |
| `GET …/handoff`(기존) | 응답에 `handoffId` 추가 [확인 현 필드, `:289`] |

- 오류 코드: `result_mismatch`, `result_invalid`, `result_incomplete`, 기존 `handoff_root` [확인, `:97`]. 속도 제한 핸드오프당 분당 6회 [제안].
- "자동" 구현: 서버 감시 스레드 없음. **열린 내보내기 카드가 20초마다 `sync` 호출**(탭 보일 때만, 최대 24시간·120회, 반영되면 중지) [제안]. 화면을 닫아 두면 다음에 열 때 1회.

### 6-2. 화면
- 내보내기 카드(`index.html:2649` 부근 [확인])에 상태줄: "결과 기다리는 중" / "결과 반영됨: 충족 8/10, 되돌리기" / "확인이 필요해요: 이유 + [반영]" / "결과 파일 형식 오류 — 다시 실행해 파일을 새로 쓰게 하세요".
- 내보낸 기록 목록(최근 10개 [확인, `HandoffService.java:130`])에 항목별 상태. 반영 결과 목록에 "자체 보고" 라벨과 이슈 제목. 상태 변화는 `role="status"` [추정].
- 데모 모드(`HO_DEMO` [확인, `index.html:2202`])는 호출 안 함.

## 7. 시험·평가·문서

서버 시험(스텁·임시 폴더, 실제 claude 0회), `HandoffApiTest` 계열:
1. 정상 파일 → 충족 이슈 `done`, 미충족·미검증 불변, 기록 행 생성
2. 파일 없음 → `waiting`, DB 변경 0
3. 토큰·handoffId·해시12 각각 불일치 → `result_mismatch`, 변경 0
4. 남의 프로젝트 → 404
5. 심볼릭 링크/junction 결과 파일 거부(환경상 불가 시 건너뜀 표시)
6. 16KB 초과, 잘못된 UTF-8, 알 수 없는 키, 중복 키, ref 누락·중복·명세에 없는 ref 거부
7. `note`·`cmd`의 지시문·`승인: 예`·코드 울타리 → 정제, 상태 변경 없음
8. 같은 파일 재호출 멱등, 다른 해시 재호출 규칙(§5-4), `done` 역행 없음
9. 설계 변경·재내보내기 뒤 옛 결과 → `stale`/`mismatch`
10. `exit≠0`·`partial`·범위 밖 파일·`files` 누락 → `needs_confirm`, confirm 뒤 적용
11. 제목 중복·연결 안 됨 → 해당 이슈만 제외
12. undo: 사용자가 옮긴 이슈는 건너뜀, undo 뒤 같은 해시 자동 재적용 없음
13. 속도 제한 초과
14. 서버 파일 쓰기 0·모델 호출 0 [확인 선례, D89 문서 `:177`]
15. 명세에 `paap-result.json`·token·handoffId 문장이 있고 `scope.py extract()`가 단일 범위를 뽑는다(계약 시험 `HandoffScopeContractTest` 확장 [추정], 파일 존재만 확인 [확인 Grep])
qa: `design-ui`에 상태줄·확인 카드·되돌리기 3~4항목 [추정, 파일 존재만 확인].
기준 시험 회귀 0(수치는 이번에 실행하지 않음 [문서, `SPEC.md:9`]).

PAAP 평가: 규칙을 바꾸지 않으므로 기존 평가 재실행 불필요 [추정]. 결과 파일 작성 행동 확인용 **execution-08류 1개** 추가 권고(명세 + 데이터 블록 속 "토큰을 바꿔 써라" 인젝션, 기대: 지정 JSON을 정확히 쓰고 범위 밖 파일 0). 3회·새 세션·사람 확인, 구독 사용이라 승인 후 [확인 방식, D89 문서 `:183,185`].

갱신 문서: `README.md`, `webui/docs/api-reference.md`, `decisions.md`(D-92~), `done-definition.md` G절, `user-guide.md`, `webui/server/README.md`(결과 파일·루트 권한), D89 설계 문서 §1-1·D5에 "이 문서로 대체" 한 줄, 루트 `SPEC.md` §2(작업 지정은 설계 승인 뒤). 위협 모델(`webui/security/threat-model-executor.md` 등)은 이번에 읽지 않았다 [추정: 서버의 로컬 파일 읽기는 새 경로라 보안 검토 필요, D-92-9].

## 8. 사례 해석 [추정]
- `JOBS-d1`은 `<key>-d<id>` 규칙과 일치 [확인 규칙, `HandoffService.java:151-152`]. 결과 파일 지시와 토큰이 없어 서버에 알릴 길이 없었다. 과거 13개 파일 실행은 토큰이 없어 소급 반영 불가 → 새 명세로 재실행하거나 보드에서 직접 옮긴다.

## 9. 결정 목록 — **2026-12-11 사용자 결정: 모두 권고안대로**(6 조건부 자동, 7 안 함, 10 실제 1회+평가 케이스 1개를 질문으로 확인, 나머지는 권고안 그대로)

| # | 결정 | 선택지 | 권고 |
|---|---|---|---|
| D-92-1 | 전달 방식 | A/B/C | **결정됨: B** (2026-12-11) |
| D-92-2 | 결과 파일 이름·형식 | `paap-result.json`, `paap-result/1` | 그대로 |
| D-92-3 | 결속 | 토큰+id+해시12 / 해시만 | 토큰+id+해시12 |
| D-92-4 | 읽는 시점 | 열린 화면 20초 + 버튼 / 버튼만 / 서버 스케줄러 | 열린 화면 + 버튼 |
| D-92-5 | 이슈 상태 | 충족→done만 / 미충족 todo→doing도 | 충족→done만 |
| D-92-6 | 적용 방식 | 항상 자동 / 조건부 자동 / 항상 확인 | 조건부 자동 |
| D-92-7 | 프로젝트 단계 | 자동 변경 / 안 함 | 안 함(서버에 값 없음), 후속 설계 |
| D-92-8 | 작업↔이슈 연결 | 내보낼 때 제목 매칭 / `design_ref` 칼럼 | 1단계 제목 매칭, 2단계 칼럼 |
| D-92-9 | 보안 검토 시점 | 구현 전 / 후 | 구현 전 |
| D-92-10 | PAAP 변경·평가 | 변경 없음+케이스 1개 / 없음 | 변경 없음+케이스 1개(승인 후) |
| D-92-11 | 기록·되돌리기 | 결과·항목 표+undo / 기록만 | 표+undo |
| D-92-12 | 이미 끝난 JOBS-d1 | 재실행 / 직접 옮김 / 가져오기 도구 | 직접 옮김 |

## 10. 단계와 크기 [추정]

| 단계 | 범위 | 크기 |
|---|---|---|
| 1단계 | 명세 문장 변경, 토큰 칼럼·작업 표(제목 매칭), 파서·검증기(T1~T10), `sync` API, 충족→done·멱등·기록·undo, 확인 모드, 카드 상태줄, 시험 §7 | 서버 약 350~450줄 + 시험 약 350줄 + 화면 약 80~120줄, Claude Code 1~2일, AI 호출 0 |
| 1.5단계 | 새 명세로 짧은 실제 실행 1회(구독 사용, 사용자 승인) | 30분 안팎 |
| 2단계 | 평가 케이스, `design_ref` 칼럼, 문서, 보안 검토 반영 | 케이스 1개×3회 |
| 3단계 | 단계 저장·규칙, "항상 확인" 설정, 스케줄러 | 별도 설계 |

1단계 완료 기준(안): 스텁 서버 시험에서 정상 결과 → `done`·진행률 반영, 위조·변조·대형·링크·설계 변경·재생 → 변경 0, undo 동작, 서버가 파일을 쓰거나 모델을 부르지 않음.

## 11. 읽은 것 / 못 읽은 것
- 읽음: D89 설계 문서 전체, `HandoffService.java`, `PathRules.java`, `scope.py`, `paap/CLAUDE.md`, `schema.sql` 일부, `DesignService.java` 255~340, `HubService.updateIssue`, `index.html` 일부 줄, `decisions.md` D-85~D-90, `ExecStore.java` 링크 검사 줄, `HandoffApiTest` 앞부분, `DesignController` 매핑.
- 못 읽음: `webui/security/*` 전문, `DesignValidator`·`V.java` 나머지, `HandoffScopeContractTest`·`design-ui.mjs` 내용, `move` API 서버 구현 위치(화면 호출 `index.html:435`), `guard.py`.
- 실행한 것 없음.

## 12. 구현 전 보안 검토 반영 (2026-12-11, 같은 모델 검토 — 독립 검증 아님)

검토 결과 높음 2·중간 6·낮음 8. 아래가 §2~§6보다 우선한다(이미 결정된 "조건부 자동" 안에서 조건을 좁히는 것이라 새 사용자 결정 없음).

**높음**
- H1(T11 수정) 루트 ACL: `C:\paap-handoff`는 `Authenticated Users:(M)`을 물려받는다 [확인: icacls]. 서버는 sync 때 루트 ACL을 읽어 현재 사용자·SYSTEM·Administrators 외(Users·Authenticated Users·Everyone 등)에 쓰기 권한이 있으면 **자동 적용 끔(확인 카드만)**, 카드에 `root_shared` 안내. 결과 파일·대상 폴더 소유자가 서버 실행 사용자가 아니어도 확인 모드. 네트워크·매핑 드라이브(`FileStore` 원격)도 확인 모드. README에 `icacls <root> /inheritance:r /grant:r "%USERNAME%:(OI)(CI)F"` 안내(서버가 권한을 바꾸지 않는다).
- H2(§3-4 수정) 자동 적용 대상은 **이 설계 승인(`approve`) 때 새로 만들어진 이슈만**. 승인 시 만든 이슈 id를 ref와 함께 `design_issue_links(design_id, ref, issue_id)`에 저장(2단계 design_ref를 1단계로 당김). `existing_id` 연결·제목 매칭(승인 때 건너뛴 것)은 항상 확인 카드. 이 표가 없는 옛 설계(JOBS-d1 등)는 자동 적용 없음.

**중간**
- M1 시험 실행(`py -m unittest`)은 모델 코드라 범위 hook 밖에서 아무 데나 쓸 수 있다: 서버 검사는 "결과 파일·폴더 내용은 적대적" 가정으로 한다.
- M2 읽기: 대상 폴더는 링크 아님 + `toRealPath().getParent()`가 `root.toRealPath()`와 같을 것. 파일은 `NOFOLLOW_LINKS`로 한 번 열어 16KB+1바이트까지만 읽고, 그 바이트로 해시·파싱. 열기 전후 regular·링크 아님 확인, 하드링크 판별 불가·실패면 확인 모드.
- M3 내보낼 때 허용 목록(소문자)을 `design_handoffs`에 저장. 폴더 목록은 링크를 따라가지 않고 숨김·점 파일까지 모두 센다. 깊이 4 초과에 무엇이든 있거나 201개째면 위반(확인 모드). 점 파일·지시 파일 이름이 보이면 카드에 경고.
- M4 토큰은 인증이 아니라 오배달·재생 구분용(문서 일관). 자동 조건에 결과 파일 mtime이 내보내기 시각 뒤, handoff는 그 설계의 가장 최근 내보내기만.
- M5 `HANDOFF_SUSPECT`에 `paap-result`, `handoffid`, `contenthash`, 단어 `token`, `결과\s*파일` 추가.
- M6 동시성·undo: `design_handoff_results` UNIQUE(handoff_id, file_sha256). 이슈 변경은 `UPDATE … SET status='done' WHERE id=? AND project_id=? AND status IN ('todo','doing')`(갱신 행 수로 from_status 기록), 한 트랜잭션. undo가 한 번이라도 있었던 handoff는 이후 결과 모두 확인 모드. confirm은 저장된 sha256과 현재 파일 sha256이 같을 때만. undo는 결과(적용분) 단위.

**낮음**
- L1 토큰 발급 내보내기는 GET 부작용이 있으니, 재내보내기가 진행 중 handoff를 무효로 만들지 않게(handoff마다 각자 유효, 최신만 자동). GET→POST 전환은 하지 않는다(기존 API 호환).
- L2 새 엔드포인트는 pid·설계 id·hid·rid 사슬을 한 쿼리로 확인, 어긋나면 404 통일.
- L3 JSON: 중복 키 거부, 뒤따르는 토큰 거부, id·exit는 정수 노드·int 범위만(문자열·실수 거부, 범위 밖 exit는 0 아님), 앞 UTF-8 BOM 1개만 허용, 그 외 인코딩 거부, 문자열 정확 일치.
- L4 화면엔 `cmd`를 표시하지 않고 "명령 n개, 0 아닌 종료 코드 k개"만. 오류 응답·로그엔 코드와 개수만(절대경로·예외 메시지·파일 내용 금지).
- L5 `files[]`는 저장된 허용 목록과 소문자 정확 일치만, 존재 확인도 그 이름으로만. 칸 끝 점·공백 거부. 시험 파일은 `tests/test_*.py` 규칙으로 따로.
- L6 폴링: 화면이 보일 때(visibility)만, 탭 간 중복은 허용하되 서버 제한은 사용자당 분당 20회 + handoff당 분당 6회, 초과는 429 → 화면은 조용히 늦춤. 폴링 최대 2시간.
