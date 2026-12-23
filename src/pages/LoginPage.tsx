import { useState } from 'react'
import { translateError } from '../lib/errors'

interface Props {
  onSignIn: (email: string, password: string) => Promise<{ error: { message: string } | null }>
  onResetPassword: (email: string) => Promise<{ error: { message: string } | null }>
}

export function LoginPage({ onSignIn, onResetPassword }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    if (resetMode) {
      const { error } = await onResetPassword(email)
      if (error) {
        setError(translateError(error.message))
      } else {
        setResetSent(true)
      }
    } else {
      const { error } = await onSignIn(email, password)
      if (error) {
        setError(translateError(error.message))
      }
    }
    setLoading(false)
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-theme-bg px-4">
      <div className="bg-theme-surface p-8 rounded-2xl border border-theme-border w-full max-w-sm">
        <h1 className="text-2xl font-bold text-center mb-6 text-theme-text">{resetMode ? 'Zapomenuté heslo' : 'Rezervace posilovny'}</h1>

        {resetSent ? (
          <div className="text-center">
            <p className="text-accent mb-4">Odkaz pro obnovu hesla byl odeslán na váš email.</p>
            <button
              onClick={() => { setResetMode(false); setResetSent(false) }}
              className="text-accent hover:underline text-sm"
            >
              Zpět na přihlášení
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-theme-secondary mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full border border-theme-border rounded px-3 py-2 bg-theme-surface-alt text-theme-text focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            {!resetMode && (
              <div>
                <label className="block text-sm font-medium text-theme-secondary mb-1">Heslo</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full border border-theme-border rounded px-3 py-2 bg-theme-surface-alt text-theme-text focus:outline-none focus:ring-2 focus:ring-accent"
                />
              </div>
            )}

            {error && (
              <div className="p-2 border border-danger text-danger text-sm rounded">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-accent text-on-accent py-2 rounded hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Načítám...' : resetMode ? 'Odeslat odkaz' : 'Přihlásit se'}
            </button>

            <div className="text-center text-sm">
              {resetMode ? (
                <button
                  type="button"
                  onClick={() => setResetMode(false)}
                  className="text-accent hover:underline"
                >
                  Zpět na přihlášení
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setResetMode(true)}
                  className="text-accent hover:underline"
                >
                  Zapomenuté heslo
                </button>
              )}
            </div>

            <div className="text-center text-sm text-theme-secondary">
              Nemáte účet? Požádejte správce o pozvánku.
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
