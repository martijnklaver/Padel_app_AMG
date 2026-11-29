-- Moneys met de boys (moneys.haarlemboys.nl) — fase 3 en 4
--
-- Categorieën, bonnetjes (foto's), emoji-reacties, terugkerende transacties,
-- munt-modus en een omslagfoto per lijst. Na 20261201_geld_app.sql uitvoeren.

-- ── Lijsten: omslagfoto en munt-modus ────────────────────────────────────────
ALTER TABLE public.geld_lists ADD COLUMN IF NOT EXISTS cover_path text;
ALTER TABLE public.geld_lists ADD COLUMN IF NOT EXISTS coin_cents integer; -- null = uit; bv. 320 = € 3,20 per munt
ALTER TABLE public.geld_lists ADD COLUMN IF NOT EXISTS coin_name text;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'geld_lists_coin_cents_check') THEN
    ALTER TABLE public.geld_lists ADD CONSTRAINT geld_lists_coin_cents_check CHECK (coin_cents IS NULL OR coin_cents > 0);
  END IF;
END $$;

-- ── Nieuwe tabellen ──────────────────────────────────────────────────────────
-- Eigen categorieën per lijst (de standaardcategorieën staan in de app)
CREATE TABLE IF NOT EXISTS public.geld_categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id     uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (length(trim(name)) > 0),
  icon        text NOT NULL DEFAULT '🏷️',
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Bonnetjes: het bestand staat in storage-bucket "geld"
CREATE TABLE IF NOT EXISTS public.geld_attachments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id  uuid NOT NULL REFERENCES public.geld_transactions(id) ON DELETE CASCADE,
  path            text NOT NULL,
  created_by      uuid REFERENCES public.players(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.geld_reactions (
  transaction_id  uuid NOT NULL REFERENCES public.geld_transactions(id) ON DELETE CASCADE,
  player_id       uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  emoji           text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (transaction_id, player_id, emoji)
);

-- Terugkerende transacties: "tx" is een transactie zoals geld_save_transaction
-- hem verwacht (zonder id en datum). Keer n valt op start_date + n × interval,
-- zodat "elke maand op de 31e" netjes de laatste dag van kortere maanden pakt.
CREATE TABLE IF NOT EXISTS public.geld_recurring (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id     uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  every       text NOT NULL CHECK (every IN ('week', 'month')),
  start_date  date NOT NULL,
  runs        integer NOT NULL DEFAULT 0, -- hoeveel keer al aangemaakt
  next_date   date NOT NULL,
  tx          jsonb NOT NULL,
  active      boolean NOT NULL DEFAULT true,
  created_by  uuid REFERENCES public.players(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS geld_categories_list_idx ON public.geld_categories (list_id);
CREATE INDEX IF NOT EXISTS geld_attachments_tx_idx ON public.geld_attachments (transaction_id);
CREATE INDEX IF NOT EXISTS geld_reactions_tx_idx ON public.geld_reactions (transaction_id);
CREATE INDEX IF NOT EXISTS geld_recurring_due_idx ON public.geld_recurring (next_date) WHERE active;

-- ── Toegang en realtime (zelfde regels als de rest van de geld-app) ──────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['geld_categories', 'geld_attachments', 'geld_reactions', 'geld_recurring']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "authenticated_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "authenticated_all" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
       AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- ── Opslag voor bonnetjes en omslagfoto's (privé, alleen ingelogde spelers) ──
INSERT INTO storage.buckets (id, name, public)
VALUES ('geld', 'geld', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "geld_files_select" ON storage.objects;
DROP POLICY IF EXISTS "geld_files_insert" ON storage.objects;
DROP POLICY IF EXISTS "geld_files_update" ON storage.objects;
DROP POLICY IF EXISTS "geld_files_delete" ON storage.objects;
CREATE POLICY "geld_files_select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'geld');
CREATE POLICY "geld_files_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'geld');
CREATE POLICY "geld_files_update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'geld');
CREATE POLICY "geld_files_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'geld');

-- ── Transactie opslaan, nu met categorie ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.geld_save_transaction(p jsonb)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_id      uuid := nullif(p->>'id', '')::uuid;
  v_list    uuid := (p->>'list_id')::uuid;
  v_type    text := p->>'type';
  v_amount  integer := (p->>'amount_cents')::integer;
  v_payer   uuid := (p->>'payer_id')::uuid;
  v_to      uuid := nullif(p->>'to_id', '')::uuid;
  v_cat     text := nullif(p->>'category', '');
  v_sum     integer;
  v_old     public.geld_transactions;
BEGIN
  IF v_type = 'transfer' THEN
    p := jsonb_set(p, '{shares}', '[]'::jsonb);
    v_cat := NULL;
  ELSE
    v_to := NULL;
    SELECT coalesce(sum((s->>'amount_cents')::integer), 0) INTO v_sum FROM jsonb_array_elements(p->'shares') s;
    IF v_sum <> v_amount THEN
      RAISE EXCEPTION 'De verdeling (%) klopt niet met het bedrag (%)', public.geld_euro(v_sum), public.geld_euro(v_amount);
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM (
      SELECT v_payer AS pid UNION ALL SELECT v_to WHERE v_to IS NOT NULL
      UNION ALL SELECT (s->>'player_id')::uuid FROM jsonb_array_elements(p->'shares') s
    ) x WHERE NOT EXISTS (SELECT 1 FROM public.geld_participants gp WHERE gp.list_id = v_list AND gp.player_id = x.pid)
  ) THEN
    RAISE EXCEPTION 'Iemand in deze transactie is geen deelnemer van de lijst';
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.geld_transactions
      (list_id, type, description, amount_cents, date, payer_id, to_id, method, note, category, created_by, updated_by)
    VALUES (v_list, v_type, coalesce(p->>'description', ''), v_amount, coalesce((p->>'date')::date, current_date),
            v_payer, v_to, coalesce(p->>'method', 'equal'), nullif(p->>'note', ''), v_cat, public.geld_me(), public.geld_me())
    RETURNING id INTO v_id;
    PERFORM public.geld_log(v_list, 'add', format('voegde "%s" toe (%s)', coalesce(nullif(p->>'description', ''), 'zonder omschrijving'), public.geld_euro(v_amount)));
  ELSE
    SELECT * INTO v_old FROM public.geld_transactions WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Transactie niet gevonden'; END IF;
    IF v_old.settlement_id IS NOT NULL THEN RAISE EXCEPTION 'Deze transactie is al verrekend'; END IF;
    UPDATE public.geld_transactions SET
      type = v_type, description = coalesce(p->>'description', ''), amount_cents = v_amount,
      date = coalesce((p->>'date')::date, date), payer_id = v_payer, to_id = v_to,
      method = coalesce(p->>'method', 'equal'), note = nullif(p->>'note', ''), category = v_cat,
      updated_by = public.geld_me(), updated_at = now()
    WHERE id = v_id;
    DELETE FROM public.geld_shares WHERE transaction_id = v_id;
    PERFORM public.geld_log(v_list, 'edit', format('wijzigde "%s" (%s)', coalesce(nullif(p->>'description', ''), 'zonder omschrijving'), public.geld_euro(v_amount)));
  END IF;

  INSERT INTO public.geld_shares (transaction_id, player_id, amount_cents, weight)
  SELECT v_id, (s->>'player_id')::uuid, (s->>'amount_cents')::integer, coalesce((s->>'weight')::numeric, 1)
  FROM jsonb_array_elements(p->'shares') s;
  RETURN v_id;
END $$;

-- ── Terugkerende transacties aanmaken die aan de beurt zijn ──────────────────
-- Wordt door de app aangeroepen bij het openen. Haalt achterstand in (max. 60
-- keer per regel) en slaat lijsten over die gearchiveerd zijn. Lukt een regel
-- niet meer (bv. iemand zit niet meer in de lijst), dan wordt hij gepauzeerd.
CREATE OR REPLACE FUNCTION public.geld_run_recurring()
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
  r       public.geld_recurring;
  v_made  integer := 0;
  v_runs  integer;
  v_date  date;
  v_guard integer;
BEGIN
  FOR r IN
    SELECT rc.* FROM public.geld_recurring rc
    JOIN public.geld_lists l ON l.id = rc.list_id
    WHERE rc.active AND NOT l.archived AND rc.next_date <= current_date
    FOR UPDATE OF rc SKIP LOCKED
  LOOP
    v_runs := r.runs;
    v_date := r.next_date;
    v_guard := 0;
    BEGIN
      WHILE v_date <= current_date AND v_guard < 60 LOOP
        PERFORM public.geld_save_transaction(
          (r.tx - 'id') || jsonb_build_object('list_id', r.list_id, 'date', v_date));
        v_made := v_made + 1;
        v_guard := v_guard + 1;
        v_runs := v_runs + 1;
        v_date := CASE r.every
          WHEN 'week' THEN r.start_date + 7 * v_runs
          ELSE (r.start_date + make_interval(months => v_runs))::date
        END;
      END LOOP;
      UPDATE public.geld_recurring SET runs = v_runs, next_date = v_date WHERE id = r.id;
    EXCEPTION WHEN others THEN
      UPDATE public.geld_recurring SET active = false WHERE id = r.id;
      PERFORM public.geld_log(r.list_id, 'recurring', format('terugkerende "%s" gepauzeerd: %s', coalesce(nullif(r.tx->>'description', ''), 'transactie'), SQLERRM));
    END;
  END LOOP;
  RETURN v_made;
END $$;

-- ── Rechten op de (nieuwe) functies: alleen ingelogde spelers ────────────────
DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname LIKE 'geld\_%'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon, public', f.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
  END LOOP;
END $$;
