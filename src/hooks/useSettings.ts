import { useState, useEffect } from 'react'
import { isOutage, withRetry } from '../lib/retry'
import { supabase } from '../lib/supabase'
import { DEFAULT_SETTINGS, type GymSettings } from '../lib/settings'

/** Nastavení smí číst jen přihlášený, proto se po změně uživatele načítá znovu. */
export function useSettings(userId: string | undefined) {
  const [settings, setSettings] = useState<GymSettings>(DEFAULT_SETTINGS)
  const [failed, setFailed] = useState(false)
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let stale = false
    withRetry(() => supabase
      .from('gym_settings')
      .select('*')
      .eq('id', 1)
      .single())
      .then((response) => {
        if (stale) return
        // Výchozí hodnoty by ukázaly špatnou otevírací dobu.
        if (isOutage(response)) return setFailed(true)
        setFailed(false)
        const { data } = response
        if (data) {
          setSettings({
            max_overlap: data.max_overlap,
            max_advance_days: data.max_advance_days,
            opening_hour: data.opening_hour,
            opening_minute: data.opening_minute ?? 0,
            closing_hour: data.closing_hour,
            closing_minute: data.closing_minute ?? 0,
            slot_minutes: data.slot_minutes,
            min_duration_minutes: data.min_duration_minutes,
            max_duration_minutes: data.max_duration_minutes,
          })
        }
        setLoadedFor(userId)
      })
    return () => { stale = true }
  }, [userId])

  const updateSettings = async (updates: Partial<GymSettings>) => {
    const { error } = await supabase
      .from('gym_settings')
      .update(updates)
      .eq('id', 1)
    if (!error) {
      setSettings((prev) => ({ ...prev, ...updates }))
    }
    return { error }
  }

  const loading = userId !== undefined && loadedFor !== userId

  return { settings, loading, failed: loading && failed, updateSettings }
}
