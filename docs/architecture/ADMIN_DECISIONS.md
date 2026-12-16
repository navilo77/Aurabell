# Aura Bell — Admin Decisions Log

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`

---

## 1. Approved Decisions (Incorporated into Design)

| # | Decision | Summary | Impacted Documents |
|---|----------|---------|-------------------|
| A | Separate Admin Pages | Store Admin (`/store-admin`) and Super Admin (`/super-admin`) remain separate; do not merge into one shared dashboard. | All admin documents |
| B | Super Admin Access | Super Admin can access **both** admin areas. Store Admin restricted to its authorized store. Super Admin actions in Store Admin retain Super Admin identity in audit logs. | Permission Matrix, Security Architecture |
| C | Shared Architecture | Both admin experiences share foundations (auth, permissions, API conventions, UI components, error handling, logging, audit infrastructure, backend services where appropriate) without forcing identical interfaces. | Architecture, Module Map, Security |
| D | Modular Feature Architecture | 14 planned modules with defined boundaries. Not all modules exist yet; targets for future phases. | Roadmap, Module Map |
| E | Future Feature Management | Design minimum architectural extension points only. No implementation, UI, database tables, or marketplace. Defer until relevant business feature approved. | Roadmap, Decisions |
| F | Phase 1 Execution Scope | Phase 1 strictly: **Architecture Design + Documentation only**. No application code implementation authorized. | All — no code changes authorized in Phase 1 |
| G | Super Admin Access Approved | Super Admin CAN access `/store-admin` per Decision B (Phase 1A correction). Current frontend P1 defect retained for Phase 2 resolution. | All admin documents |

---

## 2. Deferred Decisions (Pending User / Phase 2 Confirmation)

| # | Decision | Context | Options | Status |
|---|----------|---------|---------|--------|
| 1 | **Owner role semantics** | `owner` included in `STORE_ADMIN_ROLES` but excluded from backend `require_role()` calls on admin routes. Frontend allows access; backend blocks → inconsistent UX. | (a) Intentional restriction (backend excludes owner to enforce super_admin-only platform ops). (b) Remove owner from `STORE_ADMIN_ROLES` (frontend blocks). (c) Add owner to backend `require_role()` for select admin routes. | **Requires user confirmation** — both frontend and backend behavior verified. |
| 2 | **Store Admin vs Owner distinction** | Both `owner` and `store_manager` and `store_admin` are in same role array `STORE_ADMIN_ROLES`. Are they functionally different in admin UI? | (a) Keep as-is; roles differentiated by backend policy, not UI. (b) Separate role arrays per function. (c) Add role-specific UI controls. | **Requires user confirmation** — current implementation conflates roles. |
| 3 | **Multiple stores per user** | Can a user be assigned to multiple stores? Current model appears single-store. | (a) Single store only (current assumption). (b) Multi-store support added (store selector UI, scoped RLS). | **Requires Phase 2+ decision** — affects RLS design and UI. |
| 4 | **Super Admin store selector UI** | When Super Admin accesses `/store-admin`, should they see a store selector dropdown to switch store context? | (a) Yes, persistent store selector in layout. (b) No, Super Admin always uses `/super-admin` for cross-store ops. (c) Optional selector based on context. | **Requires user confirmation** — affects Phase 3 UI design. |
| 5 | **Revenue definition for analytics** | `Revenue =` what? `delivered` orders only? `paid` orders? Does refunds subtract? | (a) Revenue = gross sales (all paid orders). (b) Revenue = net after refunds. (c) Revenue = delivered gross only. | **Requires business definition** — Phase 9 design. |
| 6 | **Profit calculation cost data** | Does `products` table have `cost_price` for profit = revenue - cost? | (a) Yes, add `cost_price` column. (b) No, report revenue only. (c) Partial (some products have cost). | **Requires schema verification** — Phase 9 design. |
| 7 | **React Query vs useEffect + apiFetch** | Should admin pages adopt React Query/SWR for data fetching, caching, revalidation? | (a) Adopt React Query now (refactor). (b) Stay with current `useEffect` + `apiFetch`. (c) Adopt incrementally per module. | **Requires architectural decision** — Phase 2 design. |
| 8 | **Rate limiting on admin endpoints** | Should admin APIs have per-actor rate limiting (Redis-backed)? | (a) Yes, add now (security best practice). (b) Add later when load observed. (c) No, not needed. | **Requires ops decision** — Phase 2 design. |

---

## 3. Open Questions (Research Needed)

| # | Question | What Must Be Investigated | Source |
|---|----------|--------------------------|--------|
| 1 | **RLS status of 55 tables** | Run `SELECT relrowsecurity FROM pg_class WHERE relname = 'table_name'` against live database. | Phase 0 audit: 24 migrations, 55 tables, RLS only verified on 3 tables (`conversations`, `conversation_members`, `messages`). |
| 2 | **`user_community_profiles` RLS fix** | Add `ALTER TABLE ENABLE ROW LEVEL SECURITY` + policy. Requires SQL execution against Supabase project. | Phase 0: confirmed gap, Priority P2, Security Finding S1. |
| 3 | **`profiles` RLS** | Verify enablement; design policy (`user_id = auth.uid()` + role check). | Phase 0: no explicit RLS; risk Medium. |
| 4 | **`payments` RLS** | Verify enablement; design policy (Super Admin read only; service role write). | Phase 0: sensitive data; Priority unknown. |
| 5 | **`audit_logs` RLS** | Verify enablement; design policy (Super Admin read only; service role insert). | Phase 0: critical sensitivity. |
| 6 | **Store Admin owner visibility** | Does `owner` role have different admin UI than `store_admin` / `store_manager`? | Phase 0: both in same `STORE_ADMIN_ROLES` array; conflict verified. |
| 7 | **Super Admin cross-access UI design** | Access to `/store-admin` is approved (Decision B). Only the store selector UI (if any) still needs design. | Phase 0: access approved per Decision B; P1 defect status retained for Phase 2 resolution. |
| 8 | **Password reset frontend assertions** | Add Vitest assertions for actual submission flow (not just render). | Phase 0: render-only test gap, Priority P2. |
| 9 | **`cost_price` column on products** | Check if `products` table has cost tracking for profit calculation. | Phase 0: analytics design question. |
| 10 | **Rate limiting necessity** | Load test admin endpoints; determine if Redis rate limiting needed. | Phase 0: P3 concern, ops decision. |

---

## 4. Decision Timeline

| Phase | Decisions Required | When |
|-------|-------------------|------|
| 1 | All Phase 1 design decisions | Completed before documentation |
| 2 | RLS policy implementation, Super Admin cross-access, Owner role resolution | After Phase 1 report approved |
| 3 | Missing pages scope, pagination, store selector UI | After Phase 2 approved |
| 4–12 | Feature-specific decisions | As each phase initiates |
| Final | Release readiness, testing gates | Before production |

---

## 5. Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_ARCHITECTURE.md` | High-level architecture, diagrams |
| `ADMIN_MODULE_MAP.md` | Module inventory |
| `ADMIN_PERMISSION_MATRIX.md` | Role-permission mapping |
| `ADMIN_SECURITY_ARCHITECTURE.md` | Auth, RLS, multi-tenant design |
| `ADMIN_DATABASE_DESIGN.md` | Entity ownership, RLS gaps |
| `ADMIN_IMPLEMENTATION_ROADMAP.md` | Phase sequencing |

---