-- Database alleen nog voor ingelogde spelers.
--
-- LET OP: pas uitvoeren als alle spelers een account hebben en de padelapp met
-- login live staat. Daarna werkt de app niet meer zonder inloggen.
--
-- Na 20261130_link_players_to_accounts.sql uitvoeren.

-- ── Tabellen: alle oude (anon-)regels weg, één regel voor ingelogde spelers ──
DO $$
DECLARE
  t text;
  p record;
BEGIN
  FOREACH t IN ARRAY ARRAY['players', 'sessions', 'matches', 'schedule', 'tournament_settings', 'poppers', 'achievements']
  LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE; -- tabel bestaat niet (meer)
    END IF;
    FOR p IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', p.policyname, t);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "authenticated_all" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- ── Opslag (profielfoto's en sessiefoto's) ───────────────────────────────────
-- Bekijken via de openbare link blijft werken (de buckets zijn publiek);
-- uploaden, vervangen en verwijderen alleen nog als je bent ingelogd.
DO $$
DECLARE
  p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND (policyname ILIKE '%avatar%' OR policyname ILIKE 'session_photos_%')
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', p.policyname);
  END LOOP;
END $$;

CREATE POLICY "hb_photos_select" ON storage.objects
  FOR SELECT USING (bucket_id IN ('avatars', 'session-photos'));
CREATE POLICY "hb_photos_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id IN ('avatars', 'session-photos'));
CREATE POLICY "hb_photos_update" ON storage.objects
  FOR UPDATE TO authenticated USING (bucket_id IN ('avatars', 'session-photos'));
CREATE POLICY "hb_photos_delete" ON storage.objects
  FOR DELETE TO authenticated USING (bucket_id IN ('avatars', 'session-photos'));

-- ── Functies voor uitslagen: niet meer zonder login ──────────────────────────
DO $$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname IN ('save_match_result', 'update_match_result')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon, public', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
  END LOOP;
END $$;

-- Controle: er mag hier geen regel meer voor 'anon' of 'public' staan
-- SELECT tablename, policyname, roles FROM pg_policies WHERE schemaname = 'public' ORDER BY tablename;
