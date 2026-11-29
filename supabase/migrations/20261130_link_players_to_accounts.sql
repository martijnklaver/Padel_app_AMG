-- Login voor de Haarlem Boys-apps: koppel elk account aan een speler.
--
-- Stap 1 (nu): kolom players.user_id + ingelogde spelers mogen de spelerslijst
-- lezen (nodig voor "Ingelogd als …" op de startpagina). De bestaande
-- anon-regels blijven voorlopig staan, zodat de padelapp zonder login blijft
-- werken. In stap 2 gaan die dicht.

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL;

DROP POLICY IF EXISTS "authenticated_read_players" ON public.players;
CREATE POLICY "authenticated_read_players" ON public.players
  FOR SELECT TO authenticated USING (true);

-- Koppelen, nadat de spelers hun uitnodiging hebben ontvangen
-- (Authentication → Users → Invite user). Vul per speler het e-mailadres in:
--
-- UPDATE public.players p SET user_id = u.id
--   FROM auth.users u
--   WHERE p.name = 'Kay' AND u.email = 'kay@voorbeeld.nl';
--
-- Controle:
-- SELECT p.name, u.email FROM public.players p LEFT JOIN auth.users u ON u.id = p.user_id ORDER BY p.name;
