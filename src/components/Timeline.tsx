import { useEffect, useRef, type MouseEvent } from 'react'
import { format, isSameDay } from 'date-fns'
import { cs } from 'date-fns/locale'
import { closingMinutes, formatTime, openingMinutes } from '../lib/calendar'
import { assignColumns } from '../lib/columns'
import { timeToMinutes } from '../lib/constants'
import type { GymSettings } from '../lib/settings'
import type { Reservation } from '../types'
import type { DayInfo } from './DayStrip'

const PX_PER_MINUTE = 4 / 3 // nejkratší 15min rezervace má 20 px
const NAME_LINE = 18
const TIME_LINE = 16

interface Props {
  days: DayInfo[]
  now: Date
  reservations: Reservation[]
  userId: string
  settings: GymSettings
  onPickTime: (dateKey: string, minutes: number) => void
  onPickOwn: (reservation: Reservation) => void
}

export function Timeline({ days, now, reservations, userId, settings, onPickTime, onPickOwn }: Props) {
  const opening = openingMinutes(settings)
  const closing = closingMinutes(settings)
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const nowLine = useRef<HTMLDivElement>(null)

  // Po otevření rovnou ukaž aktuální čas.
  useEffect(() => { nowLine.current?.scrollIntoView({ block: 'center' }) }, [])

  const hours: number[] = []
  for (let m = Math.ceil(opening / 60) * 60; m <= closing; m += 60) hours.push(m)
  const top = (minutes: number) => (minutes - opening) * PX_PER_MINUTE

  return (
    <div
      className="grid relative mt-3 mb-6"
      style={{ gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))`, height: top(closing) }}
    >
      <div className="relative">
        {hours.map((m) => (
          <span key={m} className="absolute left-0 -translate-y-1/2 text-[13px] tabular-nums text-theme-secondary" style={{ top: top(m) }}>
            {formatTime(m)}
          </span>
        ))}
      </div>

      {days.map(({ day, dateKey, status, closedRanges }) => {
        const dayReservations = reservations.filter((r) => r.date === dateKey)
        const columns = assignColumns(dayReservations)
        const columnCount = Math.max(settings.max_overlap, ...[...columns.values()].map((c) => c + 1))
        const isToday = isSameDay(day, now)
        const pastUntil = status.kind === 'past' ? closing : isToday ? Math.min(closing, Math.max(opening, nowMinutes)) : opening

        const handleClick = (e: MouseEvent<HTMLDivElement>) => {
          const y = e.clientY - e.currentTarget.getBoundingClientRect().top
          const slot = Math.floor(y / PX_PER_MINUTE / settings.slot_minutes)
          onPickTime(dateKey, opening + slot * settings.slot_minutes)
        }

        return (
          <div
            key={dateKey}
            data-date={dateKey}
            onClick={status.kind === 'open' ? handleClick : undefined}
            className={`relative border-l border-theme-border ${status.kind === 'open' ? 'cursor-pointer' : ''}`}
          >
            {hours.map((m) => (
              <div key={m} className="absolute inset-x-0 border-t border-theme-border" style={{ top: top(m) }} />
            ))}
            {pastUntil > opening && (
              <div className="absolute inset-x-0 top-0 bg-theme-text/5" style={{ height: top(pastUntil) }} />
            )}

            {status.kind !== 'closed' && closedRanges.map((c) => {
              const start = Math.max(opening, c.start)
              const end = Math.min(closing, c.end)
              if (start >= end) return null
              return (
                <div
                  key={c.start}
                  onClick={(e) => e.stopPropagation()}
                  className="closed-day absolute inset-x-0 grid place-items-center overflow-hidden cursor-default"
                  style={{ top: top(start), height: top(end) - top(start) }}
                >
                  <div className="max-w-full rounded-lg bg-theme-surface border border-theme-border px-2 text-center text-[13px] leading-[18px]">
                    <span className="font-semibold text-danger">Zavřeno</span>{' '}
                    <span className="tabular-nums whitespace-nowrap">{formatTime(c.start)}–{formatTime(c.end)}</span>
                    {c.reason && end - start >= 45 && <div className="truncate text-theme-secondary">{c.reason}</div>}
                  </div>
                </div>
              )
            })}

            {dayReservations.map((r) => {
              const start = timeToMinutes(r.start_time)
              const end = timeToMinutes(r.end_time)
              const own = r.user_id === userId
              const height = (end - start) * PX_PER_MINUTE - 2
              const padded = height > 40
              // V úzkém sloupci se čas zalomí za začátkem; ukaž jen řádky, které se vejdou celé.
              const timeLines = Math.floor((height - (padded ? 8 : 0) - NAME_LINE) / TIME_LINE)
              const name = r.profile?.display_name || 'Uživatel'
              const isOver = status.kind === 'past' || (isToday && end <= nowMinutes)
              const time = `${formatTime(start)}–${formatTime(end)}`
              const style = {
                top: top(start) + 1,
                height,
                left: `calc(${((columns.get(r.id) ?? 0) / columnCount) * 100}% + 2px)`,
                width: `calc(${100 / columnCount}% - 4px)`,
              }
              const className = `absolute rounded-lg px-1.5 text-left text-[13px] leading-[18px] overflow-hidden ${padded ? 'py-1' : ''} ${isOver ? 'opacity-60' : ''}`
              const content = (
                <>
                  <span className="block truncate font-semibold">{name}</span>
                  {timeLines > 0 && (
                    <span className="block overflow-hidden text-xs leading-4 tabular-nums opacity-80" style={{ maxHeight: timeLines * TIME_LINE }}>
                      {formatTime(start)}<wbr />–{formatTime(end)}
                    </span>
                  )}
                </>
              )
              return own && !isOver ? (
                <button
                  key={r.id}
                  style={style}
                  aria-label={`Moje rezervace ${time}`}
                  onClick={(e) => { e.stopPropagation(); onPickOwn(r) }}
                  className={`${className} flex flex-col items-stretch justify-start bg-accent text-on-accent`}
                >
                  {content}
                </button>
              ) : (
                <div key={r.id} style={style} title={`${name} ${time}`} className={`${className} ${own ? 'bg-accent text-on-accent' : 'bg-block text-theme-text'}`}>
                  {content}
                </div>
              )
            })}

            {(status.kind === 'closed' || status.kind === 'locked') && (
              <div className={`absolute inset-0 ${status.kind === 'closed' ? 'closed-day' : 'bg-theme-text/5'}`}>
                <div className="sticky top-60 mx-1 my-6 rounded-xl bg-theme-surface border border-theme-border p-3 text-center text-sm">
                  {status.kind === 'closed' ? (
                    <>
                      <div className="font-semibold text-danger">Zavřeno</div>
                      {status.reason && <div className="text-theme-secondary break-words">{status.reason}</div>}
                    </>
                  ) : (
                    <span className="text-theme-secondary">Rezervace od {format(status.opensOn, 'EEEEEE d. M.', { locale: cs })}</span>
                  )}
                </div>
              </div>
            )}

            {isToday && nowMinutes >= opening && nowMinutes <= closing && (
              <div ref={nowLine} className="absolute inset-x-0 border-t-2 border-danger pointer-events-none scroll-mt-40" style={{ top: top(nowMinutes) }} />
            )}
          </div>
        )
      })}
    </div>
  )
}
