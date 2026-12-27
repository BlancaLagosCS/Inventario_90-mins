import { useState, type FormEvent } from 'react'
import { api, errorText } from './api'
import { Field, Message } from './ui'

export default function Login({ onLogin }: { onLogin: (username: string) => void }) {
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSending(true)
    setError('')
    try {
      const { username } = await api.login(String(form.get('username')), String(form.get('password')))
      onLogin(username!)
    } catch (e) {
      setError(errorText(e))
      setSending(false)
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand-dark px-4 py-10">
      <form onSubmit={submit} className="w-full max-w-sm space-y-5 rounded-lg border-t-4 border-gold bg-white p-8 shadow-xl">
        <div>
          <h1 className="text-3xl text-brand-dark">Inventario</h1>
          <p className="mt-1 text-sm text-muted">Inicia sesión para administrar la tienda.</p>
        </div>
        {error && <Message>{error}</Message>}
        <Field label="Nombre de usuario"><input name="username" required maxLength={60} autoComplete="username" autoCapitalize="none" autoFocus className="input" /></Field>
        <Field label="Clave"><input name="password" type="password" required maxLength={200} autoComplete="current-password" className="input" /></Field>
        <button className="btn btn-primary w-full" disabled={sending}>{sending ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  )
}
