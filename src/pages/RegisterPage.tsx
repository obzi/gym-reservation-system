import { useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { translateError } from '../lib/errors'

interface Props {
  onSignUp: (email: string, password: string, displayName: string, token: string) => Promise<{ error: { message: string } | null }>
}

export function RegisterPage({ onSignUp }: Props) {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') || ''

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  if (!token) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-theme-bg px-4">
        <div className="bg-theme-surface p-8 rounded-2xl border border-theme-border w-full max-w-sm text-center">
          <h1 className="text-xl font-bold mb-4 text-theme-text">Neplatný odkaz</h1>
          <p className="text-theme-secondary mb-4">Pozvánka vypršela, kontaktuj správce</p>
          <Link to="/" className="text-accent hover:underline">Přihlásit se</Link>
        </div>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    if (password.length < 6) {
      setError('Heslo musí mít alespoň 6 znaků')
      setLoading(false)
      return
    }

    const { error } = await onSignUp(email, password, displayName, token)
    if (error) {
      setError(translateError(error.message))
    } else {
      setSuccess(true)
    }
    setLoading(false)
  }

  if (success) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-theme-bg px-4">
        <div className="bg-theme-surface p-8 rounded-2xl border border-theme-border w-full max-w-sm text-center">
          <h1 className="text-xl font-bold mb-4 text-theme-text">Registrace úspěšná!</h1>
          <p className="text-theme-secondary mb-4">Účet byl vytvořen. Můžeš se přihlásit.</p>
          <button onClick={() => navigate('/')} className="text-accent hover:underline">
            Přihlásit se
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-theme-bg px-4">
      <div className="bg-theme-surface p-8 rounded-2xl border border-theme-border w-full max-w-sm">
        <h1 className="text-2xl font-bold text-center mb-6 text-theme-text">Registrace</h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-theme-secondary mb-1">Jméno</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="w-full border border-theme-border rounded px-3 py-2 bg-theme-surface-alt text-theme-text focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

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

          <div>
            <label className="block text-sm font-medium text-theme-secondary mb-1">Heslo</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="w-full border border-theme-border rounded px-3 py-2 bg-theme-surface-alt text-theme-text focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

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
            {loading ? 'Registruji...' : 'Zaregistrovat se'}
          </button>

          <div className="text-center text-sm">
            <Link to="/" className="text-accent hover:underline">
              Už mám účet
            </Link>
          </div>
        </form>
      </div>
    </div>
  )
}
