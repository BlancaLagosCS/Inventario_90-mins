import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, errorText, SIZES, type Product } from '../api'
import { Field, Message } from '../ui'

export default function ProductForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [product, setProduct] = useState<Product | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (id) api.product(id).then(setProduct, (e) => setError(errorText(e)))
  }, [id])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (name: string) => String(form.get(name) ?? '').trim()
    const data = {
      name: value('name'),
      description: value('description'),
      category: value('category'),
      color: value('color'),
      color_hex: value('color_hex'),
      price: Number(value('price')),
    }
    setSaving(true)
    setError('')
    try {
      if (id) await api.updateProduct(id, data)
      else {
        const initial_stock = Object.fromEntries(SIZES.map((s) => [s, Number(value(`stock_${s}`))]))
        await api.createProduct({ ...data, initial_stock })
      }
      navigate('/')
    } catch (e) {
      setError(errorText(e))
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-3xl text-brand-dark">{id ? 'Editar producto' : 'Nuevo producto'}</h1>
      {error && <div className="mb-6"><Message>{error}</Message></div>}
      {id && !product && !error && <p className="text-muted">Cargando producto…</p>}
      {(!id || product) && (
        <form onSubmit={submit} className="panel space-y-5 p-6">
          <Field label="Nombre"><input name="name" required maxLength={120} pattern=".*\S.*" className="input" defaultValue={product?.name} /></Field>
          <Field label="Descripción"><textarea name="description" rows={3} maxLength={1000} className="input" defaultValue={product?.description} /></Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Categoría">
              <input name="category" required maxLength={60} pattern=".*\S.*" list="categories" className="input" defaultValue={product?.category} />
            </Field>
            <datalist id="categories">
              {['Abrigos', 'Accesorios', 'Camisas', 'Faldas', 'Pantalones', 'Poleras', 'Vestidos'].map((c) => <option key={c} value={c} />)}
            </datalist>
            <Field label="Precio"><input name="price" type="number" min="0" max="1000000000" step="0.01" required className="input" defaultValue={product?.price} /></Field>
            <Field label="Nombre del color"><input name="color" required maxLength={60} pattern=".*\S.*" className="input" defaultValue={product?.color} /></Field>
            <Field label="Muestra del color"><input name="color_hex" type="color" className="input h-10 p-1" defaultValue={product?.color_hex ?? '#6b3fa0'} /></Field>
          </div>
          {id ? (
            <p className="text-sm text-muted">
              Las unidades se modifican en <Link to="/movements" className="text-brand underline">Movimientos del día</Link>.
            </p>
          ) : (
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Unidades iniciales por talla</legend>
              <div className="grid grid-cols-4 gap-3">
                {SIZES.map((s) => (
                  <Field key={s} label={s}><input name={`stock_${s}`} type="number" min="0" max="1000000" step="1" required className="input" defaultValue={0} /></Field>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex justify-end gap-3">
            <Link to="/" className="btn">Cancelar</Link>
            <button className="btn btn-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</button>
          </div>
        </form>
      )}
    </div>
  )
}
