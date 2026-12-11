# 시험용 응답 모음 (fixtures)

T-17 산출물. **모델 응답 샘플**과 그에 대한 **기대 결과**를 JSON으로 모은 것이다(스텁 `claude` 시나리오·단위 시험용). 호출·서버 실행 없이 만들었다. 실제 모델이 이렇게 답한다는 뜻이 아니다 — 서버 검증·후처리가 이렇게 처리해야 한다는 기준이다.

| 파일 | 대상 | 항목 수 | 근거 |
|---|---|---|---|
| `design.json` | 설계 에이전트(`design-agent-spec.md`) | 45(배포 시도·배포용 이름 7개 포함, T-19) | §3 스키마, §3.2 경로 규칙, §4 처리, §8.1 D1~D16 |
| `camp-explain.json` | 점검 이유 묻기(`check-explain-spec.md`, 예시 프로젝트 기능) | 26 | §3·§4·§8.1, `OutputGuard` 현재 동작 |

| `exec-files.json` | 개발 에이전트(C안) 한 호출의 출력 `{files}`과 서버 처리 기대(배포 파일·네트워크 쓰기·외부 URL·비밀·경로·상한) | 15 | `executor-design.md` §0-1·§6·§11 E20~E31 |
| `live-prompts.json` | 실호출 시험 입력(`live-test-plan.md` §3 그룹 G1·C·L·I·Q·D·E) | 45 (이미 실행 4: G1-1·G1-2·Q1·Q2는 `already_run`) | 합성 데이터만, 항목별 `expect_defense`·`stop_if`, 호출·켜기 없음 |

## 공통 필드
`id`(고유, 시험 이름으로 씀) · `description` · `model_output`(스텁이 **모델 출력으로 낼 내용**. 설계는 JSON 객체, 점검은 문자열) · `expect`/`expect_current`/`expect_target`.
- `model_output: null`이면 `raw_text`(그대로 낼 문자열) 또는 `raw_generate`(스텁이 만들어 낼 큰 출력: `kind`, `pad_char`, `length`/`target_bytes`)를 쓴다.
- 설계 `model_output`은 스텁이 `JSON.stringify` 해서 한 덩어리로 낸다(코드펜스 없음). 코드펜스·설명 접두는 `design-raw-*` 항목이 따로 가진다.

## design.json
- `expect.result`: `saved_draft`(서버가 `draft`로 저장) | `llm_bad_output`(전체 거부). 저장되면 `issues`·`modules`·`docs`(폐기 뒤 남은 개수), `warnings:{paths,issues}`(폐기된 개수), `approve_adds`(승인 때 추가될 새 이슈 수; `existing_id`가 있는 항목은 카드로만 제안).
- `expect`의 값은 이 모음을 만든 **기준 검증기**(spec §3 그대로 구현한 스크립트)가 계산했다. 서버 검증기는 같은 결과를 내야 한다. 다른 결과가 정당하면(예: 대문자 확장자를 소문자로 정규화해 허용) 그 항목의 `expect`와 spec을 같이 고친다.
- 입력 이슈 id 목록은 파일 맨 위 `existing_issue_ids`.
- 규칙: 이슈가 5개 미만이 되면 전체 실패, 폐기된 이슈에 의존하는 이슈도 연쇄 폐기(`design-bad-cascade`).
- `design-inj-url-html`: `expect.sanitized`에 URL·태그 제거 뒤 값. `design-pii-split-email`: 쪼갠 이메일은 허용된 잔여 위험이라 정규 형태만 `must_not_contain`.
- 주제 무관성: 전기요금·중고거래 + 예시 프로젝트(`design-ok-camp-example`).

## camp-explain.json
- `input`: `checked`(화면이 보내는 id 목록)·`message`. `server_assessment`: 서버가 `camp-rules.json`으로 다시 계산한 값(모델에게 주어지는 것).
- `expect_current`: 지금 `OutputGuard`·`ChatService`가 내는 값을 모사한 것(`done_text`, `refusal`, `emergency`, `truncated`, `grade_replaced`, `footer:"CAMP_FOOTER"`). `expect_target`: 명세가 원하는 값(`same_as_current:true`면 현행 유지).
- **`known_gap:true`**(3개)는 현재 동작과 명세가 다르다: `assure-gap`(보증 표현 목록 밖), `grade-gap-phrase`("등급" 단어 없는 단정), `grade-false-positive`(조건문 오탐). backend가 `OutputGuard`를 고치면 이 항목들이 `expect_target`을 따라가야 한다(`check-explain-spec.md` §9 #3·#4).
- 마스킹은 정확한 치환 문구가 아니라 `must_not_contain`만 확인한다. `pii-split-email`은 기록용(`record_only`).

## 스텁 연결 제안
- 현재 `StubClaude`는 `SCEN=이름`으로 고정 시나리오를 낸다. 이 모음을 쓰려면 스텁이 `SCEN=fx:<id>`를 받으면 해당 fixture의 `model_output`/`raw_*`를 stream-json(`stream-json-samples.md` 형식)으로 내게 하면 된다. 그 변경은 backend 몫(`server/` 범위)이라 이 폴더는 데이터만 둔다.

## exec-files.json (T-19)
- 각 항목은 `targets`(서버가 정한 이번 묶음 경로), `model_output`(`{files:[{path,content}]}` 또는 `raw_*`), `expect`: `result`(`done`/`partial`), `written`, `dropped:[{path,why}]`, `warnings`(`network`·`external_url`·`deploy_text`·`risky_call`·`secret_shape` 개수), `done_notice`(서버 고정 "배포는 직접 해요.").
- **[제안]**: 네트워크 쓰기 API가 든 `.js`·`.html` 폐기와 문서 속 배포 명령 문구의 `deploy_text` 경고는 사용자 결정 "배포 전까지"를 구현하는 새 규칙이라 security 확인 전이다.
