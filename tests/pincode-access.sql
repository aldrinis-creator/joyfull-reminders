-- All checks must be true: browser roles cannot enumerate the directory,
-- while the existing privileged server lookup retains access.
SELECT
  NOT has_table_privilege('anon', 'public.pincodes', 'SELECT') AS anonymous_read_blocked,
  NOT has_table_privilege('authenticated', 'public.pincodes', 'SELECT') AS signed_in_read_blocked,
  has_table_privilege('service_role', 'public.pincodes', 'SELECT') AS server_lookup_allowed,
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.pincodes'::regclass) AS row_security_enabled,
  NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'pincodes'
      AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
  ) AS no_browser_access_policy;