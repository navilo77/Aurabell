# Aura Bell — Admin Implementation Roadmap

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`

---

## 1. Approved Phase Sequence (Baseline)

| Phase | Title | Status |
|-------|-------|--------|
| 0 | Architecture Gap Analysis and Verification | ✅ Complete |
| 1 | Admin Architecture Design | 🟡 Current |
| 2 | Admin Foundation & Security | ⏳ Pending |
| 3 | Missing Admin Pages and Navigation Improvements | ⏳ Pending |
| 4 | Advanced Order Management | ⏳ Pending |
| 5 | Inventory & Stock Management | ⏳ Pending |
| 6 | Customer Management | ⏳ Pending |
| 7 | Coupon & Discounts | ⏳ Pending |
| 8 | Notification Center | ⏳ Pending |
| 9 | Analytics & Reports | ⏳ Pending |
| 10 | Global Search | ⏳ Pending |
| 11 | Store Subscription Management | ⏳ Pending |
| 12 | Support Ticket System | ⏳ Pending |
| Final | Enterprise Testing & Release | ⏳ Pending |

---

## 2. Phase 1: Admin Architecture Design (Current)

### Objectives
- Produce 7 design documents (this phase).
- No code changes.

### Deliverables
1. `ADMIN_ARCHITECTURE.md` — High-level architecture, diagrams, boundaries.
2. `ADMIN_MODULE_MAP.md` — Module inventory, responsibilities, dependencies.
3. `ADMIN_PERMISSION_MATRIX.md` — Role-permission mapping, store/global scope, Super Admin cross-access.
4. `ADMIN_SECURITY_ARCHITECTURE.md` — Auth, RLS, multi-tenant, audit design, known gaps.
5. `ADMIN_DATABASE_DESIGN.md` — Entity ownership, RLS status, indexing, transaction requirements.
6. `ADMIN_IMPLEMENTATION_ROADMAP.md` — This document; phased plan with dependencies.
7. `ADMIN_DECISIONS.md` — Approved, deferred, and open decisions.

### Completion Criteria
- All 7 documents created in `docs/architecture/`.
- No existing files modified.
- No database/Docker/config changes.
- Git baseline unchanged (only 7 new untracked files).

### Risks
- None (design-only phase).

---

## 3. Phase 2: Admin Foundation & Security

### Dependencies
- Phase 1 design documents approved.
- User decisions on unresolved items (see `ADMIN_DECISIONS.md`).

### Objectives
- Fix Phase 0 security defects.
- Establish shared admin infrastructure.
- Harden authentication/authorization.

### Deliverables
| ID | Task | Priority | Dependencies |
|----|------|----------|--------------|
| 2.1 | Fix RoleGuard unauthorized blank-page defect (`authorized===false` → redirect + error) | P1 | RoleGuard design finalized |
| 2.2 | Add `super_admin` to `STORE_ADMIN_ROLES` OR design explicit cross-access component | P1 | Implementation strategy needed (access already approved per Decision B) |
| 2.3 | Add RLS enablement for `user_community_profiles` + policies | P2 | Migration reviewed |
| 2.4 | Verify and add RLS enablement for `profiles`, `audit_logs`, `payments`, `stores`, `products`, `orders`, `inventory_balances`, `inventory_reservations` tables | P2 | RLS audit complete |
| 2.5 | Implement shared `AdminLayout` base component (configurable nav) | P2 | UI component design |
| 2.6 | Add React Query / SWR for data fetching (replace `useEffect` + `apiFetch`) | P3 | Architecture decision on data fetching |
| 2.7 | Centralized audit logging service + middleware integration | P3 | Audit log schema approved |
| 2.8 | Add loading indicator to RoleGuard (`authorized===null`) | P1 | RoleGuard fix |
| 2.9 | Standardize error handling (global error codes, user messages) | P2 | ErrorState design |
| 2.10 | Rate limiting middleware (Redis-backed) for admin endpoints | P3 | Redis available |

### Testing Gates
- RoleGuard tests: unauthenticated redirect, unauthorized message, loading state, Super Admin cross-access.
- RLS policy tests: each table read/write with correct/incorrect roles.
- Audit log completeness test: every mutation produces audit entry.

### Completion Criteria
- All P1 defects resolved.
- RLS enabled on all 54 tables (verified via query).
- Shared admin infrastructure components available.
- Audit logging active for admin mutations.

### Risks
- Super Admin cross-access decision may require UX iteration.
- RLS policy conflicts may require iterative tuning.

---

## 4. Phase 3: Missing Admin Pages and Navigation Improvements

### Dependencies
- Phase 2 complete (shared layout, RoleGuard fixed, React Query adopted).

### Objectives
- Implement all missing pages identified in Phase 0.
- Unify navigation patterns.
- Fix broken links.

### Deliverables
| ID | Task | Priority | Source Finding |
|----|------|----------|----------------|
| 3.1 | Create `/store-admin/orders/[id]/page.tsx` — order detail page | P2 | Phase 0 Finding D |
| 3.2 | Create `/super-admin/stores/[id]/page.tsx` — store view page | P2 | Phase 0 Finding E |
| 3.3 | Fix broken "View" links in order list (`/store-admin/orders/[id]`) | P2 | Phase 0 Finding F |
| 3.4 | Fix broken "View" links in store list (`/super-admin/stores/[id]`) | P2 | Phase 0 Finding F |
| 3.5 | Add Super Admin catalog pagination (use `format=v2` params) | P2 | Phase 0 Finding I |
| 3.6 | Unify Store Admin and Super Admin navigation components | P3 | Phase 2 shared layout |
| 3.7 | Add store selector for Super Admin in Store Admin context | P2 | Super Admin cross-access decision |
| 3.8 | Add empty/error states to all pages (consistent UI) | P3 | Phase 2 shared components |

### Testing Gates
- Order detail page loads, shows items, timeline, customer info, status history.
- Store view page loads, shows store details, floor, products link.
- All "View" buttons navigate to correct detail pages.
- Super Admin catalog paginates correctly (backend `page`, `per_page` params used).
- Navigation consistency: same patterns, no duplicate logic.

### Completion Criteria
- All missing pages implemented.
- Zero broken links in admin navigation.
- Super Admin catalog paginated.
- Navigation components shared.

### Risks
- Order detail page may need additional backend data (payment details, shipment events).
- Super Admin store selector UX may need iteration.

---

## 5. Phase 4: Advanced Order Management

### Dependencies
- Phase 3 complete (order detail page exists).
- React Query + audit logging in place.

### Objectives
- Complete order lifecycle management.
- Refunds, returns, bulk operations.
- Timeline enhancement.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 4.1 | Order detail page: items, customer info, payment status, shipment tracking | P2 |
| 4.2 | Refund workflow: initiate, track, complete with payment gateway | P3 |
| 4.3 | Return workflow integration (existing `return_requests` tables) | P3 |
| 4.4 | Bulk status updates (select multiple orders) | P3 |
| 4.5 | Order export (CSV/PDF) | P3 |
| 4.6 | Order search/filter (date range, status, customer, amount) | P2 |
| 4.7 | Automated status transitions (e.g., shipped → delivered after N days) | P3 |
| 4.8 | Order notes / internal comments | P3 |

### Testing Gates
- Refund flow end-to-end (test gateway sandbox).
- Return flow creates `return_requests` + audit log.
- Bulk operations respect store scoping.
- Export includes only store-scoped data.

### Completion Criteria
- Full order lifecycle manageable in UI.
- Refund/return workflows functional.
- Audit log covers all order mutations.

### Risks
- Payment gateway integration complexity.
- Refund reconciliation logic.

---

## 6. Phase 5: Inventory & Stock Management

### Dependencies
- Phase 2 complete (RLS, audit, shared components).
- Phase 4 complete (order status transitions trigger inventory changes).

### Objectives
- Build admin UI for inventory.
- Implement stock reservation/overselling prevention.
- Stock movement history.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 5.1 | Inventory list page (`/store-admin/inventory`) with pagination, filters | P2 |
| 5.2 | Stock adjustment UI (manual adjustment with reason + audit) | P2 |
| 5.3 | Stock movement history page | P2 |
| 5.4 | Low stock alerts (threshold config per product) | P3 |
| 5.5 | Atomic stock reservation (order created → reserve; cancelled → release) | P2 |
| 5.6 | Overselling prevention (check `available = stock - reserved ≥ requested`) | P2 |
| 5.7 | Product batch/serial tracking UI (if used) | P3 |
| 5.8 | Inventory export | P3 |

### Testing Gates
- Concurrent order placement does not oversell (load test).
- Stock movement audit log complete.
- Low stock alerts trigger correctly.

### Completion Criteria
- Inventory fully manageable in admin.
- Overselling prevented at DB level.
- Stock movements auditable.

### Risks
- Atomic updates require `SELECT ... FOR UPDATE` or optimistic locking; performance under load.
- Reservation expiry logic (when order cancelled/expired).

---

## 7. Phase 6: Customer Management

### Dependencies
- Phase 2 complete (RLS on `profiles`).
- Phase 4 complete (order history links).

### Objectives
- Customer list with store-scoped visibility.
- Customer detail with order history.
- GDPR export.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 6.1 | Customer list page (`/store-admin/customers`) | P3 |
| 6.2 | Customer detail page (profile, addresses, order history, tickets) | P3 |
| 6.3 | Store-scoped visibility (only customers who ordered from store) | P2 |
| 6.4 | GDPR data export (profile + orders + addresses) | P3 |
| 6.5 | Customer communication (link to notification center) | P3 |

### Testing Gates
- Store Admin cannot see other stores' customers.
- Super Admin sees all customers.
- GDPR export includes all personal data.

### Risks
- Privacy/compliance requirements may evolve.

---

## 8. Phase 7: Coupon & Discounts

### Dependencies
- Phase 2 complete (RLS, audit).
- Phase 4 complete (order total calculations).

### Objectives
- Coupon CRUD.
- Usage limits with concurrency safety.
- Store/product restrictions.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 7.1 | Coupon management pages (list/create/edit) | P3 |
| 7.2 | Coupon types: percent, fixed, free shipping | P3 |
| 7.3 | Usage limits (atomic counter with `UPDATE ... RETURNING`) | P2 |
| 7.4 | Expiry validation (date ranges, active/inactive) | P2 |
| 7.5 | Store/product/category restrictions | P3 |
| 7.6 | Coupon redemption reporting | P3 |

### Testing Gates
- Concurrent coupon redemption respects limits (load test).
- Expired coupons rejected.
- Store-scoped coupons only usable at assigned store.

### Risks
- Race condition on usage limit — requires DB-level atomic update.

---

## 9. Phase 8: Notification Center

### Dependencies
- Phase 2 complete (audit, React Query).
- Phase 4 complete (order events trigger notifications).

### Objectives
- Notification templates.
- Delivery channels (email, SMS, push).
- Queue with retry.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 8.1 | Notification template management | P3 |
| 8.2 | Notification queue + delivery service | P3 |
| 8.3 | Email channel (Supabase/SendGrid) | P3 |
| 8.4 | SMS channel (Twilio) | P3 |
| 8.5 | In-app notification center UI | P3 |
| 8.6 | Retry logic + dead letter queue | P3 |

### Risks
- Async delivery complexity.
- Provider rate limits.

---

## 10. Phase 9: Analytics & Reports

### Dependencies
- Phase 2 complete (audit, RLS).
- Phase 4 complete (order data).
- Phase 5 complete (inventory data).

### Objectives
- Revenue reports.
- Product performance.
- Customer behavior.
- Export.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 9.1 | Revenue dashboard (daily/weekly/monthly) | P3 |
| 9.2 | Product performance report (sales, stock, margin) | P3 |
| 9.3 | Customer behavior (repeat rate, LTV, churn) | P3 |
| 9.4 | Refund/return rate analysis | P3 |
| 9.5 | Discount impact analysis | P3 |
| 9.6 | Export all reports (CSV/PDF) | P3 |

### Design Decisions Required
- Revenue definition: `delivered` orders only? Or `paid`?
- Profit calculation: requires `cost_price` on products (verify exists).

---

## 11. Phase 10: Global Search

### Dependencies
- Phase 6, 4, 5 complete (search targets exist).
- PostgreSQL full-text search indexes created.

### Objectives
- Single search input across orders, products, customers, stores.
- Results filtered by role scope.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 10.1 | Global search API endpoint | P3 |
| 10.2 | Search UI in admin header | P3 |
| 10.3 | PostgreSQL `tsvector` + GIN indexes on target tables | P3 |
| 10.4 | Store-scoped results for Store Admin | P2 |
| 10.5 | Result ranking (recent first, exact matches first) | P3 |

---

## 12. Phase 11: Store Subscription Management

### Dependencies
- Phase 2 complete (RLS, audit, webhook security).
- Payment webhook infrastructure.

### Objectives
- Subscription plans.
- Billing, renewals, suspension.
- Webhook idempotency.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 11.1 | Subscription plan CRUD (Super Admin) | P3 |
| 11.2 | Store subscription lifecycle (trial → active → past_due → suspended) | P3 |
| 11.3 | Payment webhook handling (verified signature + idempotency) | P2 |
| 11.4 | Renewal automation with retry | P3 |
| 11.5 | Grace period before suspension + owner notification | P3 |
| 11.6 | Subscription reporting | P3 |

### Risks
- Payment provider changes.
- Webhook security critical.

---

## 13. Phase 12: Support Ticket System

### Dependencies
- Phase 6 complete (customer data).
- Phase 8 complete (notification delivery).

### Objectives
- Ticket CRUD.
- Internal notes.
- Attachments.
- Assignment.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| 12.1 | Ticket list/create pages (Super Admin + Store Admin) | P3 |
| 12.2 | Ticket detail with messages, internal notes, attachments | P3 |
| 12.3 | Assignment workflow (Super Admin → Store Admin) | P3 |
| 12.4 | SLA tracking (response time, resolution time) | P3 |
| 12.5 | Attachment validation (type, size) | P3 |

---

## 14. Final Phase: Enterprise Testing & Release

### Objectives
- End-to-end test suite.
- Security penetration test.
- Performance benchmark.
- Documentation handoff.
- Release.

### Deliverables
| ID | Task | Priority |
|----|------|----------|
| F1 | E2E test coverage (Playwright) for all admin flows | P2 |
| F2 | Multi-tenant isolation tests (Store Admin cannot access other store data) | P1 |
| F3 | Concurrency tests (inventory, coupons, payments) | P2 |
| F4 | Security audit (RLS, auth, authorization) | P1 |
| F5 | Performance benchmarks (page load, API latency) | P2 |
| F6 | Accessibility audit (WCAG 2.1 AA) | P3 |
| F7 | Release documentation + runbooks | P2 |

---

## 15. Phase Dependency Graph

```mermaid
flowchart TB
    P0[Phase 0: Verification] --> P1[Phase 1: Design]
    P1 --> P2[Phase 2: Foundation & Security]
    P2 --> P3[Phase 3: Missing Pages & Nav]
    P2 --> P4[Phase 4: Advanced Orders]
    P3 --> P4
    P2 --> P5[Phase 5: Inventory]
    P4 --> P5
    P2 --> P6[Phase 6: Customers]
    P3 --> P6
    P4 --> P6
    P2 --> P7[Phase 7: Coupons]
    P4 --> P7
    P2 --> P8[Phase 8: Notifications]
    P4 --> P8
    P4 --> P9[Phase 9: Analytics]
    P5 --> P9
    P6 --> P9
    P7 --> P9
    P2 --> P10[Phase 10: Global Search]
    P4 --> P10
    P5 --> P10
    P6 --> P10
    P2 --> P11[Phase 11: Subscriptions]
    P4 --> P11
    P8 --> P11
    P2 --> P12[Phase 12: Support]
    P6 --> P12
    P8 --> P12
    P2 --> PF[Final: Enterprise Testing]
    P4 --> PF
    P5 --> PF
    P6 --> PF
    P7 --> PF
    P8 --> PF
    P9 --> PF
    P10 --> PF
    P11 --> PF
    P12 --> PF
```

---

## 16. Critical Path

**Shortest path to production-ready Store Admin:**
`P0 → P1 → P2 (2.1, 2.2, 2.3, 2.5, 2.8) → P3 (3.1, 3.3, 3.5) → P4 (4.1) → P5 (5.1, 5.2, 5.5, 5.6) → PF`

**Super Admin path:**
`P0 → P1 → P2 → P3 (3.2, 3.4, 3.6) → P9 → P11 → PF`

---

## 17. Rollback Considerations

| Phase | Rollback Trigger | Rollback Action |
|-------|------------------|-----------------|
| 2 | RLS policies break app access | Drop new policies; restore from migration backup. |
| 3 | New pages cause routing conflicts | Remove new page routes; restore layout. |
| 4 | Refund logic corrupts payment state | Disable refund UI; revert order status logic. |
| 5 | Inventory atomic updates cause deadlocks | Revert to optimistic locking; add timeout. |
| 7 | Coupon race condition in production | Disable coupon UI; add DB constraint. |
| 11 | Webhook handling loses payments | Revert webhook handler; manual reconciliation. |

---

## 18. Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_ARCHITECTURE.md` | High-level architecture, diagrams |
| `ADMIN_MODULE_MAP.md` | Module inventory |
| `ADMIN_PERMISSION_MATRIX.md` | Role-permission mapping |
| `ADMIN_SECURITY_ARCHITECTURE.md` | Security design |
| `ADMIN_DATABASE_DESIGN.md` | Entity ownership, RLS |
| `ADMIN_DECISIONS.md` | Decision log |

---