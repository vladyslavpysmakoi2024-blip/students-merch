import React, { useState } from "react";
import {
  useCart,
  useUpdateCartItemQuantity,
  useRemoveCartItem,
  useApplyPromoCode,
  useCreateOrder,
} from "@features/cart/useCart";
import { GuestContacts } from "@features/cart/api";
import { hasGuestCart } from "@features/cart/guestCart";
import { useCurrentUser } from "@features/auth/useAuth";
import { isShopper } from "@shared/lib/clothingType";
import { optimizePhotoUrl } from "@shared/lib/clothingPhoto";
import { PromoItem } from "@shared/types/api";

function CartPage() {
  const { cart, isLoading, isError } = useCart();
  const updateQuantity = useUpdateCartItemQuantity();
  const removeItem = useRemoveCartItem();
  const applyPromo = useApplyPromoCode();

  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState<PromoItem | null>(null);
  const [promoError, setPromoError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const { isLoggedIn } = useCurrentUser();
  const createOrder = useCreateOrder();
  const [guest, setGuest] = useState<GuestContacts>({
    guest_name: "",
    guest_phone: "",
    guest_email: "",
  });

  const handleGuestChange = (e: React.ChangeEvent<HTMLInputElement>) =>
    setGuest({ ...guest, [e.target.name]: e.target.value });

  const handleUpdateQuantity = (
    cartId: number,
    currentQuantity: number,
    delta: number,
  ) => {
    const newQuantity = Math.max(1, currentQuantity + delta);
    if (newQuantity === currentQuantity) return;
    updateQuantity.mutate({ cartId, quantity: newQuantity });
  };

  const handleRemoveItem = (cartId: number) => {
    removeItem.mutate(cartId);
  };

  const handleApplyPromo = () => {
    const code = promoInput.trim();
    if (!code) return;

    setPromoError("");
    applyPromo.mutate(code, {
      onSuccess: (data) => setPromo(data),
      onError: (error: any) => {
        setPromo(null);
        setPromoError(
          error.response?.data?.detail || "Не вдалося застосувати промокод",
        );
      },
    });
  };

  const handleRemovePromo = () => {
    setPromo(null);
    setPromoInput("");
    setPromoError("");
  };

  // Рахуємо в цілих копійках: сума має збігтися з серверною (order_total)
  const totalKop = cart.reduce(
    (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
    0,
  );
  const total = totalKop / 100;
  const itemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const discountPercent = promo ? Number(promo.discount_percent) : 0;
  const discountKop = Math.floor(
    (totalKop * Math.round(discountPercent * 100) + 5000) / 10000,
  );
  const discount = discountKop / 100;
  const totalToPay = (totalKop - discountKop) / 100;

  const handleCheckout = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isProcessing) return;
    try {
      setIsProcessing(true);

      const clothingIds = cart.flatMap((item) =>
        Array<number>(item.quantity).fill(item.product_id),
      );

      const order = await createOrder.mutateAsync({
        clothingIds,
        price: totalToPay.toFixed(2),
        promo: promo?.promo,
        guest: isLoggedIn ? undefined : guest,
      });

      if (order.payment_url) {
        window.location.href = order.payment_url;
      } else {
        alert(
          "Замовлення створено, але не вдалося отримати посилання на оплату.",
        );
        setIsProcessing(false);
      }
    } catch (error: any) {
      console.error(error);
      const detail = error.response?.data?.detail;
      alert(
        "Помилка створення замовлення: " +
          (typeof detail === "string"
            ? detail
            : error.response?.status === 422
              ? "перевір контакти та кількість товарів (до 100 шт.)"
              : error.message),
      );
      setIsProcessing(false);
    }
  };

  if (isLoading) {
    return (
      <main
        className="cart-page"
        style={{ paddingTop: "50px", paddingBottom: "50px" }}
      >
        <div className="container">
          <div className="favorites-header">
            <img
              src="/cat-cart.png"
              alt="cat mascot"
              className="cat-cart-mascot"
            />
            <h2 className="search-title title-pill">Моя корзина</h2>
          </div>
          <p>Завантаження кошика...</p>
        </div>
      </main>
    );
  }

  if (isError) {
    return (
      <main
        className="cart-page"
        style={{ paddingTop: "50px", paddingBottom: "50px" }}
      >
        <div className="container">
          <div className="favorites-header">
            <img
              src="/cat-cart.png"
              alt="cat mascot"
              className="cat-cart-mascot"
            />
            <h2 className="search-title title-pill">Моя корзина</h2>
          </div>
          <p>Не вдалося завантажити кошик. Спробуй оновити сторінку.</p>
        </div>
      </main>
    );
  }

  return (
    <main
      className="cart-page"
      style={{ paddingTop: "50px", paddingBottom: "50px" }}
    >
      <div className="container">
        <div className="favorites-header">
          <img
            src="/cat-cart.png"
            alt="cat mascot"
            className="cat-cart-mascot"
          />
          <h2 className="search-title title-pill">Моя корзина</h2>
        </div>

        <div className="cart-layout">
          <div className="cart-items">
            {isLoggedIn && hasGuestCart() && (
              <p className="promo-code-error" role="alert">
                Не всі товари, додані до входу, перенеслися в акаунт. Онови
                сторінку, щоб спробувати ще раз.
              </p>
            )}
            {cart.map((item) => {
              const photoSrc = optimizePhotoUrl(item.photo, 240);
              return (
                <div key={item.cart_id} className="cart-item-row">
                  <div className="cart-item-image">
                    {photoSrc ? (
                      <img
                        src={photoSrc}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span
                        style={{
                          fontSize: "24px",
                          color: "rgba(61,86,144,0.3)",
                        }}
                      >
                        📷
                      </span>
                    )}
                  </div>
                  <div className="cart-item-details">
                    <h3>{item.name}</h3>
                    <div className="cart-item-meta">
                      {item.color_name && <span>Колір: {item.color_name}</span>}
                      {item.color_name &&
                        item.size &&
                        !isShopper(item.type) && (
                          <span className="dot-separator">•</span>
                        )}
                      {item.size && !isShopper(item.type) && (
                        <span>Розмір: {item.size}</span>
                      )}
                    </div>
                    <p className="cart-item-price-mobile">{item.price} ₴</p>
                  </div>
                  <div className="cart-item-actions">
                    <div className="quantity-control">
                      <button
                        onClick={() =>
                          handleUpdateQuantity(item.cart_id, item.quantity, -1)
                        }
                      >
                        -
                      </button>
                      <span>{item.quantity}</span>
                      <button
                        onClick={() =>
                          handleUpdateQuantity(item.cart_id, item.quantity, 1)
                        }
                      >
                        +
                      </button>
                    </div>
                    <div className="cart-item-price">
                      {item.price * item.quantity} ₴
                    </div>
                    <button
                      className="btn-remove-item"
                      onClick={() => handleRemoveItem(item.cart_id)}
                      title="Видалити"
                    >
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 6h18"></path>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
            {cart.length === 0 && (
              <div className="empty-cart-message">
                <h3>Корзина порожня 😢</h3>
                <p>Час знайти щось круте в каталозі!</p>
              </div>
            )}
          </div>

          <div className="cart-summary-box">
            <h3>Замовлення</h3>
            <div className="summary-details">
              <div className="summary-row">
                <span>Товари ({itemsCount} шт.)</span>
                <span>{total} ₴</span>
              </div>
              <div className="summary-row">
                <span>Доставка</span>
                <span className="shipping-cost">За тарифами пошти</span>
              </div>
              {promo && (
                <div className="summary-row">
                  <span>Знижка ({discountPercent}%)</span>
                  <span className="promo-discount">−{discount} ₴</span>
                </div>
              )}
            </div>

            <div className="promo-code">
              <div className="promo-code-row">
                <input
                  type="text"
                  className="promo-code-input"
                  placeholder="Промокод"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  disabled={Boolean(promo)}
                />
                {promo ? (
                  <button
                    type="button"
                    className="btn-promo"
                    onClick={handleRemovePromo}
                  >
                    Прибрати
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-promo"
                    onClick={handleApplyPromo}
                    disabled={!promoInput.trim() || applyPromo.isPending}
                  >
                    {applyPromo.isPending ? "Перевірка..." : "Застосувати"}
                  </button>
                )}
              </div>
              {promoError && <p className="promo-code-error">{promoError}</p>}
            </div>

            <div className="summary-total-row">
              <span>Разом</span>
              <span className="total-price">{totalToPay} ₴</span>
            </div>

            <form onSubmit={handleCheckout}>
              {!isLoggedIn && (
                <div className="guest-contacts">
                  <p>Контакти для зв&apos;язку щодо замовлення</p>
                  <input
                    className="promo-code-input"
                    name="guest_name"
                    placeholder="Ім'я та прізвище"
                    aria-label="Ім'я та прізвище"
                    autoComplete="name"
                    minLength={2}
                    maxLength={100}
                    value={guest.guest_name}
                    onChange={handleGuestChange}
                    required
                  />
                  <input
                    className="promo-code-input"
                    type="tel"
                    name="guest_phone"
                    placeholder="Телефон"
                    aria-label="Телефон"
                    autoComplete="tel"
                    pattern="\s*\+?([\s\(\)\-]*\d){10,15}[\s\(\)\-]*"
                    title="Номер телефону, наприклад +380 67 123 45 67"
                    maxLength={25}
                    value={guest.guest_phone}
                    onChange={handleGuestChange}
                    required
                  />
                  <input
                    className="promo-code-input"
                    type="email"
                    name="guest_email"
                    placeholder="Email"
                    aria-label="Email"
                    autoComplete="email"
                    value={guest.guest_email}
                    onChange={handleGuestChange}
                    required
                  />
                </div>
              )}
              <button
                className="btn-mono-pay"
                type="submit"
                disabled={cart.length === 0 || isProcessing}
              >
                {isProcessing ? "Генерація оплати..." : "Оплатити з mono"}
              </button>
            </form>

            <img
              src="/cat-checkout.png"
              alt="checkout cat"
              className="cat-checkout-mascot"
            />
          </div>
        </div>
      </div>
    </main>
  );
}

export default CartPage;
