-- Correct deposit hash semantics and make deposit intent creation concurrency-safe.
-- Empty/non-crypto references are metadata, never blockchain tx_hash values.

update public.wallet_transactions
set tx_hash = null
where kind = 'deposit' and nullif(btrim(tx_hash), '') is null;

drop index if exists public.wallet_transactions_tx_hash_unique;
create unique index wallet_transactions_tx_hash_unique
  on public.wallet_transactions (btrim(tx_hash))
  where kind = 'deposit' and tx_hash is not null and btrim(tx_hash) <> '';

create or replace function public.create_deposit_intent(
  p_method_key text,
  p_account_id uuid,
  p_amount_usd numeric,
  p_amount_crypto numeric,
  p_tx_hash text,
  p_proof_path text,
  p_idempotency_key text,
  p_client_metadata jsonb default '{}'::jsonb
)
returns public.wallet_transactions
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'auth', 'pg_temp'
as $function$
declare
  v_user uuid := auth.uid();
  v_method public.cashier_methods%rowtype;
  v_acc public.trading_accounts%rowtype;
  v_tx public.wallet_transactions%rowtype;
  v_fee numeric(18,2);
  v_hash text;
  v_constraint text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if p_idempotency_key is null or length(btrim(p_idempotency_key)) < 12 then
    raise exception 'Valid idempotency key required';
  end if;
  if p_amount_usd is null or p_amount_usd <= 0 or p_amount_crypto is null or p_amount_crypto <= 0 then
    raise exception 'Valid deposit amount required';
  end if;
  if nullif(btrim(coalesce(p_proof_path,'')), '') is null then
    raise exception 'Payment proof is required';
  end if;

  select * into v_method
  from public.cashier_methods
  where method_key = p_method_key and is_enabled = true and coming_soon = false;
  if not found then raise exception 'This deposit method is not currently available'; end if;

  if p_amount_usd < v_method.min_amount_usd
     or (v_method.max_amount_usd is not null and p_amount_usd > v_method.max_amount_usd) then
    raise exception 'Deposit amount is outside method limits';
  end if;

  -- Only blockchain rails accept a tx_hash. Bank/card/wallet references belong in metadata.
  v_hash := case
    when lower(coalesce(v_method.category,'')) = 'crypto'
      then nullif(btrim(p_tx_hash), '')
    else null
  end;
  if lower(coalesce(v_method.category,'')) = 'crypto' then
    if v_hash is null or length(v_hash) < 11 then
      raise exception 'Enter a valid blockchain transaction hash for this network';
    end if;
    -- Hex transaction IDs are case-insensitive; preserve case for base58 and other formats.
    if v_hash ~ '^[0-9A-Fa-f]+$' then v_hash := lower(v_hash); end if;
  end if;

  if p_account_id is not null then
    select * into v_acc
    from public.trading_accounts
    where id=p_account_id and user_id=v_user and account_mode='real'
      and status='approved' and archived_at is null and deleted_at is null and currency='USD'
    for update;
    if not found then raise exception 'Select an active approved Real USD account'; end if;
  end if;

  -- Fast replay path; ON CONFLICT below closes the race between simultaneous retries.
  select * into v_tx
  from public.wallet_transactions
  where user_id=v_user and idempotency_key=btrim(p_idempotency_key);
  if found then return v_tx; end if;

  v_fee := case when v_method.fee_type='percent'
    then round(p_amount_usd*v_method.fee_value/100,2)
    else v_method.fee_value end;

  begin
    insert into public.wallet_transactions(
      user_id,account_id,kind,asset,network,destination_address,
      amount_crypto,amount_usd,tx_hash,status,proof_path,withdrawal_details,
      idempotency_key,fee_usd,net_amount_usd,client_metadata
    )
    values(
      v_user,p_account_id,'deposit',coalesce(v_method.asset,'USD'),
      coalesce(v_method.network,'N/A'),
      coalesce(v_method.admin_deposit_address,v_method.admin_iban_or_handle,'Admin destination pending'),
      p_amount_crypto,p_amount_usd,v_hash,'pending',btrim(p_proof_path),'{}',
      btrim(p_idempotency_key),v_fee,p_amount_usd-v_fee,
      coalesce(p_client_metadata,'{}'::jsonb)
        || jsonb_strip_nulls(jsonb_build_object(
          'payment_method_key',v_method.method_key,
          'payment_method_category',v_method.category
        ))
    )
    on conflict (user_id,idempotency_key) where idempotency_key is not null
    do nothing
    returning * into v_tx;

    if not found then
      select * into v_tx
      from public.wallet_transactions
      where user_id=v_user and idempotency_key=btrim(p_idempotency_key);
      if not found then raise exception 'Deposit submission could not be confirmed. Please retry.'; end if;
    end if;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'wallet_transactions_tx_hash_unique' then
      raise exception using
        errcode='23505',
        message='This transaction hash / reference has already been submitted';
    end if;
    raise;
  end;

  return v_tx;
end
$function$;

revoke all on function public.create_deposit_intent(text,uuid,numeric,numeric,text,text,text,jsonb) from public;
grant execute on function public.create_deposit_intent(text,uuid,numeric,numeric,text,text,text,jsonb) to authenticated;
