import React from "react";
import { Link } from "react-router-dom";

// Monobank повертає сюди гостя і після успішної, і після невдалої оплати,
// тож сторінка не стверджує, що гроші отримано.
function OrderThanksPage() {
  return (
    <main
      className="cart-page"
      style={{ paddingTop: "50px", paddingBottom: "50px" }}
    >
      <div className="container">
        <div className="cart-summary-box order-thanks">
          <h3>Дякуємо за замовлення!</h3>
          <p>
            Щойно банк підтвердить оплату, ми зв&apos;яжемося з тобою за
            вказаними контактами.
          </p>
          <p>
            Оплата не пройшла? Товари досі в{" "}
            <Link to="/cart">корзині</Link> — спробуй ще раз.
          </p>
        </div>
      </div>
    </main>
  );
}

export default OrderThanksPage;
