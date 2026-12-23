import { format, parseISO } from 'date-fns'
import { cs } from 'date-fns/locale'
import { translateError } from '../lib/errors'
import { useToast } from '../lib/toast'
import type { Reservation } from '../types'
import { ConfirmSheet } from './ConfirmSheet'

interface Props {
  reservation: Reservation
  onCancel: (id: string) => Promise<{ error: { message: string } | null }>
  onClose: () => void
}

export function CancelReservationSheet({ reservation: r, onCancel, onClose }: Props) {
  const toast = useToast()

  const confirm = async () => {
    const { error } = await onCancel(r.id)
    if (error) toast(translateError(error.message), 'error')
    else toast('Rezervace zrušena')
    onClose()
  }

  return (
    <ConfirmSheet title="Moje rezervace" confirmLabel="Zrušit rezervaci" cancelLabel="Nechat" onConfirm={confirm} onClose={onClose}>
      <p className="text-base text-theme-text">
        {format(parseISO(r.date), 'EEEE d. MMMM', { locale: cs })}<br />
        <strong className="text-2xl tabular-nums">{r.start_time.slice(0, 5)}–{r.end_time.slice(0, 5)}</strong>
      </p>
    </ConfirmSheet>
  )
}
