-- Migration 014: Seed the super_admin role definition.
-- The application code and RLS policies already gate on the `super_admin`
-- role (admin router, floors RLS, store floor-assignment bypass), but the
-- original seed (010) never created it. This adds the role definition only.
--
-- Safety: this seeds a role row, NOT any user assignment. No user receives
-- super_admin here, so production is unaffected until an admin explicitly
-- grants the role. Idempotent.

INSERT INTO public.roles (name, description)
VALUES ('super_admin', 'Super administrator (cross-store platform administration)')
ON CONFLICT (name) DO NOTHING;