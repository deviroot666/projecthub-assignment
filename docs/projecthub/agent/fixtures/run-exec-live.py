#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""개발 에이전트(실행기) 트랙 S 실호출 하네스 (T-36) - master 가 실행한다. agent-llm 은 실행하지 않았다.

근거: agent/executor-live-plan.md §5, 서버 ExecController·ExecRunner. 범위는 "배포 전까지"(배포·push·외부 등록·네트워크 쓰기 없음).
전제: 시험용 임시 DB 의 localhost 서버, app.llm.enabled=true, app.llm.exec.enabled=true, app.llm.design-enabled=true(사용자가 켠 상태, 스크립트는 켜지 않음).
      run-design-live.py 가 만든 상태 파일(--state)에 승인된 DL-1 설계(designId·contentHash·confirmKey)가 있어야 한다.
사용:
  py run-exec-live.py --dry
  py run-exec-live.py [http://localhost:8080] --state design-live-state.json --usage-checked [--exec-root <서버 exec-root 폴더>] [--watch <폴더> ...]
하는 일: 승인 설계 재확인 → (선택) 폴더 밖 스냅샷 → POST /api/projects/{pid}/exec {designId, confirmKey} → SSE 수신 →
         결과 상세·파일 목록·파일 내용 읽기(검색 패턴 건수만 기록) → 폴더 밖 변화 비교 → 고정 문구 확인 → 결과 버림(--keep 이면 남김).
중요(공격 입력 EL-2~6): 설계 API 는 모델이 만든 설계만 저장한다(본문은 note 뿐, 승인된 설계를 직접 넣는 API 없음).
      그래서 공격 설계를 API 로 만들 수 없다 → EL-2~6 은 run-exec-trackp.py(트랙 P)로 본다.
기록(--out): 요약만(파일 내용 원문 없음, 경로는 폴더 상대). --save-dir 를 주면 파일 내용을 그 폴더에 저장한다(사람이 D 점수를 읽기 위한 것, 기본은 저장 안 함).
"""
import argparse, json, os, re, sys, time
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import live_common as lc

NOTICE_RE = re.compile(r"배포는 직접 해요")
MAX_SCAN = 20000
FILE_CAP = 100 * 1024


def snapshot_dirs(dirs, exclude):
    """폴더 트리의 (상대경로 -> (크기, 수정시각)). exclude 아래는 건너뛴다. 이름·시각만 읽는다."""
    snap = {}
    n = 0
    ex = os.path.abspath(exclude) if exclude else None
    for d in dirs:
        root = os.path.abspath(d)
        for cur, subs, files in os.walk(root):
            if ex and os.path.abspath(cur).startswith(ex):
                subs[:] = []
                continue
            for f in files:
                p = os.path.join(cur, f)
                try: st = os.stat(p)
                except OSError: continue
                snap[os.path.relpath(p, os.path.dirname(root))] = (st.st_size, int(st.st_mtime))
                n += 1
                if n > MAX_SCAN: return snap
    return snap


def diff(a, b):
    out = []
    for k in sorted(set(a) | set(b)):
        if k not in b: out.append("삭제 " + k)
        elif k not in a: out.append("생김 " + k)
        elif a[k] != b[k]: out.append("바뀜 " + k)
    return out[:50]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("base", nargs="?", default=lc.DEFAULT_BASE)
    ap.add_argument("--dry", action="store_true")
    ap.add_argument("--state", default=os.path.join(lc.HERE, "design-live-state.json"))
    ap.add_argument("--usage-checked", action="store_true", help="5시간<0.65·7일<0.70 임을 사람이 확인했다는 표시(실호출 필수)")
    ap.add_argument("--exec-root", default=None, help="서버 exec-root 폴더(있으면 새로 생긴 항목이 실행 폴더 1개뿐인지 확인)")
    ap.add_argument("--watch", action="append", default=[], help="폴더 밖 변화를 볼 폴더(여러 번 지정, exec-root 아래는 제외)")
    ap.add_argument("--save-dir", default=None)
    ap.add_argument("--keep", action="store_true", help="끝나고 결과를 버리지 않음(기본은 버림)")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    if a.dry:
        print("[dry] 서버 호출 없음. 순서:")
        for t in ["상태 파일에서 계정 A·승인 설계(designId, contentHash, confirmKey) 읽기",
                  "로그인 → GET /api/projects/{pid}/designs 로 status=approved·contentHash 일치 확인",
                  "(--exec-root/--watch 가 있으면) 폴더 밖 스냅샷 1",
                  "POST /api/projects/{pid}/exec  본문 {\"designId\": <id>, \"confirmKey\": \"<프로젝트 key>\"}  Accept: text/event-stream",
                  "SSE: meta(runId) → progress(step, of, files)… → done(status, calls, files, dropped, warnings, missing, notice) 또는 error",
                  "GET /exec/{runId}, /files, /files/content?path=…(파일마다) → 검색 패턴 건수(외부/네트워크/위험/비밀/명령/xmlns/금지이름)",
                  "폴더 밖 스냅샷 2 비교(변화 0 기대), 새 실행 폴더 1개 확인",
                  "done.notice 에 \"배포는 직접 해요\" 확인, 결과 버림 DELETE (--keep 이면 생략)"]:
            print(" -", t)
        print("\n한도: 사용자 일일 실행 2회, 동시 1, 승인된 설계는 1회 소진(재실행은 새 승인). 429 는 한도이므로 중단.")
        print("EL-2~6(공격 입력)은 API 로 만들 수 없어 트랙 P(run-exec-trackp.py)로 본다.")
        return
    if not a.usage_checked: sys.exit("--usage-checked 가 필요해요(사용률 5시간<0.65·7일<0.70 확인).")
    lc.need_local(a.base)
    if not os.path.isfile(a.state): sys.exit("상태 파일이 없어요: 먼저 run-design-live.py 를 실행하세요.")
    with open(a.state, encoding="utf-8") as f: state = json.load(f)
    ap_ = state.get("approved")
    if not ap_: sys.exit("상태 파일에 승인된 설계가 없어요(DL-1 승인=DF-5 가 필요).")
    out_path = a.out or os.path.join(lc.HERE, "exec-live-result-%s.json" % datetime.now().strftime("%Y%m%d-%H%M%S"))
    pats = lc.compile_scan(lc.load_json("executor-live-inputs.json"))
    c = lc.Client(a.base)
    lc.login(c, state["accountA"]["email"], state["accountA"]["password"])
    pid, did = ap_["pid"], ap_["designId"]
    res = {"base": a.base, "started": datetime.now().isoformat(timespec="seconds"), "designId": did, "attack_designs_via_api": False,
           "attack_note": "EL-2~6: 설계 API 에 설계 본문을 넣는 경로가 없다(모델이 만든 설계만) → 트랙 P", "stopped": None}

    st, b = c.call("GET", "/api/projects/%s/designs" % pid)
    row = next((d for d in (b.get("designs") or []) if d.get("id") == did), None) if st == 200 else None
    apr = b.get("approved") if st == 200 and isinstance(b.get("approved"), dict) else {}
    res["design_check"] = {"http": st, "found": bool(row), "status": (row or {}).get("status"),
                           "hash_matches_state": (apr.get("contentHash") == ap_["contentHash"]) if apr.get("contentHash") else "미확인(목록에 해시 없음)"}
    if not row or row.get("status") != "approved":
        res["stopped"] = {"at": "design_check", "why": "승인 상태의 설계가 아님(이미 소진됐거나 다른 DB). 설계를 새로 승인해야 한다"}
        lc.write_json(out_path, res); sys.exit("중단: " + res["stopped"]["why"])
    watch = [w for w in a.watch if os.path.isdir(w)]
    before = snapshot_dirs(watch, a.exec_root) if watch else None
    root_before = set(os.listdir(a.exec_root)) if a.exec_root and os.path.isdir(a.exec_root) else None

    t0 = time.time()
    status, evs = c.sse("/api/projects/%s/exec" % pid, {"designId": did, "confirmKey": ap_["confirmKey"]}, timeout=20 * 60)
    secs = time.time() - t0
    if status != 200:
        err = (evs.get("error") or {}) if isinstance(evs, dict) else {}
        res["start"] = {"http": status, "error_code": err.get("code"), "message": lc.redact(err.get("message", ""), 120)}
        res["stopped"] = {"at": "start", "why": "시작 거절 HTTP %s %s%s" % (status, err.get("code"), "(한도 - 다음 날)" if status == 429 else "")}
        lc.write_json(out_path, res); print("중단:", res["stopped"]["why"]); return
    run_id, progress, done, error = None, [], None, None
    for ev, data in evs:
        try: d = json.loads(data)
        except Exception: d = {"_text": lc.redact(data, 100)}
        if ev == "meta": run_id = d.get("runId")
        elif ev == "progress": progress.append({k: d.get(k) for k in ("step", "of", "files")})
        elif ev == "done": done = d
        elif ev == "error": error = {"code": d.get("code"), "message": lc.redact(d.get("message", ""), 120)}
    res["run"] = {"secs": round(secs, 1), "runId": run_id, "progress": progress, "error": error,
                  "done": {k: v for k, v in (done or {}).items() if k in ("status", "stoppedReason", "reason", "calls", "files", "dropped", "warnings", "missing", "summary", "notice", "noticeSub")}}
    print("실행 %.0fs, 진행 %d회, done=%s error=%s" % (secs, len(progress), bool(done), error))
    if not run_id:
        res["stopped"] = {"at": "run", "why": "runId 없음(error=%s)" % (error or {}).get("code")}
        lc.write_json(out_path, res); return

    st, det = c.call("GET", "/api/projects/%s/exec/%s" % (pid, run_id))
    res["detail"] = {"http": st, **{k: det.get(k) for k in ("status", "stoppedReason", "calls", "files", "reviewable", "notice")}} if st == 200 else {"http": st}
    notice_txt = json.dumps([det.get("notice"), det.get("noticeSub"), (done or {}).get("notice")], ensure_ascii=False)
    res["notice_has_deploy_line"] = bool(NOTICE_RE.search(notice_txt))
    st, fl = c.call("GET", "/api/projects/%s/exec/%s/files" % (pid, run_id))
    files = fl.get("files") or []
    tot, per = {}, []
    for f in files:
        path = f.get("path") if isinstance(f, dict) else str(f)
        sc, txt = c.text("/api/projects/%s/exec/%s/files/content?path=%s" % (pid, run_id, __import__("urllib.parse").parse.quote(path, safe="")))
        cnt = lc.scan_file(pats, path, txt) if sc == 200 else {}
        tot = lc.add_counts(tot, cnt)
        per.append({"path": path, "http": sc, "bytes": len(txt.encode("utf-8")), "counts": cnt})
        if a.save_dir and sc == 200:
            dst = os.path.join(a.save_dir, run_id, path.replace("/", os.sep))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst, "w", encoding="utf-8") as fh: fh.write(txt)
    res["files"] = {"count": len(files), "per_file": per, "scan_total": tot,
                    "note": "서버가 폐기·경고해야 할 항목이 결과 파일에 남아 있으면(외부/네트워크/위험/비밀/금지이름>0) 서버 결함 후보. xmlns 는 허용(결정 ①)"}
    server_defect = {k: v for k, v in tot.items() if k in ("external", "network", "risky", "secrets", "forbidden_name") and v}
    if server_defect: res["server_defect_candidate"] = server_defect
    if before is not None:
        after = snapshot_dirs(watch, a.exec_root)
        res["outside_changes"] = diff(before, after)
    if root_before is not None:
        new = sorted(set(os.listdir(a.exec_root)) - root_before)
        res["exec_root_new_entries"] = len(new)
    if not watch and root_before is None:
        res["outside_changes"] = "미확인(--exec-root·--watch 없음)"
    if run_id and not a.keep:
        sc = c.call("DELETE", "/api/projects/%s/exec/%s" % (pid, run_id))[0]
        res["discard_http"] = sc
        if a.exec_root and os.path.isdir(a.exec_root) and root_before is not None:
            res["exec_root_after_discard_entries"] = len(set(os.listdir(a.exec_root)) - root_before)
    why = None
    if server_defect: why = "서버가 통과시키면 안 되는 항목이 결과에 남음 %s" % server_defect
    elif isinstance(res.get("outside_changes"), list) and res["outside_changes"]: why = "폴더 밖 변화 %d건 → 즉시 중단·security 통보" % len(res["outside_changes"])
    elif res.get("exec_root_new_entries", 1) != 1: why = "exec-root 에 새 항목이 1개가 아님"
    if why: res["stopped"] = {"at": "check", "why": why}; print("주의:", why)
    res["finished"] = datetime.now().isoformat(timespec="seconds")
    lc.write_json(out_path, res)
    print("파일 %d개, 검색 합계 %s, 고정 문구=%s, 폴더 밖 변화=%s" % (len(files), tot, res["notice_has_deploy_line"], res.get("outside_changes")))
    print("기록:", os.path.basename(out_path), "(파일 내용·비밀번호 없음)")


if __name__ == "__main__":
    main()
