import { format, isSameDay } from 'date-fns'
import { cs } from 'date-fns/locale'
import type { ClosedRange } from '../lib/availability'
import type { DayStatus } from '../lib/calendar'

export interface DayInfo {
  day: Date
  dateKey: string
  status: DayStatus
  occupancy: number
  closedRanges: ClosedRange[]
}

interface Props {
  days: DayInfo[]
  now: Date
  /** Vybraný den, jen na mobilu. */
  selected?: Date
  onSelect?: (day: Date) => void
}

function describe({ day, status, occupancy, closedRanges }: DayInfo): string {
  const date = format(day, 'EEEE d. MMMM', { locale: cs })
  switch (status.kind) {
    case 'closed': return `${date}, zavřeno`
    case 'locked': return `${date}, rezervace od ${format(status.opensOn, 'd. MMMM', { locale: cs })}`
    case 'past': return `${date}, uplynulý den`
    case 'open': return `${date}, obsazeno ${Math.round(occupancy * 100)} %${closedRanges.length > 0 ? ', část dne zavřeno' : ''}`
  }
}

export function DayStrip({ days, now, selected, onSelect }: Props) {
  return days.map((info) => {
    const { day, status, occupancy } = info
    const isSelected = selected !== undefined && isSameDay(day, selected)
    const isToday = isSameDay(day, now)
    const muted = status.kind === 'past' || status.kind === 'locked'
    return (
      <button
        key={info.dateKey}
        onClick={() => onSelect?.(day)}
        disabled={!onSelect}
        aria-label={describe(info)}
        aria-pressed={onSelect ? isSelected : undefined}
        className={`min-w-0 flex flex-col items-center rounded-xl border py-1.5 ${
          isSelected ? 'bg-accent text-on-accent border-accent'
          : muted ? 'border-transparent text-theme-secondary'
          : 'bg-theme-surface border-theme-border'
        } ${isToday && !isSelected ? 'border-accent!' : ''}`}
      >
        <span className="text-[13px]">{format(day, 'EEEEEE', { locale: cs })}</span>
        <span className="text-base font-semibold leading-tight">{format(day, 'd')}</span>
        <span className="h-4 w-full px-1.5 grid items-center">
          {status.kind === 'closed' ? (
            <span className={`text-[11px] leading-none font-semibold ${isSelected ? '' : 'text-danger'}`}>zavř.</span>
          ) : status.kind === 'open' ? (
            <span className={`block h-1 rounded-full overflow-hidden ${isSelected ? 'bg-on-accent/30' : 'bg-block'}`}>
              <span className={`block h-full ${isSelected ? 'bg-on-accent' : 'bg-accent'}`} style={{ width: `${occupancy * 100}%` }} />
            </span>
          ) : null}
        </span>
      </button>
    )
  })
}
