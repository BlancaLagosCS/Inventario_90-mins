import datetime as dt

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

SIZES = ("S", "M", "L", "XL")


class Product(Base):
    """One garment in one color. Stock lives in its sizes."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(String(1000), default="")
    category: Mapped[str] = mapped_column(String(60))
    color: Mapped[str] = mapped_column(String(60))
    color_hex: Mapped[str] = mapped_column(String(7))
    price: Mapped[float]
    cost: Mapped[float | None]  # what the store pays per unit; None when unknown
    active: Mapped[bool] = mapped_column(default=True)

    sizes: Mapped[list["ProductSize"]] = relationship(
        back_populates="product", order_by="ProductSize.id", lazy="selectin"
    )


class ProductSize(Base):
    __tablename__ = "product_sizes"
    __table_args__ = (
        UniqueConstraint("product_id", "size"),
        CheckConstraint("quantity >= 0"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"))
    size: Mapped[str] = mapped_column(String(2))
    quantity: Mapped[int] = mapped_column(default=0)

    product: Mapped[Product] = relationship(back_populates="sizes")


class Movement(Base):
    __tablename__ = "movements"
    __table_args__ = (CheckConstraint("quantity > 0"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_size_id: Mapped[int] = mapped_column(ForeignKey("product_sizes.id"), index=True)
    type: Mapped[str] = mapped_column(String(10))
    quantity: Mapped[int]
    date: Mapped[dt.date] = mapped_column(index=True)
    note: Mapped[str] = mapped_column(String(300), default="")
    # Price and cost at the time, for sales and discards, so later changes do not alter past figures.
    unit_price: Mapped[float | None]
    unit_cost: Mapped[float | None]
    created_at: Mapped[dt.datetime] = mapped_column(server_default=func.now())

    product_size: Mapped[ProductSize] = relationship(lazy="joined")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(60), unique=True)
    password_hash: Mapped[str] = mapped_column(String(200))


class LoginSession(Base):
    __tablename__ = "login_sessions"

    # Only a hash is stored, so a leaked database does not expose usable sessions.
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[int]  # Unix time

    user: Mapped[User] = relationship(lazy="joined")
