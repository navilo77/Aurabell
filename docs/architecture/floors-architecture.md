# Floor Architecture (Canonical)

> Status: LOCKED. This document is the single source of truth for the Floor
> feature. Do not change the architecture without explicit owner approval.

## Entity

A **Floor is GLOBAL**. It is a storefront discovery grouping (a curated
"destination") and is **not** owned by any single store.

## Relationship

```
Floor (1)
  → Stores (N)
    → Products (N)
```

- A floor groups many stores.
- Each store belongs to at most one floor (optional).
- Products remain scoped to their own store (existing Store → Products rule).

## Database

- Table: `public.floors`
  - `id`, `name`, `slug` (UNIQUE), `description`, `sort_order`,
    `is_active`, `created_at`, `updated_at`.
- Relationship column lives on the **store**, not the floor:
  - `public.stores.floor_id UUID REFERENCES public.floors(id) ON DELETE SET NULL`
  - Index: `idx_stores_floor_id`
- There is **no** `floors.store_id` column and none must be added.
- Deleting a floor never deletes stores; `stores.floor_id` becomes `NULL`
  (store independence is preserved).

## Public

- Anonymous and authenticated users can read **active** floors only.
- Floor list: `GET /api/v1/floors`
- Floor detail (with active stores): `GET /api/v1/floors/{slug}`
- Active stores on a floor: `GET /api/v1/floors/{slug}/stores`
- An **inactive** floor is not accessible on the public storefront
  (detail/stores return `404`).

## Admin

Only `super_admin` can manage floors:

- create: `POST /api/v1/admin/floors`
- read (list incl. inactive): `GET /api/v1/admin/floors`
- read (by id): `GET /api/v1/admin/floors/{floor_id}`
- update / deactivate: `PATCH /api/v1/admin/floors/{floor_id}`

**Hard delete is not supported.** Deactivation is done via
`PATCH ... { "is_active": false }`.

## Store Admin

A Store Admin **cannot** create, read, update, or deactivate floors.
Floor management endpoints require the `super_admin` role (server-side
`require_role("super_admin")` plus RLS). A Store Admin only manages their own
store, including assigning it to an active floor via the store form
(`stores.floor_id`).

## Authorization Summary

| Role          | Floor access                          |
|---------------|---------------------------------------|
| Anonymous     | read active floors (public)           |
| Customer      | read active floors (public)           |
| Store Admin   | no floor management (403 on admin)    |
| Super Admin   | full create/read/update/deactivate    |

Server-side authorization is the boundary; UI visibility is not.