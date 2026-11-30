-- Migration 012: Floors Foundation
-- Part of Aura Bell Phase 1 — Floor Database Foundation
-- DO NOT EDIT after applied to any environment.

-- ─── Floors Table ─────────────────────────────────────────────────────────────

CREATE TABLE public.floors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(150) NOT NULL UNIQUE,
    description TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reuse existing updated_at trigger
CREATE TRIGGER set_floors_updated_at
    BEFORE UPDATE ON public.floors
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── RLS for Floors ───────────────────────────────────────────────────────────

ALTER TABLE public.floors ENABLE ROW LEVEL SECURITY;

-- Public discovery: only active floors
CREATE POLICY "Floors public read active"
ON public.floors
FOR SELECT
TO anon, authenticated
USING (is_active = true);

-- Super admin full access
CREATE POLICY "Floors super_admin all"
ON public.floors
FOR ALL
TO authenticated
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

-- ─── Stores: Add floor_id Column ──────────────────────────────────────────────

ALTER TABLE public.stores
ADD COLUMN floor_id UUID REFERENCES public.floors(id) ON DELETE SET NULL;

-- Index for floor-based queries
CREATE INDEX idx_stores_floor_id ON public.stores(floor_id);

-- ─── Seed Initial Floors ──────────────────────────────────────────────────────

INSERT INTO public.floors (name, slug, description, sort_order)
VALUES
    (
        'Aura Gadget',
        'aura-gadget',
        'Smartphones, laptops, audio & accessories — official distributor warranty guaranteed.',
        10
    ),
    (
        'Aura Skin Care',
        'aura-skin-care',
        'Serums, creams, cleansers & treatments — dermatologist tested for radiant skin.',
        20
    )
ON CONFLICT (slug) DO NOTHING;

-- ─── Backfill Existing Stores ─────────────────────────────────────────────────

-- Assign existing stores to their corresponding floors by slug
UPDATE public.stores
SET floor_id = (SELECT id FROM public.floors WHERE slug = 'aura-gadget')
WHERE slug = 'aura-gadget';

UPDATE public.stores
SET floor_id = (SELECT id FROM public.floors WHERE slug = 'aura-skin-care')
WHERE slug = 'aura-skin-care';

-- Note: Any stores without a matching floor slug will have floor_id = NULL
-- This preserves Store independence from Floor per the architecture.

-- ─── Verification Helper (can be run separately) ──────────────────────────────

-- Verify schema
-- SELECT column_name, data_type, is_nullable, column_default
-- FROM information_schema.columns
-- WHERE table_name = 'floors' AND table_schema = 'public'
-- ORDER BY ordinal_position;

-- Verify data
-- SELECT id, name, slug, is_active, sort_order FROM public.floors ORDER BY sort_order;
-- SELECT id, name, slug, floor_id FROM public.stores;

-- Verify FK and index
-- SELECT conname, contype FROM pg_constraint WHERE conrelid = 'public.stores'::regclass;
-- SELECT indexname FROM pg_indexes WHERE tablename = 'stores' AND indexname = 'idx_stores_floor_id';

-- Verify RLS
-- SELECT * FROM pg_policies WHERE tablename = 'floors';
-- SELECT * FROM pg_policies WHERE tablename = 'stores';

-- Verify lifecycle behavior
-- UPDATE public.floors SET is_active = false WHERE slug = 'aura-gadget';
-- SELECT * FROM public.floors WHERE is_active = true;
-- UPDATE public.floors SET is_active = true WHERE slug = 'aura-gadget';

-- Verify ON DELETE SET NULL
-- DELETE FROM public.floors WHERE slug = 'aura-gadget';
-- SELECT id, name, slug, floor_id FROM public.stores WHERE slug = 'aura-gadget';