-- Let each signed-in client manage only their own optional email delivery preferences.
-- Server-side campaign workers continue to use service_role.
GRANT SELECT, INSERT, UPDATE ON TABLE public.daily_email_preferences TO authenticated;
DROP POLICY IF EXISTS "Users manage own daily email preferences" ON public.daily_email_preferences;
CREATE POLICY "Users manage own daily email preferences"
  ON public.daily_email_preferences
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
