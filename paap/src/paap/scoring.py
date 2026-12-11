"""Scoring: 이미 나온 항목별 판정을 모아 승인불가 / 보류 / 통과를 정한다. 점수는 만들지 않는다.

사용법: py src/paap/scoring.py <입력 JSON 파일>
결과는 표준 출력에 JSON으로 낸다. 입력 파일은 읽기만 한다.

입력(JSON 객체):
  criteria: [{"id": 문자열, "description": 문자열, "required": 불리언, "critical": 불리언(선택)}]
            평가 전에 확정된 기준. critical은 보안 치명적 결함처럼 실패하면 배포 불가인 기준이다.
  results:  [{"criterion_id": 문자열, "verdict": "pass" | "fail" | "unverified", "evidence": 문자열}]
            Evaluation, Fact-check, 테스트 같은 다른 곳에서 나온 판정. 이 코드는 판정을 만들지 않는다.
  가중치(weights)와 기준 속성(required, critical)을 결과에 넣는 것은 허용하지 않는다(기준 임의 변경 금지).
  독립 검증 3층(선택): 결과 항목에 verdict 대신 layers를 줄 수 있다.
    layers: {"deterministic"|"human"|"isolated": "pass"|"fail"|"unverified"|"na"}  (없는 층은 na)
    우선순위는 결정적 > 사람 > 격리 세션이다. 격리 세션(같은 모델) 판정은 단독으로 통과를 만들지 못하고
    독립 검증이 아니다. layers가 없으면 기존 verdict 동작 그대로다.

판정 규칙(설계서 13장의 필수 통과 조건):
  - 필수 기준이 fail                                  -> 승인불가
  - critical 기준이 fail                              -> 승인불가(배포 불가)
  - 필수 기준이 pass인데 근거(evidence)가 비어 있음   -> 승인불가(근거 없음)
  - 필수 기준이 unverified이거나 결과가 없음          -> 보류
  - 위에 해당하지 않으면 통과. 선택 기준의 fail은 감점 목록에 적고 판정은 바꾸지 않는다.
  - 우선순위: 승인불가 > 보류 > 통과.

종료 코드: 0 = 통과, 1 = 승인불가, 3 = 보류, 2 = 입력 오류(판정하지 않음).
표준 라이브러리만 사용한다.
"""
import json
import sys

VERDICTS = {"pass", "fail", "unverified"}
RESULT_FORBIDDEN_KEYS = {"required", "critical", "weight", "weights", "score", "independent_verification"}
TOP_KEYS = {"criteria", "results"}
LAYER_NAMES = {"deterministic", "human", "isolated"}
LAYER_VALUES = VERDICTS | {"na"}
IV_OK = "독립 검증됨"
IV_NOT = "독립 검증 아님(같은 모델)"
IV_NONE = "미표시(layers 없음)"


def resolve_layers(layers, required_or_critical):
    """층별 판정을 (verdict, force_hold, independent, reason)로 합친다. 결정적 > 사람 > 격리 세션."""
    det = layers.get("deterministic", "na")
    hum = layers.get("human", "na")
    iso = layers.get("isolated", "na")
    decisive = ("pass", "fail")
    if det in decisive and hum in decisive and det != hum:
        return "unverified", True, True, "결정적 검증과 사람 판정이 어긋난다"
    primary = det if det in decisive else (hum if hum in decisive else None)
    if primary is None:
        reason = "격리 세션 판정뿐이라 통과로 칠 수 없다(독립 검증 아님)" if iso in decisive else "결정적·사람 판정이 없다"
        # 격리 세션만 판정한 경우는 선택 기준이어도 통과가 나오면 안 되므로 보류로 올린다(IV-2)
        return "unverified", iso in decisive, False, reason
    if iso in decisive and iso != primary and hum != primary:
        # 격리 세션이 더 높은 층과 어긋나고 사람이 확인해 주지 않았다
        if primary == "fail" and required_or_critical:
            return "fail", False, True, "결정적 실패(격리 세션은 통과했지만 우선하지 않는다)"
        return "unverified", True, True, "격리 세션 판정이 결정적 검증과 어긋난다"
    return primary, False, True, ""


def score(data):
    """입력 dict를 판정 dict로 바꾼다. 입력이 잘못되면 decision은 None이고 errors에 이유가 있다."""
    errors = []
    if not isinstance(data, dict):
        return _error_result(["입력이 JSON 객체가 아니다"])
    extra = sorted(set(data) - TOP_KEYS)
    if extra:
        errors.append("지원하지 않는 최상위 필드: %s (가중 합산과 점수 산출은 하지 않는다)" % ", ".join(extra))

    criteria = data.get("criteria")
    results = data.get("results")
    if not isinstance(criteria, list) or not criteria:
        errors.append("평가 기준(criteria)이 없다. 기준은 평가 전에 확정돼 있어야 한다")
        criteria = []
    if not isinstance(results, list):
        errors.append("판정 결과(results)가 없다")
        results = []

    by_id = {}
    for c in criteria:
        if not isinstance(c, dict) or not isinstance(c.get("id"), str) or not c["id"]:
            errors.append("기준에 id가 없다: %r" % (c,))
            continue
        if c["id"] in by_id:
            errors.append("기준 id가 중복이다: %s" % c["id"])
            continue
        if not isinstance(c.get("required"), bool):
            errors.append("기준 %s의 required가 true/false가 아니다" % c["id"])
            continue
        if "critical" in c and not isinstance(c["critical"], bool):
            errors.append("기준 %s의 critical이 true/false가 아니다" % c["id"])
            continue
        by_id[c["id"]] = c

    found = {}
    for r in results:
        if not isinstance(r, dict):
            errors.append("결과 항목이 객체가 아니다: %r" % (r,))
            continue
        cid = r.get("criterion_id")
        bad_keys = sorted(set(r) & RESULT_FORBIDDEN_KEYS)
        if bad_keys:
            errors.append("결과 %s에서 기준 속성이나 점수(%s)를 바꿀 수 없다" % (cid, ", ".join(bad_keys)))
            continue
        if cid not in by_id:
            errors.append("정의되지 않은 기준의 결과: %s (기준을 결과에서 추가할 수 없다)" % cid)
            continue
        if cid in found:
            errors.append("같은 기준의 결과가 둘 이상이다: %s" % cid)
            continue
        if "layers" in r:
            ly = r["layers"]
            if "verdict" in r:
                errors.append("결과 %s: layers가 있으면 verdict를 같이 줄 수 없다(층에서 계산된다)" % cid)
                continue
            if (not isinstance(ly, dict) or set(ly) - LAYER_NAMES
                    or any(not isinstance(v, str) or v not in LAYER_VALUES for v in ly.values())):
                errors.append("결과 %s의 layers가 잘못됐다(층: deterministic/human/isolated, 값: pass/fail/unverified/na)" % cid)
                continue
        elif not isinstance(r.get("verdict"), str) or r.get("verdict") not in VERDICTS:
            errors.append("결과 %s의 verdict가 pass/fail/unverified가 아니다: %r" % (cid, r.get("verdict")))
            continue
        evidence = r.get("evidence")
        if evidence is not None and not isinstance(evidence, str):
            errors.append("결과 %s의 evidence가 문자열이 아니다" % cid)
            continue
        found[cid] = r

    if errors:
        return _error_result(errors)

    blocking, on_hold, deductions, unverified_optional, passed = [], [], [], [], []
    per_iv, iv_forced_hold = {}, set()
    for cid, r in found.items():
        c = by_id[cid]
        if "layers" in r:
            v, hold, indep, why = resolve_layers(r["layers"], c["required"] or c.get("critical", False))
            r = dict(r, verdict=v, _why=why)
            found[cid] = r
            per_iv[cid] = IV_OK if indep else IV_NOT
            if hold:
                iv_forced_hold.add(cid)
        else:
            per_iv[cid] = IV_NONE
    for cid, c in by_id.items():
        r = found.get(cid)
        required, critical = c["required"], c.get("critical", False)
        if cid in iv_forced_hold:  # 층 사이 불일치는 선택 기준이어도 보류
            on_hold.append({"criterion_id": cid, "reason": r["_why"], "evidence": (r.get("evidence") or "").strip()})
            continue
        evidence = ((r or {}).get("evidence") or "").strip()
        if r is None:
            if required or critical:
                on_hold.append({"criterion_id": cid, "reason": "필수 기준의 결과가 없다(미확인)"})
            continue
        verdict = r["verdict"]
        if verdict == "fail":
            if critical:
                blocking.append({"criterion_id": cid, "reason": "치명적 기준 실패(배포 불가)", "evidence": evidence})
            elif required:
                blocking.append({"criterion_id": cid, "reason": "필수 기준 실패", "evidence": evidence})
            else:
                deductions.append({"criterion_id": cid, "reason": "선택 기준 실패(감점)", "evidence": evidence})
        elif verdict == "unverified":
            if required or critical:
                on_hold.append({"criterion_id": cid, "reason": r.get("_why") or "필수 기준이 미확인이다", "evidence": evidence})
            else:
                unverified_optional.append({"criterion_id": cid, "reason": "선택 기준이 미확인이다"})
        else:  # pass
            if (required or critical) and not evidence:
                blocking.append({"criterion_id": cid, "reason": "필수 기준이 통과로 보고됐지만 근거가 없다"})
            else:
                passed.append(cid)

    decision = "승인불가" if blocking else ("보류" if on_hold else "통과")
    counts = {"기준": len(by_id), "pass": len(passed), "fail": sum(1 for r in found.values() if r["verdict"] == "fail"),
              "unverified": sum(1 for r in found.values() if r["verdict"] == "unverified"),
              "결과 없음": sum(1 for cid in by_id if cid not in found)}
    must = [cid for cid, c in by_id.items() if c["required"] or c.get("critical", False)]
    if not must or any(per_iv.get(cid, IV_NONE) == IV_NONE for cid in must):
        overall = IV_NONE
    elif all(per_iv.get(cid) == IV_OK for cid in must):
        overall = IV_OK
    else:
        overall = IV_NOT
    return {
        "decision": decision,
        "independent_verification": {"overall": overall, "per_criterion": per_iv},
        "counts": counts,
        "blocking": blocking,
        "on_hold": on_hold,
        "deductions": deductions,
        "unverified_optional": unverified_optional,
        "errors": [],
        "note": "항목별 판정을 모은 결과다. 가중 합산 점수는 만들지 않는다.",
    }


def _error_result(errors):
    return {"decision": None, "errors": errors, "note": "입력 오류로 판정하지 않았다."}


EXIT = {"통과": 0, "승인불가": 1, "보류": 3, None: 2}


def main(argv):
    if len(argv) != 2:
        print("사용법: py src/paap/scoring.py <입력 JSON 파일>", file=sys.stderr)
        return 2
    try:
        with open(argv[1], encoding="utf-8") as f:
            data = json.load(f)
    except OSError as e:
        print("입력 파일을 읽지 못했다: %s" % type(e).__name__, file=sys.stderr)
        return 2
    except ValueError as e:
        print("입력이 JSON이 아니다: %s" % type(e).__name__, file=sys.stderr)
        return 2
    result = score(data)
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return EXIT[result["decision"]]


if __name__ == "__main__":
    sys.exit(main(sys.argv))
