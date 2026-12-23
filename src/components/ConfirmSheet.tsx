import { useState, type ReactNode } from 'react'
import { Sheet } from './Sheet'

interface Props {
  title: string
  confirmLabel: string
  cancelLabel?: string
  onConfirm: () => Promise<void>
  onClose: () => void
  children: ReactNode
}

/** Potvrzení nevratné akce. */
export function ConfirmSheet({ title, confirmLabel, cancelLabel = 'Zpět', onConfirm, onClose, children }: Props) {
  const [working, setWorking] = useState(false)

  const confirm = async () => {
    setWorking(true)
    await onConfirm()
    setWorking(false)
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="text-sm text-theme-secondary space-y-3 mb-5">{children}</div>
      <div className="flex flex-col gap-2">
        <button onClick={confirm} disabled={working} className="btn btn-danger">
          {working ? 'Pracuji…' : confirmLabel}
        </button>
        <button onClick={onClose} className="btn btn-quiet">{cancelLabel}</button>
      </div>
    </Sheet>
  )
}
