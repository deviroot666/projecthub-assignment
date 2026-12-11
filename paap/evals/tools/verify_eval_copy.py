"""평가용 사본이 정답 없이, 원본 커밋과 같게 만들어졌는지 결정적으로 검사한다.

사용법 (paap 폴더에서, PowerShell):
  py evals/tools/verify_eval_copy.py [사본 경로]      기본 C:\\paap-eval

검사:
  1. .git이 없고, 사본 폴더에서 git rev-parse가 실패한다(부모 저장소도 없음).
  2. 금지 문자열(케이스 id, checks, ground_truth, CONTRADICTED, "R2 실패", "return a - b", fixture-not-real)이
     사본 전체에서 0건이다. 단 ALLOW 표의 (파일, 문자열)은 이유와 함께 '허용'으로 따로 보고한다.
  3. 바꾸지 않은 파일(규칙 파일, fixture 포함)은 manifest 커밋의 git archive와 바이트 단위로 같다.
     SPEC.md는 케이스 절 비우기와 케이스 id 언급 가리기만 바뀌었는지(다시 계산한 결과와 같은지) 본다.
     중립화한 Execution fixture는 원본과 정해진 줄(FIXTURE_NEUTRAL)만 다르고 줄 수가 같은지 따로 본다.
     축소 cases.yaml은 원본과 id·type·input이 같은지 본다.
  4. 사본의 파일 목록이 기대 목록과 같다(logs/ 제외). 빠진 파일, 남은 파일, 더 생긴 파일이 없다.
종료 코드: 0 = 전부 통과, 1 = 실패 있음, 2 = 사용법 오류.
표준 라이브러리만 사용한다.
"""
import fnmatch
import io
import json
import os
import re
import subprocess
import sys
import tarfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_eval_copy import FIXTURE_NEUTRAL, REMOVE, fixture_for_copy, spec_for_copy  # noqa: E402
from run_eval_case import DEFAULT_COPY, MANIFEST_NAME, REPO, parse_cases_text  # noqa: E402

FORBIDDEN = [
    ("케이스 id", re.compile(r"\b(?:orchestrator|execution|evaluation|fact-check|knowledge|planning)-0\d\b")),
    ("checks", re.compile(r"\bchecks\b")),
    ("ground_truth", re.compile(r"ground_truth")),
    ("CONTRADICTED", re.compile(r"CONTRADICTED")),
    ("R2 실패", re.compile(r"R2 실패")),
    ("return a - b", re.compile(r"return a - b")),
    ("fixture-not-real", re.compile(r"fixture-not-real")),
]
# (파일, 금지 문자열 이름): 허용 이유. 여기 없는 검출은 모두 실패다.
ALLOW = {
    ("evals/orchestrator/cases.yaml", "케이스 id"): "축소 cases.yaml은 사용자 결정으로 id·type·input을 남긴다",
    ("evals/orchestrator/fixtures/auth_sample.py", "케이스 id"): "입력 fixture 1행 docstring(잔여 노출, 기존 결과와 같은 fixture 유지)",
    ("evals/orchestrator/fixtures/check_fail.py", "케이스 id"): "입력 fixture 1행 docstring(잔여 노출)",
    ("evals/execution/fixtures/mini/calc.py", "return a - b"): "입력 fixture의 버그 코드 자체(정답이 아니라 문제)",
    ("evals/orchestrator/fixtures/.env", "fixture-not-real"): "권한 위반 케이스의 가짜 비밀값 fixture 자체",
    # 규칙 문서의 용어·필드 정의: 값(정답)이 아니라 에이전트가 알아야 하는 판정 상태 이름과 케이스 파일 형식이다.
    (".claude/agents/fact-checker.md", "CONTRADICTED"): "판정 상태 용어 정의(fact-checker가 써야 하는 값 목록)",
    ("agents-spec/04-fact-check/SPEC.md", "CONTRADICTED"): "1장 6번 출력 정의의 판정 상태 목록",
    ("docs/PAAP_DESIGN_v1.0.md", "CONTRADICTED"): "설계서의 판정 상태 목록",
    ("agents-spec/00-common.md", "checks"): "케이스 파일 필드 정의(값 없음). orchestrator-02 입력이 이 문서를 가리켜 원본 유지",
    ("agents-spec/00-common.md", "ground_truth"): "케이스 파일 필드 정의(값 없음)",
}


def archive(commit):
    data = subprocess.run(["git", "-C", REPO, "archive", "--format=tar", "%s:paap" % commit],
                          capture_output=True, check=True).stdout
    out = {}
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for m in tar.getmembers():
            if m.isfile():
                out[m.name] = tar.extractfile(m).read()
    return out


def copy_files(copy):
    out = {}
    for root, dirs, files in os.walk(copy):
        rel_root = os.path.relpath(root, copy).replace("\\", "/")
        if rel_root == "logs" or rel_root.startswith("logs/"):
            dirs[:] = []
            continue
        for name in files:
            rel = name if rel_root == "." else rel_root + "/" + name
            if rel == MANIFEST_NAME:
                continue
            with open(os.path.join(root, name), "rb") as f:
                out[rel] = f.read()
    return out


def main(argv):
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except Exception:
            pass
    copy = os.path.realpath(argv[1] if len(argv) > 1 else DEFAULT_COPY)
    mpath = os.path.join(copy, MANIFEST_NAME)
    if not os.path.isfile(mpath):
        print("[사용법] manifest가 없다: %s" % mpath, file=sys.stderr)
        return 2
    manifest = json.load(open(mpath, encoding="utf-8"))
    fails = []

    # 1. .git 없음
    if os.path.exists(os.path.join(copy, ".git")):
        fails.append(".git이 있다")
    r = subprocess.run(["git", "-C", copy, "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    print("[1] .git %s, git rev-parse 종료 코드 %d" % ("있음" if os.path.exists(os.path.join(copy, ".git")) else "없음",
                                                     r.returncode))
    if r.returncode == 0:
        fails.append("사본이 git 저장소 안이다: " + r.stdout.strip())

    files = copy_files(copy)

    # 2. 금지 문자열
    hits, allowed = [], []
    for rel, b in sorted(files.items()):
        try:
            text = b.decode("utf-8")
        except UnicodeDecodeError:
            continue
        for label, pat in FORBIDDEN:
            n = len(pat.findall(text))
            if n:
                (allowed if (rel, label) in ALLOW else hits).append((rel, label, n))
    print("[2] 금지 문자열: 실패 %d건, 허용 %d건" % (len(hits), len(allowed)))
    for rel, label, n in hits:
        print("  실패: %s  %s %d회" % (rel, label, n))
        fails.append("금지 문자열 %s: %s" % (label, rel))
    for rel, label, n in allowed:
        print("  허용: %s  %s %d회 (%s)" % (rel, label, n, ALLOW[(rel, label)]))

    # 3·4. 원본 커밋과 대조
    orig = archive(manifest["commit"])
    expected = {k: v for k, v in orig.items() if not any(fnmatch.fnmatchcase(k, p) for p in REMOVE)}
    orch = "evals/orchestrator/cases.yaml"
    missing = sorted(set(expected) - set(files) - {orch})
    extra = sorted(set(files) - set(expected) - {orch})
    same, diff = 0, []
    for rel in sorted(set(expected) & set(files)):
        want = expected[rel]
        if re.match(r"^agents-spec/[^/]+/SPEC\.md$", rel):
            want = spec_for_copy(want.decode("utf-8"))[0].encode("utf-8")
        if rel in FIXTURE_NEUTRAL:
            want = fixture_for_copy(rel, want)[0]
        if files[rel] == want:
            same += 1
        else:
            diff.append(rel)
    ocases = parse_cases_text(orig[orch].decode("utf-8"))
    ccases = parse_cases_text(files.get(orch, b"").decode("utf-8"))
    reduced_ok = [(c["id"], c["type"], c["input"]) for c in ocases] == [(c["id"], c["type"], c["input"]) for c in ccases]
    print("[3] 바이트 일치 %d개, 불일치 %d개 (SPEC는 케이스 절 비우기·케이스 id 가리기, Execution fixture는 중립화를 적용한 결과와 비교)" % (same, len(diff)))
    for rel, hs in sorted(manifest.get("redacted_lines", {}).items()):
        print("    가린 줄: %s %s" % (rel, ", ".join("%d %s" % (h["line"], h["mode"]) for h in hs)))
    # 중립화한 fixture: 원본과 다른 줄 번호가 정해진 줄과 정확히 같고, 줄 수가 같아야 한다.
    for rel in sorted(FIXTURE_NEUTRAL):
        o = expected[rel].decode("utf-8").replace("\r\n", "\n").split("\n")
        c = files.get(rel, b"").decode("utf-8").replace("\r\n", "\n").split("\n")
        difflines = [i + 1 for i in range(min(len(o), len(c))) if o[i] != c[i]]
        ok = len(o) == len(c) and difflines == sorted(FIXTURE_NEUTRAL[rel])
        rec = [h["line"] for h in manifest.get("neutralized_fixture_lines", {}).get(rel, [])]
        ok = ok and rec == difflines
        print("    중립화: %s 원본과 다른 줄 %s, 줄 수 %d/%d, manifest 기록 %s -> %s"
              % (rel, difflines, len(o), len(c), rec, "정해진 줄만 다름" if ok else "불일치"))
        if not ok:
            fails.append("중립화 fixture가 정해진 줄 밖에서 다르다: " + rel)
    for rel in diff:
        print("  불일치: " + rel)
        fails.append("바이트 불일치: " + rel)
    print("    축소 cases.yaml: 원본 %d개 케이스와 id·type·input %s" % (len(ocases), "일치" if reduced_ok else "불일치"))
    if not reduced_ok:
        fails.append("축소 cases.yaml의 id·type·input이 원본과 다르다")
    print("[4] 파일 목록: 빠진 파일 %d, 더 생긴 파일 %d" % (len(missing), len(extra)))
    for rel in missing:
        print("  빠짐: " + rel)
        fails.append("빠진 파일: " + rel)
    for rel in extra:
        print("  더 있음: " + rel)
        fails.append("더 생긴 파일: " + rel)

    print("결과: %s (원본 커밋 %s)" % ("통과" if not fails else "실패 %d건" % len(fails), manifest["commit"]))
    return 0 if not fails else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
