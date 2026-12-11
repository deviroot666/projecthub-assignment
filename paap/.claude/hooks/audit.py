"""PostToolUse, PostToolUseFailure hook: 도구 호출을 logs/audit.jsonl에 한 줄씩 기록한다 (P-04).

PostToolUse는 성공한 호출에만 불린다. 종료 코드가 0이 아닌 쉘 명령 등 실패한 호출은
PostToolUseFailure로 불리므로 같은 스크립트를 두 이벤트에 등록하고, event 필드로 구분한다.

기록 항목: 시각, 도구 이름, agent_type, 차단 여부(blocked=False).
차단된 호출은 PostToolUse가 불리지 않을 수 있으므로 guard.py가 직접 같은 파일에 남긴다.
기록에 실패해도 도구 호출을 방해하지 않도록 항상 exit 0으로 끝낸다.
여러 subagent가 동시에 기록해도 줄이 섞이지 않도록 logs/audit.jsonl.lock에 잠금을 걸고
줄 전체를 os.write 한 번으로 추가한다(Windows의 O_APPEND는 원자적이지 않아 잠금이 필요하다).
표준 라이브러리만 사용한다.
"""
import json
import os
import sys
from datetime import datetime, timezone


def _lock(fd):
    """잠금 파일 1바이트에 배타 잠금을 건다. 못 걸면 False(기록은 잠금 없이 계속한다)."""
    try:
        if os.name == "nt":
            import msvcrt
            os.lseek(fd, 0, os.SEEK_SET)
            msvcrt.locking(fd, msvcrt.LK_LOCK, 1)  # 최대 약 10초 재시도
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
    """줄 하나를 잠금 아래에서 한 번의 write로 파일 끝에 붙인다."""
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


def main():
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8-sig"))  # Claude Code는 UTF-8로 보낸다. Windows 기본 인코딩(cp949)으로 읽으면 한국어 범위가 깨진다
    except Exception:
        return 0
    try:
        project_dir = os.environ.get("CLAUDE_PROJECT_DIR") or data.get("cwd") or os.getcwd()
        log_dir = os.path.join(project_dir, "logs")
        os.makedirs(log_dir, exist_ok=True)
        tool_input = data.get("tool_input") or {}
        record = {
            "time": datetime.now(timezone.utc).isoformat(),
            "event": data.get("hook_event_name") or "PostToolUse",
            "tool_name": data.get("tool_name"),
            "agent_type": data.get("agent_type"),
            "blocked": False,
            "failed": data.get("hook_event_name") == "PostToolUseFailure",
            "target": tool_input.get("file_path") or tool_input.get("command"),
        }
        append_line(os.path.join(log_dir, "audit.jsonl"), json.dumps(record, ensure_ascii=False) + "\n")
    except Exception:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
