-- Ensure clean installations have the deposit metadata column used by cashier workflows.
-- Production already has this column; IF NOT EXISTS keeps this migration additive and safe.
alter table public.wallet_transactions
  add column if not exists client_metadata jsonb not null default '{}'::jsonb;
