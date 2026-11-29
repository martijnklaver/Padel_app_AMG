# Livegang Haarlem Boys — nog te doen

Stand 29 november 2026. Gedaan: migraties `20261129`, `20261130_link_players_to_accounts` en
`20261201_geld_app`; Supabase Authentication (aanmelden uit, Site URL en Redirect URLs, SMTP via Resend);
Vercel-projecten `haarlemboys` (Root Directory `home`, haarlemboys.nl + www) en `padel-app-amg`
(Root Directory leeg, padel.haarlemboys.nl).

> Let op: de padelapp staat live mét login. Tot stap 1 en 2 klaar zijn kan niemand erin.

## 1. Spelers uitnodigen
Supabase → **Authentication → Users → Add user → Send invitation**, voor elke speler. Begin met jezelf
en test de link: je kiest op haarlemboys.nl een wachtwoord.

## 2. Accounts aan spelers koppelen
Supabase → **SQL Editor → New query** (namen precies zoals in de padelapp):

```sql
UPDATE public.players p SET user_id = u.id
FROM auth.users u
WHERE (p.name, u.email) IN (
  ('Naam1', 'naam1@voorbeeld.nl'),
  ('Naam2', 'naam2@voorbeeld.nl'),
  ('Naam3', 'naam3@voorbeeld.nl'),
  ('Naam4', 'naam4@voorbeeld.nl'),
  ('Naam5', 'naam5@voorbeeld.nl')
);

-- controle
SELECT p.name, u.email FROM public.players p LEFT JOIN auth.users u ON u.id = p.user_id ORDER BY p.name;
```

## 3. Moneys met de boys online zetten
- Supabase → SQL Editor: voer de nieuwe migraties van de geld-app uit die nog niet gedraaid zijn
  (alles in `supabase/migrations/` met een datum na `20261201_geld_app.sql`).
- Supabase → SQL Editor: het importscript uit `supabase/imports/` (staat alleen lokaal, niet in git)
  zet de lijst uit WieBetaaltWat over. Onderaan toont het de saldi; vergelijk die met WieBetaaltWat.
- Vercel → **Add New… → Project** → zelfde repository, Root Directory `geld`,
  Environment Variables `VITE_SUPABASE_URL` en `VITE_SUPABASE_ANON_KEY` (zelfde als de padelapp).
- Project → **Settings → Domains → Add Domain**: `moneys.haarlemboys.nl`.

## 4. Als laatste: database op slot
Pas als iedereen kan inloggen: voer `supabase/migrations/20261130_02_require_login.sql` uit in de SQL Editor.
Daarna kan niemand zonder account nog gegevens lezen of wijzigen.
