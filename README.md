# Inventario de ropa

Inventario para una tienda de ropa: catálogo en lista o cuadrícula, gestión de productos y registro diario de unidades vendidas, recibidas y descartadas.

**Tecnologías:** React, TypeScript, Vite y Tailwind; FastAPI, SQLAlchemy y SQLite.

## Instalación (Windows, PowerShell)

Requiere Python 3.13 y Node.js. Desde la carpeta del proyecto:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m app.create_admin   # pide el usuario y la clave
.venv\Scripts\python -m app.seed   # opcional: productos de ejemplo
cd ..\frontend
npm install
```

## Uso

En una terminal:

```powershell
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload
```

En otra terminal:

```powershell
cd frontend
npm run dev
```

Abre http://localhost:5173. La documentación de la API está en http://localhost:8000/docs.

## Acceso

- Todo el sitio requiere iniciar sesión. La sesión dura 12 horas.
- Tras 5 intentos fallidos, el acceso se bloquea durante 1 minuto.
- Para cambiar la clave, ejecuta `app.create_admin` otra vez con el mismo usuario. Esto cierra sus sesiones abiertas.
- La clave no se guarda en el código; en la base de datos solo queda un hash.
- Si publicas el sitio con HTTPS, define `COOKIE_SECURE=1` y usa una clave más fuerte.

## Reglas de stock

- Cada color es un producto con stock propio para S, M, L y XL.
- La alerta aparece cuando alguna talla tiene menos de 5 unidades (`LOW_STOCK_THRESHOLD` en `backend/app/main.py`).
- Tras crear un producto, su stock solo cambia mediante movimientos.
- Si un movimiento supera el stock disponible, no se guarda ninguno de los enviados junto a él.
- Los productos eliminados se ocultan, pero conservan su historial.

Los datos se guardan en `backend/inventario.db`. Git ignora ese archivo: haz una copia si quieres respaldarlo.

## Panel

- Ingresos y valor de los descartes usan el precio que tenía el producto al registrar el movimiento. Los movimientos anteriores a esta función usan el precio que tenía el producto al actualizar la base de datos.
- Los montos son pesos chilenos (CLP), sin decimales. El precio de venta incluye 19% de IVA y el costo de compra se ingresa sin IVA.
- La ganancia es el precio de venta sin IVA menos el costo de compra, y el margen se calcula sobre el precio sin IVA. No incluyen arriendo, sueldos ni otros impuestos. Los ingresos sí incluyen IVA.
- Si cambia la tasa, actualiza `IVA` en `backend/app/dashboard.py` y en `frontend/src/ui.tsx`, y el texto del panel.
- Cada producto tiene un solo costo actual y cada venta o descarte guarda el costo de ese momento. Al ingresar por primera vez el costo de un producto, también se aplica a sus ventas y descartes anteriores.
- Los productos sin costo quedan fuera de la ganancia y el panel indica cuántos son.
- «Próximos a agotarse» usa las ventas de los últimos 30 días y necesita al menos una semana de historial.
- La base de datos se actualiza sola al iniciar el backend. Haz una copia de `inventario.db` antes de instalar una versión nueva.

## Ilustraciones

En la cuadrícula, cada producto muestra un dibujo según su categoría (camisas, poleras, pantalones, vestidos, abrigos o faldas) con su propio color. Las demás categorías muestran una percha. Los dibujos están en `frontend/src/Garment.tsx`.

## Pruebas

```powershell
cd backend
.venv\Scripts\python -m pytest
```
