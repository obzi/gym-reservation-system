import { describe, expect, it } from 'vitest'
import type { Reservation } from '../types'
import { findFirstFreeStart, formatDuration, getDayStatus, getOccupancy, getStartOptions } from './calendar'
import { DEFAULT_SETTINGS } from './settings'

const res = (user_id: string, start_time: string, end_time: string): Reservation => ({
  id: `${user_id}${start_time}`, user_id, date: '2026-12-24', start_time, end_time, created_at: '',
})

describe('getDayStatus', () => {
  const now = new Date(2026, 11, 23, 12)
  const status = (day: number, closed: [string, string | null][] = []) =>
    getDayStatus(new Date(2026, 11, day), `2026-12-${day}`, now, 3, new Map(closed))

  it('rozliší minulé, otevřené a zamčené dny', () => {
    expect(status(22).kind).toBe('past')
    expect(status(23).kind).toBe('open')
    expect(status(25).kind).toBe('open')
    expect(status(26)).toEqual({ kind: 'locked', opensOn: new Date(2026, 11, 24) })
  })

  it('zavřený den má přednost a nese důvod', () => {
    expect(status(24, [['2026-12-24', 'Vánoce']])).toEqual({ kind: 'closed', reason: 'Vánoce' })
    expect(status(30, [['2026-12-30', null]])).toEqual({ kind: 'closed', reason: null })
  })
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
    expect(findFirstFreeStart(day, 'me', settings, 10 * 60)).toBe(11 * 60 + 30)
  })

  it('vrátí null, když už je pozdě', () => {
    expect(findFirstFreeStart([], 'me', DEFAULT_SETTINGS, 22 * 60)).toBeNull()
  })
})

it('getOccupancy počítá podíl kapacity', () => {
  const settings = { ...DEFAULT_SETTINGS, max_overlap: 2, opening_hour: 10, closing_hour: 12 }
  expect(getOccupancy([res('a', '10:00', '12:00')], settings)).toBe(0.5)
})

it('formatDuration', () => {
  expect([15, 60, 90].map(formatDuration)).toEqual(['15 min', '1 h', '1 h 30 min'])
})
