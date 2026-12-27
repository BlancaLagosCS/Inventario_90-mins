"""Load sample products: python -m app.seed (does nothing if products already exist)."""

from sqlalchemy import select

from .database import Base, SessionLocal, engine
from .main import create_product_record
from .models import SIZES, Product
from .schemas import ProductCreate

SAMPLES = [
    ("Camisa de lino", "Corte relajado y cuello clásico, ideal para verano.", "Camisas", "Blanco", "#F4F1EA", 24990, (12, 18, 15, 8)),
    ("Camisa de lino", "Corte relajado y cuello clásico, ideal para verano.", "Camisas", "Celeste", "#A9C6DE", 24990, (6, 3, 9, 7)),
    ("Polera básica", "Algodón peinado de gramaje medio, cuello redondo.", "Poleras", "Negro", "#222222", 9990, (30, 42, 35, 20)),
    ("Jeans rectos", "Mezclilla rígida de tiro medio y pierna recta.", "Pantalones", "Azul", "#34506F", 32990, (10, 14, 11, 2)),
    ("Vestido midi", "Viscosa con caída suave y lazo en la cintura.", "Vestidos", "Terracota", "#B75D3E", 38990, (7, 9, 6, 5)),
    ("Chaleco de lana", "Tejido grueso con botones, mezcla de lana.", "Abrigos", "Verde oliva", "#6B7045", 42990, (0, 4, 8, 6)),
]


def main() -> None:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.scalar(select(Product.id).limit(1)):
            print("Ya hay productos; no se cargaron datos de ejemplo.")
            return
        for name, description, category, color, color_hex, price, stock in SAMPLES:
            create_product_record(
                db,
                ProductCreate(
                    name=name, description=description, category=category, color=color,
                    color_hex=color_hex, price=price, initial_stock=dict(zip(SIZES, stock)),
                ),
            )
        db.commit()
        print(f"Se cargaron {len(SAMPLES)} productos de ejemplo.")


if __name__ == "__main__":
    main()
