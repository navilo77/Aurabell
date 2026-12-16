# PREFLIGHT REPORT — AURA BELL RBAC REMEDIATION

**Generated:** 2026-12-05  
**Branch:** auth-remediation-cookie  
**Current Commit:** 2d1d28a (chore: verification baseline green + RLS #1/#2 + store status contract #4 + cleanup)  
**Status:** READY FOR REMEDIATION

## 1. Git State

| Item | Value |
|------|-------|
| Branch | `auth-remediation-cookie` (up to date with origin) |
| Commit | `2d1d28a` |
| Working Tree | Modified files present (pre-existing user changes) |
| Untracked | `_audit_db_inspect.py`, `017_...migration.sql`, `018_...migration.sql`, `test_rbac_security.py` |

## 2. Pre-Existing Modified Files (17) — MUST PRESERVE

These working-tree changes exist before remediation and will not be overwritten:

### Backend Core
- `backend/app/core/auth.py` — `require_role` factory (currently has store_admin store-scoping logic)
- `backend/app/modules/admin/router.py` — admin endpoints (currently has inverted scoping at lines 267/307/341)
- `backend/app/modules/admin/service.py` — admin service layer

### Module Routers/Services (auth-remediation changes)
- `backend/app/modules/categories/router.py`
- `backend/app/modules/inventory/router.py`
- `backend/app/modules/orders/router.py`
- `backend/app/modules/payments/service.py`
- `backend/app/modules/pricing/router.py`
- `backend/app/modules/pricing/service.py`
- `backend/app/modules/products/router.py`
- `backend/app/modules/products/service.py`
- `backend/app/modules/stores/router.py`
- `backend/app/modules/stores/service.py`

### Frontend (role constant adoption)
- `frontend/app/(admin)/store-admin/layout.tsx`
- `frontend/app/login/page.tsx`
- `frontend/app/page.tsx`
- `frontend/app/register/page.tsx`
- `frontend/lib/roles.ts`
- `frontend/lib/types.ts`

## 3. Untracked Files

| File | Status |
|------|--------|
| `backend/_audit_db_inspect.py` | Audit helper (my read-only DB script — will remove) |
| `backend/supabase/migrations/20261203000003_017_finalize_rls_permissive_cleanup.sql` | New migration 017 (untracked, not applied to DB) |
| `backend/supabase/migrations/20261204000001_018_store_admin_role_and_rls.sql` | New migration 018 (untracked, NOT applied) |
| `backend/tests/test_rbac_security.py` | New RBAC security test suite (untracked) |

## 4. Database Status

| Item | Value |
|------|-------|
| Local Supabase | STOPPED (Docker service stopped) |
| DB Host/Port | 127.0.0.1:54322 (from `.env`) |
| Connection Status | Connection refused — DB not running |
| Migration 018 | Exists as file, NOT applied, cannot verify at runtime |
| Runtime Verification | NOT POSSIBLE until Supabase started |

## 5. Files to Remediate (from Security Verification Report)

### Critical Fixes (Phase 1)

| Finding | File | Lines | Fix |
|---------|------|-------|-----|
| C1 Inverted store-scoping | `backend/app/modules/admin/router.py` | 267, 307, 341 | Remove `store_admin` from exemption list |
| C2 Missing role authorization | `backend/app/modules/admin/router.py` | 263, 303, 337 | Add `require_role("store_admin", "store_manager", "super_admin")` |
| C3 Global dashboard aggregates | `backend/app/modules/admin/service.py` | 269, 273, 277-279 | Scope `total_users`/`total_stores`/`active_stores` |
| C4 Null-store bypass | `backend/app/modules/admin/router.py` | 158, 223 | Require valid `store_id` for store_admin |
| | `backend/app/modules/admin/router.py` | 148-155, 213-220 | Exact store match (not intersection) |
| | `backend/app/modules/admin/router.py` | new | Block self-target |
| | `backend/app/modules/admin/router.py` | 137, 202 | Block `owner` too |

### Authorization Factory Hardening (Phase 2)

| Item | File | Lines | Fix |
|------|------|-------|-----|
| `store_id=None` bypass | `backend/app/core/auth.py` | 194, 220 | Fail closed when resolved store_id is None |

### Service-Level Security (Phase 3)

| Item | File | Fix |
|------|------|-----|
| `assign_role`/`remove_role` validation | `backend/app/modules/admin/service.py` | Add caller/target store ownership checks |
| Inventory router/service mismatch | `backend/app/modules/inventory/router.py` + `service.py` | Align permissions |

### Stores Endpoint Security (Phase 4)

| Item | File | Fix |
|------|------|-----|
| `GET /stores/id/{store_id}` | `backend/app/modules/stores/router.py:138` | Add authorization |
| `GET /stores/{slug}` | `backend/app/modules/stores/router.py:158` | Preserve public if intentional |

### Migration (Phase 5)

| Item | File | Action |
|------|------|--------|
| Migration 018 | `backend/supabase/migrations/20261204000001_018_store_admin_role_and_rls.sql` | Review + apply to local DB |

## 6. Tests to Repair

| File | Issue |
|------|-------|
| `backend/tests/test_rbac_security.py` | Mock invocation errors, fixture scope, assertion mismatches |

## 7. Checkpoint Protocol

Each change follows: A(Record) → B(Implement) → C(Test) → D(Diff) → E(Evidence) → F(Rollback) → G(Report)

## 8. Rollback Baseline

All changes are file-level edits to tracked files. `git diff` provides rollback capability per file. Migration 018 application will be documented with forward-recovery SQL.

---

**Preflight complete. Proceeding to Phase 1 — Critical Authorization Fixes.**