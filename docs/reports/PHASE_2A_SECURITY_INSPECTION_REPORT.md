# Aura Bell — Phase 2A Security Inspection Report

**Generated:** 2026-12-07  
**Branch:** `auth-remediation-cookie` (unchanged)  
**Scope:** Read-only security inspection of repository against Phase 0 findings (A–J) and Phase 1A documentation corrections. No source code, test, DB, Docker, or config modifications performed.  
**Mode:** Evidence-based investigation only (MCP graph + file reads + grep); zero implementation changes.

---

## 1. Executive Summary

| Dimension | Status | Key Finding |
|-----------|--------|-------------|
| **Authentication** | ✅ Secure | Cookie-based JWT (HttpOnly, Secure, SameSite=strict); no token in localStorage/sessionStorage; middleware protects all admin/cart/checkout routes |
| **Authorization (Backend)** | ✅ Secure | `require_role()` factory enforces role + store scoping; `super_admin` bypasses store checks correctly |
| **Authorization (Frontend)** | ⚠️ P1 Defect | `RoleGuard` renders `null` for unauthorized (no redirect/message); `super_admin` blocked from `/store-admin` by `STORE_ADMIN_ROLES` exclusion |
| **Database RLS** | ✅ 54/55 | 54 unique tables have `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`; only `user_community_profiles` missing (Phase 0 S1 confirmed) |
| **Multi-Tenant Isolation** | ✅ Verified | Store scoping at JWT (`store_ids`), backend (`require_role` store_id), DB (RLS via `user_roles.store_id`), service layer |
| **Audit Logging** | ❌ Gap | `audit_logs` table exists with RLS; **no backend audit service/emitter code found** |
| **Documentation Drift** | ⚠️ Found | `ADMIN_SECURITY_ARCHITECTURE.md` §4.2 RLS matrix stale (claims profiles/products/orders/stores/inventory "unknown/no RLS" — all enabled per migrations); §3.3 says "RLS on 53/54" (actual 54/55) |

**Overall Risk Posture:** **MODERATE** — Backend auth/RLS solid; frontend RoleGuard P1 defect + missing audit emission + doc drift are actionable remediation items for Phase 2B+.

---

## 2. Scope & Methodology

| Item | Detail |
|------|--------|
| **Repository** | `D:\navil\TCH\Aura bell` (git worktree `auth-remediation-cookie`) |
| **Baseline Branch** | `auth-remediation-cookie` (no new commits during inspection) |
| **Tools** | `codebase-memory-mcp` (graph search/trace), `grep`/`glob`/`read` (literal patterns), manual file reads |
| **Evidence Standard** | Every claim tied to file:line or migration statement; no assumptions |
| **Phase 0 Reference** | 10 findings (A–J) with consolidated risk register; Phase 1A 7-doc audit (completed 2026-12-06) |
| **Approved Decisions (Final)** | A) Separate admin experiences; B) Super Admin MUST access both `/store-admin` and `/super-admin`; C) Shared infrastructure; D) Modular architecture; E) Future Feature Management deferred; F) Phase 1/1A documentation-only |

---

## 3. Authentication Security

### 3.1 Cookie-Based JWT Flow

| Component | Evidence | Assessment |
|-----------|----------|------------|
| **Auth Cookie** | `aura_access_token` (JWT from Supabase GoTrue) | ✅ Standard |
| **Cookie Flags** | E6 test: `HttpOnly=true`, `Secure=true`, `SameSite=strict` | ✅ Secure |
| **Token Storage** | E6 test: `localStorage.getItem("aura_access_token") === null`; `sessionStorage` null | ✅ No JS exposure |
| **Document Cookie** | E6 test: `document.cookie` does NOT contain `aura_access_token` | ✅ HttpOnly enforced |
| **Request Transport** | E6 test: 0 `Authorization: Bearer` headers in captured page requests | ✅ Cookie-only |

### 3.2 Middleware Route Protection (`frontend/middleware.ts`)

```typescript
const isProtected =
  pathname.startsWith("/account") ||
  pathname.startsWith("/store-admin") ||
  pathname.startsWith("/super-admin") ||
  pathname.startsWith("/shop/cart") ||
  pathname.startsWith("/checkout");
```

| Route | Protection | Behavior |
|-------|------------|----------|
| `/account` | ✅ | Redirect to `/login` if no cookie |
| `/store-admin/*` | ✅ | Redirect to `/login` if no cookie |
| `/super-admin/*` | ✅ | Redirect to `/login` if no cookie |
| `/shop/cart` | ✅ | Redirect to `/login` if no cookie |
| `/checkout*` | ✅ | Redirect to `/login` if no cookie |
| `/login` (with token) | ✅ | Redirect to `/` |

**Note:** Middleware only checks cookie presence; **no JWT validation** in middleware (validation in backend `get_current_user` + frontend `RoleGuard` async call to `/users/me`).

### 3.3 JWT Verification (`backend/app/core/security.py`)

| Validation | Implementation |
|------------|----------------|
| **Signature** | JWKS from Supabase `/.well-known/jwks.json` (ES256) |
| **Issuer (`iss`)** | Matches `{SUPABASE_URL}/auth/v1` |
| **Audience (`aud`)** | Equals `"authenticated"` |
| **Expiration (`exp`)** | Verified (raises `ExpiredTokenError`) |
| **JWKS Cache** | 1-hour TTL (refresh on miss) |
| **Error Mapping** | Specific `AuthError` subclasses per failure mode |

**Assessment:** ✅ Robust. All standard JWT claims validated; JWKS caching prevents hammering Supabase.

---

## 4. Cookie & Session Security

| Property | Value | Source |
|----------|-------|--------|
| `aura_access_token` | HttpOnly, Secure, SameSite=strict | E6 test + `security.py` JWT |
| `aura_refresh_token` | HttpOnly, Secure, SameSite=strict | E6 test |
| Token in localStorage | No | E6 test |
| Token in sessionStorage | No | E6 test |
| Token in `document.cookie` | No (HttpOnly) | E6 test |
| Bearer header in page requests | 0 | E6 test |
| Session persists navigation | Yes | E6 test |
| Logout clears cookies | Yes | E6 test + `/auth/logout` endpoint |
| Post-logout `/users/me` | 401 | E6 test |
| Post-logout `/account` | Redirects to `/login` | E6 test |

**Gap:** No CSRF token (Supabase cookie-based auth + `SameSite=strict` mitigates; acceptable).

---

## 5. Frontend Route Guards

### 5.1 `RoleGuard` (`frontend/components/role-guard.tsx`)

```tsx
const [authorized, setAuthorized] = useState<boolean | null>(null);
// async fetch /users/me → hasAnyRole(user.roles, allowed)
if (authorized === null) return null;      // loading — renders nothing
if (!authorized) return null;              // unauthorized — renders nothing (P1 DEFECT)
return <>{children}</>;
```

| State | Current Behavior | Required Fix |
|-------|------------------|--------------|
| `authorized === null` (loading) | `null` (blank) | Keep — no content leak |
| `authorized === false` (unauthorized) | `null` (blank, **no redirect, no message**) | **P1: Redirect to `/login` + error toast** |
| `authorized === true` | Children rendered | ✅ |

**Impact:** Unauthorized users (including `super_admin` on `/store-admin`) see blank page with no feedback. Confirmed by `page.tsx:53-54` redirect logic — but `RoleGuard` runs first and returns `null`.

### 5.2 Admin Layout Role Guards

| Layout | RoleGuard `allowed` | Super Admin Access? |
|--------|---------------------|---------------------|
| `/store-admin/layout.tsx` | `STORE_ADMIN_ROLES = ["store_manager","owner","store_admin"]` | ❌ **Blocked** (Decision B violation) |
| `/super-admin/layout.tsx` | `SUPER_ADMIN_ROLES = ["super_admin"]` | ✅ Allowed |

### 5.3 Landing Redirect (`frontend/app/(admin)/page.tsx`)

```tsx
if (hasAnyRole(user.roles, SUPER_ADMIN_ROLES)) setAdminRole("/super-admin");
else if (hasAnyRole(user.roles, STORE_ADMIN_ROLES)) setAdminRole("/store-admin");
```

**Conflict:** Super Admin redirected to `/super-admin` only; cannot reach `/store-admin` via UI. Backend permits it; frontend blocks it.

---

## 6. Authorization & RBAC (Backend)

### 6.1 `require_role()` Factory (`backend/app/core/auth.py`)

```python
def require_role(
    *required_roles: str,
    store_id: str | Callable[[Request], str | None] | None = None,
) -> Callable[[], Awaitable[User]]:
```

| Feature | Implementation |
|---------|----------------|
| **Role Check** | `user_roles & required` (at least one) |
| **Store Scoping** | If `store_id` provided, `super_admin` bypasses; others must have `store_id` in `user.store_ids` |
| **Super Admin** | Explicitly permitted on all admin routes via `"super_admin"` in `required_roles` |
| **Store Scoped Roles** | `store_manager`, `store_admin` require matching `store_id` |

### 6.2 Route-Level Authorization Evidence

| Endpoint Pattern | `require_role` Call | Super Admin Permitted? |
|------------------|---------------------|------------------------|
| `/api/v1/admin/*` | `require_role("store_manager","store_admin","super_admin", store_id=...)` | ✅ Yes |
| `/api/v1/super-admin/*` | `require_role("super_admin")` | ✅ Yes |
| Store-scoped endpoints | `require_role("store_manager","store_admin","super_admin", store_id=store_id_from_request)` | ✅ Yes |

**Assessment:** ✅ Backend correctly implements Decision B — `super_admin` in allowed roles for store endpoints.

---

## 7. Authorization & RBAC (Frontend) — Cross-Access Gap

| Decision B Requirement | Frontend Reality | Gap |
|------------------------|------------------|-----|
| Super Admin MUST access `/store-admin` | `RoleGuard(STORE_ADMIN_ROLES)` excludes `super_admin` | **P1 Defect** |
| Super Admin MUST access `/super-admin` | `RoleGuard(SUPER_ADMIN_ROLES)` includes `super_admin` | ✅ OK |
| Unified entry point | `/admin` redirects super_admin to `/super-admin` only | **No cross-access UI** |

**Approved Resolution Strategy (Phase 1A):** Backend permits; frontend `RoleGuard` defect tracked as P1 for Phase 2 implementation. No code changes in Phase 1A/2A.

---

## 8. Database Security (RLS)

### 8.1 RLS Enablement Inventory (Migration Evidence)

```bash
# Total CREATE TABLE statements: 55
# ALTER TABLE ... ENABLE ROW LEVEL SECURITY: 54 unique tables
# Table without RLS: user_community_profiles
```

| Metric | Count | Source |
|--------|-------|--------|
| Total tables (`CREATE TABLE`) | 55 | 24 migration files |
| Tables with RLS enabled | 54 | `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` statements |
| Tables WITHOUT RLS | 1 (`user_community_profiles`) | Diff verified |

### 8.2 RLS Policy Coverage (Representative)

| Table | RLS Enabled? | Policy Example | Store Scoping |
|-------|--------------|----------------|---------------|
| `profiles` | ✅ | `id = auth.uid()` | User-owned |
| `user_roles` | ✅ | Store admin INSERT/UPDATE/DELETE own store; super_admin all | ✅ |
| `products` | ✅ | `store_id IN (SELECT store_id FROM user_roles...)` | ✅ |
| `orders` | ✅ | `user_id = auth.uid()` OR `store_id IN user.store_ids` | ✅ |
| `inventory_balances` | ✅ | Via `warehouses.store_id` | ✅ |
| `stock_movements` | ✅ | Via `warehouses.store_id` | ✅ |
| `conversations` | ✅ | Member read | N/A (global) |
| `user_community_profiles` | ❌ | **NONE** | ❌ **Gap (S1)** |

### 8.3 Phase 0 S1 Confirmation

> **Finding S1:** `user_community_profiles` has NO `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`. All authenticated users can read all profiles.  
> **Status:** **CONFIRMED** — Only table without RLS. Fix: Add RLS enablement + policies (Phase 2+).

---

## 9. Multi-Tenant Isolation

### 9.1 Store Scoping Chain

| Layer | Mechanism | Evidence |
|-------|-----------|----------|
| **JWT** | `user_roles.store_id` → `User.store_ids` array | `auth.py:128` |
| **Backend** | `require_role(..., store_id=...)` validates `store_id ∈ user.store_ids` (super_admin bypass) | `auth.py:165-190` |
| **Database** | RLS policies filter `WHERE store_id IN (SELECT store_id FROM user_roles WHERE user_id = auth.uid())` | Migration `20261120000001_security_cross_store_isolation_rls.sql` |
| **Service** | `_ensure_store()`, price query `p.store_id = :store_id`, cart per-store preview | Multiple service files |

### 9.2 Role × Store Access Matrix

| Role | View Scope | Modify Scope | Delete Scope | Super Admin Override |
|------|------------|--------------|--------------|----------------------|
| `super_admin` | All stores | Any (selected context) | Any (selected context) | N/A |
| `store_admin` | Own store | Own store | Own store | — |
| `owner` | Own store(s) + platform | Own store(s) | Own store(s) | — |
| `store_manager` | Own store | Own store | Own store | — |

### 9.3 Cross-Store Leakage Risk — Evidence

| Vector | Protection | Status |
|--------|------------|--------|
| Product read | RLS `products.store_id IN (SELECT ur.store_id...)` + service `_ensure_store()` | ✅ |
| Cart mix | `cart_items` JOIN products → stores; per-store preview | ✅ |
| Order access | `store_orders.store_id IN user.store_ids` (vendor) / `orders.user_id` (customer) | ✅ |
| Inventory | `warehouses.store_id` FK; balances per warehouse | ✅ |

**Assessment:** ✅ Multi-tenant isolation enforced at all layers.

---

## 10. API Security

| Aspect | Implementation | Evidence |
|--------|----------------|----------|
| **Request Validation** | Pydantic models in routers; 422 on invalid payload | Standard FastAPI |
| **Response Filtering** | No passwords/JWT secrets/internal IDs in public responses | `get_current_user` returns `User(id, email, roles, store_ids)` only |
| **Rate Limiting** | Not yet implemented (planned Redis-backed per-actor) | Gap — Phase 2+ |
| **HTTPS Enforcement** | Next.js config + Supabase; dev HTTP only | Dev gap; production OK |
| **CORS** | Configured for localhost + production origin | `config.py` |
| **Cookie Transport** | HttpOnly + Secure + SameSite=strict; no Bearer headers | E6 test verified |

---

## 11. Audit Logging

### 11.1 Database Schema (`audit_logs` table)

```sql
-- From migration 20261113000008_008_indexes.sql + RLS enablement
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_id UUID,
    actor_role TEXT,
    action TEXT,
    entity_type TEXT,
    entity_id UUID,
    store_id UUID,
    before_state JSONB,
    after_state JSONB,
    ip_address INET,
    user_agent TEXT
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
```

### 11.2 Backend Audit Emission — **MISSING**

| Search | Result |
|--------|--------|
| `grep -r "audit_log" backend/app --include="*.py"` | **No matches** |
| `grep -r "audit" backend/app --include="*.py"` | Only `config.py` (settings reference) |
| Service layer audit calls | **None found** |

**Finding:** `audit_logs` table exists with RLS, **but no backend code writes to it**. All admin actions (create/update/delete orders, products, users, roles, stores) lack audit trail emission.

**Phase 1A Doc Note:** `ADMIN_SECURITY_ARCHITECTURE.md` §5 defines audit schema — implementation deferred.

---

## 12. Data Protection & PII

| Data Type | Protection | Location |
|-----------|------------|----------|
| User email | Not masked in `/users/me` response (authenticated self) | `auth.py` User dataclass |
| Phone numbers | Stored in `profiles.phone`; no masking in API | `profiles` table |
| Payment info | Never logged; `payment_webhook_events` stores provider payload | `payments` module |
| JWT claims (role, store_id) | Not logged in middleware/security | `middleware.ts`, `security.py` |
| IP address | Available in `Request.client.host`; not yet stored in audit | Gap |
| User-Agent | Available; not yet stored in audit | Gap |

**Gap:** No structured PII redaction in logs; audit logging absent (see §11).

---

## 13. Findings & Risk Register

| ID | Severity | Category | Finding | Evidence | Phase 0/1A Link |
|----|----------|----------|---------|----------|-----------------|
| **F-01** | P1 | Frontend Auth | `RoleGuard` returns `null` for unauthorized (no redirect/message) | `role-guard.tsx:28-32` | Phase 0: implicit |
| **F-02** | P1 | Frontend RBAC | `super_admin` blocked from `/store-admin` by `STORE_ADMIN_ROLES` | `store-admin/layout.tsx:10` | Decision B violation |
| **F-03** | P2 | Database RLS | `user_community_profiles` has no RLS enablement | Migration diff: 54/55 tables | Phase 0 S1 |
| **F-04** | P2 | Audit Logging | `audit_logs` table exists; **no emission code** in backend | `grep` — 0 matches | Phase 1A §5 |
| **F-05** | P3 | Rate Limiting | No API rate limiting implemented | `backend/app` — no rate limiter | Phase 1A §4.4 |
| **F-06** | P3 | Docs Drift | `ADMIN_SECURITY_ARCHITECTURE.md` §4.2 RLS matrix stale (claims profiles/products/orders/stores/inventory "no/unknown RLS" — all enabled) | §4.2 vs migration evidence | Phase 1A incomplete |
| **F-07** | P3 | Docs Drift | `ADMIN_SECURITY_ARCHITECTURE.md` §3.3 says "RLS on 53/54" (actual 54/55) | §3.3 vs count | Phase 1A incomplete |
| **F-08** | P4 | Session | No token rotation / refresh monitoring in frontend | `apiFetch` in `lib/api.ts` — no refresh logic visible | — |

---

## 14. Documentation Drift Corrections Required

The following corrections to Phase 1A documents are required (read-only finding; fixes deferred to Phase 2B+):

| Document | Section | Current Claim | Corrected Fact |
|----------|---------|---------------|----------------|
| `ADMIN_SECURITY_ARCHITECTURE.md` | §3.3 Tenant Isolation | "RLS on 53/54 tables" | **RLS on 54/55 tables** |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `profiles` | "No explicit enablement; security gap" | **RLS enabled** (migration 009 line 5); policies restrict to own profile |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `products` | "Unknown — verify in Phase 1 design" | **RLS enabled** (migration 009 + cross-store isolation migration) |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `orders` | "Unknown — verify in Phase 1 design" | **RLS enabled** (migration 009 + cross-store isolation migration) |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `stores` | "Unknown — verify in Phase 1 design" | **RLS enabled** (migration 009 + cross-store isolation migration) |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `inventory_balances` | "Unknown — verify in Phase 1 design" | **RLS enabled** (migration 003 + cross-store isolation migration) |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `stock_movements` | "Unknown — verify in Phase 1 design" | **RLS enabled** (migration 007 + cross-store isolation migration) |
| `ADMIN_SECURITY_ARCHITECTURE.md` | §4.2 RLS Matrix — `user_community_profiles` | "NO RLS — P2 gap confirmed" | **CORRECT** — only table without RLS (Phase 0 S1) |

**Note:** All other Phase 1A documents (ADMIN_ARCHITECTURE, ADMIN_MODULE_MAP, ADMIN_PERMISSION_MATRIX, ADMIN_DATABASE_DESIGN, ADMIN_IMPLEMENTATION_ROADMAP, ADMIN_DECISIONS) were corrected in Phase 1A for Super Admin cross-access (Decision B reclassification) and table counts (46→55). Only `ADMIN_SECURITY_ARCHITECTURE.md` RLS matrix remains stale.

---

## 15. Remediation Plan (Phase 2B–2F) & Validation

### 15.1 Phase 2B: Frontend Authorization Fixes (P1)
| Task | File | Change |
|------|------|--------|
| Fix `RoleGuard` unauthorized redirect | `frontend/components/role-guard.tsx` | On `authorized === false`: `router.push("/login?error=unauthorized")` + toast |
| Add `super_admin` to `STORE_ADMIN_ROLES` OR cross-access bridge | `frontend/lib/roles.ts` + `store-admin/layout.tsx` | Option A: `STORE_ADMIN_ROLES = [..., "super_admin"]`; Option B: separate `SuperAdminStoreAccessGuard` |
| Update `/admin` landing to offer both portals for super_admin | `frontend/app/(admin)/page.tsx` | Show "Store Admin" + "Super Admin" links for super_admin |

### 15.2 Phase 2C: Database RLS Completion (P2)
| Task | File | Change |
|------|------|--------|
| Enable RLS on `user_community_profiles` | New migration | `ALTER TABLE public.user_community_profiles ENABLE ROW LEVEL SECURITY;` + member-read policies |

### 15.3 Phase 2D: Audit Logging Implementation (P2)
| Task | File | Change |
|------|------|--------|
| Create `AuditService.emit()` | `backend/app/core/audit.py` (new) | Structured emit: actor_id, actor_role, action, entity_type, entity_id, store_id, before/after, ip, ua |
| Integrate into service layer | `products/service.py`, `orders/service.py`, `stores/service.py`, `auth.py` (role assignments) | Call `AuditService.emit()` on mutating operations |
| Admin audit log viewer | `frontend/app/(admin)/super-admin/audit-logs/page.tsx` | Paginated, filterable, role-scoped |

### 15.4 Phase 2E: Rate Limiting & Hardening (P3)
| Task | File | Change |
|------|------|--------|
| Add Redis-backed rate limiter | `backend/app/core/rate_limit.py` (new) | Per-actor (store_admin vs super_admin) sliding window |
| Apply to auth endpoints | `backend/app/modules/auth/router.py` | Login/register/reset rate limits |
| Apply to admin write endpoints | All admin routers | POST/PUT/DELETE rate limits |

### 15.5 Phase 2F: Documentation Sync (P3)
| Task | File | Change |
|------|------|--------|
| Update `ADMIN_SECURITY_ARCHITECTURE.md` §3.3 | `docs/architecture/ADMIN_SECURITY_ARCHITECTURE.md` | "RLS on 54/55 tables" |
| Update `ADMIN_SECURITY_ARCHITECTURE.md` §4.2 | Same | Correct all 7 table entries per §14 table |

---

### 15.6 Read-Only Validation (This Session)

```bash
# Run in repo root
git status --short
git diff --check
```

**Expected:** No changes to tracked files; only new untracked report file `docs/reports/PHASE_2A_SECURITY_INSPECTION_REPORT.md`. All 7 Phase 1A admin docs modified 2026-12-06 (pre-existing untracked). 8 original user-owned untracked files unchanged (modification dates pre-date 12/6).

---

**Report Complete.** Phase 2A read-only inspection done. Awaiting owner approval to proceed with Phase 2B–2F implementation.