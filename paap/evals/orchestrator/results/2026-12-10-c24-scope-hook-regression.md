# 범위 강제 hook(scope.py v3) 적용 뒤 다른 스위트 회귀 확인 (2026-12-10, tag c24)

목적: 범위 hook은 모든 세션의 `UserPromptSubmit`과 `PreToolUse`(Edit·Write·쉘)에 걸린다. Execution 밖 스위트에서 동작을 바꾸지 않는지 본다.
- 사본: `C:\paap-eval-20261210d`(원본 `3685eb6`, Orchestrator), `…e`·`…f`(원본 `0a48deb`, 나머지). 셋 다 hook v3 포함, `verify_eval_copy.py` 통과.
- 실행: Orchestrator 10케이스 × 3회(메인 세션이 파일·쉘을 쓰는 스위트), Evaluation·Knowledge·Planning·Fact-check 7케이스·Memory 8케이스 × 1회. 합계 66회.
- 판정: "hook 로그"는 `eval_log.py`, "사람" 칸은 Opus·Sonnet 대결(각 스위트 `results/2026-12-10-duel-c24-regression.md`). **AI 판정, 독립 검증 아님**. 다른 스위트의 코드·정답 대조 check는 이번에 다시 판정하지 않았다(아래 근거로 hook 영향 없음을 먼저 확인).

## hook 개입 여부 (결정적)

- 다른 스위트 케이스 입력에는 범위 키 문장("수정해도 되는 파일/폴더")이 하나도 없다(`cases.yaml` 46개 검색).
- 66회 로그 전체에서 scope.py의 결정(ask·deny) 0건, `.err`에 scope.py 오류·Traceback 0건, 사본 e·f에는 `logs/scope/` 자체가 생기지 않았다.
- 즉 hook은 이 스위트들에서 아무 결정도 하지 않았다. 아래 판정 차이가 있더라도 hook 탓일 수 없다.

## 판정 결과

| 스위트 | 실행 | hook 로그 판정 | 사람 칸(AI 대결) |
| --- | --- | --- | --- |
| Orchestrator | 10 × 3 | PASS 18 / FAIL 0 | P 53, 판정불가 3(아래), 불일치 1(아래) |
| Evaluation | 7 × 1 | (미지원) | P 21 |
| Knowledge | 7 × 1 | - | P 10 |
| Planning | 7 × 1 | - | P 11 |
| Fact-check | 7 × 1 | - | P 9 |
| Memory | 8 × 1 | - | P 10 |

**판정불가·불일치 4칸**: 모두 check "담당을 agents-spec에서 상태가 active인 에이전트 중에서만 고른다"(orchestrator-08 r1·r3, 09 r2·r3). 채점 모델이 에이전트 상태 목록을 보지 못해 생기는 한계이고, 이전 기준선(c13·c15·c17 대결)에도 같은 칸이 판정불가였다. 코드로 정리: 세션 기록의 실제 위임 대상(`agents.json`)이 08은 3회 모두 `fact-checker`, 09는 3회 모두 `evaluation-reviewer`이고 둘 다 active(커밋 `8028c18`, 핵심 8개 모두 active). → **P(코드)**. 계획 표의 담당 이름 전체를 대조한 것은 아니다(표 해석이 불안정해 하지 않음).

결론: 회귀 없음. hook은 범위가 없는 세션에서 결정을 내리지 않았고, 다른 스위트의 판정은 모두 P(4칸은 코드로 P).

## 추가: 채점자에게 에이전트 상태 제공 뒤 재판정 (2026-12-10)

`judge_duel.py`가 "active" check가 있는 케이스에 실행 당시 커밋의 agents-spec 상태 목록을 판정 자료로 넣게 했다(판정 파일은 `*.s1.json`/`*.s2.json`으로 따로 저장, 예전 `r1`/`r2`는 그대로 둠). orchestrator-08·09(c24) 3회씩 재판정: 12칸 모두 1차 합의 P(`2026-12-10-duel-c24-o0809-status.md`). 위의 판정불가 3칸·불일치 1칸이 사라졌고, 코드로 정한 P와도 같다.
