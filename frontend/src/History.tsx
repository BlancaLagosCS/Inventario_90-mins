import { useEffect, useState } from 'react'
import { api, errorText, SIZES, type Movement } from './api'
import { Field, includesWords, Message, today } from './ui'

const TYPE_LABEL = { sold: 'Venta', received: 'Recepción', discarded: 'Descarte', initial: 'Stock inicial' }
const showDate = (iso: string) => iso.split('-').reverse().join('-')

/** `saved` changes after each save; its date tells whether the new rows are in range. */
export default function History({ saved }: { saved: { date: string } | null }) {
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [type, setType] = useState('')
  const [size, setSize] = useState('')
  const [query, setQuery] = useState('')
  const [rows, setRows] = useState<Movement[] | null>(null)
  const [error, setError] = useState('')

  const problem = !from || !to ? 'Elige ambas fechas para ver el historial.' : from > to ? 'La fecha «Desde» no puede ser posterior a «Hasta».' : ''

  useEffect(() => {
    setRows(null)
    setError('')
    if (problem) return
    let current = true // ignore a slow answer for a range no longer selected
    api.movements(from, to).then(
      (result) => current && setRows(result),
      (e) => current && setError(errorText(e)),
    )
    return () => { current = false }
  }, [from, to, problem, saved])

  function clear() {
    setFrom(today())
    setTo(today())
    setType('')
    setSize('')
    setQuery('')
  }

  const visible = rows?.filter((m) =>
    (!type || m.type === type) && (!size || m.size === size) && includesWords(`${m.product_name} ${m.color}`, query),
  ) ?? []
  const outside = saved && !problem && (saved.date < from || saved.date > to)

  return (
    <section aria-labelledby="history-title" className="mt-10">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="history-title" className="font-display text-2xl text-brand-dark">Historial de movimientos</h2>
        <p role="status" className="text-sm text-muted">{rows && `${visible.length} ${visible.length === 1 ? 'movimiento' : 'movimientos'}`}</p>
      </div>

      <div role="group" aria-label="Filtros del historial" className="panel mb-4 grid grid-cols-2 items-end gap-4 p-4 lg:grid-cols-[10rem_10rem_10rem_7rem_1fr_auto]">
        <Field label="Desde"><input type="date" max={today()} className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="Hasta"><input type="date" max={today()} className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="Tipo">
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(TYPE_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Talla">
          <select className="input" value={size} onChange={(e) => setSize(e.target.value)}>
            <option value="">Todas</option>
            {SIZES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <div className="col-span-2 lg:col-span-1">
          <Field label="Producto"><input type="search" placeholder="Nombre o color" className="input" value={query} onChange={(e) => setQuery(e.target.value)} /></Field>
        </div>
        <button className="btn col-span-2 lg:col-span-1" onClick={clear}>Limpiar filtros</button>
      </div>

      {outside && (
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-brand/10 px-4 py-3 text-sm text-brand-dark">
          <p>Los movimientos que guardaste son del {showDate(saved.date)}, fuera de las fechas mostradas.</p>
          <button className="font-medium underline" onClick={() => { setFrom(saved.date); setTo(saved.date) }}>Ver esa fecha</button>
        </div>
      )}
      {(problem || error) && <Message>{problem || error}</Message>}
      {!problem && !error && !rows && <p className="text-muted">Cargando historial…</p>}
      {rows && visible.length === 0 && (
        <p className="panel p-8 text-center text-muted">
          {rows.length === 0 ? 'No hay movimientos en estas fechas.' : 'Ningún movimiento coincide con los filtros.'}
        </p>
      )}
      {visible.length > 0 && (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>{['Fecha', 'Movimiento', 'Producto', 'Talla', 'Unidades', 'Nota'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{showDate(m.date)}</td>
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
    </section>
  )
}
