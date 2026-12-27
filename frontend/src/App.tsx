import { Link, NavLink, Route, Routes } from 'react-router-dom'
import Catalog from './pages/Catalog'
import Movements from './pages/Movements'
import ProductForm from './pages/ProductForm'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 py-4 text-sm font-medium ${isActive ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`

export default function App() {
  return (
    <>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 px-4">
          <Link to="/" className="py-4 text-lg font-semibold">Inventario</Link>
          <nav className="flex gap-6">
            <NavLink to="/" end className={navClass}>Productos</NavLink>
            <NavLink to="/movements" className={navClass}>Movimientos del día</NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route path="/products/new" element={<ProductForm key="new" />} />
          <Route path="/products/:id" element={<ProductForm key="edit" />} />
          <Route path="/movements" element={<Movements />} />
          <Route path="*" element={<p>Página no encontrada. <Link to="/" className="underline">Volver a productos</Link></p>} />
        </Routes>
      </main>
    </>
  )
}
