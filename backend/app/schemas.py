import datetime as dt
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Size = Literal["S", "M", "L", "XL"]
MovementType = Literal["sold", "received", "discarded"]
# Chilean pesos have no cents, so amounts with decimals are rejected.
Money = Annotated[int, Field(ge=0, le=1_000_000_000)]
Quantity = Annotated[int, Field(ge=0, le=1_000_000)]


def text(max_length: int, min_length: int = 0):
    return Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length),
    ]


class ProductUpdate(BaseModel):
    # Forbidding extras means stock sent to an edit fails loudly instead of being ignored.
    model_config = ConfigDict(extra="forbid")

    name: text(120, 1)
    description: text(1000) = ""
    category: text(60, 1)
    color: text(60, 1)
    color_hex: Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]
    price: Money
    cost: Money | None = None


class ProductCreate(ProductUpdate):
    initial_stock: dict[Size, Quantity] = {}


class SizeOut(BaseModel):
    size: Size
    quantity: int
    low: bool


class ProductOut(BaseModel):
    id: int
    name: str
    description: str
    category: str
    color: str
    color_hex: str
    price: float
    cost: float | None
    sizes: list[SizeOut]
    total: int
    low_stock: bool


class MovementLine(BaseModel):
    product_id: int
    size: Size
    type: MovementType
    quantity: Annotated[int, Field(gt=0, le=1_000_000)]


class MovementBatch(BaseModel):
    date: dt.date
    note: text(300) = ""
    lines: Annotated[list[MovementLine], Field(min_length=1, max_length=500)]


class MovementOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    color: str
    size: Size
    type: Literal["initial", "sold", "received", "discarded"]
    quantity: int
    date: dt.date
    note: str


class Credentials(BaseModel):
    username: text(60)
    password: Annotated[str, Field(max_length=200)]


class SessionOut(BaseModel):
    username: str | None


class SalesFigures(BaseModel):
    """Income includes IVA; profit, net income and costs do not.

    Profit and costs cover only the units whose cost is known; None if there are none.
    """

    sold: int
    income: float
    profit: float | None
    net_income: float  # income without IVA from the units counted in the profit
    discarded: int
    discarded_cost: float | None


class PeriodTotals(SalesFigures):
    sold_without_cost: int  # products left out of the profit, fully or partly
    discarded_without_cost: int


class ProductStats(SalesFigures):
    id: int
    name: str
    color: str
    color_hex: str
    active: bool
    price: float
    cost: float | None
    stock: int
    last_sale: dt.date | None


class ForecastRow(BaseModel):
    product_id: int
    name: str
    color: str
    color_hex: str
    size: Size
    stock: int
    sold: int
    days_left: int


class DashboardOut(BaseModel):
    current: PeriodTotals
    previous: PeriodTotals | None  # None unless the history covers all of it
    stock_units: int
    stock_value: float  # at sale price, IVA included
    stock_cost: float | None
    stock_without_cost: int  # products
    products: list[ProductStats]
    sold_by_size: dict[Size, int]
    forecast: list[ForecastRow]


class DayOut(BaseModel):
    date: dt.date
    sold: int
    received: int
    discarded: int
    stock: int
