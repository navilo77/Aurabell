-- Migration: Fix anonymous read leak on stores (Security Finding #2)
--
-- Problem:
--   secure_remaining_unrestricted_tables.sql created:
--     "Stores public read"  FOR SELECT TO anon USING (true)
--   allowing anonymous (and any PostgREST anon request) to read ALL stores,
--   including inactive ones.
--
-- Fix:
--   Replace with active-only anonymous read. Inactive stores are not exposed
--   to anonymous/public discovery. Authenticated admin/store_admin access is
--   unaffected (admin ALL policy + backend service-role queries).
--
-- No schema/architecture changes. No floor/store changes.

BEGIN;

DROP POLICY IF EXISTS "Stores public read" ON public.stores;

CREATE POLICY "Stores public read active"
ON public.stores
FOR SELECT TO anon
USING (status = 'active');

COMMIT;
