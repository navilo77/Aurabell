# CHANGELOG — Aura Bell

All notable changes to the Aura Bell project are documented in this file.

---

## [Unreleased] — 2026-11-29

### Documentation Reconciliation (2026-11-29, code-verified, docs-only)

- **Status docs** (`PROJECT_STATUS.md`, `MILESTONES.md`, blueprint `PROJECT_STATUS.md`): reconciled to code reality — M5 PARTIAL (AmarPay, not bKash/SSLCommerz), M6 PARTIAL (UI built, launch unverified); Floor phases 1–4 COMPLETE, 5 LOCKED, 6 NOT STARTED; added Verification Matrix (static PASS, tests NOT run, runtime NOT VERIFIED).
- **API catalog** (`06_API_DOCUMENTATION/API_ENDPOINTS.md`): corrected to actual FastAPI routes (e.g. `/users/me` not `/me`, `/orders/checkout` not `/checkout`, `/payments/initiate` + `/payments/ipn` not `/payments` + `/webhooks/...`); cookie auth noted.
- **Database schema** (`05_DATABASE/DATABASE_SCHEMA.md`): clarified `store_count` is query-time computed (no column/trigger) and floors RLS.
- **Master plan** (`.kilo/plans/aura-bell-master-architecture-plan.md`): drift-only corrections — removed contradictory `DELETE /floors/{id}` row, Bearer→Cookie, legacy pages marked removed, phase status column added (no architecture redesign).
- **Known issues** (`docs/KNOWN_ISSUES.md`): added `update_store_banner` defect, `super_admin`-not-seeded decision, verification debt.
- **Payment architecture (Owner Decision D6, 2026-11-29; implementation 2026-11-30):** RESOLVED — payment layer is **provider-independent**; **AmarPay = current provider**, bKash/SSLCommerz = PLANNED. Payment design docs updated to provider-independent framing; earlier bKash/SSLCommerz-vs-AmarPay discrepancy closed. The code abstraction is now **IMPLEMENTED**: `base.py` (`PaymentProvider` ABC), `factory.py` (config-driven `create_provider()`), `service.py` (`_get_provider()`), `adapter.py` (`AmarPayGateway`). bKash/SSLCommerz remain registered placeholders. No production runtime transaction was verified.
- **Auth algorithm:** stale `RS256` references corrected to **ES256** (actual code) in `docs/architecture/m1.3-*.md` and audit report.
- **No code/DB/migration/RLS/API/frontend changes.**

### Added

- **Floors Module** (`018_floors_foundation.sql`) — `floors` table (`id`, `name`, `slug`, `description`, `sort_order`, `is_active`) with nullable FK `stores.floor_id` → `floors.id` ON DELETE SET NULL; public RLS (active-only); seed data (Aura Gadget, Aura Skin Care); stores backfill by slug.
- **Community Module** (`015_community.sql`) — `user_community_profiles`, `conversations`, `conversation_members`, `messages` tables with RBAC/RLS; conversations/direct-chat dedup via `pair_key`; message send/read tracking; profiles with display_name/bio/avatar.
- **Data-Driven Branding** — Store frontend (`/{storeSlug}`) resolves via `resolveStoreBySlug()` → `GET /api/v1/stores/{slug}` → `StoreRead` → `buildStoreConfig()` → UI. `primary_color`, `name`, `description`, `logo_url` from `StoreRead` only; no `STORE_SLUG_MAP`, `FALLBACK_TAGLINES`, `FALLBACK_DESCRIPTIONS`.
- **14 Backend Modules** — admin, auth, users, stores, floors, categories, products, pricing, inventory, cart, orders, payments, community, health (was documented as 11; actual count from `backend/app/modules/`).
- **Dynamic Store Routing** — `(storefront)/[storeSlug]` route; no hardcoded `best-gadget/` or `aura-skin-care/` paths; `force-dynamic` SSR; `resolveStoreBySlug()` per request.
- **Frontend Route Cleanup** — Removed `best-gadget/`, `aura-skin-care/` directories; all store pages use `[storeSlug]` dynamic route with data-driven branding via CSS custom properties (`--store-primary`).
- **API Endpoints** — `GET /api/v1/floors`, `GET /api/v1/floors/{slug}`, `GET /api/v1/floors/{slug}/stores`; `GET /api/v1/community/users/{user_id}/profile`, `GET /api/v1/community/profile/me`, PATCH profile, conversations listing, messages, read state.
- **Module Architecture** — Updated from 11 to 14 modules in `MODULE_ARCHITECTURE.md`; directory structure reflects actual `backend/app/modules/` layout; RBAC roles defined in code; cross-store isolation via `user_roles.store_id` FK + RLS policies; 21 migrations (was 11 module naming).
- **ERD Relationships** — Added `FLOORS ||--o{ STORES` (floor_id, SET NULL); `PROFILES ||--|| USER_COMMUNITY_PROFILES`; `CONVERSATIONS ||--o{ CONVERSATION_MEMBERS`; `CONVERSATIONS ||--o{ MESSAGES`.
- **API Endpoints Catalog** — Updated floors + community endpoints with correct auth levels; admin floor management endpoints (list/create/update/deactivate); removed stale `best-gadget`/`aura-skin-care` references; added floor detail with stores endpoint.
- **Database Schema** — Updated from 50 to 55 tables; added `floors` table (section Store Management, item 8a); added community tables (section 13: `user_community_profiles`, `conversations`, `conversation_members`, `messages`); updated relationships (`stores.floor_id` → `floors.id` ON DELETE SET NULL); ERD diagram updated with floor-store and community relationships.

### Improved

- Backend module architecture documentation: 11 → 14 modules; correct directory listing from actual codebase (`backend/app/modules/`).
- Frontend architecture: dynamic `[storeSlug]` route replaced hardcoded `best-gadget/`/`aura-skin-care/`; data-driven branding via `StoreRead → buildStoreConfig → UI`; `--store-primary` CSS var system.
- Database schema docs: `floors` + `community` tables added; `DATABASE_SCHEMA.md` (55 tables), `DATABASE_RELATIONSHIPS.md` (SET NULL FK), `ENTITY_RELATIONSHIP_DIAGRAM.md` (ERD with new tables); `DATABASE_MIGRATION_STRATEGY.md` (21 migrations, updated folder structure).
- API documentation: floors + community endpoints with accurate paths, methods, auth; removed stale references; `Pricing calculation and validation` note updated.
- ERD diagram: added floor→store and community (profiles/conversations/messages) relationships; mermaid diagram updated.
- PROJECT_STATUS.md: updated to 55 tables, 2026-11-29; added floors+community notes; updated progress metadata.
- MILESTONES.md: updated to 55 tables, 2026-11-29; added floors+community to M1 checklist; version/date updated; sub-milestone table count corrected from 50 to 55.
- AI_MAP.md: updated current milestone (M4 complete), migrations count (21 files), module count (14); updated module path listing.
- DOCUMENT_INDEX.md: updated `DATABASE_SCHEMA.md` table count from 43 to 55; indexed all new/modified docs.

### Fixed

- `stores/router.py` UTF-16LE → UTF-8 encoding fix (commit f888f76).
- `text()` native datetime → `str()` wrapping for `StoreRead`/`PolicyRead` (commit e1bceb9).
- `backend/app/core/security.py` JWT algorithm RS256 → ES256 (lines 120, 161; docstring line 90).
- `backend/app/modules/auth/router.py` logout — return injected `response` object so `delete_cookie` headers persist.
- Backend test files updated: removed Bearer fallback test cases, updated `get_current_user` call signatures.
- `best-gadget`/`aura-skin-care` hardcoded store paths removed from all technical docs; replaced with dynamic `[storeSlug]` route + data-driven branding.
- `STORE_SLUG_MAP`, `FALLBACK_TAGLINES`, `FALLBACK_DESCRIPTIONS` references eliminated (nonexistent).
- Version/date metadata synchronized across PROJECT_STATUS.md, MILESTONES.md, AI_MAP.md, DOCUMENT_INDEX.md, CHANGELOG.md, and all blueprint docs (2026-11-29).
- Module counts synchronized: 14 backend modules, 14-system-architecture modules (was 11 documented).


---

## [1.0.0] — 2026-11-17

### Added

- **M1.1:** Backend repository scaffolding (FastAPI, Pydantic v2, SQLAlchemy 2.0 Async, Docker)
- **M1.2:** Supabase PostgreSQL DDL migrations — 50 tables, enums, constraints, triggers, RLS policies (12)
- **M1.3:** Supabase Auth (GoTrue) integration — JWT validation, RBAC (`require_role`), user profiles & addresses
- **M1.4:** Base seed data — 7 system roles, default warehouse, Aura Gadget & Aura Skin Care stores
- **M2.1:** Store management & policy engine — CRUD, slug routing, store-specific policies
- **M2.2:** Category hierarchy & dynamic attributes — parent-child tree, ingredients, specs
- **M2.3:** Product catalog & variant generator — SKU generation, image upload to Supabase Storage
- **M2.4:** Server-side pricing engine — BDT currency, coupons, tamper-proof validation
- **M3.1:** Warehouse stock balances — `quantity_on_hand`/`quantity_reserved`, zero-negative invariant
- **M3.2:** Atomic stock reservation engine — `SELECT FOR UPDATE` row locking, 15-minute TTL
- **M3.3:** Automatic reservation cleanup worker — 1-minute cron for expired reservations
- **M3.4:** Immutable stock movement ledger — append-only audit trail
- **M3.5:** Specialized tracking — batch/expiry for skincare, IMEI/serial for gadgets

### Tests

- M2.1: 20/20 stores tests passing
- M3: 18 inventory tests passing (all sub-modules)

---
