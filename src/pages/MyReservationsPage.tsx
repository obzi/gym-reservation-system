import { useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { Link } from 'react-router-dom'
import { CancelReservationSheet } from '../components/CancelReservationSheet'
import { useNow } from '../hooks/useNow'
import { useReservations } from '../hooks/useReservations'
import { formatDuration } from '../lib/calendar'
import { timeToMinutes } from '../lib/constants'
import type { GymSettings } from '../lib/settings'
import type { Reservation } from '../types'

const HISTORY_DAYS = 14

export function MyReservationsPage({ userId, settings }: { userId: string; settings: GymSettings }) {
  const now = useNow()
  const { reservations, cancelReservation } = useReservations(
    format(addDays(now, -HISTORY_DAYS), 'yyyy-MM-dd'),
    format(addDays(now, settings.max_advance_days), 'yyyy-MM-dd'),
  )
  const [cancelling, setCancelling] = useState<Reservation | null>(null)

  const mine = reservations.filter((r) => r.user_id === userId)
  const isUpcoming = (r: Reservation) => `${r.date} ${r.end_time.slice(0, 5)}` > format(now, 'yyyy-MM-dd HH:mm')
  const upcoming = mine.filter(isUpcoming)
  const past = mine.filter((r) => !isUpcoming(r)).reverse()

  const companions = (own: Reservation) => [...new Set(
    reservations
      .filter((r) => r.user_id !== userId && r.date === own.date && r.start_time < own.end_time && r.end_time > own.start_time)
      .map((r) => r.profile?.display_name || 'Uživatel'),
  )]

  const card = (r: Reservation, canCancel: boolean) => {
    const others = companions(r)
    return (
      <li key={r.id} className="rounded-2xl border border-theme-border bg-theme-surface p-4">
        <div className="text-sm text-theme-secondary first-letter:uppercase">{format(parseISO(r.date), 'EEEE d. MMMM', { locale: cs })}</div>
        <div className="text-xl font-bold tabular-nums">{r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)}</div>
        <div className="flex items-center justify-between gap-3 min-h-11">
          <span className="text-sm text-theme-secondary">
            {canCancel
              ? others.length > 0 ? `S tebou: ${others.join(', ')}` : 'Zatím tam nikdo další není'
              : formatDuration(timeToMinutes(r.end_time) - timeToMinutes(r.start_time))}
          </span>
          {canCancel && (
            <button onClick={() => setCancelling(r)} className="h-11 px-3 -mr-3 rounded-full text-sm font-semibold text-danger hover:bg-theme-hover">Zrušit</button>
          )}
        </div>
      </li>
    )
  }

  return (
    <main className="max-w-xl mx-auto p-4">
      <h1 className="text-xl font-bold mb-4">Moje rezervace</h1>
      <h2 className="text-sm font-semibold text-theme-secondary mb-2">Nadcházející</h2>
      {upcoming.length > 0 ? (
        <ul className="space-y-3">{upcoming.map((r) => card(r, true))}</ul>
      ) : (
        <div className="rounded-2xl border border-theme-border bg-theme-surface p-4 text-sm">
          Nemáš nic naplánováno. <Link to="/" className="font-semibold text-accent">Najít termín</Link>
        </div>
      )}
      {past.length > 0 && (
        <>
          <h2 className="text-sm font-semibold text-theme-secondary mt-6 mb-2">Posledních {HISTORY_DAYS} dní</h2>
          <ul className="space-y-3">{past.map((r) => card(r, false))}</ul>
        </>
      )}
      {cancelling && (
        <CancelReservationSheet reservation={cancelling} onCancel={cancelReservation} onClose={() => setCancelling(null)} />
      )}
    </main>
  )
}
