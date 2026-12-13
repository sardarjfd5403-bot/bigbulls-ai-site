-- Transaction-scoped Demo partial-close accounting regression.
-- Use valid protective prices (SL below and TP above the BUY entry) to satisfy trade constraints.
BEGIN;
DO $$
DECLARE
  v_user uuid := '10000000-0000-4000-8000-000000000001';
  v_account uuid := '20000000-0000-4000-8000-000000000001';
  v_paper uuid := '30000000-0000-4000-8000-000000000001';
  v_trade uuid := '40000000-0000-4000-8000-000000000001';
  v_result jsonb;
  v_closed public.bb_paper_execution_trades%rowtype;
  v_remaining public.bb_paper_execution_trades%rowtype;
  v_balance numeric;
  v_daily numeric;
BEGIN
  INSERT INTO public.bb_paper_execution_accounts(
    id,account_id,user_id,account_mode,starting_balance,virtual_balance,current_day
  ) VALUES(v_paper,v_account,v_user,'demo',10000,10000,(now() at time zone 'utc')::date);

  INSERT INTO public.bb_paper_execution_trades(
    id,account_id,user_id,account_mode,execution_mode,symbol,side,quantity,entry_price,mark_price,
    stop_loss,take_profit,spread_cost,commission,slippage,risk_amount,unrealized_pnl,status,source,paper_account_id,trailing_distance
  ) VALUES(
    v_trade,v_account,v_user,'demo','PAPER','EURUSD','BUY',0.10,1.10000,1.10100,
    1.09000,1.12000,1.00,0.50,0.20,50.00,10.00,'OPEN','LOCAL_TEST',v_paper,0
  );

  v_result:=public.bb_paper_close_position(jsonb_build_object(
    'user_id',v_user,'paper_account_id',v_paper,'trade_id',v_trade,
    'exit_price',1.10200,'close_quantity',0.04,
    'spread_cost',0.10,'commission',0.02,'slippage',0.03,'reason','TEST PARTIAL CLOSE'
  ));

  IF coalesce((v_result->>'partial')::boolean,false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Demo partial close did not return partial=true';
  END IF;
  SELECT * INTO v_closed FROM public.bb_paper_execution_trades
    WHERE id=(v_result->'trade'->>'id')::uuid;
  SELECT * INTO v_remaining FROM public.bb_paper_execution_trades WHERE id=v_trade;
  IF v_closed.status<>'CLOSED' OR abs(v_closed.quantity-0.04)>0.00000001 THEN
    RAISE EXCEPTION 'Closed portion incorrect: status %, quantity %',v_closed.status,v_closed.quantity;
  END IF;
  IF v_remaining.status<>'OPEN' OR abs(v_remaining.quantity-0.06)>0.00000001 THEN
    RAISE EXCEPTION 'Remaining position incorrect: status %, quantity %',v_remaining.status,v_remaining.quantity;
  END IF;
  IF abs(v_closed.realized_pnl-7.85)>0.01 THEN
    RAISE EXCEPTION 'Closed portion P/L incorrect: %',v_closed.realized_pnl;
  END IF;
  IF abs(v_remaining.spread_cost-0.60)>0.01 OR abs(v_remaining.commission-0.30)>0.01
     OR abs(v_remaining.slippage-0.12)>0.01 OR abs(v_remaining.risk_amount-30)>0.01
     OR abs(v_remaining.unrealized_pnl-6)>0.01 THEN
    RAISE EXCEPTION 'Remaining cost/risk/P&L allocation incorrect';
  END IF;
  SELECT virtual_balance,daily_realized INTO v_balance,v_daily
    FROM public.bb_paper_execution_accounts WHERE id=v_paper;
  IF abs(v_balance-10007.85)>0.01 OR abs(v_daily-7.85)>0.01 THEN
    RAISE EXCEPTION 'Demo ledger balance/P&L incorrect: balance %, daily %',v_balance,v_daily;
  END IF;
END;
$$;
ROLLBACK;
