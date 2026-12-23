import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type ShowToast } from '../lib/toast'

const VISIBLE_MS = 5000

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; kind: 'info' | 'error' } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = useCallback<ShowToast>((message, kind = 'info') => {
    clearTimeout(timer.current)
    setToast({ message, kind })
    timer.current = setTimeout(() => setToast(null), VISIBLE_MS)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  return (
    <ToastContext value={show}>
      {children}
      <div aria-live="polite" className="fixed inset-x-4 bottom-36 md:bottom-6 z-50 flex justify-center pointer-events-none">
        {toast && (
          <div className={`rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${toast.kind === 'error' ? 'bg-danger text-on-danger' : 'bg-theme-text text-theme-bg'}`}>
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext>
  )
}
