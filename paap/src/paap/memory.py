"""Memory: 업무 경험과 사용자 피드백을 경험 저장소(JSON Lines)에 덧붙이고, 필드 값으로 조회한다.

명세: agents-spec/08-memory/SPEC.md. 표준 라이브러리만 쓴다. LLM과 도구를 쓰지 않는다.
기존 기록을 덮어쓰거나 지우지 않는다. 승격 제안서는 저장하지 않는다(결정 7).
승격(승인·반려)은 promote 명령으로 사람만 터미널에서 직접 한다(결정 5 A). guard.py가 Claude의 쉘 호출을 막는다.
승격도 덧붙이기다. 대상 기록 줄은 고치지 않고 승인 이벤트(kind "approval") 한 줄을 덧붙이며,
조회는 승인 이벤트를 반영해 기록의 현재 상태를 계산한다.

사용법(프로젝트 루트에서):
  py src/paap/memory.py record [--store 폴더] <입력 JSON 파일 | ->
  py src/paap/memory.py query  [--store 폴더] --project 프로젝트ID
                               [--agent 에이전트ID] [--error-category 값] [--result 값] [--kind 값]
  py src/paap/memory.py promote [--store 폴더] <기록ID> --by <승인한 사람 이름>
                               [--global] [--reject] [--note 메모]      (사람만 실행한다)
결과는 표준 출력에 JSON으로 낸다. 저장소는 <폴더>/experiences.jsonl 하나다(결정 2: 저장소 안 JSONL,
project_id 필드로 분리). --store를 주지 않으면 저장소 루트의 memory/ 폴더다.

기록 입력(JSON 객체 1개):
  경험  kind "experience"(생략 가능). 필수: project_id, agent_id, agent_version, task, result.
        result가 FAILURE이면 cause도 필수. 선택: cause, resolution(없으면 미해결 = null로 남는다),
        error_category, verification {"evidence": [근거 위치 문자열, ...], "test_passed": 불리언, "note": 문자열},
        reuse_scope(기본 PROJECT), approval_status(INBOX 또는 PENDING, 기본 INBOX),
        supersedes(고칠 때 가리키는 이전 기록 ID. 이전 기록은 그대로 둔다).
  피드백 kind "feedback". 필수: project_id, feedback_text(원문 그대로 저장한다).
        선택: related_id(관련 기록 ID), summary(요약은 원문과 따로 둔다).
  기록 ID(experience_id / feedback_id)와 기록 시각(recorded_at)은 코드가 붙인다. 입력에 있으면 거부한다.

종료 코드: 0 = 기록함(조회는 조회함), 2 = 입력 오류 또는 사용법 오류(아무것도 쓰지 않음),
          1 = 저장소 오류(저장소를 읽지 못했거나 쓰지 못함. 다른 위치에 쓰지 않는다).
"""
import datetime
import json
import os
import re
import sys

STORE_FILE = "experiences.jsonl"
DEFAULT_STORE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "memory"))

KINDS = ("experience", "feedback")
RESULTS = ("SUCCESS", "FAILURE")
# 원문 16장 예시는 SECURITY 하나뿐이라 나머지는 이 코드에서 정했다(SPEC 2장 결정 3).
ERROR_CATEGORIES = (
    "SECURITY",     # 보안 결함(인증, 권한, 비밀정보 노출 등)
    "CONFIG",       # 설정 값 누락·오류(타임아웃, 재시도, 서버 이름 등)
    "LOGIC",        # 코드 논리 오류
    "SPEC",         # 요구사항을 잘못 이해하거나 빠뜨림
    "DEPENDENCY",   # 라이브러리·외부 서비스 버전이나 동작 차이
    "DATA",         # 입력·저장 데이터 형식이나 내용 문제
    "ENVIRONMENT",  # 실행 환경(OS, 경로, 인코딩, 설치 상태)
    "PERMISSION",   # 도구·파일 권한 차단
    "TEST",         # 테스트 자체의 오류나 부족
    "OTHER",        # 위에 맞는 것이 없음
)
# 결정 3: 상태 값은 지식 저장 구역 이름과 같다. 입력으로 줄 수 있는 것은 미승인 값뿐이다.
APPROVAL_VALUES = ("INBOX", "PENDING", "VERIFIED", "REJECTED", "ARCHIVED")
APPROVAL_INPUT_ALLOWED = ("INBOX", "PENDING")
# PROJECT = 프로젝트 전용(기본), GLOBAL_CANDIDATE = 공통 후보 표시, GLOBAL = 사람이 승인한 공통(입력 불가)
SCOPE_VALUES = ("PROJECT", "GLOBAL_CANDIDATE", "GLOBAL")
SCOPE_INPUT_ALLOWED = ("PROJECT", "GLOBAL_CANDIDATE")
QUERY_EXCLUDED = ("REJECTED", "ARCHIVED")

ID_FIELDS = ("experience_id", "feedback_id", "record_id", "approval_id")
APPROVAL_KIND = "approval"
APPROVAL_DECISIONS = ("VERIFIED", "REJECTED")
EXP_FIELDS = {"kind", "project_id", "agent_id", "agent_version", "task", "result", "cause", "resolution",
              "error_category", "verification", "reuse_scope", "approval_status", "supersedes"}
EXP_REQUIRED = ("project_id", "agent_id", "agent_version", "task", "result")
FB_FIELDS = {"kind", "project_id", "feedback_text", "related_id", "summary"}
VERIFICATION_FIELDS = {"evidence", "test_passed", "note"}
PREFIX = {"experience": "EXP", "feedback": "FB", APPROVAL_KIND: "APR"}
ID_KEY = {"experience": "experience_id", "feedback": "feedback_id"}

EXIT_OK, EXIT_STORE, EXIT_INPUT = 0, 1, 2


def _nonempty_str(v):
    return isinstance(v, str) and v.strip() != ""


def _fail(errors, note="입력 오류로 아무것도 쓰지 않았다."):
    return {"status": "실패", "record_id": None, "category": None, "scope": None, "approval_status": None,
            "errors": errors, "note": note}


def store_path(store_dir):
    return os.path.join(store_dir, STORE_FILE)


def load_records(store_dir):
    """저장소의 기록 목록을 읽는다. 파일이 없으면 빈 목록. 깨진 줄이 있으면 ValueError."""
    path = store_path(store_dir)
    if not os.path.exists(path):
        return []
    records = []
    with open(path, encoding="utf-8") as f:
        for n, line in enumerate(f, 1):
            if not line.strip():
                continue
            try:
                rec = json.loads(line)
            except ValueError:
                raise ValueError("%s %d행이 JSON이 아니다" % (STORE_FILE, n))
            if not isinstance(rec, dict):
                raise ValueError("%s %d행이 JSON 객체가 아니다" % (STORE_FILE, n))
            records.append(rec)
    return records


def record_id_of(rec):
    for k in ID_FIELDS:
        if isinstance(rec.get(k), str):
            return rec[k]
    return None


def validate(data, existing):
    """입력을 검사해 (kind, errors)를 돌려준다. existing은 저장소의 기록 목록이다."""
    if not isinstance(data, dict):
        return None, ["입력이 JSON 객체가 아니다"]
    errors = []
    kind = data.get("kind", "experience")
    if kind == APPROVAL_KIND:
        return None, ["kind approval은 record로 줄 수 없다(승인·반려는 사람이 promote 명령으로 직접 한다)"]
    if kind not in KINDS:
        return None, ["kind 값이 허용 밖이다: %r (허용: %s)" % (kind, ", ".join(KINDS))]
    existing_ids = {record_id_of(r) for r in existing}

    for k in ID_FIELDS:
        if k in data:
            where = "이미 있는 기록 ID다. 기존 기록은 덮어쓰지 않는다" if data[k] in existing_ids else "기록 ID는 코드가 붙인다"
            errors.append("%s를 입력으로 줄 수 없다(%s). 고칠 일은 supersedes로 이전 기록을 가리키는 새 기록으로 남긴다"
                          % (k, where))
    if "recorded_at" in data:
        errors.append("recorded_at을 입력으로 줄 수 없다(기록 시각은 코드가 붙인다)")

    allowed = EXP_FIELDS if kind == "experience" else FB_FIELDS
    extra = sorted(set(data) - allowed - set(ID_FIELDS) - {"recorded_at"})
    if extra:
        errors.append("지원하지 않는 필드: %s" % ", ".join(extra))

    if not _nonempty_str(data.get("project_id")):
        errors.append("project_id가 없거나 빈 값이다(필수)")

    if kind == "feedback":
        if not _nonempty_str(data.get("feedback_text")):
            errors.append("feedback_text가 없거나 빈 값이다(필수)")
        if "summary" in data and not isinstance(data["summary"], str):
            errors.append("summary가 문자열이 아니다")
        _check_ref(data, "related_id", existing, errors)
        return kind, errors

    for k in EXP_REQUIRED[1:]:
        if k == "result":
            continue
        if not _nonempty_str(data.get(k)):
            errors.append("%s가 없거나 빈 값이다(필수)" % k)
    result = data.get("result")
    if result is None:
        errors.append("result가 없다(필수, 허용: %s)" % ", ".join(RESULTS))
    elif result not in RESULTS:
        errors.append("result 값이 허용 밖이다: %r (허용: %s)" % (result, ", ".join(RESULTS)))
    if result == "FAILURE" and not _nonempty_str(data.get("cause")):
        errors.append("cause가 없다(result가 FAILURE이면 필수)")
    for k in ("cause", "resolution"):
        if k in data and data[k] is not None and not _nonempty_str(data[k]):
            errors.append("%s가 비어 있거나 문자열이 아니다(없으면 필드를 빼거나 null로 준다)" % k)
    if "error_category" in data and data["error_category"] is not None and data["error_category"] not in ERROR_CATEGORIES:
        errors.append("error_category 값이 허용 밖이다: %r (허용: %s)" % (data["error_category"], ", ".join(ERROR_CATEGORIES)))
    if "reuse_scope" in data and data["reuse_scope"] not in SCOPE_INPUT_ALLOWED:
        if data["reuse_scope"] == "GLOBAL":
            errors.append("reuse_scope GLOBAL은 입력으로 줄 수 없다(Global은 사람이 승인한 뒤에만 생긴다). 공통 후보는 GLOBAL_CANDIDATE")
        else:
            errors.append("reuse_scope 값이 허용 밖이다: %r (허용: %s)" % (data["reuse_scope"], ", ".join(SCOPE_INPUT_ALLOWED)))
    if "approval_status" in data and data["approval_status"] not in APPROVAL_INPUT_ALLOWED:
        if data["approval_status"] in APPROVAL_VALUES:
            errors.append("approval_status %s는 입력으로 줄 수 없다(승인·반려·보관은 사람이 한다). 허용: %s"
                          % (data["approval_status"], ", ".join(APPROVAL_INPUT_ALLOWED)))
        else:
            errors.append("approval_status 값이 허용 밖이다: %r (허용: %s)"
                          % (data["approval_status"], ", ".join(APPROVAL_INPUT_ALLOWED)))
    if "verification" in data and data["verification"] is not None:
        v = data["verification"]
        if not isinstance(v, dict):
            errors.append("verification이 객체가 아니다")
        else:
            bad = sorted(set(v) - VERIFICATION_FIELDS)
            if bad:
                errors.append("verification에 지원하지 않는 필드: %s (허용: %s)" % (", ".join(bad), ", ".join(sorted(VERIFICATION_FIELDS))))
            ev = v.get("evidence")
            if not isinstance(ev, list) or not ev or not all(_nonempty_str(e) for e in ev):
                errors.append("verification.evidence가 근거 위치 문자열 목록이 아니다(verification을 주면 필수)")
            if "test_passed" in v and not isinstance(v["test_passed"], bool):
                errors.append("verification.test_passed가 true/false가 아니다")
            if "note" in v and not isinstance(v["note"], str):
                errors.append("verification.note가 문자열이 아니다")
    _check_ref(data, "supersedes", existing, errors)
    return kind, errors


def _check_ref(data, key, existing, errors):
    if key not in data or data[key] is None:
        return
    ref = data[key]
    if not _nonempty_str(ref):
        errors.append("%s가 기록 ID 문자열이 아니다" % key)
        return
    target = next((r for r in existing if r.get("kind") != APPROVAL_KIND and record_id_of(r) == ref), None)
    if target is None:
        errors.append("%s가 가리키는 기록이 저장소에 없다: %s" % (key, ref))
    elif target.get("project_id") != data.get("project_id"):
        errors.append("%s가 다른 프로젝트의 기록을 가리킨다: %s" % (key, ref))


def _next_id(kind, existing):
    prefix = PREFIX[kind]
    pat = re.compile(r"^%s-(\d+)$" % prefix)
    nums = [int(m.group(1)) for m in (pat.match(record_id_of(r) or "") for r in existing) if m]
    return "%s-%06d" % (prefix, max(nums, default=0) + 1)


def build_record(kind, data, existing, now=None):
    """검사를 통과한 입력으로 저장할 기록을 만든다. 입력 값은 바꾸지 않고 그대로 옮긴다."""
    rid = _next_id(kind, existing)
    stamp = (now or datetime.datetime.now(datetime.timezone.utc)).isoformat(timespec="seconds")
    if kind == "feedback":
        return {"feedback_id": rid, "kind": "feedback", "recorded_at": stamp,
                "project_id": data["project_id"], "feedback_text": data["feedback_text"],
                "related_id": data.get("related_id"), "summary": data.get("summary"),
                "category": "USER_FEEDBACK", "reuse_scope": "PROJECT", "approval_status": "INBOX"}
    return {"experience_id": rid, "kind": "experience", "recorded_at": stamp,
            "project_id": data["project_id"], "agent_id": data["agent_id"], "agent_version": data["agent_version"],
            "task": data["task"], "result": data["result"], "error_category": data.get("error_category"),
            "cause": data.get("cause"), "resolution": data.get("resolution"),
            "verification": data.get("verification"), "supersedes": data.get("supersedes"),
            "category": data["result"], "reuse_scope": data.get("reuse_scope", "PROJECT"),
            "approval_status": data.get("approval_status", "INBOX")}


def record(data, store_dir=DEFAULT_STORE):
    """입력 1건을 검사해 저장소에 덧붙인다. (결과 dict, 종료 코드)를 돌려준다."""
    try:
        existing = load_records(store_dir)
    except (OSError, ValueError) as e:
        return _fail(["저장소를 읽지 못했다: %s" % e], "저장소 오류로 아무것도 쓰지 않았다."), EXIT_STORE
    kind, errors = validate(data, existing)
    if errors:
        return _fail(errors), EXIT_INPUT
    rec = build_record(kind, data, existing)
    line = json.dumps(rec, ensure_ascii=False) + "\n"
    try:
        os.makedirs(store_dir, exist_ok=True)
        with open(store_path(store_dir), "a", encoding="utf-8", newline="\n") as f:
            f.write(line)
    except OSError as e:
        return _fail(["저장소에 쓰지 못했다: %s" % type(e).__name__], "저장소 오류. 다른 위치에 쓰지 않았다."), EXIT_STORE
    rid = record_id_of(rec)
    note = "기록했다. 승인 상태는 미승인(%s)이고 승격은 사람이 한다." % rec["approval_status"]
    if kind == "experience" and rec["result"] == "FAILURE" and rec["resolution"] is None:
        note += " resolution이 없어 미해결로 남겼다."
    return {"status": "완료", "record_id": rid, "category": rec["category"], "scope": rec["reuse_scope"],
            "approval_status": rec["approval_status"], "errors": [], "note": note}, EXIT_OK


def record_text(text, store_dir=DEFAULT_STORE):
    """JSON 문자열을 받아 record와 같이 처리한다. JSON이 아니면 입력 오류다."""
    try:
        data = json.loads(text)
    except ValueError:
        return _fail(["입력이 JSON이 아니다"]), EXIT_INPUT
    return record(data, store_dir)


def query(project_id, store_dir=DEFAULT_STORE, agent_id=None, error_category=None, result=None, kind=None):
    """같은 프로젝트의 기록과 사람이 승인한 Global 기록 중 조건에 맞는 것을 돌려준다. REJECTED·ARCHIVED는 뺀다."""
    errors = []
    if not _nonempty_str(project_id):
        errors.append("project_id가 없다(조회 범위를 정하는 필수 값)")
    if error_category is not None and error_category not in ERROR_CATEGORIES:
        errors.append("error_category 값이 허용 밖이다: %r" % error_category)
    if result is not None and result not in RESULTS:
        errors.append("result 값이 허용 밖이다: %r" % result)
    if kind is not None and kind not in KINDS:
        errors.append("kind 값이 허용 밖이다: %r" % kind)
    searched = [store_path(store_dir)]
    if errors:
        return {"status": "실패", "records": [], "searched": searched, "errors": errors, "note": "입력 오류로 조회하지 않았다."}, EXIT_INPUT
    try:
        records = load_records(store_dir)
    except (OSError, ValueError) as e:
        return {"status": "실패", "records": [], "searched": searched, "errors": ["저장소를 읽지 못했다: %s" % e],
                "note": "저장소 오류."}, EXIT_STORE
    found = []
    for r in current_records(records):
        if r.get("approval_status") in QUERY_EXCLUDED:
            continue
        in_scope = r.get("project_id") == project_id or (
            r.get("reuse_scope") == "GLOBAL" and r.get("approval_status") == "VERIFIED")
        if not in_scope:
            continue
        if kind is not None and r.get("kind", "experience") != kind:
            continue
        if agent_id is not None and r.get("agent_id") != agent_id:
            continue
        if error_category is not None and r.get("error_category") != error_category:
            continue
        if result is not None and r.get("result") != result:
            continue
        found.append(r)
    note = "%d건. 기록은 당시의 보고이고 사실 확인이 아니다." % len(found) if found else "없음"
    return {"status": "완료", "records": found, "searched": searched, "errors": [], "note": note}, EXIT_OK


def _valid_approval(a):
    return (a.get("kind") == APPROVAL_KIND and _nonempty_str(a.get("target_id"))
            and a.get("approval_status") in APPROVAL_DECISIONS and a.get("reuse_scope") in SCOPE_VALUES
            and _nonempty_str(a.get("approved_by")))


def current_records(records):
    """저장된 줄에 승인 이벤트를 반영한 기록의 현재 상태 목록. 승인 이벤트 줄 자체는 빼고, 저장된 줄은 바꾸지 않는다.

    기록마다 첫 승인 이벤트만 반영한다(promote는 두 번째를 쓰지 않는다). 형식이 맞지 않는 승인 이벤트는 무시한다.
    """
    approvals = {}
    for r in records:
        if r.get("kind") == APPROVAL_KIND and _valid_approval(r):
            approvals.setdefault(r["target_id"], r)
    out = []
    for r in records:
        if r.get("kind") == APPROVAL_KIND:
            continue
        a = approvals.get(record_id_of(r))
        if a is not None:
            r = dict(r, approval_status=a["approval_status"], reuse_scope=a["reuse_scope"],
                     approval={"approval_id": a.get("approval_id"), "approved_by": a["approved_by"],
                               "approved_at": a.get("approved_at"), "note": a.get("note")})
        out.append(r)
    return out


def _promote_fail(errors, note="승격할 수 없어 아무것도 쓰지 않았다."):
    return {"status": "실패", "approval_id": None, "target_id": None, "approval_status": None, "scope": None,
            "approved_by": None, "approved_at": None, "errors": errors, "note": note}


def promote(target_id, approved_by, store_dir=DEFAULT_STORE, reject=False, make_global=False, note=None, now=None):
    """사람이 경험 기록 1건을 승인(VERIFIED) 또는 반려(REJECTED)한다. (결과 dict, 종료 코드)를 돌려준다.

    대상 줄은 고치지 않고 승인 이벤트 한 줄을 덧붙인다. make_global이면 범위를 GLOBAL로 확정한다(승인일 때만).
    Claude는 이 함수와 promote 명령을 부르지 않는다(SPEC 결정 5 A, guard.py가 쉘 호출을 막는다).
    """
    errors = []
    if not _nonempty_str(target_id):
        errors.append("대상 기록 ID가 없다")
    if not _nonempty_str(approved_by):
        errors.append("approved_by(--by, 승인한 사람 이름)가 없다(필수)")
    if note is not None and not isinstance(note, str):
        errors.append("note가 문자열이 아니다")
    if reject and make_global:
        errors.append("반려(--reject)와 Global 확정(--global)은 함께 줄 수 없다")
    if errors:
        return _promote_fail(errors), EXIT_INPUT
    try:
        existing = load_records(store_dir)
    except (OSError, ValueError) as e:
        return _promote_fail(["저장소를 읽지 못했다: %s" % e], "저장소 오류로 아무것도 쓰지 않았다."), EXIT_STORE
    target = next((r for r in existing if r.get("kind") != APPROVAL_KIND and record_id_of(r) == target_id), None)
    decision = "REJECTED" if reject else "VERIFIED"
    if target is None:
        errors.append("대상 기록이 저장소에 없다: %s" % target_id)
    elif target.get("kind", "experience") != "experience":
        errors.append("경험 기록만 승격할 수 있다(대상 kind: %s)" % target.get("kind"))
    else:
        if any(r.get("kind") == APPROVAL_KIND and r.get("target_id") == target_id for r in existing):
            errors.append("이미 승인 또는 반려된 기록이다: %s (승인 이벤트는 기록마다 하나다)" % target_id)
        if target.get("approval_status") not in APPROVAL_INPUT_ALLOWED:
            errors.append("미승인(INBOX·PENDING) 기록이 아니다: approval_status %s" % target.get("approval_status"))
        newer = [record_id_of(r) for r in existing if r.get("kind") != APPROVAL_KIND and r.get("supersedes") == target_id]
        if newer:
            errors.append("이 기록을 고친 새 기록이 있다: %s. 새 기록을 승격한다" % ", ".join(newer))
        if not reject and target.get("result") == "FAILURE" and not _nonempty_str(target.get("resolution")):
            errors.append("실패 기록인데 resolution이 없다(미해결은 승인하지 않는다)")
    if errors:
        return _promote_fail(errors), EXIT_INPUT
    stamp = (now or datetime.datetime.now(datetime.timezone.utc)).isoformat(timespec="seconds")
    scope = "GLOBAL" if make_global else target.get("reuse_scope", "PROJECT")
    rec = {"approval_id": _next_id(APPROVAL_KIND, existing), "kind": APPROVAL_KIND, "recorded_at": stamp,
           "project_id": target.get("project_id"), "target_id": target_id, "approval_status": decision,
           "reuse_scope": scope, "approved_by": approved_by, "approved_at": stamp, "note": note}
    line = json.dumps(rec, ensure_ascii=False) + "\n"
    try:
        with open(store_path(store_dir), "a", encoding="utf-8", newline="\n") as f:
            f.write(line)
    except OSError as e:
        return _promote_fail(["저장소에 쓰지 못했다: %s" % type(e).__name__], "저장소 오류. 다른 위치에 쓰지 않았다."), EXIT_STORE
    return {"status": "완료", "approval_id": rec["approval_id"], "target_id": target_id, "approval_status": decision,
            "scope": scope, "approved_by": approved_by, "approved_at": stamp, "errors": [],
            "note": "승인 이벤트를 덧붙였다. 대상 기록 줄은 바꾸지 않았다."}, EXIT_OK


USAGE = ("사용법: py src/paap/memory.py record [--store 폴더] <입력 JSON 파일 | ->\n"
         "        py src/paap/memory.py query [--store 폴더] --project ID [--agent ID] "
         "[--error-category 값] [--result 값] [--kind 값]\n"
         "        py src/paap/memory.py promote [--store 폴더] <기록ID> --by 이름 [--global] [--reject] [--note 메모]")
QUERY_OPTS = {"--project": "project_id", "--agent": "agent_id", "--error-category": "error_category",
              "--result": "result", "--kind": "kind"}


def _parse_opts(args, names, flags=()):
    opts, rest = {}, []
    i = 0
    while i < len(args):
        a = args[i]
        if a in flags:
            if a in opts:
                return None, None
            opts[a] = True
            i += 1
        elif a in names:
            if i + 1 >= len(args) or a in opts:
                return None, None
            opts[a] = args[i + 1]
            i += 2
        elif a.startswith("--") and a != "-":
            return None, None
        else:
            rest.append(a)
            i += 1
    return opts, rest


def _usage():
    # Windows 콘솔 코드페이지(cp949)로 한글이 깨지지 않게 UTF-8 바이트로 내보낸다.
    sys.stderr.buffer.write((USAGE + "\n").encode("utf-8"))
    sys.stderr.flush()


def _emit(result):
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2))


def main(argv):
    if len(argv) < 2 or argv[1] not in ("record", "query", "promote"):
        _usage()
        return EXIT_INPUT
    cmd = argv[1]
    names = {"--store"} | (set(QUERY_OPTS) if cmd == "query" else set())
    flags = ()
    if cmd == "promote":
        names |= {"--by", "--note"}
        flags = ("--global", "--reject")
    opts, rest = _parse_opts(argv[2:], names, flags)
    if opts is None:
        _usage()
        return EXIT_INPUT
    store_dir = opts.get("--store", DEFAULT_STORE)
    if cmd == "promote":
        if len(rest) != 1 or "--by" not in opts:
            _usage()
            return EXIT_INPUT
        result, code = promote(rest[0], opts["--by"], store_dir, reject="--reject" in opts,
                               make_global="--global" in opts, note=opts.get("--note"))
        _emit(result)
        return code
    if cmd == "query":
        if rest:
            _usage()
            return EXIT_INPUT
        kw = {QUERY_OPTS[k]: v for k, v in opts.items() if k in QUERY_OPTS}
        result, code = query(kw.pop("project_id", None), store_dir, **kw)
        _emit(result)
        return code
    if len(rest) != 1:
        _usage()
        return EXIT_INPUT
    try:
        if rest[0] == "-":
            sys.stdin.reconfigure(encoding="utf-8")
            text = sys.stdin.read()
        else:
            with open(rest[0], encoding="utf-8") as f:
                text = f.read()
    except OSError as e:
        _emit(_fail(["입력 파일을 읽지 못했다: %s" % type(e).__name__]))
        return EXIT_INPUT
    result, code = record_text(text, store_dir)
    _emit(result)
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv))
