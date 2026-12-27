export const SIZES = ['S', 'M', 'L', 'XL'] as const
export type Size = (typeof SIZES)[number]
export type MovementType = 'sold' | 'received' | 'discarded'

export interface ProductData {
  name: string
  description: string
  category: string
  color: string
  color_hex: string
  price: number
  cost: number | null
}

export interface Product extends ProductData {
  id: number
  sizes: { size: Size; quantity: number; low: boolean }[]
  total: number
  low_stock: boolean
}

export interface MovementLine {
  product_id: number
  size: Size
  type: MovementType
  quantity: number
}

export interface Movement extends Omit<MovementLine, 'type'> {
  id: number
  type: MovementType | 'initial'
  product_name: string
  color: string
  date: string
  note: string
}

/** Income includes IVA; the rest does not. Profit and costs cover only units with a known cost. */
interface SalesFigures {
  sold: number
  income: number
  profit: number | null
  net_income: number
  discarded: number
  discarded_cost: number | null
}

/** The counts are products left out because their cost is unknown. */
export interface PeriodTotals extends SalesFigures {
  sold_without_cost: number
  discarded_without_cost: number
}

export interface ProductStats extends SalesFigures {
  id: number
  name: string
  color: string
  color_hex: string
  active: boolean
  price: number
  cost: number | null
  stock: number
  last_sale: string | null
}

export interface DashboardData {
  current: PeriodTotals
  previous: PeriodTotals | null
  stock_units: number
  stock_value: number
  stock_cost: number | null
  stock_without_cost: number
  products: ProductStats[]
  sold_by_size: Record<Size, number>
  forecast: { product_id: number; name: string; color: string; color_hex: string; size: Size; stock: number; sold: number; days_left: number }[]
}

export interface Day {
  date: string
  sold: number
  received: number
  discarded: number
  stock: number
}

/** Fired when the server says the session is no longer valid. */
export const SESSION_ENDED = 'session-ended'

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('No se pudo conectar con el servidor.')
  }
  if (!response.ok) {
    if (response.status === 401 && path !== '/login') window.dispatchEvent(new Event(SESSION_ENDED))
    const detail = (await response.json().catch(() => null))?.detail
    if (typeof detail === 'string') throw new Error(detail)
    throw new Error(
      response.status === 422
        ? 'Hay datos no válidos. Revisa el formulario.'
        : 'El servidor no respondió correctamente. Comprueba que el backend esté en marcha.',
    )
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

export const api = {
  session: () => request<{ username: string | null }>('/session'),
  login: (username: string, password: string) =>
    request<{ username: string | null }>('/login', 'POST', { username, password }),
  logout: () => request<void>('/logout', 'POST'),
  products: () => request<Product[]>('/products'),
  product: (id: string) => request<Product>(`/products/${id}`),
  createProduct: (data: ProductData & { initial_stock: Record<string, number> }) =>
    request<Product>('/products', 'POST', data),
  updateProduct: (id: string, data: ProductData) => request<Product>(`/products/${id}`, 'PUT', data),
  deleteProduct: (id: number) => request<void>(`/products/${id}`, 'DELETE'),
  movements: (start: string, end: string) => request<Movement[]>(`/movements?start=${start}&end=${end}`),
  dashboard: (start: string, end: string) => request<DashboardData>(`/dashboard?start=${start}&end=${end}`),
  daily: (start: string, end: string, productId: string) =>
    request<Day[]>(`/dashboard/daily?start=${start}&end=${end}${productId && `&product_id=${productId}`}`),
  saveMovements: (data: { date: string; note: string; lines: MovementLine[] }) =>
    request<{ created: number }>('/movements', 'POST', data),
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
