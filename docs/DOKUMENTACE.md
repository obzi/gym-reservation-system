# Dokumentace – Rezervace posilovny

Webová aplikace, ve které si pozvaní lidé rezervují čas v posilovně s omezenou kapacitou. Každý vidí, kdo a kdy cvičí, a najde si volné místo. Správce řídí uživatele, pozvánky a pravidla.

- **Produkce:** <https://obzi.github.io/gym-reservation-system/>
- **Návrh nového vzhledu:** [REDESIGN.md](REDESIGN.md)

Popisuje stav databáze po migraci `006_hardening.sql`.

## Obsah

1. [Myšlenková mapa](#1-myšlenková-mapa)
2. [Kdo co může](#2-kdo-co-může)
3. [Cesty uživatele](#3-cesty-uživatele)
4. [Pravidla rezervací](#4-pravidla-rezervací)
5. [Architektura](#5-architektura)
6. [Datový model](#6-datový-model)
7. [Kalendář a řazení do sloupců](#7-kalendář-a-řazení-do-sloupců)
8. [Mapa kódu](#8-mapa-kódu)
9. [Testy](#9-testy)
10. [Provoz](#10-provoz)
11. [Známá omezení](#11-známá-omezení)

## 1. Myšlenková mapa

```mermaid
mindmap
  root((Posilovna))
    Kalendář
      Týden na počítači
      Den na mobilu
      Přejetí prstem mezi dny
      Změny v reálném čase
    Rezervace
      Vytvoření
      Zrušení vlastní
      Kontrola kapacity
    Účet
      Registrace pozvánkou
      Přihlášení
      Obnova hesla
      Změna jména
      Tři barevné motivy
    Administrace
      Všechny rezervace
      Uživatelé
      Pozvánky
      Nastavení posilovny
    Provoz
      GitHub Pages
      Supabase
      E-maily přes Gmail
      Udržování databáze v chodu
```

## 2. Kdo co může

```mermaid
flowchart LR
  N([Návštěvník])
  U([Uživatel])
  A([Admin])

  subgraph Účet
    R(Registrovat se pozvánkou)
    P(Přihlásit se)
    H(Obnovit heslo)
    J(Změnit své jméno)
    M(Přepnout motiv)
  end
  subgraph Rezervace
    K(Prohlížet kalendář)
    V(Vytvořit rezervaci)
    Z(Zrušit svou rezervaci)
  end
  subgraph Administrace
    ZC(Zrušit cizí rezervaci)
    SU(Deaktivovat nebo smazat uživatele)
    PO(Vytvořit a smazat pozvánku)
    NA(Změnit nastavení posilovny)
  end

  N --> R & P & H
  U --> J & M & K & V & Z
  A -->|vše, co uživatel| U
  A --> ZC & SU & PO & NA
```

| Akce | Návštěvník | Uživatel | Deaktivovaný | Admin |
|---|:-:|:-:|:-:|:-:|
| Přihlásit se | ✓ | ✓ | ✓ | ✓ |
| Prohlížet kalendář | – | ✓ | ✓ | ✓ |
| Vytvořit rezervaci | – | ✓ | – | ✓ |
| Zrušit vlastní rezervaci | – | ✓ | ✓ | ✓ |
| Zrušit cizí rezervaci | – | – | – | ✓ |
| Spravovat uživatele, pozvánky a nastavení | – | – | – | ✓ |

## 3. Cesty uživatele

### Mapa obrazovek

```mermaid
flowchart TD
  L["/ – Přihlášení"]
  Z["Zapomenuté heslo"]
  N["Nové heslo"]
  R["/register?token=… – Registrace"]
  K["/ – Kalendář"]
  A["/admin – Administrace"]

  L -->|správné údaje| K
  L -->|Zapomenuté heslo| Z
  Z -->|odkaz z e-mailu| N
  N --> K
  R -->|platná pozvánka| K
  K -->|jen admin| A
  A -->|šipka zpět| K
  K -->|odhlášení| L
```

Neznámá adresa vede na `/`. Na `/admin` se bez role admina nedá dostat.

### Od pozvánky k účtu

```mermaid
sequenceDiagram
  actor A as Admin
  actor N as Nový člověk
  participant W as Aplikace
  participant S as Supabase
  A->>W: Admin → Pozvánky → Vygenerovat (24 h, 48 h, 7 dní)
  W->>S: uloží token s platností
  A->>N: pošle zkopírovaný odkaz
  N->>W: otevře odkaz, vyplní jméno, e-mail a heslo
  W->>S: je token platný?
  alt vypršel nebo neexistuje
    W-->>N: Pozvánka vypršela, kontaktuj správce
  else platí
    W->>S: vytvoří účet
    S->>S: trigger založí profil s rolí user
    W-->>N: přihlášený uživatel vidí kalendář
  end
```

Pozvánka se použitím nespotřebuje, do vypršení se přes ni může registrovat víc lidí.

### Vytvoření rezervace

```mermaid
flowchart TD
  S([Chci si zacvičit]) --> D[Najdu den a čas v kalendáři]
  D --> K{Na co klepnu?}
  K -->|uplynulý čas| X1[Nic se nestane]
  K -->|plný slot| X2[Hláška: slot je plný]
  K -->|svou rezervaci| ZR[Nabídka zrušení]
  K -->|volný slot| M[Okno Nová rezervace]
  M --> T[Zvolím délku]
  T --> C{Je v celém rozsahu místo<br/>a nemám tam jinou rezervaci?}
  C -->|ne| T
  C -->|ano| P[Potvrdit]
  P --> DB{Databáze ověří<br/>všechna pravidla}
  DB -->|zamítne| E[Okno se zavře a zobrazí se důvod]
  E --> D
  DB -->|povolí| OK([Rezervace je v kalendáři u všech])
```

Nejkratší cesta: **klepnout na slot → vybrat délku → Potvrdit**.

### Zrušení rezervace

```mermaid
flowchart LR
  subgraph Uživatel
    U1[Klepnu na svou rezervaci] --> U2[Ano, zrušit] --> U3([Místo je volné])
  end
  subgraph Admin
    A1[Admin → Rezervace] --> A2[Ikona koše] --> A3([Místo je volné]) --> A4[E-mail původnímu majiteli]
  end
```

Uživatel zruší rezervaci klepnutím na slot, který ještě nezačal. Admin ji v seznamu ruší bez potvrzení.

### Další úkoly krok za krokem

| Chci… | Cesta |
|---|---|
| Změnit jméno | Kalendář → tužka → nové jméno → Uložit |
| Obnovit heslo | Přihlášení → Zapomenuté heslo → e-mail → odkaz → nové heslo |
| Přepnout motiv | Kalendář → slunce / monitor / měsíc |
| Pozvat člověka | Admin → Pozvánky → platnost → Vygenerovat → Kopírovat |
| Pozastavit uživatele | Admin → Uživatelé → ikona postavy s křížkem |
| Změnit kapacitu nebo otevírací dobu | Admin → Nastavení → Uložit |

### Životní cyklus rezervace

```mermaid
stateDiagram-v2
  [*] --> Nadcházející: create_reservation
  Nadcházející --> Probíhá: nastal začátek
  Probíhá --> Proběhlá: nastal konec
  Nadcházející --> [*]: zruší majitel nebo admin
  Probíhá --> [*]: zruší majitel nebo admin
  Proběhlá --> [*]: smazání uživatele
```

Stav se neukládá, vyplývá z času. Zrušení řádek smaže, historie zrušených rezervací neexistuje.

## 4. Pravidla rezervací

Závazně je kontroluje databázová funkce `create_reservation`. Klient je kontroluje také, ale jen proto, aby člověk dostal odpověď hned.

| Pravidlo | Výchozí hodnota | Nastavení |
|---|---|---|
| Nejvíc lidí současně | 3 | `max_overlap` |
| Jak daleko dopředu | 3 dny včetně dneška | `max_advance_days` |
| Otevírací doba | 7:00–22:00 | `opening_*`, `closing_*` |
| Délka slotu | 15 min | `slot_minutes` |
| Délka rezervace | 15–120 min | `min_duration_minutes`, `max_duration_minutes` |

Neměnná pravidla:

- Uživatel musí být aktivní.
- Rezervace nesmí začínat v minulosti. „Dnes“ se počítá v pražském čase.
- Začátek i konec musí ležet na hranici slotu, počítáno od otevření.
- Vlastní rezervace se nesmí překrývat, navazovat na sebe můžou.

Změna nastavení se netýká existujících rezervací.

## 5. Architektura

```mermaid
flowchart LR
  subgraph GitHub
    Repo[Repozitář] -->|push do main| CI[Actions: build] --> Pages[GitHub Pages]
    Cron[Actions: každé 3 dny]
  end
  subgraph Prohlížeč
    App[React aplikace]
  end
  subgraph Supabase
    Auth[Auth]
    DB[(PostgreSQL<br/>RLS a funkce)]
    RT[Realtime]
    EF[Edge Function<br/>notify-cancellation]
  end
  Pages --> App
  App -->|přihlášení| Auth
  App -->|čtení, RPC| DB
  DB --> RT -->|změny rezervací| App
  DB -->|pg_net| EF -->|SMTP| Gmail[Gmail]
  Cron -->|udržuje projekt aktivní| DB
```

Vlastní server neexistuje. Prohlížeč mluví přímo se Supabase, takže **bezpečnost stojí na databázi**: na Row Level Security a na funkcích `security definer`. Kontrola v Reactu není ochrana.

| Vrstva | Technologie |
|---|---|
| Klient | React 19, TypeScript, Vite, React Router |
| Vzhled | Tailwind CSS 4, motivy přes CSS proměnné, ikony lucide |
| Data | Supabase (PostgreSQL, Auth, Realtime, Edge Functions) |
| Testy | Vitest, PGlite |

### Co se stane po potvrzení rezervace

```mermaid
sequenceDiagram
  actor U as Jakub
  participant W as Jakubův prohlížeč
  participant D as Databáze
  participant V as Vojtěchův prohlížeč
  U->>W: Potvrdit
  W->>D: create_reservation(datum, od, do)
  D->>D: ověří uživatele, čas a délku
  D->>D: zamkne den a ověří kapacitu
  alt pravidlo porušeno
    D-->>W: { error: důvod }
    W-->>U: hláška
  else v pořádku
    D-->>W: { success: true }
    W->>D: načte týden znovu
    D-->>V: Realtime: rezervace se změnily
    V->>D: načte týden znovu
  end
```

## 6. Datový model

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "má profil"
  PROFILES ||--o{ RESERVATIONS : "vytváří"
  PROFILES |o--o{ INVITE_TOKENS : "vystavil"
  PROFILES {
    uuid id PK
    text email
    text display_name
    text role "user | admin"
    boolean active
  }
  RESERVATIONS {
    uuid id PK
    uuid user_id FK
    date date
    time start_time
    time end_time
    timestamptz created_at
  }
  INVITE_TOKENS {
    uuid id PK
    uuid token
    timestamptz expires_at
    uuid created_by FK
    timestamptz created_at
  }
  GYM_SETTINGS {
    int id PK "vždy 1"
    int max_overlap
    int max_advance_days
    int opening_hour
    int opening_minute
    int closing_hour
    int closing_minute
    int slot_minutes
    int min_duration_minutes
    int max_duration_minutes
  }
  HEALTH_CHECK {
    int id PK "vždy 1"
    timestamptz checked_at
  }
```

Smazání profilu smaže i jeho rezervace. Pozvánky zůstanou, jen bez autora.

| Funkce | Volá | Účel |
|---|---|---|
| `create_reservation` | uživatel | jediná cesta, jak vytvořit rezervaci |
| `admin_cancel_reservation` | admin | zruší rezervaci a pošle e-mail |
| `admin_delete_user` | admin | smaže profil i účet |
| `handle_new_user` | trigger | založí profil po registraci |
| `protect_profile_columns` | trigger | uživatel si smí měnit jen jméno |
| `is_admin` | ostatní funkce | ověření role |

## 7. Kalendář a řazení do sloupců

Slot má tolik sloupců, kolik lidí může cvičit současně. Kdo je ve kterém, určuje [`assignColumns`](../src/lib/columns.ts):

1. Navazující rezervace jednoho člověka se spojí do bloku.
2. Bloky se seřadí podle začátku, při shodě podle ID uživatele.
3. Každý blok dostane první volný sloupec zleva a **drží ho až do konce**.

```mermaid
gantt
  title Vojtěch má dvě navazující rezervace a zůstává ve sloupci 2
  dateFormat HH:mm
  axisFormat %H:%M
  section Sloupec 1
  Jakub :11:45, 12:45
  Giesl :13:00, 14:30
  section Sloupec 2
  Vojtěch :12:00, 12:45
  Vojtěch (navazující) :12:45, 13:00
  Matyas :13:45, 15:30
```

Dřív se každá rezervace řadila zvlášť. Druhá Vojtěchova rezervace proto ve 12:45 přeskočila do sloupce, který uvolnil Jakub. Po pauze začíná člověk znovu v prvním volném sloupci.

Barva jména se počítá z ID uživatele, takže je všude stejná. Barva času ukazuje obsazenost: bez barvy volno, zelená jeden člověk, žlutá částečně obsazeno, červená plno.

## 8. Mapa kódu

```
src/
  App.tsx                  směrování a ochrana stránek
  pages/                   přihlášení, registrace, nové heslo, kalendář, administrace
  components/
    WeeklyGrid.tsx         týden (počítač) a den (mobil), zrušení rezervace
    ReservationModal.tsx   výběr délky a potvrzení
    ThemeSwitcher.tsx
  hooks/                   práce se Supabase, motiv, přejetí prstem
  lib/
    columns.ts             řazení do sloupců
    availability.ts        kontrola kapacity a vlastního překryvu
    settings.ts            výchozí nastavení a jeho kontrola
    constants.ts           výpočty s časem
supabase/
  migrations/              schéma databáze, spouští se v pořadí
  functions/               e-mail o zrušení
  tests/                   testy migrací a e-mailu
migrate.js, migration_to_new_supabase.sql   jednorázový přesun mezi projekty Supabase
```

## 9. Testy

```bash
npm test        # vše
npm run lint
npm run build   # včetně kontroly typů
```

| Soubor | Co hlídá |
|---|---|
| `src/lib/columns.test.ts` | stálé sloupce, žádné překrytí, nejmenší možný počet sloupců |
| `src/lib/lib.test.ts` | sloty, délky, kapacita, kontrola nastavení |
| `supabase/tests/migrations.test.ts` | pravidla rezervací a oprávnění proti skutečnému PostgreSQL (PGlite) |
| `supabase/tests/email.test.ts` | obsah e-mailu |

Testy migrací nahrazují části Supabase (Auth, Vault, `pg_net`) zjednodušenými verzemi. Komponenty a souběh dvou požadavků automaticky pokryté nejsou.

## 10. Provoz

**Nasazení klienta:** push do `main` sestaví aplikaci a publikuje ji do větve `gh-pages`. Databáze a Edge Function se tím **nenasazují**.

**Nasazení databáze:** nové soubory z `supabase/migrations` spusť v pořadí v SQL Editoru. Migrace 006 potřebuje ve Vaultu `project_url` a `service_role_key`, postup je v její hlavičce.

**Nasazení e-mailů:**

```bash
supabase functions deploy notify-cancellation --project-ref <PROJECT_REF>
supabase secrets set GMAIL_USER=… GMAIL_APP_PASSWORD=… --project-ref <PROJECT_REF>
```

| Tajný údaj | Kde |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | GitHub Secrets a místní `.env` |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Secrets (udržování databáze v chodu) |
| `project_url`, `service_role_key` | Supabase Vault |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | secrets Edge Function |

Klíč `service_role` obchází všechna oprávnění. Nikdy nepatří do repozitáře ani do proměnné s předponou `VITE_`.

## 11. Známá omezení

- Dny za hranicí rezervací vypadají jako volné, důvod se člověk dozví až po potvrzení.
- Chyba se zobrazí nad kalendářem, takže při odrolování není vidět.
- Některé chyby přihlášení jsou anglicky (text přichází ze Supabase).
- Admin ruší rezervaci bez potvrzení a může smazat i sám sebe.
- Kalendář se nedá ovládat klávesnicí.

Většinu z nich řeší [návrh redesignu](REDESIGN.md).
