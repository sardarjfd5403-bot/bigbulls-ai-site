-- Deterministic local-only Auth fixtures for the two-user RLS regression.
INSERT INTO auth.users (
  id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at
) VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bb-rls-a@example.invalid','',now(),'{}'::jsonb,'{}'::jsonb,now()-interval '2 minutes',now()),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bb-rls-b@example.invalid','',now(),'{}'::jsonb,'{}'::jsonb,now()-interval '1 minute',now())
ON CONFLICT (id) DO NOTHING;

-- Approved Real fixture for the idempotency replay regression. Local database only.
INSERT INTO public.trading_accounts(
  id,user_id,account_type,platform,currency,status,account_mode,balance
) VALUES(
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Standard','BIGBULLS','USD','approved','real',1000
)
ON CONFLICT(id) DO NOTHING;
