-- Allow Demo paper positions to be partially closed without closing the remaining volume.
-- The RPC remains service_role-only; the authenticated Edge Function validates ownership and fresh quotes.
CREATE OR REPLACE FUNCTION public.bb_paper_close_position(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE
  v_user uuid := (p->>'user_id')::uuid;
  v_paper_id uuid := (p->>'paper_account_id')::uuid;
  v_trade_id uuid := (p->>'trade_id')::uuid;
  v_exit numeric := (p->>'exit_price')::numeric;
  v_close_qty numeric := nullif(p->>'close_quantity','')::numeric;
  v_spread numeric := coalesce(nullif(p->>'spread_cost','')::numeric,0);
  v_commission numeric := coalesce(nullif(p->>'commission','')::numeric,0);
  v_slippage numeric := coalesce(nullif(p->>'slippage','')::numeric,0);
  v_trade public.bb_paper_execution_trades%rowtype;
  v_closed_trade public.bb_paper_execution_trades%rowtype;
  v_ledger public.bb_paper_execution_accounts%rowtype;
  v_contract numeric;
  v_gross numeric;
  v_net numeric;
  v_cost numeric;
  v_ratio numeric;
  v_partial boolean;
  v_today date := (now() at time zone 'utc')::date;
  v_reason text := left(coalesce(p->>'reason','MANUAL CLOSE'),100);
BEGIN
  IF v_user IS NULL OR v_paper_id IS NULL OR v_trade_id IS NULL OR coalesce(v_exit,0)<=0
     OR coalesce(v_spread,0)<0 OR coalesce(v_commission,0)<0 OR coalesce(v_slippage,0)<0 THEN
    RAISE EXCEPTION 'Invalid close request';
  END IF;
  SELECT * INTO v_trade
  FROM public.bb_paper_execution_trades
  WHERE id=v_trade_id AND paper_account_id=v_paper_id AND user_id=v_user AND status='OPEN'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Open paper position not found'; END IF;
  v_close_qty := coalesce(v_close_qty,v_trade.quantity);
  IF v_close_qty<=0 OR v_close_qty>v_trade.quantity THEN
    RAISE EXCEPTION 'Close volume must be greater than zero and no more than the open volume';
  END IF;
  v_partial := v_close_qty<v_trade.quantity;

  SELECT * INTO v_ledger
  FROM public.bb_paper_execution_accounts
  WHERE id=v_paper_id AND user_id=v_user
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Paper ledger not found'; END IF;
  IF v_ledger.current_day<>v_today THEN
    UPDATE public.bb_paper_execution_accounts
      SET current_day=v_today,daily_realized=0,updated_at=now()
      WHERE id=v_paper_id;
  END IF;

  v_contract:=CASE
    WHEN v_trade.symbol IN ('EURUSD','GBPUSD','USDJPY') THEN 100000
    WHEN v_trade.symbol='XAUUSD' THEN 100
    ELSE 1
  END;
  v_gross:=(CASE WHEN v_trade.side='BUY' THEN v_exit-v_trade.entry_price ELSE v_trade.entry_price-v_exit END)
    *v_close_qty*v_contract;
  v_cost:=v_spread+v_commission+v_slippage;
  v_net:=v_gross-v_cost;

  IF v_partial THEN
    v_ratio:=v_close_qty/v_trade.quantity;
    INSERT INTO public.bb_paper_execution_trades(
      account_id,user_id,account_mode,execution_mode,symbol,side,quantity,entry_price,mark_price,exit_price,
      stop_loss,take_profit,spread_cost,commission,slippage,risk_amount,unrealized_pnl,realized_pnl,
      status,source,close_reason,opened_at,closed_at,paper_account_id,trailing_distance
    ) VALUES(
      v_trade.account_id,v_user,v_trade.account_mode,v_trade.execution_mode,v_trade.symbol,v_trade.side,
      v_close_qty,v_trade.entry_price,v_exit,v_exit,v_trade.stop_loss,v_trade.take_profit,
      round(v_trade.spread_cost*v_ratio,8)+v_spread,
      round(v_trade.commission*v_ratio,8)+v_commission,
      round(v_trade.slippage*v_ratio,8)+v_slippage,
      round(v_trade.risk_amount*v_ratio,8),0,v_net,'CLOSED',v_trade.source,
      left(v_reason||' · PARTIAL',100),v_trade.opened_at,now(),v_paper_id,v_trade.trailing_distance
    ) RETURNING * INTO v_closed_trade;

    UPDATE public.bb_paper_execution_trades
    SET quantity=quantity-v_close_qty,
        spread_cost=greatest(0,spread_cost-round(v_trade.spread_cost*v_ratio,8)),
        commission=greatest(0,commission-round(v_trade.commission*v_ratio,8)),
        slippage=greatest(0,slippage-round(v_trade.slippage*v_ratio,8)),
        risk_amount=greatest(0,risk_amount-round(v_trade.risk_amount*v_ratio,8)),
        unrealized_pnl=round(v_trade.unrealized_pnl*(1-v_ratio),8)
    WHERE id=v_trade_id
    RETURNING * INTO v_trade;
  ELSE
    UPDATE public.bb_paper_execution_trades
    SET mark_price=v_exit,exit_price=v_exit,spread_cost=spread_cost+v_spread,
        commission=commission+v_commission,slippage=slippage+v_slippage,
        realized_pnl=v_net,unrealized_pnl=0,status='CLOSED',
        close_reason=v_reason,closed_at=now()
    WHERE id=v_trade_id
    RETURNING * INTO v_closed_trade;
  END IF;

  UPDATE public.bb_paper_execution_accounts
  SET virtual_balance=virtual_balance+v_gross-v_cost,
      daily_realized=(CASE WHEN current_day=v_today THEN daily_realized ELSE 0 END)+v_net,
      current_day=v_today,updated_at=now()
  WHERE id=v_paper_id;

  INSERT INTO public.bb_trade_audit_events(account_id,user_id,event_type,account_mode,entity_type,entity_id,details)
  VALUES(v_trade.account_id,v_user,
    CASE WHEN v_partial THEN 'PAPER_POSITION_PARTIALLY_CLOSED' ELSE 'PAPER_POSITION_CLOSED' END,
    v_trade.account_mode,'paper_trade',v_closed_trade.id,
    jsonb_build_object('execution_mode','PAPER','exit_price',v_exit,'close_quantity',v_close_qty,
      'remaining_quantity',CASE WHEN v_partial THEN v_trade.quantity ELSE 0 END,
      'realized_pnl',v_net,'reason',v_reason));

  RETURN jsonb_build_object(
    'trade',to_jsonb(v_closed_trade),
    'remaining_trade',CASE WHEN v_partial THEN to_jsonb(v_trade) ELSE NULL END,
    'partial',v_partial,'close_quantity',v_close_qty,'realized_pnl',v_net,'execution_mode','PAPER'
  );
END;
$function$;
