-- Admin-gated B-Book controls: global emergency halt.
-- Existing RLS policies are unchanged. The existing admin RPC remains the sole
-- database mutation gateway and retains its is_bigbulls_admin() guard.
CREATE OR REPLACE FUNCTION public.bb_bbook_admin_control(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_settings public.bb_bbook_settings%rowtype;
  v_exec public.bb_execution_settings%rowtype;
  v_pool public.bb_bbook_liquidity_pool%rowtype;
  v_worker public.bb_bbook_worker_config%rowtype;
  v_patch jsonb := '{}'::jsonb;
  v_result jsonb;
  v_amount numeric;
  v_direction text;
  v_note text;
  v_checks jsonb;
  v_halt boolean;
  v_reason text;
  v_request_id bigint;
BEGIN
  IF NOT public.is_bigbulls_admin() OR v_user IS NULL THEN
    RAISE EXCEPTION 'Admin permission required';
  END IF;
  SELECT * INTO v_settings FROM public.bb_bbook_settings WHERE singleton=true FOR UPDATE;
  SELECT * INTO v_exec FROM public.bb_execution_settings WHERE singleton=true FOR UPDATE;
  SELECT * INTO v_pool FROM public.bb_bbook_liquidity_pool WHERE singleton=true FOR UPDATE;
  SELECT * INTO v_worker FROM public.bb_bbook_worker_config WHERE singleton=true FOR UPDATE;

  IF p_action='global_halt' THEN
    IF jsonb_typeof(p_payload->'enabled') IS DISTINCT FROM 'boolean' THEN
      RAISE EXCEPTION 'Global halt enabled must be a boolean';
    END IF;
    v_halt := (p_payload->>'enabled')::boolean;
    v_reason := left(trim(coalesce(p_payload->>'reason','')),250);
    IF v_halt AND length(v_reason)<8 THEN
      RAISE EXCEPTION 'An emergency halt reason of at least 8 characters is required';
    END IF;
    IF NOT v_halt THEN
      v_reason := coalesce(nullif(v_reason,''),'Global halt released by administrator');
    END IF;
    UPDATE public.bb_execution_settings
       SET global_halt=v_halt,
           halt_reason=CASE WHEN v_halt THEN v_reason ELSE NULL END,
           updated_at=now(),
           updated_by=v_user
     WHERE singleton=true
     RETURNING * INTO v_exec;
    INSERT INTO public.bb_trade_audit_events(actor_user_id,event_type,entity_type,details)
      VALUES(v_user,
        CASE WHEN v_halt THEN 'GLOBAL_EXECUTION_HALT_ENABLED' ELSE 'GLOBAL_EXECUTION_HALT_RELEASED' END,
        'execution_settings',
        jsonb_build_object('global_halt',v_halt,'reason',v_reason));
    RETURN jsonb_build_object('success',true,'execution',to_jsonb(v_exec));
  ELSIF p_action='run_worker_now' THEN
    IF v_worker.enabled IS NOT TRUE THEN
      RAISE EXCEPTION 'Risk worker is paused. Enable it before requesting a manual scan';
    END IF;
    IF coalesce(v_worker.worker_secret,'')='' THEN
      RAISE EXCEPTION 'Risk worker secret is not configured';
    END IF;
    v_request_id := net.http_post(
      url := 'https://ztiiyulusburxjkpcfxu.supabase.co/functions/v1/bbook-worker',
      headers := jsonb_build_object(
        'Content-Type','application/json',
        'x-bbook-secret',v_worker.worker_secret
      ),
      body := '{"action":"manual"}'::jsonb,
      timeout_milliseconds := 55000
    );
    IF v_request_id IS NULL THEN
      RAISE EXCEPTION 'Risk worker request could not be queued';
    END IF;
    INSERT INTO public.admin_audit_logs(actor_user_id,action,entity_type,entity_id,details)
      VALUES(v_user,'BBOOK_RISK_WORKER_MANUAL_RUN','bbook_worker_config','singleton',
        jsonb_build_object('source','admin_rpc','request_id',v_request_id,'status','queued'));
    INSERT INTO public.bb_trade_audit_events(actor_user_id,event_type,entity_type,details)
      VALUES(v_user,'BBOOK_RISK_WORKER_MANUAL_RUN_REQUESTED','bbook_worker_config',
        jsonb_build_object('request_id',v_request_id,'status','queued'));
    RETURN jsonb_build_object('success',true,'queued',true,'request_id',v_request_id);
  ELSIF p_action='worker_toggle' THEN
    UPDATE public.bb_bbook_worker_config SET enabled=coalesce((p_payload->>'enabled')::boolean,false),updated_at=now()
      WHERE singleton=true RETURNING * INTO v_worker;
    INSERT INTO public.bb_trade_audit_events(actor_user_id,event_type,entity_type,details)
      VALUES(v_user,CASE WHEN v_worker.enabled THEN 'BBOOK_RISK_WORKER_ENABLED' ELSE 'BBOOK_RISK_WORKER_PAUSED' END,
        'bbook_worker_config',jsonb_build_object('enabled',v_worker.enabled));
    RETURN jsonb_build_object('success',true,'worker',to_jsonb(v_worker)-'worker_secret');
  ELSIF p_action='adjust_liquidity' THEN
    v_amount := (p_payload->>'amount')::numeric;
    v_direction := upper(coalesce(p_payload->>'direction',''));
    v_note := left(trim(coalesce(p_payload->>'note','')),250);
    IF v_amount IS NULL OR v_amount<=0 OR v_amount>1000000000
      OR v_direction NOT IN ('DEPOSIT','WITHDRAWAL') OR length(v_note)<8 THEN
      RAISE EXCEPTION 'Valid amount, direction and verified audit reference (8+ characters) are required';
    END IF;
    SELECT public.bb_bbook_adjust_liquidity(v_amount,v_direction,v_user,v_note) INTO v_result;
    RETURN jsonb_build_object('success',true,'pool',v_result);
  ELSIF p_action='update_settings' THEN
    IF p_payload ? 'default_leverage' THEN
      IF (p_payload->>'default_leverage')::integer NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Default leverage must be 1–500'; END IF;
      v_patch:=v_patch||jsonb_build_object('default_leverage',(p_payload->>'default_leverage')::integer);
    END IF;
    IF p_payload ? 'max_leverage' THEN
      IF (p_payload->>'max_leverage')::integer NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Maximum leverage must be 1–1000'; END IF;
      v_patch:=v_patch||jsonb_build_object('max_leverage',(p_payload->>'max_leverage')::integer);
    END IF;
    IF p_payload ? 'spread_bps' THEN
      v_checks:=p_payload->'spread_bps';
      IF jsonb_typeof(v_checks)<>'object' THEN RAISE EXCEPTION 'Spread configuration must be an object'; END IF;
      IF EXISTS(SELECT 1 FROM jsonb_each_text(v_checks) e
        WHERE e.key NOT IN ('FX','XAUUSD','CRYPTO','INDEX','OIL') OR e.value::numeric<0 OR e.value::numeric>100) THEN
        RAISE EXCEPTION 'Spread values must be 0–100 bps';
      END IF;
      v_patch:=v_patch||jsonb_build_object('spread_bps',v_settings.spread_bps||v_checks);
    END IF;
    IF p_payload ? 'margin_call_level_pct' THEN
      IF (p_payload->>'margin_call_level_pct')::numeric NOT BETWEEN 50 AND 1000 THEN RAISE EXCEPTION 'Margin call level must be 50–1000'; END IF;
      v_patch:=v_patch||jsonb_build_object('margin_call_level_pct',(p_payload->>'margin_call_level_pct')::numeric);
    END IF;
    IF p_payload ? 'stop_out_level_pct' THEN
      IF (p_payload->>'stop_out_level_pct')::numeric NOT BETWEEN 0 AND 100 THEN
        RAISE EXCEPTION 'Stop-out level must be 0–100; 0 disables stop-out';
      END IF;
      v_patch:=v_patch||jsonb_build_object('stop_out_level_pct',(p_payload->>'stop_out_level_pct')::numeric);
    END IF;
    IF p_payload ? 'enabled' THEN
      IF (p_payload->>'enabled')::boolean THEN
        v_checks:=v_exec.live_readiness;
        IF v_exec.live_execution_enabled IS NOT TRUE OR v_exec.global_halt IS TRUE
          OR coalesce((v_checks->>'liquidity_verified')::boolean,false) IS NOT TRUE
          OR coalesce((v_checks->>'settlement_verified')::boolean,false) IS NOT TRUE
          OR coalesce((v_checks->>'regulatory_authorized')::boolean,false) IS NOT TRUE
          OR coalesce((v_checks->>'client_funds_controls_verified')::boolean,false) IS NOT TRUE
          OR coalesce((v_checks->>'reconciliation_verified')::boolean,false) IS NOT TRUE
          OR (v_pool.capital_balance-v_pool.reserved_payout)<=0
          OR v_worker.enabled IS NOT TRUE OR v_worker.last_error IS NOT NULL THEN
          RAISE EXCEPTION 'REAL B-Book readiness failed: check live execution, halt, compliance, available pool capital and risk worker';
        END IF;
      END IF;
      v_patch:=v_patch||jsonb_build_object('enabled',(p_payload->>'enabled')::boolean);
    END IF;
    UPDATE public.bb_bbook_settings SET
      enabled=coalesce((v_patch->>'enabled')::boolean,enabled),
      default_leverage=coalesce((v_patch->>'default_leverage')::integer,default_leverage),
      max_leverage=coalesce((v_patch->>'max_leverage')::integer,max_leverage),
      spread_bps=coalesce(v_patch->'spread_bps',spread_bps),
      margin_call_level_pct=coalesce((v_patch->>'margin_call_level_pct')::numeric,margin_call_level_pct),
      stop_out_level_pct=coalesce((v_patch->>'stop_out_level_pct')::numeric,stop_out_level_pct),
      updated_at=now(),updated_by=v_user
      WHERE singleton=true RETURNING to_jsonb(bb_bbook_settings.*) INTO v_result;
    INSERT INTO public.bb_trade_audit_events(actor_user_id,event_type,entity_type,details)
      VALUES(v_user,'BBOOK_SETTINGS_UPDATED','bbook_settings',v_patch);
    RETURN jsonb_build_object('success',true,'settings',v_result);
  END IF;
  RAISE EXCEPTION 'Unsupported B-Book admin action';
END;
$function$;

REVOKE ALL ON FUNCTION public.bb_bbook_admin_control(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.bb_bbook_admin_control(text,jsonb) TO authenticated;
