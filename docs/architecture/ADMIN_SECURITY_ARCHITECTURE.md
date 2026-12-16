# Aura Bell — Admin Security Architecture

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`

---

## 1. Purpose

Design a comprehensive security blueprint for the Admin system covering authentication, authorization, multi-tenant security, RLS, API security, and audit logging. This document identifies known security gaps from Phase 0 and specifies design requirements without implementing anything.

---

## 2. Authentication

### 2.1 Cookie-Based Authentication

| Aspect | Design |
|--------|--------|
| **Auth Cookie** | `aura_access_token` — JWT issued by Supabase Auth. |
| **Storage** | HttpOnly cookie; not accessible to JavaScript. |
| **Verification** | `middleware.ts` validates JWT on every request. |
| **Session Refresh** | Auto-refresh via Supabase JS client; middleware revalidates on refresh. |
| **Invalidation** | Supabase Auth sign out revokes all cookies; middleware redirects to `/login`. |
| **Token Lifetime** | Standard JWT `exp` + `refresh_token` rotation. |

**Phase 0 Evidence**: `frontend/middleware.ts` validates JWT, sets `authorized` state; RoleGuard uses this. No issues found with JWT validation itself.

### 2.2 JWT Payload Claims

| Claim | Expected Value | Purpose |
|-------|---------------|---------|
| `role` | `"super_admin"` or `"store_admin"` or `"owner"` | Authorization role. |
| `sub` | User UUID (`auth.uid()`) | Identity. |
| `store_id` | UUID or `null` | Store-scoped actor assignment. |
| `aud` | `"authenticated"` | Supabase internal. |

### 2.3 Password Reset / Recovery (Phase 0 Finding)

| Flow | Status |
|------|--------|
| `POST /auth/password-reset/request` | ✓ Backend unit tests exist; frontend test renders only. |
| `POST /auth/password-reset/confirm` | ✓ Backend unit tests exist; frontend test renders only. |
| **Token handling** | ✅ Verified: OTP type="recovery", Supabase `verify_otp` + `update_user`. |
| **No JSON token leakage** | ✅ Backend test asserts: no tokens exposed in JSON responses. |
| **Frontend form submission** | ⚠️ Not verified — `renderToString` cannot test DOM events. |

**Design Recommendation**: Do not change password-reset flow; add backend assertions only when live environment tested.

---

## 3. Authorization

### 3.1 Role Definitions

| Role | `role` claim in JWT | Frontend `allowed` Array | Backend `require_role()` |
|------|--------------------|------------------------|-------------------------|
| `super_admin` | `"super_admin"` | `SUPER_ADMIN_ROLES = ["super_admin"]` | `require_role("super_manager","store_admin","super_admin")` — all admin endpoints permit `super_admin`. |
| `store_admin` | `"store_admin"` | `STORE_ADMIN_ROLES = ["store_manager","owner","store_admin"]` | `require_role("store_manager","store_admin","super_admin")` — store-scoped endpoints. |
| `owner` | `"owner"` | Included in `STORE_ADMIN_ROLES` | **Excluded** from `require_role()` on admin routes (intentional). |
| `store_manager` | `"store_manager"` | Included in `STORE_ADMIN_ROLES` | `require_role("store_manager","store_admin","super_admin")`. |

**Approved Authorization Behavior (Decision B)**
- Super Admin MUST have access to both `/super-admin` and `/store-admin` (Decision B).
- Backend `require_role("store_manager","store_admin","super_admin")` explicitly permits `super_admin` on store endpoints.
- Frontend `RoleGuard` currently uses `STORE_ADMIN_ROLES` excluding `super_admin` — this is a P1 defect (blank-page render without feedback). The approved resolution strategy is deferred to Phase 2 implementation.

**Current Implementation Status**
- Frontend RoleGuard blocks `super_admin` from `/store-admin` — unresolved P1 defect; unauthenticated/unauthorized users get blank `null` render with no redirect or message.
- Backend authorization correctly permits `super_admin` on store routes.
- Fix: Phase 2 will implement the cross-access strategy and resolve the P1 blank-page defect.

### 3.2 Permission Evaluation Order

```mermaid
flowchart TD
    A[Request received] --> B{JWT valid?"}
    B -- No --> C[Redirect /login]
    B -- Yes --> D[Extract role + store_id from JWT]
    D --> E{Frontend RoleGuard?}
    E -- authorized === null --> F[Render null (loading); no content leak]
    E -- authorized === true --> G[Proceed + inject store_id into request]
    E -- authorized === false --> H[Redirect /login + show error message]
    G --> H[Backend require_role(role, store_id)<--- Backend enforcement
    H -- Pass --> I[Process request]
    H -- Fail --> J[Return 403/401 + error payload]
```

**Note**: Current implementation returns `null` while `authorized===false` (no redirect/message — P1 defect). **Fix**: Add redirect + error message.

### 3.3 Tenant Isolation

| Layer | Isolation Mechanism |
|-------|---------------------|
| **Frontend** | `RoleGuard` checks roles; `useStoreContext` provides `store_id`; UI scoped to user's store. |
| **Backend** | `require_role(role, store_id)` validates store ownership. |
| **Database** | RLS on 53/54 tables; `store_id` in `WHERE` clauses via `auth.role()`. |
| **Service** | Business logic verifies `resource.store_id === actor.store_id` (or `super_admin` override). |

### 3.4 Super Admin Cross-Access Model (Decision B)

When Super Admin operates within Store Admin context:

| Aspect | Design Rule |
|--------|-------------|
| **Actor identity** | `actor_role` recorded as `super_admin` in audit logs. |
| **Store scoping** | Super Admin selects store context; all resource checks respect selected store. |
| **Privilege override** | Global privileges (users, analytics, audit) always available; store-level actions scoped to selected store. |
| **Frontend UI** | Configurable layout — can show/hide Super Admin-only controls. |
| **Backend middleware** | `require_role("store_manager","store_admin","super_admin")` permits super_admin. |
| **Prevent escalation** | Store Admin cannot gain super_admin privileges via session fixation or role manipulation. |

---

## 4. Multi-Tenant Security

### 4.1 Store Scoping Rules (Verified)

| Role | Can View | Can Modify | Can Delete |
|------|----------|------------|------------|
| `super_admin` | All stores (global) | Any store (selected context) | Any store (selected context) |
| `store_admin` | Own store only | Own store only | Own store only |
| `owner` | Own store(s) + global platform | Own store(s) | Own store(s) |
| `store_manager` | Own store only | Own store only | Own store only |

### 4.2 Database RLS Matrix (Phase 0 Verification)

| Table | RLS Enabled? | Policies | Verified Status |
|-------|-------------|----------|-----------------|
| `profiles` | No explicit enablement | Supabase default: authenticated users have full access | ⚠️ **Security gap**: any authenticated user can read all profiles (including email, display name). |
| `user_community_profiles` | **NO** explicit `ENABLE ROW LEVEL SECURITY` | **NOT** enabled — genuine gap | ❌ **P2 gap** confirmed |
| `conversations` | ✅ Enabled | `conversations_member_read` | ✅ Verified |
| `conversation_members` | ✅ Enabled | `conversation_members_own_read`, `conversation_members_conversation_read` | ✅ Verified |
| `messages` | ✅ Enabled | `messages_member_read`, `messages_member_insert` | ✅ Verified |
| `products` | — (check needed) | — | ⚠️ Unknown — verify in Phase 1 design |
| `orders` | — (check needed) | — | ⚠️ Unknown — verify in Phase 1 design |
| `stores` | — (check needed) | — | ⚠️ Unknown — verify in Phase 1 design |
| `inventory_balances`, `stock_movements` | — (check needed) | — | ⚠️ Unknown — verify in Phase 1 design |

**Critical Finding**: `user_community_profiles` has NO `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`. All authenticated users can read all profiles. **Fix**: Add RLS enablement + policies (Phase 2+).

**Design Recommendation**: 
- Verify remaining tables (`products`, `orders`, `stores`, `inventory_balances`, `stock_movements`, `payments`).
- If RLS not enabled, add `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`.
- Add policies that restrict access per role/store.
- Include `user_id` in RLS policies via `auth.uid()`.

### 4.3 Sensitive Data Redaction

| Data Type | Redaction Required | Location |
|-----------|-------------------|----------|
| User email addresses | Mask in logs, restrict in UI | Frontend display, backend queries |
| Phone numbers | Mask in logs | Frontend + backend |
| Payment information | Never log; never expose in API responses | Backend service layer |
| JWT payload role/store_id | Redact from debug/error logs | `middleware.ts` |
| IP addresses | Store in audit logs only (no PII linkage) | Audit service |
| User agent strings | Store in audit logs only | Audit service |

### 4.4 API Security

| Aspect | Design |
|--------|--------|
| **Request validation** | Zod/JSON schema in backend; error on invalid payload. |
| **Response filtering** | Never return passwords, JWT secrets, or internal IDs in public API. |
| **Rate limiting** | Per-actor rate limit (store-admin vs super-admin); Redis-backed. |
| **CSRF considerations** | Cookie-based auth + Supabase; verify CSRF not needed (sameSite lax). |
| **HTTPS only** | All admin routes served over HTTPS (enforced by Next.js config). |
| **CORS** | Configured for `localhost` and production origin only. |

### 4.5 File Upload Security

| Aspect | Design |
|--------|--------|
| **Allowed types** | Image MIME types only (`image/jpeg`, `image/png`, `image/webp`). |
| **Max size** | 5MB per upload. |
| **Validation** | Server-side MIME type + dimensions; reject executable extensions. |
| **Storage path** | `private` bucket with signed URLs; not publicly accessible. |
| **Virus scanning** | Deferred to Phase 2+ when file uploads implemented. |

---

## 5. Audit Logging

### 5.1 Audit Log Schema (Planned)

| Field | Type | Description |
|-------|------|-------------|
| `id` | UUID | Primary key. |
| `timestamp` | TIMESTAMPTZ | When event occurred. |
| `actor_id` | UUID | User who performed action. |
| `actor_role` | TEXT | `super_admin`, `store_admin`, `owner`, `store_manager`. |
| `action` | TEXT | `create`, `update`, `delete`, `view`, `login`, `logout`. |
| `entity_type` | TEXT | `order`, `product`, `store`, `user`, `coupon`, `ticket`. |
| `entity_id` | UUID | Affected resource ID. |
| `store_id` | UUID | Store context (may be `null` for global actions). |
| `before_state` | JSONB | Resource state before mutation (optional). |
| `after_state` | JSONB | Resource state after mutation (optional). |
| `ip_address` | INET | Request originating IP. |
| `user_agent` | TEXT | Request User-Agent header. |
| `request_id` | UUID | Correlates with incoming request trace. |
| `super_admin_override` | BOOLEAN | Whether action performed with super_admin privileges. |

### 5.2 Audit Logging Rules

| Rule | Description |
|------|-------------|
| **Every mutation** | Audit entry required (view may be optional per policy). |
| **Immutability** | Append-only; no UPDATE/DELETE on audit logs (Super Admin may soft-delete with reason). |
| **Retention** | 2 years minimum; configurable per role. |
| **Super Actor recording** | `actor_role` always explicit; never inferred. |
| **Store context** | Always recorded (may be `null` for platform-level actions). |
| **Access logging** | Attempted access (denied) logged separately from successful actions. |
| **GDPR compliance** | Personal data in audit logs reviewed per data retention policy. |

### 5.3 Phase 0 Cross-Audit Finding

When Super Admin acts within Store Admin context, audit logs must record `actor_role: "super_admin"` — NOT `"store_admin"`. This preserves identity for compliance and security investigation.

---

## 6. Known Security Gaps (Phase 0 Verification)

| ID | Gap | Priority | Impact | Required Action |
|----|-----|----------|--------|-----------------|
| S1 | `user_community_profiles` has no RLS enablement | P2 | Any authenticated user can read all profiles (emails, bios, avatars) | Add `ALTER TABLE ENABLE ROW LEVEL SECURITY` + policies (Phase 2+) |
| S2 | RoleGuard renders blank `null` for unauthorized authenticated users | P1 | Unauthorized user gets blank screen with no feedback or redirect | Fix frontend: redirect to `/login` + error message |
| S3 | Frontend RoleGuard blocks `super_admin` from `/store-admin` despite backend permission | P1 | Super Admin cannot access Store Admin features | Add `super_admin` to `STORE_ADMIN_ROLES` or design explicit cross-access |
| S4 | Owner included in `STORE_ADMIN_ROLES` but excluded from backend `require_role()` | P2 | Frontend allows access; backend blocks → inconsistent UX | User confirmation required — intentional restriction? |
| S5 | Missing RLS on remaining tables (`products`, `orders`, `stores`, `inventory_balances`, `stock_movements`, `payments`) | P3 | Unknown scope; potential exposure | Verify and add RLS as needed |
| S6 | Password reset test coverage gap | P2 | Frontend tests render-only; no submission flow verification | Add assertions (Phase 2) |

---

## 7. Security Responsibility Matrix

| Layer | Responsibility | Implementation |
|-------|---------------|----------------|
| **Frontend** | UX feedback for auth failure; role-based visibility; error messages | `RoleGuard`, `middleware.ts`, UI components |
| **Backend** | Authorization enforcement; input validation; RLS policies; audit logging | `require_role()`, Zod schemas, Supabase RLS, audit service |
| **Database** | RLS enablement + policies per table; data classification | `ALTER TABLE ENABLE ROW LEVEL SECURITY`; `CREATE POLICY ...` |
| **Infrastructure** | HTTPS enforcement; cookie security; CSP; rate limiting | Next.js config; Supabase settings; Redis limits |
| **Operations** | Secrets management; dependency updates; incident response | `.env`, Dependabot, IR process |

---

## 8. Compliance & Privacy

| Requirement | Status |
|-------------|--------|
| GDPR data export | Not implemented; planned for Customer Management module. |
| Data retention (audit logs) | Not implemented; designed for 2-year retention. |
| Cookie consent | Supabase Auth handles session cookies; no additional consent needed. |
| Password policy | Supabase default; no custom policy in Phase 1. |
| Session timeout | Supabase managed; frontend may add idle timeout in Phase 2+. |

---

## 9. Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_ARCHITECTURE.md` | High-level architecture |
| `ADMIN_PERMISSION_MATRIX.md` | Role-permission mapping |
| `ADMIN_MODULE_MAP.md` | Module inventory |
| `ADMIN_DATABASE_DESIGN.md` | Entity ownership, RLS gaps |
| `ADMIN_IMPLEMENTATION_ROADMAP.md` | Phase sequencing |
| `ADMIN_DECISIONS.md` | Decision log |

---