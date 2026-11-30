DROP POLICY IF EXISTS "pincodes readable by everyone" ON public.pincodes;
REVOKE SELECT ON public.pincodes FROM anon;
GRANT SELECT ON public.pincodes TO authenticated;
GRANT ALL ON public.pincodes TO service_role;
CREATE POLICY "pincodes readable by signed-in users" ON public.pincodes FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL);