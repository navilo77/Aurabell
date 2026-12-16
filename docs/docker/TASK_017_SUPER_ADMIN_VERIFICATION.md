# TASK 017 — Super Admin Login Verification Report

## Login URL
- **http://127.0.0.1:3000/super-admin**

The Super Admin page is protected by `RoleGuard` (`frontend/components/role-guard.tsx`) which requires the `super_admin` role in the user's JWT claims. Access flow:

1. Submit login form at `/login` with `superadmin@example.com` / password
2. Backend sets `aura_access_token` HttpOnly cookie via `/auth/login`
3. Frontend calls `apiFetch("/users/me")` to resolve roles + store_ids from profile
4. `RoleGuard` checks `hasAnyRole(user.roles, ["super_admin"])` (`frontend/lib/roles.ts:9`)
5. Authorized → render dashboard at `/super-admin`; Unauthorized → redirect to `/login`

## Expected Authentication Flow
| Step | Endpoint | Method | Notes |
|------|----------|--------|-------|
| 1 | `POST /auth/login` | form data `{email, password}` | GoTrue signs JWT, sets `aura_access_token` + `aura_refresh_token` cookies |
| 2 | `GET /api/v1/users/me` | (frontend via proxy) | Resolves `roles` and `store_ids` from `profiles` + `user_roles` + `roles` tables |
| 3 | Role guard check | `frontend/lib/roles.hasAnyRole()` | Must have `"super_admin"` in user roles |
| 4 | Render | `/super-admin` page | Calls `/admin/dashboard` and `/admin/products` (both require `super_admin`) |

## User and Role Verification
Database state confirmed (via `docker exec` psql against `aura-bell-db`):

| Item | Status |
|------|--------|
| **User in `auth.users`** | `superadmin@example.com` exists, `email_confirmed_at` = true, `encrypted_password` stored |
| **Profile in `public.profiles`** | `id=00000000-0000-4000-8000-000000000001`, `email=superadmin@example.com`, `status=active` |
| **Role assignment `user_roles`** | `user_id=00000000-0000-4000-8000-000000000001` → `role_id=cc29b32e-26af-4129-9eca-e932b45f87d7` = `super_admin`, `store_id=NULL` (global scope) |
| **Roles table** | `super_admin` row exists (migration `20261130000002_014_super_admin_role.sql`) |
| **Other roles** | `owner`, `admin`, `store_manager` all present (unchanged) |

✅ **User and role data is correctly seeded and consistent.**

## Remaining Blockers

| Blockers | Details |
|----------|---------|
| **JWT algorithm mismatch** | GoTrue signs tokens with **HS256** (symmetric secret). Backend `verify_token()` in `backend/app/core/security.py:120` hardcodes `algorithms=["ES256"]` and fetches JWKS from `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`. |
| **Empty JWKS** | JWKS endpoint returns `{"keys":[]}` (`docker exec` confirmed via `http://kong:8000`). Backend receives HS256 token → attempts JWKS fetch → gets empty keys → raises `JWKSFetchError` (503). |
| **Backend 503 on `/users/me`** | Frontend→backend proxy (`next.config.js` rewrite to `http://127.0.0.1:8000/api/:path*`) returns 500 because the backend cannot verify the HS256 JWT and returns 503 `JWKSFetchError`. |
| **Direct backend 401** | `curl` to `http://127.0.0.1:8000/api/v1/users/me` returns 401 (token present but unverifiable). |
| **Frontend login succeeds at GoTrue level** | `POST /auth/v1/token?grant_type=password` with `superadmin@example.com`/`ChangeMe123!` returns valid `access_token`. However, the token uses HS256 and cannot be validated by the Python backend. |
| **Frontend role guard cannot authorize** | Even after successful login, `RoleGuard` gets 503 from `/users/me` → `authorized` stays `null` → component renders `null` (no UI) or redirects to `/login`. |

**The core issue**: The authentication pipeline is functionally complete at the GoTrue level (login works, user/role data is correct), but the **backend JWT verification cannot process the issued tokens** because GoTrue is configured to sign with HS256 while the backend only validates ES256 via JWKS, and the JWKS endpoint returns empty keys.

## Safe Next Actions for the Owner

1. **Investigate GoTrue JWT signing method** — check `GOTRUE_JWT_VALIDMETHODS` and `GOTRUE_JWT_SECRET` configuration. The current secret (`fU9JZIyPaaTVEHQtc7RFnK7oOS5DH+SEBJikA9xLkRb6ueo88UthtT0NJVTktfp4E7MFlQ9gW4uis0otxBNRCg==`) is 91 chars, suitable for HS256. If ES256 is required, generate a proper EC key pair and configure GoTrue accordingly.

2. **Option A — Switch GoTrue to ES256**: Generate JWKS-compatible EC key, configure `GOTRUE_JWT_SIGNING_KEY` or rotate to ES256, ensure JWKS returns the correct public key. This aligns with the backend's hardcoded `algorithms=["ES256"]`.

3. **Option B — Modify backend to accept HS256**: Update `backend/app/core/security.py` to accept `["HS256"]` in `jwt.decode()` and skip JWKS fetch for HS256 tokens (use the `SUPABASE_JWT_SECRET` for HMAC verification). This is a deviation from the documented design but would resolve the immediate blocker.

4. **Option C — Re-issue tokens with correct algorithm**: Use the Supabase admin API to manually update the user's JWT claims or rotate the signing key so GoTrue re-signs with ES256.

5. **Once JWT validation is fixed**, verify the full flow:
   - Login with `superadmin@example.com` / `ChangeMe123!`
   - Cookie `aura_access_token` set
   - `GET /api/v1/users/me` resolves roles → `["super_admin"]`
   - `RoleGuard` authorizes → `/super-admin` page renders
   - Dashboard/api calls succeed (roles endpoint, products, etc.)

**Do not modify existing user credentials.** The `superadmin@example.com` user and `ChangeMe123!` password in `backend/supabase/seed.sql` must remain unchanged. The fix is at the JWT/algorithmic layer, not the user records.

---
*Report generated as part of TASK 017 — Super Admin Login Verification. All database records (user, profile, roles) left unchanged.*