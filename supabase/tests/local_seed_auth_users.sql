-- Deterministic local-only Auth fixtures for the two-user RLS regression.
INSERT INTO auth.users (
  id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,
  raw_app_meta_data,raw_user_meta_data,created_at,updated_at
) VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bb-rls-a@example.invalid','',now(),'{}'::jsonb,'{}'::jsonb,now()-interval '2 minutes',now()),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bb-rls-b@example.invalid','',now(),'{}'::jsonb,'{}'::jsonb,now()-interval '1 minute',now())
ON CONFLICT (id) DO NOTHING;

-- Approved KYC fixtures let the RLS suite exercise own-row isolation past the AAL2/KYC gate.
INSERT INTO public.kyc_submissions(
  user_id,legal_name,date_of_birth,country,residential_address,
  document_type,document_front_path,status,reviewed_at
)
SELECT u.id,case when u.id='10000000-0000-4000-8000-000000000001'::uuid then 'Test Client A' else 'Test Client B' end,
       DATE '2000-01-01','US','1 Test Street','Passport',
       'local-test/'||u.id::text||'/front','approved',now()
FROM auth.users u
WHERE u.id IN (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002'
)
AND NOT EXISTS(
  SELECT 1 FROM public.kyc_submissions k
  WHERE k.user_id=u.id AND k.status='approved'
);
-- Approved Real fixture for the idempotency replay regression. Local database only.
INSERT INTO public.trading_accounts(
  id,user_id,account_type,platform,currency,status,account_mode,balance
) VALUES(
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Standard','BIGBULLS','USD','approved','real',1000
)
ON CONFLICT(id) DO NOTHING;
