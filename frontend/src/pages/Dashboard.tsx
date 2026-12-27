import { useEffect, useState, type ReactNode } from 'react'
import { api, errorText, SIZES, type DashboardData, type Day, type ProductStats } from '../api'
import LineChart from '../LineChart'
import { daysAgo, Field, Message, money, number, percent, showDate, Swatch, today } from '../ui'

// Checked for color blindness and contrast on white; keep the three together.
const SOLD = '#6b3fa0'
const RECEIVED = '#3a9bdc'
const DISCARDED = '#b8860b'

const PERIODS = [7, 30, 90]
const TOP = 10
const plural = (n: number, one: string, many: string) => `${number(n)} ${n === 1 ? one : many}`
const moneyOrDash = (value: number | null) => (value === null ? '—' : money(value))
const margin = (p: { profit: number | null; net_income: number }) =>
  p.profit === null || p.net_income === 0 ? null : p.profit / p.net_income
const withoutCost = (n: number) => (n === 1 ? '1 producto sin costo no está incluido' : `${number(n)} productos sin costo no están incluidos`)

function Card({ title, note, className = '', children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`panel min-w-0 p-5 ${className}`}>
      <h2 className="font-display text-xl text-brand-dark">{title}</h2>
      {note && <p className="mt-0.5 text-sm text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="py-4 text-sm text-muted">{children}</p>

function ProductName({ product }: { product: { name: string; color: string; color_hex: string; active?: boolean } }) {
  return (
    <span className="flex min-w-0 items-start gap-2">
      <span className="mt-0.5"><Swatch hex={product.color_hex} /></span>
      <span className="min-w-0 wrap-anywhere">{product.name}, {product.color}{product.active === false && <span className="text-muted"> (eliminado)</span>}</span>
    </span>
  )
}

function Stat({ label, value, now, before, upIsGood = true, note, extra }: { label: string; value: string; now?: number; before?: number; upIsGood?: boolean; note?: string; extra?: string }) {
  let change: ReactNode = note ?? 'Sin período anterior completo para comparar'
  if (!note && now !== undefined && before !== undefined) {
    if (now === 0 && before === 0) change = 'Igual que el período anterior'
    else if (before === 0) change = 'El período anterior fue 0'
    else if (now === before) change = 'Igual que el período anterior'
    else {
      const up = now > before
      change = (
        <>
          <span className={`font-medium ${up === upIsGood ? 'text-good' : 'text-alert'}`}>{up ? '▲ Sube' : '▼ Baja'} {percent(Math.abs(now - before), Math.abs(before))}</span> vs. período anterior
        </>
      )
    }
  }
  return (
    <div className="panel p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {extra && <p className="mt-1 text-sm">{extra}</p>}
      <p className="mt-1 text-xs text-muted">{change}</p>
    </div>
  )
}

function Bars({ rows, color }: { rows: { key: string | number; label: ReactNode; value: number; detail?: string }[]; color: string }) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  return (
    <ol className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-4">
            {r.label}
            <span className="shrink-0 tabular-nums"><strong className="font-semibold">{number(r.value)}</strong>{r.detail && <span className="text-muted"> {r.detail}</span>}</span>
          </div>
          <div className="h-2.5">{r.value > 0 && <div className="h-full min-w-1 rounded-r" style={{ width: `${(r.value / max) * 100}%`, background: color }} />}</div>
        </li>
      ))}
    </ol>
  )
}

function Fluctuations({ start, end, products }: { start: string; end: string; products: ProductStats[] }) {
  const [productId, setProductId] = useState('')
  const [days, setDays] = useState<Day[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // A product deleted in another period may no longer be on the list.
  const selected = products.some((p) => String(p.id) === productId) ? productId : ''

  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    api.daily(start, end, selected).then(
      (rows) => { if (current) { setDays(rows); setLoading(false) } },
      (e) => { if (current) { setError(errorText(e)); setLoading(false) } },
    )
    return () => { current = false }
  }, [start, end, selected])

  const dates = days?.map((d) => d.date) ?? []
  return (
    <Card title="Fluctuación diaria" className="lg:col-span-2">
      <div className="mb-5 max-w-sm">
        <Field label="Mostrar">
          <select className="input" value={selected} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Toda la tienda</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}, {p.color}{p.active ? '' : ' (eliminado)'}</option>)}
          </select>
        </Field>
      </div>
      {error && <Message>{error}</Message>}
      {!days && !error && <p className="text-muted">Cargando gráfico…</p>}
      {days && !error && (
        <div className={`space-y-6 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <LineChart
            title="Unidades movidas por día"
            days={dates}
            height={260}
            series={[
              { name: 'Vendidas', color: SOLD, values: days.map((d) => d.sold) },
              { name: 'Recibidas', color: RECEIVED, values: days.map((d) => d.received) },
              { name: 'Descartadas', color: DISCARDED, values: days.map((d) => d.discarded) },
            ]}
          />
          <LineChart title="Stock al final de cada día" days={dates} height={180} area series={[{ name: 'En stock', color: SOLD, values: days.map((d) => d.stock) }]} />
          <details className="text-sm">
            <summary className="cursor-pointer font-medium text-brand">Ver los datos en tabla</summary>
            <div className="mt-3 max-h-80 overflow-auto">
              <table className="w-full text-right tabular-nums">
                <thead className="sticky top-0 bg-white text-muted">
                  <tr>{['Fecha', 'Vendidas', 'Recibidas', 'Descartadas', 'Stock'].map((h) => <th key={h} scope="col" className="px-2 py-2 font-medium first:text-left">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {[...days].reverse().map((d) => (
                    <tr key={d.date}>
                      <td className="px-2 py-1.5 text-left whitespace-nowrap">{showDate(d.date)}</td>
                      {[d.sold, d.received, d.discarded, d.stock].map((v, i) => <td key={i} className="px-2 py-1.5">{number(v)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      )}
    </Card>
  )
}

const COLUMNS: { key: string; label: string; value: (p: ProductStats) => number | null; show: (value: number) => string }[] = [
  { key: 'sold', label: 'Vendidas', value: (p) => p.sold, show: number },
  { key: 'price', label: 'Precio actual', value: (p) => p.price, show: money },
  { key: 'cost', label: 'Costo actual', value: (p) => p.cost, show: money },
  { key: 'income', label: 'Ingresos', value: (p) => p.income, show: money },
  { key: 'profit', label: 'Ganancia', value: (p) => p.profit, show: money },
  { key: 'margin', label: 'Margen', value: margin, show: (v) => percent(v, 1) },
  { key: 'discarded', label: 'Descartadas', value: (p) => p.discarded, show: number },
]

function Ranking({ products }: { products: ProductStats[] }) {
  const [sort, setSort] = useState(COLUMNS[0])
  const [descending, setDescending] = useState(true)
  const rows = [...products].sort((a, b) => {
    const [x, y] = [sort.value(a), sort.value(b)]
    if (x === null || y === null) return Number(x === null) - Number(y === null) // unknown always last
    return descending ? y - x : x - y
  })

  function sortBy(column: typeof sort) {
    setDescending(column === sort ? !descending : true)
    setSort(column)
  }

  return (
    <Card title="Ranking de productos" note="Elige una columna para ordenar. Precio e ingresos incluyen IVA. Costo, ganancia y margen son sin IVA." className="lg:col-span-2">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th scope="col" className="w-10 py-2 pr-3 text-left font-medium">N.º</th>
              <th scope="col" className="min-w-40 py-2 text-left font-medium">Producto</th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="py-2 pl-4 text-right font-medium" aria-sort={sort === c ? (descending ? 'descending' : 'ascending') : undefined}>
                  <button onClick={() => sortBy(c)} className={`whitespace-nowrap hover:text-brand ${sort === c ? 'text-brand' : ''}`}>
                    {sort === c && <span aria-hidden="true">{descending ? '▼' : '▲'} </span>}{c.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {rows.map((p, i) => (
              <tr key={p.id}>
                <td className="py-2.5 text-muted">{i + 1}</td>
                <td className="py-2.5"><ProductName product={p} /></td>
                {COLUMNS.map((c) => {
                  const value = c.value(p)
                  return <td key={c.key} className="py-2.5 pl-4 text-right whitespace-nowrap">{value === null ? '—' : c.show(value)}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

function Sections({ data, start, end }: { data: DashboardData; start: string; end: string }) {
  const { current, previous, products } = data
  const top = (key: 'sold' | 'discarded') => products.filter((p) => p[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, TOP)
  const sold = top('sold')
  const discarded = top('discarded')
  const idle = products.filter((p) => p.active && p.stock > 0 && p.sold === 0).sort((a, b) => b.stock * (b.cost ?? 0) - a.stock * (a.cost ?? 0))

  const currentMargin = margin(current)
  // Comparing totals that leave out different products would be misleading.
  const profitNote = current.sold_without_cost ? withoutCost(current.sold_without_cost) : previous?.sold_without_cost ? 'Período anterior con costos incompletos' : undefined
  const lossNote = current.discarded_without_cost ? withoutCost(current.discarded_without_cost) : previous?.discarded_without_cost ? 'Período anterior con costos incompletos' : undefined

  return (
    <>
      <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Ingresos por ventas" value={money(current.income)} extra="IVA incluido" now={current.income} before={previous?.income} />
        <Stat label="Ganancia sin IVA" value={moneyOrDash(current.profit)} extra={currentMargin === null ? undefined : `Margen sin IVA: ${percent(currentMargin, 1)}`} now={current.profit ?? undefined} before={previous?.profit ?? undefined} note={profitNote} />
        <Stat label="Unidades vendidas" value={number(current.sold)} now={current.sold} before={previous?.sold} />
        <Stat label="Unidades descartadas" value={number(current.discarded)} now={current.discarded} before={previous?.discarded} upIsGood={false} />
        <Stat label="Costo de lo descartado, sin IVA" value={moneyOrDash(current.discarded_cost)} now={current.discarded_cost ?? undefined} before={previous?.discarded_cost ?? undefined} upIsGood={false} note={lossNote} />
        <Stat label="Costo del stock actual, sin IVA" value={moneyOrDash(data.stock_cost)} extra={`Valor de venta con IVA: ${money(data.stock_value)}`} note={data.stock_without_cost ? `${withoutCost(data.stock_without_cost)} en el costo` : `${plural(data.stock_units, 'unidad', 'unidades')} hoy`} />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Fluctuations start={start} end={end} products={products} />
        <Card title="Más vendidos" note="Unidades vendidas en el período">
          {sold.length === 0 ? <Empty>No hay ventas en este período.</Empty> : (
            <Bars color={SOLD} rows={sold.map((p) => ({ key: p.id, label: <ProductName product={p} />, value: p.sold }))} />
          )}
        </Card>
        <Card title="Más descartados" note="Unidades descartadas y su porcentaje entre vendidas y descartadas">
          {discarded.length === 0 ? <Empty>No hay descartes en este período.</Empty> : (
            <Bars color={DISCARDED} rows={discarded.map((p) => ({ key: p.id, label: <ProductName product={p} />, value: p.discarded, detail: `(${percent(p.discarded, p.discarded + p.sold)})` }))} />
          )}
        </Card>
        <Ranking products={products} />
        <Card title="Próximos a agotarse" note="Según las ventas de los últimos 30 días, sin importar el período elegido">
          {data.forecast.length === 0 ? <Empty>Aún no hay datos suficientes. Hace falta al menos una semana de movimientos y alguna venta reciente.</Empty> : (
            <ul className="divide-y divide-line text-sm">
              {data.forecast.map((f) => (
                <li key={`${f.product_id}-${f.size}`} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0">
                  <div>
                    <ProductName product={f} />
                    <p className="ml-6 text-muted">Talla {f.size}: {f.stock === 1 ? 'queda' : 'quedan'} {number(f.stock)}</p>
                  </div>
                  <strong className={`shrink-0 font-semibold ${f.days_left <= 7 ? 'text-alert' : ''}`}>
                    {f.stock === 0 ? 'Agotado' : f.days_left === 0 ? 'Menos de 1 día' : `Unos ${plural(f.days_left, 'día', 'días')}`.replace('Unos 1 ', 'Cerca de 1 ')}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="grid gap-5">
          <Card title="Ventas por talla" note="Unidades vendidas y su porcentaje del total">
            {current.sold === 0 ? <Empty>No hay ventas en este período.</Empty> : (
              <Bars color={SOLD} rows={SIZES.map((s) => ({ key: s, label: <span className="font-medium">{s}</span>, value: data.sold_by_size[s], detail: `(${percent(data.sold_by_size[s], current.sold)})` }))} />
            )}
          </Card>
          <Card title="Sin ventas" note="Productos con stock que no se vendieron en el período">
            {idle.length === 0 ? <Empty>Todos los productos con stock tuvieron ventas.</Empty> : (
              <ul className="max-h-96 divide-y divide-line overflow-y-auto text-sm">
                {idle.map((p) => (
                  <li key={p.id} className="py-2.5 first:pt-0">
                    <ProductName product={p} />
                    <p className="ml-6 text-muted">
                      {plural(p.stock, 'unidad', 'unidades')}, {p.cost === null ? 'sin costo' : `${money(p.stock * p.cost)} al costo sin IVA`}. {p.last_sale ? `Última venta: ${showDate(p.last_sale)}` : 'Nunca se ha vendido'}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}

export default function Dashboard() {
  const [period, setPeriod] = useState(30)
  const [custom, setCustom] = useState<{ start: string; end: string } | null>(null)
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const { start, end } = custom ?? { start: daysAgo(period - 1), end: today() }
  const problem = !start || !end ? 'Elige ambas fechas.' : start > end ? 'La fecha «Desde» no puede ser posterior a «Hasta».' : ''

  useEffect(() => {
    if (problem) return
    let current = true // ignore a slow answer for a period no longer selected
    setLoading(true)
    setError('')
    api.dashboard(start, end).then(
      (result) => { if (current) { setData(result); setLoading(false) } },
      (e) => { if (current) { setError(errorText(e)); setLoading(false) } },
    )
    return () => { current = false }
  }, [start, end, problem])

  const option = (selected: boolean) =>
    `rounded px-4 py-1.5 text-sm font-medium ${selected ? 'bg-brand text-white ring-2 ring-gold' : 'hover:bg-sky/50'}`

  return (
    <>
      <h1 className="text-3xl text-brand-dark">Panel</h1>
      <p className="mt-1 mb-6 text-muted">Montos en pesos chilenos (CLP). La ganancia y el margen descuentan el 19% de IVA del precio de venta.</p>
      <div className="mb-6 flex flex-wrap items-end gap-4">
        <div role="group" aria-label="Período" className="flex flex-wrap gap-1 rounded-md border border-line bg-white p-1">
          {PERIODS.map((n) => (
            <button key={n} aria-pressed={!custom && period === n} className={option(!custom && period === n)} onClick={() => { setPeriod(n); setCustom(null) }}>{n} días</button>
          ))}
          <button aria-pressed={!!custom} className={option(!!custom)} onClick={() => setCustom({ start, end })}>Otras fechas</button>
        </div>
        {custom && (
          <div className="flex gap-3">
            <Field label="Desde"><input type="date" max={today()} className="input" value={custom.start} onChange={(e) => setCustom({ ...custom, start: e.target.value })} /></Field>
            <Field label="Hasta"><input type="date" max={today()} className="input" value={custom.end} onChange={(e) => setCustom({ ...custom, end: e.target.value })} /></Field>
          </div>
        )}
      </div>

      {(problem || error) && <Message>{problem || error}</Message>}
      {!data && !problem && !error && <p className="text-muted">Cargando panel…</p>}
      {data && !problem && !error && (
        <div aria-busy={loading} className={`transition-opacity ${loading ? 'opacity-50' : ''}`}>
          {data.products.length === 0 ? <p className="panel p-8 text-center text-muted">Aún no hay productos para mostrar.</p> : <Sections data={data} start={start} end={end} />}
        </div>
      )}
    </>
  )
}
