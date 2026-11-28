-- Wie serveert er per ronde? Wordt gezet door 'Wie serveert?' in de app.
-- Daardoor ziet elke telefoon wie er serveert, en telt de serveerbonus
-- (wie minder vaak serveerde, maakt iets meer kans) voor alle telefoons mee.
ALTER TABLE public.schedule
  ADD COLUMN IF NOT EXISTS server_id uuid REFERENCES public.players(id) ON DELETE SET NULL;
