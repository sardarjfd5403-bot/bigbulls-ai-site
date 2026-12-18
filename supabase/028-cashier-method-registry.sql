-- Cashier method registry + transaction idempotency metadata.
-- Applied to Supabase project ztiiyulusburxjkpcfxu on 2026-12-18.
create table if not exists public.cashier_methods (
 id uuid primary key default gen_random_uuid(), method_key text not null unique,
 display_name text not null, category text not null check(category in ('bank','wallet','crypto','card','international')),
 asset text, network text, logo_url text, fallback_icon text not null default '/icons/payment-generic.svg',
 min_amount_usd numeric(18,2) not null default 1 check(min_amount_usd>0),
 max_amount_usd numeric(18,2) check(max_amount_usd is null or max_amount_usd>=min_amount_usd),
 fee_type text not null default 'fixed' check(fee_type in ('fixed','percent')),
 fee_value numeric(18,6) not null default 0 check(fee_value>=0),
 is_enabled boolean not null default false, coming_soon boolean not null default true,
 admin_deposit_address text, admin_account_title text, admin_iban_or_handle text, qr_payload text,
 instructions text, notes text, sort_order integer not null default 100,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 constraint cashier_methods_activation_check check(not(is_enabled and coming_soon))
);
alter table public.cashier_methods enable row level security;
drop policy if exists cashier_methods_read_enabled on public.cashier_methods;
create policy cashier_methods_read_enabled on public.cashier_methods for select to authenticated using(is_enabled or public.is_bigbulls_admin());
drop policy if exists cashier_methods_admin_manage on public.cashier_methods;
create policy cashier_methods_admin_manage on public.cashier_methods for all to authenticated using(public.is_bigbulls_admin()) with check(public.is_bigbulls_admin());
grant select,insert,update,delete on public.cashier_methods to authenticated;
alter table public.wallet_transactions
 add column if not exists idempotency_key text,
 add column if not exists fee_usd numeric(18,2) not null default 0,
 add column if not exists fx_rate numeric(20,10),
 add column if not exists net_amount_usd numeric(18,2),
 add column if not exists client_metadata jsonb not null default '{}'::jsonb;
create unique index if not exists wallet_transactions_user_idempotency_uq
 on public.wallet_transactions(user_id,idempotency_key) where idempotency_key is not null;
insert into public.cashier_methods(method_key,display_name,category,asset,network,logo_url,fallback_icon,coming_soon,is_enabled,sort_order) values
('easypaisa','Easypaisa','wallet','PKR',null,'https://easypaisa.com.pk/wp-content/uploads/2021/11/easypaisa-logo.png','/icons/payment-generic.svg',true,false,10),
('jazzcash','JazzCash','wallet','PKR',null,'https://www.jazzcash.com.pk/assets/images/logo.png','/icons/payment-generic.svg',true,false,20),
('meezan_bank','Meezan Bank','bank','PKR',null,'https://www.meezanbank.com/wp-content/themes/mbl/images/logo.png','/icons/payment-generic.svg',true,false,30),
('hbl','HBL','bank','PKR',null,'https://www.hbl.com/assets/images/logo.png','/icons/payment-generic.svg',true,false,40),
('ubl','UBL','bank','PKR',null,'https://www.ubldigital.com/Portals/0/Images/UBL-logo.png','/icons/payment-generic.svg',true,false,50),
('mcb','MCB Bank','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,60),
('allied_bank','Allied Bank','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,70),
('bank_alfalah','Bank Alfalah','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,80),
('habibmetro','HabibMetro','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,90),
('faysal_bank','Faysal Bank','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,100),
('bank_al_habib','Bank AL Habib','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,110),
('askari_bank','Askari Bank','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,120),
('js_bank','JS Bank','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,130),
('standard_chartered','Standard Chartered','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,140),
('raast_1link','Raast / 1Link','wallet','PKR',null,null,'/icons/payment-generic.svg',true,false,150),
('usdt_trc20','USDT TRC-20','crypto','USDT','TRC20',null,'/icons/payment-generic.svg',true,false,200),
('usdt_erc20','USDT ERC-20','crypto','USDT','ERC20',null,'/icons/payment-generic.svg',true,false,210),
('usdt_bep20','USDT BEP-20','crypto','USDT','BEP20',null,'/icons/payment-generic.svg',true,false,220),
('btc','Bitcoin','crypto','BTC','BTC',null,'/icons/payment-generic.svg',true,false,230),
('eth','Ethereum','crypto','ETH','ERC20',null,'/icons/payment-generic.svg',true,false,240),
('bnb','BNB','crypto','BNB','BEP20',null,'/icons/payment-generic.svg',true,false,250),
('sol','Solana','crypto','SOL','SOL',null,'/icons/payment-generic.svg',true,false,260),
('xrp','XRP','crypto','XRP','XRP',null,'/icons/payment-generic.svg',true,false,270),
('okx_wallet','OKX Wallet','wallet','',null,null,'/icons/payment-generic.svg',true,false,300),
('binance_pay','Binance Pay','wallet','',null,null,'/icons/payment-generic.svg',true,false,310),
('skrill','Skrill','international','',null,null,'/icons/payment-generic.svg',true,false,320),
('neteller','Neteller','international','',null,null,'/icons/payment-generic.svg',true,false,330),
('visa','Visa','card','',null,null,'/icons/payment-generic.svg',true,false,340),
('mastercard','Mastercard','card','',null,null,'/icons/payment-generic.svg',true,false,350)
on conflict(method_key) do nothing;
