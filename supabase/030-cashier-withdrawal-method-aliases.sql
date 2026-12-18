-- Additional generic keys used by the existing client withdrawal method identifiers.
insert into public.cashier_methods(method_key,display_name,category,asset,network,logo_url,fallback_icon,coming_soon,is_enabled,sort_order)
values
('bank_transfer','Pakistani Bank Transfer','bank','PKR',null,null,'/icons/payment-generic.svg',true,false,15),
('crypto','Crypto Withdrawal','crypto','USDT','TRC20',null,'/icons/payment-generic.svg',true,false,195),
('okx','OKX Withdrawal','wallet','',null,null,'/icons/payment-generic.svg',true,false,315)
on conflict(method_key) do nothing;
