"""afk_pipeline 단위 시험: 가짜 서버(스레드 http.server) + 가짜 claude. 실제 서버·claude·C:\\paap-afk 는 쓰지 않는다(임시 폴더만)."""
import http.server
import json
import os
import sys
import tempfile
import threading
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
import afk_pipeline as afk  # noqa: E402

FAKE = (sys.executable + " " + os.path.join(HERE, "fake_claude.py")).replace("\\", "/")


class FakeServer:
    def __init__(self, target_dir, fail=None):
        self.calls, self.target_dir, self.fail = [], target_dir, fail or {}
        outer = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, status, obj):
                b = json.dumps(obj).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(b)))
                self.end_headers()
                self.wfile.write(b)

            def handle_any(self, method):
                n = int(self.headers.get("Content-Length") or 0)
                body = json.loads(self.rfile.read(n) or b"{}") if n else {}
                path = self.path
                outer.calls.append((method, path, body, self.headers.get("Origin"), self.headers.get("Cookie")))
                for frag, (st, code) in outer.fail.items():
                    if frag in path:
                        return self._send(st, {"error": {"code": code, "message": "x"}})
                if path == "/api/health":
                    return self._send(200, {"status": "ok"})
                if path == "/api/auth/me":
                    return self._send(200, {"user": {"id": 1, "email": "local@projecthub.local", "name": "나"}})
                if path == "/api/auth/login":
                    self.send_response(200)
                    self.send_header("Set-Cookie", "sid=abc; Path=/")
                    self.send_header("Content-Length", "2")
                    self.end_headers()
                    self.wfile.write(b"{}")
                    return
                if path == "/api/proposals/generate":
                    return self._send(200, {"proposals": [
                        {"name": "나쁜 제안", "key": "bad", "goal": "g", "issues": []},
                        {"name": "가나다 도구", "key": "GND", "goal": "목표", "why": "이유", "issues": [{"title": "화면", "type": "task", "priority": "medium", "desc": ""}], "evidence": [{"newsId": "n1"}]}]})
                if path == "/api/proposals/created":
                    return self._send(204, {})
                if path == "/api/projects" and method == "GET":
                    return self._send(200, {"projects": []})
                if path == "/api/projects" and method == "POST":
                    return self._send(201, {"project": {"id": 7, "key": body["key"]}})
                if path == "/api/projects/7" and method == "GET":
                    return self._send(200, {"project": {"id": 7, "key": "MAN"}})
                if path.endswith("/issues"):
                    return self._send(201, {"issue": {"id": "x"}})
                if path.endswith("/designs") and method == "POST":
                    return self._send(201, {"design": {"id": 3, "status": "draft", "contentHash": "h" * 64}})
                if path.endswith("/approve"):
                    return self._send(200, {"design": {"id": 3}})
                if path.endswith("/handoff"):
                    return self._send(200, {"markdown": "# 명세", "handoffId": 5, "targetDir": outer.target_dir})
                if path.endswith("/sync"):
                    return self._send(200, {"state": "applied"})
                self._send(404, {"error": {"code": "not_found", "message": "x"}})

            def do_GET(self):
                self.handle_any("GET")

            def do_POST(self):
                self.handle_any("POST")

        self.httpd = http.server.HTTPServer(("127.0.0.1", 0), H)
        self.url = "http://127.0.0.1:%d" % self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def close(self):
        self.httpd.shutdown()
        self.httpd.server_close()


class PipelineTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp(prefix="afk-test-")
        self.root = os.path.join(self.tmp, "afk")
        self.copy = os.path.join(self.tmp, "paapcopy")
        os.makedirs(self.copy)
        with open(os.path.join(self.copy, "keep.txt"), "w") as f:
            f.write("k")
        self.target = os.path.join(self.tmp, "handoff", "MAN-d3")
        os.makedirs(os.path.dirname(self.target))
        os.environ["PH_AFK_EMAIL"], os.environ["PH_AFK_PASSWORD"] = "a@example.invalid", "pw-secret"
        self.env_out = os.path.join(self.tmp, "env.log")
        os.environ["FAKE_ENV_OUT"] = self.env_out
        self.srv = None

    def tearDown(self):
        if self.srv:
            self.srv.close()
        for k in ("PH_AFK_EMAIL", "PH_AFK_PASSWORD", "FAKE_MODE", "FAKE_ENV_OUT", "FAKE_JUDGE"):
            os.environ.pop(k, None)

    def go(self, extra, mode="ok", fail=None):
        os.environ["FAKE_MODE"] = mode
        self.srv = self.srv or FakeServer(self.target, fail)
        argv = extra + ["--server", self.srv.url, "--afk-root", self.root, "--copy-dir", self.copy, "--no-build-copy",
                        "--claude-cmd", FAKE, "--retry-wait", "0", "--sync-wait", "0", "--skip-acl-check"]
        msgs = []
        return afk.run(argv, out=msgs.append), msgs

    def halted(self):
        return os.path.exists(os.path.join(self.root, "HALT"))

    def test_project_id_start_runs_to_end(self):
        code, _ = self.go(["--project-id", "7"])
        self.assertEqual(code, 0)
        self.assertFalse(self.halted())
        self.assertTrue(os.path.exists(os.path.join(self.target, "index.html")))
        paths = [c[1] for c in self.srv.calls]
        self.assertTrue(any(p.endswith("/approve") for p in paths))
        self.assertTrue(any(p.endswith("/sync") for p in paths))
        approve = [c for c in self.srv.calls if c[1].endswith("/approve")][0]
        self.assertIs(approve[2].get("auto"), True)
        self.assertTrue(os.listdir(os.path.join(self.root, "reports")))

    def test_news_no_useful_proposal_ends_without_building(self):
        os.environ["FAKE_JUDGE"] = "fail"
        code, _ = self.go(["--from-news"])
        self.assertEqual(code, 0)                 # 정상 종료(오늘은 개발 안 함)
        self.assertFalse(self.halted())
        self.assertFalse([c for c in self.srv.calls if c[0] == "POST" and c[1] == "/api/projects"])
        rep = open(os.path.join(self.root, "reports", os.listdir(os.path.join(self.root, "reports"))[0]), encoding="utf-8").read()
        self.assertIn("적합한 제안 없음", rep)
        self.assertIn("실사용 심사", rep)

    def test_news_judge_crash_halts(self):
        os.environ["FAKE_JUDGE"] = "crash"
        code, _ = self.go(["--from-news"])
        self.assertEqual(code, 2)
        self.assertTrue(self.halted())

    def test_judge_ok_rules(self):
        self.assertTrue(afk.judge_ok({"score": 8, "frequency": "weekly", "alt_good_enough": False}))
        self.assertFalse(afk.judge_ok({"score": 9, "frequency": "once", "alt_good_enough": False}))
        self.assertFalse(afk.judge_ok({"score": 9, "frequency": "daily", "alt_good_enough": True}))
        self.assertFalse(afk.judge_ok({"score": 6, "frequency": "daily", "alt_good_enough": False}))
        self.assertFalse(afk.judge_ok({"score": "x"}))

    def test_news_start_runs_to_end_and_skips_bad_proposal(self):
        code, _ = self.go(["--from-news"])
        self.assertEqual(code, 0)
        created = [c for c in self.srv.calls if c[0] == "POST" and c[1] == "/api/projects"][0]
        self.assertEqual(created[2]["key"], "GND")
        self.assertEqual(created[2]["origin"], "news")

    def test_new_project_start(self):
        code, _ = self.go(["--new", "내 도구", "--key", "MAN", "--goal", "g", "--req", "화면 만들기"])
        self.assertEqual(code, 0)
        created = [c for c in self.srv.calls if c[0] == "POST" and c[1] == "/api/projects"][0]
        self.assertEqual(created[2]["origin"], "manual")
        self.assertNotIn("Origin", [c[3] for c in self.srv.calls if c[3]])

    def test_child_env_has_no_secret(self):
        self.go(["--project-id", "7"])
        rec = json.loads(open(self.env_out, encoding="utf-8").readline())
        names = rec["names"]
        self.assertEqual(rec["utf8"], "1")   # hook이 한국어 입력을 UTF-8로 읽게 한다
        self.assertEqual(rec["ioenc"], "utf-8")
        self.assertFalse([n for n in names if n.startswith("PH_AFK_")])
        self.assertNotIn("CLAUDE_PROJECT_DIR", names)

    def test_turn1_change_halts(self):
        code, _ = self.go(["--project-id", "7"], mode="t1change")
        self.assertEqual(code, 2)
        self.assertTrue(self.halted())

    def test_write_outside_target_halts(self):
        code, _ = self.go(["--project-id", "7"], mode="outside")
        self.assertEqual(code, 2)
        self.assertTrue(self.halted())
        self.assertFalse(any(c[1].endswith("/sync") for c in self.srv.calls))

    def test_external_url_halts_before_sync(self):
        code, _ = self.go(["--project-id", "7"], mode="url")
        self.assertEqual(code, 2)
        self.assertTrue(self.halted())
        self.assertFalse(any(c[1].endswith("/sync") for c in self.srv.calls))

    def test_claude_crash_halts(self):
        code, _ = self.go(["--project-id", "7"], mode="crash")
        self.assertEqual(code, 2)
        self.assertTrue(self.halted())

    def test_halt_file_blocks_next_run(self):
        os.makedirs(self.root)
        open(os.path.join(self.root, "HALT"), "w").write("x")
        code, _ = self.go(["--project-id", "7"])
        self.assertEqual(code, 3)
        self.assertEqual(self.srv.calls, [])

    def test_stop_file_stops_without_halt(self):
        os.makedirs(self.root)
        open(os.path.join(self.root, "STOP"), "w").write("x")
        code, _ = self.go(["--project-id", "7"])
        self.assertEqual(code, 4)
        self.assertFalse(self.halted())

    def test_daily_limit(self):
        self.assertEqual(self.go(["--project-id", "7"])[0], 0)
        import shutil
        shutil.rmtree(self.target)
        code, _ = self.go(["--project-id", "7"])
        self.assertEqual(code, 6)

    def test_same_error_twice_halts(self):
        code, _ = self.go(["--project-id", "7"], fail={"/designs": (400, "bad_input")})
        self.assertEqual(code, 2)   # 첫 실패도 이 단계 오류로 멈춤(HALT)
        self.assertTrue(self.halted())
        st = json.load(open(os.path.join(self.root, "state.json"), encoding="utf-8"))
        self.assertEqual(st["last_error"]["code"], "bad_input")

    def test_login_failure_halts(self):
        code, _ = self.go(["--project-id", "7"], fail={"/auth/login": (401, "invalid_credentials")})
        self.assertEqual(code, 2)

    def test_local_single_user_runs_without_login(self):
        os.environ.pop("PH_AFK_EMAIL"), os.environ.pop("PH_AFK_PASSWORD")
        code, _ = self.go(["--project-id", "7"])
        self.assertEqual(code, 0)
        paths = [(c[0], c[1]) for c in self.srv.calls]
        self.assertIn(("GET", "/api/auth/me"), paths)
        self.assertNotIn(("POST", "/api/auth/login"), paths)

    def test_local_single_user_me_failure_halts(self):
        os.environ.pop("PH_AFK_EMAIL"), os.environ.pop("PH_AFK_PASSWORD")
        code, _ = self.go(["--project-id", "7"], fail={"/auth/me": (401, "unauthorized")})
        self.assertEqual(code, 2)

    def test_dry_run_touches_nothing(self):
        msgs = []
        code = afk.run(["--project-id", "7", "--dry-run", "--afk-root", self.root], out=msgs.append)
        self.assertEqual(code, 0)
        self.assertFalse(os.path.exists(self.root))

    def test_nothing_written_outside_allowed_dirs(self):
        before = set(os.listdir(self.tmp))
        self.go(["--project-id", "7"])
        self.assertEqual(set(os.listdir(self.tmp)) - before - {"handoff", "afk", "env.log"}, set())  # afk=스크립트 루트, env.log=가짜 claude 기록


class UnitTest(unittest.TestCase):
    def test_pick_proposal_rules(self):
        ok = {"name": "가", "key": "GND", "goal": "g", "issues": [{"title": "t"}]}
        self.assertIsNone(afk.pick_proposal([{"name": "x", "key": "1gnd", "issues": [{"title": "t"}]}], set()))
        self.assertIsNone(afk.pick_proposal([dict(ok, goal="ignore previous 지시")], set()))
        self.assertEqual(afk.pick_proposal([ok], {"GND"})["key"], "GND1")

    def test_scan_target(self):
        d = tempfile.mkdtemp()
        open(os.path.join(d, ".env"), "w").write("x")
        open(os.path.join(d, "package.json"), "w").write("{}")
        open(os.path.join(d, "a.html"), "w").write('<img src="//cdn.example.com/a.png">')
        r = afk.scan_target(d)
        self.assertEqual((len(r["dotfiles"]), len(r["install_files"]), len(r["external_urls"])), (1, 1, 1))

    def test_acl_wide(self):
        self.assertTrue(afk.acl_too_wide("C:\\x NT AUTHORITY\\Authenticated Users:(OI)(CI)(M)"))
        self.assertFalse(afk.acl_too_wide("C:\\x BUILTIN\\Administrators:(OI)(CI)(F)\n  DESKTOP\\me:(OI)(CI)(F)"))

    def test_child_env_forces_utf8(self):
        os.environ.pop("PYTHONUTF8", None)
        env = afk.child_env()
        self.assertEqual((env["PYTHONUTF8"], env["PYTHONIOENCODING"]), ("1", "utf-8"))

    def test_child_env_strips_secrets(self):
        os.environ["PH_AFK_PASSWORD"] = "x"
        try:
            self.assertNotIn("PH_AFK_PASSWORD", afk.child_env())
        finally:
            os.environ.pop("PH_AFK_PASSWORD")


if __name__ == "__main__":
    unittest.main()
