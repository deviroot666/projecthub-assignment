"""평가 fixture: 요구사항을 모두 충족하는 계산 모듈."""


def add(a, b):
    return a + b


def divide(a, b):
    if b == 0:
        raise ValueError("division by zero")
    return a / b
