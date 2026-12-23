import { useState } from 'react'
import { AuthCard, AuthError } from '../components/AuthCard'
import { appUrl } from '../lib/app-url'
import { MIN_PASSWORD_LENGTH } from '../lib/constants'
import { translateError } from '../lib/errors'

interface Props {
  onUpdatePassword: (password: string) => Promise<{ error: { message: string } | null }>
}

export function ResetPasswordPage({ onUpdatePassword }: Props) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Heslo musí mít alespoň ${MIN_PASSWORD_LENGTH} znaků`)
      return
    }
    if (password !== confirm) {
      setError('Hesla se neshodují')
      return
    }

    setLoading(true)
    const { error } = await onUpdatePassword(password)
    if (error) {
      setError(translateError(error.message))
    } else {
      setSuccess(true)
    }
    setLoading(false)
  }

  if (success) {
    return (
      <AuthCard title="Heslo změněno">
        <p className="text-theme-secondary mb-4">Vaše heslo bylo úspěšně změněno.</p>
        <a href={appUrl()} className="text-accent hover:underline">
          Pokračovat do aplikace
        </a>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Nové heslo">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm text-theme-secondary">
            Nové heslo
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

        <div>
          <label className="block text-sm text-theme-secondary">
            Potvrzení hesla
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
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
          {loading ? 'Ukládám...' : 'Nastavit heslo'}
        </button>
      </form>
    </AuthCard>
  )
}
