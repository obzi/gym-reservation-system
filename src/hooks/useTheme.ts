import { useState, useEffect } from 'react'

export type Theme = 'light' | 'dim' | 'dark'

const STORAGE_KEY = 'gym-theme'

function getSavedTheme(): Theme {
  return (localStorage.getItem(STORAGE_KEY) as Theme | null) || 'light'
}

/** Volá se i při startu aplikace, aby motiv platil na všech stránkách. */
export function applyTheme(theme: Theme = getSavedTheme()) {
  const root = document.documentElement
  root.classList.remove('light', 'dim', 'dark')
  root.classList.add(theme)
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getSavedTheme)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, theme)
    applyTheme(theme)
  }, [theme])

  return { theme, setTheme }
}
