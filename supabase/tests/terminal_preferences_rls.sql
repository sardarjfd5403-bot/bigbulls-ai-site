-- Staging-only two-user RLS isolation test. Requires two Auth test users.
BEGIN;
CREATE TEMP TABLE bb_pref_test_users(user_a uuid,user_b uuid);
INSERT INTO bb_pref_test_users
SELECT (array_agg(id ORDER BY created_at DESC))[1],
       (array_agg(id ORDER BY created_at DESC))[2]
FROM (SELECT id,created_at FROM auth.users ORDER BY created_at DESC LIMIT 2) u;

DO $$
DECLARE a uuid; b uuid;
BEGIN
  SELECT user_a,user_b INTO a,b FROM pg_temp.bb_pref_test_users;
  IF a IS NULL OR b IS NULL THEN
    RAISE EXCEPTION 'Create two staging Auth test users before running terminal_preferences_rls.sql';
  END IF;
  INSERT INTO public.bb_terminal_preferences(user_id,selected_symbol,timeframe,favorites,sound_enabled)
    VALUES(a,'XAUUSD','5m',ARRAY['XAUUSD'],true),(b,'EURUSD','15m',ARRAY['EURUSD'],false)
  ON CONFLICT(user_id) DO UPDATE SET selected_symbol=EXCLUDED.selected_symbol,
    timeframe=EXCLUDED.timeframe,favorites=EXCLUDED.favorites,sound_enabled=EXCLUDED.sound_enabled;
  INSERT INTO public.daily_email_preferences(user_id,daily_statement_enabled,kyc_reminder_enabled,ib_marketing_enabled)
    VALUES(a,true,true,false),(b,false,true,true)
  ON CONFLICT(user_id) DO UPDATE SET daily_statement_enabled=EXCLUDED.daily_statement_enabled,
    kyc_reminder_enabled=EXCLUDED.kyc_reminder_enabled,ib_marketing_enabled=EXCLUDED.ib_marketing_enabled;
END
$$;

GRANT SELECT ON pg_temp.bb_pref_test_users TO authenticated;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.role','authenticated',true);
SELECT set_config('request.jwt.claim.sub',(SELECT user_a::text FROM pg_temp.bb_pref_test_users),true);
DO $$
DECLARE a uuid; b uuid; own_rows integer; other_rows integer;
BEGIN
  SELECT user_a,user_b INTO a,b FROM pg_temp.bb_pref_test_users;
  SELECT count(*) INTO own_rows FROM public.bb_terminal_preferences WHERE user_id=a;
  SELECT count(*) INTO other_rows FROM public.bb_terminal_preferences WHERE user_id=b;
  IF own_rows<>1 OR other_rows<>0 THEN
    RAISE EXCEPTION 'User A terminal preferences RLS failed: own %, other %',own_rows,other_rows;
  END IF;
  SELECT count(*) INTO own_rows FROM public.daily_email_preferences WHERE user_id=a;
  SELECT count(*) INTO other_rows FROM public.daily_email_preferences WHERE user_id=b;
  IF own_rows<>1 OR other_rows<>0 THEN
    RAISE EXCEPTION 'User A email preferences RLS failed: own %, other %',own_rows,other_rows;
  END IF;
  PERFORM set_config('request.jwt.claim.sub',b::text,true);
  SELECT count(*) INTO own_rows FROM public.bb_terminal_preferences WHERE user_id=b;
  SELECT count(*) INTO other_rows FROM public.bb_terminal_preferences WHERE user_id=a;
  IF own_rows<>1 OR other_rows<>0 THEN
    RAISE EXCEPTION 'User B terminal preferences RLS failed: own %, other %',own_rows,other_rows;
  END IF;
  SELECT count(*) INTO own_rows FROM public.daily_email_preferences WHERE user_id=b;
  SELECT count(*) INTO other_rows FROM public.daily_email_preferences WHERE user_id=a;
  IF own_rows<>1 OR other_rows<>0 THEN
    RAISE EXCEPTION 'User B email preferences RLS failed: own %, other %',own_rows,other_rows;
  END IF;
END
$$;
ROLLBACK;
