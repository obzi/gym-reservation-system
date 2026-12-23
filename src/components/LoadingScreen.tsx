import { useEffect, useState } from 'react'

const SLOW_AFTER_MS = 8000

/** Úvodní načítání. Když selže nebo se vleče, nabídne nový pokus místo nekonečného čekání. */
export function LoadingScreen({ failed }: { failed: boolean }) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!failed) return
    const reload = () => window.location.reload()
    window.addEventListener('online', reload)
    return () => window.removeEventListener('online', reload)
  }, [failed])

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-theme-bg px-4 text-center">
      <p role="status" className="text-theme-secondary">
        {failed ? 'Nepodařilo se spojit se serverem. Zkontroluj připojení.' : slow ? 'Načítání trvá déle než obvykle...' : 'Načítám...'}
      </p>
      {(failed || slow) && (
        <button onClick={() => window.location.reload()} className="btn btn-primary">Zkusit znovu</button>
      )}
    </main>
  )
}
