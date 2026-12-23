import { useState } from 'react'
import { addDays, format, isSameDay, parseISO, startOfWeek } from 'date-fns'
import { cs } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { BookingSheet } from '../components/BookingSheet'
import { CancelReservationSheet } from '../components/CancelReservationSheet'
import { DayStrip, type DayInfo } from '../components/DayStrip'
import { Timeline } from '../components/Timeline'
import { useClosures } from '../hooks/useClosures'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useNow } from '../hooks/useNow'
import { useReservations } from '../hooks/useReservations'
import { useSwipe } from '../hooks/useSwipe'
import { findFirstFreeStart, getClosedRanges, getDayStatus, getOccupancy, getStartOptions } from '../lib/calendar'
import { translateError } from '../lib/errors'
import type { GymSettings } from '../lib/settings'
import { useToast } from '../lib/toast'
import type { Reservation } from '../types'

interface Props {
  userId: string
  settings: GymSettings
}

const toKey = (day: Date) => format(day, 'yyyy-MM-dd')

export function CalendarPage({ userId, settings }: Props) {
  const toast = useToast()
  const now = useNow()
  const isWide = useMediaQuery('(min-width: 768px)')
  const [selected, setSelected] = useState(() => new Date())
  const [booking, setBooking] = useState<{ dateKey: string; start: number } | null>(null)
  const [cancelling, setCancelling] = useState<Reservation | null>(null)

  const weekStart = startOfWeek(selected, { weekStartsOn: 1 })
  const { reservations, createReservation, cancelReservation } = useReservations(toKey(weekStart), toKey(addDays(weekStart, 6)))
  const { closures } = useClosures(toKey(weekStart))

  // Nejbližší vlastní rezervace může být i v jiném týdnu, než je zobrazený.
  const upcoming = useReservations(toKey(now), toKey(addDays(now, settings.max_advance_days)))
  const nearest = upcoming.reservations.find(
    (r) => r.user_id === userId && `${r.date} ${r.end_time.slice(0, 5)}` > format(now, 'yyyy-MM-dd HH:mm'),
  )

  const reservationsOn = (dateKey: string) => reservations.filter((r) => r.date === dateKey)
  const days: DayInfo[] = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(weekStart, i)
    const dateKey = toKey(day)
    return {
      day,
      dateKey,
      status: getDayStatus(day, dateKey, now, settings.max_advance_days, closures),
      occupancy: getOccupancy(reservationsOn(dateKey), settings),
      closedRanges: getClosedRanges(dateKey, closures),
    }
  })
  const visibleDays = isWide ? days : days.filter((d) => isSameDay(d.day, selected))

  const earliestOn = (dateKey: string) =>
    dateKey === toKey(now) ? now.getHours() * 60 + now.getMinutes() + 1 : 0

  const swipe = useSwipe(
    () => { if (!isWide) setSelected(addDays(selected, 1)) },
    () => { if (!isWide) setSelected(addDays(selected, -1)) },
  )

  const openAt = (dateKey: string, minutes: number) => {
    const starts = getStartOptions(settings, earliestOn(dateKey))
    if (starts.length === 0) return toast('Dnes už rezervovat nejde')
    if (minutes < starts[0] && dateKey === toKey(now)) return toast('Tento čas už uplynul')
    setBooking({ dateKey, start: starts.findLast((s) => s <= minutes) ?? starts[0] })
  }

  const openFirstFree = () => {
    // Na mobilu začni vybraným dnem, pak zkus ostatní dny týdne.
    const candidates = [...visibleDays, ...days].filter((d) => d.status.kind === 'open')
    for (const { dateKey, day, closedRanges } of candidates) {
      const start = findFirstFreeStart(reservationsOn(dateKey), userId, settings, earliestOn(dateKey), closedRanges)
      if (start !== null) {
        setSelected(day)
        setBooking({ dateKey, start })
        return
      }
    }
    toast('V tomto týdnu teď není nic volného')
  }

  const confirmBooking = async (startTime: string, endTime: string) => {
    const { error } = await createReservation(booking!.dateKey, startTime, endTime)
    if (error) return translateError(error.message)
    upcoming.refetch()
    toast(`Rezervováno: ${format(parseISO(booking!.dateKey), 'EEEEEE d. M.', { locale: cs })} ${startTime}–${endTime}`)
    setBooking(null)
    return null
  }

  const cancelOwn = async (id: string) => {
    const result = await cancelReservation(id)
    if (!result.error) upcoming.refetch()
    return result
  }

  const showsToday = days.some((d) => isSameDay(d.day, now)) && (isWide || isSameDay(selected, now))
  const iconButton = 'size-11 grid place-items-center rounded-full text-theme-secondary hover:bg-theme-hover'

  return (
    <main className="max-w-[1400px] mx-auto px-4">
      <div className="sticky top-0 z-30 bg-theme-bg pt-3 pb-2 border-b border-theme-border">
        <div className="flex items-center gap-1 mb-2">
          <h1 className="text-xl font-bold mr-auto first-letter:uppercase">
            {isWide
              ? `${format(weekStart, 'd. M.')} – ${format(addDays(weekStart, 6), 'd. M. yyyy')}`
              : format(selected, 'LLLL yyyy', { locale: cs })}
          </h1>
          {!showsToday && (
            <button onClick={() => setSelected(new Date())} className="h-11 px-3 rounded-full text-sm font-semibold text-accent hover:bg-theme-hover">Dnes</button>
          )}
          <button onClick={() => setSelected(addDays(selected, -7))} aria-label="Předchozí týden" className={iconButton}><ChevronLeft size={20} /></button>
          <button onClick={() => setSelected(addDays(selected, 7))} aria-label="Další týden" className={iconButton}><ChevronRight size={20} /></button>
          {isWide && (
            <button onClick={openFirstFree} className="btn btn-primary ml-2"><Plus size={18} /> Rezervovat</button>
          )}
        </div>
        <div className="grid gap-1" style={{ gridTemplateColumns: isWide ? '3rem repeat(7, minmax(0, 1fr))' : 'repeat(7, minmax(0, 1fr))' }}>
          {isWide && <span />}
          <DayStrip days={days} now={now} selected={isWide ? undefined : selected} onSelect={isWide ? undefined : setSelected} />
        </div>
        {nearest && (
          <button
            onClick={() => setSelected(parseISO(nearest.date))}
            className="mt-2 w-full min-h-11 rounded-xl bg-accent-soft px-4 py-2 text-left text-sm"
          >
            <span className="text-theme-secondary">Tvoje nejbližší: </span>
            <strong className="tabular-nums">
              {nearest.date === toKey(now) ? 'dnes' : format(parseISO(nearest.date), 'EEEEEE d. M.', { locale: cs })}{' '}
              {nearest.start_time.slice(0, 5)}–{nearest.end_time.slice(0, 5)}
            </strong>
          </button>
        )}
      </div>

      <div {...swipe}>
        <Timeline
          days={visibleDays}
          now={now}
          reservations={reservations}
          userId={userId}
          settings={settings}
          onPickTime={openAt}
          onPickOwn={setCancelling}
        />
      </div>

      {!isWide && (
        <button onClick={openFirstFree} className="btn btn-primary fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 rounded-full! shadow-lg">
          <Plus size={18} /> Rezervovat
        </button>
      )}

      {booking && (
        <BookingSheet
          dateKey={booking.dateKey}
          initialStart={booking.start}
          earliest={earliestOn(booking.dateKey)}
          dayReservations={reservationsOn(booking.dateKey)}
          closedRanges={getClosedRanges(booking.dateKey, closures)}
          userId={userId}
          settings={settings}
          onConfirm={confirmBooking}
          onClose={() => setBooking(null)}
        />
      )}
      {cancelling && (
        <CancelReservationSheet reservation={cancelling} onCancel={cancelOwn} onClose={() => setCancelling(null)} />
      )}
    </main>
  )
}
