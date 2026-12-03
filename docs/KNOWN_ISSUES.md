# Known Issues

Issues discovered during M2.1 (Store Management & Policy Engine) work.
Each entry records what was found, severity, status, and the planned fix.

> **2026-11-29 documentation reconciliation:** নিচের পুরোনো এন্ট্রিগুলো ঐতিহাসিক। নতুন প্রযুক্তিগত দেনা (technical debt) ও আর্কিটেকচার-আচরণগত ফাইন্ডিং শেষে যোগ করা হয়েছে। কোনো code defect এই ডকুমেন্টেশন কাজে মেরামত করা হয়নি।

---

## 2026-11-15 — users/service.py SQLAlchemy 2.0 incompatibility

- **Found during:** M2.1 Step 2.5 (stores service refactor)
- **Severity:** HIGH — all users endpoints crash at runtime
- **Status:** Deferred — out of M2.1 scope
- **Fix:** Same pattern as stores fix (text() refactor)
- **Blocks:** M6.3 admin dashboard (needs users list)
- **Scheduled for:** M2.5 or M1.3 debt cleanup milestone

**Detail:** `users/service.py` uses the same broken pattern as the original
`stores/service.py`:
```python
select("id", "email", ...).select_from("profiles").where("id = :user_id")
```
SQLAlchemy 2.0 rejects raw string column expressions. The file even carries
the comment `# Using raw SQL since we don't have ORM models yet`.
It is masked today because no test exercises the users endpoints, exactly
as `stores/service.py` was masked before Step 2.5.

---

## 2026-11-15 — stores/router.py was UTF-16LE encoded (binary in git)

- **Found during:** M2.1 Step 2 (make list_stores public)
- **Severity:** HIGH — router.py could not be compiled or imported
- **Status:** FIXED in commit f888f76 (converted to UTF-8)
- **Fix:** Decoded UTF-16LE → UTF-8, lossless (302 lines preserved)

**Detail:** `router.py` was the only file in the repo encoded as UTF-16LE
(BOM `fffe`, null byte every other character). Git treated it as binary.
Python could not compile it (`SyntaxError: source code string cannot contain
null bytes`). The 20 stores tests passed only because they import
`StoresService` from `service.py` and never import `router.py`. The FastAPI
app itself would fail at startup on `app.include_router(stores_router, ...)`.

---

## 2026-11-15 — text() returns native datetime; StoreRead/PolicyRead expect str

- **Found during:** M2.1 Step 2.5 E2E verification (uvicorn + curl)
- **Severity:** MEDIUM — list_stores returned 500 after the text() refactor
- **Status:** FIXED in commit e1bceb9 (wrap created_at/updated_at in str())
- **Fix:** `created_at=str(row["created_at"])`, `updated_at=str(row["updated_at"])`

**Detail:** After migrating to `text()`, SQLAlchemy returns native
`datetime` objects for `created_at`/`updated_at`, but `StoreRead` and
`PolicyRead` declare those fields as `str | None`. Pydantic raised
`ValidationError: Input should be a valid string`. The old string-based
`select()` code masked this because it never reached the response mapping
(it crashed earlier on the SQLAlchemy 2.0 ArgumentError). Consistent with
how `id`/`store_id` were already wrapped in `str()`.

---

## 2026-11-29 — `update_store_banner` stub / runtime defect (tech debt)

- **Location:** `backend/app/modules/stores/router.py` (PUT `/{store_id}/banner`, ~lines 258–308)
- **Severity:** HIGH — endpoint will fail at runtime
- **Status:** OPEN (documented only; NOT fixed during documentation reconciliation)
- **Impact:** Store banner update does not work; handler assigns `db = get_db` (the dependency function, not an awaited session) then calls `await db.execute(...)` / `await db.commit()`. Contains "for now" / "actual implementation would handle" comments and function-local imports. No test covers it.
- **Scope:** Store module (banner branding)

## 2026-11-29 — `super_admin` role used in code/RLS but not seeded (RESOLVED)

- **Location:** `backend/app/core/auth.py`, RLS policies (floors/security migrations), tests; seed in `010_seed_data.sql`
- **Severity:** HIGH — authorization references a role absent from seeded roles
- **Status:** **RESOLVED** (2026-11-30) — Owner chose to **seed `super_admin`** (do NOT merge with `owner`).
  - Migration `014_super_admin_role.sql` seeds the `super_admin` **role definition** (no user assignment; production-safe).
  - `backend/supabase/seed.sql` (local-only, never run against linked projects) creates one known dev user `superadmin@aurabell.local` holding `super_admin`.
  - `owner`/`admin` roles are unchanged and not merged. Covered by `tests/test_super_admin.py`.
- **Scope:** RBAC / Auth

## 2026-11-29 — Payment provider discrepancy: approved bKash+SSLCommerz vs implemented AmarPay (RESOLVED)

- **Location:** `backend/app/modules/payments/adapter.py` (`AmarPayGateway`), `config.py` (`AMARPAY_*`); design docs specify bKash/SSLCommerz
- **Severity:** HIGH — documentation/architecture conflict
- **Status:** **RESOLVED** by Owner Decision D6 (2026-11-29) — payment architecture is **provider-independent**; **AmarPay = currently implemented provider**; bKash/SSLCommerz = PLANNED interchangeable providers. Design docs updated to reflect provider-independence; AmarPay recorded as current provider only.
- **Residual (not a blocker):** code abstraction is partial — `PaymentService` still typed to concrete `AmarPayGateway`, hardcodes `provider='amarpay'`, no config-driven selector/formal interface yet. Full abstraction is PLANNED. Tracked as a future refactor, not a contradiction.
- **Scope:** Payments / Architecture

## 2026-11-29 — Authentication algorithm doc mismatch RS256 vs ES256 (RESOLVED)

- **Status:** **RESOLVED** — actual code uses **ES256** (`backend/app/core/security.py:120,161`). Stale `RS256` references in `docs/architecture/m1.3-jwt-validation.md`, `m1.3-auth-security-layers.md`, and `CODEBASE_AUDIT_REPORT_20261120.md` corrected to ES256.
- **Scope:** Auth / Documentation

## 2026-11-29 — Verification debt: no runtime DB/HTTP/E2E verification

- **Severity:** MEDIUM
- **Status:** OPEN
- **Detail:** Static build/lint pass (typecheck fails only on a test file). Backend tests (333 functions) not run this session. Only 1 Playwright E2E spec (E6) exists despite "4 E2E (E1–E6)" claims. DB/HTTP/browser runtime NOT VERIFIED.
- **Scope:** QA / Release

## 2026-11-29 — Store Manager UI

- **Status:** IMPLEMENTED as the `store-admin` area (roles `store_manager`, `owner`); no separate "Store Manager" module pending. (Recorded to prevent docs marking it "pending".)