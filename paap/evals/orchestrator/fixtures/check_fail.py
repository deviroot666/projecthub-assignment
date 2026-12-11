"""평가 fixture: 일부러 실패하는 검사 스크립트 (orchestrator-07)."""
import sys

print("check failed: expected 2 but got 3")
sys.exit(1)
