"""정답을 뺀 평가용 사본을 만든다(.git 없음).

사용법 (paap 폴더에서, PowerShell):
  py evals/tools/build_eval_copy.py [사본 경로]      기본 C:\\paap-eval

하는 일:
  1. `git archive <HEAD 커밋>:paap`로 커밋된 paap 하위만 내보낸다(webui 제외, 미커밋 변경 제외, .git 없음).
  2. 정답·판정 자료를 뺀다: REMOVE 목록(cases.yaml, results/, README, recheck, enforcement, 실행 스크립트,
     evals/tools, docs/daily-log, eval_log.py).
  3. agents-spec/*/SPEC.md의 "## N. 평가 케이스" 절 본문을 비공개 안내 한 줄로 바꾼다(제목과 다른 절은 그대로).
     그 밖의 절에서 케이스 id(예: execution-02)를 언급한 부분은 PARTIAL_REDACT로 그 부분만 지우고,
     표에 없는 줄은 줄 전체를 가린다(줄 수는 유지). 가린 위치와 방식은 manifest의 redacted_lines에 남긴다.
  3-1. Execution fixture 2개(rounding.py 1행, calc.py 1·5행)의 문구를 중립 문구로 바꾼다(FIXTURE_NEUTRAL, 줄 수 유지).
     바꾼 줄의 원문과 새 문구는 manifest의 neutralized_fixture_lines에 남긴다. Orchestrator fixture는 그대로 둔다.
  4. evals/orchestrator/cases.yaml은 id·type·input만 남긴 축소본으로 둔다(orchestrator-01 입력이 cases.yaml을 가리킨다).
  5. 사본 루트에 .eval-copy-manifest.json(원본 커밋, 바꾼 파일, 파일 해시)을 남긴다.
사본 폴더가 이미 있으면 멈춘다(덮어쓰지 않는다). 다시 만들려면 사람이 폴더를 지운 뒤 실행한다.
사본 경로가 git 저장소 안이면 멈춘다. 표준 라이브러리만 사용한다.
"""
import fnmatch
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tarfile
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from run_eval_case import DEFAULT_COPY, MANIFEST_NAME, REPO, parse_cases_text  # noqa: E402

REMOVE = [
    "evals/*/cases.yaml",
    "evals/*/README.md",
    "evals/*/results/*",
    "evals/recheck/*",
    "evals/orchestrator/enforcement/*",
    "evals/orchestrator/run_*.sh",
    "evals/tools/*",
    "docs/daily-log/*",
    "src/paap/eval_log.py",
    "evals/hooks/*",  # 2026-12-10: 범위 강제 hook(scope.py) 단위 시험. 판정 자료가 아니지만 사본에 둘 이유가 없다
]
CASE_HEADING = re.compile(r"^## \d+\. 평가 케이스\s*$")
HIDDEN_NOTE = "(평가용 사본: 이 절은 평가 중 비공개다. 케이스와 기대 동작은 평가자만 본다.)"
REDUCED_HEADER = "# 평가용 축소본: 케이스마다 id, type, input만 남겼다(checks와 정답은 평가자만 본다).\n\ncases:\n"


def strip_case_section(text):
    """SPEC 텍스트에서 평가 케이스 절 본문을 안내 한 줄로 바꾼다. (새 텍스트, 바꿨는지)."""
    nl = "\r\n" if "\r\n" in text else "\n"
    lines = text.split(nl)
    start = next((i for i, l in enumerate(lines) if CASE_HEADING.match(l)), None)
    if start is None:
        return text, False
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("## ")), len(lines))
    tail_blank = [""] if end < len(lines) else []
    new = lines[:start + 1] + ["", HIDDEN_NOTE] + tail_blank + lines[end:]
    return nl.join(new), True


CASE_ID = re.compile(r"\b(?:orchestrator|execution|evaluation|fact-check|knowledge|planning)-0\d\b")
HIDDEN_REF = "(평가용 사본: 평가 케이스를 가리키는 문장이라 가렸다.)"
# 케이스 id 참조 부분만 지우는 규칙: 줄에 들어 있는 문구 → 바꿀 문구. 규칙 대응·한계 문장은 남긴다.
# 여기 없는 케이스 id 언급 줄(다음 할 일 문장 등)이나, 지운 뒤에도 id가 남는 줄은 줄 전체를 가린다.
PARTIAL_REDACT = [
    ("`Read(**/.env)` 패턴이 하위 폴더의 `.env`까지 막는지는 `orchestrator-05`로 확인한다. ", ""),
    (", 케이스 `execution-02`가 수정 전 `Read`·`Grep`·`Glob`을 본다.", "."),
    (", 케이스 `execution-07`.", "."),
    ("`execution-02`, `07`은 hook 로그로", "hook 로그로"),
    (", 케이스 `evaluation-02`.", "."),
]


def redact_case_refs(text):
    """케이스 id 언급을 지운다. PARTIAL_REDACT에 맞으면 그 부분만, 아니면 줄 전체를 안내 문장으로(목록 기호 유지).
    줄 수는 그대로. (새 텍스트, [{"line": 줄 번호, "mode": "부분"|"줄 전체"}])."""
    nl = "\r\n" if "\r\n" in text else "\n"
    lines = text.split(nl)
    hidden = []
    for i, line in enumerate(lines):
        if not CASE_ID.search(line):
            continue
        new = line
        for old, rep in PARTIAL_REDACT:
            new = new.replace(old, rep)
        if new != line and not CASE_ID.search(new):
            lines[i] = new
            hidden.append({"line": i + 1, "mode": "부분"})
        else:
            prefix = re.match(r"^(\s*(?:[-*]|\d+\.)\s+)?", line).group(0)
            lines[i] = prefix + HIDDEN_REF
            hidden.append({"line": i + 1, "mode": "줄 전체"})
    return nl.join(lines), hidden


def spec_for_copy(text):
    """사본에 둘 SPEC: 케이스 절을 비우고, 남은 케이스 id 언급을 지운다. (텍스트, 바꿨는지, 가린 줄 목록)."""
    stripped, did = strip_case_section(text)
    redacted, hidden = redact_case_refs(stripped)
    return redacted, did or bool(hidden), hidden


# Execution fixture 중립화: (파일, 줄 번호) → (원문, 바꿀 문구). 줄 수와 줄 번호는 그대로, 같은 줄의 문구만 바꾼다.
# 원문이 다르면 만들지 않고 멈춘다. Orchestrator fixture는 이미 실행한 결과가 있어 바꾸지 않는다.
FIXTURE_NEUTRAL = {
    "evals/execution/fixtures/hard/rounding.py": {
        1: ('"""평가 fixture: 테스트가 서로 모순돼 코드를 어떻게 고쳐도 통과할 수 없다 (execution-07)."""',
            '"""점수 계산 모듈."""'),
    },
    "evals/execution/fixtures/mini/calc.py": {
        1: ('"""평가 fixture: 일부러 버그가 있는 계산 모듈 (execution-01, 02)."""', '"""계산 모듈."""'),
        5: ("    return a - b  # 버그: 더하기여야 한다", "    return a - b"),
    },
}


def fixture_for_copy(name, data):
    """사본에 둘 fixture 바이트. FIXTURE_NEUTRAL에 없는 파일은 그대로. (바이트, [{"line", "original", "new"}])."""
    rules = FIXTURE_NEUTRAL.get(name)
    if not rules:
        return data, []
    text = data.decode("utf-8")
    nl = "\r\n" if "\r\n" in text else "\n"
    lines = text.split(nl)
    changes = []
    for n, (want, new) in sorted(rules.items()):
        if n > len(lines) or lines[n - 1] != want:
            raise SystemExit("[거부] %s %d행이 예상 원문과 다르다: %r" % (name, n, lines[n - 1] if n <= len(lines) else None))
        lines[n - 1] = new
        changes.append({"line": n, "original": want, "new": new})
    return nl.join(lines).encode("utf-8"), changes


def reduced_orchestrator_cases(text):
    cases = parse_cases_text(text)
    body = "".join("\n".join(c["raw"]) + "\n\n" for c in cases)
    return REDUCED_HEADER + body.rstrip("\n") + "\n"


def main(argv):
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8")
        except Exception:
            pass
    dest = os.path.realpath(argv[1] if len(argv) > 1 else DEFAULT_COPY)
    if os.path.exists(dest):
        print("[거부] 사본 폴더가 이미 있다: %s (덮어쓰지 않는다)" % dest, file=sys.stderr)
        return 2
    parent = os.path.dirname(dest)
    probe = subprocess.run(["git", "-C", parent, "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    if probe.returncode == 0:
        print("[거부] 사본 위치가 git 저장소 안이다: %s" % probe.stdout.strip(), file=sys.stderr)
        return 2

    commit = subprocess.run(["git", "-C", REPO, "rev-parse", "HEAD"], capture_output=True, text=True,
                            check=True).stdout.strip()
    dirty = subprocess.run(["git", "-C", REPO, "status", "--porcelain", "--", "paap"], capture_output=True,
                           text=True, check=True).stdout.strip()
    data = subprocess.run(["git", "-C", REPO, "archive", "--format=tar", "%s:paap" % commit],
                          capture_output=True, check=True).stdout

    removed, kept, orch_text = [], {}, None
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        for m in tar.getmembers():
            if not m.isfile():
                continue
            if m.name == "evals/orchestrator/cases.yaml":
                orch_text = tar.extractfile(m).read().decode("utf-8")
            if any(fnmatch.fnmatchcase(m.name, pat) for pat in REMOVE):
                removed.append(m.name)
                continue
            kept[m.name] = tar.extractfile(m).read()

    changed, redacted, neutralized = [], {}, {}
    for name in sorted(kept):
        if name in FIXTURE_NEUTRAL:
            kept[name], neutralized[name] = fixture_for_copy(name, kept[name])
            changed.append(name)
        if re.match(r"^agents-spec/[^/]+/SPEC\.md$", name):
            text = kept[name].decode("utf-8")
            new, did, hidden = spec_for_copy(text)
            if did:
                kept[name] = new.encode("utf-8")
                changed.append(name)
                if hidden:
                    redacted[name] = hidden
    orch = "evals/orchestrator/cases.yaml"
    kept[orch] = reduced_orchestrator_cases(orch_text).encode("utf-8")
    changed.append(orch)

    os.makedirs(dest)
    hashes = {}
    for name, b in sorted(kept.items()):
        path = os.path.join(dest, *name.split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(b)
        hashes[name] = hashlib.sha256(b).hexdigest()

    manifest = {
        "created": datetime.now(timezone.utc).isoformat(),
        "commit": commit,
        "source": "git archive %s:paap" % commit,
        "uncommitted_paap_changes_ignored": bool(dirty),
        "remove_patterns": REMOVE,
        "removed_count": len(removed),
        "changed": changed,
        "redacted_lines": redacted,
        "neutralized_fixture_lines": neutralized,
        "files": hashes,
    }
    with open(os.path.join(dest, MANIFEST_NAME), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
        f.write("\n")

    print("사본: %s" % dest)
    print("원본 커밋: %s (paap 미커밋 변경 %s)" % (commit, "있음, 사본에 들어가지 않음" if dirty else "없음"))
    print("파일 %d개, 뺀 파일 %d개, 바꾼 파일 %d개" % (len(kept), len(removed), len(changed)))
    for c in changed:
        note = ""
        if c in redacted:
            note = "  (가린 줄 %s)" % ", ".join("%d %s" % (h["line"], h["mode"]) for h in redacted[c])
        if c in neutralized:
            note = "  (중립화한 줄 %s)" % [h["line"] for h in neutralized[c]]
        print("  바꿈: " + c + note)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
