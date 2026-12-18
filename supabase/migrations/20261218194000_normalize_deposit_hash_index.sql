-- Match the RPC's canonical hash normalization while preserving case-sensitive base58 IDs.
drop index if exists public.wallet_transactions_tx_hash_unique;
create unique index wallet_transactions_tx_hash_unique
  on public.wallet_transactions (
    (case when btrim(tx_hash) ~ '^[0-9A-Fa-f]+$' then lower(btrim(tx_hash)) else btrim(tx_hash) end)
  )
  where kind='deposit' and tx_hash is not null and btrim(tx_hash)<>'';
