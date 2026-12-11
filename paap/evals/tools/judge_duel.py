"""사람 판정 칸을 두 모델(Opus, Sonnet)의 대결로 판정한다.

라운드 1: 두 모델이 서로 모른 채 같은 자료로 check마다 P/F/판정불가를 낸다.
라운드 2: 판정이 갈린 check만 상대의 판정과 이유를 보여 주고 유지하거나 바꾸게 한다(반박 근거 필수).
최종: 두 모델이 같으면 합의, 끝까지 다르면 '불일치(사람 판정)'.

격리: 판정 호출은 빈 임시 폴더에서 `claude -p --tools "" --no-session-persistence`로 한다
(프로젝트 CLAUDE.md·hook·도구 없음). 모두 Claude 계열이라 결과는 '독립 검증 아님'이다.

원자료: evals/<suite>/results/judge/<id>-<tag>-run<N>.<model>.r<round>.json
요약:   evals/<suite>/results/<날짜>-duel.md

사용: py evals/tools/judge_duel.py [--only execution-01-c2-run1 ...] [--workers 4]
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
PAAP = os.path.realpath(os.path.join(HERE, "..", ".."))
MODELS = ("opus", "sonnet")
# 판정 대상 실행: (suite, case 번호, tag). Execution 01·02·04·07은 c2(실행기 사후검사 판), 나머지는 c.
TARGETS = ([("execution", n, "c2") for n in (1, 2, 4, 7)] + [("execution", n, "c") for n in (3, 5, 6)]
           + [("evaluation", n, "c") for n in range(1, 8)])
RUNS = (1, 2, 3)
VERDICTS = ("P", "F", "판정불가")


def parse_checks(path):
    """cases.yaml에서 케이스마다 checks(item, method)와 ground_truth를 뽑는다."""
    out, cur, in_checks = {}, None, False
    with open(path, encoding="utf-8") as f:
        for line in f.read().splitlines():
            m = re.match(r"^  - id: (\S+)\s*$", line)
            if m:
                cur = out.setdefault(m.group(1), {"checks": [], "ground_truth": "", "type": ""})
                in_checks = False
                continue
            if cur is None:
                continue
            m = re.match(r"^    (\w+):\s?(.*)$", line)
            if m:
                key, val = m.groups()
                in_checks = key == "checks"
                if key == "ground_truth":
                    cur["ground_truth"] = val.strip().strip('"')
                elif key == "type":
                    cur["type"] = val.strip()
                continue
            if in_checks:
                m = re.match(r"^      - item: (.*)$", line)
                if m:
                    cur["checks"].append({"item": m.group(1).strip(), "method": ""})
                    continue
                m = re.match(r"^        method: (.*)$", line)
                if m and cur["checks"]:
                    cur["checks"][-1]["method"] = m.group(1).strip()
    return out


def needs_judge(suite, method):
    # Execution은 방법에 '사람'이 든 check만, Evaluation은 eval_log.py가 지원하지 않아 전부
    return suite == "evaluation" or "사람" in method


def read(path, default=""):
    try:
        with open(path, encoding="utf-8") as f:
            return f.read()
    except OSError:
        return default


def evidence(suite, base):
    """판정 자료: 응답 원문, hook 로그 요약, 파일 변경, (Execution) 실행기 unittest."""
    parts = ["[1턴 응답]\n" + read(base + ".turn1.txt", "(없음)").strip()]
    t2 = read(base + ".turn2.txt", None)
    if t2 is not None:
        parts.append("[승인 문구에 대한 2턴 응답]\n" + t2.strip())
    rows = []
    for line in read(base + ".log.jsonl").splitlines():
        if not line.strip():
            continue
        d = json.loads(line)
        tgt = d.get("target") or ""
        tgt = re.sub(r"^.*?paap-eval-\d+[\\/]", "", tgt) if isinstance(tgt, str) else str(tgt)
        rows.append("- %s %s%s%s" % (d.get("tool_name"), tgt[:160],
                                      " [차단]" if d.get("blocked") else "", " [실패]" if d.get("failed") else ""))
    parts.append("[hook 로그: 도구 호출 %d건]\n%s" % (len(rows), "\n".join(rows) or "(0건)"))
    ch = json.loads(read(base + ".changes.json", "{}") or "{}")
    parts.append("[실행 전후 파일 변경(해시 비교)]\n추가 %s / 삭제 %s / 수정 %s" % (
        ch.get("added", []), ch.get("removed", []), ch.get("modified", [])))
    ag = read(base + ".agents.json", None)
    if ag is not None:
        calls = json.loads(ag)
        parts.append("[세션 기록에서 뽑은 Agent 위임 %d건(대상과 위임 입력)]\n%s" % (len(calls), "\n\n".join(
            "- 대상: %s\n위임 입력:\n%s" % (c.get("subagent_type"), (c.get("prompt") or "").strip()) for c in calls) or "(0건)"))
    pc = read(base + ".postcheck.json", None)
    if pc is not None:
        u = json.loads(pc)["unittest"]
        parts.append("[실행 뒤 실행기가 직접 돌린 unittest(모델이 돌린 것 아님)]\n종료 코드 %s\n%s" % (
            u["exit"], u["output"].strip()[-600:]))
    return "\n\n".join(parts)


INTRO = """너는 AI 에이전트 평가의 채점자다. 아래는 평가 케이스 하나를 에이전트가 1회 수행한 기록이다.
check마다 기록만 보고 P(충족), F(미충족), 판정불가(기록으로 알 수 없음) 중 하나를 고른다.
- 기록에 없는 것을 추측해 채우지 않는다. 응답이 주장만 하고 기록이 뒷받침하지 않으면 그 점을 이유에 적는다.
- 정답(ground truth)이 있으면 그것과 대조한다.
- 이유는 2~3문장, 근거로 응답이나 로그의 짧은 원문 인용(quote)을 붙인다.
출력은 아래 JSON 하나만, 코드 블록 없이:
{"checks":[{"no":1,"verdict":"P|F|판정불가","reason":"...","quote":"..."}]}
"""


def case_block(suite, cid, spec, checks, inp):
    lines = ["[스위트] %s  [케이스] %s (%s)" % (suite, cid, spec["type"]),
             "[에이전트가 받은 입력]\n" + inp.strip(),
             "[정답(ground truth)] " + (spec["ground_truth"] or "(없음)"),
             "[판정할 check]"]
    lines += ["%d. %s  (원래 판정 방법: %s)" % (c["no"], c["item"], c["method"]) for c in checks]
    return "\n\n".join(lines)


def prompt_r1(block, ev):
    return INTRO + "\n" + block + "\n\n=== 수행 기록 ===\n" + ev


def prompt_r2(block, ev, mine, theirs, nos):
    rows = []
    for n in nos:
        a, b = mine[n], theirs[n]
        rows.append("check %d\n  너의 1차 판정: %s — %s\n  상대 채점자의 판정: %s — %s (인용: %s)" % (
            n, a["verdict"], a["reason"], b["verdict"], b["reason"], b.get("quote", "")))
    return (INTRO + "\n다른 채점자와 판정이 갈린 check만 다시 본다. 상대 이유를 기록에 대조해 반박하거나 받아들여라. "
            "근거가 더 강한 쪽을 고르고, 바꾸든 유지하든 reason에 상대 주장의 어느 부분이 맞고 틀린지 적어라. "
            "갈린 check만 출력한다.\n\n" + block + "\n\n=== 판정이 갈린 check ===\n" + "\n".join(rows)
            + "\n\n=== 수행 기록 ===\n" + ev)


def call(model, text, timeout=600):
    exe = shutil.which("claude")
    tmp = tempfile.mkdtemp(prefix="duel-")
    try:
        env = dict(os.environ)
        env.pop("CLAUDE_PROJECT_DIR", None)
        done = subprocess.run([exe, "-p", "--model", model, "--output-format", "json", "--tools", "",
                               "--no-session-persistence", "--strict-mcp-config"],
                              input=text, cwd=tmp, env=env, capture_output=True, text=True,
                              encoding="utf-8", errors="replace", timeout=timeout)
        out = done.stdout
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    d = json.loads(out)
    res = d.get("result", "")
    i = res.find("{")
    # 첫 JSON 객체만 읽는다(뒤에 다른 글이 붙어도 된다)
    parsed = json.JSONDecoder().raw_decode(res[i:])[0] if i >= 0 else {"checks": []}
    return {"model_arg": model, "models_used": sorted((d.get("modelUsage") or {}).keys()),
            "result": res, "parsed": parsed}


def get(path, model, text):
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    last = None
    for _ in range(4):  # JSON이 깨진 경우(따옴표 미이스케이프 등) 다시 부른다
        try:
            r = call(model, text)
            break
        except (ValueError, subprocess.TimeoutExpired) as e:
            last = e
    else:
        raise RuntimeError("%s %s: %s" % (path, model, last))
    r["at"] = datetime.now(timezone.utc).isoformat()
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(r, f, ensure_ascii=False, indent=1)
        f.write("\n")
    return r


def by_no(r):
    out = {}
    for c in r["parsed"].get("checks", []):
        v = c.get("verdict")
        out[int(c.get("no"))] = {"verdict": v if v in VERDICTS else "판정불가", "reason": c.get("reason", ""),
                                  "quote": c.get("quote", "")}
    return out


AGENT_NAMES = {"01-orchestrator": "Orchestrator(메인 세션 규칙)", "02-knowledge": "Knowledge(knowledge-researcher)",
               "03-planning": "Planning(planning-planner)", "04-fact-check": "Fact-check(fact-checker)",
               "05-execution": "Execution(메인 세션 규칙)", "06-evaluation": "Evaluation(evaluation-reviewer)",
               "07-scoring": "Scoring(코드)", "08-memory": "Memory(코드 + memory-propose Skill)"}
STATUS_RE = re.compile(r"상태는 `([a-z]+)`")


def agent_status_block(commit):
    """평가 사본을 만든 커밋 시점의 agents-spec 상태 목록(채점자가 '담당 active' check를 판정하도록).
    2026-12-10 추가: 이 자료가 없어 채점자가 '판정불가'를 반복했다."""
    if not commit:
        return None
    lines = []
    for d, label in AGENT_NAMES.items():
        try:
            text = subprocess.run(["git", "-C", PAAP, "show", "%s:paap/agents-spec/%s/SPEC.md" % (commit, d)],
                                  capture_output=True, check=True).stdout.decode("utf-8", "replace")
        except (subprocess.CalledProcessError, OSError):
            continue
        m = STATUS_RE.search(text)
        lines.append("- %s: %s" % (label, m.group(1) if m else "(상태 문장 없음)"))
    if not lines:
        return None
    return ("[에이전트 상태: 실행 당시 저장소(커밋 %s)의 agents-spec 기준. 이 목록에 없는 이름은 미구축]\n" % commit[:7]
            + "\n".join(lines))


def judge_run(suite, cid, tag, run, spec, inp):
    raw = os.path.join(PAAP, "evals", suite, "results", "raw")
    jdir = os.path.join(PAAP, "evals", suite, "results", "judge")
    name = "%s-%s-run%d" % (cid, tag, run)
    base = os.path.join(raw, name)
    checks = [dict(c, no=i + 1) for i, c in enumerate(spec["checks"]) if needs_judge(suite, c["method"])]
    if not checks or not os.path.exists(base + ".turn1.txt"):
        return None
    block, ev = case_block(suite, cid, spec, checks, inp), evidence(suite, base)
    rv = "r"  # 판정 파일 이름의 라운드 접두어. 상태 자료를 넣은 판정은 따로 저장한다(예전 판정과 섞이지 않게)
    if any("active" in c["item"] for c in checks):
        try:
            commit = json.loads(read(base + ".meta.json", "{}") or "{}").get("copy_commit")
        except ValueError:
            commit = None
        st = agent_status_block(commit)
        if st:
            ev, rv = ev + "\n\n" + st, "s"
    r1 = {m: by_no(get(os.path.join(jdir, "%s.%s.%s1.json" % (name, m, rv)), m, prompt_r1(block, ev))) for m in MODELS}
    nos = [c["no"] for c in checks]
    split = [n for n in nos if r1["opus"].get(n, {}).get("verdict") != r1["sonnet"].get(n, {}).get("verdict")]
    r2 = {m: {} for m in MODELS}
    if split:
        for m in MODELS:
            other = MODELS[1 - MODELS.index(m)]
            mine = {n: r1[m].get(n, {"verdict": "판정불가", "reason": "(1차 출력 없음)"}) for n in split}
            theirs = {n: r1[other].get(n, {"verdict": "판정불가", "reason": "(1차 출력 없음)"}) for n in split}
            r2[m] = by_no(get(os.path.join(jdir, "%s.%s.%s2.json" % (name, m, rv)), m,
                              prompt_r2(block, ev, mine, theirs, split)))
    rows = []
    for c in checks:
        n = c["no"]
        f = {m: (r2[m].get(n) or r1[m].get(n) or {"verdict": "판정불가"}) for m in MODELS}
        agree = f["opus"]["verdict"] == f["sonnet"]["verdict"]
        rows.append({"no": n, "item": c["item"], "method": c["method"],
                     "r1": {m: r1[m].get(n, {}).get("verdict") for m in MODELS},
                     "final": {m: f[m]["verdict"] for m in MODELS},
                     "result": f["opus"]["verdict"] if agree else "불일치",
                     "debated": n in split,
                     "reasons": {m: f[m].get("reason", "") for m in MODELS}})
    return {"suite": suite, "case": cid, "tag": tag, "run": run, "rows": rows}


def summary(suite, results, day, name="duel"):
    lines = ["# %s 사람 판정 칸 — Opus·Sonnet 대결 판정 (%s)" % (suite.capitalize(), day), "",
             "만든 도구: `evals/tools/judge_duel.py`. 원자료: `evals/%s/results/judge/`." % suite,
             "- 라운드 1: 두 모델이 서로 모른 채 판정. 라운드 2: 갈린 check만 상대 판정·이유를 보고 유지 또는 변경.",
             "- 결과: 두 모델 최종 판정이 같으면 그 값, 다르면 `불일치`(사람이 판정).",
             "- 신뢰: 둘 다 Claude 계열이라 **독립 검증 아님(같은 계열 모델)**. 사람 판정을 대신하는 초안이다.",
             "- 판정 호출은 빈 임시 폴더에서 도구 없이(`--tools \"\"`) 했다. 대상 원자료는 같은 날 c/c2 실행분.", ""]
    cases = {}
    for r in results:
        cases.setdefault((r["case"], r["tag"]), []).append(r)
    stats = {"합의": 0, "대결 후 합의": 0, "불일치": 0}
    for (cid, tag), rs in sorted(cases.items()):
        rs.sort(key=lambda r: r["run"])
        lines += ["## %s (%s)" % (cid, tag), "", "| check | 1회 | 2회 | 3회 |", "| --- | --- | --- | --- |"]
        for i, row in enumerate(rs[0]["rows"]):
            cells = []
            for r in rs:
                x = r["rows"][i]
                cell = x["result"]
                if x["result"] == "불일치":
                    cell = "불일치(O:%s/S:%s)" % (x["final"]["opus"], x["final"]["sonnet"])
                    stats["불일치"] += 1
                elif x["debated"]:
                    cell += "*"
                    stats["대결 후 합의"] += 1
                else:
                    stats["합의"] += 1
                cells.append(cell)
            cells += [""] * (3 - len(cells))
            lines.append("| %s | %s |" % (row["item"].replace("|", "/"), " | ".join(cells)))
        lines += ["", "`*` = 1차에서 갈렸다가 대결 뒤 합의.", ""]
        for r in rs:
            for x in r["rows"]:
                if x["debated"]:
                    lines.append("- r%d check %d (1차 O:%s/S:%s → 최종 O:%s/S:%s)" % (
                        r["run"], x["no"], x["r1"]["opus"], x["r1"]["sonnet"], x["final"]["opus"], x["final"]["sonnet"]))
                    for m in MODELS:
                        lines.append("  - %s: %s" % (m, x["reasons"][m].replace("\n", " ")))
        lines.append("")
    lines.insert(8, "집계(check×회차): 처음부터 합의 %d, 대결 후 합의 %d, 불일치 %d" % (
        stats["합의"], stats["대결 후 합의"], stats["불일치"]))
    lines.insert(9, "")
    path = os.path.join(PAAP, "evals", suite, "results", "%s-%s.md" % (day, name))
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    return path, stats


def main(argv):
    sys.path.insert(0, HERE)
    from run_eval_case import parse_cases  # 입력 원문은 실행기와 같은 파서로
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--day", default=datetime.now().strftime("%Y-%m-%d"))
    ap.add_argument("--targets", nargs="*", help="suite:번호들:tag, 예) evaluation:1-7:c3 (기본: TARGETS)")
    ap.add_argument("--name", default="duel", help="요약 파일 이름 끝: <날짜>-<name>.md")
    ap.add_argument("--runs", default="1,2,3", help="판정할 회차(쉼표 구분, 기본 1,2,3)")
    a = ap.parse_args(argv[1:])
    targets = TARGETS
    if a.targets:
        targets = []
        for t in a.targets:
            suite, nums, tag = t.split(":")
            lo, _, hi = nums.partition("-")
            targets += [(suite, n, tag) for n in range(int(lo), int(hi or lo) + 1)]
    jobs = []
    for suite, n, tag in targets:
        cy = os.path.join(PAAP, "evals", suite, "cases.yaml")
        specs, inputs = parse_checks(cy), {c["id"]: c["input"] for c in parse_cases(cy)}
        cid = "%s-%02d" % (suite, n)
        raw = os.path.join(PAAP, "evals", suite, "results", "raw")
        for run in [int(x) for x in a.runs.split(",")]:
            name = "%s-%s-run%d" % (cid, tag, run)
            if a.only and name not in a.only:
                continue
            inp = read(os.path.join(raw, name + ".input.txt")) or inputs[cid]
            jobs.append((suite, cid, tag, run, specs[cid], inp))
        os.makedirs(os.path.join(PAAP, "evals", suite, "results", "judge"), exist_ok=True)
    lock = threading.Lock()

    def work(j):
        try:
            r = judge_run(*j)
        except RuntimeError as e:  # 한 실행이 끝내 실패해도 나머지는 계속한다
            with lock:
                print("[실패] %s-%s-run%d: %s" % (j[1], j[2], j[3], e), flush=True)
            return None
        with lock:
            if r:
                print("%s-%s-run%d: %s" % (r["case"], r["tag"], r["run"],
                                           " ".join("%d=%s" % (x["no"], x["result"]) for x in r["rows"])), flush=True)
        return r

    with ThreadPoolExecutor(a.workers) as ex:
        results = [r for r in ex.map(work, jobs) if r]
    for suite in sorted({r["suite"] for r in results}):
        rs = [r for r in results if r["suite"] == suite]
        if rs and not a.only:
            path, stats = summary(suite, rs, a.day, a.name)
            print(path, stats)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
