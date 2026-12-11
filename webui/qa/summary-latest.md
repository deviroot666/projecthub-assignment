# QA 시험 요약 (자동 생성)

- 실행: 2026-12-11 11:44 ~ 12:00 (스텁 서버, 실제 claude 없음)
- 서버 사본: server\ 를 임시 폴더에 복사해 실행, 끝나서 종료·삭제함. 로그: %TEMP%\hub-qa-all-all1144

| 시험 | PASS | FAIL | ERROR | OBS | SKIP | 시간(초) | 재실행 뒤 FAIL/ERROR | 두 번 다 나온 항목(안정) | 첫 실행에만 나온 항목(흔들림) |
|---|---:|---:|---:|---:|---:|---:|---|---|---|
| chat-ui | 59 | 0 | 0 | 3 | 4 | 159 |  |  |  |
| proposal-ui | 74 | 0 | 0 | 11 | 0 | 234 |  |  |  |
| check-ask-ui | 31 | 0 | 0 | 3 | 0 | 95 |  |  |  |
| design-ui | 49 | 0 | 0 | 4 | 0 | 171 |  |  |  |
| dev-admin-ui | 19 | 0 | 0 | 3 | 0 | 23 |  |  |  |
| dev-admin | 62 | 0 | 0 | 4 | 4 | 84 |  |  |  |
| api-contract | 81 | 0 | 0 | 0 | 0 | 2 |  |  |  |
| chat-contract | 29 | 0 | 0 | 2 | 29 | 1 |  |  |  |
| proposal-contract-off | 4 | 0 | 0 | 1 | 0 | 1 |  |  |  |
| chat-contract-stub | 43 | 0 | 0 | 8 | 10 | 24 |  |  |  |
| proposal-contract-prop | 19 | 0 | 0 | 1 | 0 | 6 |  |  |  |
| proposal-contract-act | 28 | 0 | 0 | 4 | 0 | 10 |  |  |  |

합계: PASS 498 / FAIL 0 / ERROR 0

※ FAIL·ERROR 가 시험 쪽인지 제품 쪽인지는 team\reports\qa.md 의 해당 보고를 본다. 이 표는 숫자만 모은다.
