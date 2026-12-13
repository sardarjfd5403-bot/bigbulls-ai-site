-- Restore the live support-ticket AAL2 mutation gate after its helper is defined.
DROP POLICY IF EXISTS client_kyc_aal2_gate ON public.support_tickets;
CREATE POLICY client_kyc_aal2_gate ON public.support_tickets
  FOR ALL TO authenticated
  USING (public.is_bigbulls_admin() OR private.client_platform_access_allowed())
  WITH CHECK (public.is_bigbulls_admin() OR private.client_platform_access_allowed());
