-- Run with a privileged PostgreSQL test connection. The fake UUID has no admin row.
-- Every call is made as the authenticated role and the transaction is rolled back.
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
SELECT set_config('request.jwt.claim.role','authenticated',true);
DO $$
DECLARE
  test record;
  statement text;
  message text;
  denied boolean;
BEGIN
  FOR test IN
    SELECT p.proname
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public'
      AND p.prosecdef
      AND has_function_privilege('authenticated',p.oid,'EXECUTE')
      AND (p.proname LIKE 'admin_%' OR p.proname IN ('bb_bbook_admin_control','bb_bbook_admin_status'))
    ORDER BY p.proname
  LOOP
    statement := CASE test.proname
      WHEN 'admin_adjust_account_balance' THEN 'select public.admin_adjust_account_balance(null,1,''test'')'
      WHEN 'admin_adjust_partner_wallet' THEN 'select public.admin_adjust_partner_wallet(null,''credit'',1,''test'')'
      WHEN 'admin_broadcast_client_notice' THEN 'select public.admin_broadcast_client_notice(''test'',''test'')'
      WHEN 'admin_complete_withdrawal' THEN 'select public.admin_complete_withdrawal(null,''test-ref'')'
      WHEN 'admin_create_topup_card' THEN 'select public.admin_create_topup_card(null,1,1,''test'')'
      WHEN 'admin_list_topup_cards' THEN 'select public.admin_list_topup_cards()'
      WHEN 'admin_list_users' THEN 'select public.admin_list_users()'
      WHEN 'admin_review_account_transfer' THEN 'select public.admin_review_account_transfer(null,''approved'',''test'')'
      WHEN 'admin_review_partner_payout' THEN 'select public.admin_review_partner_payout(null,''approved'',''test'')'
      WHEN 'admin_review_product_order' THEN 'select public.admin_review_product_order(null,''approved'',''test'')'
      WHEN 'admin_review_trading_account' THEN 'select public.admin_review_trading_account(null,''approved'',''test'')'
      WHEN 'admin_review_wallet_transaction' THEN 'select public.admin_review_wallet_transaction(null,''approved'',''test'')'
      WHEN 'admin_set_partner_status' THEN 'select public.admin_set_partner_status(null,''approved'',null)'
      WHEN 'admin_set_user_role' THEN 'select public.admin_set_user_role(''nobody@example.invalid'',false)'
      WHEN 'admin_update_partner_commission_rate' THEN 'select public.admin_update_partner_commission_rate(''L1'',1,true)'
      WHEN 'bb_bbook_admin_control' THEN 'select public.bb_bbook_admin_control(''status'',''{}''::jsonb)'
      WHEN 'bb_bbook_admin_status' THEN 'select public.bb_bbook_admin_status()'
      ELSE NULL
    END;
    IF statement IS NULL THEN CONTINUE; END IF;
    denied := false;
    message := NULL;
    BEGIN
      EXECUTE statement;
    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS message = MESSAGE_TEXT;
      denied := message ILIKE '%admin permission%'
        OR message ILIKE '%administrator%'
        OR message ILIKE '%admin access%';
    END;
    IF NOT denied THEN
      RAISE EXCEPTION 'SECURITY REGRESSION: % was not rejected for a normal client (%).',
        test.proname, COALESCE(message,'call unexpectedly succeeded');
    END IF;
  END LOOP;
END
$$;
ROLLBACK;
