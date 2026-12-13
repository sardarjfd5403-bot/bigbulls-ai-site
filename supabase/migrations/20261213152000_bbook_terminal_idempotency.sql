-- Server-side idempotency for authenticated Real B-Book terminal mutations.
-- The unique (user_id, idempotency_key) record and mutation commit in one DB transaction.
CREATE TABLE IF NOT EXISTS public.bb_execution_idempotency (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('open','close','modify','pending','cancel_pending','modify_pending','partial_close','set_balance','auto_toggle','stop')),
  account_id uuid NOT NULL,
  request_hash text NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','completed')),
  response jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (user_id,idempotency_key),
  CHECK ((status='completed') = (response IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS bb_execution_idempotency_created_idx
  ON public.bb_execution_idempotency(created_at);

ALTER TABLE public.bb_execution_idempotency ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bb_execution_idempotency FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.bb_execution_idempotency FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.bb_execution_idempotency TO service_role;

CREATE OR REPLACE FUNCTION public.bb_client_bbook_action(
  p_action text,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions','pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_payload_in jsonb := coalesce(p_payload,'{}'::jsonb);
  v_account uuid := nullif(v_payload_in->>'account_id','')::uuid;
  v_id uuid := nullif(coalesce(v_payload_in->>'position_id',v_payload_in->>'order_id'),'')::uuid;
  v_payload jsonb;
  v_result jsonb;
  v_key uuid;
  v_hash text;
  v_idem public.bb_execution_idempotency%rowtype;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
  IF p_action NOT IN ('open','close','modify','pending','cancel_pending','modify_pending','status') THEN
    RAISE EXCEPTION 'Unsupported B-Book action';
  END IF;

  IF p_action='status' THEN
    IF v_account IS NULL OR NOT EXISTS(
      SELECT 1 FROM public.trading_accounts
      WHERE id=v_account AND user_id=v_user AND account_mode='real'
        AND archived_at IS NULL AND deleted_at IS NULL
    ) THEN RAISE EXCEPTION 'REAL trading account not found'; END IF;
    RETURN jsonb_build_object(
      'account',(SELECT to_jsonb(a) FROM public.trading_accounts a WHERE a.id=v_account AND a.user_id=v_user),
      'positions',(SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.opened_at DESC),'[]'::jsonb)
        FROM public.bb_bbook_positions p WHERE p.account_id=v_account AND p.user_id=v_user),
      'pending_orders',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.created_at DESC),'[]'::jsonb)
        FROM public.bb_bbook_pending_orders o WHERE o.account_id=v_account AND o.user_id=v_user AND o.status='PENDING'),
      'metrics',(SELECT jsonb_build_object('balance',a.balance,'credit_bonus',a.credit_bonus,
        'margin',coalesce((SELECT sum(x.margin_used) FROM public.bb_bbook_positions x WHERE x.account_id=a.id AND x.status='OPEN'),0),
        'floating_pnl',coalesce((SELECT sum(x.floating_pnl) FROM public.bb_bbook_positions x WHERE x.account_id=a.id AND x.status='OPEN'),0))
        FROM public.trading_accounts a WHERE a.id=v_account AND a.user_id=v_user)
    );
  END IF;

  IF v_account IS NULL OR NOT EXISTS(
    SELECT 1 FROM public.trading_accounts
    WHERE id=v_account AND user_id=v_user AND account_mode='real'
      AND archived_at IS NULL AND deleted_at IS NULL
  ) THEN RAISE EXCEPTION 'REAL trading account not found'; END IF;

  -- Old clients remain compatible; updated terminal sends a stable UUID per mutation.
  v_key := coalesce(nullif(v_payload_in->>'idempotency_key','')::uuid,extensions.gen_random_uuid());
  v_hash := encode(extensions.digest(convert_to(p_action||':'||(v_payload_in-'idempotency_key')::text,'UTF8'),'sha256'),'hex');

  INSERT INTO public.bb_execution_idempotency(
    user_id,idempotency_key,action,account_id,request_hash,status
  ) VALUES(v_user,v_key,p_action,v_account,v_hash,'processing')
  ON CONFLICT(user_id,idempotency_key) DO NOTHING
  RETURNING * INTO v_idem;

  IF NOT FOUND THEN
    SELECT * INTO v_idem FROM public.bb_execution_idempotency
      WHERE user_id=v_user AND idempotency_key=v_key FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Idempotency record unavailable; retry safely'; END IF;
    IF v_idem.request_hash<>v_hash OR v_idem.action<>p_action OR v_idem.account_id<>v_account THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different request' USING ERRCODE='22023';
    END IF;
    IF v_idem.status='completed' THEN RETURN v_idem.response; END IF;
    RAISE EXCEPTION 'This order request is already being processed; refresh the ledger before retrying' USING ERRCODE='55P03';
  END IF;

  IF p_action='open' THEN
    IF coalesce((v_payload_in->>'mid')::numeric,0)<=0
      OR coalesce((v_payload_in->>'bid')::numeric,0)<=0
      OR coalesce((v_payload_in->>'ask')::numeric,0)<=0 THEN
      RAISE EXCEPTION 'A valid live bid/ask quote is required';
    END IF;
    v_payload:=v_payload_in||jsonb_build_object('user_id',v_user);
    v_result:=public.bb_bbook_open_position(v_payload);

  ELSIF p_action='close' THEN
    v_id:=nullif(v_payload_in->>'position_id','')::uuid;
    IF v_id IS NULL OR NOT EXISTS(
      SELECT 1 FROM public.bb_bbook_positions
      WHERE id=v_id AND account_id=v_account AND user_id=v_user AND status='OPEN'
    ) THEN RAISE EXCEPTION 'Open REAL position not found'; END IF;
    IF coalesce((v_payload_in->>'exit_price')::numeric,0)<=0 THEN
      RAISE EXCEPTION 'A valid live exit price is required';
    END IF;
    v_payload:=v_payload_in||jsonb_build_object('user_id',v_user,'reason',coalesce(v_payload_in->>'reason','MANUAL CLOSE'));
    v_result:=public.bb_bbook_close_position(v_payload);

  ELSIF p_action='modify' THEN
    v_id:=nullif(v_payload_in->>'position_id','')::uuid;
    IF v_id IS NULL OR NOT EXISTS(
      SELECT 1 FROM public.bb_bbook_positions
      WHERE id=v_id AND account_id=v_account AND user_id=v_user AND status='OPEN'
    ) THEN RAISE EXCEPTION 'Open REAL position not found'; END IF;
    v_payload:=v_payload_in||jsonb_build_object('user_id',v_user);
    v_result:=public.bb_bbook_modify_position(v_payload);

  ELSIF p_action='pending' THEN
    v_payload:=v_payload_in||jsonb_build_object('user_id',v_user);
    v_result:=public.bb_bbook_create_pending_order(v_payload);

  ELSIF p_action='modify_pending' THEN
    v_id:=nullif(v_payload_in->>'order_id','')::uuid;
    IF v_id IS NULL OR NOT EXISTS(
      SELECT 1 FROM public.bb_bbook_pending_orders
      WHERE id=v_id AND account_id=v_account AND user_id=v_user AND status='PENDING'
    ) THEN RAISE EXCEPTION 'Pending REAL order not found'; END IF;
    v_result:=public.bb_bbook_modify_pending_order(
      v_id,
      nullif(v_payload_in->>'target_price','')::numeric,
      nullif(v_payload_in->>'stop_loss','')::numeric,
      nullif(v_payload_in->>'take_profit','')::numeric
    );

  ELSIF p_action='cancel_pending' THEN
    v_id:=nullif(v_payload_in->>'order_id','')::uuid;
    IF v_id IS NULL THEN RAISE EXCEPTION 'Pending order ID required'; END IF;
    IF NOT EXISTS(
      SELECT 1 FROM public.bb_bbook_pending_orders
      WHERE id=v_id AND account_id=v_account AND user_id=v_user AND status='PENDING'
    ) THEN RAISE EXCEPTION 'Pending REAL order not found'; END IF;
    IF public.bb_bbook_cancel_pending_order(v_id,v_user) THEN
      v_result:=jsonb_build_object('success',true,'order_id',v_id);
    ELSE
      RAISE EXCEPTION 'Pending order could not be cancelled';
    END IF;
  END IF;

  UPDATE public.bb_execution_idempotency
    SET status='completed',response=v_result,completed_at=now()
    WHERE user_id=v_user AND idempotency_key=v_key;
  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.bb_client_bbook_action(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bb_client_bbook_action(text,jsonb) TO authenticated;
