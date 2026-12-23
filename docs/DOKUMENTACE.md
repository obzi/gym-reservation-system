# Dokumentace – Rezervace posilovny

Webová aplikace, ve které si pozvaní lidé rezervují čas v posilovně s omezenou kapacitou. Každý vidí, kdo a kdy cvičí, a najde si volné místo. Správce řídí uživatele, pozvánky a pravidla.

- **Produkce:** <https://obzi.github.io/gym-reservation-system/>
- **Návrh nového vzhledu:** [REDESIGN.md](REDESIGN.md)

Popisuje stav databáze po migraci `011_restrict_access.sql`.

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
      Zavřené a zamčené dny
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
      Světlý a tmavý motiv
    Administrace
      Všechny rezervace
      Uživatelé
      Pozvánky
      Zavřené dny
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
    ZD(Zavřít a otevřít dny)
  end

  N --> R & P & H
  U --> J & M & K & V & Z
  A -->|vše, co uživatel| U
  A --> ZC & ZD & SU & PO & NA
```

| Akce | Návštěvník | Uživatel | Deaktivovaný | Admin |
|---|:-:|:-:|:-:|:-:|
| Přihlásit se | ✓ | ✓ | ✓ | ✓ |
| Prohlížet kalendář | – | ✓ | ✓ | ✓ |
| Vytvořit rezervaci | – | ✓ | – | ✓ |
| Zrušit vlastní rezervaci | – | ✓ | ✓ | ✓ |
| Zrušit cizí rezervaci | – | – | – | ✓ |
| Zavřít nebo otevřít den | – | – | – | ✓ |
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
  M["/moje – Moje rezervace"]
  P["/profil – Profil"]
  A["/admin – Správa"]

  L -->|správné údaje| K
  L -->|Zapomenuté heslo| Z
  Z -->|odkaz z e-mailu| N
  N --> K
  R -->|platná pozvánka| K
  K <-->|navigace| M
  K <-->|navigace| P
  K <-->|navigace, jen admin| A
  P -->|odhlášení| L
```

Navigace je na mobilu dole, na počítači vlevo. Neznámá adresa vede na `/`. Na `/admin` se bez role admina nedá dostat.

### Od pozvánky k účtu

```mermaid
sequenceDiagram
  actor A as Admin
  actor N as Nový člověk
  participant W as Aplikace
  participant S as Supabase
  A->>W: Správa → Pozvánky → Vytvořit (24 h, 48 h, 7 dní)
  W->>S: uloží token s platností
  A->>N: pošle zkopírovaný odkaz
  N->>W: otevře odkaz, vyplní jméno, e-mail a heslo
  W->>S: check_invite: je token platný?
  alt vypršel nebo neexistuje
    W-->>N: Pozvánka vypršela, kontaktuj správce
  else platí
    W->>S: vytvoří účet, přiloží token
    S->>S: trigger token znovu ověří a založí profil s rolí user
    W-->>N: přihlášený uživatel vidí kalendář
  end
```

Pozvánka se použitím nespotřebuje, do vypršení se přes ni může registrovat víc lidí.

Platnost hlídá databáze, bez pozvánky účet nevznikne ani přímým voláním API. Platí to i pro ruční přidání v Supabase (Authentication → Users): místo něj použij pozvánku.

### Vytvoření rezervace

```mermaid
flowchart TD
  S([Chci si zacvičit]) --> K{Vím kdy?}
  K -->|ne| R[Tlačítko Rezervovat] --> F[Aplikace najde první volný termín]
  K -->|ano| D[Vyberu den a klepnu do osy na čas]
  D --> X{Je den otevřený?}
  X -->|zavřeno| X1[Den je šrafovaný i s důvodem]
  X -->|zamčeno| X2[Den ukazuje, odkdy půjde rezervovat]
  X -->|ano| M
  F --> M[Panel s předvyplněným začátkem]
  M --> T[Upravím začátek a délku,<br/>nedostupné délky jsou přeškrtnuté]
  T --> P[Rezervovat]
  P --> DB{Databáze ověří<br/>všechna pravidla}
  DB -->|zamítne| E[Důvod se ukáže přímo v panelu]
  E --> T
  DB -->|povolí| OK([Rezervace je v kalendáři u všech])
```

Nejkratší cesta: **klepnout na čas → Rezervovat**. Předvybraná je hodina, nebo nejdelší kratší doba, která se vejde.

### Zrušení rezervace

```mermaid
flowchart LR
  subgraph Uživatel
    U1[Klepnu na svou rezervaci<br/>v kalendáři nebo v Moje] --> U2[Zrušit rezervaci] --> U3([Místo je volné])
  end
  subgraph Admin
    A1[Správa → Rezervace] --> A2[Ikona koše a potvrzení] --> A3([Místo je volné]) --> A4[E-mail původnímu majiteli]
  end
```

Uživatel může zrušit rezervaci, dokud neskončila.

### Zavření posilovny

```mermaid
sequenceDiagram
  actor A as Admin
  participant W as Aplikace
  participant D as Databáze
  actor Z as Zákazníci
  A->>W: Správa → Zavřené dny: od, do, celý den nebo čas, důvod
  W->>D: admin_close_days
  D->>D: zamkne dny, nikdo nemůže přidat rezervaci
  alt na dny jsou rezervace
    D-->>W: seznam rezervací, nic se nezměnilo
    W-->>A: Tyto rezervace se smažou a zákazníkům přijde e-mail
    alt Nezavírat
      A->>W: konec, vše zůstává
    else Zavřít a zrušit
      W->>D: admin_close_days s ID potvrzených rezervací
      Note over D: přibyla mezitím další? zeptá se znovu
      D->>D: zavře dny a smaže rezervace
      D->>Z: každému jeden e-mail se všemi termíny a důvodem
      D-->>W: počet zrušených a odeslaných
    end
  else dny jsou prázdné
    D->>D: zavře dny
  end
```

- Zavřít jde celý den, nebo jen čas od–do. Při více dnech platí čas pro každý z nich.
- Zavření na čas zruší jen rezervace, které do něj zasahují. Den může mít víc zavřených úseků.
- Zavřít jde dnešek a budoucnost, najednou nejvýš rok.
- Při zavření dneška zůstanou rezervace, které už skončily.
- Otevřením dne se zrušené rezervace neobnoví.
- Když e-maily nejsou nastavené, dny se zavřou a admin dostane upozornění, že zákazníky musí informovat sám.

### Další úkoly krok za krokem

| Chci… | Cesta |
|---|---|
| Změnit jméno | Profil → jméno → Uložit |
| Obnovit heslo | Přihlášení → Zapomenuté heslo → e-mail → odkaz → nové heslo |
| Přepnout motiv | Profil → Podle systému / Světlý / Tmavý |
| Zobrazit své termíny | Moje |
| Zopakovat minulou rezervaci | Moje → Rezervovat znovu → den → Rezervovat |
| Přidat aplikaci na plochu | Profil → Přidat do telefonu, návod je na `/instalace` i bez přihlášení |
| Najít uživatele nebo rezervaci | Správa → Uživatelé nebo Rezervace → hledání |
| Zavřít posilovnu | Správa → Zavřené dny → od, do, celý den nebo čas → Zavřít |
| Pozvat člověka | Správa → Pozvánky → platnost → Vytvořit → Kopírovat |
| Pozastavit uživatele | Správa → Uživatelé → ikona postavy s křížkem |
| Změnit kapacitu nebo otevírací dobu | Správa → Nastavení → Uložit |

### Životní cyklus rezervace

```mermaid
stateDiagram-v2
  [*] --> Nadcházející: create_reservation
  Nadcházející --> Probíhá: nastal začátek
  Probíhá --> Proběhlá: nastal konec
  Nadcházející --> [*]: zruší majitel, admin nebo zavření dne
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
- Den ani čas rezervace nesmí být zavřený.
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
  PROFILES |o--o{ GYM_CLOSURES : "zavřel"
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
  GYM_CLOSURES {
    uuid id PK
    date date
    time start_time "prázdné = celý den"
    time end_time
    text reason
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
| `admin_close_days` | admin | zavře dny, zruší rezervace a pošle e-maily |
| `admin_delete_user` | admin | smaže profil i účet |
| `admin_list_users` | admin | seznam uživatelů včetně e-mailů |
| `check_invite` | kdokoli | ověří jednu pozvánku |
| `handle_new_user` | trigger | ověří pozvánku a založí profil |
| `protect_profile_columns` | trigger | uživatel si smí měnit jen jméno |
| `reject_reservation_on_closed_day` | trigger | odmítne rezervaci na zavřený den nebo čas |
| `is_admin` | ostatní funkce | ověření role |
| `send_cancellation_email` | ostatní funkce | předá e-mail Edge Function |

**Kdo co vidí:** přihlášený vidí jména a rezervace všech, e-maily jen svůj. E-maily ostatních a pozvánky vidí pouze admin. Nepřihlášený nepřečte nic kromě `health_check`.

## 7. Kalendář a řazení do sloupců

Kalendář je časová osa, rezervace jsou souvislé bloky. Každý den má tolik sloupců, kolik lidí může cvičit současně. Kdo je ve kterém, určuje [`assignColumns`](../src/lib/columns.ts):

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

Zelený blok je moje rezervace, šedý cizí. Proužek pod číslem dne ukazuje, jaká část kapacity je obsazená. Zavřený den nebo čas je šrafovaný.

## 8. Mapa kódu

```
src/
  App.tsx                  směrování a ochrana stránek
  pages/                   přihlášení, registrace, nové heslo, kalendář, moje, profil, správa
  components/
    AppShell.tsx           navigace
    DayStrip.tsx           pruh dní se stavem a obsazeností
    Timeline.tsx           časová osa s bloky, den i týden
    BookingSheet.tsx       výběr začátku a délky
    Admin*.tsx             jednotlivé záložky správy
    AuthCard.tsx           karta pro přihlášení a registraci
    Sheet, ConfirmSheet    panel a potvrzení nevratné akce
  hooks/                   práce se Supabase, motiv, přejetí prstem
  lib/
    columns.ts             řazení do sloupců
    availability.ts        kontrola kapacity a vlastního překryvu
    calendar.ts            stav dne, volné začátky, obsazenost
    app-url.ts             adresa, na které aplikace běží
    install.ts             přidání na plochu telefonu
    search.ts              hledání bez diakritiky
    errors.ts              české znění chyb Supabase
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
| `src/lib/calendar.test.ts` | zavřené a zamčené dny, volné začátky |
| `src/lib/lib.test.ts` | sloty, délky, kapacita, kontrola nastavení |
| `supabase/tests/migrations.test.ts` | pravidla rezervací, zavřené dny, registrace a oprávnění proti skutečnému PostgreSQL (PGlite) |
| `supabase/tests/email.test.ts` | obsah e-mailu |

Testy migrací nahrazují části Supabase (Auth, Vault, `pg_net`) zjednodušenými verzemi. Komponenty a souběh dvou požadavků automaticky pokryté nejsou.

## 10. Provoz

**Nasazení klienta:** push do `main` sestaví aplikaci a publikuje ji do větve `gh-pages`. Databáze a Edge Function se tím **nenasazují**.

Stejný kód jde nasadit i na Cloudflare Pages, nastavení je v [README](../README.md).

**Nasazení databáze:** nové soubory z `supabase/migrations` spusť v pořadí v SQL Editoru. E-maily potřebují ve Vaultu `project_url` a `notify_secret`, postup je v hlavičce migrace 007.

**Nasazení e-mailů:**

```bash
supabase functions deploy notify-cancellation --project-ref <PROJECT_REF>
supabase secrets set GMAIL_USER=… GMAIL_APP_PASSWORD=… NOTIFY_SECRET=… --project-ref <PROJECT_REF>
```

| Tajný údaj | Kde |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | GitHub Secrets a místní `.env` |
| `SUPABASE_SERVICE_ROLE_KEY` | GitHub Secrets (udržování databáze v chodu) |
| `project_url`, `notify_secret` | Supabase Vault |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `NOTIFY_SECRET` | secrets Edge Function; `NOTIFY_SECRET` je stejná hodnota jako `notify_secret` ve Vaultu |

Klíč `service_role` obchází všechna oprávnění. Nikdy nepatří do repozitáře ani do proměnné s předponou `VITE_`.

## 11. Známá omezení

- O odeslání e-mailu aplikace ví jen to, že byl předán k odeslání. Jestli dorazil, se pozná v logu Edge Function.
- Klepnutí do časové osy nejde nahradit klávesnicí. Stejného výsledku se dosáhne tlačítkem Rezervovat a posunem začátku.
- Obrazovka Moje ukazuje jen posledních 14 dní.

Další plány jsou v [návrhu redesignu](REDESIGN.md).
