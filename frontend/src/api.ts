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
  saveMovements: (data: { date: string; note: string; lines: MovementLine[] }) =>
    request<{ created: number }>('/movements', 'POST', data),
}

export const errorText = (error: unknown) =>
  error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
