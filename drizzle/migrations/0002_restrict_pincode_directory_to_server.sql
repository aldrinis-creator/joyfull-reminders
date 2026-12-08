DROP POLICY IF EXISTS "pincodes readable by signed-in users" ON public.pincodes;
REVOKE SELECT ON TABLE public.pincodes FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.pincodes TO service_role;
ALTER TABLE public.pincodes ENABLE ROW LEVEL SECURITY;