-- Minimal pre-history objects referenced by the first tracked migrations.
CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE IF NOT EXISTS private.admin_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_root boolean NOT NULL DEFAULT false,
  added_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON private.admin_users FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.is_bigbulls_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM private.admin_users a
    JOIN auth.users u ON u.id = a.user_id
    WHERE a.user_id = (SELECT auth.uid())
      AND a.is_root = true
      AND lower(trim(u.email)) = 'sardarjfd5403@gmail.com'
      AND coalesce(u.raw_app_meta_data ->> 'role', '') = 'admin'
      AND u.email_confirmed_at IS NOT NULL
  );
$function$;
-- Client wallet accounts are part of the original funding schema.
CREATE TABLE IF NOT EXISTS public.client_wallet_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency='USD'),
  balance numeric NOT NULL DEFAULT 0 CHECK (balance>=0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.client_wallet_accounts ENABLE ROW LEVEL SECURITY;
-- Core B-Book pool objects predate the tracked migration chain.
CREATE TABLE IF NOT EXISTS public.bb_bbook_liquidity_pool (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  capital_balance numeric NOT NULL DEFAULT 0 CHECK (capital_balance >= 0),
  reserved_payout numeric NOT NULL DEFAULT 0 CHECK (reserved_payout >= 0),
  total_client_profit numeric NOT NULL DEFAULT 0,
  total_client_loss numeric NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  house_absorbed_loss numeric NOT NULL DEFAULT 0
);
INSERT INTO public.bb_bbook_liquidity_pool(singleton) VALUES (true)
ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.bb_bbook_liquidity_ledger (
  id bigserial PRIMARY KEY,
  entry_type text NOT NULL CHECK (entry_type IN ('DEPOSIT','WITHDRAWAL','CLIENT_PROFIT','CLIENT_LOSS','RESERVE','RELEASE','ADMIN_ADJUSTMENT','OPENING_CAPITAL','BONUS_CREDIT_ALLOCATION','HOUSE_ABSORBED_LOSS','STOPOUT_ZERO_WASH','TOPUP_CARD')),
  direction text NOT NULL CHECK (direction IN ('CREDIT','DEBIT','HOLD','RELEASE')),
  amount numeric NOT NULL CHECK (amount > 0),
  balance_before numeric NOT NULL,
  balance_after numeric NOT NULL,
  reserved_before numeric NOT NULL DEFAULT 0,
  reserved_after numeric NOT NULL DEFAULT 0,
  position_id uuid,
  actor_user_id uuid REFERENCES auth.users(id),
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  account_id uuid,
  transaction_id uuid
);
-- KYC submissions are part of the pre-existing client portal schema.
CREATE TABLE IF NOT EXISTS public.kyc_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  legal_name text NOT NULL,
  date_of_birth date NOT NULL,
  country text NOT NULL,
  residential_address text NOT NULL,
  document_type text NOT NULL CHECK (document_type IN ('CNIC','Passport','Driving License')),
  document_front_path text NOT NULL,
  document_back_path text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  admin_note text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  rejection_reasons text[] NOT NULL DEFAULT '{}',
  first_name text,
  last_name text,
  document_number text
);
ALTER TABLE public.kyc_submissions ENABLE ROW LEVEL SECURITY;
-- The client profile table predates the tracked migration chain as well.
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text,
  created_at timestamptz DEFAULT now(),
  country text,
  phone text,
  account_type text NOT NULL DEFAULT 'Individual',
  status text NOT NULL DEFAULT 'active',
  updated_at timestamptz NOT NULL DEFAULT now(),
  email text
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
-- The trading account relation also predates the tracked migration chain.
-- Keep its original broker-owned data model available before dependent migrations.
CREATE TABLE IF NOT EXISTS public.trading_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_type text NOT NULL,
  platform text NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  account_mode text NOT NULL DEFAULT 'real'
    CHECK (account_mode IN ('real','demo')),
  account_number bigint,
  display_name text,
  server_name text,
  balance numeric NOT NULL DEFAULT 0 CHECK (balance >= 0),
  zero_balance_since timestamptz,
  archived_at timestamptz,
  deleted_at timestamptz,
  requested_leverage text NOT NULL DEFAULT '1:100'
    CHECK (requested_leverage IN ('1:100','1:200','1:500','1:1000','1:2000','Unlimited')),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  admin_note text,
  updated_at timestamptz DEFAULT now(),
  swap_free boolean NOT NULL DEFAULT false,
  leverage_preference text NOT NULL DEFAULT '1:100'
    CHECK (leverage_preference IN ('1:100','1:200','1:500','1:1000','1:2000','Unlimited')),
  credit_bonus numeric NOT NULL DEFAULT 0 CHECK (credit_bonus >= 0),
  stopout_cycle_id uuid,
  stopout_baseline numeric,
  stopout_house_absorbed numeric NOT NULL DEFAULT 0
);
ALTER TABLE public.trading_accounts ENABLE ROW LEVEL SECURITY;
-- Wallet transactions are a pre-existing client finance table.
CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('deposit','withdrawal')),
  asset text NOT NULL,
  network text NOT NULL,
  destination_address text,
  amount_crypto numeric NOT NULL CHECK (amount_crypto > 0),
  amount_usd numeric NOT NULL CHECK (amount_usd > 0),
  tx_hash text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','otp_pending','processing','approved','rejected','completed')),
  admin_note text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  account_id uuid REFERENCES public.trading_accounts(id) ON DELETE SET NULL,
  invoice_id text NOT NULL DEFAULT ('BB-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  proof_path text,
  payout_reference text,
  otp_verified_at timestamptz,
  completed_at timestamptz,
  rejection_reason text,
  pool_reserved_amount numeric NOT NULL DEFAULT 0 CHECK (pool_reserved_amount >= 0),
  promo_code text,
  CONSTRAINT deposit_has_tx_hash CHECK (kind <> 'deposit' OR (tx_hash IS NOT NULL AND length(tx_hash)>10)),
  CONSTRAINT withdrawal_has_destination CHECK (kind <> 'withdrawal' OR (destination_address IS NOT NULL AND length(destination_address)>10))
);
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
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
