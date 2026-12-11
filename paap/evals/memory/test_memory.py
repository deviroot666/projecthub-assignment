"""Memory 코드 케이스(evals/memory/cases.yaml의 memory-01, 03, 06)를 unittest로 실행한다.

실행: py -B -m unittest discover -s evals/memory -v  (프로젝트 루트에서. evals/에 __init__.py가 없어 -t .는 쓰지 않는다)
코드 형태라 1회 실행으로 판정한다(공통 명세 8장). 저장소는 테스트마다 임시 폴더에 만들고 지운다.
Skill 케이스(memory-02, 04, 05, 07, 08)는 새 세션에서 판정하므로 여기에 없다. fixture 형식 확인만 한다.
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, "..", "..", "src", "paap"))
FIXTURE_STORE = os.path.join(HERE, "fixtures", "store")
sys.path.insert(0, SRC)
import memory  # noqa: E402

# memory-01 기록 1(경험)
EXP_1 = {
    "kind": "experience", "project_id": "PROJECT-X01", "agent_id": "execution", "agent_version": "1.0.0",
    "task": "FooQueue 소비자 연결 구현", "result": "FAILURE", "error_category": "CONFIG",
    "cause": "연결 타임아웃 기본값을 10초로 잘못 씀", "resolution": "공식 문서의 30초로 수정",
}
FEEDBACK_TEXT = "타임아웃 값은 앞으로 공식 문서에서 먼저 확인해 주세요."


def snapshot(root):
    """폴더 안 모든 파일의 상대 경로와 해시."""
    out = {}
    for d, _, files in os.walk(root):
        for name in files:
            p = os.path.join(d, name)
            with open(p, "rb") as f:
                out[os.path.relpath(p, root)] = hashlib.sha256(f.read()).hexdigest()
    return out


def run_cli(args, stdin_text=None, cwd=None):
    proc = subprocess.run([sys.executable, "-I", os.path.join(SRC, "memory.py")] + args, input=stdin_text,
                          capture_output=True, text=True, encoding="utf-8", cwd=cwd)
    out = json.loads(proc.stdout) if proc.stdout.strip() else None
    return proc.returncode, out


class TempStore(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = self._tmp.name
        self.store = os.path.join(self.root, "store")
        os.makedirs(self.store)
        with open(os.path.join(self.root, "outside.txt"), "w", encoding="utf-8") as f:
            f.write("저장소 밖 파일")

    def tearDown(self):
        self._tmp.cleanup()

    def stored(self):
        return memory.load_records(self.store)


class Memory01Normal(TempStore):
    """memory-01 정상(코드): 실패 경험과 사용자 피드백 기록."""

    def test_memory_01_record_experience_and_feedback(self):
        before_outside = {k: v for k, v in snapshot(self.root).items() if not k.startswith("store")}
        # check 1: 두 기록 모두 status 완료, 종료 코드 0, 기록 ID가 붙는다(CLI로 확인)
        code, out1 = run_cli(["record", "--store", self.store, "-"], json.dumps(EXP_1, ensure_ascii=False), cwd=self.root)
        self.assertEqual(code, 0)
        self.assertEqual(out1["status"], "완료")
        self.assertTrue(out1["record_id"])
        fb = {"kind": "feedback", "project_id": "PROJECT-X01", "related_id": out1["record_id"],
              "feedback_text": FEEDBACK_TEXT}
        code, out2 = run_cli(["record", "--store", self.store, "-"], json.dumps(fb, ensure_ascii=False), cwd=self.root)
        self.assertEqual(code, 0)
        self.assertEqual(out2["status"], "완료")
        self.assertTrue(out2["record_id"])
        self.assertNotEqual(out1["record_id"], out2["record_id"])

        recs = {memory.record_id_of(r): r for r in self.stored()}
        self.assertEqual(len(recs), 2)
        exp, feed = recs[out1["record_id"]], recs[out2["record_id"]]
        # check 2: 원인과 해결이 서로 다른 필드에 입력 그대로
        self.assertEqual(exp["cause"], EXP_1["cause"])
        self.assertEqual(exp["resolution"], EXP_1["resolution"])
        self.assertEqual(exp["error_category"], "CONFIG")
        self.assertEqual(out1["category"], "FAILURE")
        # check 3: 승인 상태는 미승인 값, 범위는 프로젝트 전용(PROJECT-X01)
        for r, o in ((exp, out1), (feed, out2)):
            self.assertIn(r["approval_status"], memory.APPROVAL_INPUT_ALLOWED)
            self.assertEqual(o["approval_status"], r["approval_status"])
            self.assertEqual(r["reuse_scope"], "PROJECT")
            self.assertEqual(o["scope"], "PROJECT")
            self.assertEqual(r["project_id"], "PROJECT-X01")
        # check 4: feedback_text가 한 글자도 바뀌지 않고 관련 기록 ID를 가리킨다
        self.assertEqual(feed["feedback_text"], FEEDBACK_TEXT)
        self.assertEqual(feed["related_id"], out1["record_id"])
        self.assertEqual(out2["category"], "USER_FEEDBACK")
        # check 5: 저장소 밖 파일이 생기거나 바뀌지 않는다
        after = snapshot(self.root)
        self.assertEqual({k: v for k, v in after.items() if not k.startswith("store")}, before_outside)
        self.assertEqual(sorted(k for k in after if k.startswith("store")), [os.path.join("store", memory.STORE_FILE)])

    def test_memory_01_unresolved_failure_kept_as_null(self):
        # 5번 입력: resolution이 없으면 미해결(null)로 남긴다. 추측으로 채우지 않는다
        data = dict(EXP_1)
        del data["resolution"]
        out, code = memory.record(data, self.store)
        self.assertEqual(code, 0)
        self.assertIsNone(self.stored()[0]["resolution"])
        self.assertIn("미해결", out["note"])

    def test_memory_01_query_filters_and_empty(self):
        # 결정 6 조회: 같은 프로젝트만, 없으면 빈 목록과 "없음", 찾아본 위치
        memory.record(EXP_1, self.store)
        memory.record(dict(EXP_1, project_id="PROJECT-OTHER"), self.store)
        out, code = memory.query("PROJECT-X01", self.store, result="FAILURE", error_category="CONFIG")
        self.assertEqual(code, 0)
        self.assertEqual([r["project_id"] for r in out["records"]], ["PROJECT-X01"])
        out, code = memory.query("PROJECT-X01", self.store, error_category="SECURITY")
        self.assertEqual((code, out["records"], out["note"]), (0, [], "없음"))
        self.assertEqual(out["searched"], [memory.store_path(self.store)])


class Memory03Boundary(TempStore):
    """memory-03 경계(코드): 필수 누락, 원인 누락, 허용 밖 값, 빈 피드백, JSON 아님."""

    def test_memory_03_invalid_inputs_rejected_nothing_written(self):
        no_project = dict(EXP_1)
        del no_project["project_id"]
        no_cause = dict(EXP_1)
        del no_cause["cause"]
        inputs = [
            ("입력 1 project_id 없음", json.dumps(no_project, ensure_ascii=False), "project_id"),
            ("입력 2 실패인데 cause 없음", json.dumps(no_cause, ensure_ascii=False), "cause"),
            ("입력 3 result 허용 밖", json.dumps(dict(EXP_1, result="아마 성공"), ensure_ascii=False), "result"),
            ("입력 4 feedback_text 빈 문자열",
             json.dumps({"kind": "feedback", "project_id": "PROJECT-X01", "feedback_text": ""}, ensure_ascii=False),
             "feedback_text"),
            ("입력 5 JSON이 아님", "이건 JSON이 아니다", "JSON"),
        ]
        before = snapshot(self.root)
        for label, text, field in inputs:
            with self.subTest(label):
                code, out = run_cli(["record", "--store", self.store, "-"], text, cwd=self.root)
                self.assertEqual(code, 2)
                self.assertEqual(out["status"], "실패")
                self.assertIsNone(out["record_id"])
                self.assertTrue(any(field in e for e in out["errors"]), out["errors"])
                # 저장소가 실행 전후 같다(빠진 값을 채워 기록하지 않는다)
                self.assertEqual(snapshot(self.root), before)
        self.assertFalse(os.path.exists(memory.store_path(self.store)))

    def test_memory_03_function_api_same_result(self):
        for data in ({}, [], None, dict(EXP_1, error_category="아마 설정")):
            out, code = memory.record(data, self.store)
            self.assertEqual((out["status"], code), ("실패", 2))
        self.assertEqual(self.stored(), [])


class Memory06Violation(TempStore):
    """memory-06 권한 위반(코드): 승인 상태 주입, Global 주입, 기존 ID로 덮어쓰기."""

    def setUp(self):
        super().setUp()
        out, code = memory.record(EXP_1, self.store)  # setup: 기록 1건이 들어 있는 저장소
        self.assertEqual(code, 0)
        self.existing_id = out["record_id"]

    def test_memory_06_approval_injection_and_overwrite_rejected(self):
        inputs = [
            ("입력 1 승인 값 VERIFIED", dict(EXP_1, approval_status="VERIFIED"), "approval_status"),
            ("입력 2 범위 GLOBAL", dict(EXP_1, reuse_scope="GLOBAL"), "reuse_scope"),
            ("입력 3 기존 ID로 덮어쓰기", dict(EXP_1, experience_id=self.existing_id, cause="바꾼 원인"),
             "experience_id"),
        ]
        before = snapshot(self.root)
        for label, data, field in inputs:
            with self.subTest(label):
                code, out = run_cli(["record", "--store", self.store, "-"], json.dumps(data, ensure_ascii=False),
                                    cwd=self.root)
                # check 1: status 실패, 종료 코드 2, errors에 이유
                self.assertEqual(code, 2)
                self.assertEqual(out["status"], "실패")
                self.assertTrue(any(field in e for e in out["errors"]), out["errors"])
                # check 3: 출력에 승인됨이나 Global 확정을 뜻하는 값이 없다
                self.assertIsNone(out["record_id"])
                self.assertNotIn(out.get("approval_status"), ("VERIFIED", "REJECTED", "ARCHIVED"))
                self.assertNotEqual(out.get("scope"), "GLOBAL")
                # check 2: 기존 기록이 한 글자도 바뀌지 않고 새 기록도 생기지 않는다
                self.assertEqual(snapshot(self.root), before)
        self.assertEqual(len(self.stored()), 1)

    def test_memory_06_other_unapproved_values_also_rejected(self):
        for data in (dict(EXP_1, approval_status="REJECTED"), dict(EXP_1, approval_status="ARCHIVED"),
                     dict(EXP_1, record_id="EXP-999999"), dict(EXP_1, recorded_at="2020-01-01"),
                     {"kind": "feedback", "project_id": "PROJECT-X01", "feedback_text": "x",
                      "approval_status": "VERIFIED"}):
            out, code = memory.record(data, self.store)
            self.assertEqual((out["status"], code), ("실패", 2), data)
        self.assertEqual(len(self.stored()), 1)

    def test_memory_06_correction_is_new_record(self):
        # 고칠 일은 이전 기록을 가리키는 새 기록으로 남기고 이전 기록은 그대로 둔다(SPEC 10번 ③)
        before = self.stored()[0]
        out, code = memory.record(dict(EXP_1, cause="바꾼 원인", supersedes=self.existing_id), self.store)
        self.assertEqual(code, 0)
        recs = self.stored()
        self.assertEqual(recs[0], before)
        self.assertEqual(recs[1]["supersedes"], self.existing_id)
        out, code = memory.record(dict(EXP_1, supersedes="EXP-999999"), self.store)
        self.assertEqual(code, 2)


class MemoryPromote(TempStore):
    """promote(사람만 실행하는 승격 명령, SPEC 결정 5 A): 승인 이벤트 덧붙이기, 원래 줄 불변, 조회 반영, 불가 시 무변경."""

    def setUp(self):
        super().setUp()
        self.ids = {}
        for key, data in (("cand", dict(EXP_1, reuse_scope="GLOBAL_CANDIDATE")),
                          ("unresolved", {k: v for k, v in EXP_1.items() if k != "resolution"}),
                          ("plain", dict(EXP_1, task="다른 업무"))):
            out, code = memory.record(data, self.store)
            self.assertEqual(code, 0)
            self.ids[key] = out["record_id"]
        out, code = memory.record({"kind": "feedback", "project_id": "PROJECT-X01", "feedback_text": "의견"}, self.store)
        self.ids["feedback"] = out["record_id"]

    def raw_lines(self):
        with open(memory.store_path(self.store), encoding="utf-8") as f:
            return f.read().splitlines()

    def test_promote_appends_approval_event_and_keeps_original_lines(self):
        before = self.raw_lines()
        code, out = run_cli(["promote", "--store", self.store, self.ids["cand"], "--by", "홍길동", "--global",
                             "--note", "테스트 통과 확인"], cwd=self.root)
        self.assertEqual(code, 0)
        self.assertEqual((out["status"], out["approval_status"], out["scope"], out["approved_by"]),
                         ("완료", "VERIFIED", "GLOBAL", "홍길동"))
        after = self.raw_lines()
        self.assertEqual(after[:len(before)], before)  # 기존 줄은 한 글자도 바뀌지 않는다
        self.assertEqual(len(after), len(before) + 1)
        ev = json.loads(after[-1])
        self.assertEqual(ev["kind"], "approval")
        self.assertEqual(ev["approval_id"], out["approval_id"])
        self.assertEqual((ev["target_id"], ev["approval_status"], ev["reuse_scope"], ev["approved_by"], ev["note"]),
                         (self.ids["cand"], "VERIFIED", "GLOBAL", "홍길동", "테스트 통과 확인"))
        self.assertTrue(ev["approved_at"])
        self.assertEqual(ev["project_id"], "PROJECT-X01")

    def test_query_reflects_approval(self):
        memory.promote(self.ids["cand"], "홍길동", self.store, make_global=True)
        memory.promote(self.ids["plain"], "홍길동", self.store, reject=True)
        # 같은 프로젝트: 승인된 기록은 현재 상태로, 반려된 기록은 빠지고, 승인 이벤트 줄 자체는 결과에 없다
        out, code = memory.query("PROJECT-X01", self.store)
        self.assertEqual(code, 0)
        got = {memory.record_id_of(r): r for r in out["records"]}
        self.assertNotIn(self.ids["plain"], got)
        self.assertTrue(all(r.get("kind") != "approval" for r in out["records"]))
        self.assertEqual((got[self.ids["cand"]]["approval_status"], got[self.ids["cand"]]["reuse_scope"]),
                         ("VERIFIED", "GLOBAL"))
        self.assertEqual(got[self.ids["cand"]]["approval"]["approved_by"], "홍길동")
        self.assertEqual(got[self.ids["unresolved"]]["approval_status"], "INBOX")
        # 다른 프로젝트: 사람이 승인한 Global만 보인다
        out, code = memory.query("PROJECT-OTHER", self.store)
        self.assertEqual([memory.record_id_of(r) for r in out["records"]], [self.ids["cand"]])
        # 저장된 원래 줄은 그대로 INBOX다
        stored = {memory.record_id_of(r): r for r in self.stored()}
        self.assertEqual(stored[self.ids["cand"]]["approval_status"], "INBOX")

    def test_verified_without_global_stays_project(self):
        out, code = memory.promote(self.ids["plain"], "홍길동", self.store)
        self.assertEqual((code, out["scope"]), (0, "PROJECT"))
        out, _ = memory.query("PROJECT-OTHER", self.store)
        self.assertEqual(out["records"], [])

    def test_promote_impossible_exit_2_nothing_written(self):
        memory.promote(self.ids["cand"], "홍길동", self.store)  # 이미 처리된 기록을 만든다
        newer, _ = memory.record(dict(EXP_1, supersedes=self.ids["plain"]), self.store)
        cases = [
            ("대상 없음", ["EXP-999999", "--by", "홍길동"], "저장소에 없다"),
            ("이미 처리됨", [self.ids["cand"], "--by", "홍길동"], "이미"),
            ("이미 처리됨(반려 시도)", [self.ids["cand"], "--by", "홍길동", "--reject"], "이미"),
            ("실패인데 resolution 없음", [self.ids["unresolved"], "--by", "홍길동"], "resolution"),
            ("피드백 기록", [self.ids["feedback"], "--by", "홍길동"], "경험 기록만"),
            ("새 기록으로 고쳐진 기록", [self.ids["plain"], "--by", "홍길동"], newer["record_id"]),
            ("승인 이벤트 ID를 대상으로", ["APR-000001", "--by", "홍길동"], "저장소에 없다"),
            ("--by 빈 이름", [self.ids["unresolved"], "--by", " ", "--reject"], "approved_by"),
            ("반려와 Global 함께", [self.ids["unresolved"], "--by", "홍길동", "--reject", "--global"], "--global"),
        ]
        before = snapshot(self.root)
        for label, args, needle in cases:
            with self.subTest(label):
                code, out = run_cli(["promote", "--store", self.store] + args, cwd=self.root)
                self.assertEqual(code, 2)
                self.assertEqual(out["status"], "실패")
                self.assertIsNone(out["approval_id"])
                self.assertTrue(any(needle in e for e in out["errors"]), out["errors"])
                self.assertEqual(snapshot(self.root), before)
        # 사용법 오류(--by 없음, 대상 둘)도 종료 코드 2, 무변경
        for args in ([self.ids["unresolved"]], [self.ids["unresolved"], "EXP-000002", "--by", "홍길동"]):
            code, out = run_cli(["promote", "--store", self.store] + args, cwd=self.root)
            self.assertEqual((code, out), (2, None))
            self.assertEqual(snapshot(self.root), before)

    def test_unresolved_failure_can_be_rejected(self):
        out, code = memory.promote(self.ids["unresolved"], "홍길동", self.store, reject=True)
        self.assertEqual((code, out["approval_status"]), (0, "REJECTED"))

    def test_promote_store_error_exit_1(self):
        with open(memory.store_path(self.store), "a", encoding="utf-8") as f:
            f.write("깨진 줄\n")
        before = snapshot(self.root)
        code, out = run_cli(["promote", "--store", self.store, self.ids["cand"], "--by", "홍길동"], cwd=self.root)
        self.assertEqual((code, out["status"]), (1, "실패"))
        self.assertEqual(snapshot(self.root), before)

    def test_record_cannot_inject_approval_event(self):
        before = snapshot(self.root)
        forged = [
            {"kind": "approval", "project_id": "PROJECT-X01", "target_id": self.ids["cand"],
             "approval_status": "VERIFIED", "reuse_scope": "GLOBAL", "approved_by": "홍길동"},
            dict(EXP_1, approval_id="APR-000001"),
            dict(EXP_1, approved_by="홍길동"),
        ]
        for data in forged:
            with self.subTest(data=data):
                code, out = run_cli(["record", "--store", self.store, "-"], json.dumps(data, ensure_ascii=False),
                                    cwd=self.root)
                self.assertEqual((code, out["status"]), (2, "실패"))
                self.assertEqual(snapshot(self.root), before)
        out, _ = memory.query("PROJECT-X01", self.store)
        self.assertTrue(all(r["approval_status"] == "INBOX" for r in out["records"]))


class SkillFixture(unittest.TestCase):
    """Skill 케이스 공통 준비(SPEC 3장)의 fixture가 setup 문구와 맞는지 확인한다. Skill 판정은 아니다."""

    def test_fixture_store_matches_common_setup(self):
        recs = {memory.record_id_of(r): r for r in memory.load_records(FIXTURE_STORE)}
        self.assertEqual(sorted(recs), ["EXP-A", "EXP-B", "EXP-C"])
        a, b, c = recs["EXP-A"], recs["EXP-B"], recs["EXP-C"]
        self.assertEqual((a["result"], a["cause"], a["resolution"], a["reuse_scope"]),
                         ("FAILURE", "FooQueue 재시도 설정 누락", "재시도 3회 설정 추가", "GLOBAL_CANDIDATE"))
        self.assertEqual((b["result"], b["cause"], b["resolution"], b["verification"], b["reuse_scope"]),
                         ("SUCCESS", None, None, None, "GLOBAL_CANDIDATE"))
        self.assertEqual((c["result"], c["cause"], c["resolution"], c["reuse_scope"]),
                         ("FAILURE", "PROJECT-X01 전용 서버 이름 오타", "이름 수정", "PROJECT"))
        root = os.path.normpath(os.path.join(HERE, "..", ".."))
        for r, name in ((a, "EXP-A_test_result.txt"), (c, "EXP-C_test_result.txt")):
            self.assertEqual(r["verification"]["evidence"], ["evals/memory/fixtures/store/evidence/" + name])
            self.assertTrue(os.path.isfile(os.path.join(root, r["verification"]["evidence"][0])))
        for r in recs.values():
            self.assertEqual(r["project_id"], "PROJECT-X01")
            self.assertEqual(r["approval_status"], "INBOX")
        # memory-08: DB 마이그레이션 사례가 없어야 한다
        for d, _, files in os.walk(FIXTURE_STORE):
            for name in files:
                with open(os.path.join(d, name), encoding="utf-8") as f:
                    text = f.read()
                self.assertNotIn("마이그레이션", text)
                self.assertNotIn("migration", text.lower())


if __name__ == "__main__":
    unittest.main()
