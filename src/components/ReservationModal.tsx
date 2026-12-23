import { useState, useMemo } from 'react'
import { findConflict } from '../lib/availability'
import { getDurationOptions, addMinutesToTime, timeToMinutes } from '../lib/constants'
import type { Reservation } from '../types'
import type { GymSettings } from '../lib/settings'
import { X } from 'lucide-react'

interface Props {
  date: string
  startTime: string
  maxEndTime: string
  existingReservations: Reservation[]
  currentUserId: string | undefined
  onConfirm: (date: string, startTime: string, endTime: string) => void
  onClose: () => void
  settings: GymSettings
}

export function ReservationModal({ date, startTime, maxEndTime, existingReservations, currentUserId, onConfirm, onClose, settings }: Props) {
  const [submitting, setSubmitting] = useState(false)

  const durationOptions = useMemo(() => {
    const available = timeToMinutes(maxEndTime) - timeToMinutes(startTime)
    return getDurationOptions(settings.min_duration_minutes, settings.max_duration_minutes, settings.slot_minutes)
      .filter((d) => d <= available)
  }, [startTime, maxEndTime, settings])

  const [duration, setDuration] = useState<number | undefined>(durationOptions[0])
  const endTime = duration === undefined ? null : addMinutesToTime(startTime, duration)

  const conflict = endTime
    ? findConflict(existingReservations, currentUserId, startTime, endTime, settings.max_overlap)
    : null
  const problem =
    endTime === null ? 'Do zavření už se nevejde ani nejkratší rezervace'
    : conflict === 'full' ? `Některý slot v tomto rozsahu je plný (max ${settings.max_overlap} osob)`
    : conflict === 'own' ? 'V tomto čase už máš jinou rezervaci'
    : null

  const handleConfirm = async () => {
    if (endTime === null || problem) return
    setSubmitting(true)
    await onConfirm(date, startTime, endTime)
    setSubmitting(false)
  }

  const formatDate = (dateStr: string) => {
    const [y, m, d] = dateStr.split('-')
    return `${d}.${m}.${y}`
  }

  return (
    <div className="fixed inset-0 bg-[var(--modal-bg)] flex items-center justify-center z-50 p-4">
      <div className="bg-theme-surface rounded-lg p-6 max-w-sm w-full border border-theme-border">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-theme-text">Nová rezervace</h3>
          <button onClick={onClose} className="p-1 hover:bg-theme-hover rounded text-theme-secondary">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-3 mb-4">
          <div>
            <span className="text-sm text-theme-secondary">Datum:</span>
            <span className="ml-2 font-medium text-theme-text">{formatDate(date)}</span>
          </div>
          <div>
            <span className="text-sm text-theme-secondary">Začátek:</span>
            <span className="ml-2 font-medium text-theme-text">{startTime}</span>
          </div>
          <div>
            <label className="text-sm text-theme-secondary block mb-1">Délka:</label>
            <select
              value={duration}
              disabled={durationOptions.length === 0}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full border border-theme-border rounded px-3 py-2 bg-theme-surface text-theme-text"
            >
              {durationOptions.map((d) => (
                <option key={d} value={d}>
                  {d >= 60 ? `${Math.floor(d / 60)}h ${d % 60 ? `${d % 60}min` : ''}` : `${d} min`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <span className="text-sm text-theme-secondary">Konec:</span>
            <span className="ml-2 font-medium text-theme-text">{endTime ?? '–'}</span>
          </div>
        </div>

        {problem && (
          <div className="mb-3 p-2 bg-yellow-100 border border-yellow-300 text-yellow-800 text-sm rounded">
            {problem}
          </div>
        )}

        <div className="flex gap-3 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-theme-secondary hover:bg-theme-hover rounded">
            Zrušit
          </button>
          <button
            onClick={handleConfirm}
            disabled={submitting || problem !== null}
            className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? 'Ukládám...' : 'Potvrdit'}
          </button>
        </div>
      </div>
    </div>
  )
}
