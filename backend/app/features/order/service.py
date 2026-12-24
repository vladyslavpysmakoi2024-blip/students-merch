from collections.abc import Iterable
from decimal import ROUND_HALF_UP, Decimal


def order_total(prices: Iterable[Decimal], discount_percent: Decimal = Decimal(0)) -> Decimal:
    """Сума до оплати; знижка округлюється до копійки так само, як у кошику на фронтенді."""
    total = sum(prices, Decimal(0))
    discount = (total * discount_percent / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return total - discount


# Самоперевірка: python -m app.features.order.service
if __name__ == "__main__":
    assert order_total([Decimal("19.99")]) == Decimal("19.99")
    assert order_total([Decimal("0.10")] * 3) == Decimal("0.30")
    assert order_total([Decimal("19.99"), Decimal("20.00")], Decimal("10")) == Decimal("35.99")
    assert order_total([Decimal("0.50")], Decimal("1")) == Decimal("0.49")
    assert order_total([Decimal("100")], Decimal("100")) == 0
    print("ok")
