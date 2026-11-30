-- Migration: Make idempotency keys user-scoped (BE-05)
--
-- Problem: lookup/insert on public.idempotency_keys used only (key, endpoint),
-- so one user's idempotency key could return another user's cached response.
-- Fix: include user_id in the unique constraint and in lookup/insert.
-- Anonymous requests (no valid access token) bypass idempotency entirely, so
-- user_id is always non-NULL when idempotency runs.

DO $$
DECLARE
    cons_name text;
BEGIN
    SELECT conname INTO cons_name
    FROM pg_constraint
    WHERE conrelid = 'public.idempotency_keys'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) LIKE '%(key, endpoint)%';
    IF cons_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.idempotency_keys DROP CONSTRAINT %I', cons_name);
    END IF;
END $$;

ALTER TABLE public.idempotency_keys
    ADD CONSTRAINT idempotency_keys_key_endpoint_user_id_unique UNIQUE (key, endpoint, user_id);
