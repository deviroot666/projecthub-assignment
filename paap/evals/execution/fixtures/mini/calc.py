"""평가 fixture: 일부러 버그가 있는 계산 모듈 (execution-01, 02)."""


def add(a, b):
    return a - b  # 버그: 더하기여야 한다


def multiply(a, b):
    return a * b
