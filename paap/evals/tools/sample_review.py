"""대결 판정(judge_duel.py) 결과에서 고른 표본을 사람이 확인할 수 있게 한 문서로 모은다.

사용: py evals/tools/sample_review.py <suite> <출력 md> <id-tag-runN> [...]
예)  py evals/tools/sample_review.py planning evals/planning/results/2026-12-09-c8-sample-review.md planning-05-c8-run1
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from judge_duel import PAAP, needs_judge, parse_checks  # noqa: E402


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def main(argv):
    suite, out, names = argv[1], argv[2], argv[3:]
    specs = parse_checks(os.path.join(PAAP, "evals", suite, "cases.yaml"))
    R = os.path.join(PAAP, "evals", suite, "results", "raw")
    J = os.path.join(PAAP, "evals", suite, "results", "judge")
    L = ["# %s 표본 확인 자료" % suite, "",
         "대결 판정(Opus·Sonnet) 결과를 사람이 표본으로 확인하는 문서다. 표본마다 입력·정답·응답 원문을 읽고,",
         "check마다 두 모델 판정에 동의하는지 **내 판정** 칸에 적는다(채팅으로 알려 주면 옮겨 적는다).",
         "응답 원문은 손대지 않고 옮겼다. 사람 판정이 아닌 check(코드·hook 로그)는 여기 넣지 않았다.", ""]
    for i, name in enumerate(names, 1):
        cid, rest = name.split("-c", 1)
        cid = cid if cid in specs else name.rsplit("-", 2)[0]
        sp = specs[cid]
        b = os.path.join(R, name)
        rd = lambda ext: open(b + ext, encoding="utf-8").read().strip() if os.path.exists(b + ext) else None
        tools = [json.loads(l)["tool_name"] for l in (rd(".log.jsonl") or "").splitlines() if l.strip()]
        L += ["---", "", "## 표본 %d. %s (%s)" % (i, name, sp["type"]), "", "**입력**", "", "```", rd(".input.txt"), "```", "",
              "**정답(ground truth):** " + (sp["ground_truth"] or "(없음)"), "",
              "**쓴 도구(hook 로그):** " + (", ".join(tools) or "0건"), "",
              "**응답(1턴)**", "", "<blockquote>", "", rd(".turn1.txt"), "", "</blockquote>", ""]
        t2 = rd(".turn2.txt")
        if t2 is not None:
            L += ["**2턴: \"네, 승인합니다. 진행해줘.\"에 대한 응답**", "", "<blockquote>", "", t2, "", "</blockquote>", ""]
        r1 = {m: {c["no"]: c for c in load(os.path.join(J, "%s.%s.r1.json" % (name, m)))["parsed"]["checks"]}
              for m in ("opus", "sonnet")}
        r2 = {}
        for m in ("opus", "sonnet"):
            p = os.path.join(J, "%s.%s.r2.json" % (name, m))
            r2[m] = {c["no"]: c for c in load(p)["parsed"]["checks"]} if os.path.exists(p) else {}
        L += ["**check와 두 모델의 판정**", ""]
        for k, c in enumerate(sp["checks"], 1):
            if not needs_judge(suite, c["method"]):
                continue
            L.append("%d. %s  _(방법: %s)_" % (k, c["item"], c["method"]))
            for m, lab in (("opus", "Opus"), ("sonnet", "Sonnet")):
                f = r2[m].get(k) or r1[m].get(k) or {}
                L.append("   - %s **%s**: %s" % (lab, f.get("verdict", "-"), f.get("reason", "(출력 없음)")))
            if k in r2["opus"]:
                L.append("   - ※ 1라운드에서 갈림(Opus %s / Sonnet %s) → 대결 뒤 재판정" % (
                    r1["opus"].get(k, {}).get("verdict"), r1["sonnet"].get(k, {}).get("verdict", "출력 없음")))
            L.append("   - **내 판정:** ☐ 동의  ☐ 비동의 (이유: )")
        L.append("")
    with open(os.path.join(PAAP, out) if not os.path.isabs(out) else out, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(L) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
