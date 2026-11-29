# Haarlem Boys — startpagina

Startpagina op `haarlemboys.nl` met inloggen, "wachtwoord vergeten" en tegels naar de apps.
De login wordt bewaard in een cookie voor heel `.haarlemboys.nl` (zie `../shared/authStorage.js`),
zodat je daarna ook in `padel.` en `moneys.haarlemboys.nl` bent ingelogd.

## Lokaal draaien

```
npm --prefix home install
npm --prefix home run dev   # http://localhost:5180 (leest ../.env)
```

## Eenmalig instellen

**Vercel** — nieuw project op dezelfde repository:
- Root Directory: `home`
- "Include files outside the root directory": aan (voor `../shared`)
- Environment variables: `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` (zelfde als de padelapp)

**Supabase → Authentication**
- Sign In / Providers → Email: "Allow new users to sign up" **uit** (alleen uitgenodigde spelers)
- URL Configuration → Site URL: `https://haarlemboys.nl`
- URL Configuration → Redirect URLs: `https://haarlemboys.nl/**`, `https://*.haarlemboys.nl/**`, `http://localhost:5180/**`
- SMTP Settings: eigen verzender (bv. Resend) — de ingebouwde mail verstuurt maar een paar mails per uur
- Users → Invite user: per speler een uitnodiging; de link opent de startpagina waar ze hun wachtwoord kiezen

**Database** — voer `supabase/migrations/20261130_link_players_to_accounts.sql` uit en koppel daarna
per speler het account (voorbeeld staat onderaan dat bestand).
