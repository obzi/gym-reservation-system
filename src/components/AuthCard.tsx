import type { ReactNode } from 'react'

/** Karta uprostřed obrazovky pro přihlášení, registraci a heslo. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center bg-theme-bg text-theme-text px-4 py-6">
      <div className="bg-theme-surface p-6 sm:p-8 rounded-2xl border border-theme-border w-full max-w-sm">
        <h1 className="text-2xl font-bold text-center mb-6">{title}</h1>
        {children}
      </div>
    </main>
  )
}

export function AuthError({ children }: { children: ReactNode }) {
  return <p role="alert" className="text-sm font-medium text-danger">{children}</p>
}
