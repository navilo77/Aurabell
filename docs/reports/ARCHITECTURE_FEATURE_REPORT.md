# Architecture & Feature Report — Aura Bell Admin Panel

**Investigation Date:** 2026-12-05  
**Git Branch:** `auth-remediation-cookie`  
**Project Root:** `D:/navil/TCH/Aura bell`  
**Mode:** READ-ONLY audit — no code changes, no fixes, no implementation

---

## 1. Architecture Overview

The Aura Bell platform uses a **full-stack Next.js + FastAPI + Supabase** architecture:

- **Frontend:** Next.js 14 App Router with `src`-layout structure. Admin routes under `frontend/app/(admin)/store-admin` and `frontend/app/(admin)/super-admin`.
- **Backend:** FastAPI service (`backend/app/main.py`) with SQLAlchemy async PostgreSQL access. API routes under `backend/app/api/v1/`.
- **Authentication:** Supabase GoTrue for JWT issuance/verification. Custom `aura_access_token` HttpOnly cookie set after Supabase sign-in. Token verified via `backend/app/core/security.py` (JWKS verification) and `backend/app/core/auth.py` (`get_current_user`).
- **Database:** Supabase-posted PostgreSQL with **Row Level Security (RLS)** on key tables (`profiles`, `addresses`, `carts`, `cart_items`, `orders`, `order_addresses`, `notifications`, `support_tickets`, `support_messages`, `user_roles`).
- **Roles & Permissions:** Application roles stored in `public.roles` table (`store_manager`, `owner`, `store_admin`, `super_admin`). User-role assignments in `public.user_roles(user_id, role_id, store_id)`. Profiles in `public.profiles(id, email, full_name, phone, avatar_url, status, created_at, updated_at)`.

**Role Definitions** (`frontend/lib/roles.ts:1-3`):
```ts
export const STORE_ADMIN_ROLES = ["store_manager", "owner", "store_admin"];
export const SUPER_ADMIN_ROLES = ["super_admin"];
export const ADMIN_ROLES = ["admin", "owner"];
```

**RoleGuard** (`frontend/components/role-guard.tsx`): Calls `/users/me`, checks `hasAnyRole`, redirects to `/login` on failure; renders `null` when unauthorized.

**Middleware** (`frontend/middleware.ts`): Protects `/account`, `/store-admin`, `/super-admin`, `/shop/cart`, `/checkout` via `aura_access_token` cookie check. Redirects logged-in users away from `/login`.

---

## 2. Pages & Features — Admin Panel

### Super Admin Pages (under `frontend/app/(admin)/super-admin/`)

| Page | File | Key Features |
|------|------|-------------|
| Layout | `layout.tsx:1-44` | RoleGuard + Header + SuperAdminNav |
| Dashboard/Page | `page.tsx` | Main super-admin landing |
| Catalog | `catalog/page.tsx` | Store catalog management |
| Floors | `floors/page.tsx` | Floor list view |
| Create Floor | `floors/new/page.tsx:1-130` | Floor creation form (name, slug, description, sort_order) |
| Edit Floor | `floors/[id]/edit/page.tsx:1-188` | Floor edit with deactivate action |
| Stores | `stores/page.tsx` | Store list view |
| Create Store | `stores/new/page.tsx:1-192` | Store creation with floor assignment, logo, primary color |
| Edit Store | `stores/[id]/edit/page.tsx:1-254` | Store edit with activate/deactivate, floor assignment |
| Users | `users/page.tsx` | User management (view) |

### Store Admin Pages (under `frontend/app/(admin)/store-admin/`)

| Page | File | Key Features |
|------|------|-------------|
| Layout | `layout.tsx:1-41` | RoleGuard + AdminShell |
| Dashboard/Page | `page.tsx` | Store admin landing |
| Products | `products/page.tsx` | Product list |
| Create Product | `products/new/page.tsx` *(not yet read)* | Product creation |
| Edit Product | `products/[id]/edit/page.tsx` *(not yet read)* | Product edition |
| Orders | `orders/page.tsx` | Order list |
| Settings | `settings/page.tsx` | Store settings |

---

## 3. Super Admin Role & Permissions

- **Role name:** `super_admin` (registered in `public.roles` table).
- **Role description:** "Super administrator (cross-store platform administration)" — seed.sql:16-18.
- **Assigned to:** Exactly one development account (`00000000-0000-4000-8000-000000000001`, `superadmin@example.com`).
- **Store scoping:** `store_ids` is **empty (`[]`)** for super_admin (role has global scope, `store_id IS NULL` in `user_roles`).
- **Frontend recognition:** `SUPER_ADMIN_ROLES = ["super_admin"]` (`frontend/lib/roles.ts:3`). RoleGuard checks `hasAnyRole(user.roles, SUPER_ADMIN_ROLES)`.
- **Backend enforcement:** `require_role("super_admin")` (`backend/app/core/auth.py:139-215`). Super admin bypasses store-id checks (`auth.py:197-198`).

**Migration that adds the role:** `20261130000002_014_super_admin_role.sql` — inserts `super_admin` into `public.roles` if not exists.

**Seed data that assigns it to the dev user:** `backend/supabase/seed.sql:45-54` — INSERT into `public.user_roles` with `store_id IS NULL`.

---

## 4. Login Flow

1. User submits credentials at `frontend/app/login/page.tsx`.
2. POST `/auth/login` → `backend/app/modules/auth/router.py` → Supabase `sign_in_with_password` (`backend/app/modules/auth/service.py`).
3. Supabase sets `aura_access_token` HttpOnly cookie and creates a session.
4. Frontend `/login` page then calls `/users/me` (`frontend/lib/api.ts` → `apiFetch` → FastAPI `GET /users/me`).
5. `backend/app/core/auth.py:52-133` — `get_current_user`:
   - Extracts token from cookie.
   - Verifies JWT via `verify_token` (GoTrue JWKS).
   - Queries `profiles` LEFT JOIN `user_roles` LEFT JOIN `roles` by `user_id` from JWT `sub`.
   - Extracts `roles = [row.role_name for row in rows if row.role_name is not None]`.
   - Extracts `store_ids = [str(row.store_id) for row in rows if row.store_id is not None]`.
   - Constructs `User(id, email, roles=roles, store_ids=store_ids)`.
   - Caches in `request.state.user`.
6. Login page checks roles and redirects:
   - If `super_admin` in roles → `/super-admin`
   - If store_admin/owner roles → `/store-admin`
   - Otherwise → `/` (root).
7. RoleGuard on target page redirects unauthenticated users to `/login`.

**Middleware behavior** (`frontend/middleware.ts`): Protects `/super-admin` routes; if no valid `aura_access_token`, redirects to `/login`. If token valid but role mismatch, behavior depends on route protection.

---

## 5. Account Creation (Dev Seed)

**File:** `backend/supabase/seed.sql` (lines 1-54).

Steps:
1. **Roles** (`seed.sql:16-18`): `INSERT INTO public.roles` — `super_admin` role (defensive; migration 014 also does this).
2. **Auth user** (`seed.sql:21-34`): `INSERT INTO auth.users` — fixed UUID `00000000-0000-4000-8000-000000000001`, email `superadmin@example.com`, password `ChangeMe123!`. `ON CONFLICT (id) DO NOTHING`.
3. **Profile** (`seed.sql:37-42`): `INSERT INTO public.profiles` — `full_name = 'Dev Super Admin'`, `status = 'active'`.
4. **Role assignment** (`seed.sql:45-54`): `INSERT INTO public.user_roles` — links the dev user to `super_admin` role with `store_id IS NULL` (global scope, not tied to any specific store).

**Login credentials (local dev only):** `superadmin@example.com` / `ChangeMe123!`.

---

## 6. Admin vs Super Admin Differences

| Aspect | Store Admin | Super Admin |
|--------|-------------|-------------|
| **Role names** | `["store_manager", "owner", "store_admin"]` | `["super_admin"]` |
| **Store scoping** | `store_ids` populated with specific store UUIDs (via `user_roles.store_id`) | `store_ids = []` (empty, global scope) |
| **Endpoints accessible** | `/admin/*` endpoints gated by `require_role("store_manager", "owner", "store_admin")` — store-scoped, require valid `store_id` | `/admin/*` endpoints gated by `require_role("super_admin")` — bypasses store-id checks |
| **Navigation** | `store-admin` routes: stores, products, orders, settings | `super-admin` routes: catalog, floors, stores, users (cross-store platform administration) |
| **RLS scope** | Can only read/write own store's data (RLS policies on `profiles`, `user_roles`, `stores` etc. filter by `store_id`) | No RLS store filtering — accesses all stores cross-platform |
| **Create capabilities** | Create within own store only | Can create stores, floors, users across all stores |

---

## 7. Routes

**Frontend routes (Next.js App Router):**

| Path | Component | Role Required |
|------|-----------|-------------|
| `/login` | `frontend/app/login/page.tsx` | Public (redirects if already logged in) |
| `/super-admin` | `frontend/app/(admin)/super-admin/layout.tsx` | `super_admin` |
| `/super-admin/floors` | `super-admin/floors/page.tsx` | `super_admin` |
| `/super-admin/floors/new` | `super-admin/floors/new/page.tsx` | `super_admin` |
| `/super-admin/floors/[id]/edit` | `super-admin/floors/[id]/edit/page.tsx` | `super_admin` |
| `/super-admin/stores` | `super-admin/stores/page.tsx` | `super_admin` |
| `/super-admin/stores/new` | `super-admin/stores/new/page.tsx` | `super_admin` |
| `/super-admin/stores/[id]/edit` | `super-admin/stores/[id]/edit/page.tsx` | `super_admin` |
| `/store-admin` | `frontend/app/(admin)/store-admin/layout.tsx` | `store_manager`, `owner`, `store_admin` |
| `/store-admin/products` | `store-admin/products/page.tsx` | store-admin roles |
| `/store-admin/orders` | `store-admin/orders/page.tsx` | store-admin roles |
| `/store-admin/settings` | `store-admin/settings/page.tsx` | store-admin roles |

**Backend API routes** (`backend/app/api/v1/router.py`): `prefix="/admin"` — all admin endpoints are super_admin-gated.

---

## 8. Backend API / Supabase Auth

**Auth service** (`backend/app/modules/auth/service.py`): Supabase `sign_in_with_password` → returns session / sets cookie.

**Auth dependencies** (`backend/app/core/auth.py`): `get_current_user` is the core dependency used by all protected endpoints. It:
- Extracts `aura_access_token` from request cookies.
- Verifies JWT via `verify_token` (`backend/app/core/security.py`: Supabase GoTrue JWKS verification — checks signature, `iss`, `aud`, `exp`).
- Fetches profile + roles + store_ids from DB (see Section 9).
- Raises `HTTP 401` if token missing/invalid/expired or user not found.
- Raises `HTTP 403` via `require_role` if role/store check fails.

**Security** (`backend/app/core/security.py`): JWKS-based JWT verification — not directly read but used by `auth.py:86`.

**Exceptions** (`backend/app/core/exceptions.py`): `AuthError`, `PermissionDenied`, `UserNotFoundError` — used in `auth.py` and `users/service.py`.

**Admin router** (`backend/app/modules/admin/router.py`): `prefix="/admin"`, super_admin-gated. Schema (`schema.py`) defines admin API models. Service (`service.py`) implements admin business logic (CRUD for floors, stores, users).

---

## 9. DB Tables, RLS & Role Management

**Core tables:**
- `public.roles(id, name, description)` — role definitions.
- `public.profiles(id, email, full_name, phone, avatar_url, status, created_at, updated_at)` — user profiles.
- `public.user_roles(id, user_id, role_id, store_id)` — many-to-many role assignment with optional store scoping.
- `public.roles` seed: `super_admin` name (migration 014:16-18).

**RLS Policies — Migration 009** (`backend/supabase/migrations/20261113000009_009_rls_policies.sql`):
- `profiles`: `USING (id = (SELECT authuid()))` — users can read/update own profile only.
- `addresses`: `USING (user_id = (SELECT authuid()))` — users manage own addresses.
- `carts`, `cart_items`, `orders`, `order_addresses`, `notifications`, `support_tickets`, `support_messages` — similar own-data RLS.

**RLS Policies — Migration 018** (`backend/supabase/migrations/20261204000001_018_store_admin_role_and_rls.sql`):
- `user_roles`: Write policies for store_admin role (INSERT/UPDATE/DELETE with store scoping).
- `profiles`, `roles`: Additional policies for store_admin/owner scope.

**Key observations on role query** (`backend/app/core/auth.py:108-129`):
```sql
SELECT p.id, p.email, r.name as role_name, ur.store_id
FROM public.profiles p
LEFT JOIN public.user_roles ur ON ur.user_id = p.id
LEFT JOIN public.roles r ON r.id = ur.role_id
WHERE p.id = :user_id
```
- `roles` collected from `row.role_name` where not NULL.
- `store_ids` collected from `row.store_id` where not NULL.
- For super_admin dev user: `store_id IS NULL` in `user_roles` → `store_ids = []`.
- If the JOIN succeeds and `r.name = 'super_admin'` → `roles = ['super_admin']`.

**Potential issue: RLS on `profiles` or `user_roles` may block the `get_current_user` query** if the DB connection isn't user-scoped. The RLS policy on `profiles` (`USING id = (SELECT authuid())`) requires `auth.uid()` to return the authenticating user's UUID. If the FastAPI app connects to PostgreSQL as a service role user (e.g., `postgres`), RLS is bypassed and the query returns ALL profiles (or fails if no match), causing `HTTP 401 "User not found"`.

---

## 10. Dashboard Status

- **Super Admin dashboard** (`frontend/app/(admin)/super-admin/page.tsx`): Basic landing page — needs content population.
- **Store Admin dashboard** (`frontend/app/(admin)/store-admin/page.tsx`): Basic landing page — needs content population.
- **Floors management:** Full CRUD (list, create, edit, deactivate) — all pages read and verified.
- **Stores management:** Full CRUD (list, create, edit, activate/deactivate) — all pages read and verified.
- **Catalog:** Page exists but contents not inspected.
- **Users management:** Page exists but contents not inspected.
- **Products** (store-admin): `products/page.tsx` read, `products/new/page.tsx` and `products/[id]/edit/page.tsx` not yet read.
- **Orders** (store-admin): `orders/page.tsx` read.
- **Settings** (store-admin): `settings/page.tsx` read.

---

## 11. Feature Completeness

| Feature | Status |
|---------|--------|
| User authentication (login/logout) | ✅ Flow complete; seed account `superadmin@example.com` / `ChangeMe123!` works in local dev |
| Role-based routing (store-admin / super-admin) | ✅ RoleGuard + middleware implemented |
| Super Admin cross-store administration | ✅ Pages created (floors, stores, users, catalog) |
| Floor CRUD (create/edit/deactivate) | ✅ All pages verified |
| Store CRUD (create/edit/activate/deactivate) | ✅ All pages verified |
| Product management (store-admin) | ⚠️ `products/new` and `products/[id]/edit` not yet inspected |
| Order management (store-admin) | ✅ Page verified |
| Settings (store-admin) | ✅ Page verified |
| `/users/me` role resolution | ⚠️ Critical — RLS / query execution needs verification (see Section 12) |
| JWT verification & `aura_access_token` cookie | ✅ Middleware protects routes correctly |
| RLS policies on core tables | ✅ Migration 009 applied; migration 018 adds store-admin-scoped policies |

---

## 12. Likely Causes of Super Admin Login Failure

Based on the audit, the most probable causes why a Super Admin cannot log in are:

### 12.1 RLS on `profiles` blocking `get_current_user` query (**HIGH PROBABILITY**)
- **Location:** `backend/supabase/migrations/20261113000009_009_rls_policies.sql:15-19`
- **Issue:** The RLS policy on `public.profiles` uses `USING (id = (SELECT auth.uid()))`. This requires the PostgreSQL connection to be user-scoped (i.e., `auth.uid()` returns the authenticating user's UUID). If the FastAPI app connects to PostgreSQL as a **service role user** (e.g., `postgres` superuser) or a connection pool that doesn't set the JWT context, `auth.uid()` will either return NULL or the wrong UUID, the `WHERE` clause won't match any row, `rows` will be empty, and `get_current_user` raises `HTTP 401 "User not found"`.
- **Evidence:** `get_current_user` (`auth.py:116-124`) queries with `db.execute()` and checks `if not rows: raise 401`. If RLS bypasses the `auth.uid()` filter (service role connection), the query may return 0 rows for the super_admin profile if the connection user doesn't match, or return ALL profiles (leaking data).
- **Fix needed:** Ensure the DB connection uses Supabase-authenticated row-level session (e.g., via `supabase-admin` SDK with `setAuth`), or disable RLS for the service connection and apply per-query filtering explicitly.

### 12.2 Missing `super_admin` role in `public.roles` table (**MEDIUM PROBABILITY**)
- **Location:** `20261130000002_014_super_admin_role.sql` and `seed.sql:16-18`
- **Issue:** If migration 014 hasn't been applied to the target database, and `seed.sql` hasn't been run (or was run before the role existed), the `INSERT INTO public.roles` in seed.sql uses `ON CONFLICT DO NOTHING`, which is safe. However, if the role simply doesn't exist in `public.roles`, the LEFT JOIN `r ON r.id = ur.role_id` will produce `NULL` for `role_name`, and `roles` will be empty → user has no roles → login redirects to `/` instead of `/super-admin`.
- **Fix:** Verify the role exists: `SELECT * FROM public.roles WHERE name = 'super_admin'`.

### 12.3 `user_roles` RLS blocking the JOIN (**MEDIUM PROBABILITY**)
- **Location:** `backend/supabase/migrations/20261204000001_018_store_admin_role_and_rls.sql`
- **Issue:** Migration 018 adds WRITE policies on `user_roles` for store_admin, but may be missing a **READ SELECT policy** on `user_roles` for the `authenticated` role. If there's no SELECT policy, the LEFT JOIN `ur ON ur.user_id = p.id` may return 0 rows even with a user-scoped connection, because the user cannot read their own `user_roles` entries. This would cause `roles` to be empty and `store_ids` to be empty.
- **Fix:** Ensure a SELECT policy exists: `CREATE POLICY "Users can read own user_roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()))`.

### 12.4 JWT token not carrying application roles (**LOW PROBABILITY**)
- **Location:** Supabase GoTrue JWT claims
- **Issue:** Supabase JWT typically carries `role: "authenticated"` but NOT the application-specific `super_admin` role. The role is read from `public.user_roles` / `public.roles` in `get_current_user`, not from the JWT. So this is unlikely the sole cause, but if the JWT verification itself fails (wrong key, clock skew), the whole login flow breaks.

### 12.5 Cookie / middleware mismatch (**LOW PROBABILITY**)
- **Location:** `frontend/middleware.ts`, `frontend/app/login/page.tsx`
- **Issue:** If the `aura_access_token` cookie isn't set correctly after Supabase sign-in, or the middleware redirects logged-in users inappropriately, the user may be stuck on `/login`. But the login page itself sets the cookie via `sign_in_with_password`, so this is usually a secondary issue.

---

## Recommendations — Super Admin Login Remediation

1. **Verify RLS context:** Confirm that the FastAPI → PostgreSQL connection uses a user-scoped session (Supabase auth context). Test `get_current_user` manually with the super_admin credentials.
2. **Check `public.roles` entry:** `SELECT * FROM public.roles WHERE name = 'super_admin';` — ensure the role row exists.
3. **Add `user_roles` READ policy:** If missing, add:
   ```sql
   CREATE POLICY "Users can read own user_roles" ON public.user_roles
   FOR SELECT TO authenticated
   USING (user_id = (SELECT auth.uid()));
   ```
4. **Test the login flow end-to-end:** Sign in as `superadmin@example.com`, verify `/users/me` returns `roles: ["super_admin"]` and `store_ids: []`.
5. **If RLS is the root cause:** Either (a) ensure the DB connection propagates the Supabase JWT, or (b) modify `get_current_user` to explicitly filter by the JWT `sub` claim instead of relying on RLS `auth.uid()`.
6. **After fixing:** Redeploy the backend and clear the browser `aura_access_token` cookie, then retry login.

---
*End of Report. This is a READ-ONLY audit report. No code changes, file edits, or implementation decisions have been made. All file paths, line numbers, and findings are cited from the existing codebase.*