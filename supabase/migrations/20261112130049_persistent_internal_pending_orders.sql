-- Durable pending order storage for Real B-Book and Demo paper execution.
CREATE TABLE IF NOT EXISTS public.bb_bbook_pending_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.trading_accounts(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  side text NOT NULL CHECK (side IN ('BUY','SELL')),
  order_type text NOT NULL CHECK (order_type IN ('BUY_LIMIT','SELL_LIMIT','BUY_STOP','SELL_STOP')),
  quantity numeric NOT NULL CHECK (quantity>0),
  contract_size numeric NOT NULL CHECK (contract_size>0),
  target_price numeric NOT NULL CHECK (target_price>0),
  stop_loss numeric CHECK (stop_loss>0),
  take_profit numeric CHECK (take_profit>0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','FILLED','CANCELLED','REJECTED')),
  position_id uuid REFERENCES public.bb_bbook_positions(id),
  reject_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  filled_at timestamptz
);
ALTER TABLE public.bb_bbook_pending_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "bb_bbook_pending_orders_read_own" ON public.bb_bbook_pending_orders;
CREATE POLICY "bb_bbook_pending_orders_read_own" ON public.bb_bbook_pending_orders
  FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()) OR public.is_bigbulls_admin());
DROP POLICY IF EXISTS "bb_bbook_pending_orders_update_own" ON public.bb_bbook_pending_orders;
CREATE POLICY "bb_bbook_pending_orders_update_own" ON public.bb_bbook_pending_orders
  FOR UPDATE TO authenticated USING (user_id=(SELECT auth.uid()) AND status='PENDING')
  WITH CHECK (user_id=(SELECT auth.uid()) AND status='PENDING');
CREATE INDEX IF NOT EXISTS bb_bbook_pending_orders_account_status_idx
  ON public.bb_bbook_pending_orders(account_id,status,created_at);

CREATE TABLE IF NOT EXISTS public.bb_execution_pending_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id uuid REFERENCES public.trading_accounts(id) ON DELETE CASCADE,
  paper_account_id uuid NOT NULL REFERENCES public.bb_paper_execution_accounts(id) ON DELETE CASCADE,
  account_mode text NOT NULL CHECK (account_mode IN ('real','demo')),
  symbol text NOT NULL,
  side text NOT NULL CHECK (side IN ('BUY','SELL')),
  order_type text NOT NULL CHECK (order_type IN ('BUY_LIMIT','SELL_LIMIT','BUY_STOP','SELL_STOP')),
  quantity numeric NOT NULL CHECK (quantity>0),
  target_price numeric NOT NULL CHECK (target_price>0),
  stop_loss numeric CHECK (stop_loss>0),
  take_profit numeric CHECK (take_profit>0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','FILLED','CANCELLED','REJECTED')),
  filled_position_id uuid,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  filled_at timestamptz,
  CONSTRAINT bb_execution_pending_account_context CHECK (
    (account_mode='real' AND account_id IS NOT NULL) OR
    (account_mode='demo' AND paper_account_id IS NOT NULL)
  )
);
ALTER TABLE public.bb_execution_pending_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS deny_direct_api_role_access ON public.bb_execution_pending_orders;
CREATE POLICY deny_direct_api_role_access ON public.bb_execution_pending_orders
  FOR ALL TO anon,authenticated USING(false) WITH CHECK(false);
REVOKE ALL ON public.bb_execution_pending_orders FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.bb_execution_pending_orders TO service_role;
CREATE INDEX IF NOT EXISTS bb_execution_pending_orders_demo_status_idx
  ON public.bb_execution_pending_orders(paper_account_id,status,created_at)
  WHERE account_mode='demo';
CREATE INDEX IF NOT EXISTS bb_execution_pending_orders_real_status_idx
  ON public.bb_execution_pending_orders(account_id,status,created_at)
  WHERE account_mode='real';
