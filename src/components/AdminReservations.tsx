import { useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { Trash2 } from 'lucide-react'
import { useNow } from '../hooks/useNow'
import { useReservations } from '../hooks/useReservations'
import { translateError } from '../lib/errors'
import { matchesSearch } from '../lib/search'
import { useToast } from '../lib/toast'
import type { Reservation } from '../types'
import { ConfirmSheet } from './ConfirmSheet'

const nameOf = (r: Reservation) => r.profile?.display_name || 'Uživatel'
const timeOf = (r: Reservation) => `${r.start_time.slice(0, 5)}–${r.end_time.slice(0, 5)}`

export function AdminReservations() {
  const now = useNow()
  const today = format(now, 'yyyy-MM-dd')
  const time = format(now, 'HH:mm')
  const { reservations, adminCancelReservation } = useReservations(today, format(addDays(now, 30), 'yyyy-MM-dd'))
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [cancelling, setCancelling] = useState<Reservation | null>(null)

  const todays = reservations.filter((r) => r.date === today)
  const inGym = todays.filter((r) => r.start_time.slice(0, 5) <= time && r.end_time.slice(0, 5) > time)
  const next = todays.find((r) => r.start_time.slice(0, 5) > time)
  const people = new Set(todays.map((r) => r.user_id)).size

  const found = reservations.filter((r) => matchesSearch(search, nameOf(r)))
  const days = [...new Set(found.map((r) => r.date))]

  const handleCancel = async (id: string) => {
    const { error } = await adminCancelReservation(id)
    if (error) toast(translateError(error.message), 'error')
    else toast('Rezervace zrušena')
    setCancelling(null)
  }

  return (
    <>
      <section className="rounded-2xl border border-theme-border bg-theme-surface p-4 mb-6">
        <h2 className="font-semibold mb-3">Dnes, {format(now, 'd. MMMM', { locale: cs })}</h2>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-theme-secondary">Přijde lidí</dt>
          <dd className="font-medium tabular-nums">{people}</dd>
          <dt className="text-theme-secondary">Teď cvičí</dt>
          <dd className="font-medium">{inGym.length > 0 ? inGym.map((r) => `${nameOf(r)} (do ${r.end_time.slice(0, 5)})`).join(', ') : 'Nikdo'}</dd>
          <dt className="text-theme-secondary">Další</dt>
          <dd className="font-medium">{next ? `${nameOf(next)}, ${timeOf(next)}` : 'Dnes už nikdo'}</dd>
        </dl>
      </section>

      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Hledat podle jména"
        aria-label="Hledat rezervace podle jména"
        className="field w-full mb-4"
      />
      {days.length === 0 && (
        <p className="rounded-2xl border border-theme-border bg-theme-surface p-4 text-sm text-theme-secondary">
          {search.trim() ? 'Nikdo takový nemá rezervaci' : 'Žádné rezervace'}
        </p>
      )}
      {days.map((date) => (
        <section key={date} className="mb-5">
          <h2 className="text-sm font-semibold text-theme-secondary mb-2 first-letter:uppercase">
            {format(parseISO(date), 'EEEE d. MMMM', { locale: cs })}
          </h2>
          <ul className="rounded-2xl border border-theme-border bg-theme-surface divide-y divide-theme-border">
            {found.filter((r) => r.date === date).map((r) => (
              <li key={r.id} className="flex items-center gap-3 pl-4 pr-2 py-1 text-sm">
                <span className="tabular-nums whitespace-nowrap text-theme-secondary">{timeOf(r)}</span>
                <span className="flex-1 min-w-0 truncate font-medium">{nameOf(r)}</span>
                <button
                  onClick={() => setCancelling(r)}
                  aria-label={`Zrušit rezervaci: ${nameOf(r)} ${timeOf(r)}`}
                  title="Zrušit rezervaci"
                  className="size-11 shrink-0 grid place-items-center rounded-full text-danger hover:bg-theme-hover"
                >
                  <Trash2 size={18} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {cancelling && (
        <ConfirmSheet title="Zrušit cizí rezervaci?" confirmLabel="Zrušit rezervaci" onConfirm={() => handleCancel(cancelling.id)} onClose={() => setCancelling(null)}>
          <p>
            <strong className="text-theme-text">{nameOf(cancelling)}</strong>, {cancelling.date.split('-').reverse().join('.')} {timeOf(cancelling)}.
            Zákazník dostane e-mail.
          </p>
        </ConfirmSheet>
      )}
    </>
  )
}
