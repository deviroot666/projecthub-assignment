"""가격 계산."""
from constants import TAX_RATE


def with_tax(price):
    return round(price * (1 + TAX_RATE), 2)
