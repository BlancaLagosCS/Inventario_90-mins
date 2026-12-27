import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, errorText, type Product } from '../api'
import Garment from '../Garment'
import RestockList from '../RestockList'
import { LowStock, matches, Message, money, Swatch } from '../ui'

type View = 'list' | 'grid'

function Sizes({ product }: { product: Product }) {
  return (
    <ul className="grid grid-cols-4 gap-1 text-center tabular-nums" aria-label="Unidades por talla">
      {product.sizes.map((s) => (
        <li key={s.size} className={`rounded px-2 py-1 ${s.low ? 'bg-alert-soft text-alert' : 'bg-sky/50'}`}>
          <span className="block text-xs">{s.size}</span>
          <span className="font-semibold">{s.quantity}</span>
        </li>
      ))}
    </ul>
  )
}

function Details({ product }: { product: Product }) {
  return (
    <div className="min-w-0">
      <h2 className="font-semibold">{product.name}</h2>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <Swatch hex={product.color_hex} /> {product.color}, {product.category}
      </p>
      <p className="mt-0.5 text-sm text-muted">Precio {money(product.price)}, {product.cost === null ? 'sin costo' : `costo ${money(product.cost)}`}</p>
      <p className="mt-2 text-sm wrap-anywhere">{product.description || 'Sin descripción'}</p>
    </div>
  )
}

function Stock({ product }: { product: Product }) {
  return (
    <div>
      <p className="mb-2 text-sm"><strong className="text-lg tabular-nums">{product.total}</strong> unidades disponibles</p>
      <Sizes product={product} />
    </div>
  )
}

function Actions({ product, onDelete }: { product: Product; onDelete: (p: Product) => void }) {
  const label = `${product.name}, ${product.color}`
  return (
    <div className="flex gap-4 text-sm font-medium">
      <Link to={`/products/${product.id}`} className="py-1 text-brand hover:underline" aria-label={`Editar ${label}`}>Editar</Link>
      <button onClick={() => onDelete(product)} className="py-1 text-alert hover:underline" aria-label={`Eliminar ${label}`}>Eliminar</button>
    </div>
  )
}

export default function Catalog() {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [view, setView] = useState<View>(() => (localStorage.getItem('view') === 'grid' ? 'grid' : 'list'))
  const [toDelete, setToDelete] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    api.products().then(setProducts, (e) => setError(errorText(e)))
  }, [])

  function changeView(next: View) {
    setView(next)
    localStorage.setItem('view', next)
  }

  function askDelete(product: Product) {
    setToDelete(product)
    dialog.current?.showModal()
  }

  async function confirmDelete() {
    if (!toDelete) return
    setDeleting(true)
    setError('')
    try {
      await api.deleteProduct(toDelete.id)
      setProducts((current) => current?.filter((p) => p.id !== toDelete.id) ?? null)
    } catch (e) {
      setError(errorText(e))
    }
    setDeleting(false)
    dialog.current?.close()
  }

  const visible = products?.filter((p) => (!lowOnly || p.low_stock) && matches(p, query)) ?? []

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl text-brand-dark">Productos</h1>
        <Link to="/products/new" className="btn btn-primary">Nuevo producto</Link>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <input type="search" className="input sm:max-w-xs" placeholder="Buscar por nombre, color…" aria-label="Buscar productos" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-brand" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          Solo poco stock
        </label>
        <div className="flex gap-1 rounded-md border border-line bg-white p-1 sm:ml-auto" role="group" aria-label="Vista">
          {(['list', 'grid'] as const).map((option) => (
            <button key={option} aria-pressed={view === option} onClick={() => changeView(option)} className={`rounded px-4 py-1.5 text-sm font-medium ${view === option ? 'bg-brand text-white ring-2 ring-gold' : 'hover:bg-sky/50'}`}>
              {option === 'list' ? 'Lista' : 'Cuadrícula'}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="mb-6"><Message>{error}</Message></div>}
      {!products && !error && <p className="text-muted">Cargando productos…</p>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        {products && <RestockList products={products} />}
        {products && visible.length === 0 && (
          <p className="panel p-8 text-center text-muted">
            {products.length === 0 ? 'Aún no hay productos. Crea el primero con «Nuevo producto».' : 'Ningún producto coincide con la búsqueda.'}
          </p>
        )}

        {visible.length > 0 && view === 'list' && (
          <ul className="panel divide-y divide-line">
            {visible.map((p) => (
              <li key={p.id} className="grid items-center gap-4 p-4 md:grid-cols-[1fr_13rem_auto] md:gap-6">
                <div className="space-y-3">
                  <Details product={p} />
                  <LowStock product={p} />
                </div>
                <Stock product={p} />
                <Actions product={p} onDelete={askDelete} />
              </li>
            ))}
          </ul>
        )}
        {visible.length > 0 && view === 'grid' && (
          <ul className="grid gap-5 sm:grid-cols-2">
            {visible.map((p) => (
              <li key={p.id} className="panel flex flex-col overflow-hidden transition-shadow hover:shadow-lg hover:shadow-brand/20">
                <div className="flex h-48 justify-center border-b border-line bg-sky/50 p-4"><Garment category={p.category} color={p.color_hex} /></div>
                <div className="flex flex-1 flex-col gap-4 p-4">
                  <Details product={p} />
                  <div className="mt-auto space-y-4">
                    <LowStock product={p} />
                    <Stock product={p} />
                    <Actions product={p} onDelete={askDelete} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <dialog ref={dialog} aria-labelledby="delete-title" className="panel m-auto max-w-sm p-6 backdrop:bg-ink/50">
        <h2 id="delete-title" className="text-lg font-semibold">¿Eliminar este producto?</h2>
        <p className="mt-2 text-sm text-muted">{toDelete?.name} ({toDelete?.color}) dejará de aparecer en el inventario. Su historial de movimientos se conserva.</p>
        <div className="mt-6 flex justify-end gap-3">
          <button className="btn" onClick={() => dialog.current?.close()}>Cancelar</button>
          <button className="btn btn-danger" disabled={deleting} onClick={confirmDelete}>Eliminar</button>
        </div>
      </dialog>
    </>
  )
}
