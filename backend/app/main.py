import datetime as dt
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, FastAPI, HTTPException
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from . import auth, dashboard, schemas
from .database import get_db, init_db
from .models import SIZES, Movement, Product, ProductSize

LOW_STOCK_THRESHOLD = 5  # a size with fewer units than this triggers the alert


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Inventario de ropa", lifespan=lifespan)
# Every route on this router needs a logged-in user.
router = APIRouter(prefix="/api", dependencies=[Depends(auth.require_user)])
DB = Annotated[Session, Depends(get_db)]


def product_out(product: Product) -> schemas.ProductOut:
    sizes = [
        schemas.SizeOut(size=s.size, quantity=s.quantity, low=s.quantity < LOW_STOCK_THRESHOLD)
        for s in product.sizes
    ]
    return schemas.ProductOut(
        id=product.id,
        name=product.name,
        description=product.description,
        category=product.category,
        color=product.color,
        color_hex=product.color_hex,
        price=product.price,
        cost=product.cost,
        sizes=sizes,
        total=sum(s.quantity for s in sizes),
        low_stock=any(s.low for s in sizes),
    )


def get_active_product(db: Session, product_id: int) -> Product:
    product = db.get(Product, product_id)
    if product is None or not product.active:
        raise HTTPException(404, "Producto no encontrado.")
    return product


def create_product_record(db: Session, data: schemas.ProductCreate) -> Product:
    product = Product(**data.model_dump(exclude={"initial_stock"}))
    product.sizes = [ProductSize(size=s, quantity=data.initial_stock.get(s, 0)) for s in SIZES]
    db.add(product)
    # Recorded as movements so the history always adds up to the current stock.
    for size in product.sizes:
        if size.quantity:
            db.add(
                Movement(
                    product_size=size, type="initial", quantity=size.quantity, date=dt.date.today()
                )
            )
    return product


@router.get("/products")
def list_products(db: DB) -> list[schemas.ProductOut]:
    query = select(Product).where(Product.active).order_by(Product.name, Product.color)
    return [product_out(p) for p in db.scalars(query)]


@router.get("/products/{product_id}")
def get_product(product_id: int, db: DB) -> schemas.ProductOut:
    return product_out(get_active_product(db, product_id))


@router.post("/products", status_code=201)
def create_product(data: schemas.ProductCreate, db: DB) -> schemas.ProductOut:
    product = create_product_record(db, data)
    db.commit()
    return product_out(product)


@router.put("/products/{product_id}")
def update_product(product_id: int, data: schemas.ProductUpdate, db: DB) -> schemas.ProductOut:
    product = get_active_product(db, product_id)
    if product.cost is None and data.cost is not None:
        # Sales and discards recorded before the cost was known take this one.
        db.execute(
            update(Movement)
            .where(
                Movement.product_size_id.in_([s.id for s in product.sizes]),
                Movement.type.in_(["sold", "discarded"]),
                Movement.unit_cost.is_(None),
            )
            .values(unit_cost=data.cost)
        )
    for field, value in data.model_dump().items():
        setattr(product, field, value)
    db.commit()
    return product_out(product)


@router.delete("/products/{product_id}", status_code=204)
def delete_product(product_id: int, db: DB) -> None:
    get_active_product(db, product_id).active = False
    db.commit()


@router.get("/movements")
def list_movements(start: dt.date, end: dt.date, db: DB) -> list[schemas.MovementOut]:
    """Movements between two dates, both included, newest first."""
    if start > end:
        raise HTTPException(422, "La fecha inicial no puede ser posterior a la final.")
    query = (
        select(Movement)
        .where(Movement.date.between(start, end))
        .order_by(Movement.date.desc(), Movement.id.desc())
    )
    return [
        schemas.MovementOut(
            id=m.id,
            product_id=m.product_size.product_id,
            product_name=m.product_size.product.name,
            color=m.product_size.product.color,
            size=m.product_size.size,
            type=m.type,
            quantity=m.quantity,
            date=m.date,
            note=m.note,
        )
        for m in db.scalars(query)
    ]


@router.post("/movements", status_code=201)
def create_movements(batch: schemas.MovementBatch, db: DB) -> dict[str, int]:
    """Apply every line or none of them."""
    if batch.date > dt.date.today():
        raise HTTPException(422, "La fecha no puede ser futura.")

    # Receive first, so units that arrived today can also be sold today.
    for line in sorted(batch.lines, key=lambda item: item.type != "received"):
        product = get_active_product(db, line.product_id)
        size = next(s for s in product.sizes if s.size == line.size)
        delta = line.quantity if line.type == "received" else -line.quantity
        # The check is part of the UPDATE, so simultaneous sales cannot oversell.
        result = db.execute(
            update(ProductSize)
            .where(ProductSize.id == size.id, ProductSize.quantity + delta >= 0)
            .values(quantity=ProductSize.quantity + delta)
            .execution_options(synchronize_session=False)
        )
        if result.rowcount == 0:
            db.rollback()
            raise HTTPException(
                409,
                f"Stock insuficiente de {product.name} ({product.color}), talla {line.size}. "
                "No se guardó ningún movimiento.",
            )
        db.add(
            Movement(
                product_size_id=size.id,
                type=line.type,
                quantity=line.quantity,
                date=batch.date,
                note=batch.note,
                unit_price=None if line.type == "received" else product.price,
                unit_cost=None if line.type == "received" else product.cost,
            )
        )
    db.commit()
    return {"created": len(batch.lines)}


app.include_router(auth.router)
app.include_router(router)
app.include_router(dashboard.router)
