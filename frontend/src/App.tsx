import { useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { api, errorText, SESSION_ENDED } from './api'
import Login from './Login'
import Catalog from './pages/Catalog'
import Dashboard from './pages/Dashboard'
import Movements from './pages/Movements'
import ProductForm from './pages/ProductForm'
import { Message } from './ui'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `border-b-3 py-4 text-sm font-medium ${isActive ? 'border-gold text-white' : 'border-transparent text-sky hover:text-white'}`

export default function App() {
  // undefined: still checking; null: logged out
  const [user, setUser] = useState<string | null | undefined>(undefined)
  const [error, setError] = useState('')
  const location = useLocation()

  useEffect(() => {
    api.session().then((s) => setUser(s.username), (e) => setError(errorText(e)))
    const end = () => setUser(null)
    window.addEventListener(SESSION_ENDED, end)
    return () => window.removeEventListener(SESSION_ENDED, end)
  }, [])

  async function logout() {
    setError('')
    try {
      await api.logout()
      setUser(null)
    } catch (e) {
      setError(errorText(e))
    }
  }

  if (user === undefined) {
    return (
      <main className="mx-auto max-w-lg p-8">
        {error ? (
          <div className="space-y-4">
            <Message>{error}</Message>
            <button className="btn" onClick={() => window.location.reload()}>Reintentar</button>
          </div>
        ) : <p className="text-muted">Cargando…</p>}
      </main>
    )
  }

  if (user === null) {
    return (
      <Routes>
        <Route path="/login" element={<Login onLogin={setUser} />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location.pathname }} />} />
      </Routes>
    )
  }

  return (
    <>
      <header className="border-b-2 border-gold bg-brand-dark on-dark">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4">
          <Link to="/" className="py-3 font-display text-2xl text-white">Inventario</Link>
          <nav className="order-last flex w-full gap-6 sm:order-none sm:w-auto">
            <NavLink to="/" end className={navClass}>Productos</NavLink>
            <NavLink to="/movements" className={navClass}>Movimientos del día</NavLink>
            <NavLink to="/dashboard" className={navClass}>Panel</NavLink>
          </nav>
          <button onClick={logout} title={`Sesión de ${user}`} className="ml-auto py-3 text-sm font-medium text-sky hover:text-white">Cerrar sesión</button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        {error && <div className="mb-6"><Message>{error}</Message></div>}
        <Routes>
          <Route path="/login" element={<Navigate to={location.state?.from ?? '/'} replace />} />
          <Route path="/" element={<Catalog />} />
          <Route path="/products/new" element={<ProductForm key="new" />} />
          <Route path="/products/:id" element={<ProductForm key="edit" />} />
          <Route path="/movements" element={<Movements />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="*" element={<p>Página no encontrada. <Link to="/" className="underline">Volver a productos</Link></p>} />
        </Routes>
      </main>
    </>
  )
}
