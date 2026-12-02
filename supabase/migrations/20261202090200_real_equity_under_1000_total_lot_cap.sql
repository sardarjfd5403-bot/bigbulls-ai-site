CREATE OR REPLACE FUNCTION public.bb_bbook_open_position(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user uuid := (p->>'user_id')::uuid;
  v_account uuid := (p->>'account_id')::uuid;
  v_symbol text := upper(replace(p->>'symbol','/',''));
  v_side text := upper(p->>'side');
  v_qty numeric := (p->>'quantity')::numeric;
  v_mid numeric := (p->>'mid')::numeric;
  v_bid numeric := (p->>'bid')::numeric;
  v_ask numeric := (p->>'ask')::numeric;
  v_sl numeric := nullif(p->>'stop_loss','')::numeric;
  v_tp numeric := nullif(p->>'take_profit','')::numeric;
  v_contract numeric := (p->>'contract_size')::numeric;
  v_settings public.bb_bbook_settings%rowtype;
  v_exec public.bb_execution_settings%rowtype;
  v_pool public.bb_bbook_liquidity_pool%rowtype;
  v_acc public.trading_accounts%rowtype;
  v_lev integer;
  v_entry numeric;
  v_margin numeric;
  v_full_margin numeric;
  v_hedged_qty numeric := 0;
  v_unhedged_qty numeric := 0;
  v_reserve numeric;
  v_float numeric;
  v_used numeric;
  v_open_count integer;
  v_reserved_withdrawals numeric;
  v_position public.bb_bbook_positions%rowtype;
  v_spread numeric := coalesce((p->>'spread_cost')::numeric,0);
  v_exposure numeric;
  v_equity numeric;
  v_total_lots numeric;
  v_exclude_pending_id uuid := nullif(p->>'exclude_pending_order_id','')::uuid;
begin
  if v_user is null or v_account is null or v_symbol is null or v_side not in ('BUY','SELL')
    or coalesce(v_qty,0)<=0 or coalesce(v_mid,0)<=0 or coalesce(v_bid,0)<=0
    or coalesce(v_ask,0)<=0 or coalesce(v_contract,0)<=0 then
    raise exception 'Invalid B-Book order parameters';
  end if;

  select * into v_settings from public.bb_bbook_settings where singleton=true for update;
  select * into v_exec from public.bb_execution_settings where singleton=true;
  select * into v_pool from public.bb_bbook_liquidity_pool where singleton=true for update;
  if not found or not v_settings.enabled or v_exec.global_halt or not v_exec.live_execution_enabled then
    raise exception 'B-Book REAL execution is locked by platform controls';
  end if;
  if coalesce((v_exec.live_readiness->>'liquidity_verified')::boolean,false)=false
    or coalesce((v_exec.live_readiness->>'settlement_verified')::boolean,false)=false
    or coalesce((v_exec.live_readiness->>'regulatory_authorized')::boolean,false)=false
    or coalesce((v_exec.live_readiness->>'client_funds_controls_verified')::boolean,false)=false
    or coalesce((v_exec.live_readiness->>'reconciliation_verified')::boolean,false)=false then
    raise exception 'B-Book readiness checks are incomplete';
  end if;

  select * into v_acc from public.trading_accounts
    where id=v_account and user_id=v_user and account_mode='real'
      and status='approved' and archived_at is null and deleted_at is null for update;
  if not found then raise exception 'Approved REAL account not found'; end if;
  if not exists(select 1 from public.kyc_submissions where user_id=v_user and status='approved') then
    raise exception 'Approved KYC is required for REAL execution';
  end if;

  v_lev:=least(v_settings.max_leverage,greatest(1,
    coalesce(nullif(split_part(v_acc.requested_leverage,':',2),'')::integer,v_settings.default_leverage)));
  v_entry:=case when v_side='BUY' then v_ask else v_bid end;
  if (v_sl is not null and ((v_side='BUY' and v_sl>=v_entry) or (v_side='SELL' and v_sl<=v_entry)))
    or (v_tp is not null and ((v_side='BUY' and v_tp<=v_entry) or (v_side='SELL' and v_tp>=v_entry))) then
    raise exception 'SL/TP levels are invalid for the selected side';
  end if;

  select least(v_qty,coalesce(sum(quantity),0))
    into v_hedged_qty
    from public.bb_bbook_positions
    where account_id=v_account and user_id=v_user
      and symbol=v_symbol and side<>v_side and status='OPEN';

  v_unhedged_qty:=greatest(0,v_qty-v_hedged_qty);
  v_full_margin:=case when v_symbol='USDJPY' then (v_qty*v_contract)/v_lev
    else (v_entry*v_qty*v_contract)/v_lev end;
  v_margin:=case when v_qty>0 then v_full_margin*v_unhedged_qty/v_qty else 0 end;

  v_reserve:=case when v_tp is null then 0 else greatest(0,(case when v_side='BUY' then v_tp-v_entry else v_entry-v_tp end)*v_qty*v_contract) end;
  if v_symbol='USDJPY' and v_tp is not null then v_reserve:=v_reserve/v_tp; end if;

  v_exposure:=case when v_symbol='USDJPY' then v_unhedged_qty*v_contract
    else v_entry*v_unhedged_qty*v_contract end;

  select count(*),coalesce(sum(margin_used),0),coalesce(sum(floating_pnl),0),
         coalesce(sum(quantity),0)
    into v_open_count,v_used,v_float,v_total_lots
    from public.bb_bbook_positions where account_id=v_account and status='OPEN';

  select coalesce(v_total_lots,0)+coalesce(sum(quantity),0)
    into v_total_lots
    from public.bb_bbook_pending_orders
    where account_id=v_account and status='PENDING'
      and (v_exclude_pending_id is null or id<>v_exclude_pending_id);

  v_equity:=coalesce(v_acc.balance,0)+coalesce(v_acc.credit_bonus,0)+coalesce(v_float,0);
  if v_equity < 1000 and v_total_lots+v_qty > 0.40 then
    raise exception 'REAL account equity is below $1,000: maximum total open and pending volume is 0.40 standard lots (current %, requested %)',
      round(v_total_lots,4),round(v_qty,4);
  end if;

  select coalesce(sum(amount_usd),0) into v_reserved_withdrawals
    from public.wallet_transactions where account_id=v_account
      and kind='withdrawal' and status in ('pending','otp_pending','processing');

  if v_open_count>=v_settings.max_open_positions then raise exception 'Maximum open positions reached'; end if;
  if v_exposure>v_settings.max_account_exposure then raise exception 'Order exceeds account exposure limit'; end if;
  if v_margin > 0 and v_acc.balance+coalesce(v_acc.credit_bonus,0)+v_float-v_used-v_reserved_withdrawals<v_margin then
    raise exception 'Insufficient free margin after reserved withdrawals'; end if;
  if v_reserve>0 and v_pool.capital_balance-v_pool.reserved_payout<v_reserve then
    raise exception 'Insufficient Funds'; end if;

  insert into public.bb_bbook_positions(
    account_id,user_id,symbol,side,quantity,contract_size,leverage,entry_price,
    mark_price,bid_price,ask_price,stop_loss,take_profit,margin_used,reserved_payout,spread_cost
  ) values (
    v_account,v_user,v_symbol,v_side,v_qty,v_contract,v_lev,v_entry,
    v_mid,v_bid,v_ask,v_sl,v_tp,v_margin,v_reserve,v_spread
  ) returning * into v_position;

  update public.bb_bbook_liquidity_pool
    set reserved_payout=reserved_payout+v_reserve,updated_at=now() where singleton=true;
  if v_reserve>0 then
    insert into public.bb_bbook_liquidity_ledger(
      entry_type,direction,amount,balance_before,balance_after,
      reserved_before,reserved_after,position_id,actor_user_id,note
    ) values (
      'RESERVE','HOLD',v_reserve,v_pool.capital_balance,v_pool.capital_balance,
      v_pool.reserved_payout,v_pool.reserved_payout+v_reserve,
      v_position.id,v_user,'Reserved maximum TP payout'
    );
  end if;

  insert into public.bb_trade_audit_events(
    account_id,user_id,event_type,account_mode,entity_type,entity_id,details
  ) values (
    v_account,v_user,'BBOOK_POSITION_OPENED','real','bbook_position',v_position.id,
    jsonb_build_object('symbol',v_symbol,'side',v_side,'quantity',v_qty,
      'entry_price',v_entry,'margin',v_margin,'hedged_quantity',v_hedged_qty,
      'unhedged_quantity',v_unhedged_qty,'exposure',v_exposure,'leverage',v_lev,
      'equity_at_open',v_equity,'total_lots_after_open',v_total_lots+v_qty,
      'small_equity_lot_cap',case when v_equity<1000 then 0.40 else null end)
  );
  return jsonb_build_object('position',to_jsonb(v_position),'execution_mode','BBOOK',
    'hedged_quantity',v_hedged_qty,'unhedged_quantity',v_unhedged_qty,
    'additional_margin',v_margin,'exposure',v_exposure,
    'equity_at_open',v_equity,'total_lots_after_open',v_total_lots+v_qty);
end;
$function$;

CREATE OR REPLACE FUNCTION public.bb_bbook_create_pending_order(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user uuid := (p->>'user_id')::uuid;
  v_account uuid := (p->>'account_id')::uuid;
  v_symbol text := upper(replace(p->>'symbol','/',''));
  v_side text := upper(p->>'side');
  v_type text := upper(p->>'order_type');
  v_qty numeric := (p->>'quantity')::numeric;
  v_contract numeric := (p->>'contract_size')::numeric;
  v_target numeric := (p->>'target_price')::numeric;
  v_sl numeric := nullif(p->>'stop_loss','')::numeric;
  v_tp numeric := nullif(p->>'take_profit','')::numeric;
  v_acc public.trading_accounts%rowtype;
  v_order public.bb_bbook_pending_orders%rowtype;
  v_equity numeric;
  v_float numeric;
  v_total_lots numeric;
begin
  if v_user is null or v_account is null or v_symbol is null
     or v_side not in ('BUY','SELL')
     or v_type not in ('BUY_LIMIT','SELL_LIMIT','BUY_STOP','SELL_STOP')
     or coalesce(v_qty,0)<=0 or coalesce(v_contract,0)<=0 or coalesce(v_target,0)<=0 then
    raise exception 'Invalid pending order parameters';
  end if;
  if (v_type in ('BUY_LIMIT','BUY_STOP') and v_side<>'BUY')
     or (v_type in ('SELL_LIMIT','SELL_STOP') and v_side<>'SELL') then
    raise exception 'Pending order side/type mismatch';
  end if;
  select * into v_acc from public.trading_accounts
   where id=v_account and user_id=v_user and account_mode='real'
     and status='approved' and archived_at is null and deleted_at is null for update;
  if not found then raise exception 'Approved REAL account not found'; end if;

  select coalesce(sum(floating_pnl),0),coalesce(sum(quantity),0)
    into v_float,v_total_lots
    from public.bb_bbook_positions where account_id=v_account and status='OPEN';
  select coalesce(v_total_lots,0)+coalesce(sum(quantity),0)
    into v_total_lots
    from public.bb_bbook_pending_orders where account_id=v_account and status='PENDING';
  v_equity:=coalesce(v_acc.balance,0)+coalesce(v_acc.credit_bonus,0)+coalesce(v_float,0);
  if v_equity < 1000 and v_total_lots+v_qty > 0.40 then
    raise exception 'REAL account equity is below $1,000: maximum total open and pending volume is 0.40 standard lots (current %, requested %)',
      round(v_total_lots,4),round(v_qty,4);
  end if;

  insert into public.bb_bbook_pending_orders(
    user_id,account_id,symbol,side,order_type,quantity,contract_size,target_price,stop_loss,take_profit
  ) values(v_user,v_account,v_symbol,v_side,v_type,v_qty,v_contract,v_target,v_sl,v_tp)
  returning * into v_order;
  insert into public.bb_trade_audit_events(account_id,user_id,event_type,account_mode,entity_type,entity_id,details)
  values(v_account,v_user,'BBOOK_PENDING_ORDER_PLACED','real','bbook_pending_order',v_order.id,
    jsonb_build_object('symbol',v_symbol,'side',v_side,'order_type',v_type,'quantity',v_qty,
      'equity_at_placement',v_equity,'total_lots_after_order',v_total_lots+v_qty,
      'small_equity_lot_cap',case when v_equity<1000 then 0.40 else null end));
  return jsonb_build_object('order',to_jsonb(v_order));
end;
$function$;

CREATE OR REPLACE FUNCTION public.bb_bbook_trigger_pending_order(p_order_id uuid, p_mid numeric, p_bid numeric, p_ask numeric, p_spread_cost numeric DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_order public.bb_bbook_pending_orders%rowtype;
  v_triggered boolean;
  v_result jsonb;
  v_position_id uuid;
  v_reason text;
begin
  select * into v_order from public.bb_bbook_pending_orders where id=p_order_id for update;
  if not found or v_order.status<>'PENDING' then
    return jsonb_build_object('status','SKIPPED');
  end if;
  if coalesce(p_mid,0)<=0 or coalesce(p_bid,0)<=0 or coalesce(p_ask,0)<=0 then
    raise exception 'Invalid market quote';
  end if;
  v_triggered := case v_order.order_type
    when 'BUY_LIMIT' then p_ask<=v_order.target_price
    when 'SELL_LIMIT' then p_bid>=v_order.target_price
    when 'BUY_STOP' then p_ask>=v_order.target_price
    when 'SELL_STOP' then p_bid<=v_order.target_price
    else false end;
  if not v_triggered then return jsonb_build_object('status','PENDING'); end if;

  begin
    v_result := public.bb_bbook_open_position(jsonb_build_object(
      'user_id',v_order.user_id,'account_id',v_order.account_id,'symbol',v_order.symbol,
      'side',v_order.side,'quantity',v_order.quantity,'contract_size',v_order.contract_size,
      'mid',p_mid,'bid',p_bid,'ask',p_ask,'stop_loss',v_order.stop_loss,
      'take_profit',v_order.take_profit,'spread_cost',coalesce(p_spread_cost,0),
      'exclude_pending_order_id',v_order.id
    ));
    v_position_id := (v_result->'position'->>'id')::uuid;
    update public.bb_bbook_pending_orders set status='FILLED',position_id=v_position_id,
      filled_at=now(),updated_at=now() where id=v_order.id;
    return jsonb_build_object('status','FILLED','position_id',v_position_id,'result',v_result);
  exception when others then
    v_reason := case when sqlerrm ilike '%insufficient%' then 'Insufficient Funds' else left(sqlerrm,250) end;
    update public.bb_bbook_pending_orders set status='REJECTED',reject_reason=v_reason,updated_at=now()
      where id=v_order.id;
    return jsonb_build_object('status','REJECTED','error',v_reason);
  end;
end;
$function$;
