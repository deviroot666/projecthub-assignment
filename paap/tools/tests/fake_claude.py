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
    seqf, seq = os.environ.get("FAKE_JUDGE_COUNTER"), os.environ.get("FAKE_SCORE_SEQ")   # 심사 호출마다 다음 점수("3,3,8")
    if seqf and seq:
        n = int(open(seqf).read() or 0) if os.path.exists(seqf) else 0
        open(seqf, "w").write(str(n + 1))
        os.environ["FAKE_SCORE"] = seq.split(",")[min(n, len(seq.split(",")) - 1)]
    sc = int(os.environ["FAKE_SCORE"]) if os.environ.get("FAKE_SCORE") else (9 if jm == "pass" else 3)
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
    seq = os.environ.get("FAKE_UNMET_SEQ")      # 예: "2,1,0" = 이어받기 호출마다 미충족 개수(작업 4개 중 앞에서부터)
    if seq:
        counter = os.environ["FAKE_COUNTER"]
        n = int(open(counter).read()) if os.path.exists(counter) else 0
        open(counter, "w").write(str(n + 1))
        k = int(seq.split(",")[min(n, len(seq.split(",")) - 1)])
        tasks = [{"ref": "T%d" % (i + 1), "result": "미충족" if i < k else "충족", "note": "수정해도 되는 파일 노트" if i < k else "ok"} for i in range(4)]
        open(os.path.join(target, "paap-result.json"), "w").write(json.dumps(
            {"tasks": tasks, "commands": [{"cmd": "py -B -m unittest", "exit": 1 if k else 0}]}))
        if os.environ.get("FAKE_PROMPT_OUT"):
            open(os.environ["FAKE_PROMPT_OUT"], "a", encoding="utf-8").write(prompt + "\n#####\n")
    else:
        open(os.path.join(target, "paap-result.json"), "w").write("{}")
    if mode == "outside":
        open(os.path.join(os.getcwd(), "stray.txt"), "w").write("x")
    print(json.dumps({"session_id": "s1", "result": "끝", "num_turns": 2}))
