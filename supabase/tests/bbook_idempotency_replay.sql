-- Staging-only regression for the cached-response path. Requires one approved Real
-- account owned by an authenticated test user. Run as a privileged test role; the JWT
-- subject is set to the fixture owner. No financial mutation is executed.
BEGIN;
DO $$
DECLARE
  fixture record;
  request_payload jsonb;
  key uuid := 'd0d0d0d0-0000-4000-8000-000000000001';
  expected jsonb := '{"success":true,"test":"cached-idempotent-response"}'::jsonb;
  actual jsonb;
  rejected boolean := false;
BEGIN
  SELECT id,user_id INTO fixture
  FROM public.trading_accounts
  WHERE account_mode='real' AND status='approved'
    AND archived_at IS NULL AND deleted_at IS NULL
  ORDER BY created_at DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE NOTICE 'SKIP: create an approved Real staging test account before running this test.';
    RETURN;
  END IF;

  request_payload := jsonb_build_object('account_id',fixture.id::text);
  INSERT INTO public.bb_execution_idempotency(
    user_id,idempotency_key,action,account_id,request_hash,status,response,completed_at
  ) VALUES(
    fixture.user_id,key,'open',fixture.id,
    encode(extensions.digest(convert_to('open:'||(request_payload::text),'UTF8'),'sha256'),'hex'),
    'completed',expected,now()
  );

  PERFORM set_config('request.jwt.claim.sub',fixture.user_id::text,true);
  PERFORM set_config('request.jwt.claim.role','authenticated',true);

  actual := public.bb_client_bbook_action(
    'open',request_payload||jsonb_build_object('idempotency_key',key::text)
  );
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Idempotency replay returned %, expected %',actual,expected;
  END IF;

  BEGIN
    PERFORM public.bb_client_bbook_action(
      'open',request_payload||jsonb_build_object('idempotency_key',key::text,'symbol','XAUUSD')
    );
  EXCEPTION WHEN OTHERS THEN
    rejected := SQLERRM ILIKE '%different request%';
  END;
  IF NOT rejected THEN
    RAISE EXCEPTION 'Idempotency key reuse with a different payload was not rejected';
  END IF;
END
$$;
ROLLBACK;
