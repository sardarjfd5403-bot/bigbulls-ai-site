-- Reconstruct the production cashier-methods schema in fresh environments.
-- Existing production data is preserved; this migration only creates the table if absent.
create table if not exists public.cashier_methods (
  id uuid primary key default gen_random_uuid(),
  method_key text not null unique,
  display_name text not null,
  category text not null check (category in ('bank','wallet','crypto','card','international')),
  asset text,
  network text,
  logo_url text,
  fallback_icon text not null default '/icons/payment-generic.svg',
  min_amount_usd numeric not null default 1 check (min_amount_usd > 0),
  max_amount_usd numeric,
  fee_type text not null default 'fixed' check (fee_type in ('fixed','percent')),
  fee_value numeric not null default 0 check (fee_value >= 0),
  is_enabled boolean not null default false,
  coming_soon boolean not null default true,
  admin_deposit_address text,
  admin_account_title text,
  admin_iban_or_handle text,
  qr_payload text,
  instructions text,
  notes text,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cashier_methods_check check (max_amount_usd is null or max_amount_usd >= min_amount_usd),
  constraint cashier_methods_activation_check check (not (is_enabled and coming_soon))
);

alter table public.cashier_methods enable row level security;

drop policy if exists cashier_methods_read_enabled on public.cashier_methods;
create policy cashier_methods_read_enabled on public.cashier_methods
  for select to authenticated
  using (is_enabled or public.is_bigbulls_admin());

drop policy if exists cashier_methods_admin_manage on public.cashier_methods;
create policy cashier_methods_admin_manage on public.cashier_methods
  for all to authenticated
  using (public.is_bigbulls_admin())
  with check (public.is_bigbulls_admin());

grant select, insert, update, delete on public.cashier_methods to authenticated;
