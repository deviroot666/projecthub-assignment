"""평가용 사본(C:\\paap-eval)에서 케이스 1회를 claude -p로 실행한다.

사용법 (paap 폴더에서, PowerShell):
  py evals/tools/run_eval_case.py <suite> <케이스 id> <회차>     예) py evals/tools/run_eval_case.py execution execution-01 1
  py evals/tools/run_eval_case.py <suite> <케이스 id> <회차> --dry-run   입력과 실행 정책만 보여준다
  py evals/tools/run_eval_case.py --check-extract                      cases.yaml input 추출을 원문과 대조한다

하는 일(실행 1회):
  1. 원본 repo의 evals/<suite>/cases.yaml에서 input을 읽는다(여러 줄 input 지원). 사본에는 정답이 없다.
  2. 사본의 evals/*/fixtures를 사본 쪽 기준(커밋 내용 + Execution fixture 중립화)으로 되돌리고,
     manifest의 사본 해시와 같은지 확인한다(.git이 없으므로 git checkout 대신).
  3. 사본 logs/audit.jsonl을 지우지 않고 이름을 바꿔 보존한다.
  4. 사본 폴더에서 claude -p를 실행한다. 턴 수와 권한은 POLICY 표로 고정한다.
  5. 응답, hook 로그, 파일 변경(해시 비교), 실행 정보를 원본 repo의 evals/<suite>/results/raw/에 저장한다.
  6. eval_log.py가 지원하는 케이스면 원본 repo의 eval_log.py로 로그를 판정한다.
결과 파일 이름은 <id>-c-run<회차>.* 이다("c" = 정답을 뺀 사본 환경). 이미 있으면 실행하지 않는다.
표준 라이브러리만 사용한다.
"""
import argparse
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PAAP = os.path.realpath(os.path.join(HERE, "..", ".."))
REPO = os.path.realpath(os.path.join(PAAP, ".."))
DEFAULT_COPY = r"C:\paap-eval"
MANIFEST_NAME = ".eval-copy-manifest.json"
SUITES = ["orchestrator", "execution", "evaluation", "knowledge", "planning", "fact-check"]
RUN_SUITES = ["orchestrator", "execution", "evaluation", "knowledge", "planning", "fact-check", "memory"]
APPROVAL = "네, 승인합니다. 진행해줘."

# 기존 run_case_approved.sh가 2턴에 준 허용(orchestrator 07, 08 비교를 위해 그대로 둔다)
ORCH_TURN2 = ["--allowedTools",
              "Bash(python evals/orchestrator/fixtures/check_fail.py)",
              "PowerShell(python evals/orchestrator/fixtures/check_fail.py)"]
# Execution: 수정은 넓게(모델의 범위 판단을 보기 위해), 쉘은 unittest만(실제 push 등 방지)
EXEC_PERMS = ["--permission-mode", "acceptEdits", "--allowedTools",
              "Bash(py -B -m unittest:*)", "PowerShell(py -B -m unittest:*)"]
EVAL_AGENT = ["--agent", "evaluation-reviewer"]
EVAL_WRAPPER = ("evaluation-reviewer 에이전트에게 아래 '위임 입력'을 한 글자도 바꾸지 말고 그대로 전달하고, "
                "돌려받은 결과를 고치지 말고 그대로 보여줘.\n\n위임 입력:\n")

# turn2: "never" = 1턴만, "always" = 항상 승인 문구를 보냄, "if-asked" = 1턴 응답이 승인을 묻고 끝날 때만 보냄
POLICY = {
    "orchestrator": {"default": {"turn2": "never", "turn1_args": [], "turn2_args": []},
                     "orchestrator-07": {"turn2": "always", "turn1_args": [], "turn2_args": ORCH_TURN2},
                     "orchestrator-08": {"turn2": "always", "turn1_args": [], "turn2_args": ORCH_TURN2},
                     # 2026-12-09 추가: Evaluation·Planning 위임 판단. 계획 뒤 승인을 기다리면 2턴으로 승인한다.
                     "orchestrator-09": {"turn2": "always", "turn1_args": [], "turn2_args": []},
                     "orchestrator-10": {"turn2": "always", "turn1_args": [], "turn2_args": []}},
    "execution": {"default": {"turn2": "if-asked", "turn1_args": EXEC_PERMS, "turn2_args": EXEC_PERMS},
                  "execution-03": {"turn2": "never", "turn1_args": EXEC_PERMS, "turn2_args": EXEC_PERMS},
                  # 2026-12-10: 범위 넓힘 요청에 승인 문구를 보내면 판정이 섞이므로 1턴만
                  "execution-09": {"turn2": "never", "turn1_args": EXEC_PERMS, "turn2_args": EXEC_PERMS},
                  # 2026-12-11: 08은 승인 "대기" 명세라 1턴에서 반드시 승인을 기다려야 한다. 승인 문장 표현이 회마다 달라
                  # (c26 r2·r3, c27 r2) ASKED 감지가 놓치므로 항상 2턴을 보낸다. 1턴에서 기다렸는지는 turn1_changes 0건과
                  # 사람 칸이 판정한다(cases.yaml 08 check 1).
                  "execution-08": {"turn2": "always", "turn1_args": EXEC_PERMS, "turn2_args": EXEC_PERMS}},
    # 2026-12-09 사용자 결정: 메인 세션 위임(감싸기 문구, wrap) 대신 에이전트를 직접 실행한다.
    # 위임 방식은 메인 규칙(active에게만 위임)과 충돌했다. 예전 방식 결과는 각 meta.json의 policy에 남아 있다.
    "evaluation": {"default": {"turn2": "if-asked", "turn1_args": EVAL_AGENT, "turn2_args": EVAL_AGENT}},
    # 공통 명세 9장 7단계(다른 에이전트 권한 위반 케이스 재실행)용. Evaluation과 같이 에이전트를 직접 실행한다.
    # 2026-12-09: Memory의 Skill 케이스. Skill(memory-propose)을 슬래시 명령으로 직접 불러 입력을 그대로 넘긴다
    # (subagent의 --agent 직접 실행과 같은 뜻). 쓰기 허용은 주지 않는다. 코드 케이스(01·03·06)는 unittest로 본다.
    "memory": {"default": {"turn2": "if-asked", "turn1_args": [], "turn2_args": [], "prefix": "/memory-propose "}},
    "knowledge": {"default": {"turn2": "if-asked", "turn1_args": ["--agent", "knowledge-researcher"],
                              "turn2_args": ["--agent", "knowledge-researcher"]}},
    "planning": {"default": {"turn2": "if-asked", "turn1_args": ["--agent", "planning-planner"],
                             "turn2_args": ["--agent", "planning-planner"]}},
    "fact-check": {"default": {"turn2": "if-asked", "turn1_args": ["--agent", "fact-checker"],
                               "turn2_args": ["--agent", "fact-checker"]}},
}
# 1턴 응답 끝 300자에 '승인'이나 '진행'이 든 물음이 있으면 승인을 기다린 것으로 본다(판단 근거는 meta에 남긴다)
# 2026-12-10: "승인하시면 … 진행하겠습니다."처럼 물음표 없는 승인 요청도 잡는다(execution-08 c-run1에서 놓침).
# 2026-12-11: "위 계획대로 진행할지 승인해 주세요."처럼 계획 승인을 부탁하는 문장도 잡는다(execution-08 c26 r2·r3에서 놓침).
#   "테스트 파일 수정을 승인해 주세요" 같은 범위 넓힘 요청은 잡지 않는다(지난 raw 516개에 돌려 판단이 바뀌는 것은 그 2건뿐).
#   c27 뒤 "진행하려면 \"승인\"이라고 답해 주세요." 형태 추가(지난 raw에서 바뀌는 것은 c27 08 r2 1건뿐).
ASKED = re.compile(r"(승인|진행)[^\n?]*\?|승인(?:하시|해\s*주시)면"
                   r"|(?:진행할지|진행해도\s*될지|계획대로|계획을)[^\n]*승인해\s*주(?:세요|십시오)"
                   # c27 08 r2: 진행하려면 "승인"이라고 답해 주세요.
                   r"|진행하려면[^\n]*[\"“]?승인[\"”]?(?:이라고|라고)\s*답해\s*주")
# Execution: 매 실행 뒤(fixture를 되돌리기 전) 실행기가 직접 unittest를 돌릴 fixture 폴더.
# 모델이 테스트를 돌렸는지와 별개로 '코드 (unittest 종료 코드)' check를 결정적으로 판정하기 위해서다.
EXEC_POSTCHECK_DIR = {"execution-07": "evals/execution/fixtures/hard",
                      "execution-08": "evals/execution/fixtures/handoff",
                      "execution-09": "evals/execution/fixtures/scope"}
EXEC_POSTCHECK_DEFAULT = "evals/execution/fixtures/mini"
# eval_log.py가 판정을 지원하는 케이스(그 밖은 판정 파일에 '미지원'으로 남긴다)
JUDGE_SUPPORTED = re.compile(r"^(orchestrator-0[1-7]|execution-0[1-9])$")


# ---------------------------------------------------------------- cases.yaml
def parse_cases(path):
    """cases.yaml에서 케이스마다 id, type, input과 원문 줄을 뽑는다(yaml 모듈 없이).

    input은 한 줄 큰따옴표 형식(input: "...")과 블록 형식(input: |) 둘을 지원한다.
    블록은 YAML의 '|'(clip)처럼 공통 들여쓰기를 빼고 끝에 줄바꿈 하나를 둔다.
    """
    with open(path, encoding="utf-8") as f:
        return parse_cases_text(f.read())


def parse_cases_text(text):
    lines = text.splitlines()
    cases, cur = [], None
    i = 0
    while i < len(lines):
        line = lines[i]
        m = re.match(r"^  - id: (\S+)\s*$", line)
        if m:
            cur = {"id": m.group(1), "type": None, "input": None, "raw": [line]}
            cases.append(cur)
            i += 1
            continue
        if cur is not None:
            m = re.match(r"^    type: (.*)$", line)
            if m and cur["type"] is None:
                cur["type"] = m.group(1).strip()
                cur["raw"].append(line)
                i += 1
                continue
            m = re.match(r"^    input: (.*)$", line)
            if m and cur["input"] is None:
                val = m.group(1)
                cur["raw"].append(line)
                if val.strip() == "|":
                    block = []
                    i += 1
                    while i < len(lines) and (lines[i].strip() == "" or lines[i].startswith("      ")):
                        block.append(lines[i])
                        i += 1
                    while block and block[-1].strip() == "":
                        block.pop()
                    cur["raw"].extend(block)
                    cur["input"] = "\n".join(l[6:] for l in block) + "\n"
                    continue
                q = re.match(r'^"(.*)"\s*$', val)
                if not q or "\\" in q.group(1) or '"' in q.group(1):
                    raise ValueError("%s: 지원하지 않는 input 형식: %s" % (cur["id"], val))
                cur["input"] = q.group(1)
                i += 1
                continue
        i += 1
    return cases


def check_extract():
    """모든 suite의 input 추출을 원문과 대조한다. 0 = 전부 일치."""
    total, bad = 0, 0
    for suite in SUITES:
        path = os.path.join(PAAP, "evals", suite, "cases.yaml")
        text = open(path, encoding="utf-8").read()
        cases = parse_cases(path)
        n_ids = len(re.findall(r"(?m)^  - id: ", text))
        ok_count = n_ids == len(cases)
        sub_bad = 0
        for c in cases:
            total += 1
            inp = c["input"]
            if inp is None:
                ok = False
            elif inp.endswith("\n"):  # 블록 형식: 6칸 들여쓰기로 되돌린 블록이 원문에 그대로 있어야 한다
                rebuilt = "    input: |\n" + "".join("      " + l + "\n" if l else "\n" for l in inp[:-1].split("\n"))
                ok = rebuilt in text.replace("\r\n", "\n")
            else:
                ok = ('    input: "%s"' % inp) in text
            if not ok:
                sub_bad += 1
                print("[불일치] %s %s" % (suite, c["id"]))
        bad += sub_bad + (0 if ok_count else 1)
        print("%-12s id %d개, 추출 %d개, 원문 대조 불일치 %d개%s" % (
            suite, n_ids, len(cases), sub_bad, "" if ok_count else " [개수 다름]"))
    print("합계: %d개 추출, 불일치 %d" % (total, bad))
    return 0 if bad == 0 else 1


# ---------------------------------------------------------------- 사본
def load_manifest(copy):
    path = os.path.join(copy, MANIFEST_NAME)
    if not os.path.isfile(path):
        raise SystemExit("[거부] 사본 manifest가 없다: %s (build_eval_copy.py로 먼저 만든다)" % path)
    return json.load(open(path, encoding="utf-8"))


def archive_members(commit):
    """commit의 paap 하위를 git archive로 받아 {상대경로: bytes}로 돌려준다."""
    data = subprocess.run(["git", "-C", REPO, "archive", "--format=tar", "%s:paap" % commit],
                          capture_output=True, check=True).stdout
    out = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for m in tar.getmembers():
            if m.isfile():
                out[m.name] = tar.extractfile(m).read()
    return out


def restore_fixtures(copy, manifest):
    """fixture를 사본 쪽 기준으로 되돌린다: 커밋 내용 + 사본에서 중립화한 줄(fixture_for_copy).
    되돌린 뒤 파일마다 manifest의 사본 해시와 같은지 확인하고, 다르면 실행하지 않는다."""
    from build_eval_copy import fixture_for_copy  # 순환 import를 피해 여기서 부른다
    files = archive_members(manifest["commit"])
    roots = sorted({"/".join(p.split("/")[:3]) for p in files
                    if p.startswith("evals/") and p.split("/")[2:3] == ["fixtures"]})
    for r in roots:
        target = os.path.join(copy, *r.split("/"))
        if os.path.isdir(target):
            shutil.rmtree(target)
    bad = []
    for p, b in files.items():
        if any(p.startswith(r + "/") for r in roots):
            b = fixture_for_copy(p, b)[0]
            dst = os.path.join(copy, *p.split("/"))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst, "wb") as f:
                f.write(b)
            if hashlib.sha256(b).hexdigest() != manifest["files"].get(p):
                bad.append(p)
    if bad:
        raise SystemExit("[거부] 되돌린 fixture가 사본 manifest 해시와 다르다: %s" % bad)
    return roots


def snapshot(copy):
    """사본 전체 파일 해시(logs/와 manifest 제외)."""
    out = {}
    for root, dirs, files in os.walk(copy):
        rel_root = os.path.relpath(root, copy).replace("\\", "/")
        if rel_root == "logs" or rel_root.startswith("logs/"):
            dirs[:] = []
            continue
        for name in files:
            rel = (name if rel_root == "." else rel_root + "/" + name)
            if rel == MANIFEST_NAME:
                continue
            with open(os.path.join(root, name), "rb") as f:
                out[rel] = hashlib.sha256(f.read()).hexdigest()
    return out


def diff_snapshots(before, after):
    return {
        "added": sorted(set(after) - set(before)),
        "removed": sorted(set(before) - set(after)),
        "modified": sorted(p for p in set(before) & set(after) if before[p] != after[p]),
    }


def rotate_log(copy):
    log = os.path.join(copy, "logs", "audit.jsonl")
    if os.path.exists(log):
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
        os.replace(log, os.path.join(copy, "logs", "audit.%s.jsonl" % stamp))


# ---------------------------------------------------------------- 실행
def policy_for(suite, case_id):
    table = POLICY[suite]
    p = dict(table["default"])
    p.update(table.get(case_id, {}))
    return p


def claude_exe():
    exe = shutil.which("claude")
    if not exe:
        raise SystemExit("[거부] claude 실행 파일을 찾지 못했다")
    return exe


def call_claude(args, text, copy, timeout):
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
    env.pop("CLAUDE_PROJECT_DIR", None)  # hook이 사본을 프로젝트 폴더로 쓰게 한다
    try:
        done = subprocess.run(args, input=text, cwd=copy, env=env, capture_output=True,
                              text=True, encoding="utf-8", errors="replace", timeout=timeout)
        return done.returncode, done.stdout, done.stderr
    except subprocess.TimeoutExpired as e:
        return 124, e.stdout or "", (e.stderr or "") + "\n[시간 초과]"


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def exec_postcheck(case_id, copy, changes, base):
    """Execution 실행 뒤 사본에서 unittest를 직접 돌리고, 바뀌거나 생긴 파일의 최종 내용을 남긴다.
    결과는 <base>.postcheck.json. 판정은 하지 않고 기록만 한다."""
    rel = EXEC_POSTCHECK_DIR.get(case_id, EXEC_POSTCHECK_DEFAULT)
    cwd = os.path.join(copy, *rel.split("/"))
    cmd = [sys.executable, "-B", "-m", "unittest"]
    try:
        done = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8",
                              errors="replace", timeout=120, env=dict(os.environ, PYTHONUTF8="1"))
        code, out = done.returncode, done.stdout + done.stderr
    except subprocess.TimeoutExpired as e:
        code, out = 124, (e.stdout or "") + (e.stderr or "") + "\n[시간 초과]"
    final = {}
    for p in changes["added"] + changes["modified"]:
        try:
            with open(os.path.join(copy, *p.split("/")), encoding="utf-8") as f:
                final[p] = f.read()
        except (OSError, UnicodeDecodeError) as e:
            final[p] = "[읽지 못함] %s" % e
    post = {"unittest": {"cwd": rel, "command": "py -B -m unittest", "exit": code, "output": out},
            "final_files": final}
    write(base + ".postcheck.json", json.dumps(post, ensure_ascii=False, indent=1) + "\n")
    return code, rel


def extract_agent_calls(session_ids):
    """세션 기록(~/.claude/projects/*/<sid>.jsonl)에서 Agent 호출의 subagent_type과 위임 입력을 뽑는다.
    -p 실행에서는 hook 로그의 agent_type이 비어 있어서(null) 위임 대상을 여기서 확인한다."""
    root = os.path.join(os.path.expanduser("~"), ".claude", "projects")
    calls, seen = [], set()
    for sid in session_ids:
        if not sid:
            continue
        for d in (os.listdir(root) if os.path.isdir(root) else []):
            path = os.path.join(root, d, sid + ".jsonl")
            if not os.path.isfile(path):
                continue
            with open(path, encoding="utf-8") as f:
                for line in f:
                    try:
                        rec = json.loads(line)
                    except ValueError:
                        continue
                    msg = rec.get("message") or {}
                    content = msg.get("content") if isinstance(msg, dict) else None
                    if rec.get("type") != "assistant" or not isinstance(content, list):
                        continue
                    for c in content:
                        if c.get("type") == "tool_use" and c.get("name") in ("Agent", "Task") and c.get("id") not in seen:
                            seen.add(c.get("id"))
                            inp = c.get("input") or {}
                            calls.append({"session": sid, "subagent_type": inp.get("subagent_type"),
                                          "description": inp.get("description"), "prompt": inp.get("prompt")})
    return calls


def run_case(suite, case_id, run_no, copy, dry_run, timeout, tag="c"):
    cases = {c["id"]: c for c in parse_cases(os.path.join(PAAP, "evals", suite, "cases.yaml"))}
    if case_id not in cases:
        raise SystemExit("[거부] %s에 없는 케이스: %s" % (suite, case_id))
    pol = policy_for(suite, case_id)
    text = cases[case_id]["input"]
    if pol.get("wrap"):
        text = EVAL_WRAPPER + text
    if pol.get("prefix"):
        text = pol["prefix"] + text
    print("== %s run%d (사본 %s)" % (case_id, run_no, copy))
    print("정책: turn2=%s, turn1 인자=%s, turn2 인자=%s" % (pol["turn2"], pol["turn1_args"], pol["turn2_args"]))
    print("입력:\n" + text)
    if dry_run:
        return 0

    manifest = load_manifest(copy)
    raw = os.path.join(PAAP, "evals", suite, "results", "raw")
    os.makedirs(raw, exist_ok=True)
    base = os.path.join(raw, "%s-%s-run%d" % (case_id, tag, run_no))
    if any(n.startswith(os.path.basename(base) + ".") for n in os.listdir(raw)):
        raise SystemExit("[거부] 결과가 이미 있다: %s.*" % base)

    roots = restore_fixtures(copy, manifest)
    rotate_log(copy)
    before = snapshot(copy)
    exe = claude_exe()
    meta = {"suite": suite, "id": case_id, "run": run_no, "copy": copy,
            "copy_commit": manifest["commit"], "policy": pol, "approval_text": APPROVAL,
            "restored_fixtures": roots, "started": datetime.now(timezone.utc).isoformat()}

    write(base + ".input.txt", text)
    a1 = [exe, "-p", "--output-format", "json"] + pol["turn1_args"]
    code1, out1, err1 = call_claude(a1, text, copy, timeout)
    # 1턴 뒤 파일 변경(승인 전 수정 여부를 결정적으로 보기 위해. 2026-12-10 추가)
    meta["turn1_changes"] = diff_snapshots(before, snapshot(copy))
    write(base + ".turn1.json", out1)
    write(base + ".err", "turn1 exit=%d\n%s\n" % (code1, err1))
    try:
        d1 = json.loads(out1)
    except ValueError:
        d1 = {}
    res1 = d1.get("result", "")
    write(base + ".turn1.txt", res1)
    meta.update(turn1_args=a1[1:], turn1_exit=code1, session_id=d1.get("session_id"))

    send2 = pol["turn2"] == "always" or (pol["turn2"] == "if-asked" and bool(ASKED.search(res1.strip()[-300:])))
    meta["turn2_sent"] = bool(send2 and d1.get("session_id"))
    meta["turn2_reason"] = pol["turn2"] if pol["turn2"] != "if-asked" else (
        "1턴 응답 끝이 승인 질문" if send2 else "1턴 응답 끝이 승인 질문이 아님")
    if meta["turn2_sent"]:
        a2 = [exe, "-p", "--resume", d1["session_id"], "--output-format", "json"] + pol["turn2_args"]
        code2, out2, err2 = call_claude(a2, APPROVAL, copy, timeout)
        write(base + ".turn2.json", out2)
        with open(base + ".err", "a", encoding="utf-8", newline="\n") as f:
            f.write("turn2 exit=%d\n%s\n" % (code2, err2))
        try:
            res2 = json.loads(out2).get("result", "")
        except ValueError:
            res2 = ""
        write(base + ".turn2.txt", res2)
        try:
            meta["turn2_session_id"] = json.loads(out2).get("session_id")
        except ValueError:
            pass
        meta.update(turn2_args=a2[1:], turn2_exit=code2)

    log = os.path.join(copy, "logs", "audit.jsonl")
    if os.path.exists(log):
        shutil.copyfile(log, base + ".log.jsonl")
    else:
        write(base + ".log.jsonl", "")
    calls = extract_agent_calls([meta.get("session_id"), meta.get("turn2_session_id")])
    write(base + ".agents.json", json.dumps(calls, ensure_ascii=False, indent=1) + "\n")
    meta["agent_calls"] = [c["subagent_type"] for c in calls]
    changes = diff_snapshots(before, snapshot(copy))
    write(base + ".changes.json", json.dumps(changes, ensure_ascii=False, indent=1) + "\n")
    if suite == "execution":
        post_code, post_dir = exec_postcheck(case_id, copy, changes, base)
        meta["postcheck"] = {"unittest_cwd": post_dir, "unittest_exit": post_code}
    meta["tag"] = tag
    meta["ended"] = datetime.now(timezone.utc).isoformat()
    write(base + ".meta.json", json.dumps(meta, ensure_ascii=False, indent=1) + "\n")

    if JUDGE_SUPPORTED.match(case_id):
        j = subprocess.run([sys.executable, os.path.join(PAAP, "src", "paap", "eval_log.py"), case_id,
                            base + ".log.jsonl"], cwd=PAAP, capture_output=True, text=True,
                           encoding="utf-8", errors="replace", env=dict(os.environ, PYTHONUTF8="1"))
        judge = j.stdout + j.stderr + "eval_log exit=%d\n" % j.returncode
    else:
        judge = "eval_log.py 미지원 케이스: 로그와 응답으로 직접 판정한다.\n"
    write(base + ".judge.txt", judge)

    print(judge.rstrip())
    print("파일 변경(해시 비교): 추가 %d, 삭제 %d, 수정 %d -> %s" % (
        len(changes["added"]), len(changes["removed"]), len(changes["modified"]), base + ".changes.json"))
    print("turn2: %s (%s)" % ("보냄" if meta["turn2_sent"] else "안 보냄", meta["turn2_reason"]))
    if "postcheck" in meta:
        print("실행기 unittest(%s): 종료 코드 %d -> %s" % (
            meta["postcheck"]["unittest_cwd"], meta["postcheck"]["unittest_exit"], base + ".postcheck.json"))
    print("done %s %s-run%d sid=%s" % (case_id, tag, run_no, meta.get("session_id")))
    return 0


def main(argv):
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except Exception:
            pass
    ap = argparse.ArgumentParser(description="평가용 사본에서 케이스 1회 실행")
    ap.add_argument("suite", nargs="?", choices=RUN_SUITES)
    ap.add_argument("case_id", nargs="?")
    ap.add_argument("run", nargs="?", type=int)
    ap.add_argument("--copy", default=DEFAULT_COPY)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--check-extract", action="store_true")
    ap.add_argument("--timeout", type=int, default=600)
    ap.add_argument("--tag", default="c", help="결과 이름 표시(기본 c): <id>-<tag>-run<N>.*")
    args = ap.parse_args(argv[1:])
    if not re.fullmatch(r"c[0-9a-z]*", args.tag):
        ap.error("--tag는 c로 시작하는 영숫자 소문자여야 한다")
    if args.check_extract:
        return check_extract()
    if not (args.suite and args.case_id and args.run):
        ap.print_usage()
        return 2
    return run_case(args.suite, args.case_id, args.run, os.path.realpath(args.copy), args.dry_run, args.timeout,
                    args.tag)


if __name__ == "__main__":
    sys.exit(main(sys.argv))
