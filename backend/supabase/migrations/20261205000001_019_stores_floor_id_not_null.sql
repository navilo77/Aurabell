-- Migration 019: Stores floor_id NOT NULL
-- Part of Aura Bell — DEC-FLOOR-019 (Owner-Approved 2026-12-05)
-- All stores must belong to a floor (floor_id mandatory).
-- Supersedes ADR-015 nullable floor_id rule.

-- ─── Verify No NULL floor_id Before Applying ───────────────────────────────────
-- This migration assumes all existing stores already have floor_id assigned.
-- Run verification first:
-- SELECT id, name, slug, floor_id FROM public.stores WHERE floor_id IS NULL;
-- If any rows returned, backfill them before applying this constraint.

-- ─── Apply NOT NULL Constraint ──────────────────────────────────────────────────

ALTER TABLE public.stores
ALTER COLUMN floor_id SET NOT NULL;

-- ─── Verify Constraint Applied ──────────────────────────────────────────────────

-- Verify schema
-- SELECT column_name, is_nullable FROM information_schema.columns
-- WHERE table_name = 'stores' AND column_name = 'floor_id';

-- Verify data
-- SELECT id, name, slug, floor_id FROM public.stores;
