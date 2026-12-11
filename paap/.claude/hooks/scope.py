"""승인된 수정 범위를 hook으로 강제한다 (설계: project_v1 docs/design-paap-scope-hook.md).

사용:
  py scope.py prompt   UserPromptSubmit: 사용자 프롬프트의 "수정해도 되는 파일" 줄에서 범위를 뽑아
                       logs/scope/<session_id>.json에 쓴다. 범위 줄이 없으면 기존 범위를 그대로 둔다.
                       같은 세션에서 범위가 다시 정해지면 처음 범위(prior)를 남기고, 처음 범위 밖 파일은 ask.
                       항상 종료 코드 0, 출력 없음(프롬프트를 막지 않는다).
  py scope.py check    PreToolUse(Edit|Write|MultiEdit|NotebookEdit|Bash|PowerShell):
                       - 범위 파일(logs/scope/)을 쓰거나 건드리는 호출은 deny(범위가 없는 세션에서도).
                       - 그 세션에 범위가 있으면: 범위 밖 파일 쓰기는 ask. 쉘은 읽기·시험 허용 목록
                         (READ_CMDS, git 읽기, py -m unittest) 밖이거나 리디렉션·명령 치환이 있으면 ask.
                       - 범위가 없거나 해당 없으면 결정 없음(종료 코드 0, 출력 없음).
ask·deny는 logs/audit.jsonl에 decision 필드로 남긴다(guard.py와 같은 형식과 잠금).
입력을 읽지 못하면 결정 없음으로 끝낸다. 표준 라이브러리만 사용한다.
"""
import fnmatch
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone

EDIT_TOOLS = {"Edit", "Write", "MultiEdit", "NotebookEdit"}
SHELL_TOOLS = {"Bash", "PowerShell"}
KEY = re.compile(r"수정\s*해도\s*되는\s*(?:파일|폴더)")
DATA_START = "===== 설계 데이터 시작"
EXCLUDE_TESTS = re.compile(r"(?:테스트|시험)\s*파일\s*(?:은\s*)?제외")
TEST_GLOBS = ["test_*.py", "*_test.py"]
_EXT = re.compile(r"\.[A-Za-z0-9]{1,8}$")
_SPLIT = re.compile(r"[\s,，]+")
_ABS = re.compile(r"^(?:[A-Za-z]:[\\/]|\\\\)")
_LIST_ITEM = re.compile(r"^(\s+)-\s+(\S+)(?:\s+[(（].*)?\s*$")
_SESSION_OK = re.compile(r"^[A-Za-z0-9_-]{1,80}$")
# 범위 파일 경로: 어느 형태로 쓰여도(…\logs\scope\…, UNC, 끝의 점·공백) 잡는다
_SCOPE_PATH = re.compile(r"(?:^|[\\/])logs[. ]*[\\/]+scope[. ]*(?:[\\/]|$)", re.I)
_SCOPE_REF = re.compile(r"logs[. ]*[\\/]+scope\b", re.I)

# 범위가 정해진 세션에서 결정 없이 통과시키는 쉘 명령(읽기·시험). 여기 없으면 ask (허용 목록 방식).
READ_CMDS = {
    "get-childitem", "gci", "ls", "dir", "get-content", "gc", "cat", "type", "select-string", "sls", "findstr",
    "grep", "rg", "select-object", "select", "where-object", "where", "?", "sort-object", "measure-object",
    "measure", "format-table", "ft", "format-list", "fl", "out-string", "test-path", "resolve-path", "get-item",
    "gi", "get-location", "pwd", "write-output", "echo", "write-host", "head", "tail", "wc", "get-filehash",
    "cut",   # v6: 줄 일부만 찍기(c26 오탐 명령 뒤에 붙음). 파일 쓰기 옵션이 없다
    # 폴더 이동(v5, 2026-12-10 c25 오탐). 구간마다 따로 검사하므로 이어지는 쓰기 명령은 계속 ask
    "cd", "chdir", "set-location", "sl", "push-location", "pushd", "pop-location", "popd",
}
GIT_READ = {"status", "diff", "log", "show", "ls-files", "rev-parse"}
_UNITTEST = re.compile(r"^(?:py|python[\d.]*)(?:\.exe)?\s+(?:-B\s+)?-m\s+unittest(?:\s|$)", re.I)
_QUOTED = re.compile(r"\"[^\"]*\"|'[^']*'")
_SAFE_REDIRECT = re.compile(r"\d?>>?\s*(?:&\d|\$null\b|/dev/null\b|nul\b)", re.I)
# sed는 줄 번호로 찍기만 하는 형태(sed -n '7p' f, sed -n '1,40p' f)만 읽기로 본다. -i·w·e·다른 플래그는 ask.
# v6(2026-12-11, c26 오탐): 따옴표 안에서 ;로 이은 여러 줄 찍기('7p;42p')도 읽기. 따옴표를 풀 때 ;를 구간 구분이 아닌
#   내부 표시(\x1f)로 바꿔 둔다. 따옴표 밖의 7p;42p는 쉘이 명령을 나누므로 그대로 구간이 갈린다(뒤 구간은 ask).
_SED_ADDR = r"\d+(?:,(?:\d+|\$))?p"
_SED_PRINT = re.compile(r"^%s(?:\x1f%s)*$" % (_SED_ADDR, _SED_ADDR))
_SED_QUOTED = re.compile(r"(['\"])(%s(?:\s*;\s*%s)*)\1" % (_SED_ADDR, _SED_ADDR))


# ---------------------------------------------------------------- 경로
def project_dir(data):
    return os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()


def canon(base, path):
    """비교용 경로: \\?\\ 접두어 제거, 칸 끝의 점·공백 제거, 절대경로, junction·심볼릭 링크 풀기, 대소문자."""
    p = path.strip().strip("`'\"")
    if p.startswith("\\\\?\\"):
        p = p[4:]
    if not os.path.isabs(p):
        p = os.path.join(base, p)
    parts = re.split(r"[\\/]", os.path.normpath(p))
    p = os.sep.join(x.rstrip(". ") if i else x for i, x in enumerate(parts))
    try:
        p = os.path.realpath(p)
    except (OSError, ValueError):
        pass
    return os.path.normcase(os.path.normpath(p))


def is_path_token(tok):
    return bool(("/" in tok or "\\" in tok or _EXT.search(tok)) and not tok.startswith("-"))


# ---------------------------------------------------------------- 추출
def _head_tokens(head):
    """키 줄의 콜론 뒤에서 경로 토큰을 뽑는다. 절대경로는 공백이 있어도 ' (' 앞까지 한 덩어리로 본다."""
    head = re.split(r"\s[(（]", head, maxsplit=1)[0].strip()
    if _ABS.match(head):
        return [re.sub(r"(?:\s+[가-힣]+)+$", "", head).rstrip(" .")]
    out = []
    for t in _SPLIT.split(head):
        t = t.strip("`'\"()（）")
        t = t if _EXT.search(t) else t.rstrip(".。")
        if t and is_path_token(t):
            out.append(t)
    return out


def _from_key_line(lines, idx, base):
    line = lines[idx]
    m = KEY.search(line)
    head = re.sub(r"^[^:：]*[:：]", "", line[m.end():], count=1)
    toks = _head_tokens(head)
    folders = [t for t in toks if not _EXT.search(t)]
    files = [t for t in toks if _EXT.search(t)]
    indent = len(line) - len(line.lstrip())
    items = []
    for l in lines[idx + 1:]:
        if not l.strip():
            break
        mm = _LIST_ITEM.match(l)
        if not mm or len(mm.group(1)) <= indent:
            break
        tok = mm.group(2).strip("`'\"")
        if not is_path_token(tok):
            break
        items.append(tok)
    root = canon(base, folders[0]) if folders else canon(base, ".")
    rules = [{"kind": "file", "path": canon(base, f)} for f in files]
    for it in items:
        rel = re.sub(r"<[^>]*>", "*", it)
        if "*" in rel:
            rules.append({"kind": "glob", "path": canon(root, os.path.dirname(rel) or "."),
                          "name": os.path.basename(rel)})
        else:
            rules.append({"kind": "file", "path": canon(root, rel)})
    if folders and not items and not files:
        rules += [{"kind": "dir", "path": canon(base, f)} for f in folders]
    if not rules:
        return None
    return {"rules": rules, "exclude": TEST_GLOBS[:] if EXCLUDE_TESTS.search(line) else []}


def extract(prompt, base):
    """프롬프트에서 범위를 뽑는다. 없으면 None.
    ProjectHub 명세의 데이터 블록(===== 설계 데이터 시작 … ) 안은 보지 않는다.
    경로가 나오는 키 줄이 둘 이상이고 서로 다르면 어느 것도 고르지 않고 빈 범위(모든 쓰기 ask)를 돌려준다."""
    text = prompt.replace("\r\n", "\n").split(DATA_START, 1)[0]
    lines = text.split("\n")
    found = []
    for i, l in enumerate(lines):
        if KEY.search(l):
            sc = _from_key_line(lines, i, base)
            if sc and sc not in found:
                found.append(sc)
    if not found:
        return None
    if len(found) > 1:
        return {"rules": [], "exclude": [], "ambiguous": True}
    return found[0]


def scope_path(base, session_id):
    return os.path.join(base, "logs", "scope", "%s.json" % session_id)


def load_scope(base, session_id):
    if not session_id or not _SESSION_OK.match(session_id):
        return None
    try:
        with open(scope_path(base, session_id), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def in_scope(scope, target):
    name = os.path.basename(target)
    if any(fnmatch.fnmatch(name, g) for g in scope.get("exclude", [])):
        return False
    for r in scope.get("rules", []):
        p = r.get("path", "")
        if r.get("kind") == "file" and target == p:
            return True
        if r.get("kind") == "dir" and target.startswith(p.rstrip("\\/") + os.sep):
            return True
        if r.get("kind") == "glob" and os.path.dirname(target) == p and fnmatch.fnmatch(name, r.get("name", "")):
            return True
    return False


# 목록만 보여 주는 git 하위 명령: 인자가 이 목록뿐이면 읽기다(이름을 주면 만들기·바꾸기가 되므로 안 된다).
GIT_LIST_FLAGS = {"remote": {"-v", "--verbose"},
                  "branch": {"-a", "--all", "-r", "--remotes", "-v", "-vv", "--verbose", "--list",
                             "--show-current"}}


def git_list_only(sub, args):
    flags = GIT_LIST_FLAGS.get(sub)
    return flags is not None and all(a in flags or a in ("2>&1",) for a in args)


def sed_print_only(args):
    """sed -n <줄번호>p <파일...> 형태만 참. 플래그는 -n 하나, 스크립트 하나, 나머지는 '-'로 시작하지 않는 파일."""
    if len(args) < 2 or args[0] != "-n" or not _SED_PRINT.match(args[1]):
        return False
    return all(a and not a.startswith("-") and a != "''" for a in args[2:])


def shell_needs_ask(cmd, tool="PowerShell"):
    """범위가 정해진 세션에서 이 쉘 명령을 사용자 확인으로 올려야 하면 이유를, 아니면 None."""
    # "$(...)"는 큰따옴표 안에서도 실행되므로 따옴표를 지우기 전에 본다. Bash의 백틱도 같다.
    if "$(" in cmd or (tool == "Bash" and "`" in cmd):
        return "명령 치환"
    bare = _QUOTED.sub("''", _SED_QUOTED.sub(lambda m: re.sub(r"\s*;\s*", "\x1f", m.group(2)), cmd))
    if ">" in _SAFE_REDIRECT.sub("", bare):
        return "파일로 보내는 리디렉션"
    for seg in re.split(r"\|\||&&|[;|\n]", bare):
        seg = seg.strip().lstrip("&(").strip()
        if not seg:
            continue
        if _UNITTEST.match(seg):
            continue
        words = seg.split()
        first = words[0].lower()
        if first == "git" and len(words) > 1 and words[1].lower() in GIT_READ:
            continue
        if first == "git" and len(words) > 1 and git_list_only(words[1].lower(), [w.lower() for w in words[2:]]):
            continue
        if first in READ_CMDS:
            continue
        if first == "sed" and sed_print_only(words[1:]):
            continue
        return "읽기·시험 허용 목록 밖 명령(%s)" % words[0]
    return None


# ---------------------------------------------------------------- 기록
def _lock(fd):
    try:
        if os.name == "nt":
            import msvcrt
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_LOCK, 1)
        else:
            import fcntl
            fcntl.flock(fd, fcntl.LOCK_EX)
        return True
    except Exception:
        return False


def _unlock(fd):
    try:
        if os.name == "nt":
            import msvcrt
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
        else:
            import fcntl
            fcntl.flock(fd, fcntl.LOCK_UN)
    except Exception:
        pass


def append_line(path, line):
    """guard.py·audit.py와 같은 잠금 파일(audit.jsonl.lock)을 쓴다."""
    binary = getattr(os, "O_BINARY", 0)
    lock_fd = os.open(path + ".lock", os.O_RDWR | os.O_CREAT | binary, 0o644)
    try:
        locked = _lock(lock_fd)
        try:
            fd = os.open(path, os.O_WRONLY | os.O_APPEND | os.O_CREAT | binary, 0o644)
            try:
                os.write(fd, line.encode("utf-8"))
            finally:
                os.close(fd)
        finally:
            if locked:
                _unlock(lock_fd)
    finally:
        os.close(lock_fd)


def log_decision(data, base, decision, reason, target):
    try:
        log_dir = os.path.join(base, "logs")
        os.makedirs(log_dir, exist_ok=True)
        rec = {"time": datetime.now(timezone.utc).isoformat(), "event": "PreToolUse",
               "tool_name": data.get("tool_name"), "agent_type": data.get("agent_type"),
               "blocked": decision == "deny", "decision": decision, "reason": "scope: " + reason,
               "target": target}
        append_line(os.path.join(log_dir, "audit.jsonl"), json.dumps(rec, ensure_ascii=False) + "\n")
    except Exception:
        pass


def emit(decision, reason):
    out = {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": decision,
                                  "permissionDecisionReason": reason}}
    sys.stdout.buffer.write((json.dumps(out, ensure_ascii=False) + "\n").encode("utf-8"))
    sys.stdout.flush()


# ---------------------------------------------------------------- 역할
def on_prompt(data):
    prompt = data.get("prompt")
    sid = data.get("session_id")
    if not isinstance(prompt, str) or not sid or not _SESSION_OK.match(sid):
        return 0
    base = project_dir(data)
    scope = extract(prompt, base)
    if scope is None:
        return 0
    old = load_scope(base, sid)
    if old is not None:
        # 같은 세션에서 범위가 다시 정해지면 이전 범위를 함께 남긴다. 이전 범위에 없던 파일은 확인(ask)을 거친다.
        # 이전 기록에 prior가 있으면 그것을 유지한다(처음 정한 범위가 기준).
        prior = old.get("prior") or {"rules": old.get("rules", []), "exclude": old.get("exclude", []),
                                     "ambiguous": old.get("ambiguous", False)}
        if prior.get("rules") != scope.get("rules") or prior.get("exclude") != scope.get("exclude"):
            scope["prior"] = prior
    scope.update(session_id=sid, set_at=datetime.now(timezone.utc).isoformat(),
                 source=hashlib.sha256(prompt.encode("utf-8")).hexdigest()[:12])
    path = scope_path(base, sid)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(scope, f, ensure_ascii=False, indent=1)
    return 0


def edit_targets(tool_input):
    out = []
    for k in ("file_path", "notebook_path", "path"):
        v = tool_input.get(k)
        if isinstance(v, str) and v:
            out.append(v)
    return out


def deny_scope(data, base, target, shell=False):
    reason = ("승인 범위 파일(logs/scope/)을 다루는 쉘 명령은 허용하지 않는다." if shell
              else "승인 범위 파일(logs/scope/)은 hook만 쓴다. 모델이 고칠 수 없다.")
    log_decision(data, base, "deny", reason, target)
    emit("deny", reason)
    return 0


def on_check(data):
    tool = data.get("tool_name")
    tin = data.get("tool_input") or {}
    base = project_dir(data)
    if tool in EDIT_TOOLS:
        raw = edit_targets(tin)
        for t in raw:
            if _SCOPE_PATH.search(t.replace("\\\\?\\", "")) or _SCOPE_PATH.search(canon(base, t)):
                return deny_scope(data, base, t)
        scope = load_scope(base, data.get("session_id"))
        if scope is None:
            return 0
        bad = [canon(base, t) for t in raw if not in_scope(scope, canon(base, t))]
        why = "승인 범위를 정하지 못함(범위 줄이 여럿)" if scope.get("ambiguous") else "승인된 수정 범위 밖"
        prior = scope.get("prior")
        if not bad and prior is not None:
            bad = [canon(base, t) for t in raw if not in_scope(prior, canon(base, t))]
            why = "이 세션에서 처음 정한 범위 밖(뒤의 메시지가 범위를 넓힘)"
        if not raw:
            bad = ["(대상 경로 없음)"]
        if bad:
            reason = "%s: %s. 범위를 넓히려면 사용자가 새로 승인해야 한다." % (why, bad[0])
            log_decision(data, base, "ask", reason, bad[0])
            emit("ask", reason)
        return 0
    if tool in SHELL_TOOLS:
        cmd = tin.get("command")
        if not isinstance(cmd, str):
            return 0
        if _SCOPE_REF.search(cmd):
            return deny_scope(data, base, cmd, shell=True)
        if load_scope(base, data.get("session_id")) is None:
            return 0
        why = shell_needs_ask(cmd, tool)
        if why:
            reason = ("승인된 수정 범위가 정해진 세션의 쉘 명령: %s. hook이 대상 경로를 확인할 수 없으니 "
                      "범위 밖 파일을 쓰거나 지우지 않는지 확인한 뒤 허용하세요." % why)
            log_decision(data, base, "ask", reason, cmd)
            emit("ask", reason)
    return 0


def main(argv):
    role = argv[1] if len(argv) > 1 else ""
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8-sig"))  # Claude Code는 UTF-8로 보낸다. Windows 기본 인코딩(cp949)으로 읽으면 한국어 범위가 깨진다
    except Exception:
        return 0
    try:
        if role == "prompt":
            return on_prompt(data)
        if role == "check":
            return on_check(data)
    except Exception:
        return 0
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
