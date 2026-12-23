import { addDays, differenceInCalendarDays } from 'date-fns'
import type { Reservation } from '../types'
import { findConflict, type ClosedRange } from './availability'
import { addMinutesToTime, generateTimeSlots, getDurationOptions, timeToMinutes } from './constants'
import type { GymSettings } from './settings'

/** Zavření jednoho dne. Bez časů platí pro celý den. */
export interface Closure {
  id: string | null
  date: string // yyyy-MM-dd
  startTime: string | null // HH:MM
  endTime: string | null
  reason: string | null
}

export type DayStatus =
  | { kind: 'open' }
  | { kind: 'past' }
  | { kind: 'closed'; reason: string | null }
  | { kind: 'locked'; opensOn: Date }

export function getDayStatus(day: Date, dateKey: string, now: Date, maxAdvanceDays: number, closures: Closure[]): DayStatus {
  const wholeDay = closures.find((c) => c.date === dateKey && c.startTime === null)
  if (wholeDay) return { kind: 'closed', reason: wholeDay.reason }
  const daysAhead = differenceInCalendarDays(day, now)
  if (daysAhead < 0) return { kind: 'past' }
  if (daysAhead >= maxAdvanceDays) return { kind: 'locked', opensOn: addDays(day, 1 - maxAdvanceDays) }
  return { kind: 'open' }
}

/** Zavřené části dne. Den zavřený celý řeší getDayStatus. */
export function getClosedRanges(dateKey: string, closures: Closure[]): ClosedRange[] {
  return closures.flatMap((c) =>
    c.date === dateKey && c.startTime !== null && c.endTime !== null
      ? [{ start: timeToMinutes(c.startTime), end: timeToMinutes(c.endTime), reason: c.reason }]
      : [])
}

export const openingMinutes = (s: GymSettings) => s.opening_hour * 60 + s.opening_minute
export const closingMinutes = (s: GymSettings) => s.closing_hour * 60 + s.closing_minute

export const formatTime = (minutes: number) => addMinutesToTime('00:00', minutes)

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Všechny začátky, na které se vejde alespoň nejkratší rezervace. */
export function getStartOptions(settings: GymSettings, earliest: number): number[] {
  const shortest = getDurationOptions(settings.min_duration_minutes, settings.max_duration_minutes, settings.slot_minutes)[0]
  if (shortest === undefined) return []
  return generateTimeSlots(
    settings.opening_hour, settings.opening_minute, settings.closing_hour, settings.closing_minute, settings.slot_minutes,
  )
    .map(timeToMinutes)
    .filter((start) => start >= earliest && start + shortest <= closingMinutes(settings))
}

/** První začátek, na který jde vytvořit nejkratší rezervaci, nebo null. */
export function findFirstFreeStart(
  dayReservations: Reservation[], userId: string, settings: GymSettings, earliest: number, closedRanges: ClosedRange[],
): number | null {
  const shortest = getDurationOptions(settings.min_duration_minutes, settings.max_duration_minutes, settings.slot_minutes)[0]
  return getStartOptions(settings, earliest).find(
    (start) => findConflict(dayReservations, userId, formatTime(start), formatTime(start + shortest), settings.max_overlap, closedRanges) === null,
  ) ?? null
}

/** Podíl obsazené kapacity dne, 0 až 1. */
export function getOccupancy(dayReservations: Reservation[], settings: GymSettings): number {
  const booked = dayReservations.reduce((sum, r) => sum + timeToMinutes(r.end_time) - timeToMinutes(r.start_time), 0)
  const capacity = (closingMinutes(settings) - openingMinutes(settings)) * settings.max_overlap
  return capacity > 0 ? Math.min(1, booked / capacity) : 0
}

/** Vejde se rezervace přesně v tomto čase? */
export function isBookable(
  start: number, duration: number,
  dayReservations: Reservation[], userId: string, settings: GymSettings, earliest: number, closedRanges: ClosedRange[],
): boolean {
  return getStartOptions(settings, earliest).includes(start)
    && getDurationOptions(settings.min_duration_minutes, settings.max_duration_minutes, settings.slot_minutes).includes(duration)
    && start + duration <= closingMinutes(settings)
    && findConflict(dayReservations, userId, formatTime(start), formatTime(start + duration), settings.max_overlap, closedRanges) === null
}
