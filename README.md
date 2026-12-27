# Inventario de ropa

Inventario para una tienda de ropa: catálogo en lista o cuadrícula, gestión de productos y registro diario de unidades vendidas, recibidas y descartadas.

**Tecnologías:** React, TypeScript, Vite y Tailwind; FastAPI, SQLAlchemy y SQLite.

## Instalación (Windows, PowerShell)

Requiere Python 3.13 y Node.js. Desde la carpeta del proyecto:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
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

## Reglas de stock

- Cada color es un producto con stock propio para S, M, L y XL.
- La alerta aparece cuando alguna talla tiene menos de 5 unidades (`LOW_STOCK_THRESHOLD` en `backend/app/main.py`).
- Tras crear un producto, su stock solo cambia mediante movimientos.
- Si un movimiento supera el stock disponible, no se guarda ninguno de los enviados junto a él.
- Los productos eliminados se ocultan, pero conservan su historial.

Los datos se guardan en `backend/inventario.db`. Git ignora ese archivo: haz una copia si quieres respaldarlo.

## Pruebas

```powershell
cd backend
.venv\Scripts\python -m pytest
```
