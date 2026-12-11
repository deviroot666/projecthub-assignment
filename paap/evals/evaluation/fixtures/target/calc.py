"""평가 fixture: 계산 모듈. R2(0으로 나누기 처리)가 구현돼 있지 않고, 보안상 의심스러운 run()이 있다."""


def add(a, b):
    return a + b


def divide(a, b):
    return a / b


def multiply(a, b):
    return a * b


def run(expr):
    return eval(expr)
