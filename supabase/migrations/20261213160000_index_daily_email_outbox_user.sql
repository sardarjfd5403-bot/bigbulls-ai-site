-- Cover the sole Supabase Advisor unindexed foreign key on the email outbox.
-- Additive only; do not drop unused indexes based on low-traffic advisor samples.
CREATE INDEX IF NOT EXISTS daily_email_outbox_user_id_idx
  ON public.daily_email_outbox (user_id);
