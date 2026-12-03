-- Migration: Fix cross-user leak in user_roles / roles RLS (Critical Finding #1)
--
-- Problem:
--   fix_system_rls.sql created two SELECT policies with USING (true):
--     * "Authenticated users can read user_roles" -> any authenticated user could
--       read EVERY user's role + store_id assignment (cross-store tenant leak).
--     * "Authenticated users can read roles" -> acceptable (role definitions only),
--       kept but recreated for clarity/auditability.
--
-- Fix:
--   * Drop the over-permissive user_roles SELECT policy.
--   * Keep "Users can view own roles" (user_id = auth.uid()).
--   * Add "Admins can read all user_roles" for admin/super_admin/owner only.
--   * Keep roles readable by authenticated users (role names are not secret and
--     are needed by the app for role checks/UI).
--
-- No schema/architecture changes. No floor/store changes.

BEGIN;

-- Drop the leaky policy (idempotent).
DROP POLICY IF EXISTS "Authenticated users can read user_roles" ON public.user_roles;

-- Ensure the own-roles policy exists (idempotent).
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'user_roles'
          AND policyname = 'Users can view own roles'
    ) THEN
        CREATE POLICY "Users can view own roles"
        ON public.user_roles
        FOR SELECT TO authenticated
        USING (user_id = auth.uid());
    END IF;
END $$;

-- Admins/super_admin/owner may read all role assignments (for role management).
DROP POLICY IF EXISTS "Admins can read all user_roles" ON public.user_roles;
CREATE POLICY "Admins can read all user_roles"
ON public.user_roles
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.name IN ('admin', 'super_admin', 'owner')
    )
);

-- roles: role definitions remain readable by all authenticated users.
DROP POLICY IF EXISTS "Authenticated users can read roles" ON public.roles;
CREATE POLICY "Authenticated users can read roles"
ON public.roles
FOR SELECT TO authenticated
USING (true);

COMMIT;
