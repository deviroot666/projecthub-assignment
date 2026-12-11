# 팀 작업장 규칙

master와 역할 세션(frontend, security, qa, data-news)이 파일로 지시와 결과를 주고받는다. 채팅 알림은 400자에서 잘리므로, 결과의 기준은 항상 이 폴더의 파일이다.

## 폴더

| 경로 | 쓰는 사람 | 내용 |
|---|---|---|
| `tasks/<역할>.md` | master만 | 그 역할에게 시킨 일. 맨 위가 최신 |
| `reports/<역할>.md` | 그 역할만 | 작업 결과 보고. 맨 위가 최신, 아래로 이력 누적 |
| `status.md` | master만 | 전체 현황판 (역할별 상태, 열린 일, 막힌 일) |

한 파일은 한 사람만 쓴다. 남의 파일은 읽기만 한다.

## 역할 세션이 지킬 것

1. 일을 시작하기 전에 `tasks/<내 역할>.md` 맨 위 항목을 읽는다.
2. 일을 끝내면 `reports/<내 역할>.md` 맨 위에 아래 양식으로 보고를 추가한다. 채팅으로만 답하지 않는다.
3. 다른 역할에게 직접 일을 시키지 않는다. 필요하면 보고의 "master에게 요청"에 쓴다. (security → frontend 직접 전달 때문에 보고가 뒤섞였던 일을 막기 위해서다.)
4. 맡은 범위 밖 파일은 수정하지 않는다.

| 역할 | 수정 가능 범위 |
|---|---|
| frontend | `index.html`, `design/` |
| security | 읽기 전용. 결과는 `reports/security.md`에만 |
| qa | 읽기 전용. 결과는 `reports/qa.md`에만 |
| data-news | `research/`만 |
| agent-llm | `agent/`(설계 문서)와 `reports/agent-llm.md`만. 구현은 backend·frontend |
| designer | 읽기 전용 + `design-notes/`(제안 문서) |
| security | 읽기 전용 + `security/`(위협 모델 문서) |
| qa | 읽기 전용 + `qa/`(시나리오·검증 스크립트) |
| backend | `server/`, `server-node-draft/` |
| docs-pm | `docs/` |

5. 커밋은 하지 않는다. 임시 파일(`_t*`)은 끝나기 전에 지운다.
6. 채팅 마지막 답변은 "보고 파일에 적었음 + 한 줄 요약"만 쓴다.

## 보고 양식 (reports/<역할>.md 맨 위에 추가)

```
## [YYYY-MM-DD HH:MM] 작업 제목  (task: T-번호)
- 상태: 완료 | 일부 완료 | 막힘
- 한 줄 요약:
- 바꾼/만든 파일:
- 결과 (항목별 고침 / 못 고침 / 사유):
- 검증 방법과 직접 확인한 것 (확인 못 한 것은 못 했다고 적기):
- master에게 요청 / 결정 필요:
```

## master의 작업 지시 양식 (tasks/<역할>.md 맨 위에 추가)

```
## T-번호 [YYYY-MM-DD] 제목
- 목표:
- 범위/제약:
- 끝났다는 기준:
- 보고: reports/<역할>.md
```

## master가 결과를 받는 방법

세션 알림이 오면 알림 본문을 믿지 않고 `reports/<역할>.md` 맨 위를 읽는다. 보고에 적힌 내용 중 코드·파일로 확인되는 것은 직접 열어 확인한 뒤 사용자에게 전한다.
