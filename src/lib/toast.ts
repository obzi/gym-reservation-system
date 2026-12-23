import { createContext, useContext } from 'react'

export type ShowToast = (message: string, kind?: 'info' | 'error') => void

export const ToastContext = createContext<ShowToast>(() => {})

export const useToast = () => useContext(ToastContext)
