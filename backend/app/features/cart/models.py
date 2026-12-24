from __future__ import annotations

from typing import TYPE_CHECKING

from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base

if TYPE_CHECKING:
    from app.features.clothing.models import Clothing
    from app.features.user.models import User


class Cart(Base):
    __tablename__ = "cart"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)

    # Прибрали | None та nullable=True, оскільки в БД стоїть Not NULL
    id_clothing: Mapped[int] = mapped_column(Integer, ForeignKey("clothing.id"))
    id_user: Mapped[int] = mapped_column(Integer, ForeignKey("user.id"))
    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    clothing: Mapped[Clothing] = relationship("Clothing", back_populates="cart")
    user: Mapped[User] = relationship("User", back_populates="cart")


class CartMergeKey(Base):
    """Уже перенесені гостьові кошики: повтор запиту з тим самим ключем ігнорується."""

    __tablename__ = "cart_merge_key"

    id_user: Mapped[int] = mapped_column(Integer, ForeignKey("user.id"), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
