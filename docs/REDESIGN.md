# Návrh redesignu

> **Stav:** kroky 1 až 4 jsou hotové, zbývá krok 5 a drobnosti uvedené níže. Skica ukazuje původní návrh, aplikace se v detailech liší.

![Návrh tří mobilních obrazovek: den, nová rezervace, moje rezervace](redesign-mobil.svg)

## Hlavní myšlenka

Dnes aplikace ukazuje **tabulku slotů**. Člověk ale přichází s otázkou **„kdy mám jít?“**. Nový vzhled má odpovědět bez rolování a rezervaci zvládnout na tři klepnutí jednou rukou.

## Co dnes překáží

| Problém | Důsledek | Návrh |
|---|---|---|
| Jméno se opakuje v každém 15min řádku | Hodina vypadá jako čtyři rezervace | Jeden souvislý blok se jménem a časem |
| Celý den je asi 60 řádků | Hodně rolování | Časová osa, která se otevře na aktuálním čase |
| Dvě řady šipek nad sebou (týden a den) | Zabírají místo a pletou se | Jeden pruh se dny |
| Nedostupné dny vypadají volně | Chyba až po potvrzení | Zamčené dny jsou zašedlé s popiskem „od pátku“ |
| Vlastní rezervace je jen tučně | Musím ji hledat | Výrazná barva a obrazovka Moje rezervace |
| Zrušení je schované pod klepnutím na slot | Kdo to neví, nenajde to | Tlačítko Zrušit u rezervace |
| Barevné jméno i barevný čas | Barvy soutěží o pozornost | Barva znamená jedinou věc: moje, nebo cizí |
| Přepínač motivu a tužka v hlavičce | Zřídka používané prvky na nejlepším místě | Přesun do Profilu |
| Hlášky nad kalendářem | Po odrolování nejsou vidět | Oznámení u spodního okraje |

## Struktura

```mermaid
flowchart LR
  subgraph "Spodní lišta"
    K[Kalendář]
    M[Moje rezervace]
    P[Profil]
    A[Správa – jen admin]
  end
  K --> N[Nová rezervace]
  M --> Z[Zrušit s možností Vrátit]
  M --> N
  P --> P1[Jméno, motiv, odhlášení]
  A --> A1[Uživatelé, pozvánky, nastavení]
```

Na počítači se lišta přesune doleva a kalendář ukáže celý týden vedle sebe.

## Obrazovky

**1. Kalendář.** Nahoře pruh dní s ukazatelem obsazenosti. Pod ním karta s mou nejbližší rezervací a časová osa s bloky lidí. Čára ukazuje aktuální čas. Klepnutí do volného místa předvyplní začátek, tlačítko „Rezervovat“ nabídne nejbližší volný termín.

**2. Nová rezervace.** Panel vyjede zdola, kalendář zůstane vidět. Délka se volí tlačítky 30, 45, 60 a 90 minut místo rozbalovacího seznamu. Délky, které se nevejdou, jsou neaktivní i s důvodem. Panel rovnou ukáže, **kdo tam bude také**.

**3. Moje rezervace.** Nadcházející nahoře, minulé pod nimi. U každé je Zrušit; místo dotazu „Opravdu?“ se na pár sekund objeví Vrátit. Přibude „Rezervovat znovu“ pro stejný čas jiný den.

**4. Správa.** Přehled dneška, u uživatelů hledání. Nevratné akce vyžadují potvrzení. Nastavení má živý náhled, jak bude den vypadat.

## Nejkratší cesta k rezervaci

```mermaid
flowchart LR
  subgraph Dnes
    d1[Najít den] --> d2[Rolovat sloty] --> d3[Klepnout] --> d4[Rozbalit délky] --> d5[Vybrat] --> d6[Potvrdit]
  end
  subgraph Návrh
    n1[Klepnout do volného místa] --> n2[Délka] --> n3[Rezervovat]
  end
```

## Vizuální styl

| Prvek | Světlý | Tmavý |
|---|---|---|
| Pozadí | `#F6F7F4` | `#121512` |
| Plocha | `#FFFFFF` | `#1C211D` |
| Text | `#1B211C` | `#EEF2EC` |
| Akcent: moje a hlavní akce | `#1F6B45` | `#6FCF97` |
| Cizí rezervace | `#E3E8E1` | `#2B322C` |
| Plno a rušení | `#B3402E` | `#F08A78` |

- **Písmo:** Inter, časy s číslicemi stejné šířky. Nejmenší text 13 px, dnes je v tabulce 11 px.
- **Dotykové plochy:** alespoň 44 × 44 px. Dnešní řádek má 32 px.
- **Motivy:** Podle systému, Světlý, Tmavý. „Tlumený“ má dnes ikonu monitoru, kterou lidé čtou jako „podle systému“.
- **Přístupnost:** kontrast alespoň 4,5 : 1, ovládání klávesnicí, stav vyjádřený i textem, nejen barvou.

## Postup po krocích

Každý krok jde nasadit samostatně.

| Krok | Obsah | Přínos | Stav |
|---|---|---|---|
| 1 | Oznámení dole, zamčené dny, české chyby, potvrzení v administraci | vysoký | hotovo |
| 2 | Souvislé bloky místo opakovaných jmen, nové barvy | vysoký | hotovo |
| 3 | Panel nové rezervace s tlačítky délek | vysoký | hotovo |
| 4 | Spodní lišta, Moje rezervace, Profil | střední | hotovo |
| 5 | Nová Správa, instalace na plochu telefonu | střední | zbývá |

Navíc proti návrhu přibyly **zavřené dny** ve Správě.

Co se od návrhu liší nebo zbývá:

- **Zrušení místo „Vrátit“ vyžaduje potvrzení.** Odložené zrušení by se neprovedlo, kdyby člověk aplikaci hned zavřel.
- **„Rezervovat znovu“** v minulých rezervacích zatím chybí.
- **Karta s nejbližší rezervací** v kalendáři zatím chybí, nahrazuje ji obrazovka Moje.
- **Správa** má nové barvy a potvrzování, ale původní rozvržení. Přehled dneška, hledání a náhled nastavení patří do kroku 5.

## K rozhodnutí

1. Mají všichni dál vidět jména ostatních, nebo stačí počet lidí?
2. Má být počet rezervací na osobu a den omezený?
3. Chcete čekací listinu na plné termíny? Vyžaduje změnu databáze a oznámení.
