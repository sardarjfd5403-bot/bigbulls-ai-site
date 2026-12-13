-- Reconstruct the legacy paper-account table that predates the tracked
-- migration chain. Production already contains this table; it was created
-- before the first repository migration and is therefore required by clean
-- local/staging replays.
CREATE TABLE IF NOT EXISTS public.bb_paper_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  account_state jsonb NOT NULL DEFAULT '{"day":"","balance":10000,"history":[],"positions":[],"autoEnabled":false,"dailyRealized":0,"emergencyStop":false}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bb_paper_accounts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "paper account owner insert" ON public.bb_paper_accounts;
CREATE POLICY "paper account owner insert"
  ON public.bb_paper_accounts FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "paper account owner update" ON public.bb_paper_accounts;
CREATE POLICY "paper account owner update"
  ON public.bb_paper_accounts FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "paper account owner or admin read" ON public.bb_paper_accounts;
CREATE POLICY "paper account owner or admin read"
  ON public.bb_paper_accounts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_bigbulls_admin()));
GRANT SELECT, INSERT, UPDATE ON public.bb_paper_accounts TO authenticated;
