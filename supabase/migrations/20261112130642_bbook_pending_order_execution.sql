-- Restore the missing Real B-Book pending order RPC migration.
CREATE OR REPLACE FUNCTION public.bb_bbook_cancel_pending_order(p_order_id uuid,p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE v_count integer;
BEGIN
  UPDATE public.bb_bbook_pending_orders
    SET status='CANCELLED',updated_at=now()
    WHERE id=p_order_id AND user_id=p_user_id AND status='PENDING';
  GET DIAGNOSTICS v_count=ROW_COUNT;
  RETURN v_count=1;
END;
$function$;

CREATE OR REPLACE FUNCTION public.bb_bbook_create_pending_order(p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE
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
BEGIN
  IF v_user IS NULL OR v_account IS NULL OR v_symbol IS NULL
     OR v_side NOT IN ('BUY','SELL')
     OR v_type NOT IN ('BUY_LIMIT','SELL_LIMIT','BUY_STOP','SELL_STOP')
     OR coalesce(v_qty,0)<=0 OR coalesce(v_contract,0)<=0 OR coalesce(v_target,0)<=0 THEN
    RAISE EXCEPTION 'Invalid pending order parameters';
  END IF;
  IF (v_type IN ('BUY_LIMIT','BUY_STOP') AND v_side<>'BUY')
     OR (v_type IN ('SELL_LIMIT','SELL_STOP') AND v_side<>'SELL') THEN
    RAISE EXCEPTION 'Pending order side/type mismatch';
  END IF;
  SELECT * INTO v_acc FROM public.trading_accounts
   WHERE id=v_account AND user_id=v_user AND account_mode='real'
     AND status='approved' AND archived_at IS NULL AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Approved REAL account not found'; END IF;

  SELECT coalesce(sum(floating_pnl),0),coalesce(sum(quantity),0)
    INTO v_float,v_total_lots
    FROM public.bb_bbook_positions WHERE account_id=v_account AND status='OPEN';
  SELECT coalesce(v_total_lots,0)+coalesce(sum(quantity),0)
    INTO v_total_lots
    FROM public.bb_bbook_pending_orders WHERE account_id=v_account AND status='PENDING';
  v_equity:=coalesce(v_acc.balance,0)+coalesce(v_acc.credit_bonus,0)+coalesce(v_float,0);
  IF v_equity < 2000 AND v_total_lots+v_qty > 0.40 THEN
    RAISE EXCEPTION 'REAL account equity is below $2,000: maximum total open and pending volume is 0.40 standard lots (current %, requested %)',
      round(v_total_lots,4),round(v_qty,4);
  END IF;

  INSERT INTO public.bb_bbook_pending_orders(
    user_id,account_id,symbol,side,order_type,quantity,contract_size,target_price,stop_loss,take_profit
  ) VALUES(v_user,v_account,v_symbol,v_side,v_type,v_qty,v_contract,v_target,v_sl,v_tp)
  RETURNING * INTO v_order;
  INSERT INTO public.bb_trade_audit_events(account_id,user_id,event_type,account_mode,entity_type,entity_id,details)
  VALUES(v_account,v_user,'BBOOK_PENDING_ORDER_PLACED','real','bbook_pending_order',v_order.id,
    jsonb_build_object('symbol',v_symbol,'side',v_side,'order_type',v_type,'quantity',v_qty,
      'equity_at_placement',v_equity,'total_lots_after_order',v_total_lots+v_qty,
      'small_equity_lot_cap',case when v_equity<2000 then 0.40 else null end));
  RETURN jsonb_build_object('order',to_jsonb(v_order));
END;
$function$;

CREATE OR REPLACE FUNCTION public.bb_bbook_modify_pending_order(
  p_order_id uuid,p_target_price numeric,p_stop_loss numeric DEFAULT NULL,p_take_profit numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO 'public','pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_order public.bb_bbook_pending_orders%rowtype;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_target_price IS NULL OR p_target_price<=0 THEN RAISE EXCEPTION 'Target price must be greater than zero'; END IF;
  IF p_stop_loss IS NOT NULL AND p_stop_loss<=0 THEN RAISE EXCEPTION 'Stop Loss must be greater than zero'; END IF;
  IF p_take_profit IS NOT NULL AND p_take_profit<=0 THEN RAISE EXCEPTION 'Take Profit must be greater than zero'; END IF;
  UPDATE public.bb_bbook_pending_orders
    SET target_price=p_target_price,stop_loss=p_stop_loss,take_profit=p_take_profit,updated_at=now()
    WHERE id=p_order_id AND user_id=v_user AND status='PENDING'
    RETURNING * INTO v_order;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pending order not found or no longer editable'; END IF;
  RETURN jsonb_build_object('success',true,'order',to_jsonb(v_order));
END;
$function$;

REVOKE ALL ON FUNCTION public.bb_bbook_create_pending_order(jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.bb_bbook_cancel_pending_order(uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.bb_bbook_modify_pending_order(uuid,numeric,numeric,numeric) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bb_bbook_create_pending_order(jsonb) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bb_bbook_cancel_pending_order(uuid,uuid) TO authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.bb_bbook_modify_pending_order(uuid,numeric,numeric,numeric) TO authenticated,service_role;
