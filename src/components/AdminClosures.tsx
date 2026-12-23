import { useState, type FormEvent } from 'react'
import { eachDayOfInterval, format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { useClosures } from '../hooks/useClosures'
import { translateError } from '../lib/errors'
import { plural } from '../lib/plural'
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

export function AdminClosures() {
  const toast = useToast()
  const today = format(new Date(), 'yyyy-MM-dd')
  const { closures, refetch } = useClosures(today)
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [reason, setReason] = useState('')
  const [working, setWorking] = useState(false)
  const [affected, setAffected] = useState<AffectedReservation[] | null>(null)
  const [reopening, setReopening] = useState<string | null>(null)

  const dayCount = from && to && from <= to ? eachDayOfInterval({ start: parseISO(from), end: parseISO(to) }).length : 0

  /** Bez potvrzených ID databáze nic nesmaže, jen vrátí seznam dotčených rezervací. */
  const closeDays = async (confirmedIds: string[]) => {
    setWorking(true)
    const { data, error } = await supabase.rpc('admin_close_days', {
      p_from: from, p_to: to, p_reason: reason, p_confirmed_ids: confirmedIds,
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
    const closed = dayCount === 1 ? 'Den je zavřený' : `Zavřeno: ${plural(dayCount, 'den', 'dny', 'dní')}`
    if (result.cancelled === 0) toast(closed)
    else if (result.emails < result.customers) {
      toast(`${closed}, ale e-maily neodešly všem (${result.emails} z ${result.customers}). Dej zákazníkům vědět sám.`, 'error')
    } else {
      toast(`${closed}. Zrušeno: ${reservationCount(result.cancelled)}, zákazníkům odchází e-mail.`)
    }
  }

  const reopen = async (dateKey: string) => {
    const { error } = await supabase.from('gym_closures').delete().eq('date', dateKey)
    setReopening(null)
    if (error) toast(translateError(error.message), 'error')
    else toast('Den je znovu otevřený')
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
        <p className="text-sm text-theme-secondary mb-4">V zavřené dny nejde vytvořit rezervaci. Pokud už nějaké existují, nejdřív ti je ukážeme.</p>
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
        <label className="block text-sm text-theme-secondary mb-4">
          Důvod (nepovinný, uvidí ho zákazníci)
          <input value={reason} maxLength={100} placeholder="Například Vánoce" className="field w-full mt-1" onChange={(e) => setReason(e.target.value)} />
        </label>
        <button disabled={working || dayCount === 0} className="btn btn-primary">
          {working ? 'Pracuji…' : dayCount > 1 ? `Zavřít ${plural(dayCount, 'den', 'dny', 'dní')}` : 'Zavřít den'}
        </button>
      </form>

      <section className="bg-theme-surface rounded-2xl border border-theme-border">
        <h2 className="font-semibold p-4 border-b border-theme-border">Zavřené dny</h2>
        {closures.size === 0 ? (
          <p className="p-4 text-sm text-theme-secondary">Žádný den není zavřený</p>
        ) : (
          <ul className="divide-y divide-theme-border">
            {[...closures].map(([dateKey, closureReason]) => (
              <li key={dateKey} className="flex items-center gap-3 px-4 py-2">
                <span className="font-medium text-sm tabular-nums whitespace-nowrap">{formatDay(dateKey)}</span>
                <span className="flex-1 min-w-0 truncate text-sm text-theme-secondary">{closureReason}</span>
                <button onClick={() => setReopening(dateKey)} className="h-11 px-3 -mr-3 rounded-full text-sm font-semibold text-accent hover:bg-theme-hover">Otevřít</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {affected && (
        <ConfirmSheet
          title={`Na ${dayCount === 1 ? 'tento den' : 'tyto dny'} už jsou rezervace`}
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
        <ConfirmSheet title="Otevřít den?" confirmLabel="Otevřít" onConfirm={() => reopen(reopening)} onClose={() => setReopening(null)}>
          <p>{formatDay(reopening)} půjde znovu rezervovat. Zrušené rezervace se neobnoví.</p>
        </ConfirmSheet>
      )}
    </div>
  )
}
