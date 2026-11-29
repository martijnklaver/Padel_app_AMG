-- Wie betaalt wat (geld.haarlemboys.nl)
--
-- Bedragen altijd in hele centen (integer). Deelnemers zijn spelers uit de
-- bestaande tabel players. Alle ingelogde spelers zien en bewerken alle lijsten.
-- Wijzigingen lopen via functies (RPC's), zodat een transactie met haar
-- verdeling in één keer wordt opgeslagen en het activiteitenlog altijd klopt.
--
-- Na 20261130_link_players_to_accounts.sql uitvoeren.

-- ── Tabellen ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.geld_lists (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(trim(name)) > 0),
  emoji       text NOT NULL DEFAULT '💶',
  archived    boolean NOT NULL DEFAULT false,
  created_by  uuid REFERENCES public.players(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.geld_participants (
  list_id    uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  player_id  uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  position   integer NOT NULL DEFAULT 0, -- vaste volgorde (ook voor afronding)
  PRIMARY KEY (list_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.geld_settlements (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id     uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  created_by  uuid REFERENCES public.players(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.geld_transactions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id        uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  type           text NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
  description    text NOT NULL DEFAULT '',
  amount_cents   integer NOT NULL CHECK (amount_cents > 0),
  date           date NOT NULL DEFAULT current_date,
  payer_id       uuid NOT NULL REFERENCES public.players(id),
  to_id          uuid REFERENCES public.players(id),
  method         text NOT NULL DEFAULT 'equal' CHECK (method IN ('equal', 'shares', 'exact', 'percent')),
  note           text,
  category       text, -- fase 3
  settlement_id  uuid REFERENCES public.geld_settlements(id) ON DELETE SET NULL,
  created_by     uuid REFERENCES public.players(id) ON DELETE SET NULL,
  updated_by     uuid REFERENCES public.players(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (type <> 'transfer' OR (to_id IS NOT NULL AND to_id <> payer_id))
);

CREATE TABLE IF NOT EXISTS public.geld_shares (
  transaction_id  uuid NOT NULL REFERENCES public.geld_transactions(id) ON DELETE CASCADE,
  player_id       uuid NOT NULL REFERENCES public.players(id),
  amount_cents    integer NOT NULL CHECK (amount_cents >= 0),
  weight          numeric NOT NULL DEFAULT 1, -- invoer: 1, delen, centen of procent
  PRIMARY KEY (transaction_id, player_id)
);

CREATE TABLE IF NOT EXISTS public.geld_payments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  settlement_id  uuid NOT NULL REFERENCES public.geld_settlements(id) ON DELETE CASCADE,
  from_id        uuid NOT NULL REFERENCES public.players(id),
  to_id          uuid NOT NULL REFERENCES public.players(id),
  amount_cents   integer NOT NULL CHECK (amount_cents > 0),
  paid_at        timestamptz,
  paid_by        uuid REFERENCES public.players(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.geld_templates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id     uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (length(trim(name)) > 0),
  method      text NOT NULL CHECK (method IN ('equal', 'shares', 'percent')),
  weights     jsonb NOT NULL, -- { "<player_id>": gewicht }
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.geld_activity (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id     uuid NOT NULL REFERENCES public.geld_lists(id) ON DELETE CASCADE,
  actor_id    uuid REFERENCES public.players(id) ON DELETE SET NULL,
  action      text NOT NULL,
  summary     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS geld_transactions_list_idx ON public.geld_transactions (list_id, date DESC);
CREATE INDEX IF NOT EXISTS geld_transactions_settlement_idx ON public.geld_transactions (settlement_id);
CREATE INDEX IF NOT EXISTS geld_settlements_list_idx ON public.geld_settlements (list_id);
CREATE INDEX IF NOT EXISTS geld_payments_settlement_idx ON public.geld_payments (settlement_id);
CREATE INDEX IF NOT EXISTS geld_activity_list_idx ON public.geld_activity (list_id, created_at DESC);

-- ── Toegang: alle ingelogde spelers zien en bewerken alles ───────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['geld_lists', 'geld_participants', 'geld_settlements', 'geld_transactions',
                           'geld_shares', 'geld_payments', 'geld_templates', 'geld_activity']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "authenticated_all" ON public.%I', t);
    EXECUTE format('CREATE POLICY "authenticated_all" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- ── Realtime: wijzigingen van anderen direct zien ────────────────────────────
DO $$
DECLARE t text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH t IN ARRAY ARRAY['geld_lists', 'geld_participants', 'geld_settlements', 'geld_transactions',
                             'geld_shares', 'geld_payments', 'geld_templates']
    LOOP
      IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = t) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
      END IF;
    END LOOP;
  END IF;
END $$;

-- ── Hulpfuncties ─────────────────────────────────────────────────────────────
-- De speler die bij het ingelogde account hoort
CREATE OR REPLACE FUNCTION public.geld_me() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT id FROM public.players WHERE user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.geld_log(p_list uuid, p_action text, p_summary text) RETURNS void
LANGUAGE sql AS $$
  INSERT INTO public.geld_activity (list_id, actor_id, action, summary)
  VALUES (p_list, public.geld_me(), p_action, p_summary)
$$;

CREATE OR REPLACE FUNCTION public.geld_euro(p_cents integer) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT '€ ' || replace(to_char(p_cents / 100.0, 'FM999999990.00'), '.', ',')
$$;

-- ── Lijsten ──────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.geld_create_list(p_name text, p_emoji text, p_participants uuid[])
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  IF coalesce(array_length(p_participants, 1), 0) < 2 THEN
    RAISE EXCEPTION 'Kies minstens twee deelnemers';
  END IF;
  INSERT INTO public.geld_lists (name, emoji, created_by)
  VALUES (trim(p_name), coalesce(nullif(p_emoji, ''), '💶'), public.geld_me())
  RETURNING id INTO v_id;
  INSERT INTO public.geld_participants (list_id, player_id, position)
  SELECT v_id, pid, ord FROM unnest(p_participants) WITH ORDINALITY AS u(pid, ord);
  PERFORM public.geld_log(v_id, 'list', 'maakte de lijst aan');
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.geld_update_list(p_id uuid, p_name text, p_emoji text, p_archived boolean, p_participants uuid[])
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_old public.geld_lists;
  v_used text;
BEGIN
  SELECT * INTO v_old FROM public.geld_lists WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lijst niet gevonden'; END IF;
  IF coalesce(array_length(p_participants, 1), 0) < 2 THEN
    RAISE EXCEPTION 'Een lijst heeft minstens twee deelnemers';
  END IF;
  -- wie in een transactie of betaling voorkomt, kan niet weg
  SELECT string_agg(DISTINCT pl.name, ', ') INTO v_used
  FROM public.geld_participants gp
  JOIN public.players pl ON pl.id = gp.player_id
  WHERE gp.list_id = p_id AND NOT (gp.player_id = ANY (p_participants))
    AND (EXISTS (SELECT 1 FROM public.geld_transactions t WHERE t.list_id = p_id
                 AND (t.payer_id = gp.player_id OR t.to_id = gp.player_id
                      OR EXISTS (SELECT 1 FROM public.geld_shares s WHERE s.transaction_id = t.id AND s.player_id = gp.player_id)))
      OR EXISTS (SELECT 1 FROM public.geld_payments pm JOIN public.geld_settlements st ON st.id = pm.settlement_id
                 WHERE st.list_id = p_id AND (pm.from_id = gp.player_id OR pm.to_id = gp.player_id)));
  IF v_used IS NOT NULL THEN
    RAISE EXCEPTION '% kan niet uit de lijst: komt voor in transacties', v_used;
  END IF;

  UPDATE public.geld_lists
  SET name = trim(p_name), emoji = coalesce(nullif(p_emoji, ''), '💶'), archived = p_archived
  WHERE id = p_id;
  DELETE FROM public.geld_participants WHERE list_id = p_id AND NOT (player_id = ANY (p_participants));
  INSERT INTO public.geld_participants (list_id, player_id, position)
  SELECT p_id, pid, ord FROM unnest(p_participants) WITH ORDINALITY AS u(pid, ord)
  ON CONFLICT (list_id, player_id) DO UPDATE SET position = excluded.position;

  IF v_old.archived <> p_archived THEN
    PERFORM public.geld_log(p_id, 'list', CASE WHEN p_archived THEN 'archiveerde de lijst' ELSE 'haalde de lijst uit het archief' END);
  ELSE
    PERFORM public.geld_log(p_id, 'list', 'wijzigde de lijst');
  END IF;
END $$;

-- ── Transacties ──────────────────────────────────────────────────────────────
-- p = { id?, list_id, type, description, amount_cents, date, payer_id, to_id,
--       method, note, shares: [{ player_id, amount_cents, weight }] }
CREATE OR REPLACE FUNCTION public.geld_save_transaction(p jsonb)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_id      uuid := nullif(p->>'id', '')::uuid;
  v_list    uuid := (p->>'list_id')::uuid;
  v_type    text := p->>'type';
  v_amount  integer := (p->>'amount_cents')::integer;
  v_payer   uuid := (p->>'payer_id')::uuid;
  v_to      uuid := nullif(p->>'to_id', '')::uuid;
  v_sum     integer;
  v_old     public.geld_transactions;
BEGIN
  IF v_type = 'transfer' THEN
    p := jsonb_set(p, '{shares}', '[]'::jsonb);
  ELSE
    v_to := NULL;
    SELECT coalesce(sum((s->>'amount_cents')::integer), 0) INTO v_sum FROM jsonb_array_elements(p->'shares') s;
    IF v_sum <> v_amount THEN
      RAISE EXCEPTION 'De verdeling (%) klopt niet met het bedrag (%)', public.geld_euro(v_sum), public.geld_euro(v_amount);
    END IF;
  END IF;
  -- betaler, ontvanger en iedereen in de verdeling moeten deelnemer zijn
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
      (list_id, type, description, amount_cents, date, payer_id, to_id, method, note, created_by, updated_by)
    VALUES (v_list, v_type, coalesce(p->>'description', ''), v_amount, coalesce((p->>'date')::date, current_date),
            v_payer, v_to, coalesce(p->>'method', 'equal'), nullif(p->>'note', ''), public.geld_me(), public.geld_me())
    RETURNING id INTO v_id;
    PERFORM public.geld_log(v_list, 'add', format('voegde "%s" toe (%s)', coalesce(nullif(p->>'description', ''), 'zonder omschrijving'), public.geld_euro(v_amount)));
  ELSE
    SELECT * INTO v_old FROM public.geld_transactions WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Transactie niet gevonden'; END IF;
    IF v_old.settlement_id IS NOT NULL THEN RAISE EXCEPTION 'Deze transactie is al verrekend'; END IF;
    UPDATE public.geld_transactions SET
      type = v_type, description = coalesce(p->>'description', ''), amount_cents = v_amount,
      date = coalesce((p->>'date')::date, date), payer_id = v_payer, to_id = v_to,
      method = coalesce(p->>'method', 'equal'), note = nullif(p->>'note', ''),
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

CREATE OR REPLACE FUNCTION public.geld_delete_transaction(p_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_old public.geld_transactions;
BEGIN
  SELECT * INTO v_old FROM public.geld_transactions WHERE id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF v_old.settlement_id IS NOT NULL THEN RAISE EXCEPTION 'Deze transactie is al verrekend'; END IF;
  DELETE FROM public.geld_transactions WHERE id = p_id;
  PERFORM public.geld_log(v_old.list_id, 'delete', format('verwijderde "%s" (%s)', coalesce(nullif(v_old.description, ''), 'zonder omschrijving'), public.geld_euro(v_old.amount_cents)));
END $$;

-- ── Verrekenen ───────────────────────────────────────────────────────────────
-- Zet alle nog niet verrekende transacties vast en bewaart het betaalplan.
-- p_payments = [{ from_id, to_id, amount_cents }]
CREATE OR REPLACE FUNCTION public.geld_settle(p_list uuid, p_payments jsonb)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid;
  v_bad integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.geld_transactions WHERE list_id = p_list AND settlement_id IS NULL) THEN
    RAISE EXCEPTION 'Er is niets te verrekenen';
  END IF;
  -- controle: na het betaalplan staat iedereen op 0
  WITH eff AS (
    SELECT t.payer_id AS pid, CASE t.type WHEN 'income' THEN -t.amount_cents ELSE t.amount_cents END AS v
      FROM public.geld_transactions t WHERE t.list_id = p_list AND t.settlement_id IS NULL
    UNION ALL
    SELECT t.to_id, -t.amount_cents FROM public.geld_transactions t
      WHERE t.list_id = p_list AND t.settlement_id IS NULL AND t.type = 'transfer'
    UNION ALL
    SELECT s.player_id, CASE t.type WHEN 'income' THEN s.amount_cents ELSE -s.amount_cents END
      FROM public.geld_shares s JOIN public.geld_transactions t ON t.id = s.transaction_id
      WHERE t.list_id = p_list AND t.settlement_id IS NULL
    UNION ALL
    SELECT (x->>'from_id')::uuid, (x->>'amount_cents')::integer FROM jsonb_array_elements(p_payments) x
    UNION ALL
    SELECT (x->>'to_id')::uuid, -(x->>'amount_cents')::integer FROM jsonb_array_elements(p_payments) x
  )
  SELECT count(*) INTO v_bad FROM (SELECT pid FROM eff GROUP BY pid HAVING sum(v) <> 0) z;
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'Het betaalplan klopt niet meer; ververs de pagina en probeer opnieuw';
  END IF;

  INSERT INTO public.geld_settlements (list_id, created_by) VALUES (p_list, public.geld_me()) RETURNING id INTO v_id;
  INSERT INTO public.geld_payments (settlement_id, from_id, to_id, amount_cents)
  SELECT v_id, (x->>'from_id')::uuid, (x->>'to_id')::uuid, (x->>'amount_cents')::integer
  FROM jsonb_array_elements(p_payments) x;
  UPDATE public.geld_transactions SET settlement_id = v_id WHERE list_id = p_list AND settlement_id IS NULL;
  PERFORM public.geld_log(p_list, 'settle', format('verrekende de lijst (%s betaling%s)',
    jsonb_array_length(p_payments), CASE WHEN jsonb_array_length(p_payments) = 1 THEN '' ELSE 'en' END));
  RETURN v_id;
END $$;

-- Verrekening terugdraaien (alleen als er nog niets als betaald is gemarkeerd)
CREATE OR REPLACE FUNCTION public.geld_undo_settlement(p_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_list uuid;
BEGIN
  SELECT list_id INTO v_list FROM public.geld_settlements WHERE id = p_id;
  IF NOT FOUND THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM public.geld_payments WHERE settlement_id = p_id AND paid_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Er is al een betaling als betaald gemarkeerd';
  END IF;
  UPDATE public.geld_transactions SET settlement_id = NULL WHERE settlement_id = p_id;
  DELETE FROM public.geld_settlements WHERE id = p_id;
  PERFORM public.geld_log(v_list, 'settle', 'draaide een verrekening terug');
END $$;

CREATE OR REPLACE FUNCTION public.geld_set_paid(p_id uuid, p_paid boolean)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_pay public.geld_payments;
  v_list uuid;
  v_from text;
  v_to text;
BEGIN
  UPDATE public.geld_payments
  SET paid_at = CASE WHEN p_paid THEN now() END, paid_by = CASE WHEN p_paid THEN public.geld_me() END
  WHERE id = p_id
  RETURNING * INTO v_pay;
  IF NOT FOUND THEN RAISE EXCEPTION 'Betaling niet gevonden'; END IF;
  SELECT list_id INTO v_list FROM public.geld_settlements WHERE id = v_pay.settlement_id;
  SELECT name INTO v_from FROM public.players WHERE id = v_pay.from_id;
  SELECT name INTO v_to FROM public.players WHERE id = v_pay.to_id;
  PERFORM public.geld_log(v_list, 'paid', format('%s: %s → %s (%s)',
    CASE WHEN p_paid THEN 'markeerde als betaald' ELSE 'zette terug op open' END, v_from, v_to, public.geld_euro(v_pay.amount_cents)));
END $$;

-- ── Rechten op de functies: alleen ingelogde spelers ─────────────────────────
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
