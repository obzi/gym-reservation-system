import { describe, expect, it } from 'vitest'
import { findConflict } from './availability'
import { addMinutesToTime, generateTimeSlots, getDurationOptions } from './constants'
import { matchesSearch } from './search'
import { DEFAULT_SETTINGS, validateSettings } from './settings'

describe('časové sloty', () => {
  it('pokryjí otevírací dobu včetně minut', () => {
    const slots = generateTimeSlots(7, 30, 9, 0, 30)
    expect(slots).toEqual(['07:30', '08:00', '08:30'])
  })

  it('neplatná délka slotu nezpůsobí nekonečnou smyčku', () => {
    expect(generateTimeSlots(7, 0, 22, 0, 0)).toEqual([])
    expect(getDurationOptions(15, 120, 0)).toEqual([])
  })

  it('délky jsou násobky slotu, i když minimum není', () => {
    expect(getDurationOptions(20, 60, 15)).toEqual([30, 45, 60])
    expect(getDurationOptions(15, 60, 15)).toEqual([15, 30, 45, 60])
  })

  it('konec o půlnoci je 24:00', () => {
    expect(addMinutesToTime('23:30', 30)).toBe('24:00')
  })
})

describe('findConflict', () => {
  const r = (user_id: string, start_time: string, end_time: string) => ({ user_id, start_time, end_time })

  it('volný termín a navazující rezervace projdou', () => {
    expect(findConflict([], 'me', '10:00', '11:00', 1)).toBeNull()
    expect(findConflict([r('me', '09:00:00', '10:00:00')], 'me', '10:00', '11:00', 1)).toBeNull()
  })

  it('pozná plný slot uprostřed rozsahu', () => {
    const day = [r('a', '10:30', '11:00'), r('b', '10:45', '11:30')]
    expect(findConflict(day, 'me', '10:00', '11:00', 2)).toBe('full')
    expect(findConflict(day, 'me', '10:00', '10:45', 2)).toBeNull()
  })

  it('lidé, kteří se vystřídají, se nesčítají', () => {
    expect(findConflict([r('a', '10:00', '10:30'), r('b', '10:30', '11:00')], 'me', '10:00', '11:00', 2)).toBeNull()
  })

  it('pozná zavřený čas, dotyk na hraně nevadí', () => {
    const closed = [{ start: 720, end: 840, reason: null }]
    expect(findConflict([], 'me', '11:30', '12:15', 3, closed)).toBe('closed')
    expect(findConflict([], 'me', '11:00', '12:00', 3, closed)).toBeNull()
    expect(findConflict([], 'me', '14:00', '15:00', 3, closed)).toBeNull()
  })

  it('pozná překryv s vlastní rezervací', () => {
    expect(findConflict([r('me', '10:30', '11:30')], 'me', '10:00', '11:00', 3)).toBe('own')
  })
})

describe('validateSettings', () => {
  it.each([
    [{}, null],
    [{ closing_hour: 24 }, null],
    [{ slot_minutes: 0 }, /slotu/],
    [{ max_overlap: 0 }, /osoba/],
    [{ max_overlap: 1.5 }, /celá čísla/],
    [{ closing_hour: 24, closing_minute: 30 }, /24:00/],
    [{ opening_hour: 22 }, /před zavřením/],
    [{ min_duration_minutes: 90, max_duration_minutes: 60 }, /kratší/],
  ])('%o', (change, expected) => {
    const result = validateSettings({ ...DEFAULT_SETTINGS, ...change })
    if (expected) expect(result).toMatch(expected)
    else expect(result).toBeNull()
  })
})

describe('matchesSearch', () => {
  it('nehledí na diakritiku ani velikost písmen', () => {
    expect(matchesSearch(' vojtech', 'Vojtěch')).toBe(true)
    expect(matchesSearch('ŠEDÝ', 'Jan', 'sedy@example.com')).toBe(true)
    expect(matchesSearch('', 'Kdokoli')).toBe(true)
    expect(matchesSearch('Petr', 'Pavel')).toBe(false)
  })
})
