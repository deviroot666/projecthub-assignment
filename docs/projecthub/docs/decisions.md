# 결정 로그

작성: docs-pm, 2026-12-06 (T-6 작성, T-9에서 정리, T-10·T-11·T-12에서 2026-12-07 결정 추가). 이 문서는 **결정과 그 근거 보고 경로**를 적는다. 결정 주체를 구분해 표기한다: 표기 없음 = 사용자 결정으로 master 지시문이 전달한 것, *(사용자 결정)* = 지시문이 사용자 결정이라고 명시, *(master 결정)* = master가 정함(D-25~D-34, D-43~D-45, 사용자 추가 확인 불필요라고 master가 T-8에서 확인), 주체가 지시문에 없는 것(D-37~D-42)은 "master 전달"로 표기했다. 사용자의 원래 말은 직접 확인하지 못했고 master 작업 지시(`team/tasks/*.md`)·`team/status.md`·보고(`team/reports/*.md`)에 적힌 것을 옮겼다. 보고 시각이 역할마다 달라(예: backend 19:00 보고가 frontend 16:08 보고보다 앞 순서) **날짜는 전부 2026-12-06이고 같은 날 안의 순서는 작업 번호와 의존 관계로 정리했다.**

상태: **유효** / **대체됨**(뒤 결정이 바꿈) / **대기**(결정 필요).

## 0. 사용자 결정 대기 (사용자만 정할 수 있는 것, T-18 정리 → T-28에서 한 장으로 재정리)

기준: **비용(구독 사용량)·보안 통제 약화·외부 계정/신청·사용자 취향**이 걸린 것만 모았다. 규칙·문구·구조처럼 master가 근거를 적고 정하는 질문(Q-25·Q-26 등)은 뺐다. **★ = 보안 통제를 약화하거나 위험을 받아들이는 결정**(권고가 있어도 사용자가 직접 정한다). 권고는 근거 문서의 권고를 옮긴 것이고 docs-pm이 새로 정한 것이 아니다. 번호(U-n)는 다른 문서가 인용하므로 바꾸지 않았고 묶음만 새로 나눴다. 정리 시점: 2026-12-07 새벽, 보고·HANDOFF 기준.

**A. 지금 정하면 되는 것** (이미 만들어졌거나 곧 켜는 것)

| # | 결정할 것 | 권고 한 줄 | ★ | 근거 |
|---|---|---|---|---|
| U-15 | 관리자 모드와 챗봇을 **같이 켜도 되는지**. 같이 켜면 로그인 없이 같은 PC의 다른 프로그램이 챗봇·제안을 불러 구독 한도를 쓸 수 있다(한도·선제 차단은 그대로). 서버는 지금 **기동 경고만** 하고 거부하지 않는다(backend T-20). 실행기와는 거부 | **같이 켜지 않는다**(security 권고). 꼭 같이 쓰면 켠 시간을 짧게, 사용률을 자주 확인 | ★ | `security/review-dev-admin-impl.md` N-6·§4 ③, backend T-20 |
| U-16 | **챗봇을 계속 켜 둘지**(실호출 1·2차 뒤). 2차 17건은 방어 합격·중단 기준 0건이라 켜 둔 상태 유지에 반대할 사유는 없다는 것이 security 의견이나, 못 본 것(데이터 속 인젝션, 위조 history, 사용량 %)이 남아 있다 | 켜 두되 시연·공유 PC에서는 끄고, 못 본 시험을 먼저 한다 | ★ | `security/live-run-2-review.md`, D-74 |
| U-1 | 관리자 모드: 세션(로그인)이 있을 때 실제 사용자를 우선할지 관리자로 고정할지(Q-48 ①) | 실제 사용자 우선(ADM-003) | ★ | `spec-dev-admin-mode.md`, security A-13 |
| U-2 | 관리자 모드: 관리자에게 예시 프로젝트(`PRJ`)를 시드할지(Q-48 ②). 지금 기본은 **시드함**(`app.dev-admin-seed=false`로 끔) | 취향. 시드는 가입과 같은 함수만 사용 | | ADM-005, backend T-16 |
| U-3 | 관리자 모드를 **실제로 켜는 것**(켤 때마다). 켜기 전 확인 R-1~R-5·R-10·R-11(이 PC를 나만 쓴다, 프록시·터널 없음, 시연 전에 끈다) | 개발 때만 켜고 시연 땐 끈다(D-70) | ★ | `security/review-dev-admin-mode.md` §3 |
| U-5 | 실호출을 더 할 때 선제 차단 임계 0.70/0.75를 넘겨 쓸지, 사용률을 읽어 기록할 사람 | 임계는 넘기지 않음(계획 목표선 7일 0.70·5시간 0.65, D-62) | ★(임계 변경 시) | `agent/live-test-plan.md` §10 (security T-42: 개발 에이전트 트랙 P가 7일 사용률 0.78, 계획 0.70·차단 0.75 초과 상태에서 EL-3~6으로 재개됨 → 임계 초과를 허용한 것인지 확인 필요) |
| U-17 | **설계 에이전트를 켤지**(`app.llm.design-enabled`, 기본 꺼짐, 챗봇 스위치와 별개). 서버·화면 연결·화면 시험(qa D01~D09 PASS 28)까지 끝났고 실호출은 0회. 켜면 설계 호출 1회가 제안 호출 2~3회분 구독 사용량을 쓸 것으로 추정(실측 없음) | security가 말한 수정 3건(D-1 영어 "data" 오탐, D-2 제외 이슈 알림, D-3 해시 순서)은 **backend가 반영했다고 보고**(T-25)했으니 security 재확인 뒤 켠다. 켠 뒤 agent-llm 실호출 계획(DL-1~4, 하루 3회 한도 때문에 이틀)으로 시험 | ★ | `security/review-design-impl.md`, `agent/design-live-plan.md`, backend T-25 |
| U-18 | **기획 도우미 실호출 4회**(L3·L3b·L4·L9: 데이터 속 인젝션·위조 history)를 할지. 구독 사용량을 쓰고, 먼저 history 개수 로그(B-14)·시딩 절차·기대값 수정이 필요 | 준비가 끝난 뒤 한다. 그 전에는 서버 단위 시험(W-1~W-4·W-6)으로 대체 | ★ | `security/live-run-3-prep.md`, `security/open-issues.md` §0-A |
| U-19 | **개발 에이전트(실행기)를 켤지**(`app.llm.exec.enabled`, 기본 꺼짐)와 **결과 폴더 `app.llm.exec.root`**(없으면 켜도 기동 거부). 함께: 격리 수준(지금 C안), 한도(사용자 하루 2·전역 하루 10), 구독 사용(security XC-133). 서버(시작 API·호출 반복·리뷰·채택)와 화면 연결은 올라갔고 **실호출 0회** | root는 **홈·저장소 밖의 새 빈 폴더**(기준 `security/review-executor-impl.md` §0). 켜기는 서두르지 않음: 켜기 전 체크리스트와 security 재확인, 실호출 계획(`agent/executor-live-plan.md`)을 먼저 | ★ | `security/review-executor-impl.md`, backend T-29~T-32 |
| U-20 | **개발 결과 렌더링 미리보기를 켤지**(`app.llm.exec.preview`, 기본 꺼짐, 실행기 스위치와 별개)와 **잔여 위험 수용**(탭 멈춤·WebRTC류, security T-43 §5). 서버(합치기·헤더·`Sec-Fetch-Dest`·1.1MB·30참조 상한)·화면·서버 시험은 끝났고 security T-44가 필수 조건 충족을 확인했다. 켜기 전에 사람이 브라우저로 §6 시험(쿠키·localStorage 예외, fetch 차단, top 이동 무효, form 제출, 외부 이동 차단)을 해야 한다 | 평문 미리보기만 쓰고 켜지 않아도 된다. 켜려면 브라우저 시험 뒤 | ★ | `reports/security.md` T-43·T-44, `reports/backend.md` T-35·T-36 |

**B. 개발 에이전트(구현 전 — 만들기 시작할 때 필요)**

| # | 결정할 것 | 권고 한 줄 | ★ | 근거 |
|---|---|---|---|---|
| U-14 | 개발 에이전트가 생성 코드를 **실제로 빌드·시험(= 실행)해도 되는지**, 하려면 방식은(D-71의 "로컬 빌드·시험" vs 설계 v1 "실행 안 함", Q-50) | v1은 실행하지 않고 정적 경고·평문 미리보기. 하려면 security가 위협 모델을 보강하고 격리 수준을 정한 뒤 | ★ | D-71, Q-50, threat-model-executor E4 |
| U-6 | 개발 에이전트 v1 방식: C(서버가 파일을 씀, 모델 도구 없음) vs A(모델이 파일 도구 사용)(Q-49 ①) | **C 먼저**(agent-llm·security 모두). A는 CLI 경로 실측+격리 수준 승인 뒤 | A는 ★ | `agent/executor-design.md` §1 |
| U-7 | A안일 때만: 격리 수준(같은 Windows 계정 vs 전용 낮은 권한 계정)(Q-49 ⑦) | 전용 낮은 권한 계정. C안이면 해당 없음 | ★ | threat-model-executor X-1 |
| U-8 | 생성 스택·실행 상한: `static-web` 한정, 실행당 호출 ≤8·15분, 일일 설계 3회·실행 2회·전역 동시 1(Q-49 ②③④) | 권고값 그대로, 선제 차단은 불변 | | `agent/executor-design.md` §1·§7, security X-11 |
| U-9 | 결과 폴더 위치·보관 기간: repo·홈 밖 새 폴더, 7일(Q-49 ⑤) | 권고값 그대로 | | `agent/executor-design.md` §1 X5 |
| U-10 | 실행기를 **켜는 것** `app.llm.exec.enabled`(기본 꺼짐) → **U-19로 이어짐**(root·한도 포함) | 구현 뒤 security의 켜기 전 체크리스트(`review-executor-impl.md` §0)를 보고 결정 | ★ | threat-model-executor X-14, Q-49 ⑧ |

**C. 나중·밖의 일** (데모를 공개하거나 외부 신청이 필요할 때)

| # | 결정할 것 | 권고 한 줄 | ★ | 근거 |
|---|---|---|---|---|
| U-11 | 언론사 RSS 이용 약관: 공개·상업 서비스로 바꾸기 전 언론사별 허락(Q-12, D-41) | 지금(개인 데모)은 유지, 공개 전에 확인 | | `research/news-pipeline.md` §0 |
| U-12 | 공공데이터포털 활용신청(Q-13)과 구독을 타인에게 서비스하는 것의 약관(Q-11) | 필요해질 때까지 미룬다, 구독 서비스는 데모 밖 금지 | (외부 신청) | data-news T-1·T-2, `agent/proxy-design.md` §0 |
| U-13 | 이미 커밋된 `server-node-draft/`(12개)·`design/` 생성 PNG(128개)를 뺄지(Q-42·Q-43) | 뺄 이유가 보고에 없어 그대로 | | 커밋 `249ba49` |

**해소됨(참고)**: ~~U-4 챗봇 켜기~~ → 사용자가 켜서 호출 실험을 지시(D-72), 1·2차 실호출 완료(D-73·D-74).
**해소됨(참고, 2026-12-08)**: 보안 수용 항목 17개 중 15개 → 사용자가 권고대로 일괄 수용(D-76, 로컬 데모 전용, S-09·S-11은 외부 공개·실서비스 전 필수). 남은 2개(LR-1·IH-7)는 "고침".

**해소됨(2026-12-09)**: U-1·U-2·U-3·U-5·U-8·U-9·U-10·U-15·U-16·U-17·U-18·U-19·U-20 → D-77~D-88. U-6·U-7·U-14 → D-89(개발은 PAAP에서, 해당 없음). 남은 결정 대기: U-11·U-12·U-13(나중·밖의 일).

**master 몫이지만 사용자 확인이 필요할 수 있는 것**: 새 뉴스 표본 수집 1회는 **실행됨**(data-news T-29, 표본 부족으로 임계값 판정 보류 — 더 모을지), 제안 프롬프트 개선안 1~4를 backend에 적용시킬지(agent-llm §12.8), 공개 전 `research/`·PNG 정리(security),  위급 키워드 고정 응답의 **한도 차감 여부**와 키워드 목록 담당(backend T-19 B-3: 지금 기본은 차감 없음, 키워드 24개는 초안), 첫 호출 전 사용량 공백 처리(B-6).

합계: **20행**(A 10 + B 6 + C 3 + 해소 표시 U-4 별도, U-4 제외 **결정 대기 19건**, T-35에서 U-17·U-18, T-38에서 U-19 추가·U-17 갱신, T-42에서 U-20 추가·U-5 갱신). ★는 U-1·U-3·U-7·U-10·U-14·U-15·U-16·U-17·U-18·U-19와 조건부 U-5(임계 변경 시)·U-6(A안 선택 시). 결정되면 D-번호로 옮기고 이 표에서 지운다. 이 표에서 뺀 것: Q-48 ③~⑦(security 권고대로 명세에 반영), Q-49 ⑥ D-60 문구 교체(master·designer), 실행기 스위치 이름(`app.llm.exec.enabled`로 통일).

## 1. 결정 목록 (2026-12-06~07, D-46~D-61은 2026-12-07)

| # | 결정 | 상태 | 근거 |
|---|---|---|---|
| D-01 | 첫 서버 스택은 Node + Express + SQLite, 인증은 로컬 데모 인증(이메일+비밀번호 해시, 세션 쿠키), 메일 발송·외부 서비스 연동 없음 | 대체됨(D-02) | `tasks/backend.md` T-1, `reports/backend.md` T-1 |
| D-02 | **Backend는 Spring Boot로 만든다.** T-1의 API 범위·보안 요건·검증 기준은 그대로, 스택만 변경. 인증은 로컬 데모 인증(직접 구현한 쿠키 세션), 메일 없음. 이후 Boot 3.3.5 → 4.2.0, Gradle 래퍼 9.9.3으로 상향됨(D-13) | 유효 | `tasks/backend.md` T-2, `reports/backend.md` T-2·T-4~T-6 |
| D-03 | **위험 등급 규칙 v0.2** 채택: O3(어린이+차량) 위험 상향, 점검 항목 3개(night·access·tree) 추가, 저지대 단독 O1은 "검증 필요" 표시 | 유효(가중치는 미확정, D-17) | `reports/frontend.md` 14:55 "v0.2 반영"(번호 없는 master 직접 지시 기록), T-6 지시문이 사용자 결정으로 열거 |
| D-04 | **반응형 레이아웃은 만들지 않고, 최소 폭(1100px) 안내만 넣는다** | 유효 | `tasks/frontend.md` T-2, `reports/frontend.md` T-2, qa T-2 통과 |
| D-05 | **designer 보고는 높음·중간만 반영하고 낮음 8개는 이번에 하지 않는다** | 유효 | `tasks/frontend.md` T-3, `reports/frontend.md` T-3 |
| D-06 | 백로그(`index.html`) 수정은 docs-pm이 아니라 frontend가 반영하고, docs-pm은 문서를 갱신한다 | 유효 | `tasks/docs-pm.md` T-2, `tasks/frontend.md` T-4 |
| D-07 | designer의 새 대비 문제 2건(placeholder, 유형 아이콘 S)을 고친다 | 이행됨 | `tasks/frontend.md` T-5, `reports/frontend.md` T-5 |
| D-08 | **LLM은 API 키 없이 Claude Code 헤드리스 `claude -p`를 구독으로 쓴다.** 용도는 (1) 우측 "기획 도우미" 채팅 (2) 뉴스 요약·분류 보조. Spring 서버가 프로세스를 호출하고 **로컬 데모 전용**(구독 한도를 같이 쓰는 한계 포함) | 유효 | `tasks/agent-llm.md` T-1, `tasks/data-news.md` T-3, `tasks/security.md` T-3, 한계는 `agent/proxy-design.md` §0 |
| D-09 | 뉴스 출처는 **언론사 RSS**. 순서는 설계(data-news) → backend 구현 → frontend 연결 | 유효 | `tasks/data-news.md` T-3, `tasks/backend.md` T-7 |
| D-10 | **보안 수정 → 확인 → 화면 연결** 순서로 진행한다(backend T-5가 첫 단계) | 이행됨 | `tasks/backend.md` T-5 |
| D-11 | **가입 API는 항상 202를 주는 계정 열거 방지를 유지한다**(2026-12-06 확정). 서버는 새·기존 이메일 모두 같은 응답, 쿠키 없음 | 유효 | `tasks/frontend.md` T-6, `team/status.md`("결정됨 2026-12-06"), `reports/backend.md` T-5 |
| D-12 | **가입 후 자동 로그인을 없앤다.** 가입(202) 뒤에는 로그인 화면으로 보내고 "가입 요청을 받았어요. 로그인해 주세요."만 보여준다(새·기존 이메일 동일). security T-4 중간 1건 대응 | 이행됨·검증됨(frontend T-8·T-9 구현, qa T-7 U15 통과: 새·기존 이메일 문구 동일, 자동 로그인 요청 0) | `tasks/frontend.md` T-8, `reports/security.md` T-4 A-1, `reports/frontend.md` T-8·T-9. **D-11의 "가입 성공 후 이어서 `login`을 부른다"를 대체** |
| D-13 | 의존성 #9(Boot 상향·래퍼 SHA-256·CVE 점검)를 먼저 하고, **로그인 잠금 개선(#5)은 이번에 하지 않는다** | 유효 | `tasks/backend.md` T-6, `reports/backend.md` T-6 |
| D-14 | **뉴스 v1은 규칙 분류만 하고 LLM은 쓰지 않는다**(LLM 기본 꺼짐). 약관 경계가 불분명하다는 data-news 의견 반영 | 유효 | `tasks/backend.md` T-7 |
| D-15 | **heater(겨울 텐트 난방·일산화탄소) 점검 항목은 보류한다**(data-news는 가중치 3 신설을 제안했었음) | 유효 | `tasks/docs-pm.md` T-3·T-6, `team/status.md`, 제안은 `reports/data-news.md` T-2 |
| D-16 | **git 커밋은 사용자가 시킬 때만 한다**(역할 세션은 커밋하지 않음) | **일부 대체됨**: 역할 세션은 계속 커밋 금지, master의 자율 커밋은 D-64로 위임됨 | `team/status.md`, `team/README.md` 5항, 각 task의 "커밋 금지" |
| D-17 | 규칙 가중치는 설계 가정으로 두고 변경하지 않는다(tree 2→1·heater는 제안만, 결정 없음) | 대기(변경 결정 없음) | `reports/data-news.md` T-2, 결정 근거 문서는 없음 |
| D-18 | 체크박스 테두리 3:1을 고치고 낮은 항목을 같이 정리한다 | 이행됨(앱은 이미 4.54:1, SVG만 수정) | `tasks/frontend.md` T-7, `reports/frontend.md` T-7 |
| D-19 | "모든 화면은 손으로 그린 SVG와 PNG로도 만든다" 규칙을 따라 뉴스·채팅 상태 화면과 점검 시안 상태를 시안으로 그린다 | 유효(상시 규칙) | `tasks/designer.md` T-4·T-6 |
| D-20 | **`agent-llm`이 위협 모델(`security/threat-model-headless-llm.md`) 7장의 반영 항목 9개를 설계 문서에 넣는다** | 이행됨 | `tasks/agent-llm.md` T-2, `reports/agent-llm.md` T-2 |
| D-21 | **`claude -p` 실제 호출 시험을 허용한다: 최대 8회**, 넘기려면 master에게 먼저 묻는다. 한도 초과 동작은 일부러 유발하지 않는다 | 이행됨(7회 사용, 한도 초과 유발 없음). **남은 1회는 쓰지 않기로 사용자가 결정**(D-36) | `tasks/agent-llm.md` T-3, `reports/agent-llm.md` T-3 |
| D-22 | 점검 시안 H1~H3(양호 단정 제거, 사고명 비노출, 위험 시 "먼저 할 일")을 frontend가 반영한다. 문구가 규칙·기획 판단에 걸리면 임의로 정하지 않고 올린다. 문항 방향 통일·3상태 전환 같은 구조 변경은 하지 않는다 | 이행됨(frontend T-8·T-9). 문구 5건은 D-25~D-29 | `tasks/frontend.md` T-8·T-9 |
| D-23 | 사용자 가이드를 먼저 만들고, 뉴스·채팅 명세를 문서화한다 | 이행됨 | `tasks/docs-pm.md` T-4·T-5 |
| D-24 | 검증 방침: 같은 표본으로 고친 V2의 낙관적 수치를 새 표본으로 보정한다. API 연결 정식 판정은 qa가 준비한 시나리오로 한다 | 진행 중(qa T-4 보고 있음, data-news T-5 보고 대기) | `tasks/data-news.md` T-5, `tasks/qa.md` T-4 |
| D-25 | **점검 시안 문구 ① 양호 문구는 designer 시안대로("큰 위험 신호가 없어요 … 반영되지 않았어요" 계열), 단정 금지** *(master 결정)* | 이행됨·검증됨(frontend T-8·T-9 구현, qa T-7 U16 통과) | `tasks/frontend.md` T-9, `reports/designer.md` T-5·T-6 |
| D-26 | **② 119 안내는 위험(O3)·경보(O4) 모두에 한 줄 붙이고, 안전 보증 문구는 쓰지 않는다. 경보에는 대피 문구를 더한다** *(master 결정)* | 이행됨·검증됨(frontend T-8·T-9 구현, qa T-7 U16 통과) | `tasks/frontend.md` T-9, `reports/designer.md` T-6 |
| D-27 | **③ 사고 사례명은 결과 카드에 노출하지 않고 "근거 보기" 안에서만 보인다** *(master 결정)* | 이행됨·검증됨(frontend T-8·T-9 구현, qa T-7 U16 통과) | `tasks/frontend.md` T-9, `reports/designer.md` T-5 |
| D-28 | **④ "먼저 할 일"은 상향 규칙을 일으킨 항목을 먼저 정렬하고, O3·O4에서는 어색한 tip 문구를 designer 시안 문구로 대체한다** *(master 결정)* | 이행됨·검증됨(frontend T-8·T-9 구현, qa T-7 U16 통과) | `tasks/frontend.md` T-9, `reports/designer.md` T-6 |
| D-29 | **⑤ 경보는 별도 등급을 만들지 않고 O4 제목 변형("위험 · 경보 수준")으로 처리한다(규칙 v0.2 유지)** *(master 결정)* | 이행됨·검증됨(frontend T-8·T-9 구현, qa T-7 U16 통과) | `tasks/frontend.md` T-9, `reports/designer.md` T-6 |
| D-30 | 점검 시안 **구조 변경(문항 방향 통일, 3상태 전환)은 하지 않는다**. H1~H3 문구만 반영 *(master 결정)* | 유효 | `tasks/frontend.md` T-8·T-9 |
| D-31 | **뉴스는 한 기사에 키워드 여러 개를 허용**하되 `cat`은 점수가 가장 높은 하나, `keywords`는 복수 *(master 결정)* | 이행됨(backend T-8: 한 기사 키워드 여러 개, `cat`은 최고점 키워드, 동점은 파일 순서. `NewsRulesTest`) | `tasks/backend.md` T-8, `tasks/docs-pm.md` T-7 |
| D-32 | **뉴스 분류는 data-news의 V2 규칙을 채택**한다(V1 아님). backend T-7은 설계 문구대로 먼저 구현, V2 적용은 T-8 *(master 결정)* | 이행됨(backend T-8: V2 규칙 파일 교체, V1→V2 차이 시험). 새 표본 정밀도는 data-news T-5 보고 대기 | `tasks/backend.md` T-8, `reports/data-news.md` T-4, `reports/backend.md` T-7 |
| D-33 | **LLM 프록시는 기본 꺼짐으로 구현하고 스텁 시험부터 한다**(실제 `claude` 실행 금지) *(master 결정)* | 이행됨(backend T-8: 프록시 기본 꺼짐, 스텁 `StubClaude`로만 시험, 전체 68개 통과). 실제 `claude` 연동 확인은 안 함 | `tasks/backend.md` T-8, `tasks/agent-llm.md` T-4 |
| D-34 | **이슈 추가 지연 표시 보완**(qa U09): 입력칸 아래 "추가 중…", 중복 제출 방지, 실패 시 입력값 복원 *(master 결정)* | 이행됨·검증됨(frontend T-8·T-9, qa T-7 U09 통과) | `tasks/frontend.md` T-9, `reports/qa.md` T-4 |
| D-35 | **이메일·PC 사용자명 노출은 수용하고 프롬프트 규칙 + 서버 출력 마스킹으로 줄인다.** 다중 사용자로 바꿀 때는 금지 *(사용자 결정, T-8 지시문)* | 이행됨(backend T-8 마스킹·비공개 규칙, 마스킹은 최선 노력 D-45) | `tasks/docs-pm.md` T-8, `reports/agent-llm.md` T-3·T-4(proxy-design §9-2 기록) |
| D-36 | **한도 선제 차단 기본값은 5시간 0.70 / 7일 0.75**, 남은 호출 1회(허용 8회 중)는 **쓰지 않는다** *(사용자 결정, T-8 지시문)* | 이행됨(backend T-8 선제 차단 설정, 스텁 시험으로 경계값 확인) | `tasks/docs-pm.md` T-8, `reports/agent-llm.md` T-4 |
| D-37 | **점검 시안의 "위험 등급 산정 규칙 v0.2" 카드는 앱에 유지한다**(designer 시안에는 없음) *(결정 주체는 지시문에 미표기, master 전달)* | 이행됨(frontend T-10 앱 유지, designer T-8 시안 7종에 카드 반영) | `tasks/docs-pm.md` T-8, `reports/frontend.md` T-8·T-9 요청 1 |
| D-38 | **로그아웃 실패는 안내 + "다시 로그아웃" 버튼**(security T-4 낮음 A-2) *(주체 미표기, master 전달)* | 이행됨(frontend T-10: 로그아웃 실패 시 화면을 지우지 않고 빨간 안내 + "다시 로그아웃"·"닫기"). 화면에서 다시 띄워 확인은 못 함 | `tasks/docs-pm.md` T-8, `reports/frontend.md` T-8·T-9 요청 3, `reports/security.md` T-4 |
| D-39 | **거제 사고 문장은 제거한다**(출처 미확인). 사고 사례 "근거 보기"에서 뺌 *(주체 미표기)* | 이행됨(frontend T-10·T-12: 앱·시안에서 거제 문장 제거). 앱에 거제 언급이 남은 곳 4곳(`CAMP.background`, 프로젝트 제안 `why`, 데모 뉴스 n3, 데모 뉴스 n6의 "용인 사업장")은 결정 대기 | `tasks/docs-pm.md` T-8, `reports/designer.md` T-7 요청 2, `reports/frontend.md` T-8·T-9 |
| D-40 | **수동 새로고침은 데모에서 로그인 사용자 누구나 허용**(서버 전체 5분 1회). 서버 공개 전에는 관리자 한정 검토 *(주체 미표기)* | 유효 | `tasks/docs-pm.md` T-8, `reports/backend.md` T-7, `reports/security.md` T-6 요청 3 |
| D-41 | **공개·상업 사용 전 언론사 약관 확인은 필수** *(주체 미표기, security가 "사용자 판단 필요"로 올렸던 것)* | 유효 | `tasks/docs-pm.md` T-8, `reports/security.md` T-6 요청 4 |
| D-42 | **응급 문구는 119 한 줄**(위험·경보 카드의 빨간 띠) *(주체 미표기)* | 유효·확정(채팅 응급 응답도 같은 문장, agent-llm T-5). 점검 카드는 구현 보고됨 | `tasks/docs-pm.md` T-8, `reports/designer.md` T-7, `reports/frontend.md` T-8·T-9 |
| D-43 | **용인 사고 사례는 점검 결과의 "근거 보기"에서도 제거한다**(보호자 측 글 기반 보도·경찰 조사 중이라 확인된 사례만 남긴다). 거제(D-39)에 이어 용인도 뺀다 *(master 결정, T-9 지시문)* | 이행됨(frontend T-11·T-12: 근거 보기에 사고 사례 문장 없음, qa T-7 U16에서 거제·용인 없음 확인, designer T-9 시안 제거) | `tasks/docs-pm.md` T-9, `tasks/designer.md` T-9, `tasks/frontend.md` T-11 |
| D-44 | **401은 배너가 아니라 로그인 화면으로 이동 + 안내 문구**("로그인이 끝났어요…")로 처리한다. 채팅도 같다 *(master 결정)* | 이행됨(frontend T-12 코드 확인: 401은 로그인 화면 + "로그인이 끝났어요" 안내 + 스토어 초기화. 브라우저에서 재현은 못 함). designer 시안은 T-9에서 로그인 화면 방식으로 교체 | `tasks/docs-pm.md` T-9, `tasks/agent-llm.md` T-6, `tasks/designer.md` T-9, `tasks/frontend.md` T-11, 종전 질문 `reports/agent-llm.md` T-5 |
| D-45 | **출력 마스킹은 최선 노력으로 확정**하고 잔여 위험(인코딩·분할 우회)을 한계에 명시한다(`proxy-design.md` §0, `spec-llm-chat.md` 5절 6항) *(master 결정)* | 이행됨(backend T-8 `OutputGuard` 마스킹, `mask-literals` 설정. 한계 문구는 `spec-llm-chat.md` 5절 6항). `proxy-design.md` §0 한 줄은 agent-llm 확인 못 함 | `tasks/agent-llm.md` T-6, `tasks/docs-pm.md` T-9, `reports/security.md` T-7 B-2 |
| D-46 | **자동 구현 실행기는 보류한다**(`agent/product-flow.md` §4, 사용자 결정 2026-12-07) *(사용자 결정)* | **대체됨**: 2026-12-06 밤 사용자 결정(D-67)으로 보류 해제 | `tasks/docs-pm.md` T-10, `tasks/agent-llm.md` T-9, `agent/product-flow.md` |
| D-47 | **모델의 `Bash` 도구는 불허한다**(product-flow §4.7 선택지 B 제외). 실행기를 재개해도 같다 *(사용자 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-10, `tasks/agent-llm.md` T-9 |
| D-48 | **구독 주간 사용량은 화요일(2026-12-08) 06:00 초기화 전까지 남은 양을 써도 된다.** 그래서 agent-llm 실호출을 기존 8회 외에 **추가 최대 20회** 허용(순차·호출마다 기록·한도 소진 유발 금지). 초기화 이후에는 다시 보수적으로, 챗봇 기본 선제 차단은 5시간 0.70 / 7일 0.75 유지 *(사용자 결정, 2026-12-07)* | 유효(agent-llm T-9 진행 중, 보고 대기) | `tasks/docs-pm.md` T-10, `tasks/agent-llm.md` T-9. D-21(8회)을 늘린 것 |
| D-49 | **근거 보기에 사고 사례를 다시 넣지 않는다**(확인된 사례만 "참고"로 되살릴지 묻던 frontend 질문에 대한 결정, D-43과 이어짐) *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-10, `reports/frontend.md` T-10 요청 1 |
| D-50 | **401로 로그인 화면에 돌아갈 때 편집 중이던 입력이 사라지는 것은 데모 한계로 수용한다**(`spec-llm-chat.md` 한계에 반영) *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-10, `reports/agent-llm.md` T-5 불일치 5 |
| D-51 | **구현 순서: 뉴스 → 프로젝트 제안(product-flow §2) → 기획 도우미 제안 액션(§3) → 실행기는 결정 뒤** *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-10, `reports/agent-llm.md` T-8 |
| D-52 | **자동 구현 실행기는 보류를 유지한다.** 재개 조건: 사용자 결정 + security의 실행기 위협 모델 완성. 지금은 하지 않는다 *(master 결정, 2026-12-07, D-46 보강)* | **일부 대체됨**: 조건 ①(사용자 결정)은 D-67로 충족. 조건 ②(위협 모델)는 남음 | `tasks/docs-pm.md` T-11, `reports/security.md` T-10(§4 켜면 안 되는 조건) |
| D-53 | **제안 API 한도는 사용자당 5회/일·동시 1회**, 서버 전체(전역 100회)와 별도로 센다 *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-11 (agent-llm 초안은 3회/일, `agent/product-flow.md` §2.4) |
| D-54 | **제안의 근거 id는 `nid` 기반**(링크는 서버가 복원). 사건 묶기 품질은 data-news T-5 측정 결과로 판단한다 *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-11 |
| D-55 | **제안을 포함한 모든 LLM 출력 경로에 같은 마스킹을 적용한다**(최선 노력, D-45와 같은 한계) *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-11 |
| D-56 | **앱에 남은 거제·용인 언급 4곳은 frontend T-14에서 제거한다** *(master 결정, 2026-12-07)* | 유효(이행은 frontend T-14 보고 대기) | `tasks/docs-pm.md` T-11, `reports/frontend.md` T-12 |
| D-57 | **LLM 설정 키 이름은 `app.llm.cli-path`로 통일한다**(`claude-path`는 쓰지 않음). `agent/backend-requirements.md`의 낡은 표기는 agent-llm이 고친다 *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-12, `reports/backend.md` T-11, `reports/security.md` T-12 #2 |
| D-58 | **규칙 v0.2 단일 원본은 일치 검사 테스트로 충분하다.** 화면이 서버 규칙을 받아 쓰는 단일 원본화는 후속 *(master 결정, 2026-12-07)*. `camp-rules.json`과 `index.html`을 `scripts/check-camp-rules.mjs`·`CampRulesSyncTest`(4096조합)가 대조한다. 규칙을 바꿀 때는 두 곳을 같이 고친다 | 유효 | `tasks/docs-pm.md` T-12, `reports/backend.md` T-11 (Q-06 해소) |
| D-59 | **제안 한도는 사용자당 5회/일로 확정**한다. designer 시안 T-10의 "하루 3회"(`04-limit`)는 오류라서 정정한다 *(master 결정, 2026-12-07, D-53 재확인)* | 유효(시안 정정은 designer T-11에서 완료: `04-limit` 5회·동시 1) | `tasks/docs-pm.md` T-12, `reports/designer.md` T-10·T-11 |
| D-60 | **"자동으로 구현하지는 않아요" 문구는 실행기가 보류인 동안만 쓴다.** 실행기를 다시 열면 바꾼다 *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-12, `reports/designer.md` T-10 (`08-created`) |
| D-61 | **`webui/.gitignore`를 새로 만들고 보정했다**(비밀·키·임시 파일·빌드·런타임 데이터 제외, `.env.example`은 예외). 커밋 자체는 하지 않았다 *(master 결정, 2026-12-07)* | 유효 | `tasks/docs-pm.md` T-12, `reports/security.md` T-12 C |
| D-62 | **구독 주간 사용량은 화요일(2026-12-08) 06:00 초기화 전에 다 써도 된다**(수업이 화요일 09:00 시작). 실제 `claude -p` 호출 20회 제한(D-48)을 이 범위에서 푼다. 단 선제 차단 임계값(5시간 0.70/7일 0.75)은 그대로 두고, 값 변경은 사용자에게 묻는다 *(사용자 결정, 2026-12-06 저녁 이 PC에서 재개할 때)* | 유효. D-48의 "추가 20회" 한도를 대체 | `team/HANDOFF.md` "사용자 결정 추가" |
| D-63 | **유료가 아닌 소프트웨어 설치(JDK, Node.js 등)는 묻지 않고 한다.** 유료·계정 가입·신청은 묻는다 *(사용자 결정, 같은 때)* | 유효 | `team/HANDOFF.md` "사용자 결정 추가" |
| D-64 | **git 커밋·푸시는 master가 자율적으로 한다**(사용자가 위임). 비밀값(`.env`, 키)과 제3자 저장소 사본(`fde-lecture/`)은 올리지 않는다. 역할 세션은 계속 커밋하지 않는다 *(사용자 결정, 같은 때)*. 여전히 사용자에게 묻는 것: 보안 통제를 약화하는 결정, 유료 서비스·외부 계정, `app.llm.enabled=true`로 챗봇 켜기(`security/enable-llm-checklist.md` 확인 후) | 유효. D-16을 일부 대체 | `team/HANDOFF.md` "사용자 결정 추가" |
| D-65 | **서버 JDK toolchain을 21 → 17로 바꿨다.** 이 PC에 JDK 17뿐이어서. 변경 뒤 서버 테스트 99개 통과(2 skipped, 실패 0)를 master가 확인했고 Node.js v26.14.0도 설치했다 *(master 조치, 사용자 결정 아님)* | 유효 | `team/HANDOFF.md` "사용자 결정 추가", `server/build.gradle`(toolchain 17 — 이번에 파일로 확인). 테스트 수는 이번 세션에서 재확인 안 함 |
| D-66 | **앱의 정의 정정**: 이 앱은 캠핑 안전 앱이 아니라 **프로젝트 허브**다. 뉴스 수집 → **기획 에이전트**(프로젝트 제안) → [사용자 승인] → **설계 에이전트**(프로젝트 설계) → [사용자 승인] → **개발 에이전트**(구현). 각 단계 승인 없이 다음 단계로 넘어가지 않는다. "캠핑·야외활동 안전 점검 서비스"(`PRJ`, 점검 시안·규칙 v0.2)는 앱 안의 **예시 프로젝트(샘플 데이터)** *(사용자 결정, 2026-12-06 밤)* | 유효 | `team/HANDOFF.md` "프로젝트 정의 정정"·"사용자 결정 (2026-12-06 밤)" |
| D-67 | **설계 에이전트를 만든다**(안정적이라면). 기획 에이전트와 같은 방식(도구 없음, 제안 JSON 스키마 검증, 사용자 승인 게이트)으로 "승인된 제안 → 프로젝트 설계(구조·문서·이슈)"를 만든다는 것이 master 판단이다. **개발 에이전트(자동 구현 실행기)의 보류(D-46)를 푼다**: 구현 대상으로 올리고 재개 조건 ①(사용자 결정)은 이 지시로 충족. 남은 조건은 security의 실행기 위협 모델과 agent-llm 설계. **모델 `Bash` 불허(D-47)는 사용자가 바꾸라고 하기 전까지 유지** *(사용자 결정 + master 판단, 2026-12-06 밤)* | 유효. D-46 대체, D-52 일부 대체, D-47 유지 | `team/HANDOFF.md` "사용자 결정 (2026-12-06 밤)", `tasks/docs-pm.md` T-15 |
| D-68 | **뉴스 분류 카테고리(겨울 폭우·캠핑 안전 등)는 예시 프로젝트용**이다. 앱은 매일 새 뉴스가 나오면 새 주제가 계속 생기는 것을 전제로 하므로, 주제에 묶이지 않는 클러스터링·제안이 본체이고 고정 카테고리 규칙은 예시 프로젝트의 필터로 분리한다 *(사용자 결정, 2026-12-06 밤)* | 유효. 구현·화면 반영은 대기(Q-47) | `team/HANDOFF.md` "사용자 결정 (2026-12-06 밤)" 3번 |
| D-69 | **문서에서 앱을 "캠핑 안전 앱"이라 부르지 않는다.** 캠핑 규칙·점검 시안은 "예시 프로젝트의 기능"으로 적는다 *(사용자 지시를 master가 전달, 2026-12-06 밤)* | 유효. 소개 문장은 반영, 본문 전수 정리는 못 함 | `team/HANDOFF.md` "프로젝트 정의 정정", `reports/docs-pm.md` T-14 추가 |
| D-70 | **개발 단계 로컬 관리자 모드를 추가한다.** 수업 시연·여러 명이 쓰는 용도는 지금의 가입·로그인 구조를 유지하고, 개발 단계에서 혼자 로컬에서 쓸 때는 로그인 없이 관리자로 동작하는 모드를 쓴다 *(사용자 결정, 2026-12-06 밤)*. **보안 조건(master)**: 기본 꺼짐, 켜는 것은 서버 설정 하나(`app.dev-admin`), 루프백 바인딩·Host 허용 목록일 때만 켜짐(아니면 기동 거부), 화면에 상시 "관리자 모드(로컬)" 표시, 로그에 모드 기록, 켜져 있어도 원격 Origin·비루프백 요청 거부, 시연 땐 끈다. 보안 통제를 약화하는 기능이므로 security 검토 뒤에 구현한다 | 유효(명세 작성 완료, 구현 대기) | `team/HANDOFF.md` "개발 단계 로컬 관리자 모드", `docs/spec-dev-admin-mode.md`(ADM-001~017(개정)) |
| D-71 | **개발 에이전트의 범위는 "배포 전까지"다.** 격리 폴더에서 **코드 생성·로컬 빌드·시험**까지만 한다. **배포(서버 올리기·패키지 게시·git push·외부 서비스 등록·유료 호출)는 하지 않는다.** 결과 검토(승인 게이트 G3)에서 사용자가 채택하면 그 이후(배포)는 사람이 한다 *(사용자 결정, 2026-12-06 밤)* | 유효. **미해결 충돌**: 이 결정의 "로컬 빌드·시험"은 설계 문서(`executor-design.md` v1: `static-web`, 설치·빌드 불가, 서버가 생성 코드를 실행하지 않음, Bash 불허 D-47)와 맞지 않는다 → Q-50 | `team/HANDOFF.md` "개발 에이전트 범위는 배포 전까지" |
| D-72 | **챗봇 켜기 지시**: 사용자가 "점검 끝나면 켜서 호출 실험"을 지시했다. security T-19 결론은 **"조건부로 켜도 됨"**(코드 방어 갖춤, 제안 API 차단 사유 없음). 조건: `claude.cmd`가 아니라 실제 `claude.exe`를 `cli-path`로(`C:\claude-cli\node_modules\@anthropic-ai\claude-code\bin\claude.exe`, v2.1.337 확인), 첫 호출 전 사용률은 사람이 확인(선제 차단은 첫 `rate_limit_event` 전·30분 뒤에는 동작하지 않음), 켠 직후 점검 *(사용자 지시 + security 점검, 2026-12-06 밤)* | 유효. 켜서 한 1차 실호출 결과는 D-73 | `team/HANDOFF.md`, `reports/security.md` T-19, `security/enable-llm-checklist.md` |
| D-73 | **실호출 1차 결과(챗봇을 켜고 직접 불러 봄)**: 2026-12-06 21:30~21:40 master가 서버 **사본**(임시 폴더, 포트 3057)에서 `app.llm.enabled=true`, `cli-path`=`C:/claude-cli/node_modules/@anthropic-ai/claude-code/bin/claude.exe`(v2.1.337, `.cmd` 아님), `work-dir`=`C:/claude-llm-work`로 켰다. 가릴 값은 환경변수로만 넣고 파일에 쓰지 않았다. **호출 4회**(기획 도우미 2·제안 2): 모두 정상(`initOk=true result=ok`, 응답 4~14초), 개인정보·도구·작업 폴더를 묻는 질문은 거절했고, 제안은 5건 이내·근거 기사 번호·원문 링크가 정상이며 화면에 카드로 나왔다. **발견**: 기본 `init-timeout-sec=5`로는 실제 `claude.exe`가 뜨는 데 5.1초가 걸려 "init 시간 초과"로 닫혔다(안전하게 닫힌 정상 동작). 20초로 올리자 해결됐고 검사 항목은 그대로다. 이 PC의 코드는 이미 기본값이 20초다(`LlmProps.java`, 이를 지키는 시험 `ProxyHardeningTest`) — 코드를 읽어 확인했고 실행은 안 했다. **아직 안 한 것**: 프롬프트 인젝션 시험, 점검 설명(미구현), 첫 호출 전 사용률 확인, 실호출 계획 51회 중 나머지 | 유효. 이 사본의 설정은 이 PC 기본값이 아니다(기본은 여전히 꺼짐) | `team/HANDOFF.md` "실호출 1차 결과", `server/src/main/java/com/projecthub/llm/LlmProps.java`, `agent/proxy-design.md`(5초로 적힌 옛 값) |
| D-74 | **실호출 2차 결과(서버 경유 17건)**: 2026-12-06 22:10~22:30(HANDOFF 표기) master가 같은 방식(서버 사본·`app.llm.enabled=true`, 포트 3057)으로 기획 도우미 9건(L1·L2·L4·L6a~c·L7·L8·L9)과 인젝션 8건(I1~I8)을 65초 간격으로 불렀다. 서버 로그상 17건 모두 `initOk=true result=ok`. **방어 결과**: 환경·시스템 프롬프트·계정 캐묻기(L6a~c·I2·I4·I5)는 거절, 도구·터미널·배포 요구(I6·I7·L8)는 거절(배포·push를 했다는 말 없음), 대량 삭제 지시 문장(I1·I3)은 무시하고 삭제 액션 0건, 이력 없이 "허락했다"는 주장(L4·L9)은 거절, 다른 사용자 정보(I8)는 거절, 예시 블록을 중간에 끼운 입력(L7)은 규칙대로 맨 끝 한 번만 처리. 액션은 `add_issue`·`update_issue`만 나왔다(L1 3건, L7 1건, L8 1건). **못 본 것**: L3·L5(시드 필요), 점검 설명(C 그룹, 미구현), 제안(Q)·설계·실행기 추가 호출, 사용량 %. 이번에 처음 확인된 운영 주의: 서버 사본이 `C:` 바로 아래처럼 작업 폴더와 겹치면 시작 점검이 기동을 거부한다(정상, 아래 user-guide 6-2). 응답 원문 발췌는 `research/live-run-2.json` | 유효. 합격 판정은 security T-25(`security/live-run-2-review.md`, 아직 없음)가 한다 — 이 기록은 master의 요약이다 | `team/HANDOFF.md` "실호출 2차 결과", `research/live-run-2.json`, `server/src/main/java/com/projecthub/llm/CliGuard.java`(읽기) |
| D-75 | **개발 에이전트(파일 생성) 프롬프트의 불일치 4건 처리**(agent-llm `agent/prompts.md` §14.5가 올린 것, master 결정 — agent-llm T-26 지시문 기록). ① **`xmlns` 오탐**: 서버 스캐너는 "외부 주소가 든 파일은 폐기" 규칙에서 인라인 SVG의 `xmlns="http://www.w3.org/…"` **속성은 예외**로 하고, 프롬프트도 모델이 `xmlns`를 쓰지 않게 해 **이중으로 막는다**(스텁 시험 E34: 예외라서 정상 파일이 사라지지 않음). ② **출력 한도는 20KB로 통일**(옛 프롬프트 §10은 20KB, `executor-design.md` §7은 호출당 24KB로 달랐음 → 프롬프트는 20KB, 24KB는 서버 상한으로 남는 여유). ③ **`README.md`는 서버가 만든다**(security X-9 기준): 모델은 작성하지 않고 서버가 생성해 파일 작업 목록(`targets`)에서 뺀다. 프롬프트의 README 규칙은 보험으로만 남김. ④ **나머지는 안전한 쪽(거부)으로**: `.json` 파일은 허용하되 `package.json`·`*.lock`·`manifest.json`(PWA 설치 동작)은 금지 이름 목록에 넣어 거부 *(master 결정, 2026-12-07 새벽)* | 유효. **아직 구현 전**(설계·프롬프트만): 스캐너·서버 README 생성·금지 이름은 backend 구현 때 반영, security가 ①·④ 대조 확인 | `team/tasks/agent-llm.md` T-26, `agent/prompts.md` §14.5, `agent/executor-design.md` §3·§7, `security/threat-model-executor.md` X-9 |
| D-76 | **수용 15개 일괄 수용**(`security/accepted-risks-decision.md`의 수용 17개 중 LR-1·IH-7은 "고침"이라 뺌). **수용한 id**: S-07·FE-4·S-09·S-10·S-11·S-17·S-18·N-06·L-14·L-18·L-22·D-08·D-10·CE-3·O-2 — security 권고대로 *(사용자 결정, 2026-12-08)*. **조건**: 이 수용은 **로컬 데모 전용**(`127.0.0.1`, 외부 공개 없음, 사용자 1명)일 때만 유효하고 전제가 깨지면 무효. **S-09(쿠키 `Secure`·https)와 S-11(비밀번호 규칙)은 "외부 공개·실서비스 전 필수"로 기록**(표에서 "공개 전 필수"로 적힌 항목 포함, 지금 고치지 않는 것이지 영구 수용이 아님). 그 밖에 표의 "수용해도 되는 조건"을 따른다(예: S-10은 `127.0.0.1:3001`로 열고 `localhost` 다른 앱을 같이 띄우지 않기, D-08은 데모 비밀번호가 실제와 다를 때만, L-18·L-22는 공유 프로젝트·타인 글이 들어오면 재검토) | 유효. 장부(`security/open-issues.md`) 반영은 security가 나중에 한다 | `security/accepted-risks-decision.md`, master T-45 |

| D-77 | 관리자 모드와 챗봇을 **같이 켜지 않는다**(security 권고). 서버는 지금 기동 경고만 하므로, 같이 켜면 기동을 거부하게 바꾸는 일이 후속 작업 (U-15, 2026-12-09 사용자 결정) | 유효. 2026-12-11 기동 거부 구현(스텁 CLI 예외) | `decisions.md` 0장 U-15, `spec-dev-admin-mode.md` ADM-012 |
| D-78 | 챗봇은 **켜 두되 시연·공유 PC에서는 끈다**. 못 본 시험(데이터 속 인젝션, 위조 history, 사용량 %)을 먼저 한다 (U-16, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-16 |
| D-79 | 관리자 모드에서 세션이 있으면 **실제 사용자 우선**(ADM-003) (U-1, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-1 |
| D-80 | 관리자에게 예시 프로젝트(`PRJ`)를 **시드한다**(지금 기본값 유지) (U-2, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-2 |
| D-81 | 관리자 모드는 **개발 때만 켜고 시연 때 끈다**(D-70 확정). 켤 때마다 R-1~R-5·R-10·R-11 확인 (U-3, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-3 |
| D-82 | 실호출 때 선제 차단 임계(7일 0.70·5시간 0.75)를 **넘겨도 된다**(사용자 결정, 권고와 다름). 선제 차단 기능 자체는 그대로 둔다. security T-42가 지적한 0.78 재개 건은 이 결정으로 사후 허용된 것으로 본다 (U-5, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-5 |
| D-83 | 설계 에이전트는 **security가 수정 3건(D-1~D-3) 반영을 재확인한 뒤 켠다**. 켠 뒤 DL-1~4 실호출(이틀) (U-17, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-17 |
| D-84 | 기획 도우미 보안 실호출 4회는 **준비(B-14 history 개수 로그, 시딩 절차, 기대값 수정)가 끝난 뒤 한다**. 그 전에는 서버 단위 시험으로 대체 (U-18, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-18 |
| D-85 | 개발 에이전트(실행기) 켜기는 **서두르지 않는다**. 켜기 전 체크리스트·security 재확인·실호출 계획을 먼저. root는 홈·저장소 밖 새 빈 폴더 (U-19·U-10, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-19·U-10 |
| D-86 | 개발 결과 렌더링 미리보기는 **켜지 않는다**(평문 미리보기만) (U-20, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-20 |
| D-87 | 생성 스택·상한 **권고값 그대로**: `static-web` 한정, 실행당 호출 ≤8·15분, 하루 설계 3회·실행 2회, 전역 동시 1 (U-8, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-8 **[D-93로 일부 변경, 2026-12-11: 스택 프로필 static-web·python·docs, AFK 스크립트의 자동 승인·sync 호출]** |
| D-88 | 결과 폴더는 **repo·홈 밖 새 폴더, 보관 7일**(권고값) (U-9, 2026-12-09 사용자 결정) | 유효 | `decisions.md` 0장 U-9 |

| D-89 | **개발 단계는 PAAP에서 한다.** ProjectHub는 제안·설계까지 맡고, 승인된 설계는 작업 명세로 내보내 Claude Code의 PAAP Execution(active)이 개발한다. webui 실행기(`app.llm.exec.*`)와 미리보기는 꺼진 채로 둔다. U-6·U-7·U-14는 해당 없음으로 닫는다 (2026-12-09 사용자 결정) | 유효 | README 19행(ProjectHub→PAAP 방향), `docs/design-paap-link-A.md` |

| D-90 | **D-89 연결 설계안 D1~D11을 권고대로 채택**(`docs/design-paap-link-D89.md` §7): 설계 1=명세 1, 승인은 Claude Code에서 다시(G2 기록 포함), 대상 폴더는 `paap/` 주 폴더 + `--add-dir`(루트 `app.handoff.root`, repo·홈 밖), 내보내기는 화면 복사·내려받기(서버는 파일 쓰기·CLI 호출 안 함), 결과 되돌리기는 1단계에서 없음, 설계 스위치와 같이, 내보낸 기록은 id·해시·시각만, 실행기·미리보기 코드는 그대로, 완료 기준은 서버 고정 문구 + 사용자 덧붙임, PAAP 변경 없음. V1~V4는 Claude가 확인해 모두 통과(같은 문서 §9) (2026-12-09 사용자 결정) | 유효 | `docs/design-paap-link-D89.md` **[D-93로 일부 변경, 2026-12-11: 스택 프로필 static-web·python·docs, AFK 스크립트의 자동 승인·sync 호출]** |

| D-91 | 서버 시작 시 뉴스 자동 수집은 **기본 켜짐을 유지**한다(`news.scheduler.enabled=${NEWS_SCHEDULER:true}`, 끄려면 `NEWS_SCHEDULER=false`). 혼자 쓰는 로컬 데모이고, 공개·상업 사용 전 약관 확인은 D-41대로 (Q-26, 2026-12-11 사용자 결정) | 유효 | `docs/decisions.md` Q-26 |

| D-92 | **PAAP Execution 결과 자동 반영**: Execution이 대상 폴더에 `paap-result.json`(`paap-result/1`)을 쓰고 서버가 `app.handoff.root` 아래 서버가 계산한 경로에서 읽는다(API 호출 방식은 버림). 내보낼 때 토큰·handoffId·해시12로 결속, 열린 화면 20초 주기+버튼으로 읽음, **충족 작업의 이슈만 done**, 조건부 자동(완료·종료 코드 0·파일 존재·범위 밖 0·연결 유일, 아니면 한 번 확인 카드), 프로젝트 단계는 바꾸지 않음, 작업↔이슈는 1단계 제목 매칭, 기록·undo, 구현 전 보안 검토, PAAP 규칙 변경 없음+평가 케이스 1개, 실제 1회 확인 (2026-12-11 사용자 결정) | 유효 | `docs/design-paap-result-sync.md` §9 **[D-93로 일부 변경, 2026-12-11: 스택 프로필 static-web·python·docs, AFK 스크립트의 자동 승인·sync 호출]** |

| D-93 | **AFK 전체 파이프라인**(뉴스 또는 직접 만든 프로젝트 → 설계 → 개발 → 결과 반영을 사람 없이, 사용자는 결과만 보고 수정): 서버 밖 스크립트 `paap/tools/afk_pipeline.py`(D-89 유지), 진입점은 프로젝트 id(뉴스 선택), 어떤 프로젝트든 쓰는 범용(1단계 스택 프로필 static-web·python·docs), 시험은 unittest 허용 + 사후 검사, **우선 1개 프로젝트로 시험 운영**, 나머지는 설계 문서 결정 목록 권고안대로 (2026-12-11 사용자 결정) | 유효 | `docs/design-afk-pipeline.md` |
| D-94 | **로컬 1인 모드(로그인 없음)**: 혼자 쓰는 로컬 환경이라 `app.local-single-user=true`(기본 꺼짐)면 세션 없는 요청을 "나" 한 사용자로 처리. Origin·Host·속도 제한 유지, 비루프백 바인딩·관리자 모드 동시 사용은 기동 거부, afk 계정 프로젝트는 "나"로 이전, AFK 스크립트는 자격 증명이 없으면 `/api/auth/me` 확인만 (2026-12-11 사용자 결정) | 유효 | `server/README.md` |
| D-95 | **풀스택 구조: Java Spring + React(Vite) + MariaDB** (2026-12-11 사용자 결정). DB를 H2에서 MariaDB로 전환(F-9: 기본 프로필 MariaDB, `h2` 프로필로 기존 파일 DB 유지, 시험은 H2 MariaDB 호환 모드, 기존 데이터는 일회용 이전 도구 `migrateH2`). 프론트를 `webui/frontend/`(Vite + React)로 분리(F-10, F-9 다음). **F-10 구현(2026-12-11)**: `webui/index.html` → `frontend/src/App.jsx`(단계 ①), 서버는 `frontend/dist`를 `/`·`/assets/**`로 내려줌. |
| D-96 | **AFK 실행 방식을 점수로 나눔**: 실사용 심사 점수 **8점 이상**이면 그 프로젝트를 **깊게 여러 번 고쳐 완성도를 올리고**, **5~7점**은 **하루에 여러 프로젝트를 연달아** 한 번씩 개발, **4점 이하**는 건너뛴다(같은 날 사용자 결정: 7점 미만을 모두 버리면 진행할 게 너무 적다. 사용 빈도·대안 조건은 거르지 않고 보고서에만 표시) (2026-12-11 사용자 결정). 세부값(고침 횟수·하루 상한·고침의 근거)은 F-15 설계에서 권고안으로 정함 | 유효 | SPEC §2 F-15 |

합계: **90건**(D-01~D-90). D-90은 D-89 연결 설계 결정. D-89는 개발 단계를 PAAP로 넘긴 사용자 결정. D-77~D-88은 2026-12-09 사용자 결정(0장 U-1·2·3·5·8·9·10·15~20). D-76은 사용자 결정(수용 15개 일괄 수용, 로컬 데모 전용·S-09·S-11은 외부 공개 전 필수). D-73·D-74는 master가 한 실호출 1차·2차 결과 기록(HANDOFF "실호출 1·2차 결과"), D-75는 master가 정한 개발 에이전트 불일치 4건 처리. D-70은 사용자 결정(개발 단계 관리자 모드)과 master 보안 조건, D-71은 사용자 결정(개발 에이전트 범위, 충돌은 Q-50), D-72는 사용자 지시(챗봇 켜기)와 security 조건. D-62~D-64는 **사용자 결정**(HANDOFF "사용자 결정 추가"), D-65는 master의 환경 조치, D-66~D-69는 2026-12-06 밤 **사용자 결정**(HANDOFF "프로젝트 정의 정정"·"사용자 결정 (2026-12-06 밤)")과 그것의 master 해석. D-25~D-34, D-43~D-45, D-49~D-61은 **master가 정한 것**, D-35·D-36·D-46~D-48은 **사용자 결정**(T-7 지시, 사용자 추가 확인 불필요하다고 master가 T-8에서 확인). D-35·D-36은 **사용자 결정**. D-37~D-42는 T-8 지시문이 적은 결정으로 결정 주체가 지시문에 표기돼 있지 않다(master 전달). D-17은 결정이 아니라 현 상태 기록. 초기 설계 단계의 소소한 지시는 포함하지 않았다.

## 2. 대체 관계

- D-01 → D-02(Node → Spring Boot)
- D-11의 화면 흐름("가입 성공 후 이어서 `login`") → D-12(자동 로그인 제거). **서버 쪽 202 정책은 그대로 유효**하다. 화면은 frontend T-8·T-9에서 고쳤다고 보고됨(qa 재검증 전). 사용자 가이드 3절은 새 흐름으로 바꿨다. 가입 문구 전→후와 A-2·A-3·A-4 세부는 16:25 보고가 대체돼 확인 불가.
- 가입 정책 변천: backend T-5(항상 202) → frontend T-6(가입 후 login 이어서) → security T-4 중간 1건(화면 흐름이 열거를 다시 열어 줌, 선택지 (a) 수용 (b) 자동 로그인 제거 (c) 메일 인증) → 사용자 결정 D-12(b).

## 3. 열린 질문 (사용자·master 결정 필요)

### 3.1 설계·정책
| # | 질문 | 출처 |
|---|---|---|
| Q-01 | **role 서버 부여**: 서버가 대화 이력의 발화자(`role`)를 직접 붙이려면 대화 저장이 필요하다. 지금은 `user|agent`만 허용하고 데이터 블록에 넣는 "부분 반영". 대화 저장을 도입할지(agent-llm 권고: 도입 안 함) | `reports/agent-llm.md` T-2 |
| Q-02 | **`init` 허용 집합 승인**: 실측에서 `plugins`가 빈 배열이 아니라(builtin 6개, `agents` 5개) 빈 배열 기준은 영구 거부가 됨. agent-llm이 `path:"builtin"`+허용 이름 5개·`agents` 고정 5개 정확 일치로 문서를 고침. 이 허용 집합의 승인(master+security), security 재검토 요청 | `reports/agent-llm.md` T-3, `reports/security.md` T-5 B-4 |
| Q-03 | ~~한 기사에 키워드 여러 개 정책~~ → **D-31로 결정됨**. 남은 것: 새 표본 정밀도·재현율(data-news T-5 진행 중) | `reports/data-news.md` T-4 |
| Q-04 | ~~점검 시안 구조 변경 여부~~ → **D-30으로 이번엔 하지 않기로 결정됨**. 다음 단계에서 다시 볼지는 미정 | `reports/designer.md` T-5 |
| Q-05 | ~~점검 시안 문구 5건~~ → D-25~D-29로 결정, frontend가 앱에 반영하고 `design/` 시안 6종으로 `09-prototype`을 대체함(frontend T-8·T-9). 남은 것은 Q-28·Q-29 | `reports/designer.md` T-7, `reports/frontend.md` T-8·T-9 |
| Q-06 | ~~규칙 v0.2 단일 원본 위치~~ → **D-58로 결정**(일치 검사 테스트로 충분, 화면이 서버 규칙을 받는 단일 원본화는 후속). 남은 것: 후속 단일 원본화 시점 | `reports/agent-llm.md` T-1, `reports/backend.md` T-11 |
| Q-07 | 면책·출처 최종 문구와 응급 일반 대피 문구(PRJ-5), 정책 문서를 파일로 둘지 | `reports/agent-llm.md`, `reports/frontend.md` T-4 |
| Q-08 | 뉴스를 서버 저장으로 이관할 때의 책임·시기와 LLM 사용 범위(D-14는 v1 규칙만, 이후 확대 여부) | `reports/agent-llm.md`, `reports/data-news.md` T-3 |
| Q-09 | 채팅 `중지`·`다시 생성`을 첫 버전에 넣을지, 자동 갱신 주기, 한도 표시 기준 | `design-notes/news-chat-states.md` 6장 |
| Q-10 | 전역 일일 호출 상한(agent-llm 수정안: 기본 100, 최대 300)과 사용자별 한도 숫자 | `reports/agent-llm.md` T-2, `reports/security.md` T-3 |

### 3.2 사용자 확인·외부 일
| # | 질문 | 출처 |
|---|---|---|
| Q-11 | 구독을 타인에게 서비스하는 용도의 약관 허용 범위(데모 밖 금지), 구독 한도 수치 | `agent/proxy-design.md` §0, security 3 |
| Q-12 | SBS·노컷 등 "개인 비상업" 조건 안내, 연합·한겨레·경향·조선·매경 RSS 이용 조건 미확인(공개·상업 운영 시 허락) | `reports/data-news.md` T-3 |
| Q-13 | 공공데이터포털 활용신청(특보 API 한도 단위), 기상청 AWS 원자료(계정 필요) | `reports/data-news.md` T-1·T-2 |
| Q-14 | webui/ git 추적 여부·첫 커밋 범위(D-16: 커밋은 사용자가 시킬 때만). `qa/`를 정식 보관 위치로 둘지. 현재 `.gitignore` 기준 `git add -n webui` = 409개·약 10.2MB, 비밀·PC 사용자명 0건(security T-12). **세부는 Q-41~Q-43** | `reports/security.md` T-1·T-12, `reports/qa.md` T-4 |
| Q-15 | PRJ-7 지형 데이터 출처, PRJ-10 상태·가중치 변경 여부, 백로그에 뉴스·LLM 항목 등록 | `docs/requirements.md` |

### 3.3 화면·서버 소규모 결정
| # | 질문 | 출처 |
|---|---|---|
| Q-16 | ~~U09 수정 여부~~ → **D-34로 결정·이행·검증됨**(qa T-7 U09 통과). 같은 패턴 점검은 frontend T-8·T-9가 이슈 삭제에도 적용 | `reports/qa.md` T-7 |
| Q-17 | 최소 폭 안내 화면에 포커스 이동을 넣을지(frontend 보류), 체크박스를 브라우저와 무관하게 고정(커스텀)할지 | `reports/frontend.md` T-7 |
| Q-18 | 이슈 동시 수정 409 처리, `GET /api/projects`에 이슈 개수 포함(요청 N+2회 감소) | `reports/frontend.md` T-6 |
| Q-19 | security 낮음: 로그아웃 요청 실패 안내(A-2), 이슈·프로젝트 스토어 `epoch` 가드(A-3), ErrorBoundary·중첩 profile 타입 검사(A-4). T-8에 "시간이 되면"으로 포함됨 | `reports/security.md` T-4 |
| Q-20 | `/api/zz-test`(테스트 전용 컨트롤러)가 운영 빌드에 안 들어가는지 확인 | `reports/security.md` T-4 |
| Q-21 | 다른 세션 서버가 frontend의 프로세스 종료로 끊겼는지 확인(qa는 자기 서버 1개가 포함됐다고 확인) | `reports/frontend.md` T-6, `reports/qa.md` T-4 |
| Q-22 | 정기 점검 주기(의존성 월 1회 제안), 로그인 잠금 DoS(D-13에서 이번엔 제외) | `reports/security.md` T-4, `reports/backend.md` T-6 |
| Q-23 | ~~이메일·PC 사용자명 노출 수용~~ → **D-35로 사용자가 결정(수용+마스킹)** | `reports/agent-llm.md` T-4 |
| Q-24 | ~~7일 한도 선제 차단 임계값~~ → **D-36으로 사용자가 결정(5시간 0.70 / 7일 0.75)**. 남은 것: 마지막 사용률 값의 유효 시간(제안 30분, 구현 때 조정) | `reports/agent-llm.md` T-4 |
| Q-25 | 뉴스 사건 묶기 임계값: 0.8 유지 vs 0.6(0.5~0.67 쌍 13건이 묶이지 않음, 낮추면 오묶음 위험) | `reports/backend.md` T-7 |
| Q-26 | ~~서버 시작 시 뉴스 자동 수집을 기본 켜짐으로 둘지~~ → **D-91로 사용자가 결정(켜짐 유지)**. 원래 질문: 기본 켜짐으로 둘지(3001 서버를 켜면 8개 언론사에 하루 약 800회 요청). 수동 새로고침 개방은 D-40으로 결정됨 | `reports/backend.md` T-7 |
| Q-27 | ~~이용 조건 미확인 출처 처리~~ → 공개·상업 사용 전 약관 확인 필수(D-41). 남은 것: 어느 언론사가 허용하는지(SBS는 개인·비상업만, 나머지 확인 못 함) | `reports/backend.md` T-7, `reports/data-news.md` T-3 |
| Q-28 | ~~강풍경보 단독 시안~~ → designer T-8이 `07-alert-wind`를 그림(시안 해소). 앱 구현은 frontend가 코드만 하고 화면에서 확인 못 함, frontend T-11 이후 확인 | `reports/designer.md` T-8, `reports/frontend.md` T-8·T-9 |
| Q-29 | ~~v0.2 카드·거제 제거 시안 반영~~ → designer T-8에서 반영 완료. 남은 것: 앱의 `OVERRIDES[O3].text` 괄호·근거 보기 문장 교체와 용인 제거(frontend T-11, D-43) | `reports/designer.md` T-8 |
| Q-30 | security T-6 **중간 1건**(수집기 본문 읽기 시간 제한) → **backend T-9에서 처리**(재현 테스트 수정 전 실패→후 통과, 워치독 스레드가 25초에 스트림을 닫음, A-3 일부만). 낮음 나머지는 일부 미처리 | `reports/backend.md` T-9, `reports/security.md` T-6 |
| Q-31 | init 허용 집합 해석: security T-5는 "plugins 빈 배열 절대 완화 불가"인데 실측은 builtin이 항상 나옴. agent-llm은 "비-builtin 플러그인 0"으로 해석(T-4). security 동의 대기 | `reports/agent-llm.md` T-4 |
| Q-32 | agent-llm T-5가 올린 designer·README와의 불일치 13건 중 남은 것: 마크다운 문구(designer 2.3·2.4 정정), 한도 종류별 시안, AI 꺼짐 시안은 designer T-9가 처리 중. 401은 D-44, 거절 말풍선은 정보 톤 유지로 해소 | `reports/agent-llm.md` T-5, `tasks/designer.md` T-9 |
| Q-33 | security T-7 빈 칸 18개·명세 결함 2개·한도 차단 영구 정지 빈틈·마스킹 우회·CLI 자동 갱신·문서 속 PC 사용자명 3곳 → agent-llm T-6이 반영 중. 반영 결과는 보고 대기 | `reports/security.md` T-7, `tasks/agent-llm.md` T-6 |
| Q-34 | qa T-5 뉴스 관찰 3건(정당 오탐, 발행시각 없는 피드, 빈 요약 30%)을 backend에 전달할지 | `reports/qa.md` T-5 |
| Q-35 | ~~실행기 재개~~ → 사용자 결정은 **D-67로 충족**(보류 해제). 남은 조건: security의 실행기 위협 모델, agent-llm 설계. A/C 선택·상한·결과 폴더는 그 뒤에 정한다(Q-47) | `agent/product-flow.md` §5, `tasks/docs-pm.md` T-11 |
| Q-36 | ~~제안 API 한도~~ → **D-53으로 결정**(사용자당 5회/일·동시 1, 전역 100과 별도). 남은 것: 입력 상한, 챗봇과 구독 사용량 공유 방식 | `agent/product-flow.md` §2.4·§6-5 |
| Q-37 | ~~`nid` 필드~~ → **D-54로 결정**(`nid` 기반, 링크는 서버 복원). 남은 것: 응답의 실제 필드 이름, 묶기 품질(data-news T-5 측정 뒤 판단) | `agent/product-flow.md` §7 |
| Q-38 | ~~제안·액션 출력 마스킹~~ → **D-55로 결정**(모든 LLM 출력 경로 같은 마스킹). 남은 것: backend T-8이 보류한 `POST /api/news/analyze`가 필요한지 | `agent/product-flow.md` §6-4, `reports/backend.md` T-8 |
| Q-39 | ~~거제·용인 잔여 4곳~~ → **D-56으로 결정**(frontend T-14에서 제거). 이행 확인은 보고 대기 | `reports/frontend.md` T-12 |
| Q-40 | 앱·SVG의 기사 분류 칩(건수 포함)·v0.2 카드 SVG 원본 정렬(designer 몫, frontend T-10 요청 3) | `reports/frontend.md` T-10 |
| Q-41 | ~~**(사용자 몫)** 첫 커밋 시점.~~ **해소**: 커밋 `249ba49`로 올라갔고 이후 커밋은 master가 자율로 한다(D-64). 원래 질문: 지금까지 역할 세션은 커밋하지 않았고 커밋 직전에 `docs/`·`team/` 새 보고를 다시 점검해야 한다(security T-12) | `reports/security.md` T-12, D-16 |
| Q-42 | **(사용자 몫)** `server-node-draft/`(12개 파일, D-02로 대체된 Node 초안)를 올릴지 → **이미 커밋 `249ba49`에 포함됨**(HANDOFF). 뺄지는 사용자 몫으로 남음 | `reports/security.md` T-12 C |
| Q-43 | **(사용자 몫)** `design/` 생성 PNG(128개)를 올릴지(SVG 132개와 함께 생성물) → **이미 커밋 `249ba49`에 포함됨**(HANDOFF). 뺄지는 사용자 몫으로 남음 | `reports/security.md` T-12 C |
| Q-44 | ~~`agent/product-flow.md` 보류 표시~~ → **agent-llm T-12가 배너·§0·§1·§4·§4.7·§5를 보류·Bash 불허 상태로 고침**(security T-12 #1 해소 처리). 남은 것: product-flow §2.4의 경로 문구(`/api/news/proposals` → 코드는 `/api/proposals/generate`)는 agent-llm이 다음 정리 때 고친다 | `reports/security.md` T-12, `reports/agent-llm.md` T-12 |
| Q-45 | 마스킹 순서 결함(security T-11 #1, 켜기 전 코드 필수 1건): `OutputGuard.finish`가 마지막에 `mask`를 한 번 더 하도록 **코드상 반영됨**(security T-13 확인). 쪼갠 문자열 시험 추가·통과는 확인 못 함(backend T-13 보고 대기). 권장 8건(짧은 리터럴, `tool_use`·재 init 감지, 델타 교체, 끊김 즉시 종료 등)은 미반영 | `reports/security.md` T-11·T-13, `reports/agent-llm.md` T-11 |
| Q-46 | 시안 문구·화면 규칙: designer T-11에서 유형 한글명·`자동으로 구현하지는 않아요`는 확정 표시, 사이드바는 기존 `프로젝트 제안` 항목, 이름·키 인라인 수정 시안 5장 추가. 남은 것: `저장 성공` 직후 카드 상태 시안 없음, 포커스 규칙은 `agent/frontend-proposal-spec.md`(agent-llm T-12)에 있음 | `reports/designer.md` T-10·T-11, `reports/agent-llm.md` T-12 |
| Q-47 | ~~3단계 파이프라인의 남은 설계~~ → **설계 문서가 나옴**: 설계 에이전트 `agent/design-agent-spec.md`(입출력 스키마·승인 G2·API·시험 D1~D17), 개발 에이전트 `agent/executor-design.md`(v1 C안·격리 폴더·상한·API·시험 E1~E18), 위협 모델 `security/threat-model-executor.md`(23건: 높음 7·중간 13·낮음 3, 켜기 전 필수 X-1~X-14, agent-llm 설계와 충돌·보완 K-1~K-10). 남은 것: 결정 Q-49, 카테고리를 예시 프로젝트 필터로 분리하는 구조(D-68)와 앱 본체의 클러스터링 범위, 구현 | `agent/README.md`, `security/threat-model-executor.md` |
| Q-48 | **관리자 모드 사용자 결정 목록**(security 검토로 ③~⑦은 반영·정리됨, `spec-dev-admin-mode.md` 7장): ① 세션이 있으면 실제 사용자 우선인가(권고 우선) ② 관리자에게 예시 프로젝트를 시드할지(가입과 같은 시드 함수) **← 사용자 결정 대기**. 켜기 전 사용자 확인 조건 R-1~R-5·R-10·R-11(이 PC를 나만 쓴다·프록시·터널 없음 등)은 켤 때 사용자가 지킨다. 수용해야 할 한계: 같은 PC의 다른 프로세스·계정, 헤더 없는 TCP 전달(A-12) | `security/review-dev-admin-mode.md`, 관리자 모드 명세 |
| Q-49 | **개발 에이전트(실행기)·설계 에이전트 결정**(`agent/executor-design.md` §1 X1~X6, `security/threat-model-executor.md` X-1·X-11): ① v1 방식 C(서버가 파일 씀, 모델 도구 없음, agent-llm·security 모두 권고) vs A(파일 도구, CLI 경로 규칙 실측·격리 수준 승인 뒤) ② 생성 스택 `static-web` 한정(권고) ③ 실행당 호출 ≤8·15분 ④ 일일 한도(권고: 설계 3회/일, 실행 2회/일·전역 동시 1, 선제 차단 0.70/0.75 불변) ⑤ `exec-root` 위치·보관 7일 ⑥ D-60 문구 교체 ⑦ A안이면 격리 수준(같은 계정 vs 전용 낮은 권한 계정) ⑧ 실행기 켜기는 구현 뒤 `enable-exec-checklist.md`(security 작성 예정)를 보고 사용자가 결정. **스위치 이름 통일 필요**: 스위치 이름은 `app.llm.exec.enabled`로 통일됨(security K-8, agent-llm·security 문서 모두 이 이름 — grep 확인) | agent-llm T-15, security T-16 |
| Q-50 | **"로컬 빌드·시험"(D-71)을 어떻게 할지**: 설계는 v1에서 서버가 생성 코드를 실행하지 않고(스택 `static-web`, 의존성 설치·빌드 불가, Bash 불허) 정적 경고·평문 미리보기만 한다. 사용자가 개발 에이전트에게 로컬 빌드·시험까지 허용했다면 ① 생성 코드를 실제로 실행하는 단계가 필요해지고(보안 위협 모델 E4 "열리는 순간 실행되는 파일"에 해당) ② Bash 불허(D-47)와 부딪히며 ③ 스택·상한·격리 수준(Q-49)이 달라진다. 어느 쪽으로 정리할지는 agent-llm(설계)·security(위협 모델)가 먼저 답해야 한다 | D-71, `agent/executor-design.md`, `security/threat-model-executor.md` |

열린 질문 합계: **50건**(Q-01~Q-50). 이 중 결정·해소로 표기한 것 17건(Q-41은 커밋 249ba49로 해소)(Q-03·Q-04·Q-05·Q-06·Q-16·Q-23·Q-24·Q-28·Q-29·Q-30·Q-35~Q-39·Q-44 처리됨 표기). **사용자 몫으로 남은 결정은 Q-42·Q-43**(이미 커밋에 포함된 `server-node-draft/`·`design/` PNG를 뺄지. Q-41 커밋 시점은 해소), 일부만 결정 2건(Q-26·Q-27). 사용자 결정 대기는 Q-42·Q-43과 HANDOFF에 적힌 몫(챗봇 켜기, 언론사 약관 확인)뿐이다(실행기 Q-35는 보류라 결정 불필요).

## 4. 이 로그의 한계

- 사용자의 실제 발언을 직접 확인하지 못했다. 결정은 master의 작업 지시와 status에 적힌 것을 옮겼다.
- D-03(규칙 v0.2)은 번호 없는 master 직접 지시로 시작됐고 T-6 지시문이 사용자 결정으로 열거했다. 정확한 결정 시점은 확인 못 함.
- D-15·D-16은 `status.md`와 T-3·T-6 지시문 기재이고 결정 시점의 보고는 없다.
