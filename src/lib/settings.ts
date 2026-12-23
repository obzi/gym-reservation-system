export interface GymSettings {
  max_overlap: number
  max_advance_days: number
  opening_hour: number
  opening_minute: number
  closing_hour: number
  closing_minute: number
  slot_minutes: number
  min_duration_minutes: number
  max_duration_minutes: number
}

export const DEFAULT_SETTINGS: GymSettings = {
  max_overlap: 3,
  max_advance_days: 3,
  opening_hour: 7,
  opening_minute: 0,
  closing_hour: 22,
  closing_minute: 0,
  slot_minutes: 15,
  min_duration_minutes: 15,
  max_duration_minutes: 120,
}

/** Vrátí popis chyby, nebo null, když je nastavení v pořádku. */
export function validateSettings(s: GymSettings): string | null {
  if (!Object.values(s).every(Number.isInteger)) return 'Všechny hodnoty musí být celá čísla'
  if (s.max_overlap < 1) return 'Na slot musí být povolena alespoň 1 osoba'
  if (s.max_advance_days < 1) return 'Rezervace musí být možná alespoň na 1 den'
  if (s.slot_minutes < 5 || s.slot_minutes > 60) return 'Délka slotu musí být 5 až 60 minut'
  if (s.min_duration_minutes < 5) return 'Min. délka rezervace musí být alespoň 5 minut'
  if (s.max_duration_minutes < s.min_duration_minutes) return 'Max. délka rezervace nesmí být kratší než minimální'
  const opening = s.opening_hour * 60 + s.opening_minute
  const closing = s.closing_hour * 60 + s.closing_minute
  if (closing > 24 * 60) return 'Zavřít lze nejpozději ve 24:00'
  if (opening >= closing) return 'Otevření musí být před zavřením'
  return null
}
