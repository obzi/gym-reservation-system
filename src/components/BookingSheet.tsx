import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { Minus, Plus } from 'lucide-react'
import { findConflict, type ClosedRange } from '../lib/availability'
import { closingMinutes, formatDuration, formatTime, getStartOptions } from '../lib/calendar'
import { getDurationOptions, timeToMinutes } from '../lib/constants'
import type { GymSettings } from '../lib/settings'
import type { Reservation } from '../types'
import { Sheet } from './Sheet'

const PREFERRED_DURATION = 60

interface Props {
  dateKey: string
  initialStart: number
  /** První minuta dne, která ještě neuplynula. */
  earliest: number
  dayReservations: Reservation[]
  closedRanges: ClosedRange[]
  userId: string
  settings: GymSettings
  initialDuration?: number
  /** Dny, mezi kterými jde přepínat. */
  dayOptions?: string[]
  onDayChange?: (dateKey: string) => void
  onConfirm: (startTime: string, endTime: string) => Promise<string | null>
  onClose: () => void
}

export function BookingSheet({ dateKey, initialStart, earliest, dayReservations, closedRanges, userId, settings, initialDuration = PREFERRED_DURATION, dayOptions = [], onDayChange, onConfirm, onClose }: Props) {
  const [start, setStart] = useState(initialStart)
  const [wantedDuration, setWantedDuration] = useState(initialDuration)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const starts = getStartOptions(settings, earliest)
  const previousStart = starts.findLast((s) => s < start)
  const nextStart = starts.find((s) => s > start)

  const durations = getDurationOptions(settings.min_duration_minutes, settings.max_duration_minutes, settings.slot_minutes)
    .map((minutes) => ({
      minutes,
      problem:
        start + minutes > closingMinutes(settings) ? 'closing' as const
        : findConflict(dayReservations, userId, formatTime(start), formatTime(start + minutes), settings.max_overlap, closedRanges),
    }))
  const available = durations.filter((d) => d.problem === null).map((d) => d.minutes)
  // Nejdelší volná délka, která nepřesáhne tu zvolenou.
  const duration = available.findLast((d) => d <= wantedDuration) ?? available[0]
  const firstProblem = durations.find((d) => d.problem !== null)?.problem

  const problemText = {
    own: 'v tu dobu už máš jinou rezervaci',
    full: `je plno (max ${settings.max_overlap} osob)`,
    closing: 'posilovna zavírá',
    closed: 'posilovna má v tu dobu zavřeno',
  }

  const end = duration === undefined ? null : start + duration
  const companions = end === null ? [] : [...new Set(
    dayReservations
      .filter((r) => r.user_id !== userId && timeToMinutes(r.start_time) < end && timeToMinutes(r.end_time) > start)
      .map((r) => r.profile?.display_name || 'Uživatel'),
  )]

  const changeStart = (value: number | undefined) => {
    if (value === undefined) return
    setStart(value)
    setError(null)
  }

  const submit = async () => {
    if (end === null) return
    setSubmitting(true)
    setError(await onConfirm(formatTime(start), formatTime(end)))
    setSubmitting(false)
  }

  const stepClass = 'size-12 grid place-items-center text-accent disabled:text-theme-border'

  return (
    <Sheet title={format(parseISO(dateKey), 'EEEE d. MMMM', { locale: cs })} onClose={onClose}>
      {dayOptions.length > 1 && (
        <>
          <div className="text-sm text-theme-secondary mb-1.5">Den</div>
          <div className="flex flex-wrap gap-2 mb-4">
            {dayOptions.map((option) => (
              <button
                key={option}
                onClick={() => onDayChange?.(option)}
                aria-pressed={option === dateKey}
                className={`min-h-11 px-4 rounded-xl border text-sm font-semibold tabular-nums ${option === dateKey ? 'bg-accent text-on-accent border-accent' : 'border-theme-border'}`}
              >
                {format(parseISO(option), 'EEEEEE d. M.', { locale: cs })}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="text-sm text-theme-secondary mb-1.5">Začátek</div>
      <div className="flex items-center justify-between rounded-xl border border-theme-border bg-theme-bg mb-4">
        <button onClick={() => changeStart(previousStart)} disabled={previousStart === undefined} aria-label="Dřív" className={stepClass}><Minus size={20} /></button>
        <span aria-live="polite" className="text-xl font-semibold tabular-nums">{formatTime(start)}</span>
        <button onClick={() => changeStart(nextStart)} disabled={nextStart === undefined} aria-label="Později" className={stepClass}><Plus size={20} /></button>
      </div>

      <div className="text-sm text-theme-secondary mb-1.5">Délka</div>
      <div className="grid grid-cols-4 gap-2 mb-2">
        {durations.map((d) => (
          <button
            key={d.minutes}
            onClick={() => { setWantedDuration(d.minutes); setError(null) }}
            disabled={d.problem !== null}
            aria-pressed={d.minutes === duration}
            className={`min-h-11 rounded-xl border text-sm font-semibold ${d.minutes === duration ? 'bg-accent text-on-accent border-accent' : 'border-theme-border disabled:font-normal disabled:text-theme-secondary disabled:line-through disabled:opacity-60'}`}
          >
            {formatDuration(d.minutes)}
          </button>
        ))}
      </div>
      {firstProblem && (
        <p className="text-sm text-theme-secondary mb-2">
          {available.length === 0 ? 'Tady rezervovat nejde: ' : 'Delší rezervace nejde: '}{problemText[firstProblem]}.
        </p>
      )}

      {end !== null && (
        <p className="text-sm text-theme-secondary mb-4">
          {companions.length > 0 ? <>Bude tam i <strong className="text-theme-text">{companions.join(', ')}</strong>.</> : 'Zatím tam nikdo není.'}
        </p>
      )}
      {error && <p role="alert" className="text-sm font-medium text-danger mb-3">{error}</p>}

      <button onClick={submit} disabled={submitting || end === null} className="btn btn-primary w-full">
        {submitting ? 'Ukládám…' : end === null ? 'Rezervovat' : `Rezervovat ${formatTime(start)}–${formatTime(end)}`}
      </button>
    </Sheet>
  )
}
