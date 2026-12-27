import { useEffect, useState, type FormEvent } from 'react'
import { api, errorText, SIZES, type Movement, type MovementLine, type MovementType, type Product } from '../api'
import { Field, LowStock, matches, Message, Swatch } from '../ui'

const TYPES: { type: MovementType; label: string }[] = [
  { type: 'sold', label: 'Vendidas' },
  { type: 'received', label: 'Recibidas' },
  { type: 'discarded', label: 'Descartadas' },
]
const TYPE_LABEL = { sold: 'Venta', received: 'Recepción', discarded: 'Descarte', initial: 'Stock inicial' }

function today() {
  const d = new Date()
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export default function Movements() {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [history, setHistory] = useState<Movement[] | null>(null)
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [query, setQuery] = useState('')
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [reload, setReload] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.products().then(setProducts, (e) => setError(errorText(e)))
  }, [reload])

  useEffect(() => {
    if (!date) return
    let current = true // ignore a slow answer for a date no longer selected
    setHistory(null)
    api.movements(date).then(
      (rows) => current && setHistory(rows),
      (e) => current && setError(errorText(e)),
    )
    return () => { current = false }
  }, [date, reload])

  const key = (id: number, size: string, type: string) => `${id}|${size}|${type}`
  const lines: MovementLine[] = (products ?? []).flatMap((p) =>
    SIZES.flatMap((size) =>
      TYPES.map(({ type }) => ({ product_id: p.id, size, type, quantity: Number(amounts[key(p.id, size, type)] ?? 0) })),
    ),
  ).filter((line) => line.quantity > 0)
  const filled = new Set(lines.map((line) => line.product_id))
  // Products with amounts stay visible so nothing is submitted out of sight.
  const visible = products?.filter((p) => filled.has(p.id) || matches(p, query)) ?? []

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      await api.saveMovements({ date, note, lines })
      setAmounts({})
      setNote('')
      setSuccess('Movimientos guardados. El stock está actualizado.')
      setReload((n) => n + 1)
    } catch (e) {
      setError(errorText(e))
    }
    setSaving(false)
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">Movimientos del día</h1>
      <p className="mt-1 mb-6 text-muted">Anota las unidades vendidas, recibidas y descartadas por talla.</p>

      <form onSubmit={submit}>
        <div className="panel mb-5 grid gap-4 p-4 sm:grid-cols-[12rem_1fr_1fr]">
          <Field label="Fecha"><input type="date" required max={today()} className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Nota (opcional)"><input maxLength={300} className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          <Field label="Buscar producto"><input type="search" className="input" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} /></Field>
        </div>

        {!products && !error && <p className="text-muted">Cargando productos…</p>}
        {products && visible.length === 0 && <p className="panel p-8 text-center text-muted">No hay productos para mostrar.</p>}
        <div className="grid gap-5 lg:grid-cols-2">
          {visible.map((p) => (
            <section key={p.id} className="panel p-4">
              <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-semibold"><Swatch hex={p.color_hex} /> {p.name}, {p.color}</h2>
                <LowStock product={p} />
              </div>
              <table className="w-full table-fixed text-sm">
                <thead>
                  <tr>
                    <th className="w-24 text-left font-normal text-muted">En stock</th>
                    {p.sizes.map((s) => (
                      <th key={s.size} scope="col" className={`pb-2 font-medium tabular-nums ${s.low ? 'text-alert' : ''}`}>{s.size}: {s.quantity}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TYPES.map(({ type, label }) => (
                    <tr key={type}>
                      <th scope="row" className="text-left font-medium">{label}</th>
                      {SIZES.map((size) => {
                        const k = key(p.id, size, type)
                        return (
                          <td key={size} className="p-1">
                            <input type="number" min="0" max="1000000" step="1" placeholder="0" className="input px-1 text-center" aria-label={`${label}, ${p.name} ${p.color}, talla ${size}`} value={amounts[k] ?? ''} onChange={(e) => setAmounts({ ...amounts, [k]: e.target.value })} />
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>

        <div className="sticky bottom-0 mt-5 space-y-3 border-t border-line bg-page py-4">
          {error && <Message>{error}</Message>}
          {success && <Message kind="success">{success}</Message>}
          <div className="flex justify-end">
            <button className="btn btn-primary" disabled={saving || lines.length === 0}>{saving ? 'Guardando…' : 'Guardar movimientos'}</button>
          </div>
        </div>
      </form>

      <h2 className="mt-8 mb-3 text-lg font-semibold">Historial de la fecha elegida</h2>
      {history?.length === 0 && <p className="text-muted">No hay movimientos en esta fecha.</p>}
      {history && history.length > 0 && (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>{['Movimiento', 'Producto', 'Talla', 'Unidades', 'Nota'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {history.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3">{TYPE_LABEL[m.type]}</td>
                  <td className="px-4 py-3">{m.product_name}, {m.color}</td>
                  <td className="px-4 py-3">{m.size}</td>
                  <td className="px-4 py-3 tabular-nums">{m.type === 'sold' || m.type === 'discarded' ? '−' : '+'}{m.quantity}</td>
                  <td className="px-4 py-3">{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
