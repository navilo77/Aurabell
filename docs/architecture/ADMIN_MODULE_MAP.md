# Aura Bell — Admin Module Map

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`

---

## 1. Purpose

This document inventories all planned Admin modules, defines their boundaries, responsibilities, dependencies, and identifies shared infrastructure to prevent duplicated business logic.

---

## 2. Module Inventory Overview

| # | Module | Status | Store Admin | Super Admin |
|---|--------|--------|-------------|-------------|
| A | Dashboard | **Partial** (basic stats exist) | ✓ | ✓ |
| B | Product Management | **Existing** (list/create/edit) | ✓ | ✓ (catalog) |
| C | Advanced Order Management | **Partial** (list + status update; no detail page) | ✓ | — |
| D | Inventory & Stock Management | **Backend exists; no admin UI** | ✓ | ✓ |
| E | Customer Management | **Not implemented** | ✓ | ✓ |
| F | Coupon & Discounts | **Not implemented** | ✓ | ✓ |
| G | Notification Center | **Not implemented** | ✓ | ✓ |
| H | Analytics & Reports | **Not implemented** (basic dashboard stats only) | ✓ | ✓ |
| I | Global Search | **Not implemented** | ✓ | ✓ |
| J | Store Management | **Existing** (list/create/edit; missing view) | — | ✓ |
| K | Store Subscription Management | **Not implemented** | — | ✓ |
| L | Support Ticket System | **Not implemented** | ✓ | ✓ |
| M | Audit Logs & Security | **Not implemented** | — | ✓ |
| N | Admin Settings | **Partial** (store settings existing) | ✓ | ✓ |

**Legend**: Existing = verified in Phase 0. Partial = some functionality exists but module incomplete. Not implemented = no code found.

---

## 3. Module Definitions

### A. Dashboard

**Purpose**: Overview of key metrics and quick actions, scoped by role and store context.

| Aspect | Detail |
|--------|--------|
| **Frontend** | `app/(admin)/store-admin/page.tsx` — StatCards for products, orders, revenue. `app/(admin)/super-admin/page.tsx` — platform-wide stats. |
| **Backend Router** | `GET /admin/dashboard` (existing) |
| **Service** | Stats aggregation service (read-only queries) |
| **Database** | Aggregates from `products`, `orders`, `payments`, `stores`, `profiles` |
| **Permissions** | `dashboard:view` (store-scoped or global) |
| **Dependencies** | Orders, Products, Payments modules |
| **Events** | None |
| **Audit** | Not required (read-only) |
| **Testing** | Component render tests, API response shape tests |

**Target Enhancements**:
- Revenue trend chart (requires analytics)
- Recent orders widget
- Low-stock alerts (requires inventory)
- Store selector for Super Admin

---

### B. Product Management

**Purpose**: CRUD for store products with images, pricing, categories, status.

| Aspect | Detail |
|--------|--------|
| **Frontend** | `store-admin/products/page.tsx` (list + pagination), `new/page.tsx`, `[id]/edit/page.tsx`. `super-admin/catalog/page.tsx` (global view). |
| **Backend Router** | `GET/POST /admin/products`, `PUT /admin/products/{id}`, `GET /products/{id}` (public). |
| **Service** | `ProductService` — validates store ownership, slug uniqueness, category refs. |
| **Database** | `products`, `product_images`, `categories`, `product_categories` |
| **Permissions** | `products:view`, `products:create`, `products:update`, `products:delete` (store-scoped); Super Admin global. |
| **Dependencies** | Categories, Inventory (stock linked), Stores |
| **Events** | Product created/updated/deleted → audit log |
| **Audit** | Required for all mutations (actor, store_id, product_id, before/after) |
| **Testing** | CRUD API tests, store-scoping tests (store A cannot modify store B products), pagination tests |

**Known Gap**: Super Admin catalog lacks pagination (`super-admin/catalog/page.tsx:19-31` fetches all).

---

### C. Advanced Order Management

**Purpose**: View, track, and manage order lifecycle with detail, timeline, and status transitions.

| Aspect | Detail |
|--------|--------|
| **Frontend** | `store-admin/orders/page.tsx` (list, paginated, status filter, status update). **MISSING**: `orders/[id]/page.tsx` detail page. |
| **Backend Router** | `GET /admin/orders` (v2 pagination), `PATCH /admin/orders/{id}/status`, `GET /orders/{id}`, `GET /orders/{id}/timeline` (existing). |
| **Service** | `OrderService` — status transition validation, timeline generation. |
| **Database** | `orders`, `order_items`, `order_status_history`, `payments` |
| **Permissions** | `orders:view`, `orders:update_status` (store-scoped) |
| **Dependencies** | Products, Payments, Customers |
| **Events** | Status change → customer notification, audit log |
| **Audit** | Status transitions logged (actor, old_status, new_status, reason) |
| **Testing** | Transition validation tests, store-scoping, pagination, timeline consistency |

**Known Gap**: Order list links to `/store-admin/orders/${order.id}` (line 180) but detail page does not exist.

**Target Enhancements**:
- Order detail page with items, timeline, customer info, payment status
- Refund/return workflow
- Bulk status updates
- Export orders

---

### D. Inventory & Stock Management

**Purpose**: Track stock levels, reservations, movements, and low-stock alerts.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented** (no admin UI). |
| **Backend Router** | `inventory/router.py` exists (inspect for endpoints) |
| **Service** | `InventoryService` — atomic updates, reservation logic |
| **Database** | `warehouses`, `inventory_balances`, `stock_movements`, `inventory_reservations`, `product_batches`, `product_serials` |
| **Permissions** | `inventory:view`, `inventory:update` (store-scoped) |
| **Dependencies** | Products, Orders (reservations) |
| **Events** | Low stock alert, stock movement recorded |
| **Audit** | Stock changes logged (actor, product_id, delta, reason) |
| **Testing** | Atomicity tests (concurrent updates), overselling prevention, reservation release |

**Design Considerations**:
- **Atomic stock updates**: Use `SELECT ... FOR UPDATE` or optimistic locking with version column.
- **Stock reservation**: Reserve on order creation; release on cancellation/expiry.
- **Overselling prevention**: Check available = stock - reserved ≥ requested quantity.
- **Stock movement history**: Append-only log for audit trail.

---

### E. Customer Management

**Purpose**: View and manage customers, order history, and support interactions.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | `users/router.py` (inspect; may serve customer data). |
| **Service** | `CustomerService` — profile lookup, order history aggregation. |
| **Database** | `profiles`, `orders`, `addresses` |
| **Permissions** | `customers:view` (store-scoped: customers who ordered from store) |
| **Dependencies** | Orders, Auth |
| **Events** | None (read-heavy) |
| **Audit** | View access logged (privacy requirement) |
| **Testing** | Store-scoping (customer visible only if ordered from store), GDPR data export |

**Design Considerations**:
- Customers are platform-wide (`profiles`), but Store Admin sees only customers who ordered from their store.
- Super Admin sees all customers.
- Sensitive data (email, phone) redacted in logs.

---

### F. Coupon & Discounts

**Purpose**: Create and manage coupon codes, usage limits, and eligibility rules.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | Not implemented (tables `promotions`/`promotion_redemptions` exist; no dedicated coupon router found) |
| **Service** | `CouponService` — validation, redemption, expiry. |
| **Database** | Existing tables: `promotions`, `promotion_products`, `promotion_stores`, `promotion_redemptions` |
| **Permissions** | `coupons:view`, `coupons:create`, `coupons:update`, `coupons:delete` (store-scoped) |
| **Dependencies** | Products, Orders |
| **Events** | Coupon redeemed → audit log |
| **Audit** | Coupon CRUD + redemption logged |
| **Testing** | Concurrent redemption (usage limit race), expiry validation, store/product restriction tests |

**Design Considerations**:
- **Usage limits**: Atomic increment with `UPDATE ... WHERE usage_count < max_uses RETURNING ...`.
- **Concurrent redemption**: Database-level constraint or row lock.
- **Expiry validation**: Check `valid_from`, `valid_until`, `is_active` at redemption time.
- **Store/product restrictions**: Junction tables for scoping.

---

### G. Notification Center

**Purpose**: Send and manage notifications to customers, stores, or admins.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | **Not implemented**. |
| **Service** | `NotificationService` — queue, retry, channel routing (email, SMS, push). |
| **Database** | Existing tables: `notifications`, `notification_templates` (from migration 007) |
| **Permissions** | `notifications:view`, `notifications:send` (scoped) |
| **Dependencies** | Orders, Customers, Stores |
| **Events** | Notification queued → delivery → audit |
| **Audit** | Send actions logged |
| **Testing** | Template rendering, retry logic, delivery status |

**Design Considerations**:
- Async delivery via queue (Redis/Celery).
- Idempotency keys to prevent duplicate sends.
- Delivery status tracking (pending, sent, failed, bounced).

---

### H. Analytics & Reports

**Purpose**: Revenue, orders, product performance, customer behavior reports.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented** (dashboard has basic stat cards only). |
| **Backend Router** | **Not implemented** (dashboard endpoint exists for stats). |
| **Service** | `AnalyticsService` — aggregation queries, caching. |
| **Database** | Reads from `orders`, `payments`, `products`, `profiles`; may need materialized views. |
| **Permissions** | `analytics:view` (store-scoped or global) |
| **Dependencies** | Orders, Payments, Products, Customers |
| **Events** | None (read-heavy) |
| **Audit** | Export actions logged |
| **Testing** | Aggregation correctness, refund handling, timezone handling |

**Design Considerations**:
- **Revenue calculation**: Only count `delivered` orders? Or `paid` status? Needs business definition.
- **Refund handling**: Deduct refunds from revenue.
- **Discount handling**: Revenue = net after discounts.
- **Cost data availability**: Profit calculation requires cost data in `products` (verify existence).
- **Accurate profit limitations**: If cost not tracked, report revenue only.

---

### I. Global Search

**Purpose**: Search across orders, products, customers, stores from single input.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | **Not implemented**. |
| **Service** | `SearchService` — query routing, ranking. |
| **Database** | PostgreSQL full-text search or LIKE queries; may need indexes. |
| **Permissions** | `search:global` (results filtered by role scope) |
| **Dependencies** | All modules (search targets) |
| **Events** | None |
| **Audit** | Not required (read-only) |
| **Testing** | Result relevance, store-scoping (Store Admin sees only store results) |

**Design Considerations**:
- Store Admin search scoped to own store.
- Super Admin search across all stores.
- Use PostgreSQL `tsvector` + GIN indexes for performance.

---

### J. Store Management

**Purpose**: Create and manage stores, assign floors, link owner accounts.

| Aspect | Detail |
|--------|--------|
| **Frontend** | `super-admin/stores/page.tsx` (list), `new/page.tsx`, `[id]/edit/page.tsx`. **MISSING**: `[id]/page.tsx` view page. |
| **Backend Router** | `GET /stores`, `GET /stores/{id}`, `POST /stores`, `PUT /stores/{id}` |
| **Service** | `StoreService` — slug uniqueness, floor assignment, status management. |
| **Database** | `stores`, `floors`, `profiles` (owner link) |
| **Permissions** | `stores:view`, `stores:create`, `stores:update` (Super Admin only) |
| **Dependencies** | Floors, Auth (owner assignment) |
| **Events** | Store created/updated → audit log |
| **Audit** | CRUD logged |
| **Testing** | Slug uniqueness, floor FK validation, owner role assignment |

**Known Gap**: Store list "View" link (`super-admin/stores/page.tsx:72-77`) points to missing `/super-admin/stores/[id]` page.

---

### K. Store Subscription Management

**Purpose**: Track store plans, billing, renewals, and suspension on non-payment.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | **Not implemented**. |
| **Service** | `SubscriptionService` — lifecycle, webhook handling. |
| **Database** | **New entities required**: `subscription_plans`, `store_subscriptions`, `subscription_invoices` |
| **Permissions** | `subscriptions:view`, `subscriptions:manage` (Super Admin only) |
| **Dependencies** | Stores, Payments |
| **Events** | Payment webhook → subscription update → audit |
| **Audit** | All lifecycle changes logged |
| **Testing** | Webhook idempotency, renewal, expiry, suspension safety |

**Design Considerations**:
- **Verified payment webhooks**: Signature verification required.
- **Idempotency**: Webhook event ID deduplication.
- **Lifecycle**: trial → active → past_due → suspended → cancelled.
- **Renewal**: Automated billing with retry on failure.
- **Safe store suspension**: Grace period before suspension; notify owner.

---

### L. Support Ticket System

**Purpose**: Customer support tickets with internal notes, attachments, assignment.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | **Not implemented**. |
| **Service** | `TicketService` — assignment, status, attachment handling. |
| **Database** | Existing tables: `support_tickets`, `support_messages` |
| **Permissions** | `tickets:view`, `tickets:reply`, `tickets:assign` (store-scoped or global) |
| **Dependencies** | Customers, Stores, Notifications |
| **Events** | Ticket created/replied → notification, audit |
| **Audit** | All actions logged |
| **Testing** | Access boundaries, attachment validation, internal note visibility |

**Design Considerations**:
- **Ticket ownership**: Store Admin sees own store tickets; Super Admin sees all.
- **Attachments**: File type/size validation; secure storage.
- **Internal notes**: Not visible to customers.
- **Access boundaries**: Verify ticket belongs to requestor's store.

---

### M. Audit Logs & Security

**Purpose**: Record and query all administrative actions for compliance.

| Aspect | Detail |
|--------|--------|
| **Frontend** | **Not implemented**. |
| **Backend Router** | **Not implemented** (audit context exists in auth). |
| **Service** | `AuditService` — append-only log writer, query interface. |
| **Database** | Existing table: `audit_logs` (from migration 007) |
| **Permissions** | `audit:view` (Super Admin only) |
| **Dependencies** | All mutation modules |
| **Events** | Every mutation → audit entry |
| **Audit** | Self-referential (audit access logged) |
| **Testing** | Log completeness, immutability, retention |

**Design Considerations**:
- **Schema**: `id`, `timestamp`, `actor_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `store_id`, `before_state`, `after_state`, `ip_address`, `user_agent`.
- **Immutability**: Append-only; no updates/deletes (or soft-delete by Super Admin with reason).
- **Retention**: Define retention period (e.g., 2 years).
- **Super Admin in Store Admin**: When Super Admin acts in Store Admin context, `actor_role` recorded as `super_admin`.

---

### N. Admin Settings

**Purpose**: Platform configuration, store settings, system preferences.

| Aspect | Detail |
|--------|--------|
| **Frontend** | `store-admin/settings/page.tsx` (store settings existing). Super Admin settings **not implemented**. |
| **Backend Router** | `PUT /stores/{id}` (existing). System settings **not implemented**. |
| **Service** | `SettingsService` — config validation, persistence. |
| **Database** | `stores` (existing); **new entity**: `platform_settings` |
| **Permissions** | `settings:view`, `settings:update` (store-scoped or global) |
| **Dependencies** | Stores |
| **Events** | Settings changed → audit log |
| **Audit** | All changes logged |
| **Testing** | Validation, store-scoping |

---

## 4. Shared Infrastructure

| Infrastructure | Consumers | Design |
|----------------|-----------|--------|
| **AuthService** | All modules | JWT validation, session management |
| **AuditService** | All mutation modules | Centralized audit logging |
| **NotificationService** | Orders, Support, Subscriptions | Async notification delivery |
| **StoreContext** | Store Admin modules | Store scoping |
| **apiFetch** | All frontend modules | HTTP client with error normalization |
| **RoleGuard** | All admin layouts | Route protection |
| **UI Components** | All modules | Loading, Error, Empty states |

---

## 5. Module Dependency Graph

```mermaid
flowchart LR
    Auth[Auth Module]
    Stores[Stores Module]
    Products[Products Module]
    Orders[Orders Module]
    Inventory[Inventory Module]
    Customers[Customers Module]
    Coupons[Coupons Module]
    Notifications[Notifications Module]
    Analytics[Analytics Module]
    Search[Search Module]
    Subscriptions[Subscriptions Module]
    Support[Support Module]
    Audit[Audit Module]
    Settings[Settings Module]
    
    Auth --> Stores
    Auth --> Customers
    Stores --> Products
    Stores --> Orders
    Stores --> Subscriptions
    Products --> Inventory
    Products --> Orders
    Inventory --> Orders
    Customers --> Orders
    Coupons --> Orders
    Orders --> Notifications
    Orders --> Analytics
    Orders --> Support
    Subscriptions --> Notifications
    Support --> Notifications
    Search -.-> Products
    Search -.-> Orders
    Search -.-> Customers
    Search -.-> Stores
    Audit -.->|logs| Products
    Audit -.->|logs| Orders
    Audit -.->|logs| Stores
    Audit -.->|logs| Settings
    Settings --> Stores
```

---

## 6. Extension Points (Future Feature Management)

| Extension Point | Purpose | When Introduced |
|-----------------|---------|-----------------|
| `FeatureRegistry` service | Enable/disable features per store/plan | When subscriptions need plan gating |
| `ModulePermission` abstraction | Module-level toggles | When feature management is approved |
| `IntegrationPlugin` interface | Third-party integrations (payment, email) | When multiple providers needed |
| `FeatureFlagCheck` middleware | Central feature gating | Before hard-coded checks spread |

See `ADMIN_DECISIONS.md` for deferred decisions.

---

## 7. Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_ARCHITECTURE.md` | High-level architecture, diagrams |
| `ADMIN_PERMISSION_MATRIX.md` | Role-permission mapping |
| `ADMIN_SECURITY_ARCHITECTURE.md` | Security design |
| `ADMIN_DATABASE_DESIGN.md` | Data ownership per module |
| `ADMIN_IMPLEMENTATION_ROADMAP.md` | Phase sequencing |
| `ADMIN_DECISIONS.md` | Decision log |

---