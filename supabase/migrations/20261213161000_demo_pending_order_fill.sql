-- Atomic server-side fill for Demo pending orders. The pending row lock,
-- paper trade creation and FILLED transition commit in one transaction.
CREATE OR REPLACE FUNCTION public.bb_paper_trigger_pending_order(
  p_order_id uuid,
  p_fill_price numeric,
  p_spread_cost numeric DEFAULT 0,
  p_commission numeric DEFAULT 0,
  p_slippage numeric DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','pg_temp'
AS $function$
DECLARE
  v_order public.bb_execution_pending_orders%rowtype;
  v_result jsonb;
  v_trade_id uuid;
BEGIN
  IF p_order_id IS NULL OR p_fill_price IS NULL OR p_fill_price<=0
     OR coalesce(p_spread_cost,0)<0 OR coalesce(p_commission,0)<0 OR coalesce(p_slippage,0)<0 THEN
    RAISE EXCEPTION 'Invalid Demo pending order fill values';
  END IF;
  SELECT * INTO v_order
  FROM public.bb_execution_pending_orders
  WHERE id=p_order_id AND account_mode='demo'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Demo pending order not found'; END IF;
  IF v_order.status<>'PENDING' THEN
    RETURN jsonb_build_object('status',v_order.status,'order_id',v_order.id,'position_id',v_order.filled_position_id);
  END IF;

  BEGIN
    v_result := public.bb_paper_open_position(jsonb_build_object(
      'user_id',v_order.user_id,
      'account_id',v_order.account_id,
      'paper_account_id',v_order.paper_account_id,
      'account_mode','demo',
      'symbol',v_order.symbol,
      'side',v_order.side,
      'quantity',v_order.quantity,
      'fill_price',p_fill_price,
      'stop_loss',v_order.stop_loss,
      'take_profit',v_order.take_profit,
      'spread_cost',coalesce(p_spread_cost,0),
      'commission',coalesce(p_commission,0),
      'slippage',coalesce(p_slippage,0),
      'source','PENDING_ORDER:'||v_order.id::text
    ));
    EXCEPTION WHEN OTHERS THEN
    UPDATE public.bb_execution_pending_orders
      SET status='REJECTED',error_message=left(SQLERRM,500),updated_at=now()
      WHERE id=v_order.id AND status='PENDING';
    RETURN jsonb_build_object('status','REJECTED','order_id',v_order.id,'error',SQLERRM);
  END;
  v_trade_id := nullif(v_result->'trade'->>'id','')::uuid;
  IF v_trade_id IS NULL THEN RAISE EXCEPTION 'Demo pending order did not create a position'; END IF;
  UPDATE public.bb_execution_pending_orders
  SET status='FILLED',filled_position_id=v_trade_id,filled_at=now(),updated_at=now()
  WHERE id=v_order.id;
  RETURN jsonb_build_object('status','FILLED','order_id',v_order.id,'position_id',v_trade_id,'trade',v_result->'trade');
END;
$function$;
REVOKE ALL ON FUNCTION public.bb_paper_trigger_pending_order(uuid,numeric,numeric,numeric,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.bb_paper_trigger_pending_order(uuid,numeric,numeric,numeric,numeric) TO service_role;
