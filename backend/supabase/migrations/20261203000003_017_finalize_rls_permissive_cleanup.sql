-- Migration: Finalize RLS state - remove leftover permissive anon policies (Medium Finding #3)
--
-- Context:
--   secure_catalog_rls.sql created several "public read" policies as
--   `FOR SELECT TO anon USING (true)`. Later migrations tightened products/
--   categories to authenticated + active, but the anon USING(true) policies
--   for products, product_images and product_attributes were left in place,
--   leaving a permissive anonymous read window (all rows incl. draft/archived).
--
-- Fix:
--   Drop those leftover anon USING(true) policies. Public storefront reads go
--   through the backend (service role), which is unaffected. Authenticated
--   active-read + store_manager CRUD + admin ALL policies remain.
--
-- No schema/architecture changes. No floor/store changes. No rename of prior
-- migrations (rename would break applied-migration tracking).

BEGIN;

DROP POLICY IF EXISTS "Products public read" ON public.products;
DROP POLICY IF EXISTS "Product images public read" ON public.product_images;
DROP POLICY IF EXISTS "Product attributes public read" ON public.product_attributes;

COMMIT;
