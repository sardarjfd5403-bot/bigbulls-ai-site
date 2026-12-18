-- Enable client crypto deposits only for admin-configured, active receiving wallets.
-- Preserve manual Admin review; this does not auto-credit any deposit.
update public.deposit_method_settings d
set active_web = true,
    active_app = true,
    updated_at = now()
from public.crypto_wallets w
where d.crypto_wallet_id = w.id
  and d.method_type = 'crypto'
  and w.active = true
  and nullif(trim(w.address), '') is not null
  and nullif(trim(d.destination_details), '') is not null;
