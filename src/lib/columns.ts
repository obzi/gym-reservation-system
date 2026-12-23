import type { Reservation } from '../types'
import { timeToMinutes } from './constants'

type ColumnReservation = Pick<Reservation, 'id' | 'user_id' | 'start_time' | 'end_time'>

/** Souvislý pobyt jednoho člověka – jedna nebo více na sebe navazujících rezervací. */
interface Block {
  userId: string
  start: number
  end: number
  ids: string[]
}

function mergeIntoBlocks(reservations: ColumnReservation[]): Block[] {
  const sorted = [...reservations].sort(
    (a, b) =>
      timeToMinutes(a.start_time) - timeToMinutes(b.start_time) ||
      a.user_id.localeCompare(b.user_id) ||
      a.id.localeCompare(b.id),
  )

  const blocks: Block[] = []
  for (const r of sorted) {
    const start = timeToMinutes(r.start_time)
    const end = timeToMinutes(r.end_time)
    const previous = blocks.find((b) => b.userId === r.user_id && b.end === start)
    if (previous) {
      previous.end = end
      previous.ids.push(r.id)
    } else {
      blocks.push({ userId: r.user_id, start, end, ids: [r.id] })
    }
  }
  return blocks
}

/**
 * Přiřadí rezervacím jednoho dne sloupce tak, aby člověk zůstal po celou dobu
 * souvislého pobytu ve stejném sloupci – i když ho má složený z více
 * navazujících rezervací a sloupec vlevo od něj se mezitím uvolní.
 *
 * Bloky se berou podle začátku a každý dostane první volný sloupec. Sloupců
 * tak nikdy není potřeba víc, než kolik lidí je v posilovně současně.
 */
export function assignColumns(dayReservations: ColumnReservation[]): Map<string, number> {
  const columnByReservation = new Map<string, number>()
  const columnEnds: number[] = []

  for (const block of mergeIntoBlocks(dayReservations)) {
    let column = columnEnds.findIndex((end) => end <= block.start)
    if (column === -1) column = columnEnds.length
    columnEnds[column] = block.end
    for (const id of block.ids) columnByReservation.set(id, column)
  }
  return columnByReservation
}
