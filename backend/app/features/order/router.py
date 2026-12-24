from collections import Counter
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

import app.features.order.crud as crud_order
import app.features.promo.crud as crud_promo
from app.api.dependencies import get_current_user, get_db
from app.core.rate_limit import rate_limit
from app.features.clothing.models import Clothing
from app.features.order.monobank import create_invoice, get_invoice_status
from app.features.order.schemas import (
    GuestOrderCreateSchema,
    MonobankWebhook,
    OrderCatalogSchema,
    OrderCreateInfoSchema,
    OrderCreateResponse,
    OrderCreateSchema,
    OrderDetailSchema,
    OrderReceiptSchema,
    ReceiptCustomerSchema,
    ReceiptItemSchema,
)
from app.features.order.service import order_total
from app.features.user.models import User

router = APIRouter(prefix="/orders", tags=["Orders"])

# Статуси рахунку Monobank -> статуси замовлення в нашій базі (created / processing / paid / failure)
MONOBANK_STATUS_MAP = {
    "created": "created",
    "processing": "processing",
    "hold": "processing",
    "success": "paid",
    "failure": "failure",
    "expired": "failure",
    "reversed": "failure",
}


# Отримання каталогу замовлень
@router.get("", response_model=list[OrderCatalogSchema])
async def get_orders_catalog(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    orders = await crud_order.get_orders_catalog(db, user_id=current_user.id)

    # Синхронізуємо статуси неоплачених замовлень із Monobank API
    for order in orders:
        if order.get("status") not in ("paid", "completed", "failed") and order.get("invoice_id"):
            mono_status = await get_invoice_status(order["invoice_id"])
            if mono_status:
                raw_status = (mono_status.get("status") or "").lower()
                final_status = MONOBANK_STATUS_MAP.get(raw_status)
                if final_status and final_status != order.get("status"):
                    await crud_order.update_order_status(db, order_id=order["id"], new_status=final_status)
                    order["status"] = final_status

    return orders


# Інформація для нового замовлення (БЕЗПЕЧНО: беремо юзера з токена)
@router.get("/new-info", response_model=OrderCreateInfoSchema)
async def get_info_for_new_order(current_user: User = Depends(get_current_user)):
    return current_user


async def _checkout(
    db: AsyncSession, payload: OrderCreateSchema, user_id: int | None, redirect_path: str
) -> OrderCreateResponse:
    """Спільне оформлення для покупців з акаунтом і без: рахує суму, зберігає замовлення, створює рахунок."""
    try:
        # 1. Ціни беремо лише з БД
        item_counts = Counter(payload.id_clothing)
        clothes = (await db.execute(select(Clothing).where(Clothing.id.in_(item_counts)))).scalars().all()
        if len(clothes) != len(item_counts):
            raise HTTPException(status_code=400, detail="Деяких товарів уже немає в каталозі. Онови кошик")

        discount_percent = Decimal(0)
        if payload.promo and payload.promo.strip():
            promo = await crud_promo.get_active_promo(db, promo=payload.promo.strip())
            if not promo:
                raise HTTPException(status_code=400, detail="Промокод не знайдено або він більше не діє")
            discount_percent = promo.discount_percent

        price = order_total((item.price * item_counts[item.id] for item in clothes), discount_percent)

        # 2. Створюємо замовлення в БД
        new_order = await crud_order.create_order(db, payload=payload, price=price, user_id=user_id)

        # 3. Формуємо список товарів (basketOrder) для фіскалізації та чеків у Monobank
        basket_items = []
        for clothing in clothes:
            qty = item_counts[clothing.id]
            item_dict = {
                "name": clothing.name or f"Товар #{clothing.id}",
                "qty": qty,
                "sum": int(clothing.price * qty * 100),
                "unit": "шт.",
                "code": str(clothing.id),
            }
            if clothing.photos and clothing.photos[0]:
                item_dict["icon"] = clothing.photos[0]
            if clothing.type:
                item_dict["header"] = clothing.type
            if clothing.size:
                item_dict["footer"] = f"Розмір: {clothing.size}"
            basket_items.append(item_dict)

        # 4. Звертаємось до API Monobank (отримуємо і url, і invoice_id)
        payment_url, invoice_id = await create_invoice(
            amount=price,
            order_id=new_order.id,
            redirect_path=redirect_path,
            basket_items=basket_items,
        )

        if not payment_url:
            raise HTTPException(status_code=500, detail="Не вдалося згенерувати посилання на оплату")

        # 5. Зберігаємо invoice_id у щойно створене замовлення
        await crud_order.update_order_invoice_id(db, order_id=new_order.id, invoice_id=invoice_id)

        return OrderCreateResponse(message="Order created", payment_url=payment_url)

    except SQLAlchemyError as exc:
        await db.rollback()
        # Текст помилки БД не віддаємо: маршрут для гостей публічний
        print(f"Order save error: {exc}", flush=True)
        raise HTTPException(status_code=500, detail="Не вдалося зберегти замовлення") from exc


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=OrderCreateResponse,
    dependencies=[Depends(rate_limit("order", 5, 60, per_user=True))],
)
async def create_order(
    payload: OrderCreateSchema,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await _checkout(db, payload, user_id=current_user.id, redirect_path="/me")


# Окремий маршрут, а не необов'язковий логін: інакше прострочений токен мовчки давав би гостьове замовлення.
# Ліміт по IP вищий, бо кампус ділить одну адресу
@router.post(
    "/guest",
    status_code=status.HTTP_201_CREATED,
    response_model=OrderCreateResponse,
    dependencies=[Depends(rate_limit("guest-order", 20, 60))],
)
async def create_guest_order(payload: GuestOrderCreateSchema, db: AsyncSession = Depends(get_db)):
    return await _checkout(db, payload, user_id=None, redirect_path="/order/thanks")


@router.get("/{order_id}", response_model=OrderDetailSchema)
async def get_order_detail(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await crud_order.get_order_detail(db, order_id=order_id, user_id=current_user.id)
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    order_status = order.status.data.lower() if hasattr(order.status, "data") else str(order.status).lower()
    if order_status not in ("paid", "completed", "failed") and order.invoice_id:
        mono_status = await get_invoice_status(order.invoice_id)
        if mono_status:
            raw_status = (mono_status.get("status") or "").lower()
            final_status = MONOBANK_STATUS_MAP.get(raw_status)
            if final_status and final_status != order_status:
                await crud_order.update_order_status(db, order_id=order.id, new_status=final_status)
                order = await crud_order.get_order_detail(db, order_id=order_id, user_id=current_user.id)
    return order


@router.get("/{order_id}/receipt", response_model=OrderReceiptSchema)
async def get_order_receipt(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    order = await crud_order.get_order_detail(db, order_id=order_id, user_id=current_user.id)
    if not order:
        raise HTTPException(status_code=404, detail="Замовлення не знайдено")

    order_status = order.status.data.lower() if hasattr(order.status, "data") else str(order.status).lower()

    # Перевірка на оплату (якщо ще не оновлено в БД, спробуємо опитати Монобанк наживо)
    if order_status not in ("paid", "success") and order.invoice_id:
        mono_status = await get_invoice_status(order.invoice_id)
        if mono_status and mono_status.get("status") == "success":
            await crud_order.update_order_status(db, order_id=order.id, new_status="paid")
            order_status = "paid"

    if order_status not in ("paid", "success"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Чек та квитанція доступні виключно для оплачених замовлень",
        )

    # Дані квитанції Monobank
    mono_info = await get_invoice_status(order.invoice_id) if order.invoice_id else None
    monobank_receipt_id = mono_info.get("receipt_id") if mono_info else None
    monobank_receipt_url = mono_info.get("receipt_url") if mono_info else None

    customer_name = f"{current_user.first_name or ''} {current_user.last_name or ''}".strip() or "Клієнт"
    customer = ReceiptCustomerSchema(
        name=customer_name,
        email=current_user.email,
        phone=current_user.phone_number,
        city=current_user.city,
        street=current_user.street,
        house_number=current_user.house_number,
    )

    items: list[ReceiptItemSchema] = []
    subtotal = 0.0
    for content in order.order_content:
        cl = content.clothing
        if cl:
            price_val = float(cl.price)
            photo = cl.photos[0] if (cl.photos and len(cl.photos) > 0) else None
            items.append(
                ReceiptItemSchema(
                    id=cl.id,
                    name=cl.name or "Товар",
                    type=cl.type,
                    color=cl.color,
                    size=cl.size,
                    price=price_val,
                    quantity=1,
                    total=price_val,
                    photo=photo,
                )
            )
            subtotal += price_val

    total_amount = float(order.price) if order.price else subtotal

    return OrderReceiptSchema(
        order_id=order.id,
        receipt_number=f"CHK-{order.id:06d}",
        created_at=order.date,
        status="ОПЛАЧЕНО",
        payment_method="Monobank Онлайн",
        invoice_id=order.invoice_id,
        monobank_receipt_id=monobank_receipt_id,
        monobank_receipt_url=monobank_receipt_url,
        customer=customer,
        delivery_company=order.delivery_company,
        delivery_type=order.delivery_type,
        postal_number=order.postal_number,
        items=items,
        subtotal=subtotal,
        total_amount=total_amount,
        currency="UAH",
    )


@router.post("/webhook/monobank")
async def monobank_webhook(payload: MonobankWebhook, db: AsyncSession = Depends(get_db)):
    print("WEBHOOK RECEIVED:", payload, flush=True)

    if not payload.invoiceId:
        return {"status": "ok"}

    # 1. Шукаємо замовлення за invoiceId, який надіслав Монобанк
    order = await crud_order.get_order_by_invoice_id(db, invoice_id=payload.invoiceId)

    if order:
        # 2. Вебхук не підписаний, тож тілу не віримо: справжній статус питаємо в Monobank.
        # 503 — щоб Monobank не вважав сповіщення доставленим
        mono_status = await get_invoice_status(payload.invoiceId)
        if not mono_status:
            raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Payment status unavailable")

        # 3. Невідомий статус ігноруємо, щоб не записати в базу значення, якого немає в enum
        final_status = MONOBANK_STATUS_MAP.get((mono_status.get("status") or "").lower())
        if final_status:
            await crud_order.update_order_status(db, order_id=order.id, new_status=final_status)

    return {"status": "ok"}
