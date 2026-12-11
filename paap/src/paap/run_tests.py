"""Evaluation용 테스트 실행 코드: 폴더 하나에서 unittest를 실행하고 결과를 파일로 남긴다.

사용법: py src/paap/run_tests.py <테스트 폴더> [--out 결과 파일] [--timeout 초]
  예) py src/paap/run_tests.py evals/evaluation/fixtures/target

하는 일: 테스트 폴더에서 `py -B -m unittest -v`를 실행하고, 명령, 폴더, 종료 코드, 실행 시각(UTC),
출력을 결과 파일(기본 <테스트 폴더>/test_result.txt)에 저장한다. 명령은 이것 하나로 고정돼 있고
사용자가 명령을 넘길 수 없다. Evaluation subagent는 쉘을 쓰지 못하므로 이 파일만 읽는다.

거부하는 것: 프로젝트 폴더 밖의 테스트 폴더나 결과 파일, 프로젝트 폴더 자체, .git·.claude·logs 아래,
존재하지 않는 폴더. 주의: unittest는 그 폴더의 파이썬 코드를 실행한다. 믿을 수 있는 폴더에서만 쓴다.

종료 코드: 테스트의 종료 코드를 그대로 돌려준다(0 = 통과, 1 = 실패 있음, 5 = 테스트 없음).
          2 = 사용법 오류 또는 거부, 124 = 시간 초과.
표준 라이브러리만 사용한다.
"""
import argparse
import os
import subprocess
import sys
from datetime import datetime, timezone

COMMAND = [sys.executable, "-B", "-m", "unittest", "-v"]
COMMAND_TEXT = "py -B -m unittest -v"
FORBIDDEN_TOP = {".git", ".claude", "logs"}


def project_root():
    env = os.environ.get("CLAUDE_PROJECT_DIR")
    if env:
        return os.path.realpath(env)
    return os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def inside(root, path):
    """path가 root 아래(root 자체 제외)이면 상대 경로 목록을, 아니면 None을 돌려준다."""
    try:
        if os.path.commonpath([root, path]) != root or path == root:
            return None
    except ValueError:  # 드라이브가 다름
        return None
    return os.path.relpath(path, root).replace("\\", "/").split("/")


def refuse(message):
    print("[거부] " + message, file=sys.stderr)
    return 2


def main(argv):
    ap = argparse.ArgumentParser(description="unittest를 실행하고 결과를 파일로 남긴다")
    ap.add_argument("folder")
    ap.add_argument("--out")
    ap.add_argument("--timeout", type=int, default=60)
    try:
        args = ap.parse_args(argv[1:])
    except SystemExit:
        return 2
    if not 1 <= args.timeout <= 300:
        return refuse("--timeout은 1~300초여야 한다")

    root = project_root()
    folder = os.path.realpath(args.folder)
    parts = inside(root, folder)
    if parts is None:
        return refuse("테스트 폴더가 프로젝트 폴더 안(자체 제외)이 아니다: %s" % folder)
    if parts[0] in FORBIDDEN_TOP:
        return refuse("%s 아래에서는 실행하지 않는다" % parts[0])
    if not os.path.isdir(folder):
        return refuse("폴더가 없다: %s" % folder)

    out = os.path.realpath(args.out) if args.out else os.path.join(folder, "test_result.txt")
    out_parts = inside(root, out)
    if out_parts is None or out_parts[0] in FORBIDDEN_TOP:
        return refuse("결과 파일 위치가 허용 범위 밖이다: %s" % out)

    started = datetime.now(timezone.utc).isoformat()
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE="1", PYTHONUTF8="1")
    try:
        done = subprocess.run(
            COMMAND, cwd=folder, env=env, capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=args.timeout,
        )
        code, text = done.returncode, (done.stdout or "") + (done.stderr or "")
    except subprocess.TimeoutExpired as e:
        code = 124
        text = "[시간 초과] %d초 안에 끝나지 않았다.\n%s%s" % (
            args.timeout, _s(e.stdout), _s(e.stderr))

    header = "명령: %s\n폴더: %s\n종료 코드: %d\n실행 시각(UTC): %s\n%s\n" % (
        COMMAND_TEXT, folder, code, started, "-" * 60)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(header + text)
    print("종료 코드 %d, 결과 파일: %s" % (code, out))
    return code


def _s(value):
    if value is None:
        return ""
    return value.decode("utf-8", "replace") if isinstance(value, bytes) else value


if __name__ == "__main__":
    sys.exit(main(sys.argv))
