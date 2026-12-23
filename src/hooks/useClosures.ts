import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Closures } from '../lib/calendar'

/** Zavřené dny od daného data dál. */
export function useClosures(fromDate: string) {
  const [closures, setClosures] = useState<Closures>(new Map())

  const refetch = useCallback(async () => {
    const { data } = await supabase
      .from('gym_closures')
      .select('date, reason')
      .gte('date', fromDate)
      .order('date')
    if (data) setClosures(new Map(data.map((c) => [c.date as string, c.reason as string | null])))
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
