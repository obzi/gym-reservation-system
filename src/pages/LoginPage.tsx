import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthCard, AuthError } from '../components/AuthCard'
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
    <AuthCard title={resetMode ? 'Zapomenuté heslo' : 'Rezervace posilovny'}>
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
            <label className="block text-sm text-theme-secondary">
              Email
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="field w-full mt-1"
              />
            </label>
          </div>

          {!resetMode && (
            <div>
              <label className="block text-sm text-theme-secondary">
                Heslo
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="field w-full mt-1"
                />
              </label>
            </div>
          )}

          {error && (
            <AuthError>{error}</AuthError>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary w-full"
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

          <div className="text-center text-sm">
            <Link to="/instalace" className="text-accent hover:underline">Přidat aplikaci do telefonu</Link>
          </div>
        </form>
      )}
    </AuthCard>
  )
}
