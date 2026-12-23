import { useEffect, useState } from 'react'

export type Theme = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'gym-theme'

function getSavedTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === 'dim') return 'dark' // motiv z původního vzhledu
  return saved === 'light' || saved === 'dark' ? saved : 'system'
}

/** Volá se i při startu aplikace, aby motiv platil na všech stránkách. */
export function applyTheme(theme: Theme = getSavedTheme()) {
  const root = document.documentElement
  root.classList.remove('light', 'dark')
  if (theme !== 'system') root.classList.add(theme)
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getSavedTheme)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, theme)
    applyTheme(theme)
  }, [theme])

  return { theme, setTheme }
}
