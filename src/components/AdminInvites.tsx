import { useCallback, useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Check, Copy, Trash2 } from 'lucide-react'
import { appUrl } from '../lib/app-url'
import { translateError } from '../lib/errors'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'

const VALIDITY = [
  { hours: 24, label: '24 hodin' },
  { hours: 48, label: '48 hodin' },
  { hours: 168, label: '7 dní' },
]

const linkFor = (token: string) => appUrl(`/register?token=${token}`)

export function AdminInvites() {
  const toast = useToast()
  const [hours, setHours] = useState(24)
  const [generating, setGenerating] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const [invites, setInvites] = useState<{ token: string; expires_at: string }[] | null>(null)

  const fetchInvites = useCallback(async () => {
    const { data, error } = await supabase
      .from('invite_tokens')
      .select('token, expires_at')
      .gte('expires_at', new Date().toISOString())
      .order('expires_at', { ascending: true })
    if (error) toast(translateError(error.message), 'error')
    setInvites((previous) => data ?? previous ?? [])
  }, [toast])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- stav se mění až po odpovědi serveru
  useEffect(() => { fetchInvites() }, [fetchInvites])

  const generate = async () => {
    setGenerating(true)
    const { error } = await supabase
      .from('invite_tokens')
      .insert({ expires_at: new Date(Date.now() + hours * 60 * 60 * 1000).toISOString() })
    if (error) toast(translateError(error.message), 'error')
    await fetchInvites()
    setGenerating(false)
  }

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(linkFor(token))
    } catch {
      return toast('Odkaz se nepodařilo zkopírovat, označ ho a zkopíruj ručně', 'error')
    }
    setCopied(token)
    setTimeout(() => setCopied(null), 2000)
  }

  const remove = async (token: string) => {
    const { error } = await supabase.from('invite_tokens').delete().eq('token', token)
    if (error) toast(translateError(error.message), 'error')
    fetchInvites()
  }

  const iconButton = 'size-11 shrink-0 grid place-items-center rounded-full hover:bg-theme-hover'

  return (
    <>
      <section className="rounded-2xl border border-theme-border bg-theme-surface p-4 mb-6">
        <h2 className="font-semibold mb-1">Nová pozvánka</h2>
        <p className="text-sm text-theme-secondary mb-3">Kdo má odkaz, může si do vypršení vytvořit účet. Jinak se zaregistrovat nejde.</p>
        <div className="flex gap-2">
          <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Platnost" className="field flex-1 min-w-0">
            {VALIDITY.map((v) => <option key={v.hours} value={v.hours}>Platí {v.label}</option>)}
          </select>
          <button onClick={generate} disabled={generating} className="btn btn-primary">{generating ? 'Vytvářím…' : 'Vytvořit'}</button>
        </div>
      </section>

      <h2 className="text-sm font-semibold text-theme-secondary mb-2">Aktivní pozvánky</h2>
      {!invites ? (
        <p className="text-sm text-theme-secondary">Načítám…</p>
      ) : invites.length === 0 ? (
        <p className="rounded-2xl border border-theme-border bg-theme-surface p-4 text-sm text-theme-secondary">Žádné aktivní pozvánky</p>
      ) : (
        <ul className="rounded-2xl border border-theme-border bg-theme-surface divide-y divide-theme-border">
          {invites.map(({ token, expires_at }) => (
            <li key={token} className="flex items-center gap-1 pl-4 pr-2 py-2 text-sm">
              <div className="flex-1 min-w-0">
                <div className="font-medium tabular-nums">Platí do {format(new Date(expires_at), 'd. M. HH:mm')}</div>
                <input readOnly value={linkFor(token)} onFocus={(e) => e.target.select()} aria-label="Odkaz pozvánky" className="w-full truncate bg-transparent text-theme-secondary outline-none" />
              </div>
              <button onClick={() => copy(token)} aria-label="Kopírovat odkaz" title="Kopírovat" className={`${iconButton} ${copied === token ? 'text-accent' : 'text-theme-secondary'}`}>
                {copied === token ? <Check size={18} /> : <Copy size={18} />}
              </button>
              <button onClick={() => remove(token)} aria-label="Smazat pozvánku" title="Smazat pozvánku" className={`${iconButton} text-danger`}><Trash2 size={18} /></button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
