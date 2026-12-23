const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Hledá bez ohledu na velikost písmen a diakritiku. Prázdné hledání najde vše. */
export function matchesSearch(search: string, ...fields: string[]): boolean {
  const wanted = normalize(search.trim())
  return fields.some((field) => normalize(field).includes(wanted))
}
