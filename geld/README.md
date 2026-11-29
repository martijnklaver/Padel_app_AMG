# Moneys met de boys — moneys.haarlemboys.nl

Gezamenlijke uitgaven bijhouden en verrekenen, voor de spelers van Haarlem Boys.
Mobile-first, Nederlands, alle bedragen in euro.

## Lokaal draaien

```
npm --prefix geld install
npm --prefix geld run dev     # http://localhost:5181 (leest ../.env)
npm --prefix geld test        # unit tests verdeel- en verrekenlogica
```

**Demo-modus:** open `http://localhost:5181/?demo`. Dan draait de app op nep-data in je browser
(localStorage), met de demo-lijst "Weekend Ardennen" (4 deelnemers, 15 transacties) en een
padel-lijst met een eerdere verrekening. Werkt alleen lokaal (`npm run dev`), nooit in productie.

## Eenmalig instellen

1. Startpagina en login instellen (zie `../home/README.md`).
2. In Supabase uitvoeren, in deze volgorde (na `20261130_link_players_to_accounts.sql`):
   `supabase/migrations/20261201_geld_app.sql` en `supabase/migrations/20261202_geld_extra.sql`
   (de tweede maakt ook de privé-opslag "geld" voor bonnetjes en omslagfoto's aan).
3. Vercel: nieuw project op deze repository, Root Directory `geld`, "Include files outside the root
   directory" aan, env-variabelen `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY`, domein `moneys.haarlemboys.nl`.

## Wat er nu in zit (fase 1 + 2)

- Lijsten met naam, emoji, deelnemers, archiveren; overzicht met jouw saldo per lijst
- Transacties: **uitgave**, **inkomst** (negatieve uitgave, bv. borg terug) en **overboeking**
- Verdelen: **gelijk**, **delen** (×2, ×1,5…), **exacte bedragen** (met live "nog te verdelen" en "+rest"), **procenten** (moet 100% zijn)
- Verdeelsjablonen per lijst (bv. "Zonder Joep"), met één tik toe te passen
- Rekenmachine in het bedragveld: `12,50+8,20`, `3×4,50`, `(10+5)/2`
- Saldi, en **verrekenen** met zo min mogelijk betalingen; per betaling "markeer betaald"; delen via WhatsApp/sms/mail (Web Share API, anders naar het klembord)
- Geschiedenis van verrekeningen; laatste verrekening terugdraaien zolang er nog niets betaald is
- Transacties dupliceren, activiteitenlog per lijst, realtime bijwerken als een ander iets wijzigt

## Fase 3 + 4

- **Categorieën** met icoon (Dinertjes & Drankjes, Padel & Play, Vakantie & Vervoer, Kado's & Kaartjes, Boodschappen & Bites, Overig & Ongein) plus eigen categorieën per lijst. Oude categorieën (uitjes, vervoer, verblijf) vallen automatisch onder hun opvolger; bij een nieuwe uitgave raadt de app de categorie uit de omschrijving
- **Bonnetjes**: foto's bij een transactie (camera of fotobibliotheek, verkleind tot max. 1600 px), en een tab **Foto's** met alle bonnetjes van de lijst
- **Zoeken en filteren** op tekst (ook op naam en bedrag), categorie, deelnemer en periode, over alle periodes heen
- **Inzichten**: totaal uitgegeven, verdeling per categorie en per deelnemer betaald tegenover aandeel
- **Export**: CSV (opent goed in Excel) en een overzicht om af te drukken of als PDF te bewaren
- **Terugkerende transacties** (elke week/maand); de app maakt ze aan bij het openen, haalt gemiste keren in, pauzeren en stoppen via de instellingen
- **Munt-modus** per lijst (bv. 1 munt = € 3,20): bedragen invoeren als aantal munten
- **Emoji-reacties** op transacties en een **omslagfoto** per lijst

Bewust (nog) niet: web push-notificaties en offline invoer (pas zinvol als de app live staat),
dark mode (de padelapp en startpagina hebben het ook niet; dan liever alle drie tegelijk) en een
apart profielscherm (naam en foto beheer je al in de padelapp).

## Gemaakte keuzes

| Onderwerp | Keuze | Waarom |
|---|---|---|
| Techniek | Vite + React + TypeScript + Tailwind (geen Next.js) | Zelfde opzet als de padelapp en startpagina; geen server nodig |
| Inloggen | Gedeelde login van de startpagina (e-mail + wachtwoord, cookie voor `.haarlemboys.nl`) in plaats van magic link | Eén login voor alle apps |
| Gebruikers | Bestaande tabel `players` (naam + foto), gekoppeld via `players.user_id` | Geen dubbele profielen |
| Deelnemers | Alleen de spelers; geen losse gasten, geen uitnodigingslink/QR | Besloten groep van 5 |
| Zichtbaarheid | Alle ingelogde spelers zien en bewerken alle lijsten | Keuze van de groep |
| Tabellen | Voorvoegsel `geld_` (`geld_lists`, `geld_transactions`, …) | Gedeelde database met de padelapp |
| Bedragen | Hele centen (integer), ook in de database | Geen afrondingsfouten |
| Afronding | Grootste-rest-methode: restcenten naar wie het grootste stukje miste, gelijkspel op volgorde in de lijst | Som klopt altijd exact en is herhaalbaar |
| Opslaan | Via databasefuncties (`geld_save_transaction`, `geld_settle`, …) | Transactie + verdeling in één keer, activiteitenlog altijd gevuld, controles in de database |
| Verrekenen | Snapshot: alle open transacties krijgen `settlement_id` en staan vast; nieuwe transacties starten een nieuwe periode. De database controleert dat het betaalplan iedereen op 0 zet | Zoals gevraagd; voorkomt een verouderd plan |
| "Jouw saldo" | Saldo lopende periode + nog niet betaalde betalingen uit eerdere verrekeningen | Laat zien wat je echt nog moet krijgen/betalen |
| Verrekende transacties | Alleen-lezen (wel dupliceren) | Snapshot blijft kloppen |
| Deelnemer verwijderen | Kan alleen als hij nergens in voorkomt | Saldi blijven kloppen |

| Categorieën | Zes vaste in de app, eigen categorieën per lijst in `geld_categories`; vaste kleur per categorie uit een palet dat ook bij kleurenblindheid te onderscheiden is | Herkenbaar in elke lijst |
| Inzichten | Een dunne verdeelbalk met een lijst eronder in plaats van een donut | Bedragen per categorie zijn zo beter te vergelijken |
| Bonnetjes | Privé-opslag (bucket `geld`), getoond via tijdelijke links van een uur | Bonnetjes zijn niet openbaar |
| Terugkerend | Keer *n* valt op startdatum + *n* × interval (31 jan → 28 feb → 31 mrt); gaat een keer mis, dan wordt de regel gepauzeerd en staat dat in het activiteitenlog | Geen verschuivende datums, nooit half aangemaakt |
| PDF | Afdrukoverzicht met "Bewaar als PDF" van de browser | Geen extra bibliotheek nodig |
