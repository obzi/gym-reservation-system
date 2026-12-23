import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
}

/** Panel vyjíždějící zdola, na počítači okno uprostřed. Zavře ho i Esc a klepnutí vedle. */
export function Sheet({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className="m-0 mt-auto w-full max-w-none max-h-[90dvh] rounded-t-3xl md:m-auto md:max-w-md md:rounded-3xl bg-theme-surface text-theme-text backdrop:bg-black/50"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Zavřít okno" className="size-11 -mr-2 grid place-items-center rounded-full text-theme-secondary hover:bg-theme-hover">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
