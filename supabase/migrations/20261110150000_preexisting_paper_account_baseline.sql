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
-- Daily email delivery preferences and outbox predate the tracked branch migrations.
CREATE TABLE IF NOT EXISTS public.daily_email_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  daily_statement_enabled boolean NOT NULL DEFAULT true,
  kyc_reminder_enabled boolean NOT NULL DEFAULT true,
  ib_marketing_enabled boolean NOT NULL DEFAULT false,
  unsubscribe_token uuid NOT NULL DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.daily_email_preferences ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.daily_email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_date date NOT NULL,
  campaign_type text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  attempts integer NOT NULL DEFAULT 0,
  provider_message_id text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
ALTER TABLE public.daily_email_outbox ENABLE ROW LEVEL SECURITY;
-- Configured deposit addresses are part of the pre-existing funding schema.
CREATE TABLE IF NOT EXISTS public.crypto_wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset text NOT NULL,
  network text NOT NULL,
  label text,
  address text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.crypto_wallets ENABLE ROW LEVEL SECURITY;
-- Introducing Broker / partner applications predate the tracked migration chain.
-- This definition matches the live table's constraints and unique indexes; keep it before IB backfills.
CREATE TABLE IF NOT EXISTS public.partner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_type text NOT NULL CHECK (partner_type IN ('IB','Educator','Content Creator','Other')),
  business_name text,
  website_or_social text,
  audience_size integer CHECK (audience_size IS NULL OR audience_size>=0),
  experience text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','disabled')),
  referral_code text UNIQUE,
  admin_note text,
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  tier text NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze','silver','gold','diamond')),
  notes text
);
ALTER TABLE public.partner_applications ENABLE ROW LEVEL SECURITY;
-- Partner referral ownership rows predate the tracked IB commission migrations.
CREATE TABLE IF NOT EXISTS public.partner_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT partner_cannot_refer_self CHECK (partner_user_id<>referred_user_id)
);
ALTER TABLE public.partner_referrals ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS partner_referrals_partner_idx
  ON public.partner_referrals(partner_user_id);
DROP POLICY IF EXISTS "admins insert referrals" ON public.partner_referrals;
CREATE POLICY "admins insert referrals" ON public.partner_referrals
  FOR INSERT TO authenticated WITH CHECK (public.is_bigbulls_admin());
DROP POLICY IF EXISTS "admins update referrals" ON public.partner_referrals;
CREATE POLICY "admins update referrals" ON public.partner_referrals
  FOR UPDATE TO authenticated USING (public.is_bigbulls_admin()) WITH CHECK (public.is_bigbulls_admin());
DROP POLICY IF EXISTS "admins delete referrals" ON public.partner_referrals;
CREATE POLICY "admins delete referrals" ON public.partner_referrals
  FOR DELETE TO authenticated USING (public.is_bigbulls_admin());
DROP POLICY IF EXISTS "partners own or admins read referrals" ON public.partner_referrals;
CREATE POLICY "partners own or admins read referrals" ON public.partner_referrals
  FOR SELECT TO authenticated USING (partner_user_id=(SELECT auth.uid()) OR public.is_bigbulls_admin());
-- Partner commission ledger predates the tracked IB engine migration.
CREATE TABLE IF NOT EXISTS public.partner_commission_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  source_reference text,
  verified_lots numeric(18,2) NOT NULL DEFAULT 0 CHECK (verified_lots>=0),
  commission_usd numeric(18,2) NOT NULL CHECK (commission_usd>=0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','credited','paid','rejected')),
  admin_note text,
  created_by uuid REFERENCES auth.users(id),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.partner_commission_ledger ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS partner_commission_partner_idx
  ON public.partner_commission_ledger(partner_user_id,created_at DESC);
CREATE INDEX IF NOT EXISTS partner_commission_status_created_idx
  ON public.partner_commission_ledger(status,created_at DESC);
CREATE INDEX IF NOT EXISTS partner_commission_referred_user_idx
  ON public.partner_commission_ledger(referred_user_id);
CREATE INDEX IF NOT EXISTS partner_commission_created_by_idx
  ON public.partner_commission_ledger(created_by);
CREATE INDEX IF NOT EXISTS partner_commission_reviewed_by_idx
  ON public.partner_commission_ledger(reviewed_by);
-- Published AI Market Brain signals predate the tracked auto-trading pipeline.
CREATE TABLE IF NOT EXISTS public.bb_market_signal_feed (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol text NOT NULL UNIQUE,
  direction text NOT NULL CHECK (direction IN ('BUY','SELL','WAIT')),
  score integer NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
  signal_data jsonb NOT NULL,
  backtests jsonb NOT NULL DEFAULT '[]'::jsonb,
  published boolean NOT NULL DEFAULT false,
  generated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  created_by uuid REFERENCES auth.users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bb_market_signal_feed ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS bb_market_signal_feed_bb_market_signal_feed_created_by_fkey_idx
  ON public.bb_market_signal_feed(created_by);
DROP POLICY IF EXISTS "admins insert market signals" ON public.bb_market_signal_feed;
CREATE POLICY "admins insert market signals" ON public.bb_market_signal_feed
  FOR INSERT TO authenticated WITH CHECK (public.is_bigbulls_admin() AND created_by=(SELECT auth.uid()));
DROP POLICY IF EXISTS "admins update market signals" ON public.bb_market_signal_feed;
CREATE POLICY "admins update market signals" ON public.bb_market_signal_feed
  FOR UPDATE TO authenticated USING (public.is_bigbulls_admin()) WITH CHECK (public.is_bigbulls_admin());
DROP POLICY IF EXISTS "market signals visible to admins or eligible clients" ON public.bb_market_signal_feed;
CREATE POLICY "market signals visible to admins or eligible clients" ON public.bb_market_signal_feed
  FOR SELECT TO authenticated USING (
    public.is_bigbulls_admin()
    OR (published=true AND expires_at>now() AND EXISTS (
      SELECT 1 FROM (
        SELECT k.status FROM public.kyc_submissions k
        WHERE k.user_id=(SELECT auth.uid())
        ORDER BY k.created_at DESC LIMIT 1
      ) latest_kyc WHERE latest_kyc.status='approved'
    ))
  );
-- Support tickets are part of the pre-existing client portal schema.
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (length(subject) BETWEEN 4 AND 160),
  category text NOT NULL DEFAULT 'general',
  message text NOT NULL CHECK (length(message) BETWEEN 10 AND 5000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','resolved','closed')),
  admin_reply text,
  assigned_to uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS support_tickets_support_tickets_assigned_to_fkey_idx
  ON public.support_tickets(assigned_to);
CREATE INDEX IF NOT EXISTS support_tickets_support_tickets_user_id_fkey_idx
  ON public.support_tickets(user_id);
DROP POLICY IF EXISTS "admins manage tickets" ON public.support_tickets;
CREATE POLICY "admins manage tickets" ON public.support_tickets
  FOR UPDATE TO authenticated USING (public.is_bigbulls_admin()) WITH CHECK (public.is_bigbulls_admin());
DROP POLICY IF EXISTS "clients read own tickets" ON public.support_tickets;
CREATE POLICY "clients read own tickets" ON public.support_tickets
  FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()) OR public.is_bigbulls_admin());
DROP POLICY IF EXISTS "clients create own tickets" ON public.support_tickets;
CREATE POLICY "clients create own tickets" ON public.support_tickets
  FOR INSERT TO authenticated WITH CHECK (user_id=(SELECT auth.uid()) AND status='open' AND admin_reply IS NULL);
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
-- Legacy finance ledgers used by the tracked wallet settlement migrations.
CREATE TABLE IF NOT EXISTS public.account_balance_ledger (
  id bigserial PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.trading_accounts(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  transaction_id uuid,
  actor_user_id uuid REFERENCES auth.users(id),
  entry_type text NOT NULL,
  amount numeric NOT NULL,
  balance_before numeric NOT NULL,
  balance_after numeric NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.client_wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  reference_id uuid,
  actor_user_id uuid REFERENCES auth.users(id),
  entry_type text NOT NULL,
  direction text NOT NULL,
  amount numeric NOT NULL,
  balance_before numeric NOT NULL,
  balance_after numeric NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id bigserial PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_balance_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bb_trade_audit_events (
  id bigserial PRIMARY KEY,
  account_id uuid REFERENCES public.trading_accounts(id),
  user_id uuid REFERENCES auth.users(id),
  actor_user_id uuid REFERENCES auth.users(id),
  event_type text NOT NULL,
  account_mode text,
  entity_type text,
  entity_id uuid,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bb_trade_audit_events ENABLE ROW LEVEL SECURITY;
CREATE TABLE IF NOT EXISTS public.bb_bbook_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.trading_accounts(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  account_mode text NOT NULL DEFAULT 'real' CHECK (account_mode='real'),
  execution_mode text NOT NULL DEFAULT 'BBOOK' CHECK (execution_mode='BBOOK'),
  symbol text NOT NULL,
  side text NOT NULL CHECK (side IN ('BUY','SELL')),
  quantity numeric NOT NULL CHECK (quantity>0),
  contract_size numeric NOT NULL CHECK (contract_size>0),
  leverage integer NOT NULL CHECK (leverage BETWEEN 1 AND 1000),
  entry_price numeric NOT NULL CHECK (entry_price>0),
  mark_price numeric NOT NULL CHECK (mark_price>0),
  bid_price numeric NOT NULL CHECK (bid_price>0),
  ask_price numeric NOT NULL CHECK (ask_price>0),
  stop_loss numeric CHECK (stop_loss>0),
  take_profit numeric CHECK (take_profit>0),
  margin_used numeric NOT NULL CHECK (margin_used>=0),
  reserved_payout numeric NOT NULL DEFAULT 0 CHECK (reserved_payout>=0),
  spread_cost numeric NOT NULL DEFAULT 0,
  floating_pnl numeric NOT NULL DEFAULT 0,
  realized_pnl numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  close_reason text,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  market_realized_pnl numeric NOT NULL DEFAULT 0,
  house_absorbed_loss numeric NOT NULL DEFAULT 0
);
ALTER TABLE public.bb_bbook_positions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bb_bbook_quotes (
  symbol text PRIMARY KEY,
  mid numeric NOT NULL CHECK (mid>0),
  bid numeric NOT NULL CHECK (bid>0),
  ask numeric NOT NULL CHECK (ask>0),
  spread_bps numeric NOT NULL,
  provider text NOT NULL,
  quote_time timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bb_bbook_quotes ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bb_bbook_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  default_leverage integer NOT NULL DEFAULT 100 CHECK (default_leverage BETWEEN 1 AND 500),
  max_leverage integer NOT NULL DEFAULT 500 CHECK (max_leverage BETWEEN 1 AND 1000),
  spread_bps jsonb NOT NULL DEFAULT '{"FX":2,"OIL":6,"INDEX":6,"CRYPTO":10,"XAUUSD":4}'::jsonb,
  margin_call_level_pct numeric NOT NULL DEFAULT 100 CHECK (margin_call_level_pct BETWEEN 50 AND 1000),
  stop_out_level_pct numeric NOT NULL DEFAULT 50 CHECK (stop_out_level_pct BETWEEN 0 AND 100),
  max_open_positions integer NOT NULL DEFAULT 10 CHECK (max_open_positions BETWEEN 1 AND 500),
  max_account_exposure numeric NOT NULL DEFAULT 100000 CHECK (max_account_exposure>0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id),
  CONSTRAINT bb_bbook_margin_threshold_order CHECK (stop_out_level_pct < margin_call_level_pct)
);
INSERT INTO public.bb_bbook_settings(singleton) VALUES(true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.bb_bbook_worker_config (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT true,
  worker_secret text NOT NULL,
  last_run_at timestamptz,
  last_error text,
  last_processed integer NOT NULL DEFAULT 0,
  last_closed integer NOT NULL DEFAULT 0,
  margin_call_accounts jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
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
