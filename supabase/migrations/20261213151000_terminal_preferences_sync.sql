-- Durable cross-device terminal preferences. All rows are owned by one Auth user.
CREATE TABLE IF NOT EXISTS public.bb_terminal_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  selected_symbol text,
  timeframe text NOT NULL DEFAULT '5m'
    CHECK (timeframe IN ('1m','5m','15m','30m','1h','4h','1d','1w','1M')),
  favorites text[] NOT NULL DEFAULT ARRAY[]::text[]
    CHECK (cardinality(favorites) <= 100),
  sound_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bb_terminal_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_terminal_preferences FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own terminal preferences" ON public.bb_terminal_preferences;
CREATE POLICY "Users read own terminal preferences"
  ON public.bb_terminal_preferences FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users create own terminal preferences" ON public.bb_terminal_preferences;
CREATE POLICY "Users create own terminal preferences"
  ON public.bb_terminal_preferences FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users update own terminal preferences" ON public.bb_terminal_preferences;
CREATE POLICY "Users update own terminal preferences"
  ON public.bb_terminal_preferences FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users delete own terminal preferences" ON public.bb_terminal_preferences;
CREATE POLICY "Users delete own terminal preferences"
  ON public.bb_terminal_preferences FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

REVOKE ALL ON TABLE public.bb_terminal_preferences FROM anon, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bb_terminal_preferences TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_catalog.pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'bb_terminal_preferences'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bb_terminal_preferences;
  END IF;
END
$$;
