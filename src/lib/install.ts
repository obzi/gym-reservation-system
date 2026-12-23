import { useSyncExternalStore } from 'react'

/** Událost, kterou Chrome a Edge nabízejí instalaci. TypeScript ji nezná. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
}

let promptEvent: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

const setPrompt = (event: InstallPromptEvent | null) => {
  promptEvent = event
  listeners.forEach((notify) => notify())
}

// Událost přijde hned po načtení, dřív než si někdo otevře Profil.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  setPrompt(e as InstallPromptEvent)
})
window.addEventListener('appinstalled', () => setPrompt(null))

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

/** Funkce, která nabídne instalaci, nebo null, když to prohlížeč neumí. */
export function useInstallPrompt() {
  const event = useSyncExternalStore(subscribe, () => promptEvent)
  return event && (async () => {
    await event.prompt()
    setPrompt(null) // výzvu jde použít jen jednou
  })
}

export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches

// iPad se hlásí jako Mac, pozná se podle dotykové obrazovky.
export const isIos = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
