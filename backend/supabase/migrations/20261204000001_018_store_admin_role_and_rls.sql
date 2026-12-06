-- Migration 018: Seed store_admin role + add RLS write policies for user_roles
-- Part of RBAC canonicalization: store_admin is the approved Store Admin role name.
-- Option 2 for legacy admin: admin remains separate; store_admin added for new assignments.
-- Existing store_manager assignments preserved; no silent migration.

BEGIN;

-- 1. Seed the canonical store_admin role definition
INSERT INTO public.roles (name, description)
VALUES ('store_admin', 'Store administrator (manages users, products, orders within own store)')
ON CONFLICT (name) DO NOTHING;

-- 2. RLS write policies for user_roles (role assignment management)
-- The application uses a privileged DB connection that bypasses RLS for writes,
-- but these policies provide defense-in-depth and enforce boundaries for
-- any direct or lower-privilege connections.

-- 2a. Store Admin can INSERT role assignments within their own store
-- Only for non-super_admin, non-admin roles (store_admin, store_manager, inventory_manager, order_manager, support_agent)
CREATE POLICY "Store admin can assign roles in own store" ON public.user_roles
    FOR INSERT TO authenticated
    WITH CHECK (
        store_id IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = auth.uid()
            AND ur.store_id = public.user_roles.store_id
            AND r.name IN ('store_admin', 'store_manager')
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.roles r
            WHERE r.id = public.user_roles.role_id
            AND r.name IN ('super_admin', 'admin')
        )
    );

-- 2b. Store Admin can UPDATE role assignments within their own store
CREATE POLICY "Store admin can update roles in own store" ON public.user_roles
    FOR UPDATE TO authenticated
    USING (
        store_id IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = auth.uid()
            AND ur.store_id = public.user_roles.store_id
            AND r.name IN ('store_admin', 'store_manager')
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.roles r
            WHERE r.id = public.user_roles.role_id
            AND r.name IN ('super_admin', 'admin')
        )
    )
    WITH CHECK (
        store_id IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = auth.uid()
            AND ur.store_id = public.user_roles.store_id
            AND r.name IN ('store_admin', 'store_manager')
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.roles r
            WHERE r.id = public.user_roles.role_id
            AND r.name IN ('super_admin', 'admin')
        )
    );

-- 2c. Store Admin can DELETE role assignments within their own store
CREATE POLICY "Store admin can remove roles in own store" ON public.user_roles
    FOR DELETE TO authenticated
    USING (
        store_id IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = auth.uid()
            AND ur.store_id = public.user_roles.store_id
            AND r.name IN ('store_admin', 'store_manager')
        )
        AND NOT EXISTS (
            SELECT 1 FROM public.roles r
            WHERE r.id = public.user_roles.role_id
            AND r.name IN ('super_admin', 'admin')
        )
    );

-- 2d. Super Admin can manage all role assignments (platform-wide)
-- This is a permissive policy for super_admin; backend enforcement remains primary
CREATE POLICY "Super admin can manage all role assignments" ON public.user_roles
    FOR ALL TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = auth.uid()
            AND r.name = 'super_admin'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.user_roles ur
            JOIN public.roles r ON r.id = ur.role_id
            WHERE ur.user_id = auth.uid()
            AND r.name = 'super_admin'
        )
    );

COMMIT;