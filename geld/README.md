# Wie betaalt wat — geld.haarlemboys.nl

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
2. In Supabase uitvoeren: `supabase/migrations/20261201_geld_app.sql` (na `20261130_link_players_to_accounts.sql`).
3. Vercel: nieuw project op deze repository, Root Directory `geld`, "Include files outside the root
   directory" aan, env-variabelen `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY`, domein `geld.haarlemboys.nl`.

## Wat er nu in zit (fase 1 + 2)

- Lijsten met naam, emoji, deelnemers, archiveren; overzicht met jouw saldo per lijst
- Transacties: **uitgave**, **inkomst** (negatieve uitgave, bv. borg terug) en **overboeking**
- Verdelen: **gelijk**, **delen** (×2, ×1,5…), **exacte bedragen** (met live "nog te verdelen" en "+rest"), **procenten** (moet 100% zijn)
- Verdeelsjablonen per lijst (bv. "Zonder Joep"), met één tik toe te passen
- Rekenmachine in het bedragveld: `12,50+8,20`, `3×4,50`, `(10+5)/2`
- Saldi, en **verrekenen** met zo min mogelijk betalingen; per betaling "markeer betaald"; delen via WhatsApp/sms/mail (Web Share API, anders naar het klembord)
- Geschiedenis van verrekeningen; laatste verrekening terugdraaien zolang er nog niets betaald is
- Transacties dupliceren, activiteitenlog per lijst, realtime bijwerken als een ander iets wijzigt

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

## Nog niet gebouwd (fase 3 en 4)

Categorieën, bonnetjes/foto's en fotobibliotheek, zoeken en filteren, inzichten (grafieken),
export (CSV/PDF), terugkerende transacties, web push-notificaties, offline invoer, munt-modus,
dark mode, omslagfoto per lijst. De kolom `category` staat al klaar in `geld_transactions`.
