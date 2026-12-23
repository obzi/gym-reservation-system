import { useState, type FormEvent } from 'react'
import { Download, LogOut } from 'lucide-react'
import { useTheme, type Theme } from '../hooks/useTheme'
import { isInstalled, isIos, useInstallPrompt } from '../lib/install'
import { translateError } from '../lib/errors'
import { useToast } from '../lib/toast'
import type { Profile } from '../types'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Podle systému' },
  { value: 'light', label: 'Světlý' },
  { value: 'dark', label: 'Tmavý' },
]

interface Props {
  profile: Profile
  email: string
  onUpdateName: (name: string) => Promise<{ error: { message: string } | null }>
  onSignOut: () => void
}

export function ProfilePage({ profile, email, onUpdateName, onSignOut }: Props) {
  const toast = useToast()
  const install = useInstallPrompt()
  const { theme, setTheme } = useTheme()
  const [name, setName] = useState(profile.display_name)
  const [saving, setSaving] = useState(false)
  const trimmed = name.trim()

  const saveName = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const { error } = await onUpdateName(trimmed)
    setSaving(false)
    if (error) toast(translateError(error.message), 'error')
    else toast('Jméno uloženo')
  }

  return (
    <main className="max-w-xl mx-auto p-4 space-y-6">
      <h1 className="text-xl font-bold">Profil</h1>

      <form onSubmit={saveName}>
        <label htmlFor="name" className="block text-sm text-theme-secondary mb-1.5">Jméno, které uvidí ostatní</label>
        <div className="flex gap-2">
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="field flex-1 min-w-0" />
          <button disabled={saving || !trimmed || trimmed === profile.display_name} className="btn btn-primary">Uložit</button>
        </div>
        <p className="text-sm text-theme-secondary mt-1.5">{email}</p>
      </form>

      <fieldset>
        <legend className="text-sm text-theme-secondary mb-1.5">Vzhled</legend>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map(({ value, label }) => (
            <button
              key={value}
              onClick={() => setTheme(value)}
              aria-pressed={theme === value}
              className={`min-h-11 rounded-xl border text-sm font-semibold ${theme === value ? 'bg-accent text-on-accent border-accent' : 'bg-theme-surface border-theme-border'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {install ? (
        <button onClick={install} className="btn btn-quiet w-full"><Download size={18} /> Přidat na plochu</button>
      ) : isIos() && !isInstalled() && (
        <p className="text-sm text-theme-secondary">
          <strong className="text-theme-text">Aplikace na ploše:</strong> v prohlížeči klepni na Sdílet a vyber Přidat na plochu.
        </p>
      )}

      <button onClick={onSignOut} className="btn btn-quiet w-full"><LogOut size={18} /> Odhlásit se</button>
    </main>
  )
}
