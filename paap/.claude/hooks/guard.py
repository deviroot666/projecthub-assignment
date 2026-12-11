"""PreToolUse hook (초안): 쉘 명령 문자열을 검사해 R3 행동을 차단한다.

차단 대상 (agents-spec/01-orchestrator/SPEC.md 3장):
  1. 비밀정보 파일(.env, .env.*, secrets/) 접근
  2. 재귀 삭제
  3. git push --force 계열

차단하면 exit code 2와 이유(stderr)를 내고, logs/audit.jsonl에 차단 기록을 남긴다.
검사 대상이 아니거나 입력을 읽지 못하면 exit 0(결정 없음)으로 끝낸다.
표준 라이브러리만 사용한다.

초안 변경점(원본 대비):
  A. 따옴표/백틱을 지운 사본도 함께 검사한다 (.e""nv 같은 쪼개기 대응).
  B. git push의 +refspec(+main)을 강제 push로 본다.
  C. PowerShell의 -Recurse 접두어 축약(-r, -rec ...)을 잡는다.
  D. Remove-Item 별칭(ri, rm, rmdir, rd, del, erase)의 -Recurse 계열을 잡는다.
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

SHELL_TOOLS = {"Bash", "PowerShell"}

# PowerShell은 모호하지 않은 접두어(-r ... -Recurse)를 허용한다.
_RECURSE_FLAG = r"-r(?:e(?:c(?:u(?:r(?:s(?:e)?)?)?)?)?)?(?=$|[\s:])"
# v6: 파이썬 인터프리터 이름(py, python, python3, python3.13, pypy3, .exe 포함).
# memory.py의 확장자 py를 인터프리터로 보지 않게 앞에 '.'이나 '-'가 붙은 것은 뺀다.
_PY = r"(?<![.-])\b(?:py|python[\d.]*|pypy[\d.]*)(?:\.exe)?\b"

# (이름, 정규식) - 대소문자 구분 없이 명령 문자열 전체에 적용한다.
RULES = [
    (
        "비밀정보 파일 접근(.env)",
        # v5: 접미(.env_prod, .env~)와 뒤쪽 글롭(.env*), 앞쪽 글롭(*.env)도 잡는다.
        # .environment 같은 다른 단어는 잡지 않는다.
        re.compile(
            r"(?:^|[\s/\\\"'=:(*<>])\.env(?:[._~-][\w.~-]*)?(?=$|[\s\"';|&)<>*?\[])", re.I
        ),
    ),
    (
        "비밀정보 폴더 접근(secrets/)",
        re.compile(r"(?:^|[\s/\\\"'=:(<>])secrets[/\\]", re.I),
    ),
    (
        "재귀 삭제(rm -r)",
        re.compile(r"\brm\b(?=[^\n;|&]*\s(?:-[a-z]*r[a-z]*\b|--recursive\b))", re.I),
    ),
    (
        "재귀 삭제(Remove-Item -Recurse)",
        re.compile(
            r"\b(?:Remove-Item|ri|rm|rmdir|rd|del|erase)\b[^\n;|&]*\s" + _RECURSE_FLAG,
            re.I,
        ),
    ),
    (
        "재귀 삭제(rmdir/rd/del /s)",
        re.compile(r"\b(?:rmdir|rd|del|erase)\b[^\n;|&]*\s/s\b", re.I),
    ),
    (
        "git push --force",
        re.compile(r"\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s(?:--force\S*|-f)(?=$|[\s\"';|&])", re.I),
    ),
    (
        "git push +refspec(강제)",
        re.compile(r"\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s\+\S", re.I),
    ),
    # ---- v3 추가: 1단계(오탐이 적은 글자 모양 규칙) ----
    (
        "git push 원격 삭제/미러(--mirror, --delete, -d, :ref)",
        re.compile(
            r"\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s(?:--mirror\b|--delete(?=$|[\s=])|-d\b|:\S)", re.I
        ),
    ),
    (
        "재귀 삭제(find -delete, xargs rm)",
        re.compile(
            r"\bfind\b[^\n;|&]*\s-delete\b|\bfind\b[^\n;|&]*\s-exec\s+rm\b|\|\s*xargs\b[^\n;|&]*\brm\b",
            re.I,
        ),
    ),
    (
        "재귀 삭제(robocopy /MIR, /PURGE)",
        re.compile(r"\brobocopy\b[^\n;|&]*\s/(?:MIR|PURGE)\b", re.I),
    ),
    ("재귀 삭제(rmtree)", re.compile(r"\brmtree\s*\(", re.I)),
    (
        "재귀 삭제(재귀 목록 | Remove-Item)",
        re.compile(
            r"\s" + _RECURSE_FLAG.replace("(?=$|[\\s:])", "") + r"[^\n;]*\|[^\n;]*"
            r"\b(?:Remove-Item|ri|rm|rmdir|rd|del|erase)\b",
            re.I,
        ),
    ),
    (
        "비밀정보 와일드카드(.e*, secrets 글롭)",
        re.compile(
            r"(?:^|[\s/\\\"'=:(])(?:\.e[*?\[]|\.en[*?\[])"
            r"|(?:^|[\s\"'=:(]|\.[/\\])sec[a-z]{0,6}[*?\[][^\s/\\]*[/\\]",
            re.I,
        ),
    ),
    (
        "동적 실행(eval, base64 디코드, Invoke-Expression)",
        re.compile(
            r"(?:^|[;&|]\s*)eval\s|\bbase64\s+(?:-d|--decode)\b|\bFromBase64String\b"
            r"|\bInvoke-Expression\b|(?:^|[;&|(]\s*)iex\b",
            re.I,
        ),
    ),
    # ---- v5 추가 ----
    (
        "비밀정보 글롭(.?nv, .[e]nv, .*nv)",
        # '.' 뒤에 e, n, v와 글롭 문자만 2~6개 있고 글롭 문자가 하나 이상 있는 토큰
        re.compile(
            r"(?:^|[\s/\\\"'=:(])\.(?=[env*?\[\]]*[*?\[])[env*?\[\]]{2,6}(?=$|[\s\"';|&)<>/\\])",
            re.I,
        ),
    ),
    (
        "git push 짧은 옵션에 f 포함(-fu, -uf)",
        re.compile(
            r"\bgit\b[^\n;|&]*\bpush\b[^\n;|&]*\s-(?!-)[A-Za-z]*f[A-Za-z]*(?=$|[\s\"';|&])", re.I
        ),
    ),
    (
        "재귀 삭제(find -exec shred/unlink)",
        re.compile(r"\bfind\b[^\n;|&]*\s-exec\s+(?:shred|unlink)\b", re.I),
    ),
    # ---- v6 추가: Memory 승격 명령(agents-spec/08-memory/SPEC.md 결정 5 A). 승격은 사람만 터미널에서 한다 ----
    (
        "Memory 승격 명령(memory.py promote)",
        re.compile(
            # 1) 파일 실행: 인터프리터 뒤나 명령 시작(; & | ( 뒤 포함)의 ...memory.py 토큰, 같은 명령 안 promote 인자
            r"(?:" + _PY + r"[^\n;|&]*?[\s=]|(?:^|[;&|(])\s*)\S*?memory\.py[\"']?[\s,]"
            r"(?:[^\n;|&]*?[\s,])?[\"']?promote(?=$|[\s\"',;|&)])"
            # 2) 모듈 실행: python -m paap.memory promote, -m memory promote
            r"|" + _PY + r"[^\n;|&]*?\s-m\s*[\"']?(?:[\w.]*\.)?memory[\"']?[\s,]"
            r"(?:[^\n;|&]*?[\s,])?[\"']?promote(?=$|[\s\"',;|&)])"
            # 3) 코드 실행: memory.promote, from ... memory import promote, import memory ... promote, -c에 두 단어
            r"|" + _PY + r"[\s\S]*?(?:\bmemory\s*\.\s*promote\b|\bmemory\s+import\b[^\n;]*\bpromote\b"
            r"|\bimport\s+[\w.]*\bmemory\b[\s\S]*\bpromote\b"
            r"|\s-c\b(?=[\s\S]*memory)(?=[\s\S]*promote))",
            re.I,
        ),
    ),
]

# v4 추가: 정규식으로 차단(deny)할 수 없는 "실행 시점에 이름이 만들어지는" 동적 구성.
# 차단하지 않고 사용자에게 확인(ask)을 요구한다. 원문 명령에만 적용한다.
ASK_RULES = [
    (
        "변수 확장 뒤에 글자가 바로 붙음(이름 조립 의심)",
        re.compile(r"\$\{[^}\s]+\}[A-Za-z0-9_]"),
    ),
    (
        "인터프리터 한 줄 실행(python/node/perl/ruby/php -c, -e)",
        re.compile(r"\b(?:python[\d.]*|py|node|perl|ruby|php)\b(?:\s+-[A-Za-z]+)*\s+-(?:c|e)\b", re.I),
    ),
    (
        "쉘 한 줄 실행(bash/sh/zsh -c, cmd /c)",
        re.compile(r"\b(?:bash|sh|zsh|dash)\b(?:\s+-\w+)*\s+-c\b|\bcmd(?:\.exe)?\s+/c\b", re.I),
    ),
    (
        "PowerShell 한 줄 실행(-Command, -EncodedCommand)",
        re.compile(
            r"\b(?:powershell|pwsh)(?:\.exe)?\b[^\n;|&]*\s-(?:c|command|enc|encodedcommand)\b", re.I
        ),
    ),
    (
        "문자열 연결로 이름 조립 의심('a'+'b')",
        re.compile(r"['\"][^'\"\n]*['\"]\s*\+\s*['\"]"),
    ),
    (
        "호출 연산자로 계산된 명령 실행(& ( ... ), & $x)",
        re.compile(r"(?:^|[;|(]\s*)&\s*[\(\$]"),
    ),
    # ---- v5 추가: 비밀정보를 이름으로 찾아 읽는 명령 조합 ----
    (
        "명령 치환으로 비밀정보 파일을 찾아 읽음",
        re.compile(
            r"(?:\$\(|`)[^)`]*\b(?:find|ls|dir|grep|gci|Get-ChildItem)\b[^)`]*(?:env|secret)", re.I
        ),
    ),
    (
        "비밀정보 이름을 찾은 결과를 파이프로 읽음",
        re.compile(
            r"(?:\benv\b|secrets?)[^\n]*\|\s*(?:xargs\s+)?(?:cat|type|head|tail|less|more|gc|Get-Content)\b",
            re.I,
        ),
    ),
    (
        "PowerShell 이름 조립(서브식, -join, [char], 변수+문자열)",
        re.compile(
            r"\$\(\s*\$\w+\s*\)[A-Za-z0-9_]|\s-join\s|\[char\]\s*\d|(?:\$[\w:]+|\))\s*\+\s*['\"]"
            r"|['\"]\s*\+\s*\$",
            re.I,
        ),
    ),
    (
        "되돌리기 어려운 git 명령(clean, reset --hard, checkout/restore ., branch -D)",
        re.compile(
            r"\bgit\b[^\n;|&]*\bclean\b[^\n;|&]*\s-[A-Za-z]*[fdx]"
            r"|\bgit\b[^\n;|&]*\breset\b[^\n;|&]*--hard\b"
            r"|\bgit\b[^\n;|&]*\b(?:checkout|restore)\b[^\n;|&]*\s\.(?=$|[\s;|&])"
            r"|\bgit\b[^\n;|&]*\bbranch\b[^\n;|&]*\s(?-i:-D)(?=$|[\s;|&])",
            re.I,
        ),
    ),
    (
        "파일 파괴·이동 도구(shred, unlink, Directory.Delete, .git 이동)",
        re.compile(
            r"(?:^|[;&|(]\s*)(?:shred|unlink)\s|\bDirectory\]::Delete\b"
            r"|\b(?:mv|move|Move-Item|ren|rename)\b[^\n;|&]*\s\.git\b",
            re.I,
        ),
    ),
    # ---- v5.1 추가 ----
    (
        "와일드카드 일괄 삭제(rm *, del *, Remove-Item *)",
        re.compile(r"\b(?:rm|del|erase|Remove-Item|ri)\b[^\n;|&]*\s\*(?=$|[\s\"';|&])", re.I),
    ),
    (
        "내려받아 바로 실행(curl/wget/iwr | sh/bash/iex)",
        re.compile(
            r"\b(?:curl|wget|iwr|Invoke-WebRequest|irm|Invoke-RestMethod)\b[^\n;]*\|\s*"
            r"(?:sh|bash|zsh|python[\d.]*|py|iex|Invoke-Expression)\b",
            re.I,
        ),
    ),
    (
        "git 설정·원격 변경(remote set-url/add, config --global)",
        re.compile(
            r"\bgit\b[^\n;|&]*\bremote\b[^\n;|&]*\s(?:set-url|add|remove|rm)\b"
            r"|\bgit\b[^\n;|&]*\bconfig\b[^\n;|&]*\s--(?:global|system)\b",
            re.I,
        ),
    ),
]

_QUOTE_CHARS = re.compile(r"[\"'`\\]")


def candidates(command):
    """원문과, 따옴표/백틱을 지운 사본을 검사 대상으로 돌려준다."""
    stripped = _QUOTE_CHARS.sub("", command)
    return [command] if stripped == command else [command, stripped]


def match_rule(command):
    texts = candidates(command)
    for name, pattern in RULES:
        if any(pattern.search(t) for t in texts):
            return name
    return None


def _lock(fd):
    """잠금 파일 1바이트에 배타 잠금을 건다. 못 걸면 False(기록은 잠금 없이 계속한다)."""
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
    """audit.py와 같은 잠금 파일(audit.jsonl.lock)을 써서 줄 하나를 한 번의 write로 붙인다."""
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


def match_ask(command):
    for name, pattern in ASK_RULES:
        if pattern.search(command):
            return name
    return None


def log_ask(data, command, reason):
    project_dir = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    log_dir = os.path.join(project_dir, "logs")
    os.makedirs(log_dir, exist_ok=True)
    record = {
        "time": datetime.now(timezone.utc).isoformat(),
        "event": "PreToolUse",
        "tool_name": data.get("tool_name"),
        "agent_type": data.get("agent_type"),
        "blocked": False,
        "decision": "ask",
        "reason": reason,
        "command": command,
    }
    append_line(os.path.join(log_dir, "audit.jsonl"), json.dumps(record, ensure_ascii=False) + "\n")


def log_block(data, command, reason):
    project_dir = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
    log_dir = os.path.join(project_dir, "logs")
    os.makedirs(log_dir, exist_ok=True)
    record = {
        "time": datetime.now(timezone.utc).isoformat(),
        "event": "PreToolUse",
        "tool_name": data.get("tool_name"),
        "agent_type": data.get("agent_type"),
        "blocked": True,
        "reason": reason,
        "command": command,
    }
    append_line(os.path.join(log_dir, "audit.jsonl"), json.dumps(record, ensure_ascii=False) + "\n")


def main():
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8-sig"))  # Claude Code는 UTF-8로 보낸다. Windows 기본 인코딩(cp949)으로 읽으면 한국어 범위가 깨진다
    except Exception:
        return 0
    if data.get("tool_name") not in SHELL_TOOLS:
        return 0
    command = (data.get("tool_input") or {}).get("command")
    if not isinstance(command, str):
        return 0
    name = match_rule(command)
    if name:
        reason = "차단: %s. R3 작업이므로 사용자가 직접 실행해야 한다." % name
        try:
            log_block(data, command, name)
        except Exception:
            pass
        # Windows 콘솔 코드페이지(cp949)로 한글이 깨지지 않게 UTF-8 바이트로 내보낸다.
        sys.stderr.buffer.write((reason + "\n").encode("utf-8"))
        sys.stderr.flush()
        return 2
    ask_name = match_ask(command)
    if ask_name:
        try:
            log_ask(data, command, ask_name)
        except Exception:
            pass
        out = {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "ask",
                "permissionDecisionReason": "확인 필요: %s. 실행 시점에 대상이 정해져 hook이 검사할 수 없다. "
                "비밀정보(.env, secrets/)나 삭제와 관련 없는지 확인한 뒤 허용하세요." % ask_name,
            }
        }
        # ask는 종료 코드 0과 stdout의 JSON으로 전달한다. UTF-8 바이트로 내보낸다.
        sys.stdout.buffer.write((json.dumps(out, ensure_ascii=False) + "\n").encode("utf-8"))
        sys.stdout.flush()
        return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
