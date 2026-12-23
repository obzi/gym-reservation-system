import { useState } from 'react'
import { addDays, format } from 'date-fns'
import { cs } from 'date-fns/locale'
import { useNow } from '../hooks/useNow'
import { closingMinutes, formatDuration, formatTime, getStartOptions, openingMinutes } from '../lib/calendar'
import { getDurationOptions } from '../lib/constants'
import { translateError } from '../lib/errors'
import { plural } from '../lib/plural'
import { validateSettings, type GymSettings } from '../lib/settings'
import { useToast } from '../lib/toast'

interface Props {
  settings: GymSettings
  onUpdateSettings: (updates: Partial<GymSettings>) => Promise<{ error: { message: string } | null }>
}

const HOURS = Array.from({ length: 25 }, (_, i) => i)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)

const NUMBER_FIELDS: { key: keyof GymSettings; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'max_overlap', label: 'Nejvíc lidí najednou', min: 1, max: 20, step: 1, unit: 'osob' },
  { key: 'max_advance_days', label: 'Rezervace dopředu', min: 1, max: 30, step: 1, unit: 'dní' },
  { key: 'slot_minutes', label: 'Začátky po', min: 5, max: 60, step: 5, unit: 'min' },
  { key: 'min_duration_minutes', label: 'Nejkratší rezervace', min: 5, max: 120, step: 5, unit: 'min' },
  { key: 'max_duration_minutes', label: 'Nejdelší rezervace', min: 15, max: 480, step: 15, unit: 'min' },
]

export function AdminSettings({ settings, onUpdateSettings }: Props) {
  const toast = useToast()
  const [form, setForm] = useState<GymSettings>({ ...settings })
  const [saving, setSaving] = useState(false)

  const hasChanges = JSON.stringify(form) !== JSON.stringify(settings)
  const problem = validateSettings(form)
  const set = (key: keyof GymSettings, value: string) => setForm((prev) => ({ ...prev, [key]: Number(value) }))

  const save = async () => {
    setSaving(true)
    const { error } = await onUpdateSettings(form)
    setSaving(false)
    if (error) toast(translateError(error.message), 'error')
    else toast('Nastavení uloženo')
  }

  const timeSelect = (label: string, hourKey: 'opening_hour' | 'closing_hour', minuteKey: 'opening_minute' | 'closing_minute') => (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex items-center gap-1">
        <select value={form[hourKey]} onChange={(e) => set(hourKey, e.target.value)} aria-label={`${label}, hodina`} className="field">
          {HOURS.filter((h) => h < 24 || hourKey === 'closing_hour').map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}</option>)}
        </select>
        :
        <select value={form[minuteKey]} onChange={(e) => set(minuteKey, e.target.value)} aria-label={`${label}, minuta`} className="field">
          {MINUTES.map((m) => <option key={m} value={m}>{String(m).padStart(2, '0')}</option>)}
        </select>
      </div>
    </div>
  )

  return (
    <div className="grid gap-6 md:grid-cols-2 items-start">
      <section className="rounded-2xl border border-theme-border bg-theme-surface p-4 space-y-3">
        <h2 className="font-semibold">Pravidla</h2>
        {timeSelect('Otevření', 'opening_hour', 'opening_minute')}
        {timeSelect('Zavření', 'closing_hour', 'closing_minute')}
        {NUMBER_FIELDS.map((f) => (
          <label key={f.key} className="flex items-center justify-between gap-3 text-sm font-medium">
            {f.label}
            <span className="flex items-center gap-2 font-normal text-theme-secondary">
              <input type="number" value={form[f.key]} min={f.min} max={f.max} step={f.step} onChange={(e) => set(f.key, e.target.value)} className="field w-20 text-center" />
              <span className="w-9">{f.unit}</span>
            </span>
          </label>
        ))}
        {problem && <p role="alert" className="text-sm font-medium text-danger">{problem}</p>}
        <button onClick={save} disabled={saving || !hasChanges || problem !== null} className="btn btn-primary w-full">
          {saving ? 'Ukládám…' : 'Uložit'}
        </button>
      </section>
      {!problem && <SettingsPreview settings={form} />}
    </div>
  )
}

/** Co zadaná pravidla znamenají pro zákazníka. */
function SettingsPreview({ settings }: { settings: GymSettings }) {
  const now = useNow()
  const starts = getStartOptions(settings, 0)
  const durations = getDurationOptions(settings.min_duration_minutes, settings.max_duration_minutes, settings.slot_minutes)

  return (
    <section aria-live="polite" className="rounded-2xl border border-theme-border bg-theme-surface p-4 text-sm">
      <h2 className="font-semibold text-base mb-3">Jak to uvidí zákazník</h2>
      {starts.length === 0 ? (
        <p className="font-medium text-danger">S tímto nastavením nepůjde vytvořit žádná rezervace. Uprav délky rezervace nebo otevírací dobu.</p>
      ) : (
        <dl className="space-y-3">
          <div>
            <dt className="text-theme-secondary">Otevřeno</dt>
            <dd className="font-medium tabular-nums">
              {formatTime(openingMinutes(settings))}–{formatTime(closingMinutes(settings))}, najednou {plural(settings.max_overlap, 'člověk', 'lidé', 'lidí')}
            </dd>
          </div>
          <div>
            <dt className="text-theme-secondary">Dnes jde rezervovat do</dt>
            <dd className="font-medium">{format(addDays(now, settings.max_advance_days - 1), 'EEEE d. MMMM', { locale: cs })}</dd>
          </div>
          <div>
            <dt className="text-theme-secondary">Začátky</dt>
            <dd className="font-medium tabular-nums">{starts.slice(0, 4).map(formatTime).join(', ')}{starts.length > 4 && ` … ${formatTime(starts[starts.length - 1])}`}</dd>
          </div>
          <div>
            <dt className="text-theme-secondary mb-1.5">Délky na výběr</dt>
            <dd className="flex flex-wrap gap-1.5">
              {durations.map((d) => <span key={d} className="rounded-lg border border-theme-border px-2 py-1 tabular-nums">{formatDuration(d)}</span>)}
            </dd>
          </div>
        </dl>
      )}
      <p className="text-theme-secondary mt-4">Už vytvořené rezervace se změnou pravidel nezruší.</p>
    </section>
  )
}
