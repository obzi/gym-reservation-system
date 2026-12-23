# Rezervace posilovny

Webová aplikace pro rezervaci posilovny. Invite-only systém s týdenním kalendářem, real-time aktualizacemi a admin panelem.

- [Kompletní dokumentace](docs/DOKUMENTACE.md) – cesty uživatele, diagramy, datový model, provoz
- [Návrh redesignu](docs/REDESIGN.md)

## Tech Stack

- React + Vite + TypeScript
- Tailwind CSS
- Supabase (auth, PostgreSQL, realtime, Edge Functions)
- GitHub Pages (deploy)

## Nastavení Supabase

1. Vytvořte nový projekt na [supabase.com](https://supabase.com)
2. Zapněte rozšíření `pg_net` a v SQL Editoru spusťte postupně **všechny** soubory ze `supabase/migrations`
3. Nastavte **Site URL** v Authentication > URL Configuration na URL vaší aplikace
4. Pro email notifikace:
   - Uložte `project_url` a `notify_secret` do Supabase Vault (postup v hlavičce `007_closed_days.sql`)
   - Deployněte Edge Function `notify-cancellation`
   - Nastavte její secrets `GMAIL_USER`, `GMAIL_APP_PASSWORD` (heslo aplikace z Google účtu) a `NOTIFY_SECRET` (stejná hodnota jako `notify_secret`)

### Vytvoření prvního admin uživatele

Registrace vyžaduje pozvánku. První si vytvořte v SQL Editoru a otevřete `<adresa aplikace>/register?token=<token>`:

```sql
INSERT INTO invite_tokens (expires_at) VALUES (now() + interval '1 day') RETURNING token;
```

Po registraci uživatele nastavte jako admina:

```sql
UPDATE profiles SET role = 'admin' WHERE email = 'vas@email.cz';
```

## Lokální vývoj

```bash
# Naklonovat repo
git clone https://github.com/obzi/gym-reservation-system.git
cd gym-reservation-system

# Nainstalovat závislosti
npm install

# Vytvořit .env soubor
cp .env.example .env
# Vyplnit VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY

# Spustit dev server
npm run dev

# Testy a kontrola kódu
npm test
npm run lint
```

## Deploy na GitHub Pages

1. V repozitáři nastavte GitHub Secrets:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
2. Push do `main` branche automaticky spustí deploy přes GitHub Actions
3. V Settings > Pages nastavte Source na `gh-pages` branch

## Deploy na Cloudflare Pages

Cloudflare sestaví aplikaci z GitHubu po každém pushi do `main`. Aplikace pozná Cloudflare podle proměnné `CF_PAGES` a běží na kořenu domény.

| Nastavení | Hodnota |
|---|---|
| Framework preset | None |
| Build command | `npm run lint && npm test && npm run build` |
| Build output directory | `dist` |
| Proměnné | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

Novou adresu je potřeba přidat i v Supabase: Authentication > URL Configuration (Site URL a Redirect URLs).

## Funkce

- **Kalendář** jako časová osa, týden na počítači a den na mobilu
- **Moje rezervace** a profil se světlým a tmavým motivem
- **Zavřené dny**: admin zavře posilovnu na celý den nebo na určitý čas, dotčené rezervace se po potvrzení zruší a zákazníci dostanou e-mail
- **Max 3 osoby** na jeden slot (server-side validace)
- **Rezervace max 3 dny dopředu** (včetně dnes)
- **Invite-only registrace** přes admin-generované odkazy, hlídá ji databáze
- **Přidání na plochu** telefonu jako aplikace
- **Admin panel**: správa uživatelů, rezervací a pozvánek
- **Email notifikace** při zrušení rezervace adminem
- **Realtime aktualizace** přes Supabase Realtime

## Proměnné prostředí

| Proměnná | Popis |
|---|---|
| `VITE_SUPABASE_URL` | URL vašeho Supabase projektu |
| `VITE_SUPABASE_ANON_KEY` | Anon key Supabase projektu |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `NOTIFY_SECRET` | Odesílání e-mailů (v Supabase Edge Functions secrets) |
