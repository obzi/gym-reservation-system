import { useState } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { AuthCard, AuthError } from '../components/AuthCard'
import { MIN_PASSWORD_LENGTH } from '../lib/constants'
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
      <AuthCard title="Neplatný odkaz">
        <p className="text-theme-secondary mb-4">Pozvánka vypršela, kontaktuj správce</p>
        <Link to="/" className="text-accent hover:underline">Přihlásit se</Link>
      </AuthCard>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Heslo musí mít alespoň ${MIN_PASSWORD_LENGTH} znaků`)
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
      <AuthCard title="Registrace úspěšná!">
        <p className="text-theme-secondary mb-4">Účet byl vytvořen. Můžeš se přihlásit.</p>
        <button onClick={() => navigate('/')} className="text-accent hover:underline">
          Přihlásit se
        </button>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Registrace">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm text-theme-secondary">
            Jméno
            <input
              type="text"
              autoComplete="name"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="field w-full mt-1"
            />
          </label>
        </div>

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

        <div>
          <label className="block text-sm text-theme-secondary">
            Heslo
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={MIN_PASSWORD_LENGTH}
              className="field w-full mt-1"
            />
          </label>
        </div>

        {error && (
          <AuthError>{error}</AuthError>
        )}

        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary w-full"
        >
          {loading ? 'Registruji...' : 'Zaregistrovat se'}
        </button>

        <div className="text-center text-sm">
          <Link to="/" className="text-accent hover:underline">
            Už mám účet
          </Link>
        </div>
      </form>
    </AuthCard>
  )
}
