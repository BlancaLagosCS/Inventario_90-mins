import os
from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

DEFAULT_DB = Path(__file__).resolve().parent.parent / "inventario.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB.as_posix()}")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


@event.listens_for(engine, "connect")
def enable_foreign_keys(connection, _record):
    if engine.dialect.name == "sqlite":
        connection.execute("PRAGMA foreign_keys=ON")


def init_db(target=engine) -> None:
    """Create missing tables and bring older databases up to date. Safe to repeat."""
    from . import models  # noqa: F401  (registers the tables)

    Base.metadata.create_all(target)
    added = [("movements", "unit_price"), ("movements", "unit_cost"), ("products", "cost")]
    inspector = inspect(target)
    missing = [
        (table, name)
        for table, name in added
        if name not in {column["name"] for column in inspector.get_columns(table)}
    ]
    with target.begin() as connection:
        for table, name in missing:
            connection.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} FLOAT"))
        # Movements from before prices were saved get the product's current price.
        connection.execute(
            text(
                """
                UPDATE movements SET unit_price = (
                    SELECT products.price FROM products
                    JOIN product_sizes ON product_sizes.product_id = products.id
                    WHERE product_sizes.id = movements.product_size_id
                )
                WHERE unit_price IS NULL AND type IN ('sold', 'discarded')
                """
            )
        )


def get_db():
    with SessionLocal() as db:
        yield db
