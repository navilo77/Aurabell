-- Initial seed file for local development
-- This file is loaded after migrations during `supabase db reset`.
-- LOCAL DEVELOPMENT ONLY: seed.sql is never executed against a linked
-- (production/staging) project. It is safe to create demo accounts here.

-- ------------------------------------------------------------------
-- Development super-admin account
-- A single, known development user that exercises the `super_admin` role
-- end-to-end (admin endpoints + floors RLS). Assigned to exactly one
-- account; never applied broadly. Idempotent (safe to re-run).
--
-- Login (local only): superadmin@aurabell.local / ChangeMe123!
-- ------------------------------------------------------------------

-- 1. Ensure the super_admin role exists (defensive; migration 014 also does this).
INSERT INTO public.roles (name, description)
VALUES ('super_admin', 'Super administrator (cross-store platform administration)')
ON CONFLICT (name) DO NOTHING;

-- 2. Create the auth user (GoTrue) with a fixed UUID.
INSERT INTO auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, created_at, updated_at,
    raw_app_meta_data, raw_user_meta_data
)
VALUES (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-0000-0000-000000000000',
    'authenticated', 'authenticated', 'superadmin@aurabell.local',
    crypt('ChangeMe123!', gen_salt('bf')),
    NOW(), NOW(), NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 3. Create the public profile.
INSERT INTO public.profiles (id, full_name, email, status)
VALUES (
    '00000000-0000-4000-8000-000000000001',
    'Dev Super Admin', 'superadmin@aurabell.local', 'active'
)
ON CONFLICT (id) DO NOTHING;

-- 4. Grant super_admin to that user (global scope, store_id NULL).
INSERT INTO public.user_roles (user_id, role_id)
SELECT
    '00000000-0000-4000-8000-000000000001',
    (SELECT id FROM public.roles WHERE name = 'super_admin')
WHERE NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = '00000000-0000-4000-8000-000000000001'
      AND role_id = (SELECT id FROM public.roles WHERE name = 'super_admin')
      AND store_id IS NULL
);