import { useEffect, useState } from 'react'
import type { Product } from './api'
import { Message, Swatch } from './ui'

const lowSizes = (product: Product) => product.sizes.filter((s) => s.low)

function asText(products: Product[]) {
  const date = new Date().toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const lines = products.map((p) => {
    const sizes = lowSizes(p).map((s) => `${s.size} (quedan ${s.quantity})`).join(', ')
    return `- ${p.name}, ${p.color}: ${sizes}`
  })
  return [`Lista de reposición (${date})`, '', ...lines].join('\n')
}

export default function RestockList({ products }: { products: Product[] }) {
  const [open, setOpen] = useState(false) // only matters on small screens
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const low = products.filter((p) => p.low_stock)

  useEffect(() => {
    if (status !== 'copied') return
    const timer = setTimeout(() => setStatus('idle'), 2500)
    return () => clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(asText(low))
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <aside aria-labelledby="restock-title" className="flex flex-col rounded-lg border border-t-4 border-line border-t-gold bg-white lg:sticky lg:top-6 lg:order-last lg:max-h-[calc(100dvh-3rem)]">
      <h2 id="restock-title" className="font-display text-xl text-brand-dark">
        <button aria-expanded={open} aria-controls="restock-content" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between p-4 text-left lg:hidden">
          Lista de reposición ({low.length})
          <svg viewBox="0 0 20 20" className={`size-5 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m5 7.5 5 5 5-5" /></svg>
        </button>
        <span className="hidden px-4 pt-4 lg:block">Lista de reposición ({low.length})</span>
      </h2>
      <div id="restock-content" className={`${open ? 'flex' : 'hidden'} min-h-0 flex-col gap-4 px-4 pb-4 lg:flex lg:pt-3`}>
        {low.length === 0 ? (
          <p className="text-sm text-muted">No hay tallas con poco stock.</p>
        ) : (
          <ul className="min-h-0 divide-y divide-line overflow-y-auto text-sm">
            {low.map((p) => (
              <li key={p.id} className="py-3 first:pt-0">
                <p className="flex items-start gap-2">
                  <span className="mt-0.5"><Swatch hex={p.color_hex} /></span>
                  <span className="min-w-0 wrap-anywhere"><strong className="font-semibold">{p.name}</strong>, {p.color}</span>
                </p>
                <ul className="mt-1 ml-6 tabular-nums">
                  {lowSizes(p).map((s) => (
                    <li key={s.size}><strong className="font-semibold">{s.size}:</strong> quedan {s.quantity}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {status === 'failed' && <Message>No se pudo copiar la lista. Revisa los permisos del navegador.</Message>}
        <button className="btn btn-primary w-full shrink-0" disabled={low.length === 0} onClick={copy}>
          <span aria-live="polite">{status === 'copied' ? 'Lista copiada' : 'Copiar lista'}</span>
        </button>
      </div>
    </aside>
  )
}
