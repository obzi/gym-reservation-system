import { useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { Link } from 'react-router-dom'
import { BookingSheet } from '../components/BookingSheet'
import { CancelReservationSheet } from '../components/CancelReservationSheet'
import { useClosures } from '../hooks/useClosures'
import { useNow } from '../hooks/useNow'
import { useReservations } from '../hooks/useReservations'
import { formatDuration, getClosedRanges, getDayStatus, isBookable } from '../lib/calendar'
import { timeToMinutes } from '../lib/constants'
import { translateError } from '../lib/errors'
import type { GymSettings } from '../lib/settings'
import { useToast } from '../lib/toast'
import type { Reservation } from '../types'

const HISTORY_DAYS = 14

export function MyReservationsPage({ userId, settings }: { userId: string; settings: GymSettings }) {
  const now = useNow()
  const toast = useToast()
  const today = format(now, 'yyyy-MM-dd')
  const { closures } = useClosures(today)
  const { reservations, createReservation, cancelReservation } = useReservations(
    format(addDays(now, -HISTORY_DAYS), 'yyyy-MM-dd'),
    format(addDays(now, settings.max_advance_days), 'yyyy-MM-dd'),
  )
  const [cancelling, setCancelling] = useState<Reservation | null>(null)

  const [repeating, setRepeating] = useState<{ start: number; duration: number; dateKey: string; days: string[] } | null>(null)

  const reservationsOn = (dateKey: string) => reservations.filter((r) => r.date === dateKey)
  const earliestOn = (dateKey: string) => dateKey === today ? now.getHours() * 60 + now.getMinutes() + 1 : 0

  const repeat = (r: Reservation) => {
    const start = timeToMinutes(r.start_time)
    const duration = timeToMinutes(r.end_time) - start
    const days = Array.from({ length: settings.max_advance_days }, (_, i) => addDays(now, i))
      .map((day) => ({ day, dateKey: format(day, 'yyyy-MM-dd') }))
      .filter(({ day, dateKey }) =>
        getDayStatus(day, dateKey, now, settings.max_advance_days, closures).kind === 'open'
        && isBookable(start, duration, reservationsOn(dateKey), userId, settings, earliestOn(dateKey), getClosedRanges(dateKey, closures)))
      .map(({ dateKey }) => dateKey)
    if (days.length === 0) return toast('Stejný čas teď na žádný den volný není')
    setRepeating({ start, duration, dateKey: days[0], days })
  }

  const confirmRepeat = async (startTime: string, endTime: string) => {
    const { error } = await createReservation(repeating!.dateKey, startTime, endTime)
    if (error) return translateError(error.message)
    toast(`Rezervováno: ${format(parseISO(repeating!.dateKey), 'EEEEEE d. M.', { locale: cs })} ${startTime}–${endTime}`)
    setRepeating(null)
    return null
  }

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
          {canCancel ? (
            <button onClick={() => setCancelling(r)} className="h-11 px-3 -mr-3 rounded-full text-sm font-semibold text-danger hover:bg-theme-hover">Zrušit</button>
          ) : (
            <button onClick={() => repeat(r)} className="h-11 px-3 -mr-3 rounded-full text-sm font-semibold text-accent hover:bg-theme-hover">Rezervovat znovu</button>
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
      {repeating && (
        <BookingSheet
          key={repeating.dateKey}
          dateKey={repeating.dateKey}
          initialStart={repeating.start}
          initialDuration={repeating.duration}
          dayOptions={repeating.days}
          onDayChange={(dateKey) => setRepeating({ ...repeating, dateKey })}
          earliest={earliestOn(repeating.dateKey)}
          dayReservations={reservationsOn(repeating.dateKey)}
          closedRanges={getClosedRanges(repeating.dateKey, closures)}
          userId={userId}
          settings={settings}
          onConfirm={confirmRepeat}
          onClose={() => setRepeating(null)}
        />
      )}
      {cancelling && (
        <CancelReservationSheet reservation={cancelling} onCancel={cancelReservation} onClose={() => setCancelling(null)} />
      )}
    </main>
  )
}
