"""Figures for the dashboard. Money uses the price and cost saved with each movement."""

import datetime as dt
from collections import defaultdict
from dataclasses import astuple, dataclass
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from . import schemas
from .auth import require_user
from .database import get_db
from .models import SIZES, Movement, Product, ProductSize

IVA = 0.19  # included in sale prices, not in costs; also in frontend/src/ui.tsx
MAX_DAYS = 366
FORECAST_DAYS = 30  # the forecast looks at this many recent days
MIN_HISTORY_DAYS = 7  # and needs at least this much history to be meaningful
FORECAST_ROWS = 8

DB = Annotated[Session, Depends(get_db)]
router = APIRouter(prefix="/api/dashboard", dependencies=[Depends(require_user)])


def check_period(start: dt.date, end: dt.date) -> int:
    days = (end - start).days + 1
    if days < 1:
        raise HTTPException(422, "La fecha inicial no puede ser posterior a la final.")
    if days > MAX_DAYS:
        raise HTTPException(422, f"El período no puede superar {MAX_DAYS} días.")
    return days


@dataclass
class Sums:
    units: int = 0
    income: float = 0
    # The same units, counting only those whose cost is known.
    costed_units: int = 0
    costed_income: float = 0
    cost: float = 0

    def __add__(self, other: "Sums") -> "Sums":
        return Sums(*(a + b for a, b in zip(astuple(self), astuple(other))))

    @property
    def known(self) -> bool:
        """False when there are units but the cost of none of them is known."""
        return self.costed_units > 0 or self.units == 0


Totals = dict[tuple[int, str], Sums]


def totals_by_product(db: Session, start: dt.date, end: dt.date) -> Totals:
    """(product id, movement type) -> sums, for the sales and discards of the period."""
    quantity, price, cost = Movement.quantity, Movement.unit_price, Movement.unit_cost
    has_cost = cost.is_not(None)
    query = (
        select(
            ProductSize.product_id,
            Movement.type,
            func.sum(quantity),
            func.sum(quantity * price),
            func.sum(case((has_cost, quantity), else_=0)),
            func.sum(case((has_cost, quantity * price), else_=0)),
            func.sum(case((has_cost, quantity * cost), else_=0)),
        )
        .join(ProductSize, ProductSize.id == Movement.product_size_id)
        .where(Movement.date.between(start, end), Movement.type.in_(["sold", "discarded"]))
        .group_by(ProductSize.product_id, Movement.type)
    )
    return {(product_id, kind): Sums(*sums) for product_id, kind, *sums in db.execute(query)}


def sold_by_size_id(db: Session, start: dt.date, end: dt.date) -> dict[int, int]:
    query = (
        select(Movement.product_size_id, func.sum(Movement.quantity))
        .where(Movement.date.between(start, end), Movement.type == "sold")
        .group_by(Movement.product_size_id)
    )
    return dict(db.execute(query).all())


def figures(sold: Sums, discarded: Sums) -> dict:
    """The fields of schemas.SalesFigures."""
    net_income = sold.costed_income / (1 + IVA)
    return {
        "sold": sold.units,
        "income": round(sold.income),
        "profit": round(net_income - sold.cost) if sold.known else None,
        "net_income": round(net_income),
        "discarded": discarded.units,
        "discarded_cost": round(discarded.cost) if discarded.known else None,
    }


def period_totals(totals: Totals) -> schemas.PeriodTotals:
    def of(kind: str) -> list[Sums]:
        return [sums for (_, k), sums in totals.items() if k == kind]

    def without_cost(rows: list[Sums]) -> int:
        return sum(row.costed_units < row.units for row in rows)

    sold, discarded = of("sold"), of("discarded")
    return schemas.PeriodTotals(
        **figures(sum(sold, Sums()), sum(discarded, Sums())),
        sold_without_cost=without_cost(sold),
        discarded_without_cost=without_cost(discarded),
    )


def forecast(db: Session, products: list[Product]) -> list[schemas.ForecastRow]:
    """Sizes that will run out first if they keep selling as they have recently."""
    today = dt.date.today()
    recent = sold_by_size_id(db, today - dt.timedelta(days=FORECAST_DAYS - 1), today)
    first_day = dict(
        db.execute(
            select(ProductSize.product_id, func.min(Movement.date))
            .join(Movement, Movement.product_size_id == ProductSize.id)
            .group_by(ProductSize.product_id)
        ).all()
    )
    rows = []
    for product in products:
        history = (today - first_day.get(product.id, today)).days + 1
        if not product.active or history < MIN_HISTORY_DAYS:
            continue
        for size in product.sizes:
            sold = recent.get(size.id, 0)
            if sold:
                per_day = sold / min(history, FORECAST_DAYS)
                rows.append(
                    schemas.ForecastRow(
                        product_id=product.id, name=product.name, color=product.color,
                        color_hex=product.color_hex, size=size.size, stock=size.quantity,
                        sold=sold, days_left=int(size.quantity / per_day),
                    )
                )
    rows.sort(key=lambda row: (row.days_left, -row.sold, row.name, row.color))
    return rows[:FORECAST_ROWS]


@router.get("")
def get_dashboard(start: dt.date, end: dt.date, db: DB) -> schemas.DashboardOut:
    days = check_period(start, end)
    totals = totals_by_product(db, start, end)
    size_sales = sold_by_size_id(db, start, end)
    previous_end = start - dt.timedelta(days=1)
    previous_start = previous_end - dt.timedelta(days=days - 1)
    first_movement = db.scalar(select(func.min(Movement.date)))
    previous = None
    # A half-recorded period would make any growth look huge.
    if first_movement and first_movement <= previous_start:
        previous = period_totals(totals_by_product(db, previous_start, previous_end))

    last_sale = dict(
        db.execute(
            select(ProductSize.product_id, func.max(Movement.date))
            .join(Movement, Movement.product_size_id == ProductSize.id)
            .where(Movement.type == "sold")
            .group_by(ProductSize.product_id)
        ).all()
    )
    products = list(db.scalars(select(Product).order_by(Product.name, Product.color)))
    sold_by_size = dict.fromkeys(SIZES, 0)
    rows = []
    for product in products:
        for size in product.sizes:
            sold_by_size[size.size] += size_sales.get(size.id, 0)
        sold = totals.get((product.id, "sold"), Sums())
        discarded = totals.get((product.id, "discarded"), Sums())
        # Deleted products still count for the period in which they moved.
        if product.active or sold.units or discarded.units:
            rows.append(
                schemas.ProductStats(
                    id=product.id, name=product.name, color=product.color,
                    color_hex=product.color_hex, active=product.active, price=product.price,
                    cost=product.cost,
                    stock=sum(s.quantity for s in product.sizes) if product.active else 0,
                    last_sale=last_sale.get(product.id), **figures(sold, discarded),
                )
            )
    stocked = [row for row in rows if row.stock]
    costed = [row for row in stocked if row.cost is not None]
    return schemas.DashboardOut(
        current=period_totals(totals),
        previous=previous,
        stock_units=sum(row.stock for row in rows),
        stock_value=round(sum(row.stock * row.price for row in rows)),
        stock_cost=round(sum(row.stock * row.cost for row in costed)) if costed or not stocked else None,
        stock_without_cost=len(stocked) - len(costed),
        products=rows,
        sold_by_size=sold_by_size,
        forecast=forecast(db, products),
    )


@router.get("/daily")
def get_daily(
    start: dt.date, end: dt.date, db: DB, product_id: int | None = None
) -> list[schemas.DayOut]:
    """Units moved each day and stock at the end of it, for one product or the store."""
    days = check_period(start, end)
    query = (
        select(
            Product.id, Movement.date, Movement.type, func.sum(Movement.quantity), Product.active,
        )
        .join(ProductSize, ProductSize.id == Movement.product_size_id)
        .join(Product, Product.id == ProductSize.product_id)
        .group_by(Product.id, Movement.date, Movement.type)
    )
    if product_id is not None:
        query = query.where(Product.id == product_id)
    movements = db.execute(query).all()

    # Movements can be backdated to before the product was added to the site.
    # Its initial stock must already have been there, so count it from the first one.
    first_day: dict[int, dt.date] = {}
    for product, day, *_ in movements:
        first_day[product] = min(day, first_day.get(product, day))

    moved: dict[dt.date, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    change: dict[dt.date, int] = defaultdict(int)
    for product, day, kind, units, active in movements:
        moved[day][kind] += units
        if active:
            day = first_day[product] if kind == "initial" else day
            change[day] += units if kind in ("initial", "received") else -units

    stock = sum(units for day, units in change.items() if day < start)
    result = []
    for offset in range(days):
        day = start + dt.timedelta(days=offset)
        stock += change.get(day, 0)
        units = moved.get(day, {})
        result.append(
            schemas.DayOut(
                date=day, sold=units.get("sold", 0), received=units.get("received", 0),
                discarded=units.get("discarded", 0), stock=max(stock, 0),
            )
        )
    return result
