-- Require blockchain TXIDs only for crypto deposits; other rails retain their proof/reference metadata.
alter table public.wallet_transactions
  drop constraint if exists deposit_has_tx_hash;

alter table public.wallet_transactions
  add constraint deposit_has_tx_hash
  check (
    kind <> 'deposit'
    or lower(coalesce(client_metadata->>'payment_method_category','crypto')) <> 'crypto'
    or (tx_hash is not null and length(btrim(tx_hash)) > 10)
  );
