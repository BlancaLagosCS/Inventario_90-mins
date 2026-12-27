import type { ReactNode } from 'react'
import type { Product } from './api'

export function AlertIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-5 shrink-0" fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d="M8.6 2.7a1.6 1.6 0 0 1 2.8 0l7 12.2a1.6 1.6 0 0 1-1.4 2.4H3a1.6 1.6 0 0 1-1.4-2.4l7-12.2ZM10 6.5a.9.9 0 0 0-.9.9v4a.9.9 0 1 0 1.8 0v-4a.9.9 0 0 0-.9-.9Zm0 8.8a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2Z" />
    </svg>
  )
}

export function LowStock({ product }: { product: Product }) {
  if (!product.low_stock) return null
  const sizes = product.sizes.filter((s) => s.low).map((s) => s.size).join(', ')
  return (
    <span className="inline-flex items-center gap-1.5 rounded bg-alert-soft px-2 py-1 text-sm font-medium text-alert">
      <AlertIcon /> Poco stock: {sizes}
    </span>
  )
}

export function Swatch({ hex }: { hex: string }) {
  return (
    <span className="inline-block size-4 shrink-0 rounded-full border border-black/20" style={{ background: hex }} aria-hidden="true" />
  )
}

export function Message({ kind = 'error', children }: { kind?: 'error' | 'success'; children: ReactNode }) {
  return (
    <p
      role={kind === 'error' ? 'alert' : 'status'}
      className={`rounded-md px-4 py-3 text-sm ${kind === 'error' ? 'bg-alert-soft text-alert' : 'bg-brand/10 text-brand-dark'}`}
    >
      {children}
    </p>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  )
}

/** Case- and accent-insensitive search over a product's visible text. */
export function matches(product: Product, query: string) {
  const clean = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const text = clean(`${product.name} ${product.color} ${product.category} ${product.description}`)
  return clean(query).split(/\s+/).every((word) => text.includes(word))
}
