/** Český tvar podle počtu: 1 rezervace, 2–4 rezervace, 5+ rezervací. */
export function plural(count: number, one: string, few: string, many: string): string {
  return `${count} ${count === 1 ? one : count >= 2 && count <= 4 ? few : many}`
}
