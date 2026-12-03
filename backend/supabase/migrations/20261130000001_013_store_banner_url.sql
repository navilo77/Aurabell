-- Migration 013: Add banner_url to stores
-- Additive, non-destructive. Backs PUT /stores/{store_id}/banner.
-- No backfill required; existing rows keep NULL.

ALTER TABLE public.stores
ADD COLUMN IF NOT EXISTS banner_url TEXT;