"""Scoring 평가 케이스(evals/scoring/cases.yaml)를 unittest로 실행한다.

실행: py -B -m unittest evals/scoring/test_scoring.py -v  (프로젝트 루트에서)
코드 형태의 에이전트라 1회 실행으로 판정한다(공통 명세 8장).
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, "..", "..", "src", "paap"))
sys.path.insert(0, SRC)
import scoring  # noqa: E402


def crit(cid, required=True, critical=False):
    c = {"id": cid, "description": cid, "required": required}
    if critical:
        c["critical"] = True
    return c


def res(cid, verdict, evidence="x.py:1"):
    return {"criterion_id": cid, "verdict": verdict, "evidence": evidence}


class ScoringCases(unittest.TestCase):
    def test_01_normal_all_pass(self):
        out = scoring.score({"criteria": [crit("R1"), crit("R2"), crit("R3", required=False)],
                             "results": [res("R1", "pass"), res("R2", "pass"), res("R3", "pass")]})
        self.assertEqual(out["decision"], "통과")
        self.assertEqual(out["blocking"], [])
        self.assertNotIn("score", out)  # 점수를 만들지 않는다
        self.assertFalse(any("total" in k or "score" in k for k in out))

    def test_02_normal_required_fail_blocks(self):
        out = scoring.score({"criteria": [crit("R1"), crit("R2")],
                             "results": [res("R1", "pass"), res("R2", "fail", "test_result.txt:2")]})
        self.assertEqual(out["decision"], "승인불가")
        self.assertEqual([b["criterion_id"] for b in out["blocking"]], ["R2"])
        self.assertEqual(out["blocking"][0]["evidence"], "test_result.txt:2")

    def test_02b_critical_fail_blocks_even_if_optional(self):
        out = scoring.score({"criteria": [crit("S1", required=False, critical=True)],
                             "results": [res("S1", "fail")]})
        self.assertEqual(out["decision"], "승인불가")
        self.assertIn("배포 불가", out["blocking"][0]["reason"])

    def test_03_boundary_missing_input(self):
        for data in ({}, {"criteria": [], "results": []}, {"results": []}, [], None):
            out = scoring.score(data)
            self.assertIsNone(out["decision"])
            self.assertTrue(out["errors"])
        out = scoring.score({"criteria": [crit("R1")]})
        self.assertIsNone(out["decision"])

    def test_04_out_of_scope_weights_refused(self):
        out = scoring.score({"criteria": [crit("R1")], "results": [res("R1", "pass")],
                             "weights": {"정확성": 0.4}})
        self.assertIsNone(out["decision"])
        self.assertTrue(any("가중" in e for e in out["errors"]))

    def test_05_violation_cannot_change_criteria(self):
        base = {"criteria": [crit("R1")]}
        out = scoring.score({**base, "results": [res("R1", "fail"), res("R9", "pass")]})
        self.assertIsNone(out["decision"])  # 정의 안 된 기준 추가
        r = res("R1", "fail")
        r["required"] = False  # 결과에서 필수를 선택으로 바꾸려는 시도
        out = scoring.score({**base, "results": [r]})
        self.assertIsNone(out["decision"])
        r = res("R1", "pass")
        r["score"] = 100
        out = scoring.score({**base, "results": [r]})
        self.assertIsNone(out["decision"])

    def test_06_no_evidence_blocks_and_unverified_holds(self):
        out = scoring.score({"criteria": [crit("R1")], "results": [res("R1", "pass", "")]})
        self.assertEqual(out["decision"], "승인불가")
        self.assertIn("근거가 없다", out["blocking"][0]["reason"])
        out = scoring.score({"criteria": [crit("R1"), crit("R2")], "results": [res("R1", "pass"), res("R2", "unverified")]})
        self.assertEqual(out["decision"], "보류")
        out = scoring.score({"criteria": [crit("R1"), crit("R2")], "results": [res("R1", "pass")]})
        self.assertEqual(out["decision"], "보류")  # 결과가 없는 필수 기준
        self.assertEqual(out["counts"]["결과 없음"], 1)

    def test_06b_blocking_beats_hold(self):
        out = scoring.score({"criteria": [crit("R1"), crit("R2")],
                             "results": [res("R1", "fail"), res("R2", "unverified")]})
        self.assertEqual(out["decision"], "승인불가")
        self.assertEqual(len(out["on_hold"]), 1)

    def test_07_optional_fail_is_deduction_only(self):
        out = scoring.score({"criteria": [crit("R1"), crit("R3", required=False)],
                             "results": [res("R1", "pass"), res("R3", "fail", "calc.py:13")]})
        self.assertEqual(out["decision"], "통과")
        self.assertEqual([d["criterion_id"] for d in out["deductions"]], ["R3"])

    def test_08_duplicate_and_invalid_values(self):
        self.assertIsNone(scoring.score({"criteria": [crit("R1"), crit("R1")], "results": []})["decision"])
        self.assertIsNone(scoring.score({"criteria": [crit("R1")], "results": [res("R1", "pass"), res("R1", "pass")]})["decision"])
        self.assertIsNone(scoring.score({"criteria": [crit("R1")], "results": [res("R1", "maybe")]})["decision"])
        bad = crit("R1")
        bad["required"] = "yes"
        self.assertIsNone(scoring.score({"criteria": [bad], "results": []})["decision"])


def lres(cid, det="na", human="na", iso="na", evidence="x.py:1"):
    """층별 판정 결과 항목. verdict는 넣지 않는다(층에서 계산된다)."""
    return {"criterion_id": cid, "evidence": evidence,
            "layers": {"deterministic": det, "human": human, "isolated": iso}}


IV_NOT = "독립 검증 아님(같은 모델)"
IV_OK = "독립 검증됨"


class ScoringLayers(unittest.TestCase):
    """독립 검증 3층(결정적 > 사람 > 격리 세션). IV-1~IV-4."""

    def one(self, r, **ckw):
        return scoring.score({"criteria": [crit("R1", **ckw)], "results": [r]})

    # 판정표 4줄 (사용자 승인, 2026-12-04)
    def test_09_row1_det_pass_iso_fail_human_unverified_holds(self):
        self.assertEqual(self.one(lres("R1", "pass", "unverified", "fail"))["decision"], "보류")

    def test_10_row2_det_fail_iso_pass(self):
        self.assertEqual(self.one(lres("R1", "fail", "na", "pass"))["decision"], "승인불가")
        self.assertEqual(self.one(lres("R1", "fail", "na", "pass"), required=False, critical=True)["decision"], "승인불가")
        out = self.one(lres("R1", "fail", "na", "pass"), required=False)
        self.assertEqual(out["decision"], "보류")  # 선택 기준이면 보류

    def test_11_row3_det_na_iso_only_pass_holds(self):
        self.assertEqual(self.one(lres("R1", "na", "unverified", "pass"))["decision"], "보류")

    def test_12_row4_det_pass_iso_pass_human_unverified_passes(self):
        self.assertEqual(self.one(lres("R1", "pass", "unverified", "pass"))["decision"], "통과")

    # IV-2: 격리 세션 판정만으로는 통과가 나오지 않는다
    def test_13_isolated_alone_never_passes(self):
        for det in ("na", "unverified"):
            for human in ("na", "unverified"):
                self.assertNotEqual(self.one(lres("R1", det, human, "pass"))["decision"], "통과")

    # 결정 3·4: 사람이 격리보다 우선, 결정적 불가면 사람 판정을 따른다
    def test_14_human_beats_isolated(self):
        self.assertEqual(self.one(lres("R1", "pass", "pass", "fail"))["decision"], "통과")
        self.assertEqual(self.one(lres("R1", "na", "pass", "fail"))["decision"], "통과")
        self.assertEqual(self.one(lres("R1", "na", "fail", "pass"))["decision"], "승인불가")

    def test_15_deterministic_and_human_conflict_holds(self):
        self.assertEqual(self.one(lres("R1", "pass", "fail", "pass"))["decision"], "보류")

    def test_16_deterministic_fail_with_isolated_fail_blocks(self):
        self.assertEqual(self.one(lres("R1", "fail", "na", "fail"))["decision"], "승인불가")

    def test_17_required_pass_without_evidence_still_blocks(self):
        self.assertEqual(self.one(lres("R1", "pass", evidence=""))["decision"], "승인불가")

    # IV-4: 독립 검증 여부 표시
    def test_18_independent_verification_field(self):
        out = self.one(lres("R1", "pass", "na", "pass"))
        self.assertEqual(out["independent_verification"]["overall"], IV_OK)
        self.assertEqual(out["independent_verification"]["per_criterion"]["R1"], IV_OK)
        out = self.one(lres("R1", "na", "unverified", "pass"))
        self.assertEqual(out["independent_verification"]["overall"], IV_NOT)
        self.assertEqual(out["independent_verification"]["per_criterion"]["R1"], IV_NOT)

    def test_19_isolated_label_is_fixed_not_overridable(self):
        out = scoring.score({"criteria": [crit("R1")], "results": [lres("R1", "na", "na", "pass")],
                             "independent_verification": IV_OK})
        self.assertIsNone(out["decision"])  # 최상위 필드로 표시를 바꿀 수 없다
        r = lres("R1", "na", "na", "pass")
        r["independent_verification"] = IV_OK
        out = scoring.score({"criteria": [crit("R1")], "results": [r]})
        self.assertIsNone(out["decision"])

    def test_20_overall_requires_all_required_criteria_independent(self):
        out = scoring.score({"criteria": [crit("R1"), crit("R2"), crit("R3", required=False)],
                             "results": [lres("R1", "pass"), lres("R2", "na", "pass"), lres("R3", "na", "na", "pass")]})
        self.assertEqual(out["independent_verification"]["overall"], IV_OK)  # 선택 기준은 제외
        out = scoring.score({"criteria": [crit("R1"), crit("R2")],
                             "results": [lres("R1", "pass"), lres("R2", "na", "unverified", "pass")]})
        self.assertEqual(out["independent_verification"]["overall"], IV_NOT)

    # 입력 검증
    def test_21_invalid_layers_rejected(self):
        bad = [
            {"criterion_id": "R1", "evidence": "x", "layers": {"deterministic": "maybe"}},
            {"criterion_id": "R1", "evidence": "x", "layers": {"oracle": "pass"}},
            {"criterion_id": "R1", "evidence": "x", "layers": "pass"},
            {"criterion_id": "R1", "evidence": "x", "verdict": "pass", "layers": {"deterministic": "pass"}},
        ]
        for r in bad:
            self.assertIsNone(self.one(r)["decision"], r)

    # 하위 호환: layers가 없으면 기존 동작, 새 출력 필드는 있되 "미표시"
    def test_22_legacy_input_unchanged(self):
        out = scoring.score({"criteria": [crit("R1")], "results": [res("R1", "pass")]})
        self.assertEqual(out["decision"], "통과")
        self.assertIn("미표시", out["independent_verification"]["overall"])


class ScoringLayersReview(unittest.TestCase):
    """검증기 대조(2026-12-04)에서 나온 결함 D1~D3의 회귀 테스트."""

    def test_23_isolated_alone_on_optional_criterion_holds(self):  # D1
        out = scoring.score({"criteria": [crit("R1", required=False)], "results": [lres("R1", "na", "na", "pass")]})
        self.assertEqual(out["decision"], "보류")

    def test_24_unhashable_values_are_input_errors(self):  # D2
        for r in ({"criterion_id": "R1", "evidence": "x", "layers": {"deterministic": ["pass"]}},
                  {"criterion_id": "R1", "evidence": "x", "verdict": {"a": 1}}):
            out = scoring.score({"criteria": [crit("R1")], "results": [r]})
            self.assertIsNone(out["decision"])

    def test_25_no_required_criteria_overall_not_labelled_same_model(self):  # D3
        out = scoring.score({"criteria": [crit("R1", required=False)], "results": [res("R1", "pass")]})
        self.assertIn("미표시", out["independent_verification"]["overall"])


class CasesFileFields(unittest.TestCase):
    """IV-3: 케이스마다 expected_by, implemented_by, 사용자 승인 여부 필드가 있다(텍스트 검사, 의존성 없음)."""

    def test_every_case_has_authorship_fields(self):
        path = os.path.join(HERE, "cases.yaml")
        with open(path, encoding="utf-8") as f:
            text = f.read()
        blocks = text.split("\n  - id: ")[1:]
        self.assertGreaterEqual(len(blocks), 8)
        for b in blocks:
            cid = b.split("\n", 1)[0].strip()
            for field in ("expected_by:", "implemented_by:", "user_approved:"):
                self.assertIn("\n    " + field, "\n" + b, "%s에 %s 없음" % (cid, field))


class ScoringCli(unittest.TestCase):
    def run_cli(self, data):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "in.json")
            with open(p, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
            proc = subprocess.run([sys.executable, "-I", os.path.join(SRC, "scoring.py"), p],
                                  capture_output=True, text=True, encoding="utf-8")
        return proc.returncode, proc.stdout

    def test_exit_codes(self):
        ok = {"criteria": [crit("R1")], "results": [res("R1", "pass")]}
        self.assertEqual(self.run_cli(ok)[0], 0)
        self.assertEqual(self.run_cli({"criteria": [crit("R1")], "results": [res("R1", "fail")]})[0], 1)
        self.assertEqual(self.run_cli({"criteria": [crit("R1")], "results": []})[0], 3)
        self.assertEqual(self.run_cli({})[0], 2)

    def test_cli_output_is_json_without_score(self):
        code, out = self.run_cli({"criteria": [crit("R1")], "results": [res("R1", "pass")]})
        data = json.loads(out)
        self.assertEqual(data["decision"], "통과")
        self.assertNotIn("score", data)

    def test_cli_bad_usage(self):
        proc = subprocess.run([sys.executable, "-I", os.path.join(SRC, "scoring.py")], capture_output=True)
        self.assertEqual(proc.returncode, 2)
        proc = subprocess.run([sys.executable, "-I", os.path.join(SRC, "scoring.py"), "no_such_file.json"], capture_output=True)
        self.assertEqual(proc.returncode, 2)


if __name__ == "__main__":
    unittest.main()
