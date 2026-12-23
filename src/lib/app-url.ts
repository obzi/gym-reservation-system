/** Cesta, na které aplikace běží, bez lomítka na konci: "/gym-reservation-system" nebo "". */
export const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, '')

/** Úplná adresa stránky aplikace, například pro odkaz v e-mailu. */
export const appUrl = (path = '/') => `${window.location.origin}${BASE_PATH}${path}`
