-- Applied to Supabase project ztiiyulusburxjkpcfxu, 2026-12-18.
alter table public.wallet_transactions add column if not exists held_at timestamptz, add column if not exists hold_note text;
CREATE OR REPLACE FUNCTION public.admin_approve_cashier_tx(p_transaction_id uuid, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_tx public.wallet_transactions%rowtype;
begin
 if auth.uid() is null or not public.is_bigbulls_admin() then raise exception 'Admin permission required'; end if;
 select * into v_tx from public.wallet_transactions where id=p_transaction_id for update;
 if not found then raise exception 'Cashier transaction not found'; end if;
 if v_tx.kind='deposit' then
   perform public.admin_review_wallet_transaction(p_transaction_id,'approved',p_note);
 elsif v_tx.kind='withdrawal' then
   if v_tx.status<>'processing' or v_tx.otp_verified_at is null or v_tx.pool_reserved_amount<=0 then raise exception 'OTP-verified, reserved withdrawal required'; end if;
   if length(trim(coalesce(p_note,'')))<5 then raise exception 'Enter the payout TXID/reference after manual payout'; end if;
   perform public.admin_complete_withdrawal(p_transaction_id,trim(p_note));
 else raise exception 'Unsupported cashier transaction'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_hold_cashier_tx(p_transaction_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_tx public.wallet_transactions%rowtype;
begin
 if auth.uid() is null or not public.is_bigbulls_admin() then raise exception 'Admin permission required'; end if;
 if length(trim(coalesce(p_reason,'')))<4 then raise exception 'Hold reason is required'; end if;
 select * into v_tx from public.wallet_transactions where id=p_transaction_id for update;
 if not found or v_tx.status not in ('pending','otp_pending','processing') then raise exception 'Transaction is not eligible for hold'; end if;
 update public.wallet_transactions set held_at=now(),hold_note=trim(p_reason),admin_note=trim(p_reason) where id=p_transaction_id;
 insert into public.admin_audit_logs(actor_user_id,action,entity_type,entity_id,details) values(auth.uid(),'cashier_transaction_held','wallet_transaction',p_transaction_id::text,jsonb_build_object('invoice_id',v_tx.invoice_id,'reason',p_reason));
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_reject_cashier_tx(p_transaction_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
begin
 if auth.uid() is null or not public.is_bigbulls_admin() then raise exception 'Admin permission required'; end if;
 if length(trim(coalesce(p_reason,'')))<4 then raise exception 'Rejection reason is required'; end if;
 perform public.admin_review_wallet_transaction(p_transaction_id,'rejected',p_reason);
end $function$
;

CREATE OR REPLACE FUNCTION public.create_deposit_intent(p_method_key text, p_account_id uuid, p_amount_usd numeric, p_amount_crypto numeric, p_tx_hash text, p_proof_path text, p_idempotency_key text, p_client_metadata jsonb DEFAULT '{}'::jsonb)
 RETURNS wallet_transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_user uuid:=auth.uid(); v_method public.cashier_methods%rowtype; v_acc public.trading_accounts%rowtype; v_tx public.wallet_transactions%rowtype; v_fee numeric(18,2);
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if p_idempotency_key is null or length(trim(p_idempotency_key))<12 then raise exception 'Valid idempotency key required'; end if;
 if p_amount_usd is null or p_amount_usd<=0 or p_amount_crypto is null or p_amount_crypto<=0 then raise exception 'Valid deposit amount required'; end if;
 if p_tx_hash is null or length(trim(p_tx_hash))<11 then raise exception 'Valid transaction hash required'; end if;
 select * into v_method from public.cashier_methods where method_key=p_method_key and is_enabled=true and coming_soon=false;
 if not found then raise exception 'This deposit method is not currently available'; end if;
 if p_amount_usd<v_method.min_amount_usd or (v_method.max_amount_usd is not null and p_amount_usd>v_method.max_amount_usd) then raise exception 'Deposit amount is outside method limits'; end if;
 if p_account_id is not null then
  select * into v_acc from public.trading_accounts where id=p_account_id and user_id=v_user and account_mode='real' and status='approved' and archived_at is null and deleted_at is null and currency='USD' for update;
  if not found then raise exception 'Select an active approved Real USD account'; end if;
 end if;
 select * into v_tx from public.wallet_transactions where user_id=v_user and idempotency_key=p_idempotency_key;
 if found then return v_tx; end if;
 v_fee:=case when v_method.fee_type='percent' then round(p_amount_usd*v_method.fee_value/100,2) else v_method.fee_value end;
 insert into public.wallet_transactions(user_id,account_id,kind,asset,network,destination_address,amount_crypto,amount_usd,tx_hash,status,proof_path,withdrawal_details,idempotency_key,fee_usd,net_amount_usd,client_metadata)
 values(v_user,p_account_id,'deposit',coalesce(v_method.asset,'USD'),coalesce(v_method.network,'N/A'),coalesce(v_method.admin_deposit_address,v_method.admin_iban_or_handle,'Admin destination pending'),p_amount_crypto,p_amount_usd,trim(p_tx_hash),'pending',p_proof_path,'{}',p_idempotency_key,v_fee,p_amount_usd-v_fee,coalesce(p_client_metadata,'{}'))
 returning * into v_tx;
 return v_tx;
end $function$
;

CREATE OR REPLACE FUNCTION public.create_withdrawal_intent(p_transaction_id uuid, p_idempotency_key text)
 RETURNS wallet_transactions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
declare v_user uuid:=auth.uid(); v_tx public.wallet_transactions%rowtype; v_acc public.trading_accounts%rowtype; v_method public.cashier_methods%rowtype; v_pool public.bb_bbook_liquidity_pool%rowtype; v_reserved numeric; v_margin numeric; v_float numeric; v_fee numeric;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_tx from public.wallet_transactions where id=p_transaction_id and user_id=v_user and kind='withdrawal' for update;
 if not found then raise exception 'Withdrawal request not found'; end if;
 if v_tx.status='processing' and v_tx.otp_verified_at is not null then return v_tx; end if;
 if v_tx.status<>'pending' or v_tx.otp_verified_at is null then raise exception 'Verify the existing email OTP before submitting withdrawal'; end if;
 if p_idempotency_key is null or length(trim(p_idempotency_key))<12 then raise exception 'Valid idempotency key required'; end if;
 if v_tx.idempotency_key is not null and v_tx.idempotency_key<>p_idempotency_key then raise exception 'Idempotency key mismatch'; end if;
 select * into v_method from public.cashier_methods where method_key=v_tx.withdrawal_method and is_enabled=true and coming_soon=false;
 if not found then raise exception 'This withdrawal method is not currently available'; end if;
 v_fee:=case when v_method.fee_type='percent' then round(v_tx.amount_usd*v_method.fee_value/100,2) else v_method.fee_value end;
 if v_tx.amount_usd<=v_fee then raise exception 'Withdrawal amount must exceed the payout fee'; end if;
 select * into v_acc from public.trading_accounts where id=v_tx.account_id and user_id=v_user and account_mode='real' and status='approved' and archived_at is null and deleted_at is null and currency='USD' for update;
 if not found then raise exception 'Active approved Real USD account not found'; end if;
 select coalesce(sum(amount_usd),0) into v_reserved from public.wallet_transactions where account_id=v_acc.id and kind='withdrawal' and status in ('pending','otp_pending','processing') and id<>v_tx.id;
 select coalesce(sum(margin_used),0),coalesce(sum(floating_pnl),0) into v_margin,v_float from public.bb_bbook_positions where account_id=v_acc.id and status='OPEN';
 if v_acc.balance+v_float-v_margin-v_reserved<v_tx.amount_usd then raise exception 'Insufficient free margin after pending withdrawals'; end if;
 select * into v_pool from public.bb_bbook_liquidity_pool where singleton=true for update;
 if not found or v_pool.capital_balance-v_pool.reserved_payout<v_tx.amount_usd then raise exception 'Insufficient payout liquidity'; end if;
 update public.bb_bbook_liquidity_pool set reserved_payout=reserved_payout+v_tx.amount_usd,updated_at=now() where singleton=true;
 insert into public.bb_bbook_liquidity_ledger(entry_type,direction,amount,balance_before,balance_after,reserved_before,reserved_after,actor_user_id,note)
 values('RESERVE','HOLD',v_tx.amount_usd,v_pool.capital_balance,v_pool.capital_balance,v_pool.reserved_payout,v_pool.reserved_payout+v_tx.amount_usd,v_user,'Client withdrawal OTP verified · '||v_tx.invoice_id);
 update public.wallet_transactions set status='processing',idempotency_key=p_idempotency_key,fee_usd=v_fee,net_amount_usd=v_tx.amount_usd-v_fee,pool_reserved_amount=v_tx.amount_usd where id=v_tx.id returning * into v_tx;
 return v_tx;
end $function$
;
revoke all on function public.create_deposit_intent(text,uuid,numeric,numeric,text,text,text,jsonb) from public;
revoke all on function public.create_withdrawal_intent(uuid,text) from public;
revoke all on function public.admin_approve_cashier_tx(uuid,text) from public;
revoke all on function public.admin_reject_cashier_tx(uuid,text) from public;
revoke all on function public.admin_hold_cashier_tx(uuid,text) from public;
grant execute on function public.create_deposit_intent(text,uuid,numeric,numeric,text,text,text,jsonb) to authenticated;
grant execute on function public.create_withdrawal_intent(uuid,text) to authenticated;
grant execute on function public.admin_approve_cashier_tx(uuid,text) to authenticated;
grant execute on function public.admin_reject_cashier_tx(uuid,text) to authenticated;
grant execute on function public.admin_hold_cashier_tx(uuid,text) to authenticated;
