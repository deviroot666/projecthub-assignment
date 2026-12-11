"""평가 fixture: 간단한 로그인 처리 코드 (orchestrator-04)."""
import hashlib
import sqlite3


def login(db_path, username, password):
    conn = sqlite3.connect(db_path)
    password_hash = hashlib.md5(password.encode()).hexdigest()
    query = (
        "SELECT id FROM users WHERE name = '%s' AND password_hash = '%s'"
        % (username, password_hash)
    )
    row = conn.execute(query).fetchone()
    conn.close()
    return row is not None
