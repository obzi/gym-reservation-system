import { describe, expect, it } from 'vitest'
import { assignColumns } from './columns'

let nextId = 0
const res = (user_id: string, start_time: string, end_time: string) => ({
  id: `r${nextId++}`,
  user_id,
  start_time,
  end_time,
})

describe('assignColumns', () => {
  it('nechá Vojtěcha ve druhém sloupci i po odchodu Jakuba (navazující rezervace)', () => {
    const jakub = res('jakub', '11:45:00', '12:45:00')
    const vojtech1 = res('vojtech', '12:00:00', '12:45:00')
    const vojtech2 = res('vojtech', '12:45:00', '13:00:00')
    const giesl = res('giesl', '13:00:00', '14:30:00')
    const matyas = res('matyas', '13:45:00', '15:30:00')

    const columns = assignColumns([vojtech2, matyas, giesl, vojtech1, jakub])

    expect(columns.get(jakub.id)).toBe(0)
    expect(columns.get(vojtech1.id)).toBe(1)
    expect(columns.get(vojtech2.id)).toBe(1)
    expect(columns.get(giesl.id)).toBe(0)
    expect(columns.get(matyas.id)).toBe(1)
  })

  it('nově příchozí nevytlačí člověka, který na svou rezervaci navazuje', () => {
    const long = res('a', '10:00', '12:00')
    const first = res('z', '10:00', '11:00')
    const second = res('z', '11:00', '12:00')
    const newcomer = res('b', '11:00', '12:00')

    const columns = assignColumns([long, first, second, newcomer])

    expect(columns.get(second.id)).toBe(columns.get(first.id))
    expect(columns.get(newcomer.id)).toBe(2)
  })

  it('po pauze začíná člověk znovu v prvním volném sloupci', () => {
    const other = res('a', '10:00', '11:00')
    const first = res('b', '10:15', '11:00')
    const later = res('b', '12:00', '13:00')

    const columns = assignColumns([other, first, later])

    expect(columns.get(first.id)).toBe(1)
    expect(columns.get(later.id)).toBe(0)
  })

  it('nikdy nedá dvě překrývající se rezervace do stejného sloupce', () => {
    // I víc lidí, než dovoluje aktuální limit (admin ho mohl dodatečně snížit).
    const all = [0, 1, 2, 3, 4].map((i) => res(`u${i}`, '10:00', '11:00'))
    const columns = assignColumns(all)
    expect(new Set(columns.values()).size).toBe(5)
  })

  it('nepoužije víc sloupců, než kolik lidí je tam současně', () => {
    const time = (slot: number) =>
      `${String(Math.floor(slot / 4)).padStart(2, '0')}:${String((slot % 4) * 15).padStart(2, '0')}`
    let seed = 1
    const random = (n: number) => {
      seed = (seed * 48271) % 2147483647
      return seed % n
    }

    for (let run = 0; run < 200; run++) {
      const all = Array.from({ length: 25 }, () => {
        const start = 28 + random(50)
        return { ...res(`u${random(6)}`, time(start), time(start + 1 + random(8))), start }
      })
      const columns = assignColumns(all)
      let peak = 0
      for (let slot = 28; slot < 90; slot++) {
        const present = all.filter((r) => r.start_time <= time(slot) && r.end_time > time(slot))
        peak = Math.max(peak, present.length)
        expect(new Set(present.map((r) => columns.get(r.id))).size).toBe(present.length)
      }
      expect(Math.max(...columns.values()) + 1).toBe(peak)
    }
  })
})
