import { useState, type FormEvent } from 'react'
import { eachDayOfInterval, format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { useClosures } from '../hooks/useClosures'
import { closingMinutes, formatTime, openingMinutes, type Closure } from '../lib/calendar'
import { generateTimeSlots } from '../lib/constants'
import { translateError } from '../lib/errors'
import { plural } from '../lib/plural'
import type { GymSettings } from '../lib/settings'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import { ConfirmSheet } from './ConfirmSheet'

interface AffectedReservation {
  id: string
  display_name: string
  date: string
  start_time: string
  end_time: string
}

type CloseDaysResult =
  | { needs_confirmation: true; reservations: AffectedReservation[] }
  | { needs_confirmation: false; cancelled: number; customers: number; emails: number }

const formatDay = (dateKey: string) => format(parseISO(dateKey), 'EEEEEE d. M. yyyy', { locale: cs })
const reservationCount = (n: number) => plural(n, 'rezervace', 'rezervace', 'rezervací')

const formatClosure = (c: Closure) =>
  c.startTime === null ? `${formatDay(c.date)}, celý den` : `${formatDay(c.date)}, ${c.startTime}–${c.endTime}`

export function AdminClosures({ settings }: { settings: GymSettings }) {
  const toast = useToast()
  const today = format(new Date(), 'yyyy-MM-dd')
  const { closures, refetch } = useClosures(today)
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [wholeDay, setWholeDay] = useState(true)
  const opening = formatTime(openingMinutes(settings))
  const closing = formatTime(closingMinutes(settings))
  const [startTime, setStartTime] = useState(opening)
  const [endTime, setEndTime] = useState(closing)
  const [reason, setReason] = useState('')
  const [working, setWorking] = useState(false)
  const [affected, setAffected] = useState<AffectedReservation[] | null>(null)
  const [reopening, setReopening] = useState<Closure | null>(null)

  const times = [
    ...generateTimeSlots(settings.opening_hour, settings.opening_minute, settings.closing_hour, settings.closing_minute, settings.slot_minutes),
    closing,
  ]
  const dayCount = from && to && from <= to ? eachDayOfInterval({ start: parseISO(from), end: parseISO(to) }).length : 0

  /** Bez potvrzených ID databáze nic nesmaže, jen vrátí seznam dotčených rezervací. */
  const closeDays = async (confirmedIds: string[]) => {
    setWorking(true)
    const { data, error } = await supabase.rpc('admin_close_days', {
      p_from: from, p_to: to, p_reason: reason, p_confirmed_ids: confirmedIds,
      ...(!wholeDay && { p_start_time: startTime, p_end_time: endTime }),
    })
    setWorking(false)
    if (error) {
      setAffected(null)
      toast(translateError(error.message), 'error')
      return
    }

    const result = data as CloseDaysResult
    if (result.needs_confirmation) {
      if (confirmedIds.length > 0) toast('Mezitím přibyla další rezervace, zkontroluj seznam znovu')
      setAffected(result.reservations)
      return
    }

    setAffected(null)
    setReason('')
    await refetch()
    const days = plural(dayCount, 'den', 'dny', 'dní')
    const closed = wholeDay ? `Zavřeno: ${days}` : `Zavřeno ${startTime}–${endTime}: ${days}`
    if (result.cancelled === 0) toast(closed)
    else if (result.emails < result.customers) {
      toast(`${closed}, ale e-maily neodešly všem (${result.emails} z ${result.customers}). Dej zákazníkům vědět sám.`, 'error')
    } else {
      toast(`${closed}. Zrušeno: ${reservationCount(result.cancelled)}, zákazníkům odchází e-mail.`)
    }
  }

  const reopen = async (closure: Closure) => {
    const query = supabase.from('gym_closures').delete()
    const { error } = await (closure.id ? query.eq('id', closure.id) : query.eq('date', closure.date))
    setReopening(null)
    if (error) toast(translateError(error.message), 'error')
    else toast('Znovu otevřeno')
    await refetch()
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    closeDays([])
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="bg-theme-surface rounded-2xl border border-theme-border p-4">
        <h2 className="font-semibold mb-1">Zavřít posilovnu</h2>
        <p className="text-sm text-theme-secondary mb-4">Na zavřený termín nejde vytvořit rezervaci. Pokud už nějaké existují, nejdřív ti je ukážeme.</p>
        <div className="grid grid-cols-2 gap-3 mb-3">
          <label className="text-sm text-theme-secondary">
            Od
            <input type="date" required min={today} value={from} className="field w-full mt-1"
              onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value) }} />
          </label>
          <label className="text-sm text-theme-secondary">
            Do (včetně)
            <input type="date" required min={from || today} value={to} className="field w-full mt-1" onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <label className="flex items-center gap-3 min-h-11 mb-1 text-sm font-medium cursor-pointer">
          <input type="checkbox" checked={wholeDay} onChange={(e) => setWholeDay(e.target.checked)} className="size-5 accent-accent" />
          Celý den
        </label>
        {!wholeDay && (
          <div className="grid grid-cols-2 gap-3 mb-3">
            <label className="text-sm text-theme-secondary">
              Zavřeno od
              <select value={startTime} className="field w-full mt-1"
                onChange={(e) => { setStartTime(e.target.value); if (e.target.value >= endTime) setEndTime(closing) }}>
                {times.slice(0, -1).map((time) => <option key={time}>{time}</option>)}
              </select>
            </label>
            <label className="text-sm text-theme-secondary">
              Zavřeno do
              <select value={endTime} className="field w-full mt-1" onChange={(e) => setEndTime(e.target.value)}>
                {times.filter((time) => time > startTime).map((time) => <option key={time}>{time}</option>)}
              </select>
            </label>
            {dayCount > 1 && <p className="col-span-2 text-sm text-theme-secondary">Platí pro každý z vybraných dnů.</p>}
          </div>
        )}
        <label className="block text-sm text-theme-secondary mb-4">
          Důvod (nepovinný, uvidí ho zákazníci)
          <input value={reason} maxLength={100} placeholder="Například Vánoce" className="field w-full mt-1" onChange={(e) => setReason(e.target.value)} />
        </label>
        <button disabled={working || dayCount === 0} className="btn btn-primary">
          {working ? 'Pracuji…' : !wholeDay ? `Zavřít ${startTime}–${endTime}` : dayCount > 1 ? `Zavřít ${plural(dayCount, 'den', 'dny', 'dní')}` : 'Zavřít den'}
        </button>
      </form>

      <section className="bg-theme-surface rounded-2xl border border-theme-border">
        <h2 className="font-semibold p-4 border-b border-theme-border">Zavřené termíny</h2>
        {closures.length === 0 ? (
          <p className="p-4 text-sm text-theme-secondary">Nic není zavřené</p>
        ) : (
          <ul className="divide-y divide-theme-border">
            {closures.map((c) => (
              <li key={c.id ?? c.date} className="flex items-center gap-3 px-4 py-2">
                <div className="flex-1 min-w-0 text-sm">
                  <div className="font-medium tabular-nums">{formatClosure(c)}</div>
                  {c.reason && <div className="truncate text-theme-secondary">{c.reason}</div>}
                </div>
                <button onClick={() => setReopening(c)} className="h-11 px-3 -mr-3 rounded-full text-sm font-semibold text-accent hover:bg-theme-hover">Otevřít</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {affected && (
        <ConfirmSheet
          title={wholeDay ? `Na ${dayCount === 1 ? 'tento den' : 'tyto dny'} už jsou rezervace` : 'Do tohoto času zasahují rezervace'}
          confirmLabel={`Zavřít a zrušit ${reservationCount(affected.length)}`}
          cancelLabel="Nezavírat"
          onConfirm={() => closeDays(affected.map((r) => r.id))}
          onClose={() => setAffected(null)}
        >
          <p>
            Když posilovnu zavřeš, tyto rezervace se <strong className="text-theme-text">smažou</strong> a zákazníkům
            přijde e-mail, že jsou zrušené, protože je posilovna zavřená. Nejde to vrátit.
          </p>
          <ul className="max-h-56 overflow-y-auto rounded-xl border border-theme-border divide-y divide-theme-border text-theme-text">
            {affected.map((r) => (
              <li key={r.id} className="flex justify-between gap-3 px-3 py-2">
                <span className="truncate font-medium">{r.display_name}</span>
                <span className="tabular-nums whitespace-nowrap">{format(parseISO(r.date), 'd. M.')} {r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)}</span>
              </li>
            ))}
          </ul>
        </ConfirmSheet>
      )}

      {reopening && (
        <ConfirmSheet title="Znovu otevřít?" confirmLabel="Otevřít" onConfirm={() => reopen(reopening)} onClose={() => setReopening(null)}>
          <p>{formatClosure(reopening)}: termín půjde znovu rezervovat. Zrušené rezervace se neobnoví.</p>
        </ConfirmSheet>
      )}
    </div>
  )
}
