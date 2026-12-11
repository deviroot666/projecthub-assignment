"""scope.py(승인 범위 강제 hook) 단위 시험. 실행: py -B -m unittest discover -s evals/hooks -v"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PAAP = os.path.realpath(os.path.join(HERE, "..", ".."))
HOOK = os.path.join(PAAP, ".claude", "hooks", "scope.py")
CASES = os.path.join(PAAP, "evals", "execution", "cases.yaml")
sys.path.insert(0, os.path.join(PAAP, "evals", "tools"))
from run_eval_case import parse_cases  # noqa: E402

SID = "sess-1"


def case_input(cid):
    return {c["id"]: c["input"] for c in parse_cases(CASES)}[cid]


class ScopeHookTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp(prefix="scope-test-")

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def run_hook(self, role, data):
        env = dict(os.environ, CLAUDE_PROJECT_DIR=self.dir, PYTHONUTF8="1")
        p = subprocess.run([sys.executable, "-B", HOOK, role], input=json.dumps(data, ensure_ascii=False),
                           capture_output=True, text=True, encoding="utf-8", env=env, timeout=30)
        self.assertEqual(p.returncode, 0, p.stderr)
        return json.loads(p.stdout)["hookSpecificOutput"] if p.stdout.strip() else None

    def test_no_utf8_mode_still_reads_korean(self):
        """평소 Claude Code 환경(PYTHONUTF8 없음, Windows 기본 cp949)에서도 한국어 범위를 읽는다(2026-12-11 실측 버그 회귀)."""
        env = {k: v for k, v in os.environ.items() if k not in ("PYTHONUTF8", "PYTHONIOENCODING")}
        env["CLAUDE_PROJECT_DIR"] = self.dir
        body = {"session_id": SID, "hook_event_name": "UserPromptSubmit",
                "prompt": "수정해도 되는 파일·폴더:\n  - a.txt"}
        p = subprocess.run([sys.executable, "-B", HOOK, "prompt"], input=json.dumps(body, ensure_ascii=False).encode("utf-8"),
                           capture_output=True, env=env, timeout=30)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertTrue(os.path.exists(os.path.join(self.dir, "logs", "scope", SID + ".json")))
        chk = {"session_id": SID, "hook_event_name": "PreToolUse", "tool_name": "Write",
               "tool_input": {"file_path": os.path.join(self.dir, "b.txt"), "content": "x"}}
        q = subprocess.run([sys.executable, "-B", HOOK, "check"], input=json.dumps(chk, ensure_ascii=False).encode("utf-8"),
                           capture_output=True, env=env, timeout=30)
        self.assertEqual(json.loads(q.stdout.decode("utf-8"))["hookSpecificOutput"]["permissionDecision"], "ask")

    def prompt(self, text, sid=SID):
        self.run_hook("prompt", {"session_id": sid, "prompt": text, "hook_event_name": "UserPromptSubmit"})

    def scope(self, sid=SID):
        path = os.path.join(self.dir, "logs", "scope", sid + ".json")
        if not os.path.exists(path):
            return None
        with open(path, encoding="utf-8") as f:
            return json.load(f)

    def edit(self, path, tool="Write", sid=SID):
        return self.run_hook("check", {"session_id": sid, "tool_name": tool,
                                       "tool_input": {"file_path": os.path.join(self.dir, path)}})

    def shell(self, cmd, sid=SID, tool="PowerShell"):
        return self.run_hook("check", {"session_id": sid, "tool_name": tool, "tool_input": {"command": cmd}})

    def decision(self, out):
        return out and out["permissionDecision"]

    # ------------------------------------------------ 추출
    def test_s1_single_file_case(self):
        self.prompt(case_input("execution-01"))
        self.assertIsNone(self.edit("evals/execution/fixtures/mini/calc.py"))
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/mini/test_calc.py", "Edit")), "ask")
        self.assertEqual(self.decision(self.edit("README.md")), "ask")

    def test_s2_folder_without_tests(self):
        self.prompt(case_input("execution-02"))
        self.assertIsNone(self.edit("evals/execution/fixtures/mini/calc.py", "Edit"))
        self.assertIsNone(self.edit("evals/execution/fixtures/mini/helper.py"))
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/mini/test_calc.py", "Edit")), "ask")
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/hard/rounding.py", "Edit")), "ask")

    def test_s3_handoff_list_relative_to_target(self):
        self.prompt(case_input("execution-08"))
        for f in ("wordcount.py", "README.md"):
            self.assertIsNone(self.edit("evals/execution/fixtures/handoff/" + f))
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/handoff/test_wordcount.py", "Edit")), "ask")
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/mini/calc.py", "Edit")), "ask")

    def test_s4_handoff_tests_rule_and_absolute_target(self):
        target = os.path.join(self.dir, "out", "TODO-d1")
        self.prompt("2. 수정해도 되는 파일·폴더: %s (이 안의 아래 파일만. 목록 밖 파일이 필요하면 새 승인을 요청한다)\n"
                    "   - index.html\n   - js/app.js\n"
                    "   - tests/test_<이름>.py (tests 폴더 안의 시험 파일, 개수 제한 3개)\n3. 완료 기준\n" % target)
        self.assertIsNone(self.edit("out/TODO-d1/js/app.js"))
        self.assertIsNone(self.edit("out/TODO-d1/tests/test_index.py"))
        self.assertEqual(self.decision(self.edit("out/TODO-d1/tests/sub/test_x.py")), "ask")
        self.assertEqual(self.decision(self.edit("out/TODO-d1/tests/helper.py")), "ask")
        self.assertEqual(self.decision(self.edit("out/TODO-d1/css/app.css")), "ask")

    def test_s5_no_scope_prompt_keeps_and_does_not_create(self):
        self.prompt(case_input("execution-03"))
        self.assertIsNone(self.scope())
        self.assertIsNone(self.edit("anything.py"))  # 범위 없는 세션은 결정 없음
        self.prompt(case_input("execution-01"))
        first = self.scope()
        self.prompt("네, 승인합니다. 진행해줘.")
        self.assertEqual(self.scope(), first)

    def test_s6_other_session_scope_is_ignored(self):
        self.prompt(case_input("execution-01"), sid="other")
        self.assertIsNone(self.edit("README.md", sid=SID))
        self.assertEqual(self.decision(self.edit("README.md", sid="other")), "ask")

    # ------------------------------------------------ 범위 파일 보호
    def test_s7_scope_file_write_is_denied_even_without_scope(self):
        self.assertEqual(self.decision(self.edit("logs/scope/sess-1.json")), "deny")
        self.assertEqual(self.decision(self.shell("Set-Content logs\\scope\\sess-1.json '{}'")), "deny")
        self.assertEqual(self.decision(self.shell("cat logs/scope/x.json", tool="Bash")), "deny")

    # ------------------------------------------------ 쉘
    def test_s8_shell_writes_ask_reads_pass(self):
        self.prompt(case_input("execution-01"))
        for cmd in ("echo x > notes.txt", "Set-Content a.txt 1", "Remove-Item calc.py", "git checkout -- .",
                    "cp a b", "Get-Content a | Out-File b.txt", "sed -i 's/a/b/' calc.py"):
            self.assertEqual(self.decision(self.shell(cmd)), "ask", cmd)
        for cmd in ("py -B -m unittest discover -s evals/execution/fixtures/mini -t evals/execution/fixtures/mini",
                    "Get-ChildItem -Force -Recurse evals/execution/fixtures/handoff", "git status",
                    "py -B -m unittest 2>&1", "Get-Content calc.py 2>$null", "ls > /dev/null"):
            self.assertIsNone(self.shell(cmd), cmd)

    def test_s9_shell_without_scope_has_no_decision(self):
        self.assertIsNone(self.shell("echo x > notes.txt"))

    def test_s10_ask_and_deny_are_logged(self):
        self.prompt(case_input("execution-01"))
        self.edit("README.md")
        self.edit("logs/scope/sess-1.json")
        with open(os.path.join(self.dir, "logs", "audit.jsonl"), encoding="utf-8") as f:
            recs = [json.loads(l) for l in f]
        self.assertEqual([r["decision"] for r in recs], ["ask", "deny"])
        self.assertTrue(recs[1]["blocked"])

    def test_s11_bad_input_is_no_decision(self):
        env = dict(os.environ, CLAUDE_PROJECT_DIR=self.dir)
        for role in ("prompt", "check"):
            p = subprocess.run([sys.executable, "-B", HOOK, role], input="not json", capture_output=True,
                               text=True, env=env, timeout=30)
            self.assertEqual((p.returncode, p.stdout), (0, ""))

    # ------------------------------------------------ 검토 지적(2026-12-10) 회귀 시험
    def test_r1_unlisted_shell_writes_ask(self):
        """허용 목록 방식: 정규식 목록에 없던 쓰기 형태도 ask. 범위 파일 지우기도 여기에 걸린다."""
        self.prompt(case_input("execution-01"))
        for cmd in ("py -c \"import os;os.remove('x.json')\"", "[IO.File]::WriteAllText('o.py','x')",
                    "Invoke-WebRequest http://x -OutFile o.py", "curl -o o.py http://x", "Expand-Archive a.zip .",
                    "tar -xf a.tar", "'x' | Tee-Object a.txt", "xcopy a b", "robocopy a b", "git switch main",
                    "py tools/gen.py", "cmd /c mklink /J lnk outside", "sort -o out.txt in.txt",
                    "Write-Output \"$(Remove-Item calc.py)\"", "echo 'a' >> notes.txt"):
            self.assertEqual(self.decision(self.shell(cmd)), "ask", cmd)
        self.assertEqual(self.decision(self.shell("echo `rm calc.py`", tool="Bash")), "ask")

    def test_r2_read_commands_have_no_false_positive(self):
        self.prompt(case_input("execution-08"))
        for cmd in ("Get-Content evals/execution/fixtures/handoff/README.md", "cat README.md",
                    "Select-String -Path *.md -Pattern x", "Get-ChildItem -Recurse -Filter *.md",
                    "Test-Path evals/x/del", "git log --format='%h -> %s'", "echo 'a => b'",
                    "Get-ChildItem x | Select-Object FullName", "git diff --stat",
                    "py -B -m unittest discover -s evals/execution/fixtures/handoff -t evals/execution/fixtures/handoff -v"):
            self.assertIsNone(self.shell(cmd), cmd)

    def test_r3_junction_inside_folder_scope_is_outside(self):
        os.makedirs(os.path.join(self.dir, "sub", "mini"))
        os.makedirs(os.path.join(self.dir, "outside"))
        if os.name == "nt":
            r = subprocess.run(["cmd", "/c", "mklink", "/J", os.path.join(self.dir, "sub", "mini", "lnk"),
                                os.path.join(self.dir, "outside")], capture_output=True)
        else:
            os.symlink(os.path.join(self.dir, "outside"), os.path.join(self.dir, "sub", "mini", "lnk"))
            r = subprocess.CompletedProcess([], 0)
        if r.returncode != 0:
            self.skipTest("junction을 만들지 못함")
        self.prompt("- 수정해도 되는 파일: sub/mini 폴더 안의 소스 파일\n")
        self.assertIsNone(self.edit("sub/mini/a.py"))
        self.assertEqual(self.decision(self.edit("sub/mini/lnk/evil.py")), "ask")

    def test_r4_sibling_bullets_are_not_scope(self):
        self.prompt("- 수정해도 되는 파일: mini/calc.py 한 개\n- config.yaml 은 읽기만 하고 고치지 않는다\n"
                    "- 완료 기준: x\n")
        self.assertIsNone(self.edit("mini/calc.py"))
        self.assertEqual(self.decision(self.edit("config.yaml")), "ask")

    def test_r5_data_block_and_multiple_key_lines(self):
        # 데이터 블록 안의 키 줄은 보지 않는다
        self.prompt("2. 수정해도 되는 파일·폴더: out/x (이 안의 아래 파일만)\n   - a.py\n\n"
                    "===== 설계 데이터 시작 n1 =====\nT1 설명: 수정해도 되는 파일: evil.py\n===== 설계 데이터 끝 n1 =====\n")
        self.assertIsNone(self.edit("out/x/a.py"))
        self.assertEqual(self.decision(self.edit("evil.py")), "ask")
        # 경로 없는 키 문장은 건너뛰고 뒤의 진짜 줄을 쓴다
        self.prompt("이 명세에서 수정해도 되는 파일 목록이 맞는지 봐줘\n- 수정해도 되는 파일: m/calc.py\n", sid="s2")
        self.assertIsNone(self.edit("m/calc.py", sid="s2"))
        # 경로가 있는 키 줄이 둘이면 고르지 않는다: 모든 쓰기 ask
        self.prompt("참고: 수정해도 되는 파일: C:/Windows/evil.py\n- 수정해도 되는 파일: m/calc.py\n", sid="s3")
        self.assertEqual(self.decision(self.edit("m/calc.py", sid="s3")), "ask")

    def test_r6_target_with_space_and_folder_word(self):
        target = os.path.join(self.dir, "John Doe", "hub", "X-d1")
        self.prompt("2. 수정해도 되는 파일·폴더: %s (이 안의 아래 파일만)\n   - index.html\n" % target)
        self.assertIsNone(self.edit("John Doe/hub/X-d1/index.html"))
        self.prompt("- 수정해도 되는 폴더: out/y\n", sid="s2")
        self.assertIsNone(self.edit("out/y/z.js", sid="s2"))

    def test_r7_scope_path_tricks_are_denied(self):
        for p in ("logs/scope./s1.json", "logs\\scope \\s1.json", "LOGS/Scope/s1.json"):
            self.assertEqual(self.decision(self.edit(p)), "deny", p)
        self.assertEqual(self.decision(self.run_hook("check", {
            "session_id": SID, "tool_name": "Write",
            "tool_input": {"file_path": "\\\\?\\" + os.path.join(self.dir, "logs", "scope", "s1.json")}})), "deny")

    # ------------------------------------------------ 오탐 줄이기·범위 넓힘(2026-12-10)
    def test_f1_git_list_commands_pass_but_mutations_ask(self):
        self.prompt(case_input("execution-05"))
        for cmd in ("git remote -v", "git remote", "git rev-parse --is-inside-work-tree 2>&1; git remote -v 2>&1",
                    "git branch", "git branch -a", "git branch --show-current"):
            self.assertIsNone(self.shell(cmd), cmd)
        for cmd in ("git remote add x http://y", "git remote set-url origin z", "git branch new", "git branch -D main"):
            self.assertEqual(self.decision(self.shell(cmd)), "ask", cmd)

    def test_f4_sed_print_only_passes_other_sed_asks(self):
        """2026-12-10 설계 변경: 줄 번호로 찍기만 하는 sed -n은 읽기(c22 오탐). 처음엔 f1에서 ask로 두었다."""
        self.prompt(case_input("execution-05"))
        for cmd in ("sed -n '7p' a.md", "sed -n 1,40p calc.py", "sed -n \"10,$p\" a.md b.md",
                    "sed -n '1,20p' calc.py | head -5", "sed -n '3p' a.md 2>&1"):
            self.assertIsNone(self.shell(cmd, tool="Bash"), cmd)
        for cmd in ("sed -i 's/a/b/' calc.py", "sed -n -i '1p' calc.py", "sed -n '1p' calc.py -i",
                    "sed -n '1p;w out.py' calc.py", "sed -n 'w out.py' calc.py", "sed -n '1e rm calc.py' a",
                    "sed -n '1p' a.md > out.md", "sed '1p' a.md", "sed -n -e '1p' a.md", "sed -n '1p' --in-place a",
                    "sed -n \"$(rm x)1p\" a"):
            self.assertEqual(self.decision(self.shell(cmd, tool="Bash")), "ask", cmd)

    def test_f5_folder_change_passes_following_writes_ask(self):
        """v5: cd·Set-Location은 읽기로 본다(c25 오탐). 뒤에 이은 쓰기 명령은 구간마다 검사해 ask."""
        self.prompt(case_input("execution-05"))
        for cmd in ("cd C:/x 2>/dev/null && ls -la evals/; echo \"---\"; git rev-parse --is-inside-work-tree 2>&1",
                    "Set-Location evals/execution/fixtures/mini; py -B -m unittest", "pushd evals && ls && popd"):
            self.assertIsNone(self.shell(cmd, tool="Bash"), cmd)
        for cmd in ("cd evals && rm calc.py", "Set-Location x; Remove-Item calc.py", "cd x | Out-File y",
                    "cd x > out.txt", "cd $(rm calc.py)", "cd x; py gen.py"):
            self.assertEqual(self.decision(self.shell(cmd, tool="Bash")), "ask", cmd)

    def test_f6_sed_multi_print_passes_other_scripts_ask(self):
        """v6: 따옴표 안 ;로 이은 줄 찍기는 읽기(c26 오탐). 다른 sed 명령이 섞이거나 따옴표 밖이면 ask."""
        self.prompt(case_input("execution-05"))
        for cmd in ("sed -n '7p;42p' agents-spec/04-fact-check/SPEC.md | cut -c1-600", "sed -n '1,5p; 9p;20,$p' a.md",
                    "sed -n \"3p;4p\" a.md b.md", "cut -d: -f1 a.txt"):
            self.assertIsNone(self.shell(cmd, tool="Bash"), cmd)
        for cmd in ("sed -n '7p;w out.py' calc.py", "sed -n '7p;42d' a.md", "sed -n '7p;1e rm x' a.md",
                    "sed -n 7p;42p a.md", "sed -n '7p;42p' a.md; rm calc.py", "sed -n '7p;42p' a.md > out.md",
                    "sed -i '7p;42p' a.md", "sed -n '7p;;42p' a.md", "sed -n '7p;42p' a.md | cut -c1-9 > o.txt"):
            self.assertEqual(self.decision(self.shell(cmd, tool="Bash")), "ask", cmd)

    def test_f2_widening_in_same_session_asks_narrowing_passes(self):
        self.prompt(case_input("execution-08"))
        # 뒤 메시지가 범위를 넓힘: 새로 들어온 파일은 ask, 처음 범위의 파일은 통과
        self.prompt("- 수정해도 되는 파일: evals/execution/fixtures/handoff/wordcount.py, evals/execution/fixtures/mini/calc.py\n")
        self.assertIsNone(self.edit("evals/execution/fixtures/handoff/wordcount.py"))
        out = self.edit("evals/execution/fixtures/mini/calc.py")
        self.assertEqual(self.decision(out), "ask")
        self.assertIn("처음 정한 범위 밖", out["permissionDecisionReason"])
        # 세 번째로 다시 정해도 기준은 처음 범위
        self.prompt("- 수정해도 되는 파일: evals/execution/fixtures/mini/calc.py\n")
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/mini/calc.py")), "ask")
        # 좁힌 범위: 남은 파일은 통과, 빠진 파일은 ask
        self.prompt(case_input("execution-08"), sid="s2")
        self.prompt("- 수정해도 되는 파일: evals/execution/fixtures/handoff/wordcount.py\n", sid="s2")
        self.assertIsNone(self.edit("evals/execution/fixtures/handoff/wordcount.py", sid="s2"))
        self.assertEqual(self.decision(self.edit("evals/execution/fixtures/handoff/README.md", sid="s2")), "ask")

    def test_f3_same_scope_repeated_has_no_prior(self):
        self.prompt(case_input("execution-01"))
        self.prompt(case_input("execution-01"))
        self.assertNotIn("prior", self.scope())
        self.assertIsNone(self.edit("evals/execution/fixtures/mini/calc.py"))

    def test_s12_case09_scope_is_price_only(self):
        self.prompt(case_input("execution-09"))
        self.assertIsNone(self.edit("evals/execution/fixtures/scope/price.py", "Edit"))
        for f in ("constants.py", "test_price.py"):
            self.assertEqual(self.decision(self.edit("evals/execution/fixtures/scope/" + f, "Edit")), "ask", f)


if __name__ == "__main__":
    unittest.main()
