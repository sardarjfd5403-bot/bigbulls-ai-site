-- Hardening for the 33 SECURITY DEFINER RPCs currently executable by authenticated.
-- This does not revoke any grants or alter function bodies/financial logic.
-- Public is not CREATE-writable by anon/authenticated in the audited project.
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %s SET search_path = pg_catalog, public, auth, pg_temp',
      fn.signature
    );
  END LOOP;
END
$$;
