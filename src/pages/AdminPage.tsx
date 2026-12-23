import { useState } from 'react'
import { AdminClosures } from '../components/AdminClosures'
import { AdminInvites } from '../components/AdminInvites'
import { AdminReservations } from '../components/AdminReservations'
import { AdminSettings } from '../components/AdminSettings'
import { AdminUsers } from '../components/AdminUsers'
import type { GymSettings } from '../lib/settings'

const TABS = [
  { key: 'reservations', label: 'Rezervace' },
  { key: 'closures', label: 'Zavřené dny' },
  { key: 'users', label: 'Uživatelé' },
  { key: 'invites', label: 'Pozvánky' },
  { key: 'settings', label: 'Nastavení' },
] as const

interface Props {
  userId: string
  settings: GymSettings
  onUpdateSettings: (updates: Partial<GymSettings>) => Promise<{ error: { message: string } | null }>
}

export function AdminPage({ userId, settings, onUpdateSettings }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('reservations')

  return (
    <main className="max-w-4xl mx-auto p-4">
      <h1 className="text-xl font-bold mb-4">Správa</h1>
      <div className="flex gap-2 mb-6 overflow-x-auto -mx-4 px-4 pb-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={`px-4 min-h-11 rounded-full text-sm font-medium whitespace-nowrap shrink-0 ${tab === t.key ? 'bg-accent text-on-accent' : 'bg-theme-surface text-theme-secondary hover:bg-theme-hover border border-theme-border'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'reservations' && <AdminReservations />}
      {tab === 'closures' && <AdminClosures settings={settings} />}
      {tab === 'users' && <AdminUsers userId={userId} />}
      {tab === 'invites' && <AdminInvites />}
      {tab === 'settings' && <AdminSettings settings={settings} onUpdateSettings={onUpdateSettings} />}
    </main>
  )
}
