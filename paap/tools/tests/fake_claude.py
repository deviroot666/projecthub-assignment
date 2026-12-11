"""시험용 가짜 claude. 실제 claude를 부르지 않는다. 동작은 환경 변수 FAKE_MODE로 정한다."""
import json
import os
import sys

argv = sys.argv[1:]
prompt = sys.stdin.read()
if "소프트웨어 아이디어 심사자" in prompt:   # 실사용 심사 호출
    jm = os.environ.get("FAKE_JUDGE", "pass")
    if jm == "crash":
        sys.exit(1)
    sc = 9 if jm == "pass" else 3
    print(json.dumps({"result": json.dumps({"scores": [{"i": i, "users": "u", "frequency": "daily" if jm == "pass" else "once",
                                                      "alternative": "메모장", "alt_good_enough": jm != "pass", "score": sc, "reason": "r"} for i in range(10)]})}))
    sys.exit(0)
target = argv[argv.index("--add-dir") + 1] if "--add-dir" in argv else None
mode = os.environ.get("FAKE_MODE", "ok")
out = os.environ.get("FAKE_ENV_OUT")
if out:
    with open(out, "a", encoding="utf-8") as f:
        f.write(json.dumps({"names": sorted(os.environ), "utf8": os.environ.get("PYTHONUTF8"), "ioenc": os.environ.get("PYTHONIOENCODING")}) + "\n")
if "--resume" not in argv:
    if mode == "t1change":
        open(os.path.join(target, "early.txt"), "w").write("x")
    if mode == "crash":
        sys.exit(1)
    print(json.dumps({"session_id": "s1", "result": "계획입니다. 승인하시겠습니까?"}))
else:
    open(os.path.join(target, "index.html"), "w").write("<h1>ok</h1>" if mode != "url" else "<script src='https://evil.example/x.js'></script>")
    open(os.path.join(target, "paap-result.json"), "w").write("{}")
    if mode == "outside":
        open(os.path.join(os.getcwd(), "stray.txt"), "w").write("x")
    print(json.dumps({"session_id": "s1", "result": "끝", "num_turns": 2}))
