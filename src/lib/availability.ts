import type { Reservation } from '../types'
import { timeToMinutes } from './constants'

type Interval = Pick<Reservation, 'user_id' | 'start_time' | 'end_time'>

/** Zjistí, proč termín nejde rezervovat. Stejná pravidla hlídá i create_reservation v databázi. */
export function findConflict(
  dayReservations: Interval[],
  userId: string | undefined,
  startTime: string,
  endTime: string,
  maxOverlap: number,
): 'own' | 'full' | null {
  const start = timeToMinutes(startTime)
  const end = timeToMinutes(endTime)
  const overlapping = dayReservations
    .map((r) => ({ userId: r.user_id, start: timeToMinutes(r.start_time), end: timeToMinutes(r.end_time) }))
    .filter((r) => r.start < end && r.end > start)

  if (overlapping.some((r) => r.userId === userId)) return 'own'

  // Obsazenost roste jen na začátcích rezervací, stačí tedy ověřit je.
  const points = [start, ...overlapping.map((r) => r.start).filter((s) => s > start)]
  const isFull = points.some((p) => overlapping.filter((r) => r.start <= p && r.end > p).length >= maxOverlap)
  return isFull ? 'full' : null
}
