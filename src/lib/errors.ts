const TRANSLATIONS: [RegExp, string][] = [
  [/invalid login credentials/i, 'Nesprávný e-mail nebo heslo'],
  [/email not confirmed/i, 'E-mail ještě není potvrzený'],
  [/database error saving new user/i, 'Účet se nepodařilo vytvořit, pozvánka nejspíš vypršela'],
  [/already registered/i, 'Tento e-mail už je zaregistrovaný'],
  [/different from the old password/i, 'Nové heslo se musí lišit od původního'],
  [/password/i, 'Heslo nesplňuje požadavky, zvol delší nebo složitější'],
  [/rate limit|for security purposes/i, 'Příliš mnoho pokusů, zkus to za chvíli'],
  [/failed to fetch|networkerror|load failed|timed? ?out|abort/i, 'Nepodařilo se spojit se serverem, zkontroluj připojení'],
  [/could not find the (function|table)/i, 'Databáze ještě nemá potřebnou aktualizaci'],
]

/** Přeloží anglické hlášky Supabase. Naše vlastní už česky jsou. */
export function translateError(message: string): string {
  return TRANSLATIONS.find(([pattern]) => pattern.test(message))?.[1] ?? message
}
