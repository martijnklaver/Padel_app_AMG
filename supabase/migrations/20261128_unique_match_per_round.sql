-- Voorkomt dat dezelfde wedstrijd twee keer wordt ingevoerd, bijvoorbeeld
-- vanaf een telefoon waar nog een oude stand van de sessie open stond.
--
-- Een wedstrijd is uniek per sessie + ronde + koppel van team 1. Een speler
-- kan in één ronde maar in één wedstrijd zitten, dus dat koppel bepaalt de
-- wedstrijd. least/greatest maakt de volgorde binnen het koppel niet uit.
--
-- Veilig om opnieuw uit te voeren.

-- ─── Stap 1 (alleen bekijken): bestaande dubbele wedstrijden ───────────────
-- Draai deze SELECT eerst los om te zien of er dubbelen zijn. De unieke index
-- in stap 3 kan alleen worden aangemaakt als er geen dubbelen meer zijn.
--
-- SELECT session_id, round_number,
--        least(team1_p1, team1_p2) AS speler_a,
--        greatest(team1_p1, team1_p2) AS speler_b,
--        count(*) AS aantal,
--        array_agg(id ORDER BY created_at) AS match_ids,
--        array_agg(score_team1 || '-' || score_team2 ORDER BY created_at) AS scores
-- FROM public.matches
-- GROUP BY 1, 2, 3, 4
-- HAVING count(*) > 1;

-- ─── Stap 2: dubbelen opruimen ─────────────────────────────────────────────
-- Houdt per wedstrijd de EERST ingevoerde uitslag en verwijdert de latere
-- dubbelen (inclusief hun poppers, via ON DELETE CASCADE).
DELETE FROM public.matches m
USING (
  SELECT id,
         row_number() OVER (
           PARTITION BY session_id, round_number,
                        least(team1_p1, team1_p2), greatest(team1_p1, team1_p2)
           ORDER BY created_at, id
         ) AS rn
  FROM public.matches
) d
WHERE m.id = d.id
  AND d.rn > 1;

-- ─── Stap 3: de database laat geen dubbele wedstrijd meer toe ──────────────
CREATE UNIQUE INDEX IF NOT EXISTS uq_matches_session_round_team1
  ON public.matches (
    session_id,
    round_number,
    least(team1_p1, team1_p2),
    greatest(team1_p1, team1_p2)
  );
