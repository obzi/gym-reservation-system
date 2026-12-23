import { useState, useEffect, useCallback, useId, useRef } from 'react'
import { supabase } from '../lib/supabase'
import type { Reservation } from '../types'

export function useReservations(startDate: string, endDate: string) {
  const [reservations, setReservations] = useState<Reservation[]>([])
  // Na jedné obrazovce může být hook vícekrát, každý potřebuje vlastní kanál.
  const channelId = useId()
  const latestRequest = useRef(0)

  const fetchReservations = useCallback(async () => {
    const request = ++latestRequest.current
    const { data } = await supabase
      .from('reservations')
      .select('*, profile:profiles(display_name)')
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date')
      .order('start_time')

    // Při rychlém listování může dřívější odpověď dorazit až po novější.
    if (data && request === latestRequest.current) {
      const mapped = data.map((r) => ({
        ...r,
        profile: r.profile ? { display_name: (r.profile as { display_name: string }).display_name } : undefined,
      }))
      setReservations(mapped as unknown as Reservation[])
    }
  }, [startDate, endDate])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- stav se mění až po odpovědi serveru
    fetchReservations()

    const channel = supabase
      .channel(`reservations-changes-${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => {
        fetchReservations()
      })
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [fetchReservations, channelId])

  const createReservation = async (date: string, startTime: string, endTime: string) => {
    const { data, error } = await supabase.rpc('create_reservation', {
      p_date: date,
      p_start_time: startTime,
      p_end_time: endTime,
    })
    if (error) return { error }
    if (data && typeof data === 'object' && 'error' in data) {
      return { error: { message: (data as { error: string }).error } }
    }
    await fetchReservations()
    return { error: null }
  }

  const cancelReservation = async (id: string) => {
    const { error } = await supabase
      .from('reservations')
      .delete()
      .eq('id', id)
    if (!error) await fetchReservations()
    return { error }
  }

  const adminCancelReservation = async (id: string) => {
    const { error } = await supabase.rpc('admin_cancel_reservation', {
      p_reservation_id: id,
    })
    if (!error) await fetchReservations()
    return { error }
  }

  return { reservations, refetch: fetchReservations, createReservation, cancelReservation, adminCancelReservation }
}
