import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Closure } from '../lib/calendar'

/** Zavřené dny a části dnů od daného data dál. */
export function useClosures(fromDate: string) {
  const [closures, setClosures] = useState<Closure[]>([])

  const refetch = useCallback(async () => {
    // '*' funguje i před migrací 008, kdy tabulka ještě nemá id ani časy.
    const { data } = await supabase
      .from('gym_closures')
      .select('*')
      .gte('date', fromDate)
      .order('date')
    if (data) {
      setClosures(
        data
          .map((c) => ({
            id: c.id ?? null,
            date: c.date,
            startTime: c.start_time?.slice(0, 5) ?? null,
            endTime: c.end_time?.slice(0, 5) ?? null,
            reason: c.reason,
          }))
          .sort((a, b) => `${a.date}${a.startTime ?? ''}`.localeCompare(`${b.date}${b.startTime ?? ''}`)),
      )
    }
  }, [fromDate])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- stav se mění až po odpovědi serveru
    refetch()

    // Vlastní kanál: chyba u jedné tabulky by jinak zastavila i změny rezervací.
    const channel = supabase
      .channel('closures-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'gym_closures' }, () => { refetch() })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [refetch])

  return { closures, refetch }
}
