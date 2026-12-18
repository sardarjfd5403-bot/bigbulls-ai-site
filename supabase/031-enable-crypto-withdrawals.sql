-- Enable all registered crypto withdrawal rails for manual admin payout.
-- Client must provide a valid receiving wallet address; OTP and liquidity reservation remain mandatory.
update public.cashier_methods
set is_enabled = true,
    coming_soon = false,
    updated_at = now()
where category = 'crypto';
