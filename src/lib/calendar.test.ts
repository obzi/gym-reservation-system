import { describe, expect, it } from 'vitest'
import type { Reservation } from '../types'
import { type Closure, findFirstFreeStart, getClosedRanges, formatDuration, getDayStatus, getOccupancy, getStartOptions, isBookable } from './calendar'
import { DEFAULT_SETTINGS } from './settings'

const res = (user_id: string, start_time: string, end_time: string): Reservation => ({
  id: `${user_id}${start_time}`, user_id, date: '2026-12-24', start_time, end_time, created_at: '',
})

const closure = (date: string, reason: string | null, startTime: string | null = null, endTime: string | null = null): Closure =>
  ({ id: null, date, reason, startTime, endTime })

describe('getDayStatus', () => {
  const now = new Date(2026, 11, 23, 12)
  const status = (day: number, closed: Closure[] = []) =>
    getDayStatus(new Date(2026, 11, day), `2026-12-${day}`, now, 3, closed)

  it('rozliší minulé, otevřené a zamčené dny', () => {
    expect(status(22).kind).toBe('past')
    expect(status(23).kind).toBe('open')
    expect(status(25).kind).toBe('open')
    expect(status(26)).toEqual({ kind: 'locked', opensOn: new Date(2026, 11, 24) })
  })

  it('zavřený den má přednost a nese důvod', () => {
    expect(status(24, [closure('2026-12-24', 'Vánoce')])).toEqual({ kind: 'closed', reason: 'Vánoce' })
    expect(status(30, [closure('2026-12-30', null)])).toEqual({ kind: 'closed', reason: null })
  })
})

it('zavření na část dne nechá den otevřený a vrátí zavřený úsek', () => {
  const closures = [closure('2026-12-24', 'Úklid', '12:00', '14:00'), closure('2026-12-25', null)]
  expect(getDayStatus(new Date(2026, 11, 24), '2026-12-24', new Date(2026, 11, 23), 3, closures).kind).toBe('open')
  expect(getClosedRanges('2026-12-24', closures)).toEqual([{ start: 720, end: 840, reason: 'Úklid' }])
  expect(getClosedRanges('2026-12-25', closures)).toEqual([])
})

describe('volné začátky', () => {
  it('nenabídne začátek, po kterém se rezervace nevejde do zavření', () => {
    const options = getStartOptions({ ...DEFAULT_SETTINGS, min_duration_minutes: 60 }, 0)
    expect(options[0]).toBe(7 * 60)
    expect(options.at(-1)).toBe(21 * 60)
  })

  it('přeskočí plné sloty i vlastní rezervaci', () => {
    const settings = { ...DEFAULT_SETTINGS, max_overlap: 1 }
    const day = [res('a', '10:00:00', '11:00:00'), res('me', '11:00:00', '11:30:00')]
    expect(findFirstFreeStart(day, 'me', settings, 10 * 60, [])).toBe(11 * 60 + 30)
    expect(findFirstFreeStart(day, 'me', settings, 10 * 60, [{ start: 690, end: 780, reason: null }])).toBe(13 * 60)
  })

  it('vrátí null, když už je pozdě', () => {
    expect(findFirstFreeStart([], 'me', DEFAULT_SETTINGS, 22 * 60, [])).toBeNull()
  })
})

it('getOccupancy počítá podíl kapacity', () => {
  const settings = { ...DEFAULT_SETTINGS, max_overlap: 2, opening_hour: 10, closing_hour: 12 }
  expect(getOccupancy([res('a', '10:00', '12:00')], settings)).toBe(0.5)
})

it('formatDuration', () => {
  expect([15, 60, 90].map(formatDuration)).toEqual(['15 min', '1 h', '1 h 30 min'])
})

describe('isBookable', () => {
  const check = (start: number, duration: number, earliest = 0, closed: Parameters<typeof isBookable>[6] = []) =>
    isBookable(start, duration, [], 'me', DEFAULT_SETTINGS, earliest, closed)

  it('pustí jen čas, který jde opravdu rezervovat', () => {
    expect(check(17 * 60, 60)).toBe(true)
    expect(check(17 * 60, 60, 17 * 60 + 1)).toBe(false) // už uplynul
    expect(check(21 * 60 + 30, 60)).toBe(false) // po zavření
    expect(check(17 * 60 + 5, 60)).toBe(false) // mimo sloty
    expect(check(17 * 60, 180)).toBe(false) // delší než maximum
    expect(check(17 * 60, 60, 0, [{ start: 17 * 60 + 30, end: 18 * 60, reason: null }])).toBe(false)
  })
})
