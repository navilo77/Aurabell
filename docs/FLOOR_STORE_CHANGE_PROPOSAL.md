# FLOOR-STORE MANDATORY RELATIONSHIP — Change Proposal

**Status:** IMPLEMENTED — Owner-Approved 2026-12-05 (DEC-FLOOR-019, ADR-018, migration 019)

**Decision ID:** DEC-FLOOR-019 (CONFIRMED 2026-12-05)

## 1. Problem Statement
All stores must be associated with a floor (floor_id NOT NULL). Current SSOT (ADR-015) keeps floor_id nullable; this proposal changes that to mandatory.

## 2. Current SSOT Position
| Reference | Detail |
|-----------|--------|
| ADR-015 | Global floors, **nullable stores.floor_id**, no floor_stores, no hard delete, super-admin-only mutation remain unchanged. |
| ADR-018 (new) | Supersedes ADR-015's nullable rule: `stores.floor_id` is **NOT NULL** (mandatory floor assignment). |
| DATABASE_RELATIONSHIPS.md | loors.stores ON DELETE SET NULL — floor_id nullable per architecture. |
| Migration 012 (20261129000001) | ALTER TABLE stores ADD COLUMN floor_id UUID REFERENCES floors(id) ON DELETE SET NULL; — nullable column added. |
## 3. Current DB State (verified via Docker)
| Store Slug | floor_id |
|------------|--------|
| aura-gadget | NOT NULL (assigned to Aura Gadget floor) |
| aura-skin-care | NOT NULL (assigned to Aura Skin Care floor) |
## 4. Impact Analysis
| Area | Change Required |
|--------|---------------|
| DB Schema | ALTER TABLE public.stores ALTER COLUMN floor_id SET NOT NULL; |
| Migration | New migration 019: enforce NOT NULL constraint (empty string/NULL store inserts blocked) || API Layer | ackend/app/modules/stores/router.py — validate floor_id presence on store create/update || RLS Policies | Verify stores RLS still functions with NOT NULL constraint || Frontend | rontend/app/(admin)/store-admin/* — floor selection mandatory in store creation form || Seed Data | ackend/supabase/seed.sql — ensure new dev stores have floor_id |## 5. Change Management Protocol
| Step | Action | Owner ||------|--------|-------|
| 1. Draft Proposal | Create in OWNER_DECISIONS_REQUIRED.md | Architect + Owner |
| 2. Impact Assessment | Review DB/API/Frontend impact | Architect |
| 3. Owner Approval | Written approval required per CHANGE_MANAGEMENT.md §1 | Owner |
| 4. Implement | Apply schema migration + code changes |
| 5. Verify | Run existing test suites + manual validation | QA |
## 6. Rollback
| ALTER TABLE public.stores ALTER COLUMN floor_id DROP NOT NULL; to reverse. |
