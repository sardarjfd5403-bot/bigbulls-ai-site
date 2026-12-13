CREATE OR REPLACE FUNCTION public.bb_paper_open_position(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_account public.trading_accounts%rowtype;
  v_settings public.bb_execution_settings%rowtype;
  v_ledger public.bb_paper_execution_accounts%rowtype;
  v_account_risk public.bb_account_risk_controls%rowtype;
  v_user uuid := (p->>'user_id')::uuid;
  v_account_id uuid := nullif(p->>'account_id','')::uuid;
  v_paper_id uuid := (p->>'paper_account_id')::uuid;
  v_mode text := p->>'account_mode';
  v_symbol text := upper(replace(p->>'symbol','/',''));
  v_side text := p->>'side';
  v_qty numeric := (p->>'quantity')::numeric;
  v_price numeric := (p->>'fill_price')::numeric;
  v_sl numeric := nullif(p->>'stop_loss','')::numeric;
  v_tp numeric := nullif(p->>'take_profit','')::numeric;
  v_spread numeric := coalesce(nullif(p->>'spread_cost','')::numeric,0);
  v_commission numeric := coalesce(nullif(p->>'commission','')::numeric,0);
  v_slippage numeric := coalesce(nullif(p->>'slippage','')::numeric,0);
  v_contract numeric; v_risk numeric; v_cost numeric;
  v_open_count integer; v_open_risk numeric; v_open_margin numeric; v_open_float numeric;
  v_max_risk numeric; v_max_daily numeric; v_max_aggregate numeric; v_max_open integer;
  v_leverage integer; v_margin numeric; v_equity numeric; v_free_margin numeric;
  v_trade public.bb_paper_execution_trades%rowtype;
  v_today date := (now() at time zone 'utc')::date;
begin
  if v_user is null or v_paper_id is null or v_mode not in ('demo','real') then raise exception 'Invalid account context'; end if;
  if v_account_id is null and v_mode <> 'demo' then raise exception 'A linked Real account is required'; end if;
  if v_symbol not in ('EURUSD','GBPUSD','USDJPY','XAUUSD','BTCUSDT','ETHUSDT','BNBUSDT','SOLUSDT','XRPUSDT','DOGEUSDT') then raise exception 'Unsupported instrument'; end if;
  if v_side not in ('BUY','SELL') or coalesce(v_qty,0)<=0 or coalesce(v_price,0)<=0 then raise exception 'Invalid order parameters'; end if;
  if v_sl is not null and ((v_side='BUY' and v_sl>=v_price) or (v_side='SELL' and v_sl<=v_price)) then raise exception 'Stop loss is on the wrong side of entry'; end if;
  if v_tp is not null and ((v_side='BUY' and v_tp<=v_price) or (v_side='SELL' and v_tp>=v_price)) then raise exception 'Take profit is on the wrong side of entry'; end if;

  if v_account_id is not null then
    select * into v_account from public.trading_accounts where id=v_account_id and user_id=v_user
      and account_mode=v_mode and status='approved' and archived_at is null and deleted_at is null for update;
    if not found then raise exception 'Approved trading account not found'; end if;
  end if;

  select * into v_settings from public.bb_execution_settings where singleton=true;
  if not found or v_settings.global_halt or not v_settings.paper_execution_enabled
     or (v_mode='demo' and not v_settings.demo_execution_enabled) then raise exception 'Paper execution is disabled by administrator'; end if;

  select * into v_ledger from public.bb_paper_execution_accounts
    where id=v_paper_id and user_id=v_user and account_mode=v_mode and account_id is not distinct from v_account_id for update;
  if not found then raise exception 'Paper ledger unavailable'; end if;
  if v_ledger.emergency_stop then raise exception 'Emergency stop is active'; end if;
  if v_ledger.current_day<>v_today then
    update public.bb_paper_execution_accounts set current_day=v_today,daily_realized=0,updated_at=now() where id=v_paper_id;
    v_ledger.daily_realized:=0;
  end if;

  v_max_risk:=v_settings.max_risk_per_trade_pct;
  v_max_daily:=v_settings.max_daily_loss_pct;
  v_max_aggregate:=v_settings.max_aggregate_risk_pct;
  v_max_open:=least(100,greatest(1,v_settings.max_open_positions));
  v_leverage:=greatest(1,least(v_settings.max_leverage,coalesce(nullif(split_part(v_account.requested_leverage,':',2),'')::integer,v_settings.max_leverage)));
  if v_account_id is not null then
    select * into v_account_risk from public.bb_account_risk_controls where account_id=v_account_id and user_id=v_user;
    if found then
      if not v_account_risk.trading_enabled then raise exception 'Trading is disabled for this account'; end if;
      v_max_risk:=least(v_max_risk,v_account_risk.max_risk_per_trade_pct);
      v_max_daily:=least(v_max_daily,v_account_risk.max_daily_loss_pct);
      v_max_aggregate:=least(v_max_aggregate,v_account_risk.max_aggregate_risk_pct);
      v_max_open:=least(v_max_open,v_account_risk.max_open_positions);
    end if;
  end if;

  v_contract:=case when v_symbol in ('EURUSD','GBPUSD','USDJPY') then 100000 when v_symbol='XAUUSD' then 100 else 1 end;
  v_risk:=case when v_sl is null then 0 else abs(v_price-v_sl)*v_qty*v_contract end;
  v_cost:=v_spread+v_commission+v_slippage;
  v_margin:=case when v_symbol='USDJPY' then (v_qty*v_contract)/v_leverage else (v_price*v_qty*v_contract)/v_leverage end;

  select count(*),coalesce(sum(risk_amount),0),
    coalesce(sum(case when symbol='USDJPY' then quantity*100000/v_leverage else entry_price*quantity*
      case when symbol in ('EURUSD','GBPUSD') then 100000 when symbol='XAUUSD' then 100 else 1 end/v_leverage end),0),
    coalesce(sum(unrealized_pnl),0)
    into v_open_count,v_open_risk,v_open_margin,v_open_float
    from public.bb_paper_execution_trades where paper_account_id=v_paper_id and status='OPEN';

  if v_open_count>=v_max_open then raise exception 'Maximum open positions reached (limit %)',v_max_open; end if;
  if v_risk>v_ledger.virtual_balance*v_max_risk/100 then raise exception 'Trade exceeds per-trade risk limit'; end if;
  if v_open_risk+v_risk>v_ledger.virtual_balance*v_max_aggregate/100 then raise exception 'Trade exceeds aggregate risk limit'; end if;
  if v_ledger.daily_realized<=-(v_ledger.starting_balance*v_max_daily/100) then raise exception 'Daily loss limit reached'; end if;
  if v_ledger.virtual_balance<v_cost then raise exception 'Insufficient virtual balance for costs'; end if;

  v_equity:=v_ledger.virtual_balance+v_open_float;
  v_free_margin:=v_equity-v_open_margin;
  if v_margin>v_free_margin then raise exception 'Insufficient free margin: required %, available %',round(v_margin,2),round(greatest(0,v_free_margin),2); end if;

  insert into public.bb_paper_execution_trades(account_id,paper_account_id,user_id,account_mode,execution_mode,symbol,side,quantity,
    entry_price,mark_price,stop_loss,take_profit,spread_cost,commission,slippage,risk_amount,source)
  values(v_account_id,v_paper_id,v_user,v_mode,'PAPER',v_symbol,v_side,v_qty,v_price,v_price,v_sl,v_tp,
    v_spread,v_commission,v_slippage,v_risk,left(coalesce(p->>'source','MANUAL'),80)) returning * into v_trade;
  update public.bb_paper_execution_accounts set virtual_balance=virtual_balance-v_cost,daily_realized=daily_realized-v_cost,updated_at=now()
    where id=v_paper_id;
  insert into public.bb_trade_audit_events(account_id,user_id,event_type,account_mode,entity_type,entity_id,details)
  values(v_account_id,v_user,'PAPER_POSITION_OPENED',v_mode,'paper_trade',v_trade.id,
    jsonb_build_object('execution_mode','PAPER','symbol',v_symbol,'side',v_side,'quantity',v_qty,'fill_price',v_price,
      'leverage',v_leverage,'margin_required',v_margin,'free_margin_before',v_free_margin));
  return jsonb_build_object('trade',to_jsonb(v_trade),'execution_mode','PAPER','margin_required',v_margin,
    'free_margin_after',v_free_margin-v_margin,'leverage',v_leverage);
end;
$function$;


update public.bb_execution_settings set max_open_positions=100,updated_at=now() where singleton=true;
update public.bb_bbook_settings set max_open_positions=100,updated_at=now() where singleton=true;
