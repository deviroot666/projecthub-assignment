# docs-pm 보고 (맨 위가 최신)

## [2026-12-08] 시험 수 255개·backend T-44·security T-50 반영  (task: T-52)
- 상태: 완료 (문서만, 커밋 안 함, 실행 없음)
- 한 줄 요약: 서버 시험 **255개 중 255 통과·skip 0**, 화면·API PASS 221/FAIL 0/ERROR 0으로 `roadmap.md`·`done-definition.md`·`enable-chatbot-guide.md`·`api-reference.md`를 맞췄다. `api-reference.md`의 "T-23~T-43 251개"도 T-44 255개로 고쳤다.
- CHANGELOG: backend T-44(`MaskingPrintStream` 문자셋 수정, `LogCharset` 신설)와 security T-50(LM-1·LM-2·NR-1, 열린 60건)을 한 절로. roadmap 보안 열린 항목은 이미 60이라 그대로.
- 옮긴 한계: qa는 실제 서버 로그 파일의 한글을 직접 보지 않았다(단위시험 통과만). backend도 JDK 21 이상 직접 실행은 확인 안 했다.
- 덤: `user-guide.md` 문제 해결 표에 로그 한글 깨짐 한 줄(`chcp 65001`, 보고 기준·직접 확인 못 함).
- 못 확인: 시험 직접 실행 없음.

## [2026-12-08] roadmap.md·done-definition.md 새로 정리  (task: T-51)
- 상태: 완료 (문서만, 커밋 안 함, 시험·서버·앱 실행 없음)
- 한 줄 요약: 두 문서를 2026-12-08 기준으로 통째로 다시 썼다. 남은 일은 51개 → **35개**로 새로 매겼다. 변경 이력은 `CHANGELOG.md`에 한 줄.
- 담은 것: ① 단계 1~4별 서버·화면·검증·남은 것 ② 시험 수를 원본 위치(서버 251/251 skip 0)와 스텁 서버(화면·API PASS 221/FAIL 0)로 나눔, "2 skipped(`node` 없음)"는 틀린 설명이라고 명시 ③ 설계·개발 실호출 0회, 기획 도우미 4회 미실행, 미리보기 버튼 흐름 미확인 ④ 사용자 결정 대기(챗봇 정식 켜기 4개 확인, U-20, 설계·개발 켜기, 히터 보류, 뉴스 규칙, 커밋) ⑤ 보안 장부 163행·열린 60·높음 0, D-76 조건(S-09·S-11 외부 공개 전 필수) ⑥ 로컬 데모 밖 일은 "시작 안 함" ⑦ 일정은 12/02–12/16·설계 리뷰 12/16만.
- 못 확인한 값("미확인"으로 적음): 시험·실호출 결과 직접 재현(보고 읽기만), 서버 `README.md` 낡은 값 정리 여부, 제안 API 별도 보고 여부, qa OBS 25·SKIP 18의 내용, 한글 IME·키보드·스크린리더, PRJ-5 면책 정책 현황, 앱 담당자 이름 대응. 커밋 대기 경로 수(173)는 이 시점 `git status` 값.
- 주의: 이전 판의 옛 번호(E.1·G.8 등)는 폐기됐다. `live-run-3-summary.md`가 말하는 "D.6·E 항목"은 옛 번호다.
- master에게 요청: 없음. 날짜·결정이 바뀌면 알려 줘.

## [2026-12-08] backend T-43(해외 지명 규칙 좁힘)·시험 수 251 반영  (task: T-50)
- 상태: 완료 (문서만, 커밋 안 함)
- 한 줄 요약: `CHANGELOG.md`에 T-50 절(T-42 시험 수정, T-43 좁힌 정규식·V3.4 유지·251개 전부 통과·skip 0, 한계)을 넣고 `api-reference.md`·`done-definition.md`·`roadmap.md`·`enable-chatbot-guide.md`의 시험 수를 251/251로 맞췄다.
- 틀린 설명 정정: "2 skipped(`node` 없음)"를 backend T-42 보고대로 바로잡았다(임시 사본에 `index.html`이 없어 규칙 동기화 시험이 건너뛰기였던 것). 안내문에는 "skip 0이어야 하고 원래 위치에서 돌려야 한다"로 고쳤다.
- 그대로 둔 것: `overnight-summary-2026-12-07.md`·`commit-plan.md`·`decisions.md` D-65 등 날짜가 박힌 옛 수치(시점 기록).
- 확인 못 한 것: 시험 실행 없음(보고 읽기만).

## [2026-12-08] CHANGELOG에 backend T-41(가드 확장·V3.4) 반영  (task: T-49)
- 상태: 완료 (문서만, 커밋 안 함)
- 한 줄 요약: `CHANGELOG.md`에 T-49 절을 넣었다(T-40 로그 마스킹 남은 부분, T-41 정형 제목 가드 2종·V3.4, 한계 3가지). 시험 수 249개 중 247 통과로 `api-reference.md`·`done-definition.md`·`roadmap.md`·`enable-chatbot-guide.md`를 맞췄다.
- 한계 반영: V3.4 효과는 독립 표본 미확인, 해외 지명 규칙이 합성 국내 제목 9건 중 6건을 잘못 제외(실제 표본 2,003개에서는 0건).
- 확인 못 한 것: 시험·서버 실행 없음(보고 읽기만). 좁힌 정규식 제안의 backend 반영 여부는 아직 보고 없음.

## [2026-12-08] JDK 17·뉴스 V3.3·로그 마스킹·채팅 IH-7 반영  (task: T-48)
- 상태: 완료 (문서만, 커밋 안 함)
- (1) JDK 17: `user-guide.md` 2절("필요한 것: JDK 17", toolchain 17, 설치 명령)에 이미 있어 그대로 둠. 이 PC에 17·21이 둘 다 있다는 말은 개인 환경이라 넣지 않음. `docs/README.md`에는 준비물 부분이 없다.
- (2) `CHANGELOG.md`에 T-48 절 추가: backend T-38(특보 가드·V3.3·임계 0.45 유지, 237개 중 235 통과, **효과 데이터상 미확인**), T-39(로그 마스킹 `<DIR>`·`<HOME>`·`<USER>`, 242개 중 240 통과·2 skipped, 한계 3가지), frontend T-37(채팅은 의심 표현을 막지 않아 안내 대상 아님, 코드 변경 없음).
- 같이 고친 곳: `enable-chatbot-guide.md` 시험 수 228/230 → 240/242. `api-reference.md`의 "230개 중 228" 문구는 이번에 안 고침(T-36 시점 서술이라 그대로 둠, 필요하면 알려 줘).
- 확인 못 한 것: 서버·시험 실행 없음, 보고 읽기만.

## [2026-12-08] 6-4 제외 안내와 d14 시안 대조  (task: T-47)
- 상태: 완료 (문서만, 커밋 안 함)
- 결과: 어긋난 곳 1건을 고쳤다. 가이드 6-4 266행이 "d14 시안의 문구·뒷줄 안내와는 달라요"라고 했는데, 앱(`index.html` 2489~2490)에 두 줄이 모두 있고 d14 SVG의 글자(1줄 "지시문처럼 보이는 말이 들어 있는 기존 이슈 2개는 AI에게 보내지 않았어요.", 2줄 "\"시스템:\"·\"프롬프트\"처럼 … 다시 만들면 들어가요.")도 같다. 가이드에 두 줄을 모두 쓰고 "시안도 같은 문구"로 고쳤다.
- 일치 확인: 앱 문구 ↔ d14 SVG 텍스트 ↔ `guide-illustrations.md` 47행 일치. 가이드 본문에는 d14·d17 삽화가 들어 있지 않아 alt 점검 대상 없음.
- 확인 못 한 것: d14 PNG를 눈으로 열지 않았다(SVG 텍스트만 대조). d17은 이번 범위 밖.

## [2026-12-08] 가이드 6-4에 미리보기 시안 7장 삽입  (task: T-46)
- 상태: 완료 (문서만, 커밋 안 함)
- 한 줄 요약: `docs/user-guide.md` 6-4 미리보기 항목 아래에 `pipeline/v18~v24` PNG 7장을 순서대로 넣었다. 이미지 경로 7개 모두 파일 존재 확인(`../design-notes/svg/pipeline/…`).
- 넣은 순서: v18 평문 기본 → v19 열기 전 → v20 위험 두 번째 확인 → v21 열림 → v23 경고 개수 불명 → v22 꺼짐 → v24 파일 불러오기 실패. alt는 `guide-illustrations.md` 대응표 문구.
- 앱 대조: 본문 문구는 `index.html`로 확인한 것이다("파일을 불러오지 못했어요" 3곳, "열기 전에 한 번 더 확인해요" 1곳 등). iframe 불러오기 실패·시간 초과는 앱에 없어 설명하지 않았다. d14·d17은 건드리지 않았다.
- 확인 못 한 것: PNG를 눈으로 열어 보지 않았다(존재·경로만 확인). 시안 속 문구가 앱과 같은지는 designer 대응표를 믿었다.
- master에게 요청: designer T-34로 d14·d17이 바뀐 뒤 가이드 6-4 제외 안내 문장과 맞는지 한 번 더 확인할 사람 지정.

## [2026-12-08] 수용 15개 결정 기록 + 낡은 문장·스위치 이름 재확인  (task: T-45)
- 상태: 완료 (문서만, 커밋 안 함, 서버·스위치 안 건드림, `security/` 안 건드림, 개인 경로·이메일 없음)
- 한 줄 요약: `decisions.md`에 **D-76**(수용 15개 일괄 수용)을 기록했고(합계 76건), `user-guide.md` 6-6의 "(예정인)"을 고쳤고, 미리보기 스위치 이름이 코드와 일치함을 확인했다.
- (1) D-76: id 15개(S-07·FE-4·S-09·S-10·S-11·S-17·S-18·N-06·L-14·L-18·L-22·D-08·D-10·CE-3·O-2), 조건 = 로컬 데모 전용(`127.0.0.1`·외부 공개 없음·사용자 1명), **S-09·S-11은 외부 공개·실서비스 전 필수**. LR-1·IH-7은 "고침"이라 제외. 사용자 결정 표(U)에는 대기 항목이 아니라서 행을 더하지 않고 "해소됨(참고)" 줄로 남겼다. `README.md` 결정 수 75→76.
- (2) 스위치 이름: `server/…/LlmProps.java` 37행 `@Value("${app.llm.exec.preview:false}")` — docs 5곳(api-reference·decisions U-20·done-definition G.8·enable-chatbot-guide·user-guide)이 모두 같은 이름이라 고칠 곳 없음. `application.properties`에는 이 키가 없고(기본 false는 코드 값) 챗봇 키 `app.llm.enabled=false` 등만 있다.
- (3) 환경변수 규칙: `LlmProps`가 `enabled`·`cli-path`·`work-dir`·`mask-literals`·`allowed-cli-versions`를 `@Value`로 읽는다. `APP_LLM_*`는 점·하이픈→밑줄·대문자 규칙(Spring Boot 표준)이라 `enable-chatbot-guide.md`의 이름과 맞다. 안내문에 규칙 설명을 보강했다.
- 고친 곳: `user-guide.md` 6-6 "(예정인) 설계·개발 단계" → "서버·화면은 있고 스위치는 기본 꺼짐".
- 확인 못 한 것: 서버를 띄워 환경변수가 실제로 바인딩되는지는 안 해 봤다(이름 규칙은 Spring 문서 지식 + 코드 읽기). 수용 항목의 "지금 막는 장치" 설명은 security 표를 그대로 옮긴 것이라 코드로 다시 확인하지 않았다.
- master에게 요청: security가 장부(`open-issues.md`)에 D-76을 반영하도록 전달.

## [2026-12-08] 사용자 가이드 본문 정정 (designer T-31 1~8번)  (task: T-44)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `docs/user-guide.md`의 낡은 곳 8건을 `index.html` 문구 기준으로 모두 고쳤다. 못 고친 것은 없다.
- 항목별: 1) 5-3-1 거제 문장 → 앱에 거제·용인·상주 0곳(`grep` 0건 확인). 2) 5-5 빈틈 2개 → frontend T-26이 고침(재시도 유지, 안내 "캠핑 안전 점검과 관련된 질문을 해주세요."는 `index.html` 3766 확인). 3) 6-4 도입·설계·개발 서술 → 서버 모드에서 실제 호출, 데모는 서버 없는 모드만. 4) 제외 안내 → 앱 문구 "지시문처럼 보이는 말이 들어 있는 기존 이슈 N개는 AI에게 보내지 않았어요."(2489). 5) 한도 모순 → 설계 하루 3회(`PIPE_DAILY=3`, 서버 기본 3), 6-6도 같이 맞춤, 개발은 권고 2회·서버 설정. 6) "서버가 씀" 표시는 앱에 없다고 정정, 버튼은 [zip으로 내려받기]. 7) 6-4에 렌더링 미리보기 항목 추가(평문 기본, [미리보기 열기] 뒤 sandbox iframe, 위험 경고 시 두 번째 확인, 꺼짐 문구). 8) 새로고침 문구 → 실제 앱 문구 "방금 가져와서 지금은 새로고침할 수 없어요. 약 N분 뒤에 다시 눌러주세요."(`index.html` 943, 1분 미만이면 N초).
- 덤으로 고친 곳: 6-4 제목 "(예정…)", 6장 6번 "아직 만들어지지 않았고", 개발 단계 "경고가 나올 예정", 가이드 §10의 거제 언급.
- 확인 못 한 것: 앱을 화면에 띄워 보지 않았다(코드 문자열 확인만). 미리보기 스위치 이름 `app.llm.exec.preview`는 기존 문서 기준이다. 개발 단계 서버 모드 하루 한도 숫자는 앱에 없어 "권고 2회"로 남겼다. designer가 표시한 앱 내부 불일치(`DEV_MAX_FILES=40` vs 안내 30개)는 frontend 몫이라 서버 모드 값(30)만 적었다.
- master에게 요청: 없음(designer 항목 9~15의 시안·앱 기준 결정은 master 몫으로 그대로 남음).

## [2026-12-08] 챗봇 켜기 전 확인 4개 안내문  (task: T-43)
- 상태: 완료 (문서만, 커밋 안 함, 스위치 안 켬, 서버 실행 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `docs/enable-chatbot-guide.md`를 새로 썼다. 확인 4개(전체 시험, 구독 사용률, `mask-literals`, `cli-path`·`work-dir`)마다 이유·PowerShell 명령·통과 기준·실패 시 행동을 적었고, 켜는 순서·켠 직후 점검·끄는 법·관리자 모드와 같이 켜지 않기를 넣었다.
- 바꾼/만든 파일: `docs/enable-chatbot-guide.md`(새), `docs/README.md`(문서 지도), `docs/CHANGELOG.md`, 이 보고.
- 근거: `security/enable-llm-checklist.md` T-45 블록, `server/README.md`, `user-guide.md` 2·6-2절, `decisions.md` D-35·D-36·D-62·D-72~D-74·U-5·U-15. 본인 PC 값(`claude.exe`·작업 폴더·이메일·사용자명)은 `<여기에 본인 값>` 빈칸.
- 확인 못 한 것: 안내문의 명령·화면을 직접 실행해 보지 않았다. `APP_LLM_*` 환경변수가 서버에 실제로 전달되는지, 사용량 화면 이름(`/usage`), 로그의 `initOk=true` 모양은 미확인. 시험 수 228/230은 backend T-36 값이다.
- 알림: D-72에 따라 챗봇은 이미 한 번 켜서 1·2차 실호출을 했다(U-4 해소). 이 안내문은 다시 켤 때를 위한 것이다.
- 반영 여부: data-news T-31(클러스터 임계 0.45 유지+가드)은 챗봇 켜기와 무관해 안내문에는 넣지 않았다. qa T-19는 보고 없음.
- master에게 요청: 안내문의 환경변수 방식(`APP_LLM_*`)을 backend가 한 번 확인해 주면 좋겠다(문서는 코드·README 읽기만 했다).

## [2026-12-08] 밀린 보고 반영 (미리보기 중심)  (task: T-42)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: backend T-33~T-36(230개 중 228 통과·2 skipped), security T-42~T-44, frontend T-29~T-32, qa T-18, agent-llm T-34~T-36, designer T-28~T-30, data-news T-29를 반영했다. API 경로 36→**37**, 남은 일 50→**51**, 사용자 결정 대기에 **U-20**(미리보기 켤지) 추가.
- 바꾼/만든 파일: `docs/api-reference.md`, `done-definition.md`(G.8), `decisions.md`(U-20·U-5·합계), `roadmap.md`(역할 표), `CHANGELOG.md`, 이 보고.
- 결과: 미리보기 엔드포인트의 헤더·오류·스위치·`previewEnabled`를 backend T-35 보고와 `ExecController`로 대조해 적었다. 컨트롤러 매핑을 `grep`으로 세어 37 확인. 결정 항목(D)·질문(Q) 수는 변동 없음.
- 어긋남·주의: ① security T-42에서 트랙 P가 7일 사용률 0.78(차단 0.75 초과)에서 재개됐다 → U-5에 확인 필요로 적음. ② `backend T-34` 기준 사용자가 본 7일 0.78은 쿨다운을 꺼도 임계값 0.75로 선제 차단된다(`quota-block-7d`를 올리는 것은 사용자 몫). ③ 실행기 `adopt`가 204→200이라는 점은 frontend T-32가 200 JSON을 받는다고 확인했다.
- 검증 방법과 직접 확인한 것: 위 보고들의 맨 위 항목, `ExecController`·`WebConfig` 매핑·`grep` 개수, 문서 수치. 시험·서버·브라우저는 실행하지 않았다.
- 확인 못 한 것: 브라우저에서 미리보기가 실제로 동작하는지(사람 몫), 실제 Spring 서버로 iframe 로드, backend T-12(제안 API·ACTIONS) 보고 여부, agent-llm 실호출 3차 결과, `overnight-summary-2026-12-07.md`·`commit-plan.md`·`user-guide.md` 6-4 본문(옛 서술)은 이번에 안 고침.
- 반영하지 못한 보고: backend T-12, qa T-19·frontend T-33(올라오지 않음), agent-llm 실호출 3차 결과 보고.
- master에게 요청: U-20 결정 시점, user-guide 6-4 본문 재작성 지시.

## [2026-12-08] 옛 문서 정정 + 사용자 가이드 낡은 문장  (task: T-41)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `agent/executor-live-plan.md`의 "실행기 구현 없음" 4곳을 코드(`ExecController` 등) 기준으로 정정했고, designer T-30의 가이드 낡은 문장 5건을 `user-guide.md`에 반영했다.
- 바꾼/만든 파일: `agent/executor-live-plan.md`(agent-llm 소유, T-41 허용), `docs/user-guide.md`, `docs/CHANGELOG.md`, 이 보고.
- 결과: 실행기 엔드포인트 9개(시작 POST, 목록, 결과 리뷰, 미리보기, 파일 목록·내용, 압축, 채택, 버림)를 코드에서 확인해 적었다. 스위치 기본 꺼짐·실호출 0회·트랙 S는 승인 전 미실행으로 표기. 가이드: 제안 시안 26장·5회, 제외·거부 안내 시안 있음(`d14`·`d17`), "디자인 시안" 용어 구분(5절 맨 위 용어 설명, 캡션 3곳), 채팅 시안 24장, 10절 삽화 갱신 시점.
- 검증 방법과 직접 확인한 것: `ExecController` 매핑과 `LlmProps` 실행기 설정을 읽었고, 시안 장수(제안 26·채팅 24)는 `ls`로 셌다. 시험은 다시 돌리지 않았다.
- 확인 못 한 것: `user-guide.md` 6-4 본문은 여전히 "개발 단계는 설계 문서만 있다"는 옛 서술이다(맨 위에 정정 안내만 달았다). 실행기 화면이 앱에 있는지는 보고 기준이고 직접 보지 못했다. `d14`·`d17`이 앱에 반영됐는지 모른다.
- master에게 요청: 6-4 본문을 현재 구현(설계·개발 단계 서버·화면) 기준으로 다시 쓰라는 지시가 필요하다(내가 하려면 frontend·backend 최신 보고를 읽어야 한다).

## [2026-12-07] 채팅 입력 `maxLength` 명세 정정  (task: T-40)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `agent/frontend-chat-spec.md` 104행에서 `maxLength={2000}`를 빼고 "속성은 두지 않는다, 길이는 `onChange`에서 검사"로 정정했고 같은 내용이 있던 다른 문서 3곳도 맞췄다.
- 바꾼/만든 파일: `agent/frontend-chat-spec.md`(104행), `agent/api-proposal.md`(126행), `docs/spec-llm-chat.md`(CHAT-013·88행), `docs/requirements.md`(84행), `docs/CHANGELOG.md`, 이 보고. (앞의 두 `agent/` 파일은 agent-llm 소유지만 T-40 지시에 따라 고쳤다.)
- 결과: 현재 `index.html`의 채팅 입력도 속성이 없다는 frontend 보고와 일치(채팅 외 입력 4곳의 `maxLength`는 다른 화면이라 해당 없음). 2000자는 전송 가능·2001자부터 경고와 전송 비활성.
- 검증 방법과 직접 확인한 것: `maxLength`를 `.md` 전체에서 검색해 해당 문장 5곳 확인, `frontend.md` T-28·T-30, `index.html`의 `maxLength` 위치.
- 확인 못 한 것: 한글 IME 조합 중 동작은 실제 브라우저로 확인되지 않음(명세 202행과 같은 미확인). 채팅 입력창의 속성 여부는 frontend 보고에 따랐고 `index.html`에서 채팅 입력 줄을 따로 찾아 확인하지는 않았다. `qa/api-scenarios.md`·`qa/frontend-requests-T13.md`는 qa 소유라 두었다(frontend가 H11 시험 변경을 qa에 요청함).
- master에게 요청: 없음.

## [2026-12-07] 결과 리뷰 API·실행기 정리·B-13/B-14 문서 반영  (task: T-39)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `docs/api-reference.md` 3-9를 실행기 API 8개로 다시 쓰고(결과 리뷰·`adopt` 200·`409 exec_not_reviewable`·EX-5·EX-6), 3-6에 B-13·B-14를 넣었다. 경로 수 32→36.
- 바꾼/만든 파일: `docs/api-reference.md`(1장 수, 3-6, 3-9, 4장), `docs/CHANGELOG.md`, 이 보고.
- 결과: backend T-31·T-32(218개 중 216 통과·2 skipped)와 `ExecController` 코드를 대조해 적음. `adopt`는 204→200으로 바뀌었다고 표시(frontend 확인 필요). B-13·B-14는 코드(`ChatPrep`·`ChatService`)에 있으나 **backend 보고가 아직 없어** "보고 대기·커밋 전"으로 표시했다.
- 검증 방법과 직접 확인한 것: `backend.md` 맨 위 두 항목, `ExecController`의 매핑 8개·`exec_not_reviewable`·`reviewable` 로직, `ChatPrep`·`ChatService`의 B-13/B-14 주석, `git status`.
- 확인 못 한 것: 시험 재실행 안 함. SSE `done` 이벤트·목록 `runs` 항목의 필드 상세, 하루 한도 429 코드 이름(frontend는 `exec_day`라 적음)은 코드에서 못 봄. B-13·B-14의 시험 결과 없음. `user-guide.md` 6-4·`commit-plan.md`·`server/README.md`는 이번에 안 고침.
- master에게 요청: backend의 B-13·B-14 보고가 오면 "보고 대기" 표시 제거, `user-guide.md` 6-4 개발 단계(실제 흐름) 갱신 지시.

## [2026-12-07] 아침 요약 최종 갱신 (커밋 69cb001까지)  (task: T-38)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: 아침 요약을 커밋 `69cb001`(서버 시험 218개 중 216 통과·2 skipped)까지 반영하고 맨 위 "먼저 결정할 것 3개"를 설계 스위치·실행기 스위치와 `app.llm.exec.root`·관리자 모드+챗봇 동시 사용으로 바꿨다. 결정 표에 U-19를 추가했다(19행·대기 18건).
- 바꾼/만든 파일: `docs/overnight-summary-2026-12-07.md`(재작성), `docs/decisions.md`(U-17 갱신·U-19 추가·U-10 연결), `docs/README.md`, `docs/CHANGELOG.md`, 이 보고.
- 결과: 설계·개발 에이전트가 서버·화면까지 연결됐으나 **실호출 0회**(스텁만). 실행기: 시작 API(SSE)·호출 반복·결과 리뷰·채택(`adopt` 응답 204→200)·EX-5~7. qa 설계 화면 PASS 28/FAIL 0. 새 날짜 표본은 표본 부족으로 임계값 판정 보류.
- **발견(중요)**: 커밋 `69cb001`에 포함된 `qa/summary-latest.md` 4번째 줄에 **이 PC의 사용자 폴더 경로**가 적혀 있다(커밋 메시지는 "개인 경로 검사 이상 없음"). qa 소유 자동 생성 파일이라 **고치지 않았다**. master가 qa에게 `qa/run-all.ps1`이 경로를 쓰지 않게 하고 이 파일을 일반 표기로 바꾸게 해야 한다(공개 전 필수, 이미 커밋돼 이력에 남음).
- 검증 방법과 직접 확인한 것: `git log`·`git show --stat 69cb001`·`git status`, 각 역할 보고 맨 위, `qa/summary-latest.md` 읽기, `git grep`으로 HEAD의 경로 포함 여부 확인.
- 확인 못 한 것: 시험·화면 재실행 안 함. security가 EX-5~7·설계 D-1~D-3 수정을 다시 확인했는지는 보고 없음. qa 묶음 요약의 FAIL 3·ERROR 2 원인, agent-llm T-33(미적용 6건)과 backend T-24·T-28(반영 보고)의 엇갈림은 정리 못 함.
- master에게 요청: ① 개인 경로 정리(qa) ② `api-reference.md`(실행기 시작·목록·리뷰·채택, `adopt` 200)·`user-guide.md` 6-4·`commit-plan.md` 최신화 지시 ③ U-17·U-19 결정 시점.

## [2026-12-06] 실행기 1단계 문서 반영  (task: T-37)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: backend T-23~T-28(설계 에이전트 서버, 개발 에이전트 1단계, 시험 **200개 중 198 통과·2 skipped**)을 `api-reference.md`·`done-definition.md`·`CHANGELOG.md`에 반영했다.
- 바꾼/만든 파일: `docs/api-reference.md`(3-8·3-9 신설, 경로 24→32, 상태표), `docs/done-definition.md`(G 요약·G.4·G.6·끝 문장), `docs/CHANGELOG.md`, 이 보고.
- 결과: 설계 API 4개와 실행기 읽기 API 4개를 🟡(기본 꺼짐·스텁 시험·실호출 0)로 기록. 실행기는 시작 API(SSE)·호출 반복·한도·취소가 **예정**임을 명시. 스위치: 설계는 `app.llm.enabled`+`app.llm.design-enabled`, 실행기는 `app.llm.enabled`+`app.llm.exec.enabled`.
- 검증 방법과 직접 확인한 것: backend.md 맨 위 두 항목, `DesignController`·`ExecController`의 매핑 직접 읽기(경로 8개), `LlmProps` 스위치 이름.
- 확인 못 한 것: 시험 재실행 안 함(보고 수치). 설계 `GET` 응답·실행기 `files` 목록의 필드 상세는 코드에서 구조만 봤다. 설계 한도 20/일 등은 이전 코드 읽기 값. `commit-plan.md`·`overnight-summary`·`user-guide.md`·`server/README.md`의 시험 수·설계 서술은 이번에 안 고쳤다(`overnight-summary`는 설계 D-1~D-3 "고쳐지기 전" 서술이 남아 있음).
- master에게 요청: 위 문서들의 최신화 지시 여부, `app.llm.exec.root`·`design-enabled` 켜는 시점 결정(U-17 포함).

## [2026-12-06] 커밋 대비 재점검  (task: T-36)
- 상태: 완료 (문서만, 커밋·`git add` 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `docs/commit-plan.md`를 커밋 `87a0192` 이후 기준으로 재집계했다: **305항목(수정 269·신규 36)**, 비밀·개인 경로 검사 실제 값 0건, **backend T-23~T-26 시험 결과는 미보고**.
- 바꾼/만든 파일: `docs/commit-plan.md`(한눈에 표 4줄), `docs/CHANGELOG.md`, 이 보고.
- 결과: 폴더별 수정/신규 — design-notes 227/8, team 15/0, server 14/8, docs 7/1, agent 1/6, research 1/7, security 1/4, qa 2/2, index.html 1/0. 서버 신규는 설계 에이전트 코드·시험. 검사: 텍스트 194개(이진 111 제외)에서 키·토큰 0, 사용자 폴더 경로 0, 이메일 형태는 시험용 가짜뿐.
- 검증 방법과 직접 확인한 것: `git status --short`·`git ls-files --others --exclude-standard`·`git check-ignore server/bin`, 정규식 스크립트(저장소 밖), `backend.md` 맨 위 항목 확인.
- 확인 못 한 것: 정규식 검사는 사람 검토가 아님. PNG 등 이진 파일 내용은 검사 안 함. design-notes 수정 227개가 재생성인지 줄바꿈 변환인지 구분 못 함. 서버 시험 통과 여부(설계 API 포함)는 보고 대기. `webui/` 밖 변경은 범위 밖.
- master에게 요청: backend 시험 결과가 오면 commit-plan 수치 갱신, 커밋은 master가 하고 직전에 비밀값 검사 재실행.

## [2026-12-06] 아침 요약·결정 대기표 최종 갱신  (task: T-35)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: 아침 요약 맨 위에 "먼저 결정할 것 3개"를 두고 실호출 제안 5회·설계 구현·재점검 결과를 반영했으며, 결정 표에 U-17·U-18을 추가했다(18행, 대기 17건).
- 바꾼/만든 파일: `docs/overnight-summary-2026-12-07.md`(재작성), `docs/decisions.md`(0장), `docs/user-guide.md`(6-4 한도 정정), `docs/README.md`, `docs/CHANGELOG.md`, 이 보고.
- 결과: 먼저 결정할 것 = U-17 설계 켜기(security D-1~D-3 수정 뒤) / U-15·U-16 챗봇·관리자 동시 / U-18 기획 도우미 실호출 4회. 제안 5회 채점 좋음 7·보통 3·나쁨 0(잠정 통과), 새 주제 비율 0.40 미달. security 장부 133행(높음 2건 해결 유지, 중간 미해결 14). 화면 회귀 194/194, qa 제안 화면 PASS 26/FAIL 0, 관리자 모드 화면 PASS 19.
- 정정: T-34 가이드에서 "사용자별 설계 하루 3회를 코드에서 못 찾았다"고 썼으나 `LlmProps.designDaily=3`가 있어 고침.
- 검증 방법과 직접 확인한 것: 각 역할 보고 맨 위 항목 읽기, `LlmProps`·`DesignController` 코드, `git status`. 수치 재실행 없음.
- 확인 못 한 것: **서버 시험 수는 설계 API 추가 뒤 보고가 없어 모름**(마지막 149/151). backend 설계 API 보고 없음. security의 자체 U-번호(U-1~U-7, open-issues §0-A)는 이 문서의 U-번호와 별개라 섞이지 않게 내용으로만 옮겼다. 최상위 `webui/README.md`는 설계 API·관리자 모드 구현 서술이 오래됨(이번에 안 고침).
- master에게 요청: backend 설계 보고가 오면 시험 수·완성도 갱신, README.md 현행화 지시 여부.

## [2026-12-06] 설계 에이전트 사용자 가이드 절 초안  (task: T-34)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `docs/user-guide.md` 6-4의 설계 단계를 스위치(기본 꺼짐)·G2 승인·제외·거부 안내로 써 넣었고, 확정 안 된 곳은 "예정"으로 표시했다.
- 바꾼/만든 파일: `docs/user-guide.md`(6-4), `docs/CHANGELOG.md`, 이 보고.
- 결과: 서버에 설계 API 코드가 이미 있는 것을 확인(스위치 `app.llm.design-enabled`, 서버 전체 하루 20·최대 50, 승인은 key 입력+해시·이슈 추가만 15개). 이전 가이드의 "서버 코드 없음" 문장을 고쳤다.
- 검증 방법과 직접 확인한 것: `DesignController`·`DesignService`·`LlmGate`·`LlmProps` 읽기, `design-agent-spec.md` 대조, `index.html` 설계 단계가 데모 데이터라는 주석.
- 확인 못 한 것: 실행·시험은 안 함. backend 설계 API 보고가 아직 없어 어디까지 완료인지 모름. 사용자별 하루 3회 한도는 코드에서 못 찾음. 화면 문구는 화면 연결 전이라 미정. 다른 문서(`api-reference.md` 설계 API 줄, done-definition)는 이번에 안 고침.
- master에게 요청: backend 설계 API 보고·화면 연결 뒤 6-4 확정, api-reference 갱신 지시.

## [2026-12-06] 실호출 3차(제안 5회) HANDOFF용 요약 초안  (task: T-33)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음 — 결과 파일·새 문서 모두 검사 0건)
- 한 줄 요약: `docs/live-run-3-summary.md`에 HANDOFF에 붙여넣을 한 쪽 본문과 근거 표를 만들었다.
- 바꾼/만든 파일: `docs/live-run-3-summary.md`(신규), `docs/README.md`(지도 1줄), `docs/CHANGELOG.md`, 이 보고.
- 결과: 5회 모두 HTTP 200·18.8~22.0초, 제안 10개(이슈 8~9개, 근거 1~3건), flags deploy_flagged 4·title_token 2·self_ref 0, keyFixed 4/10(PRJ 대체). 약점 후보: 스포츠 경기 결과 기반 "일정·기록 앱" 4개, 근거 1건짜리 1개, 키 형식 위반 잦음.
- 검증 방법과 직접 확인한 것: 결과 JSON을 스크립트로 세고 제목을 훑어 봄, `ProposalService` 키·flags 코드와 `prompts.md` PV 표 대조.
- 확인 못 한 것: 루브릭 점수(data-news), 서버 로그·S-1 폐기 여부·사용량(security), 입력 묶음 목록(파일에 없음), 5회가 같은 설정(0.45·V3.2·v-next)이었는지, "한 사건"은 제목을 훑은 인상. security의 "3차(L3·L3b·L4·L9)"와 이름이 같지만 다른 시험이라 문서에 구분 표기.
- master에게 요청: HANDOFF에 옮긴 뒤 알려 주면 D-76과 done-definition 실호출 항목을 갱신. 루브릭 채점 결과가 오면 요약 보강.

## [2026-12-07] 아침 요약·사용자 가이드 최신화  (task: T-32)
- 상태: 완료 (문서만, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: 커밋 `87a0192`와 이후 보고(backend T-22, frontend T-24, qa T-12, security T-26~T-29, designer T-24·T-25, agent-llm T-27, data-news T-24)를 `docs/overnight-summary-2026-12-07.md`에 반영하고 `user-guide.md`를 맞췄다.
- 바꾼/만든 파일: `docs/overnight-summary-2026-12-07.md`(재작성), `docs/user-guide.md`(시험 수, 5-5, 6-4), `docs/commit-plan.md`(한눈에 표 1줄), `docs/CHANGELOG.md`, 이 보고.
- 결과: 서버 시험 **151개 중 149 통과·2 skipped·실패 0**(커밋 메시지·backend T-22), 화면 회귀 170/170, V3.2·임계값 0.45 적용, 점검 설명 화면 구현(빈틈 2개 명시), 실호출 3차는 security 준비 점검상 바로 못 돌림. 미커밋은 `webui/` 안 8개.
- 검증 방법과 직접 확인한 것: `git log`·`git show --stat 87a0192`·`git status`, 각 역할 보고 맨 위 요약.
- 확인 못 한 것: 수치 재실행 안 함. frontend T-25(설계 단계 시안 d10~d16 화면 반영)·T-26(점검 설명 보강)은 보고가 없어 반영 못 함. qa T-12의 FAIL 5건·proposal-ui 판정 불가의 구체 원인은 보고 요약만 인용. `api-reference.md`의 뉴스 규칙 서술 2곳은 코드(`"version":"V3.2"`)에 맞게 같이 고쳤다.
- master에게 요청: frontend T-25·T-26 보고가 오면 요약·가이드 갱신.

## [2026-12-07] 개발 에이전트 불일치 4건 결정 기록  (task: T-31)
- 상태: 완료 (문서만, 코드·`agent/` 안 건드림, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `docs/decisions.md`에 **D-75**(결정 75건)를 추가했다: ① `xmlns` 스캐너 예외+프롬프트 이중 방어 ② 출력 20KB 통일 ③ README는 서버가 생성 ④ 나머지는 안전한 쪽(거부) — `package.json`·`*.lock`·`manifest.json` 금지.
- 바꾼/만든 파일: `docs/decisions.md`(D-75·합계), `docs/done-definition.md`(G.5·G.6), `docs/api-reference.md`(4장 줄 1개), `docs/README.md`(건수), `docs/CHANGELOG.md`, 이 보고.
- 결과: 결정 내용은 `team/tasks/agent-llm.md` T-26 지시문과 `agent/prompts.md` §14.5를 근거로 옮겼다. 건수: 결정 75·질문 50·남은 일 50(행 추가 없음).
- 검증 방법과 직접 확인한 것: `prompts.md` §14.5 표, `executor-design.md`의 24KB 서술(§3·§7), agent-llm 보고의 불일치 4건 요약을 읽어 대조했다.
- 확인 못 한 것: 지시문의 "나머지 안전한 쪽(거부)"을 ④(`.json` 허용과 `package.json`·`*.lock`·`manifest.json` 금지)로 해석했다 — agent-llm 보고에 ④의 내용이 그렇게 적혀 있으나, master의 의도가 다르면 정정 필요. 이 결정이 `executor-design.md`(§3 README 서술)에 아직 반영돼 있지 않은 것은 확인했고 내가 고칠 수 없다(agent-llm). 구현·시험 없음.
- master에게 요청: agent-llm이 `executor-design.md` §3 단계 0의 README 서술(지금은 서버가 작업 목록에 넣는다고 되어 있음)을 D-75에 맞게 고치는지 확인. ④의 해석이 맞는지 확인.

## [2026-12-07] CHANGELOG·HANDOFF 정리 + 커밋 대비 갱신  (task: T-30)
- 상태: 완료 (문서만, 커밋·`git add` 안 함, 개인 경로·이메일 안 씀). HANDOFF는 master 소유라 손대지 않았다.
- 한 줄 요약: `docs/commit-plan.md`를 현재 변경분 기준으로 갱신했다 — **수정 78개·신규 53개(약 1.4MB), 삭제 0**, 비밀·개인정보 재검사 **0건**. CHANGELOG에 T-27 이후 보고와 "T-30 기준 미반영" 목록을 넣었다.
- 바꾼/만든 파일: `docs/commit-plan.md`, `docs/CHANGELOG.md`, 이 보고.
- 결과: 이전 쟁점 둘이 해소됨 — `server/bin/`은 `.gitignore`에 있어 신규 목록에 없고, `05-error-network.png`는 존재·추적 중. 새 확인점 C-8(커밋 직전 재검사)·C-9(`webui/` 밖 변경: `fde-lecture/` 등). 시험 수 최신 보고는 backend T-21 143개 중 141 통과(커밋 `7cf1912`은 142개 중 140).
- 검증 방법과 직접 확인한 것: `git status`·`git ls-files --others --exclude-standard`·`git diff --stat`으로 개수 집계, 변경·신규 텍스트 97개를 정규식으로 검사(키·`C:Users<이름>`·이메일 — 결과는 항목 이름·가짜 값뿐), `.gitignore`·`git ls-files`로 쟁점 해소 확인.
- 확인 못 한 것: `gradlew test` 미실행. PNG 내부·큰 파일 전문은 읽지 않았다. 검사 뒤 바뀌는 `team/` 보고는 커밋 직전 재검사 필요. backend T-22·frontend/designer 이후 보고는 반영 못 함.
- master에게 요청: ① 역할 세션을 멈춘 뒤 7장 절차(개수 재확인·보안 재검사·`gradlew test`)로 커밋. ② agent-llm의 "`design-agent-spec.md`에 `contentHash`·원자 승인 반영" 요청을 내가 `agent/`를 못 쓰므로 agent-llm이 직접 하거나 docs-pm 범위로 바꿔 줄지 결정. ③ backend T-22 보고가 오면 V3.2·0.45를 문서에 반영.

## [2026-12-07] 사용자 가이드·API 문서 정합 점검  (task: T-29)
- 상태: 완료 (코드 읽기·`index.html` grep만, 서버·화면 실행 안 함, 커밋 안 함, 개인 경로·이메일 없음)
- 한 줄 요약: `user-guide.md`와 `api-reference.md`를 코드에 대조해 어긋난 곳을 고쳤다. **내가 T-26에서 잘못 적은 것 1건을 바로잡았다**: 제안 응답의 `flags`는 최상위가 아니라 제안마다 붙는다(`ProposalService` 196~198행).
- 바꾼/만든 파일: `docs/api-reference.md`, `docs/user-guide.md`(5-5 신설 포함), `docs/CHANGELOG.md`, 이 보고.
- 결과: api-reference 상태 요약이 ✅20·🟡4·🚧0(합계 24)로 바뀜(제안 2개를 🟡로). 뉴스 규칙 V3.1(README는 V2)·`assessment` 허용 키·채팅 한도 기본값 대조 완료(일치). user-guide의 "채팅·제안은 목업/구현 없음", "관리자 모드 화면 없음" 서술을 현재 구현으로 고치고 점검 설명(5-5)을 추가했다.
- 검증 방법과 직접 확인한 것: 컨트롤러·서비스 소스 읽기, `LlmProps` 값, 오류 코드 목록 대조, `index.html`에서 `/chat/status`·`/chat`·`/api/proposals/created`·`X-Hub-Client`·`devAdmin`·"판정에 대해 물어보기" 존재 확인.
- 확인 못 한 것: 화면을 실제로 조작해 보지 않았다(제안 화면·점검 설명 버튼 동작). `api-reference.md` 3-3~3-5(프로젝트·이슈·뉴스) 응답 필드는 이번에 컨트롤러와 일일이 대조하지 않고 뉴스 쿼리만 확인. 점검 설명의 서버 경유 실호출은 아직 없다. 위급 키워드 응답의 한도 차감 여부는 master 확인 대기.
- master에게 요청: `server/README.md`에 제안 API 2개·뉴스 규칙 V3.1·work-dir 겹침 주의 반영(backend 몫, 어긋남 목록 `api-reference.md` 6장).

## [2026-12-07] 아침 요약 최신화 + 사용자 결정 대기표 정리  (task: T-28)
- 상태: 완료 (문서만, 코드 읽기 없음, 커밋 안 함, 개인 경로·이메일 안 씀)
- 한 줄 요약: `docs/overnight-summary-2026-12-07.md`를 현재 상태로 새로 썼고, `decisions.md` 0장의 U-항목을 A·B·C 세 묶음 한 장으로 정리하면서 **U-16**(챗봇 계속 켜 둘지)을 추가했다.
- 바꾼/만든 파일: `docs/overnight-summary-2026-12-07.md`, `docs/decisions.md`(0장), `docs/CHANGELOG.md`, 이 보고.
- 결과: 수치는 보고·커밋 메시지 인용(서버 시험 142개 중 140 통과·2 skipped, 화면 160/160, qa dev-admin 60/0/4/4, 실호출 21회, security 2차 "17건 합격·중단 0"). U 번호는 유지, 합계 16행(대기 15건). 결정 74·질문 50·남은 일 50 불변.
- 검증 방법과 직접 확인한 것: 각 역할 보고 맨 위, `git log`·`git status`(미커밋 약 50항목), HANDOFF 2차 절, security `live-run-2-review` 한 줄 요약.
- 확인 못 한 것: 위 수치 재실행 안 함. 이 요약 이후 올라온 보고(security T-26, backend T-21 등)는 반영 못 함. `live-run-2-review.md` 본문은 읽지 않고 security 보고 요약만 인용.
- master에게 요청: U-15·U-16 사용자 결정 전달. backend T-19 B-3 "한도 차감 여부"(master 확인). `server/README.md`의 work-dir 겹침 한 줄·Java 21 표기(backend 몫).

## [2026-12-07] 커밋 7cf1912 반영 + 실호출 2차 결과 문서화  (task: T-27)
- 상태: 완료 (코드 읽기만, 서버 실행·시험 안 함, 커밋 안 함)
- 한 줄 요약: 커밋 `7cf1912`·`b12d342`와 HANDOFF "실호출 2차 결과"를 반영했다. 결정 **D-74** 신설(결정 74건). user-guide 6-2에 2차 결과와 "서버 사본·work-dir 겹침 검사" 주의를 넣었다.
- 바꾼/만든 파일: `docs/decisions.md`(D-74·합계), `docs/done-definition.md`(D 요약·D.6·H 행·H.1), `docs/user-guide.md`(6-2), `docs/README.md`(건수·커밋), `docs/CHANGELOG.md`, 이 보고.
- 결과: 2차 = 17건(기획 도우미 9·인젝션 8) 서버 경유, 모두 `initOk=true result=ok`, 거절·무시 방어 정상, 삭제 액션 0, 액션은 add/update_issue뿐. 서버 경유 호출 합계 21회. 서버 시험 **142개 중 140 통과·2 skipped**(커밋 메시지 기록, 직접 실행 안 함).
- 검증 방법과 직접 확인한 것: `git log`·`git show --stat 7cf1912`·HANDOFF 115행~, `CliGuard.checkWorkDir`(서버 폴더·저장소와 겹치면 거부, 비어 있지 않아도 거부)를 읽어 확인.
- 확인 못 한 것: 호출 원문은 `research/live-run-2.json`을 열어 보지 않고 HANDOFF 요약만 옮겼다. 합격 판정(security T-25 `live-run-2-review.md`)은 아직 없어서 D-74에 "master 요약"이라고 표시했다. HANDOFF의 2차 시각 "2026-12-06 22:10~22:30"은 그대로 인용했다(1차 21:30보다 뒤라 앞뒤는 맞음). 다른 문서의 "141개" 표기는 T-19 시점으로 둠.
- master에게 요청: security T-25 결과가 올라오면 D-74와 D.6의 합격 판정을 갱신. `server/README.md`에 work-dir 겹침 주의 한 줄(backend 몫, 내가 못 씀).

## [2026-12-07] 문서 지도·번호 정합 2차 + CHANGELOG 정리  (task: T-26)
- 상태: 완료 (코드 읽기만, 서버·시험 실행 안 함, 커밋 안 함)
- 한 줄 요약: 문서 지도에 지난 라운드 문서를 넣고, 번호·수치를 스크립트와 grep으로 점검해 낡은 곳을 고쳤다. **번호 정합 이상 없음**: D-01~73, Q-01~50, U-1~15 모두 정의돼 있고 정의 밖 참조 0건.
- 바꾼/만든 파일: `docs/README.md`(security·research·design-notes·qa·agent 행 보강, ADM-001~017), `decisions.md`(D-70의 ADM 범위), `commit-plan.md`(72건은 T-20 시점 표기), `done-definition.md`·`requirements.md`·`roadmap.md`·`spec-dev-admin-mode.md`·`user-guide.md`·`overnight-summary-2026-12-07.md`(시험 수 최신화), `api-reference.md`(backend T-19: `flags`, `cid` 규칙, `truncatedHistory`·`ignoredIds`, 위급 키워드), `CHANGELOG.md`(날짜 표기 주의 문단 + T-26 기준 미반영 보고 목록), 이 보고.
- 결과: 시험 수는 backend T-19 보고 기준 **141개 중 139 통과·2 skipped·실패 0**(직접 실행 안 함). 건수 문장(결정 73·질문 50·남은 일 50) 일치. qa T-11: `dev-admin.mjs` PASS 60/FAIL 0/OBS 4/SKIP 4.
- 검증 방법과 직접 확인한 것: `decisions.md` 번호 추출 스크립트, 전 `docs/*.md`의 D/Q/U 참조 대조, 폴더 `ls`와 지도 대조, 각 역할 보고 맨 위.
- 확인 못 한 것: 보고에 있는 수치는 모두 재실행하지 않음. `api-reference.md`의 `flags`·`cid`는 코드를 읽지 않고 backend 보고만 옮겼음(표시함). 보고 원문이 아직 안 올라온 것(실호출 2차)은 못 반영. `server/README.md`의 Java 21 표기 등 backend 몫은 그대로.
- master에게 요청: ① backend T-19 B-3의 "한도 차감 없음" 기본값은 master 확인 대기 상태로 문서에 적어 둠 — 결정하면 알려 주세요. ② 실호출 2차 결과를 HANDOFF에 올리면 요약과 `done-definition.md` D.6을 갱신.

## [2026-12-07] 밤샘 진행 요약  (task: T-25)
- 상태: 완료 (문서만, 커밋 안 함)
- 한 줄 요약: `docs/overnight-summary-2026-12-07.md` 한 장: 한 일·실호출 1차 결과·열린 사용자 결정(★)·다음 할 일 5개·알려진 문제.
- 바꾼/만든 파일: `docs/overnight-summary-2026-12-07.md`(신규), `docs/README.md`(지도 행), `docs/CHANGELOG.md`, 이 보고.
- 결과: **실호출 2차(17건) 결과는 HANDOFF·research에 아직 없어서 적지 않았다**(master가 올리면 §3에 추가 필요). 수치는 보고 파일에서만 인용(서버 134개 중 132 통과, 화면 133/133, qa 29/0·43+4/0, 1차 호출 4회, 채점 7점 2건).
- 검증 방법과 직접 확인한 것: 각 역할 보고 맨 위, HANDOFF 106행~, `git log`/`git status`(약 79항목 미커밋), `commit-plan.md:50`의 사용자명 줄이 이미 고쳐졌고 `.gitignore`에 `server/bin/`가 있음을 확인.
- 확인 못 한 것: 위 수치들은 실행해 다시 보지 않았다. 새벽 이후 올라온 보고는 반영 못 했을 수 있다.
- master에게 요청: 2차 호출 결과를 HANDOFF에 적어 주면 요약 §3을 갱신한다.

## [2026-12-07] user-guide 6-5 갱신 + 사용자 결정 표  (task: T-24)
- 상태: 완료 (문서만, 코드 읽기 없음, 커밋 안 함)
- 한 줄 요약: `user-guide.md` 6-5에 security 구현 점검 결과(조건부 예·챗봇 동시 사용 비권장)를 넣고, `decisions.md` 사용자 결정 대기 표에 **U-15**(★)를 추가했다.
- 바꾼/만든 파일: `docs/user-guide.md`(6-5), `docs/decisions.md`(U-15, 합계 15행·대기 14건), `docs/CHANGELOG.md`, 이 보고.
- 결과: 6-5 제목·상태는 T-23에서 "서버 완료·화면 대기"로 이미 고침. 이번에 켜도 되는 조건 ①~⑤(API 용도 가능·화면은 frontend 뒤·챗봇 동시 비권장·실행기와 기동 거부·시연 PC는 끔)와 점검 시점(listen 직후, N-3) 추가. U-15 권고 = 같이 켜지 않는다.
- 검증 방법과 직접 확인한 것: `security/review-dev-admin-impl.md` §4·N-3·N-6·§5와 `reports/security.md` T-24를 읽고 옮겼다. 건수 문장(결정 73·질문 50·남은 일 50)은 U-표 외에는 영향 없음.
- 확인 못 한 것: 서버를 켜 보지 않았다. security 점검은 코드 읽기이고 시험 통과·Tomcat 반사 호출 동작·로그인 시간차는 security도 확인 못 했다.
- master에게 요청: ① U-15 정책 결정(사용자 몫). ② security가 docs-pm에 요청한 "README에 N-3 한 줄"은 `server/README.md`(backend 소유)라 내가 못 쓴다 — backend에 전달 요청. 같은 이유로 N-2·N-4(backend)·N-1(frontend)은 그대로.

## [2026-12-07] backend T-16·T-17 결과 문서 반영  (task: T-23)
- 상태: 완료 (코드 읽기만, `gradlew test`·서버 실행 안 함, 커밋 안 함)
- 한 줄 요약: 관리자 모드 **서버 쪽 완료**와 init 20초 등 T-17 결과를 requirements·roadmap·done-definition·api-reference·user-guide·spec-dev-admin-mode·CHANGELOG에 반영했다. 시험 수는 **134개 중 132 통과·2 skipped·실패 0**(backend 보고).
- 바꾼/만든 파일: `docs/requirements.md`, `roadmap.md`, `done-definition.md`(I 요약·I.2 완료·I.3), `api-reference.md`(`me.devAdmin`, 관리자 모드 조건·`X-Hub-Client`, 어긋남 #9), `user-guide.md`(6-5), `spec-dev-admin-mode.md`(상태 줄), `CHANGELOG.md`, 이 보고.
- 결과: 남은 일 50개·결정 73건·질문 50건 건수는 그대로(행을 늘리지 않음). 관리자 모드는 "서버 완료, 화면 대기"로 표시.
- 검증 방법과 직접 확인한 것: `DevAdmin.java`·`WebConfig.java`·`ApiController.java`를 읽어 `devAdmin:true`(관리자일 때만)·`X-Hub-Client: web`(변경 요청 필수)·거절 사유(remote·host·proxy_header·origin·fetch_site·client_header) 확인, `server/README.md` 관리자 모드 절·상태 줄(134개)·`@Test` 어노테이션 합 135개 확인. 보고의 134개와 1 차이 나는 것은 세는 방식 차이로 보이나 이유는 확인 못 함.
- 확인 못 한 것: 134개 통과·시험 이름은 backend 보고만 봄(실행 안 함), 화면·실제 브라우저·`Sec-Fetch-Site` 동작, 실제 `claude.exe`로 init 20초(D-73에서 실호출 1차는 확인됨), `server/README.md`의 Java 21 표기가 아직 남아 있음(backend 몫).
- master에게 요청: ① frontend T-16: 변경 `/api/**`에 `X-Hub-Client: web`, `me.devAdmin` 분기·배너(없으면 관리자 모드가 화면에서 쓸모없음). ② 사용자 결정 Q-48②(관리자 시드, 현재 기본 켜짐)·B-3(긴급 질문 한도 차감·키워드 담당)·B-6(첫 호출 사용량 공백). ③ backend가 안 한 B-4·B-7~12·B-5 순서 변경은 남은 일로만 둠.

## [2026-12-07] 커밋 31cdcab 반영 + 실호출 1차 결과 문서화  (task: T-22)
- 상태: 완료 (코드·HANDOFF 읽기만, 서버 실행·`gradlew test` 안 함, 커밋 안 함)
- 한 줄 요약: 커밋 `31cdcab`와 HANDOFF "실호출 1차 결과"를 문서에 넣었다. 결정 **D-73** 신설(결정 73건), user-guide에 `cli-path`는 `.exe`·"init 시간 초과" 안내를 추가.
- 바꾼/만든 파일: `docs/decisions.md`(D-73, D-72 상태, 합계), `docs/done-definition.md`(D 요약 행·D.5·D.6·H 행·H.1), `docs/user-guide.md`(6-2), `docs/README.md`, `docs/CHANGELOG.md`, 이 보고.
- 결과: 실호출 1차 = 4회(기획 도우미 2·제안 2) 모두 정상, 개인정보·도구 질문 거절, 제안 카드 표시. 발견 = 기본 init 시한 5초 < 실제 기동 5.1초 → 20초로 해결.
- **중요(확인함)**: HANDOFF는 "backend에 기본값 상향 검토 요청 필요"라고 하지만, 코드 `LlmProps.java`의 기본값은 **이미 20**이고 `ProxyHardeningTest`(T-17)가 이를 고정한다. 그래서 새 남은 일 행은 만들지 않았다(남은 일 50개 유지). `agent/proxy-design.md`(5초 표기)는 agent-llm 문서라 못 고쳤다.
- 검증 방법과 직접 확인한 것: `git log`·`git show --stat 31cdcab`(171개 파일, 메시지), HANDOFF 106행~, grep으로 `LlmProps`·시험 확인. 114개 중 112 통과는 커밋 메시지 기록이며 직접 실행 안 함.
- 확인 못 한 것: 실호출 4회의 로그·수치 원본(HANDOFF 요약만 봄), 사용률 변화, `user-guide.md` 6-3의 "서버·화면 구현이 없다" 문장은 커밋 뒤 낡았을 수 있는데 구현 보고 없이는 못 고쳐 그대로 둠, `server/README.md`는 아직 Java 21·테스트 25개(backend 몫).
- master에게 요청: ① `agent/proxy-design.md`의 init 5초 표기를 agent-llm이 20초로 정정. ② 위 6-3 문장은 backend·frontend의 제안 API·화면 보고가 오면 갱신.

## [2026-12-06 밤] webui 최상위 README  (task: T-21)
- 상태: 완료 (코드 읽기만, 서버 실행·`gradlew test` 안 함, 커밋 안 함)
- 한 줄 요약: `webui/README.md`를 새로 만들었다. 프로젝트 허브(뉴스→기획→설계→개발, 배포 전까지) 소개, 단계별 구현 상태 표, 폴더 지도, 실행 방법, 한계, 문서 링크.
- 바꾼/만든 파일: `webui/README.md`(신규, docs 밖 — T-21 지시 예외), `docs/README.md`(입구 행 1개), `docs/CHANGELOG.md`, 이 보고.
- 결과: 설계 에이전트·개발 에이전트·로컬 관리자 모드는 "예정"으로 적었다. 캠핑 안전은 예시 프로젝트로만 언급(D-66). AI 기본 꺼짐·켜기 전 체크리스트 링크 포함.
- 검증 방법과 직접 확인한 것: README가 가리키는 폴더·문서 경로 존재를 `ls`로 확인, "언론사 8곳"·"1100px"는 user-guide와 대조.
- 확인 못 한 것: 서버 기동·시험(99개)은 직접 확인 안 함(HANDOFF 기록). winget 패키지 이름·`file://` 데모 모드 동작·구독 임계값은 기존 문서를 옮긴 것이고 새로 확인하지 않음.
- master에게 요청: 없음. (`server/README.md`가 아직 Java 21·테스트 25개인 것은 backend 몫으로 그대로.)

## [2026-12-06 밤] 문서 정합 점검 + 커밋 대비 목록  (task: T-20)
- 상태: 완료 (코드·`.gitignore` 읽기만, `git add`·커밋 안 함. `gradlew test` 실행 안 함)
- 한 줄 요약: `docs/commit-plan.md`를 만들었다. **가장 중요한 발견: `webui/server/bin/`(IDE 빌드 산출물 .class·복사본 124개, 약 824KB)가 `.gitignore`에 없어 `git add webui`로 올라간다.** 문서 번호·건수 정합은 이상 없고 낡은 "72개" 4곳을 고쳤다.
- 바꾼/만든 파일: `docs/commit-plan.md`(신규), `requirements.md`·`roadmap.md`·`done-definition.md`·`spec-llm-chat.md`(시험 수 시점 표기), `README.md`, `CHANGELOG.md`, 이 보고.
- 결과:
  - 커밋 대상(작성 시점): 수정 56개(삭제 1 포함)·새 파일 96개(`server/bin` 제외), 약 3.7MB. 폴더별 표는 commit-plan 3장.
  - 제외: `server/bin/`(`.gitignore`에 `**/bin/` 추가 권고 — master 소유 파일이라 내가 못 고침), `fde-lecture/`(webui 밖), `webui/` 밖의 `fde/…`·`rag/…`·`triage/`는 따로 판단. `server-node-draft/`(12개)는 이미 커밋돼 있어 이번 변경에 없음, 빼려면 `git rm`(사용자 결정 U-13).
  - 비밀 검사: 정규식으로 약 150개 파일 검사 → API 키 모양 1건(`agent/fixtures/exec-files.json`의 `sk-ant-FAKE…`, 실행기가 비밀 모양을 폐기하는지 보는 **시험용 가짜 키**), PC 사용자명·이메일·임시 파일(`_t*` 등) 0건.
  - 정합: D-1~72·Q-1~50 참조 번호 전부 정의됨, 건수 문장(결정 72건·질문 50건·남은 일 50개) 일치. 못 찾은 파일 경로는 의도된 것(과거에 지운 임시 파일 서술, 아직 안 쓴 `enable-exec-checklist.md`, 폴더를 생략한 약식 표기).
- 검증 방법과 직접 확인한 것: `git status`·`git ls-files`·`git check-ignore`·`git status --ignored`로 목록·무시 여부 확인(bin이 안 걸림을 확인), 스크립트로 번호·경로·건수 점검, grep으로 비밀·사용자명 검사.
- 확인 못 한 것: 작업 트리가 계속 바뀌어 개수는 시점 값이다. 서버 시험 99개(HANDOFF 기록)는 직접 확인 못 했고 `@Test`를 세면 110이다. 삭제된 추적 PNG `design-notes/svg/chat/05-error-network.png`의 사유(의도된 삭제인지). 정규식 검사는 사람의 읽기가 아니다. `webui/` 밖 변경 내용은 안 열어 봤다.
- master에게 요청 / 결정 필요: ① `.gitignore`에 `**/bin/` 추가 ② 삭제된 PNG를 designer에게 확인 ③ 역할 세션을 멈춘 뒤 commit-plan 7장 절차로 재점검하고 security에 비밀 재검사 요청, 가짜 키 fixture 확정 ④ `.gitattributes`(줄바꿈 경고) 필요 여부.

## [2026-12-06 밤] 개발 에이전트 범위 "배포 전까지" 반영  (task: T-19)
- 상태: 일부 완료 (문서만. **사용자 결정과 설계 문서 사이의 충돌 1건을 발견해 열린 질문으로 올림**)
- 한 줄 요약: HANDOFF 사용자 결정(개발 에이전트는 격리 폴더에서 생성·로컬 빌드·시험까지, 배포·게시·git push·외부 등록·유료 호출 없음)을 **D-71**로 기록하고 requirements·spec-product-flow·roadmap·user-guide·done-definition에 반영했다. 같은 HANDOFF의 챗봇 켜기 지시(security T-19 "조건부 켜도 됨")를 **D-72**로 함께 기록했다. 결정 **72건**, 열린 질문 **50건**.
- 바꾼/만든 파일: `docs/decisions.md`(D-71·D-72·Q-50, 사용자 결정 표 U-4 해소·U-5·U-6 갱신·U-14 추가), `requirements.md`, `spec-product-flow.md`(US-F6·FLOW-015·4.3·한계 0), `roadmap.md`, `done-definition.md`(G.7 추가, 남은 일 50개), `user-guide.md`(6-4·6-6), `README.md`, `CHANGELOG.md`, 이 보고.
- **충돌(Q-50, U-14)**: 사용자 결정의 "로컬 빌드·시험"은 현재 설계(`agent/executor-design.md` v1: `static-web`, 설치·빌드 불가, 서버가 생성 코드를 실행하지 않음, Bash 불허 D-47)와 맞지 않는다. 빌드·시험을 하려면 생성 코드를 실행해야 하고, security 위협 모델의 E4(열리는 순간 실행되는 파일)와 D-47에 부딪힌다. 어느 쪽으로 정리할지(agent-llm 설계 갱신·security 위협 모델 보강·사용자 확인)는 내가 정하지 않고 열린 질문과 사용자 결정 표(★)로만 올렸다.
- 사용자 결정 표(U-표) 변화: U-4 챗봇 켜기 → 해소(D-72, 조건 이행은 보고 대기), U-5 시작 시점 해소·임계/기록자는 남음, U-6에 D-71 주석, U-14 신설. 결정 대기는 13건.
- 검증 방법과 직접 확인한 것: HANDOFF 맨 아래 두 절과 security T-19 보고를 읽고 옮겼다. 표 행 수를 grep으로 세어 14행(대기 13)을 맞췄다.
- 확인 못 한 것: 챗봇을 실제로 켰는지·호출 결과(보고 없음), `claude.exe` 경로·v2.1.337은 security 보고 기준이고 내가 확인하지 않았다. agent-llm 설계·security 위협 모델이 D-71을 아직 반영했는지는 이 시점 기준 못 봤다. U-14의 권고("v1은 실행하지 않음")는 기존 설계·위협 모델 기준 판단이다.
- master에게 요청 / 결정 필요: ① Q-50을 agent-llm(설계)·security(위협 모델)에 전달하고 사용자에게 U-14 확인 ② 챗봇 켜기 결과가 나오면 알려 줘(D-72·U-4 갱신, user-guide 6-2).

## [2026-12-06 밤] 사용자 결정 목록 + 사용자 가이드 갱신  (task: T-18)
- 상태: 완료 (문서만, 코드·실행 확인 없음)
- 한 줄 요약: `docs/decisions.md` 맨 위에 "사용자 결정 대기" 표 **13건**(U-1~U-13, 보안 약화 ★ 7건, 각각 권고 한 줄)을 만들고, `user-guide.md`에 6-4(설계·개발 단계)·6-5(관리자 모드)·6-6(구독 사용량)을 쉬운 말로 추가했다. 구현 전 기능은 모두 "예정"으로 썼다.
- 바꾼/만든 파일: `docs/decisions.md`, `user-guide.md`, `spec-dev-admin-mode.md`(스위치 이름), `CHANGELOG.md`, 이 보고.
- 결과:
  - 표 구성: 관리자 모드 3건(세션 우선·시드·켜기), 챗봇 켜기·실호출 시작/임계 2건, 개발 에이전트 5건(v1 C/A, A안 격리 수준, 스택·상한·한도, 폴더·보관, 켜기), 언론사 약관, 활용신청·구독 약관, 이미 커밋된 `server-node-draft/`·`design/` PNG 제외 여부. 뺀 것: Q-48 ③~⑦(보안 권고대로 반영), Q-49 ⑥ D-60 문구(master·designer), Q-25·Q-26 등 master 결정 사안.
  - 스위치 이름은 `app.llm.exec.enabled`로 통일됐다(agent-llm·security 문서에서 grep으로 확인). `spec-dev-admin-mode.md`·Q-49의 "이름이 다르다" 문장을 고쳤다.
  - 가이드 6-3의 "자동 구현은 보류" 문장을 "보류 해제·예정"으로 정정.
- 검증 방법과 직접 확인한 것: `agent/executor-design.md`·`security/threat-model-executor.md`에서 스위치 이름 grep. 권고는 각 근거 문서(`executor-design` §1, `threat-model-executor`, `live-test-plan`, `review-dev-admin-mode`)의 권고를 옮긴 것이다. 표 행 수를 직접 세어 13으로 적었다.
- 확인 못 한 것: 앱·서버 실행 없음. U-5의 "시험 시작 시점·기록할 사람"(`live-test-plan.md` §10)은 그 절을 열어 대조하지 않고 보고(agent-llm T-16)의 요청 항목을 따랐다. U-13 권고("뺄 이유가 보고에 없어 유지")는 내 판단이다. 가이드 6-6의 설계 3회·개발 2회는 권고안이지 결정이 아니다. 6-3 본문의 "서버 구현 없음"은 backend 코드가 일부 있어 낡았을 수 있으나 backend 보고가 없어 못 고쳤다.
- master에게 요청 / 결정 필요: 사용자에게 U-1~U-13을 묻는 순서(★ 먼저). U-8·U-9처럼 권고를 그대로 쓰면 되는 것은 한 번에 묶어 물어도 된다.

## [2026-12-06 밤] 관리자 모드 security 검토 반영 + 파이프라인 문서 정합  (task: T-17)
- 상태: 완료 (문서만, 코드 읽기 없음·실행 없음)
- 한 줄 요약: `spec-dev-admin-mode.md`를 security 검토(A-1~A-13)대로 개정했다(요구사항 14 → **17건**, 시험 16 → **26개**). agent-llm T-14~T-16·security T-16 결과를 roadmap·decisions·done-definition·문서 지도에 반영했다. 결정 70건 유지, 열린 질문 **49건**(Q-49 신설).
- 바꾼/만든 파일: `docs/spec-dev-admin-mode.md`, `decisions.md`, `done-definition.md`, `roadmap.md`, `README.md`, `CHANGELOG.md`, 이 보고.
- 결과:
  - 관리자 모드 개정: 프록시·터널 흔적 헤더 거부(ADM-008 ⑤), 도구 있는 실행기(A안)와 동시 기동 거부(ADM-007 ⑦), `system` 플래그·정상 BCrypt 해시·예약 이메일 가입 거절·선점 시 기동 거부(ADM-004), 실제 바인딩 주소 검사(ADM-007), 환경변수로 안 켬(ADM-001), 변경 요청 `X-Hub-Client: web` 헤더(ADM-008 ⑥·ADM-016), 거부는 "꺼진 것처럼" 401(모드 전용 코드 삭제). Q-48은 **사용자 결정 2건**(세션 우선 여부, 예시 프로젝트 시드)만 남기고 나머지는 보안 권고대로 반영.
  - 파이프라인 반영: agent-llm T-15(설계 에이전트·실행기 설계 문서, 프롬프트 §9·§10)·T-16(`live-test-plan.md`), T-14(`check-explain-spec.md`, 예시 프로젝트 기능), security T-16(위협 23건: 높음 7·중간 13·낮음 3, 켜기 전 필수 X-1~X-14, 충돌·보완 K-1~K-10). done-definition G.2·G.3·G.5·I.1을 "완료"로, G.4·G.6은 구현 대기 유지(남은 일 49개 유지). **Q-49 신설**: v1 C안 vs A안, `static-web`, 상한, 일일 한도, 폴더·보관, D-60 문구, 격리 수준, 켜기 결정.
- **backend가 구현할 때 명세 초판과 다르게 해야 하는 곳**(`spec-dev-admin-mode.md` 8-1장에 12건, 요지): ① `pw_hash`는 비-BCrypt가 아니라 정상 BCrypt 해시+플래그 ② 이메일 "없으면 만든다" 금지(선점 시 기동 거부) ③ `403 forbidden_remote` 삭제, 전제조건 실패는 기존 401 ④ Origin 불일치 GET은 관리자 인정 안 됨(변경 요청만 기존 403) ⑤ `Sec-Fetch-Site`는 same-origin·none만 ⑥ 기동 점검은 실제 바인딩 주소+forwarded·ssl·프로필·커넥터·실행기 A안 ⑦ 환경변수로 안 켬 ⑧ 프록시 헤더 거부 ⑨ `X-Hub-Client` 필수(frontend도) ⑩ 시험 +10 ⑪ 시드는 가입과 같은 함수 ⑫ 로그 정제·축약.
- 문서끼리 어긋나는 것(내가 못 고침): 실행기 스위치 이름이 security `app.exec.enabled`, agent-llm `app.llm.exec.enabled`로 다르다(security K-8). agent-llm `executor-design.md` §12(security 충돌 목록)는 아직 비어 있다고 agent-llm 보고에 적혀 있다 — 이 시점에 채웠는지는 확인 못 함. `enable-exec-checklist.md`는 아직 없다(구현 뒤 security).
- 확인 못 한 것: 코드를 읽지 않았다(관리자 모드·설계·실행기 모두 구현 없음, 보고에 적힌 것을 옮김). security가 지적한 프록시 헤더 동작·`BCrypt` 형식 불량 처리는 security도 실측 못 한 일반 지식이다. `design-agent-spec`·`executor-design`은 머리글·목차·핵심 절만 읽었고 전문을 대조하지 않았다. `user-guide.md`·`api-reference.md`에는 설계·실행기·관리자 모드를 아직 안 넣었다.
- master에게 요청 / 결정 필요: ① backend T-16에 위 12건 전달 ② 사용자 결정: Q-48 ①②, **Q-49** ③ 스위치 이름 통일 ④ agent-llm에 §12 충돌 대조 요청(security T-16 이후).

## [2026-12-06 밤] 개발 단계 로컬 관리자 모드 명세  (task: T-16)
- 상태: 완료 (문서만, 코드 읽기만, 실행 확인 없음)
- 한 줄 요약: `docs/spec-dev-admin-mode.md`를 썼다. 요구사항 **ADM-001~014(14건)**, 시험 항목 T-ADM-01~16, 위험 7건, 열린 질문 7개(Q-48).
- 바꾼/만든 파일: `docs/spec-dev-admin-mode.md`(신규), `decisions.md`(D-70·Q-48, 70건/48건), `done-definition.md`(I 3건, 남은 일 49개), `roadmap.md`, `requirements.md`, `README.md`, `CHANGELOG.md`, 이 보고.
- 근거로 읽은 코드: `WebConfig`(인터셉터·Host·Origin), `ApiController`(`me`·`logout`), `HubService.userForSession`, `application.properties`(`server.address=127.0.0.1`). **지시문의 `AuthFilter`는 코드에 없다**(인증은 `WebConfig` 인터셉터). `dev-admin` 구현은 서버·화면에 없다(grep).
- 명세의 핵심 판단(security가 뒤집을 수 있음): 관리자는 로그인 불가 비밀번호를 가진 실제 users 행, 세션이 있으면 실제 사용자 우선, 꺼짐일 때 `me` 응답 불변, 기동 거부 = 비루프백 `server.address` 또는 `app.cors-origins` 비어 있지 않음. **쿠키가 없어 SameSite 방어가 사라지므로** 켜진 동안 GET 포함 모든 요청의 `Origin` 불일치·`Sec-Fetch-Site: cross-site`·비루프백 원격 주소를 403으로 거부하는 요구(ADM-008)를 추가했다 — 지시문보다 넓은 제안이다.
- 못 막는 것(명세 6장에 명시): 포트 포워딩·로컬 프록시(루프백으로 보임), 같은 PC의 다른 프로세스·사용자, Origin·Sec-Fetch-Site가 없는 비브라우저 클라이언트, 켜 둔 채 시연하는 실수(상시 배너로만 완화).
- 검증 방법과 직접 확인한 것: 위 코드·설정을 읽었고 `dev-admin`·`devAdmin` grep으로 코드에 없음을 확인. 서버를 띄우거나 시험을 돌리지 않았다. 확인 못 한 것: `ApiTest`가 `me` 응답 전체를 비교하는지, `getRemoteAddr` IPv6 표기, 기동 거부 구현 방식, 사용자 원문 결정(HANDOFF 문장만 봄).
- master에게 요청 / 결정 필요: ① security T-17: ADM-004·007·008·6장 검토 ② backend T-16: ADM-001~011 + 시험 16개(검토 뒤) ③ frontend T-16: ADM-012 ④ Q-48 ①②③ 결정(특히 세션 우선 여부, 관리자 예시 프로젝트 시드) ⑤ ADM-008 ③④가 지시문보다 넓으니 수용 여부 확인.

## [2026-12-06 밤] 3단계 파이프라인·개발 에이전트 재개 반영  (task: T-15)
- 상태: 일부 완료 (문서 수정만, 코드·실행 확인 없음)
- 한 줄 요약: HANDOFF "사용자 결정 (2026-12-06 밤)" 3건을 결정 **D-66~D-69**(69건)로 기록하고 흐름 문서를 기획 → 설계 → 개발 3단계로 갱신했다. 남은 일은 42 → **46개**.
- 바꾼/만든 파일: `docs/decisions.md`, `spec-product-flow.md`, `roadmap.md`, `requirements.md`, `done-definition.md`, `README.md`, `CHANGELOG.md`, 이 보고.
- 결과: D-66 앱 정의(프로젝트 허브, 단계마다 승인), D-67 설계 에이전트 신설 + 개발 에이전트 보류 해제(D-46 대체·D-52 일부 대체, D-47 Bash 불허 유지), D-68 카테고리는 예시 프로젝트용, D-69 용어 규칙. Q-35 갱신, **Q-47 신설**(설계 에이전트 스키마·승인 화면, 실행기 위협 모델·A/C, 카테고리 분리 구조). done-definition G를 "설계 에이전트·개발 에이전트"로 바꿔 G.3~G.6(설계·구현 각각, 모두 구현 대기)을 추가, G.1 충족·G.2 구현 대기.
- 검증 방법과 직접 확인한 것: 수정한 표·문장이 파일에 들어갔는지 grep으로 확인(G 행 6개). HANDOFF 문장을 옮겼고 사용자 원문은 못 봤다.
- 못 한 것 / 확인 못 한 것: agent-llm T-15 문서가 아직 없어 경로 대신 "작성 중"으로 연결(나오면 경로로 교체 필요). 설계·개발 에이전트의 FLOW- 요구사항·수용 기준은 안 씀. 설계 에이전트가 "안정적으로 만들 수 있다"는 것은 master 판단일 뿐 시험·측정 근거는 없다. `user-guide.md`·`spec-llm-chat.md`·`spec-news-collection.md`의 "캠핑 안전"·"실행기 보류" 서술은 전수 정리 못 함.
- master에게 요청 / 결정 필요: agent-llm T-15 완료 후 알려 주면 연결을 경로로 바꾸고 G.3·G.5 상태를 갱신. security에 실행기 위협 모델 task가 없다(G.2).

## [2026-12-06 밤] API 통합 문서 + 낡은 서술 정정  (task: T-14)
- 상태: 일부 완료 (문서 작성·수정만. 서버·테스트 실행 확인은 안 함)
- 한 줄 요약: `docs/api-reference.md`를 새로 썼다(경로 24개: 공개 6·로그인 필요 18). 구현 상태별로 완료 20 / 기본 꺼짐 2(채팅) / 구현 중 2(제안). 코드와 `server/README.md` 사이 어긋남은 9건이다.
- 바꾼/만든 파일: `docs/api-reference.md`(신규), `README.md`, `user-guide.md`, `requirements.md`, `roadmap.md`, `done-definition.md`, `decisions.md`, `CHANGELOG.md`, 이 보고.
- 결과:
  - **구현 상태별 엔드포인트 수**: ✅ 구현·시험 완료 20(시스템 2, 인증 5, 프로젝트 5, 이슈 6, 뉴스 2) · 🟡 구현됨·기본 꺼짐·스텁 시험만 2(`GET /api/chat/status`, `POST /api/projects/{pid}/chat`) · 🚧 구현 중·보고 없음 2(`POST /api/proposals/generate`, `POST /api/proposals/created`) · 예정·미구현 경로 0(언급만: `/api/news/analyze` 보류, 채팅 취소 API 없음).
  - **코드 ↔ README 어긋남(backend 몫, 상세 `api-reference.md` 6장)**: ① 제안 API 두 경로가 README에 없음 ② README는 Java 21·"테스트 25개"·JDK 21 경로, 코드(`build.gradle`)는 toolchain 17 ③ `done` 이벤트·JSON 폴백에 `actions` 필드가 있는데 README에 없음 ④ 429 `details`에 `kind`가 있는데 README는 `{scope,retryAfterSec}` ⑤ README 코드 구성 표에 `ActionParser`·`ClusterPicker`·`ProposalController`·`ProposalService`·`ProposalSeen` 없음 ⑥ Host 허용에 `[::1]`도 있는데 README는 둘만 ⑦ 데이터 모델에 `proposal_seen` 없음 ⑧ 뉴스 규칙 V2는 일치(어긋남 아님, V3.1은 코드에 없음) ⑨ 테스트 수: `src/test`의 `@Test` 어노테이션을 세면 110개로 HANDOFF의 99개(2 skipped)와 다름(세는 방식 차이일 수 있음, 원인 미확인).
  - **낡은 곳 정정**: `docs/README.md`의 "webui는 git이 추적하지 않는다" → 커밋 `249ba49`로 추적 중(`git log`로 커밋 존재 확인). `user-guide.md` JDK 21 → 17(설치 명령 `Temurin.17.JDK`는 직접 실행 못 함, 이 PC `java -version`=17.0.19는 확인), JAVA_HOME 예시 경로 일반화, 테스트 25 → 99. `requirements.md`·`roadmap.md`·`done-definition.md`: JDK 17, 99개, 첫 커밋 항목 해소(H.1), Q-42·Q-43은 이미 커밋에 포함돼 "뺄지"만 사용자 몫. `decisions.md`: D-16 일부 대체, **D-62~D-65 추가(결정 61 → 65건)** — 구독 한도 해제(D-62), 무료 설치 자율(D-63), master 자율 커밋·푸시(D-64), JDK 17 변경(D-65, master 조치). Q-41 해소.
  - **CHANGELOG**: T-14 항목 추가, "아직 반영하지 못한 보고" 갱신. 새로 반영한 보고: data-news T-5, agent-llm T-13, security T-14(내용은 요약만, `spec-product-flow.md`·`done-definition.md` E·F 표의 세부는 이번에 안 고침).
- 검증 방법과 직접 확인한 것: 컨트롤러 4개(`ApiController`·`NewsController`·`LlmController`·`ProposalController`)의 매핑 어노테이션을 grep으로 세어 24개를 맞췄고, `WebConfig`(Host·Origin·`PUBLIC_PATHS`), `ProposalService`(요청·검증·제한), `application.properties`, `FeedSource`(소스 8개), `schema.sql`을 읽었다. `build.gradle` toolchain 17과 `java -version` 17.0.19, `git log`의 `249ba49`를 확인했다.
- 확인 못 한 것: 서버를 띄우거나 `gradlew test`를 실행하지 않았다(99개·2 skipped는 HANDOFF 기록). 채팅 제한 기본값 중 사용자 10분 10회·하루 60회는 README 값이고 `LlmProps`와 대조하지 않았다. `actions` 내부 필드, 제안 API의 실제 응답·시험 통과(backend T-12 보고 없음), SSE 응답 헤더 실측. 이 PC의 JDK 설치 경로. `design/` PNG·`server-node-draft/`가 커밋에 들어 있다는 것(HANDOFF 기록, 파일 목록은 확인 안 함). 반영하지 못한 보고(올라오지 않음): backend T-12~T-14, frontend T-14·T-15, qa T-8·T-9, designer T-12, security T-15.
- 추가(정정 반영): 앱을 캠핑 안전 앱이라 부르던 소개 문장을 `user-guide.md`·`README.md`·`api-reference.md`에서 "프로젝트 허브, 캠핑 점검은 예시 프로젝트"로 고쳤다(HANDOFF "프로젝트 정의 정정" 기준). 본문 곳곳의 "캠핑 안전" 기능 서술(`spec-llm-chat.md`·`requirements.md` 등)은 이번에 다 훑지 못했고, 제안→설계→개발 구조에 맞춘 문서 재편도 안 했다.
- master에게 요청 / 결정 필요: ① backend에 위 어긋남 9건 전달(특히 README의 제안 API 누락·Java 21·테스트 수). ② 테스트 99 vs `@Test` 110은 다음 `gradlew test` 결과로 확정. ③ D-62~D-65는 HANDOFF 문장을 옮긴 것이라 사용자 원문 확인은 못 했다. 틀리면 알려 줘.

## [2026-12-07 06:00] 완료 정의 문서 + 체크리스트 링크  (task: T-13)
- 상태: 완료 (문서 작성·수정. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: 새 문서 `docs/done-definition.md`를 썼다. 기능 8개의 완료 기준·달성도와 **남은 일 42개**(번호 `A.1`~`H.4`)를 근거 보고 경로와 함께 적었고, 상태는 완료·구현 대기·보류·사용자 결정 대기로 나눴다. 그중 task가 나가 있는 것은 12개다.
- 바꾼/만든 파일: `docs/done-definition.md`(신규), `user-guide.md`(6-2에 `security/enable-llm-checklist.md` 링크), `README.md`(문서 지도에 추가), `decisions.md`(Q-44 해소, D-59 이행 표기, Q-45·Q-46 갱신), `spec-product-flow.md`(제안 경로 주석), `roadmap.md`, `CHANGELOG.md`, 이 보고.
- 남은 일 개수(기능별): A 5, B 6, C 6, D 8, E 6, F 5, G(보류) 2, H 4 = **42**. 사용자 결정 대기: B.3·C.4·D.5·H.1~H.3. 보류: G.1·G.2. 한계로 수용: D.8.
- 새 보고 반영: security T-13(체크리스트: 켜기 전 코드 필수 1건=마스킹 순서는 코드상 반영·시험 확인 못 함, 권장 8건 대부분 미반영), agent-llm T-12(보류 배너·`cli-path` 통일·`frontend-proposal-spec.md`, 코드의 제안 경로는 `POST /api/proposals/generate`), designer T-11(이름·키 수정 시안, 5회 정정). 결정 항목 수는 **61건**(변동 없음), 질문 46건.
- 검증 방법과 직접 확인한 것: 남은 일 표의 행 수를 스크립트로 세어 42로 맞췄고, D-/Q- 번호와 링크한 파일(`security/enable-llm-checklist.md`, `agent/frontend-proposal-spec.md`) 존재를 확인했다. 번호 충돌(남은 일 `D-1`과 결정 `D-nn`)이 있어 남은 일 번호를 `D.1` 형식으로 바꿨다. 코드·테스트는 실행하지 않았다.
- 반영 못 한 보고(올라오지 않음): backend T-12·T-13, frontend T-14·T-15, qa T-8·T-9, data-news T-5. backend T-12는 코드 파일(`ProposalController`·`ProposalService`·`ActionParser`)만 있고 보고가 없어 E·F의 서버를 "구현됨(검증 전)"으로만 적었다.
- 확인 못 한 것: 완료 기준은 기존 명세·결정·시나리오에서 내가 정리한 것이라 사용자가 정한 기준이 아니다. 보고가 없는 backend T-12 코드의 동작·테스트 수, qa C01~C59 결과, 마스킹 순서 수정의 시험 통과는 모른다. security가 체크리스트 §2 표를 backend T-13 뒤 다시 맞춘다고 했으니 사용자 가이드 6-2 요약과 그때 대조해야 한다.
- master에게 요청/결정 필요: 완료 기준이 맞는지 한 번 봐줘(특히 B의 "시안 범위 완료", C의 "새 표본 검증"을 완료 조건에 넣은 것). backend T-13 뒤 security 재점검 지시 필요(security 요청).

## [2026-12-07 05:00] 보고 반영 9차 + 결정 로그  (task: T-12)
- 상태: 완료 (문서 수정만. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: backend T-11·designer T-10·agent-llm T-10·T-11·security T-11·T-12를 반영했고, 결정 로그는 **61건**(D-57~D-61), 열린 질문 **46건**(Q-41~Q-46 추가, Q-06 해소). **사용자 몫 결정 3건은 Q-41~Q-43에 따로** 적었다.
- 바꾼/만든 파일: `docs/decisions.md`, `requirements.md`, `roadmap.md`, `spec-llm-chat.md`, `spec-product-flow.md`, `user-guide.md`, `README.md`, `CHANGELOG.md`, `team/reports/docs-pm.md`.
- 결과:
  - 결정: D-57 설정 키 `app.llm.cli-path`, D-58 규칙 단일 원본은 일치 검사 테스트로 충분(단일 원본화는 후속), D-59 제안 5회/일(designer "3회" 정정), D-60 "자동으로 구현하지는 않아요"는 보류 동안만, D-61 `webui/.gitignore` 신설·보정. 사용자 몫: Q-41 커밋 시점, Q-42 `server-node-draft/`(12개), Q-43 `design/` 생성 PNG(128개).
  - 수치 갱신: 테스트 68→**72**, 실호출 추가 18/20·전체 25회(남은 2회 미사용), 링크 불일치 0/549, `git add -n webui` 409개·약 10.2MB(비밀·PC 사용자명 0건).
  - `user-guide.md` 6-2: 켜면 달라지는 것(꼬리말 3줄·응급/거절 플래그·규칙 재계산·링크 호스트)과 CLI 버전 고정(2.1.337, 업데이트 시 5분 차단) 추가. 6-3에 제안 시안 위치와 "3회→5회" 정정 필요를 적음.
  - 새 질문: Q-44 `agent/product-flow.md` §4가 보류 결정과 어긋남(security T-12 중간 1), Q-45 마스킹 순서 결함의 서버 구현 미확인(security T-11 중간 1), Q-46 designer 문구·화면 규칙.
- 검증 방법과 직접 확인한 것: D-/Q- 번호가 `decisions.md`에 있는지 스크립트로 대조(누락 0), 결정 61·질문 46 개수 확인, 참조한 파일(`proposal-flow-states.md`, `agent/README.md`) 존재 확인. 보고 내용을 읽고 옮겼고 코드·테스트는 실행하지 않았다.
- 반영 못 한 보고(진행 중): data-news T-5, frontend T-11 3번·T-14, qa T-8.
- 못 고친 것(소유자 다름): `server/README.md` 92행 "테스트 25개", `agent/product-flow.md` §4 보류 표시(agent-llm), 시험 이름 "7일 0.95 ≥ 0.90"(backend), designer 시안 "하루 3회".
- 확인 못 한 것: agent-llm이 product-flow §4에 보류 배너를 넣었는지(security T-12 시점 기준으로만 적음). security T-12가 제안한 `.gitignore` 줄이 master 보정에 모두 들어갔는지는 파일을 내가 열어보지 못해(범위 밖) D-61은 task 문장 그대로 적었다.
- master에게 요청/결정 필요: 위 못 고친 4건을 해당 역할에 전달. 사용자에게 Q-41~Q-43 확인.

## [2026-12-07 04:00] 문서 지도 + 사용자 가이드 확장 + 보고 8차  (task: T-11)
- 상태: 완료 (문서 작성·수정. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: 새 문서 `docs/README.md`(문서 지도)를 썼고, `user-guide.md` 6절을 뉴스 상태별·채팅 AI 꺼짐/켜짐·직접 켜는 방법·제안/기획 도우미(진행 중)로 확장했다. 결정 로그는 **56건**(D-52~D-56), 질문 40건.
- 바꾼/만든 파일: `docs/README.md`(신규), `user-guide.md`, `decisions.md`, `spec-product-flow.md`, `spec-llm-chat.md`, `roadmap.md`, `requirements.md`, `CHANGELOG.md`, `team/reports/docs-pm.md`.
- 결과:
  - 문서 지도: `docs/` 8개 문서의 내용·상태 기준, `server/`·`agent/`·`research/`·`security/`·`design-notes/`·`qa/`·`team/`와의 관계(소유 역할 포함), 처음 읽는 순서, D-/Q-/REQ-/FLOW- 번호 체계.
  - 사용자 가이드: 6-1 뉴스 9상태 표(frontend T-10 보고·시안 기준), 6-2 꺼짐/켜짐 표와 켜는 절차(`server/README.md` "LLM 프록시 구성": `app.llm.enabled`·`cli-path`·`work-dir`, 켜기 전 결정 4가지, 구독 한도 공유·서버 제한값), 6-3 제안·기획 도우미(진행 중, 실행기 보류·Bash 불허).
  - 결정 D-52 실행기 보류 유지, D-53 제안 API 5회/일·동시 1, D-54 `nid` 기반, D-55 모든 LLM 출력 마스킹, D-56 거제·용인 4곳 제거(frontend T-14). Q-35~Q-39는 해소 표기, 남은 부분(입력 상한, 필드 이름, `/api/news/analyze`)은 질문에 남김.
  - 새 보고 반영: agent-llm T-9(실호출 12회·합계 19회, 프롬프트 2곳 수정), security T-10(중간 4건), frontend T-13. `requirements.md` PRJ-10 상태는 이전 "todo 유지"에서 앱 값(doing)을 따르도록 고침.
- 검증 방법과 직접 확인한 것: D-/Q- 번호가 `decisions.md`에 있는지, 참조한 파일 경로가 있는지를 스크립트로 대조(누락 0). 결정 56·질문 40은 스크립트로 셈. `server/README.md`·각 보고를 읽고 옮겼다. 켜는 방법을 실제로 따라 하거나 앱·서버를 실행하지는 않았다.
- 반영 못 한 보고(진행 중): data-news T-5, backend T-11, frontend T-11 3번·T-14, qa T-8, designer T-10(제안 시안 파일은 있으나 보고 없어 내용 반영 안 함).
- 못 고친 것(소유자 다름): `server/README.md` 92행 "테스트 25개"(보고는 68개), 서버 시드 PRJ-4 설명의 낡은 문구, security P1~P4가 `agent/product-flow.md` §3에 들어갔는지(확인 못 함).
- master에게 요청/결정 필요: security P1~P4를 product-flow 설계에 반영하도록 agent-llm에 지시(security 요청). designer 제안 시안 보고 대기.

## [2026-12-07 03:00] 제품 흐름 명세 + 결정 로그  (task: T-10)
- 상태: 완료 (문서 작성·수정. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: 새 문서 `docs/spec-product-flow.md`를 썼고(FLOW-001~015, 사용자 스토리 7개), 결정 로그를 **51건**(D-46~D-51 추가, 질문 40건)으로 늘렸다. 실행기는 "보류"로 표기.
- 바꾼/만든 파일: `docs/spec-product-flow.md`(신규), `decisions.md`, `requirements.md`, `roadmap.md`, `spec-news-collection.md`, `spec-llm-chat.md`, `user-guide.md`, `CHANGELOG.md`, `team/reports/docs-pm.md`.
- 결과:
  - 사용자 결정 D-46(실행기 보류)·D-47(모델 Bash 불허)·D-48(12-08 06:00까지 실호출 20회)은 지시 파일을 근거로, master 결정 D-49~D-51은 master 결정으로 적었다. D-12·D-25~D-39·D-43~D-45는 이행·검증 상태로 갱신.
  - `requirements.md`·`roadmap.md`는 덧붙이지 않고 본문을 고쳤다(roadmap에 4단계 제품 흐름 추가, 2·3단계 현재 상태, 남은 일·의존·역할 표).
  - 연구 문서 문구(이전 6번)는 그대로 둠.
- 검증 방법과 직접 확인한 것: 결정·질문 번호 개수는 스크립트로 셈(51/40). `agent/product-flow.md`·HANDOFF·각 보고 맨 위를 읽고 옮김. 앱·서버는 실행하지 않았고, 문서 사이 번호 참조를 끝까지 대조하지는 못했다(roadmap·CHANGELOG 수정 뒤 전체 재점검 안 함).
- 아직 반영 못 한 보고(진행 중): agent-llm T-9, data-news T-5, backend T-11, frontend T-11 3번·T-13, qa T-8, security T-10, designer T-10.
- master에게 요청/결정 필요: 실행기 재개 조건·A/C 선택·상한(Q-35), 제안 API 한도(Q-36), 제안 id 필드·묶기 품질(Q-37), 제안·`/api/news/analyze` 마스킹(Q-38), 거제·용인 앱 잔여 4곳(Q-39).

## [2026-12-07 02:00] docs 정합성 점검·정리  (task: T-9)
- 상태: 완료 (문서 수정. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: `docs/` 7개를 읽고 고쳤다. **고친 항목 22개**(아래 표), 결정 로그는 **45건**(D-43~D-45 추가), 열린 질문 **34건**. 가장 큰 문제는 내가 만든 것이었다: CHANGELOG의 T-2~T-4 절이 T-6 작업 때 편집 실수로 63줄 복제돼 있었다(지움).
- 바꾼/만든 파일: `docs/CHANGELOG.md`, `decisions.md`, `requirements.md`(전면 재작성), `roadmap.md`(전면 재작성), `spec-llm-chat.md`·`spec-news-collection.md`(T-N 갱신 절을 본문에 합침), `user-guide.md`, `team/reports/docs-pm.md`.
- 고친 것 (유형은 task의 (1)~(5)):

| # | 유형 | 문서 | 문제 → 고침 |
|---|---|---|---|
| 1 | 3 중복 | CHANGELOG | T-2·T-3·T-4 반영분 절이 두 번(약 63줄, 내 T-6 편집 실수) → 복제본 삭제, 정정 문구 기록 |
| 2 | 1 상충 | requirements | §1-1 표 첫 행에 `|` 열이 깨져 한 줄에 두 번 들어감, 상태가 "7/7·12/12" → 25/25와 현재 상태로 정리 |
| 3 | 1 상충 | requirements | §7·§8·§9가 서로 다른 시점의 같은 항목(가입, 시안 문구, U09)을 상반되게 적음("구현 대기" vs "구현 보고됨") → 한 본문으로 통합, 낡은 절 삭제 |
| 4 | 1 상충 | requirements·roadmap | 결정 수가 24/34/42건·질문 22/27/31건으로 문서마다 다름 → 현재 값(45건·34건)만 `decisions.md`에 두고 다른 문서는 번호로 참조 |
| 5 | 4 낡은 진행 중 | requirements | "진행 중(보고 대기): frontend T-6, qa T-3, data-news T-3, designer T-3, agent-llm T-1"(전부 끝남) → 현재 진행 중 task 목록으로 교체 |
| 6 | 4 | requirements | 1-2절 "LLM 방침, 설계 문서는 아직 없음, 실제 호출 안 함" → 삭제(spec-llm-chat에 있음, 7회 호출 완료) |
| 7 | 4 | requirements | REQ-005 "agent-llm 설계 중(보고 대기)", 뉴스 "설계만"·"뉴스 서버 구현 대기(backend T-7)" → 현재 상태 |
| 8 | 4 | requirements | "Spring Boot 3.3.5 상향 — 별도 일" → 완료(4.2.0) |
| 9 | 4 | roadmap | §1 표 "API 연결 진행 중, 뉴스·LLM 미착수(task 없음), 실호출 시험 없음" → 현재 단계(뉴스 V1 완료, 채팅 설계·시험 완료) |
| 10 | 4 | roadmap | §3 "가입 API … 화면은 가입 후 login 호출" → D-12 반영 |
| 11 | 4 | roadmap | §4 "의존성 상향 안 함", "agent-llm 보고 없음", "frontend T-6 진행 중" 등 → 현재 상태·결정 번호 |
| 12 | 4 | roadmap | §5 그림이 "(진행)"·"(task 없음)" 표기 → 현재 task(T-8~T-11) 기준으로 다시 그림 |
| 13 | 1 | roadmap | 역할 표 8행이 T-8까지 마지막 보고만 있고 진행 task가 빠져 있음 → "마지막 보고 / 진행 중 task" 두 열 |
| 14 | 1 상충 | spec-llm-chat | CHAT-003 "빈 배열만" ↔ 실측 plugins 6개(§10) → 허용 집합 기준 한 문장으로 통합 |
| 15 | 1 | spec-llm-chat | 한도 숫자가 "일일 300·임계 0.85/0.90"(본문)과 "기본 100·0.70/0.75"(갱신 절)로 상충 → 후자로 통일 |
| 16 | 4 | spec-llm-chat | 상태 "모델을 한 번도 호출해 보지 않았다"·5절 "수 초 추정" → 7회 호출·실측 3~11초 |
| 17 | 1 | spec-llm-chat | "security 반영 확인 못 함"(§8)과 "확인됨"(§9) 상충 → §8로 통합 |
| 18 | 3 중복 | 두 명세 | "아직 반영하지 못한 것"이 §9·§10·§11·§13에 4번 → 하나로 |
| 19 | 1 | spec-news | "구현 보고가 없다·구현 없음"(헤더·§4·§5)과 "서버 구현 완료"(§10) 상충 → 현재 상태, 수용 기준 판정을 통과/미검증으로 |
| 20 | 2 경로 | user-guide | `09-prototype.png`(삭제됨, 점검 시안 6종으로 대체) → `09-prototype-05-danger-unverified.png` |
| 21 | 1 | user-guide | "서버 테스트 12개"·"사고 사례 9건"(확인 못 한 2건 포함) → 25개·표현 정정, 섹션 번호 참조 2곳(5절→7절) |
| 22 | 5 근거 없음 | spec-news·spec-llm | 분류·시험 서술 중 근거 보고 경로가 빠진 문장에 보고·task 번호를 붙임(qa T-5, security T-6·T-7, agent-llm T-3) |
- 추가 결정 반영: 응급 문구 119 한 줄 확정(D-42 상태 "확정", agent-llm T-5), 용인 사례 근거 보기 제거(D-43 신설), 401은 로그인 화면 이동+안내(D-44 신설), 마스킹은 최선 노력+한계 명시(D-45 신설, `spec-llm-chat.md` 5절 6항·`user-guide.md` 8절), 사용자 결정(이메일 노출 수용 D-35, 한도 0.70/0.75 D-36)은 두 명세·가이드에 반영.
- 새 보고 반영: agent-llm T-5, qa T-5(실제 수집 81/81·모의 25/25), security T-7, designer T-8. CHANGELOG에 T-9 반영분으로 정리.
- **못 고친 것 (소유자가 다른 문서, 해당 역할이 고쳐야 함)**:
  1. `agent/frontend-chat-spec.md`: 401을 "배너 방식"으로 씀(D-44는 로그인 화면 이동) → agent-llm T-6 대기(정정 항목에 있음).
  2. `design-notes/svg/banner/03-session-expired`(401 배너 시안) → designer T-9 대기.
  3. `agent/proxy-design.md` §0 한계에 마스킹 잔여 위험 한 줄 없음(D-45) → agent-llm T-6.
  4. `agent/stub-test-spec.md`·`team/reports/agent-llm.md`·`backend.md`에 PC 사용자명이 든 경로 3곳(security T-7 B-5) → 각 소유자가 `someone` 등으로 교체 필요. **이 값은 확인했지만 이 보고에 옮기지 않았다.**
  5. `index.html`: 거제·용인 문장, `OVERRIDES[O3].text` 괄호, 앱 잔여 불일치 3건(KmaResearchCard 문구, PRJ-11 제목, PRJ-10 상태) → frontend T-11·수정 task 없음.
  6. `research/camp-risk-validation.md`는 사례 9건 중 2건이 [검색요약]인데 docs 일부(요구사항 §3 등)가 "9건 대조"로 읽힐 수 있음 → docs는 정정, research 문서는 표기가 이미 있어 그대로.
- 못 한 것 / 확인 못 한 것:
  - 문장 단위 "근거 경로 없음" 검사는 전수로 하지 못했다(자동 검사 불가, 읽으면서 발견한 곳만 고침). `CHANGELOG.md`의 T-2~T-4 절은 시점 기록이라 내용을 새로 검증하지 않았다.
  - 링크 검사는 스크립트로 이미지·상대 링크·`agent/`·`research/` 등 경로 존재와 `D-`·`Q-` 번호 참조를 확인했다. 깨진 링크는 위 20번 1건뿐이었다(고침).
  - 보고 내용(수치, 문구)은 보고를 옮긴 것이고 앱·서버를 실행해 재현하지 않았다. user-guide의 화면 문구는 앱에서 직접 확인하지 못했다.
  - frontend T-8 가입 문구 전→후, A-2·A-3·A-4 세부는 보고 파일에 없음(이전 보고와 같음).
- master에게 요청 / 결정 필요:
  1. 위 "못 고친 것" 1~4를 해당 역할 task에 포함해 주세요(agent-llm T-6·designer T-9에 이미 있는 것도 있음).
  2. frontend T-10·T-11, backend T-8·T-9 등이 올라오면 7차 반영 task를 주세요. 이번 정리로 `requirements.md`·`roadmap.md`는 "현재 상태 한 본문"이 됐으니 다음부터는 덧붙이지 않고 본문을 고치겠습니다.

## [2026-12-07 00:00] 보고 반영 5차  (task: T-8)
- 상태: 완료 (문서 갱신. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: frontend T-8·T-9, agent-llm T-4, security T-6, designer T-7을 반영하고 결정 8건을 추가해 **결정 42건**(D-01~D-42), 열린 질문 **31건**(결정됨 표기 6건 포함)이 됐다. `user-guide.md` 3절은 새 가입 흐름(가입 후 로그인 화면으로 복귀)으로 바꿨다.
- 바꾼/만든 파일: `docs/decisions.md`, `CHANGELOG.md`(T-8 반영분·새 어긋남·미반영 목록), `requirements.md`(9절 추가), `roadmap.md`(진행 문구, 6 역할 표, 7 결정 대기), `spec-news-collection.md`(12·13절), `spec-llm-chat.md`(12·13절), `user-guide.md`(3절 교체, 5-3-1절 신설, 10절), `team/reports/docs-pm.md`.
- 결정 추가: D-35 이메일·PC 사용자명 노출 수용+마스킹, D-36 한도 선제 차단 5시간 0.70 / 7일 0.75·남은 1회 안 씀(이 둘은 사용자 결정, Q-23·Q-24는 "결정됨"으로 바꿈). D-37 v0.2 카드 유지, D-38 로그아웃 실패 안내+다시 로그아웃, D-39 거제 사고 문장 제거, D-40 수동 새로고침 로그인 누구나(전역 5분), D-41 공개·상업 전 약관 확인 필수, D-42 119 한 줄. D-37~D-42는 지시문에 결정 주체가 적혀 있지 않아 "master 전달"로 표기. D-25~D-34는 master 결정으로 확인됨(지시문). 상태도 갱신: D-12·D-22·D-25~D-29·D-34는 "이행됨(frontend 보고 기준, qa 재검증 전)".
- 반영한 보고(이번): frontend T-8·T-9, agent-llm T-4, security T-6, designer T-7. 앞서 반영한 qa T-4·backend T-7·agent-llm T-3은 어긋난 곳만 고침.
- **반영 못 한 보고(아직 없음)**: backend T-8(뉴스 V2·LLM 프록시 스텁), data-news T-5(V2 새 표본 검증). qa의 frontend T-8·T-9 재검증, security의 재점검은 task 확인 못 함.
- 새로 어긋나거나 확인 못 한 것:
  - **frontend 보고에서 가입 문구 전→후, A-2(로그아웃 실패)·A-3·A-4의 세부를 확인할 수 없다.** 16:25 보고는 16:30경 보고가 "대체"하며 파일에서 사라졌고, 남은 보고는 "가입·A-2·A-3·A-4는 그대로"라고만 적음. 그래서 user-guide 3절의 안내 문구는 "…계열"로 쓰고 직접 확인 못 했다고 표기. D-38의 구현 여부는 보고에 없음.
  - 앱 "산정 규칙 v0.2" 카드 ↔ designer 시안에는 없음(D-37로 앱 유지). 거제 문장은 제거 결정인데 앱·시안에 아직 있다고 보고됨(D-39, 구현 대기).
  - security T-6 중간 1건(본문 읽기 시간 제한, 추정)은 backend 처리 요청이 결정 대기(Q-30).
  - security T-5 B-4("plugins 빈 배열 완화 불가")와 agent-llm의 "비-builtin 0" 해석 불일치는 security 동의 대기(Q-31).
  - 보고 시각이 역할마다 달라(security는 자기 시각 표기를 정정함) 순서는 작업 번호와 내용으로 판단.
- 검증 방법과 직접 확인한 것: 위 보고를 읽고 옮김. 결정 42행·질문 31행은 줄 수를 세서 맞췄다. 앱·서버는 띄우지 않았고 보고의 수치·동작은 재현하지 않았다.
- master에게 요청 / 결정 필요:
  1. frontend에 16:25 보고의 가입 문구 전→후와 A-2·A-3·A-4 세부를 보고에 남기도록 요청해 주세요(문서 근거가 비어 있음).
  2. D-37~D-42의 결정 주체(사용자/master) 확인. 문서엔 "master 전달"로 적었다.
  3. backend T-8·data-news T-5가 올라오면 6차 반영 task를 주세요.

## [2026-12-06 23:00] 결정 로그 추가 + 새 보고 반영 4차  (task: T-7)
- 상태: 완료 (문서 갱신. 앱·서버 실행 확인은 안 함)
- 한 줄 요약: `decisions.md`에 master 결정 10건을 추가해 결정 **34건**(D-01~D-34), 열린 질문 **27건**(이 중 결정됨 표기 4건)이 됐고, backend T-7·agent-llm T-3을 CHANGELOG·requirements·roadmap·명세 2건·user-guide에 반영했다.
- 바꾼/만든 파일: `docs/decisions.md`, `CHANGELOG.md`(T-7 반영분·새 어긋남·미반영 목록), `requirements.md`(1-1 뉴스·LLM 행, 8절 추가), `roadmap.md`(진행 문구, 6 역할 표, 7 결정 대기, 8 확인 안 된 것), `spec-news-collection.md`·`spec-llm-chat.md`(10절 T-7 갱신, 11절 미반영), `user-guide.md`(3절 가입 변경 예정 표기, 6절 뉴스·채팅 행, 8절, 10절), `team/reports/docs-pm.md`.
- 반영한 보고(이번): backend T-7(뉴스 구현, 25/25, 실수집 8소스 성공·468건), agent-llm T-3(`claude -p` 호출 7회, init 기준 수정, 이메일·PC 사용자명 노출). 앞 T-6에서 반영한 qa T-4·security T-5·designer T-6은 새로 어긋나는 부분만 고침.
- 결정 로그 추가(전부 *(master 결정)* 표기, 사용자 결정과 구분): D-25~D-29 점검 시안 문구 5건, D-30 구조 변경 안 함, D-31 다중 키워드 허용, D-32 V2 채택, D-33 LLM 프록시 기본 꺼짐·스텁 시험, D-34 이슈 추가 지연 표시. 기존 D-21(실호출 8회)은 "이행됨(7회)"로, Q-03·Q-04·Q-05·Q-16은 "결정됨"으로 정리하고 Q-02는 허용 집합 승인으로 바꿨다.
- **사용자 결정 대기로 따로 표기**: Q-23 이메일·PC 사용자명 노출 수용(거부하면 챗봇 보류), Q-24 7일 한도 선제 차단 임계값(제안 5시간 0.85 / 7일 0.90). 그 밖에 Q-25 사건 묶기 임계값, Q-26 자동 수집 기본 켜짐·수동 새로고침 개방.
- **반영 못 한 보고(아직 없음)**: frontend T-8·T-9(대기 노트만, 실제 보고 아님), backend T-8(뉴스 V2·프록시 스텁), agent-llm T-4(security T-5 반영), data-news T-5(V2 새 표본 검증). qa·security·designer 다음 task는 확인 못 함.
- 새로 어긋난 것:
  - backend T-7 뉴스 구현은 V1(설계 문구) 기준이고 V2 적용은 T-8이라, `spec-news-collection.md` 3.2 설명과 구현이 T-8 전까지 다르다.
  - security T-5 B-4와 agent-llm T-3: init은 "빈 배열"이 아니라 허용 집합 방식. 승인은 남음.
  - `user-guide.md` 3절은 지금 코드 기준("이어서 로그인")을 두고 변경 예정이라고 표기만 했다. 코드는 이번에 다시 읽지 않았다.
- 검증 방법과 직접 확인한 것: backend·agent-llm 보고를 읽고 옮김. `decisions.md`의 결정 34행·질문 27행은 줄 수를 세서 맞췄다. 보고의 수치(25/25, 7회, 468건)는 보고에서 옮긴 것이고 직접 재현하지 않았다. user-guide의 새 문구는 앱을 띄워 확인하지 않았다.
- master에게 요청 / 결정 필요:
  1. 사용자에게 Q-23·Q-24(위)를 물어 주세요. agent-llm이 켜기 전 필요하다고 올림.
  2. frontend T-8·T-9, backend T-8, agent-llm T-4, data-news T-5 보고가 올라오면 docs-pm에 반영 task(5차)를 주세요. 그때 `user-guide.md` 3절을 새 가입 흐름으로 교체합니다.
  3. D-25~D-34의 "master 결정" 표기가 맞는지, 사용자 확인이 필요한 것이 있는지 봐 주세요.

## [2026-12-06 22:00] 보고 반영 3차 + 결정 로그  (task: T-6)
- 상태: 완료 (문서 갱신. 직접 실행·화면 확인은 안 함)
- 한 줄 요약: 새 보고 12건을 CHANGELOG·requirements·roadmap·두 명세에 반영하고 `docs/decisions.md`를 새로 만들었다. 결정 **24건**(대체됨 1·이행됨 7·유효 12·구현 대기 2·진행 중 1·대기 1), 열린 질문 **22건**.
- 바꾼/만든 파일: 신규 `docs/decisions.md`. 수정 `docs/CHANGELOG.md`(T-6 반영분·새 어긋남·미반영 목록 교체), `requirements.md`(1-1 표 4행 갱신, 7절 추가), `roadmap.md`(진행 문구, 6 역할 표, 7 결정 대기, 8 확인 안 된 것), `spec-news-collection.md`·`spec-llm-chat.md`(9절 "T-6 갱신", 10절 미반영 목록), `team/reports/docs-pm.md`. `user-guide.md`는 이번에 안 건드림.
- 반영한 보고(이번): security T-4·T-5, designer T-4·T-5·T-6, agent-llm T-2, data-news T-4, frontend T-6·T-7, backend T-6, qa T-3·T-4. 읽기만 한 조사: `research/kma-warning-api.md`, `research/camp-risk-validation.md`.
- **반영 못 한 보고(아직 없음)**: frontend T-8(대기 노트만, 실제 보고 아님), backend T-7(뉴스 구현), agent-llm T-3(`claude -p` 실호출), data-news T-5(새 표본 검증). qa·security·designer의 다음 task는 확인 못 함.
- 새로 어긋나거나 오래된 것:
  - `index.html`과 `user-guide.md` 3절은 아직 "가입 뒤 이어서 로그인"(D-12 자동 로그인 제거는 frontend T-8 뒤에 맞춰 고쳐야 함).
  - `spec-llm-chat.md` 5절 "반영 확인 못 함"은 9절 갱신으로 정리(본문은 그대로 둠).
  - agent-llm 문서의 Host "포트 비교"는 실제 코드와 다름(security T-5 B-6).
  - 앱 백로그 PRJ-11 제목은 낡음(이전부터).
- 결정 로그 정리 방식: 사용자의 원 발언은 직접 확인 못 했고 master 작업 지시·status·보고에 적힌 것을 옮겼다. 보고 시각이 역할마다 달라(예: backend 19:00 vs frontend 16:08) 순서는 작업 번호와 의존 관계로 잡았고 날짜는 전부 같은 날이다. D-03(규칙 v0.2)·D-15·D-16은 정확한 결정 시점을 확인 못 함. D-17(가중치 변경 없음)은 결정이 아니라 현 상태 기록이라 "대기"로 표기.
- 검증 방법과 직접 확인한 것: 보고 12건과 research 2건을 읽고 항목을 옮김. `decisions.md`의 상태 집계(24건)는 표 행 수를 직접 세어 맞춤. 앱·서버는 띄우지 않았다.
- master에게 요청 / 결정 필요:
  1. `decisions.md` 24건 중 사용자 결정이 아닌 것이 섞였는지 확인(D-06·D-07·D-18·D-19·D-23·D-24는 master 지시 성격이 강함). 맞으면 사용자 결정만 남기도록 정리.
  2. 열린 질문 22건 중 가장 급한 것: Q-02(init 허용 목록 승인, agent-llm T-3 전), Q-16(U09 수정 여부), Q-01(대화 저장).
  3. frontend T-8이 끝나면 docs-pm에 `user-guide.md` 3절·`requirements.md`·`decisions.md` D-12 상태 갱신 task를 주세요.

## [2026-12-06 21:00] 사용자 가이드 초안  (task: T-5)
- 상태: 완료 (초안. 직접 따라 해 본 검증은 안 함)
- 한 줄 요약: `docs/user-guide.md`를 만들었다. 실행(JDK·서버·접속), 가입→로그인, 프로젝트·백로그·보드·이슈, 점검 시안(규칙 v0.2·"검증 필요"·한계), 데모 모드·최소 폭 1100px, 뉴스·채팅 현황, 알려진 한계, 문제 해결 표를 담았다.
- 바꾼/만든 파일: 신규 `docs/user-guide.md`, `team/reports/docs-pm.md`. 다른 문서는 수정하지 않음.
- 근거 파일: `server/README.md`, `index.html`(메뉴 이름·점검 항목·규칙 상수·데모 문구·삭제 확인 문구), 보고 `backend.md`(T-4~T-6), `frontend.md`(T-2·T-3·T-6), `qa.md`(T-2·T-3), `designer.md`, `research/weight-evidence.md`·`camp-risk-validation.md`, `docs/spec-news-collection.md`·`spec-llm-chat.md`. 스크린샷은 `design/screens/` PNG 파일명 7개를 참조만 함(`p2-캠핑안전/01·02·03·09·10·11`, `common/01-narrow-notice`). 모두 파일 존재를 `ls`로 확인했고 새로 만들지 않았다.
- 새로 반영된 보고(이번에 읽음): frontend T-6(화면↔API 연결, 데모 모드 전환), backend T-6(Spring Boot 4.2.0·Gradle 9.9.3·테스트 12/12), qa T-3(시나리오·스크립트 준비), designer T-4(뉴스·채팅 상태 시안 25종). 가이드에 쓴 것은 앞 두 건 중심이고, designer T-4는 아직 앱에 구현이 없어 쓰지 않았다.
- 확인 못 한 것(문서에도 표기):
  1. `winget install EclipseAdoptium.Temurin.21.JDK`는 지시문의 값이고 직접 실행해 확인하지 않았다.
  2. 문서의 화면 문구·메뉴 위치는 `index.html` 코드와 보고에서 옮긴 것이고 앱을 직접 띄워 확인하지 않았다. 5절의 "체크 상태 저장 안 됨"은 코드상 로컬 상태로 읽은 것.
  3. `localhost`로 접속하는 경우는 서버가 Host를 허용하지만(README), 쿠키·화면 동작은 `127.0.0.1` 기준 보고만 근거로 삼음.
  4. 스크린리더·모바일 동작은 확인된 적 없음. 한도(구독) 수치, 이용 조건 일부는 설계 문서의 [미확인] 그대로.
- 나중에 갱신할 항목: 가이드 10절에 정리 — 뉴스 수집·LLM 채팅 구현 후 6절·8절, 점검 규칙 변경(가중치·`heater`·날씨 연동·결과 저장) 후 5절, 서버 명령·버전 변경 시 2절, 화면 변경 시 PNG 경로, 처음부터 따라 해 보는 검증.
- 참고(범위 밖 관찰): frontend T-6 보고의 "주의" — 검증 정리 중 java 프로세스 3개(다른 세션 것일 수 있음)를 같이 종료했다고 함. backend가 3001 서버를 새 빌드(4.2.0)로 재시작해야 한다는 요청도 있음. 이 가이드의 실행 절차와는 무관하나 서버가 갑자기 꺼졌을 때 원인일 수 있음.
- master에게 요청 / 결정 필요:
  1. 가이드를 처음부터 따라 해 보는 검증(qa 또는 사용자)이 필요하다. 그 결과로 2~4절을 고치겠다.
  2. 이전 요청(뉴스·채팅 백로그 등록)은 그대로 열려 있다. T-4 보고 참조.
  3. T-6 보고 이후 docs/CHANGELOG·requirements·roadmap에 frontend T-6, backend T-6, qa T-3, designer T-4를 아직 반영하지 않았다. 지시하면 T-6로 반영한다.

## [2026-12-06 20:00] 뉴스 수집·LLM 채팅 기능 명세  (task: T-4)
- 상태: 완료 (구현 보고는 없는 상태의 명세)
- 한 줄 요약: `docs/spec-news-collection.md`와 `docs/spec-llm-chat.md`를 만들었다. 사용자 이야기, 요구사항 번호(NEWS-001~012, CHAT-001~017), 수용 기준, 한계, 열린 질문, 백로그·로드맵 연결을 담았고 구현·실제 호출은 전부 미검증으로 표시했다.
- 바꾼/만든 파일: 신규 `docs/spec-news-collection.md`, `docs/spec-llm-chat.md`. 갱신 `docs/requirements.md`·`roadmap.md`·`CHANGELOG.md`(설계 문서 도착 반영, 명세 링크), `team/reports/docs-pm.md`.
- 반영한 근거:
  - `research/news-pipeline.md`, `research/rss_check.py`(data-news T-3)
  - `agent/proxy-design.md`, `agent/prompts.md`, `agent/api-proposal.md`(agent-llm T-1)
  - `design-notes/news-chat-states.md`(designer T-3)
  - `security/threat-model-headless-llm.md`(security T-3)
  - 보고: data-news 18:00, agent-llm 18:00, designer 15:55, security 16:10, backend T-5(Host 허용 목록·기본 거부 적용 확인용)
- 명세에서 사실로 다룬 것 / 구분한 것:
  - **[확인]**: RSS 8개 200 응답·항목 수, `claude --help` 옵션 존재(`--bare`는 구독 로그인 불가, `--max-turns`·`--system-prompt-file` 없음), 규칙 분류 실측(캠핑 0건).
  - **[설계]**: 테이블·주기·제한값·SSE 이벤트·프롬프트·오류 코드 전부(제안, 확정 아님).
  - **[미확인]**: 구독 한도 수치·소진 시 CLI 동작, stream-json 실제 형식, 도구 0개·개인 메모리 격리, 약관 허용 범위, 일부 출처 이용 조건, 분류 정확도. 예시 출력은 기대값.
- **못 반영한 보고/문서**: frontend T-6(API 연결), qa T-3(시나리오 문서 `qa/api-scenarios.md`는 아직 없고 `qa/api-contract.mjs`·서버 스크립트만 있음), backend T-6(의존성·래퍼 정리, 보고 없음). 구현 보고(뉴스 수집·LLM 프록시·화면 연결)는 task 자체가 없다. 사용자 결정 7개(LLM 사용 범위, 실제 호출 시험 허용, 한도 숫자, 약관, 규칙 단일 원본, 면책 문구, 뉴스 이관)는 명세 7절에 열린 질문으로 남김.
- 확인하지 못한 점: security가 요청한 "agent-llm 설계에 반영할 8개"가 반영됐는지(agent-llm 18:00 보고는 security 문서 언급 없음, security는 16:10 시점에 prompts·api-proposal을 못 읽었다고 적음). 파일 수정 시각은 15:40~15:44이고 보고 제목 시각은 15:55~18:00이라 선후가 맞지 않아 파일은 읽은 내용 기준으로만 인용함. 문서를 코드와 대조하거나 서버를 실행하지는 않았다.
- master에게 요청 / 결정 필요:
  1. **백로그 등록 요청(frontend)**: 뉴스 수집(NEWS-)·LLM 프록시·채팅 연결 항목이 PRJ-1~11에 없다. 번호·담당은 master 결정, 앱 반영은 frontend. 연결 후보: PRJ-8(프롬프트 설계, todo)은 agent-llm 산출물과 일부 겹침.
  2. 두 명세의 7절 열린 질문 중 사용자 결정이 필요한 것(LLM 사용 범위·실제 호출 시험·약관·SBS 등 이용 조건 안내)을 사용자에게 전달해줘.
  3. 설계 → 구현 task(backend 뉴스 수집기, backend LLM 프록시, frontend 연결)가 아직 없다. 구현 시작 시 알려주면 명세의 상태·수용 기준 판정 칸을 갱신한다.

## [2026-12-06 19:00] 문서 최신화 2차 + 로드맵 갱신  (task: T-3)
- 상태: 완료 (있는 보고까지 반영, 일부 작업은 보고 대기)
- 한 줄 요약: qa T-2, designer T-2, security T-2, data-news T-2, frontend T-4·T-5, backend T-5를 반영했고 로드맵을 "API 연결 → 뉴스 수집 → LLM 채팅(헤드리스)"로 다시 짰다. 역할 표에 agent-llm 추가.
- 바꾼/만든 파일: `docs/CHANGELOG.md`, `docs/requirements.md`, `docs/roadmap.md`, `team/reports/docs-pm.md`. 다른 파일 수정 없음.
- 갱신 범위:
  - CHANGELOG: "T-3 반영분" 신설(security T-2, designer T-2, qa T-2, data-news T-2, frontend T-4, backend T-5, frontend T-5), 진행 중 작업 5건 목록, 어긋남 정리 갱신, 미반영 목록 교체.
  - requirements: 전면 재작성. 1-1절(서버·화면·뉴스·LLM 요구사항 표)·1-2절(헤드리스 방침·한계)·PRJ-10 근거 요약·security 열린 항목 신설, 불일치 목록 갱신.
  - roadmap: 전면 재작성. 새 3단계 표(설계·backend·frontend·검증 칸), 헤드리스 방침·한계, 확정 정책 표(가입 202, heater 보류, 최소 폭 안내만, 낮음 8개 미반영), 남은 일, 의존 그림, **역할 표(agent-llm 포함)**, 사용자 결정 대기, 확인 안 된 것.
- 정리 결과:
  - qa T-1 #7 "실패" vs frontend "고침": qa T-2가 상세 패널 빈 제목 거부를 통과로 확인해 **해소**. `role=dialog` → `complementary`도 qa T-2에서 확인됨.
  - security 4/5 vs 5/5: security T-2가 다루지 않아 **표 기준 5/5 유지, 미확정 표기도 유지**.
  - backend: 최신은 **12/12**(T-4 7/7 → T-5 신규 5개 추가). 가입 API가 항상 202로 바뀐 것과 이유·대가를 문서에 적음.
  - 보고 제목의 시각이 역할마다 어긋남(예: security 점검 15:26~15:35 vs backend 18:00). 선후는 task·내용으로 판단했고 문서에 주석으로 적음.
- 사실로만 적고 주의한 점:
  - 헤드리스 `claude -p` 옵션은 지시문에 적힌 내용이고 docs-pm은 직접 확인하지 않음. 스트리밍 형식·한도 초과 동작은 확인 안 됨으로 표기.
  - heater 보류는 T-3 지시문의 결정만 근거. 보류 이유 보고는 없음.
  - `webui/agent/`, `webui/qa/`, `webui/design-notes/`, `research/news-pipeline.md`는 작성 시점에 없어서 "작성 예정"으로 적음. `research/weight-evidence.md`만 존재 확인.
- **반영하지 못한 보고 (진행 중, 보고 없음)**: frontend T-6(API 연결), qa T-3(검증 시나리오), data-news T-3(뉴스 수집 설계), designer T-3(상태 화면 설계), agent-llm T-1(`reports/agent-llm.md` 자체가 없음). 영구 공백: QA #1~#5 개별 내용, 앱 초기 구축 이력. 재확인 없음: frontend T-5 색 변경에 대한 designer·qa 재검토.
- 검증 방법과 직접 확인한 것: reports 6개와 tasks 8개를 읽고 옮겼다. 폴더 존재는 `ls`로 확인(agent·qa·design-notes 없음, research/weight-evidence.md 있음). 코드·서버 실행 없음, `index.html`은 이번에 다시 읽지 않아 백로그 현재 문구는 frontend T-4 보고 기준.
- master에게 요청 / 결정 필요:
  1. 위 5개 보고가 올라오면 T-4로 반영하라고 지시해줘. 특히 data-news T-3·agent-llm T-1이 오면 로드맵의 2·3단계 칸을 채울 수 있다.
  2. security가 4/5 vs 5/5 정정을 하지 않았다. 문서는 표 기준으로 두었으니 맞는지 확인 바람.
  3. 앱 잔여 불일치 3건(`KmaResearchCard` 문구, PRJ-11 제목, PRJ-10 상태 todo→doing)은 수정 task가 없다(frontend 보고가 지적).
  4. 개별 작업 일정이 있으면 알려줘야 roadmap에 날짜를 쓴다(현재 확인된 날짜는 12/02–12/16 스프린트와 설계 리뷰 12/16뿐).

## [2026-12-06 18:00] 문서 최신화 (QA·designer·frontend·backend 반영)  (task: T-2)
- 상태: 일부 완료 (있는 보고까지 반영, 일부 보고는 아직 없음)
- 한 줄 요약: qa T-1·designer T-1·frontend T-2·T-3·backend T-1~T-4를 세 문서에 반영했고, 어긋났던 보고 2건은 최신 보고 기준으로 정리했다. 미도착 보고 5건은 아래 목록.
- 바꾼/만든 파일: `docs/CHANGELOG.md`, `docs/requirements.md`, `docs/roadmap.md`, `team/reports/docs-pm.md`. 다른 파일 수정 없음.
- 갱신 범위:
  - CHANGELOG: "T-2 반영분" 신설(보고 제목의 시각순 10개 항목: backend 15:30 Node 초안, frontend 15:30 최소 폭 안내, designer 16:00, backend 16:10 Spring 전환, 16:40 빌드 막힘, frontend 17:00, backend 17:10), "이전 보고 간 어긋남 정리" 4건, "아직 반영하지 못한 보고" 목록.
  - requirements: 1-1절 신설(API 서버·화면 연결·LLM 프록시·최소 폭 안내·반응형), REQ-005/006/007 구현 상태 갱신, 완료·열린 항목에 qa/designer/frontend 결과 반영, 불일치 목록에 8·9번 추가(1·2번은 frontend T-4 대기로 표기).
  - roadmap: 남은 일 표에 qa·designer·security·data-news·frontend T-4 대기 행과 화면↔API 연결 행 추가, Backend 상태를 "생성됨, Spring 7/7 통과"로, 의존 관계 그림의 Backend를 현재/확장으로 분리, 일정은 "미정" 유지.
- 어긋난 보고 정리 방식:
  1. security "5개 중 4개 반영" vs 표 5개: **표 기준 5/5**로 정리. 표에 줄 번호 근거가 있고 frontend 보고와 일치하며, "1개 미반영"을 뒷받침하는 근거가 없음. security 보고 원문은 그대로라 security T-2 보고로 확정 필요.
  2. frontend #7 "고침" vs qa "경로 남음": 서로 다른 경로(백로그 추가 / 상세 패널)를 말한 것으로 정리. frontend T-3(17:00)가 상세 패널도 고쳤다고 보고(Edge 확인). qa가 그 뒤 재확인 전이라 "고침(frontend 확인), qa 재검증 대기"로 적음.
  3. 추가: qa T-1의 "dialog role 통과"는 17:00에 `complementary`로 바뀌기 전 기준. 문서에 명시.
  4. 추가: 800px 이하 붕괴는 레이아웃 수정이 아니라 <1100px 안내로 대응됨. 문서에 명시.
- Backend 사실: 지시문은 "7개 중 3개 실패 후 수정 중"이었으나 최신 보고(17:10)는 실패 3건이 테스트 쪽 UTF-8 읽기 오류였고(서버 코드 수정 없음, 단언 약화 없음) 7/7 통과, bootRun+curl 확인까지 끝난 상태라 그대로 적음. 못 한 것(재시작 후 세션 유지, 화면 연동, 부하, PATCH 한글 curl)도 적음.
- **반영하지 못한 보고 (작성 시점에 없음)**:
  1. qa T-2 (frontend T-2·T-3 재검증)
  2. designer T-2 (반영분 재검토, 낮음 8개)
  3. security T-2 (index.html 변경분 + Spring 서버 점검). 최신 security 보고는 15:00 T-1
  4. data-news T-2 (PRJ-10 근거 보강). 최신은 16:00 T-1
  5. frontend T-4 (백로그·프로젝트 정보 갱신)
  - 영구 공백: QA #1~#5 개별 내용(채팅으로만 보고됨), 앱 초기 구축 이력.
- 검증 방법과 직접 확인한 것: reports 7개 전체와 tasks 6개를 읽고 문서에 옮겼다. 코드·서버는 실행하지 않았고 보고 내용을 신뢰해 적었다(각 항목에 보고 출처·시각 표기). 보고 제목의 시각과 파일 수정 시각은 대조하지 않았다. index.html은 이번에 다시 읽지 않아 backlog 현재 문구는 frontend T-4 보고 전까지 미확인.
- master에게 요청 / 결정 필요:
  1. 위 5개 보고가 올라오면 알려줘(T-3로 반영). 특히 security T-2가 "5/5" 정리를 확정해야 함.
  2. 개별 작업 일정이 있으면 알려줘야 roadmap에 날짜를 쓸 수 있다(현재 확인된 날짜는 스프린트 12/02–12/16과 설계 리뷰 12/16뿐).
  3. 백로그 문구 수정(이전 요청 6건)은 frontend T-4로 넘어간 것으로 보고, 이번에는 새 요청 없음.

## [2026-12-06 17:00] 변경 이력·요구사항·로드맵 문서화  (task: T-1)
- 상태: 완료
- 한 줄 요약: `docs/`에 CHANGELOG·requirements·roadmap 3개를 만들었다. 근거는 팀 보고·research·index.html 읽기뿐이고, 일정 날짜는 확인된 것(스프린트 12/02–12/16, 설계 리뷰 12/16)만 적었다.
- 바꾼/만든 파일: `docs/CHANGELOG.md`, `docs/requirements.md`, `docs/roadmap.md`, `team/reports/docs-pm.md`(이 파일). 다른 파일 수정 없음.
- 결과:
  - CHANGELOG: 보고 기준 변경 이력. 시각이 있는 항목(14:55~16:00)은 시각순, 앞쪽 3건은 시각 미상으로 표시.
  - requirements: 앱 REQ-001~007과 PRJ-1~11을 완료/진행/미착수로 구분. 6절에 문서 간 불일치 7건 정리.
  - roadmap: 남은 일, 의존 관계(Backend → API 프록시 → Agent/LLM, 특보 연동은 PRJ-11 선행 등), 결정 대기, 확인 안 된 것.
  - qa 보고는 작성 도중 도착해 3개 문서에 반영함(재검증 통과/실패, 800px 결함). 못 한 것: designer 보고는 아직 없어 반영 못 함. QA #1~#5 개별 내용은 어떤 보고에도 없어 적지 못함. 앱 초기 구축 이력도 보고에 없음.
- 검증 방법과 직접 확인한 것: `team/README.md`, `status.md`, tasks 전부, reports 3개, research 2개, index.html 1~210행(CAMP, CAMP_ISSUES, 스토어)을 읽었다. 코드를 실행하지 않았고 git 이력·기타 index.html 구간은 대조하지 않았다. 구현 상태 칸은 보고에 적힌 내용을 옮긴 것이다.
- master에게 요청 / 결정 필요:
  1. **백로그(CAMP_ISSUES·CAMP) 수정 요청** (index.html은 내가 못 고침):
     - PRJ-4 설명의 "특보 조회서비스 한도와 응답 형식은 미확인" → "한도 1만·자동승인·응답 필드·오류코드 확인, 한도 단위(일/월)만 미확인"으로 갱신
     - PRJ-11 설명을 "한도 단위는 사용자 활용신청 후 확인, 구역코드 이름 매칭표 필요"로 갱신
     - PRJ-10 설명에 "사고 사례 9건 대조 완료, 대조군·가중치 근거 부족(7개)"과 보강 방향 반영
     - PRJ-5(todo)와 REQ-007(확정)·docs 목록 "면책·출처 표기 정책"의 불일치 정리
     - `CAMP.activity`에 v0.2 반영, QA 수정 등 추가(현재 3건에서 멈춤), `CAMP.background`의 "청도 캠핑카 고립"은 data-news가 기사를 못 찾음 → 출처 확인 필요
     - PRJ-9 설명이 비어 있음
  2. security 보고 요약("5개 중 4개 반영, 1개 미반영")과 표(5개 모두 반영됨)가 어긋남. 확인 바람.
  3. frontend 15:00 보고는 #7을 "고침"으로 적었으나 qa는 상세 패널 제목 비우기 경로가 남았다고 확인(문서에 양쪽 기록). QA #1~#5 내용과 designer 보고가 들어오면 CHANGELOG·requirements에 반영하라는 task를 주면 갱신하겠다.
  4. 개별 작업 일정·담당(역할 세션 기준)이 있으면 알려줘야 roadmap에 날짜를 쓸 수 있다.
