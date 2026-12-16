# Aura Bell — Admin Permission Matrix

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`

---

## 1. Purpose

Define the complete permission model for the dual-admin system. This matrix maps roles to permissions, defines store-scoping rules, and specifies Super Admin cross-access behavior. No code changes are made by this document.

---

## 2. Existing Roles (Verified Phase 0)

| Role | Source | Verified Location |
|------|--------|-------------------|
| `super_admin` | Frontend `SUPER_ADMIN_ROLES` | `frontend/lib/roles.ts` |
| `store_admin` | Frontend `STORE_ADMIN_ROLES` | `frontend/lib/roles.ts` |
| `owner` | Frontend `STORE_ADMIN_ROLES` | `frontend/lib/roles.ts` |
| `store_manager` | Frontend `STORE_ADMIN_ROLES` | `frontend/lib/roles.ts` |

**Backend role behavior**:
- `require_role("store_manager","store_admin","super_admin")` — used on store-scoped admin endpoints; explicitly permits `super_admin`.
- `require_role("super_admin")` — used on global endpoints; excludes `owner` and store roles.
- `owner` is **never** passed to `require_role()` calls on admin routes — intentional restriction.
- `super_admin` is permitted on **all** store-scoped endpoints via backend `require_role()`.

**Frontend role behavior**:
- `STORE_ADMIN_ROLES = ["store_manager","owner","store_admin"]` — **excludes** `super_admin`.
- `SUPER_ADMIN_ROLES = ["super_admin"]` — only `super_admin`.

**Approved Authorization Behavior (Decision B)**
- Super Admin MUST have access to both `/super-admin` and `/store-admin` (Decision B).
- Backend `require_role("store_manager","store_admin","super_admin")` explicitly permits `super_admin` on store endpoints.
- Frontend `RoleGuard` currently uses `STORE_ADMIN_ROLES` excluding `super_admin` — this is a P1 defect (blank-page render without feedback). The approved resolution strategy (add `super_admin` to `STORE_ADMIN_ROLES` or design explicit cross-access component) is deferred to Phase 2 implementation.

**Current Implementation Status**
- Frontend RoleGuard blocks `super_admin` from `/store-admin` — unresolved P1 defect; unauthenticated/unauthorized users get blank `null` render with no redirect or message.
- Backend authorization correctly permits `super_admin` on store routes.
- Fix: Phase 2 will implement one of the two cross-access strategies and resolve the P1 blank-page defect.

---

## 3. Permission Categories

| Category | Description | Example Actions |
|----------|-------------|-----------------|
| **View** | Read access to resources | View orders, view products, view stores |
| **Create** | Create new resources | Create product, create store, create coupon |
| **Update** | Modify existing resources | Update order status, update product price, update store settings |
| **Delete** | Remove resources | Delete product, delete store |
| **Approve** | Approve state transitions | Approve refund, approve store status change |
| **Manage** | Full lifecycle management | Manage inventory, manage subscriptions |
| **Export** | Export data to files | Export orders CSV, export analytics PDF |
| **Configure** | System-level configuration | Configure platform settings, configure payment webhooks |

---

## 4. Permission Matrix

### 4.1 Core Permissions by Role

| Permission | super_admin | store_admin | owner | store_manager | Store Scope | Super Admin Override |
|------------|:-----------:|:-----------:|:-----:|:-------------:|:-----------:|:--------------------:|
| dashboard:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| products:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| products:create | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| products:update | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| products:delete | ✓ | ✓ | ✓ | — | Yes | Yes |
| orders:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| orders:update_status | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| inventory:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| inventory:update | ✓ | ✓ | ✓ | — | Yes | Yes |
| customers:view | ✓ | ✓ | ✓ | ✓ | Yes* | Yes |
| stores:view | ✓ | — | — | — | No | N/A |
| stores:create | ✓ | — | — | — | No | N/A |
| stores:update | ✓ | — | — | — | No | N/A |
| coupons:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| coupons:create | ✓ | ✓ | ✓ | — | Yes | Yes |
| coupons:update | ✓ | ✓ | ✓ | — | Yes | Yes |
| coupons:delete | ✓ | ✓ | ✓ | — | Yes | Yes |
| analytics:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| notifications:send | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| tickets:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| tickets:reply | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| tickets:assign | ✓ | — | — | — | Yes | Yes |
| subscriptions:manage | ✓ | — | — | — | No | N/A |
| audit:view | ✓ | — | — | — | No | N/A |
| settings:view | ✓ | ✓ | ✓ | ✓ | Yes | Yes |
| settings:update | ✓ | ✓ | ✓ | — | Yes | Yes |
| search:global | ✓ | ✓ | ✓ | ✓ | Yes | Yes |

**Store Scope**: `Yes` = permission limited to stores assigned to actor. `No` = global (not store-scoped).

**Super Admin Override**: `Yes` = Super Admin can exercise this permission regardless of store context. `N/A` = permission only exists for Super Admin.

**Customers Store Scope**: `Yes*` = Store Admin sees only customers who have placed orders from their store.

---

### 4.2 Super Admin Cross-Access Model

**Status**: Approved behavior per Decision B. The table below is the target design. Current frontend implementation still blocks `super_admin` from `/store-admin` (P1 defect verified in Phase 0); fix deferred to Phase 2.

Super Admin accessing `/store-admin`:

| Aspect | Design Rule |
|--------|-------------|
| **Route Access** | Super Admin CAN access `/store-admin` (Decision B). |
| **Identity** | Actor recorded as `super_admin` (not `store_admin`) in audit logs. |
| **Store Scoping** | When Super Admin selects a store, operations scoped to that store. |
| **Privileges** | Super Admin retains platform-level privileges (users, stores, analytics, audit). |
| **Frontend** | Single layout component configurable by role; `RoleGuard` permits `super_admin` on store routes (target). |
| **Backend** | `require_role("store_manager","store_admin","super_admin")` already permits super_admin. |

**NOT Allowed**: Store Admin obtaining `super_admin` privileges. Store Admin cannot access `/super-admin` routes.

---

### 4.3 Permission Evaluation Order

1. **Authentication**: Valid JWT cookie (`aura_access_token`) present and verified.
2. **Role Resolution**: Extract `role` from JWT payload.
3. **Route Guard**: Frontend `RoleGuard` checks `allowed` array matches actor role.
4. **Backend Authorization**: `require_role()` validates role + store scope on every request.
5. **Tenant Scoping**: `store_id` injected into request; validated against actor's authorized stores.
6. **Permission Check**: Specific permission (view/create/update/delete) validated against actor's role.
7. **Resource Ownership**: For store-scoped resources, verify actor's store matches resource's store (or Super Admin override).

**Super Admin Override**: Steps 3–6 bypassed for `super_admin` on routes permitting `super_admin` in `require_role()`.

---

## 5. Store Scoping Rules

### 5.1 Store Admin

| Rule | Description |
|------|-------------|
| Single store | Actor assigned to exactly one store. |
| Auto-scope | All requests include actor's `store_id`. |
| Cross-store prohibited | Cannot view/modify resources from other stores. |
| Store switching | Not allowed (single store only). |

### 5.2 Super Admin

| Rule | Description |
|------|-------------|
| Multi-store | Can operate on any store. |
| Store selector | UI component to select target store context. |
| Platform-level | Can access global resources (users, stores, system settings). |
| Audit identity | `actor_role` recorded as `super_admin` even when acting in store context. |
| Override | Bypasses store-scoping for global resources. |

### 5.3 Owner

| Rule | Description |
|------|-------------|
| Store-linked | Owner owns one or more stores. |
| Frontend | Included in `STORE_ADMIN_ROLES` → can access `/store-admin`. |
| Backend | Excluded from `require_role()` calls on admin routes → cannot access admin APIs. |
| **Conflict** | Frontend allows access; backend blocks → **needs user confirmation**. |

---

## 6. Role Assignment Restrictions

| Action | Allowed By | Restrictions |
|--------|-----------|-------------|
| Assign `super_admin` | Super Admin only | Cannot self-assign if single super_admin (lockout protection) |
| Assign `store_admin` | Super Admin | Target store must exist |
| Assign `store_manager` | Super Admin, Store Admin (own store) | Target user must have profile |
| Assign `owner` | Super Admin | Owner linked to store creation |
| Revoke any role | Super Admin | Cannot revoke own super_admin if sole admin |

**Self-Assignment Protection**: A `super_admin` cannot revoke their own `super_admin` role if they are the only remaining super_admin (prevents lockout).

---

## 7. Backend Enforcement

| Layer | Enforcement Point | Implementation |
|-------|------------------|----------------|
| **Route Guard** | Frontend `RoleGuard` | Redirect unauthorized; loading indicator; error message |
| **Middleware** | `middleware.ts` | JWT cookie validation; redirect to `/login` if invalid |
| **Endpoint** | `require_role()` | Role check + store scope validation |
| **Service** | Business logic | Resource ownership verification |
| **Database** | RLS | Row-level security on tables with RLS enabled |

**Backend must be the source of truth**: Frontend guards are UX only; backend enforces all authorization.

---

## 8. Frontend Visibility vs Backend Authorization

| Concern | Frontend | Backend |
|---------|----------|---------|
| Route access | `RoleGuard` hides UI | `require_role()` rejects request |
| Button visibility | Conditional render based on role | Not enforced (UI only) |
| API response | Displays data returned | Filters/scoping applied |
| Data mutation | Sends request | Validates role + ownership |
| Error handling | Shows error message | Returns 403/401 with detail |

---

## 9. Audit Requirements

| Event | Fields | Retention |
|-------|--------|-----------|
| Role-based access attempt | actor_id, actor_role, route, result (allow/deny), timestamp | 2 years |
| Data mutation | actor_id, actor_role, entity_type, entity_id, store_id, before, after, timestamp | 2 years |
| Super Admin cross-access | actor_id, actor_role=`super_admin`, target_store_id, action, timestamp | 2 years |
| Permission denial | actor_id, actor_role, required_permission, resource_id, timestamp | 1 year |

**Super Admin in Store Admin**: Audit entry records `actor_role: "super_admin"` even when operating within a store context.

---

## 10. Unresolved Decisions Requiring User Confirmation

| Decision | Impact | Current State |
|----------|--------|---------------|
| **Owner role on admin routes** | Exclude owner from admin APIs (intentional?) or include | Frontend includes; backend excludes (conflict) |
| **Store Admin vs Owner distinction** | Are `owner` and `store_admin` functionally different in admin UI? | Both in same role array currently |
| **Multiple stores per user** | Can a user be assigned to multiple stores? | Current model suggests single store |
| **Super Admin store selector UI** | Dropdown to switch store context when Super Admin uses `/store-admin` | Not designed |

---

## 11. Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_ARCHITECTURE.md` | High-level architecture |
| `ADMIN_MODULE_MAP.md` | Module inventory |
| `ADMIN_SECURITY_ARCHITECTURE.md` | Auth, RLS, multi-tenant design |
| `ADMIN_DATABASE_DESIGN.md` | Data ownership |
| `ADMIN_IMPLEMENTATION_ROADMAP.md` | Phase sequencing |
| `ADMIN_DECISIONS.md` | Decision log |

---