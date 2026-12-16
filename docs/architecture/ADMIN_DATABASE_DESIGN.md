# Aura Bell — Admin Database Design

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`
>
> **Source**: 24 Supabase PostgreSQL migrations; 55 tables; RLS status from audit.

---

## 1. Existing Entity Inventory

The database contains 55 tables across 24 migrations. Listed by logical category:

### 1.1 Core Identity & Access

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `profiles` | `001_core_identity` | ❌ **No explicit RLS enablement** | User profiles; linked to `stores.owner_id` |
| `addresses` | `001_core_identity` | ❓ Unknown | Customer addresses |
| `roles` | `001_core_identity` | ⚠️ Enabled? | Role definitions (readable by all authenticated users) |
| `permissions` | `001_core_identity` | ⚠️ Enabled? | Permission definitions |
| `user_roles` | `001_core_identity` | ⚠️ Enabled, **with leak fix** (see S1 below) | Many-to-many user-role assignment |
| `role_permissions` | `001_core_identity` | ⚠️ Enabled? | Role→permission mapping |

**Phase 0 Finding**: `user_community_profiles` has NO `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`. All authenticated users can read all profiles. (S1, Priority P2)

### 1.2 Stores & Catalog

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `stores` | `002_stores_catalog` | ⚠️ Unknown | Store entities; `owner_id` → `profiles.id` |
| `store_policies` | `002_stores_catalog` | ⚠️ Unknown | Per-store policy configuration |
| `categories` | `002_stores_catalog` | ⚠️ Unknown | Product categories |
| `products` | `002_stores_catalog` | ⚠️ Unknown | Store products; FK → `stores.id`, `categories.id` |
| `product_variants` | `002_stores_catalog` | ⚠️ Unknown | Variant options (size, color) |
| `product_images` | `002_stores_catalog` | ⚠️ Unknown | Product image URLs |
| `product_attributes` | `002_stores_catalog` | ⚠️ Unknown | Key-value attributes (SKU, etc.) |
| `product_prices` | `002_stores_catalog` | ⚠️ Unknown | Pricing history / tiers |
| `promotions` | `002_stores_catalog` | ⚠️ Unknown | Global promotional campaigns |
| `promotion_products` | `002_stores_catalog` | ⚠️ Unknown | Junction: promotion ↔ products |
| `promotion_stores` | `002_stores_catalog` | ⚠️ Unknown | Junction: promotion ↔ stores |

### 1.3 Orders & Payments

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `carts` | `004_cart_orders` | ⚠️ Unknown | Shopping carts |
| `cart_items` | `004_cart_orders` | ⚠️ Unknown | Cart line items |
| `orders` | `004_cart_orders` | ⚠️ Unknown | Order headers |
| `store_orders` | `004_cart_orders` | ⚠️ Unknown | Junction: stores ↔ orders (multi-store) |
| `order_items` | `004_cart_orders` | ⚠️ Unknown | Order line items |
| `order_addresses` | `004_cart_orders` | ⚠️ Unknown | Shipping/billing addresses |
| `order_status_history` | `004_cart_orders` | ⚠️ Unknown | Audit trail of status changes |
| `promotion_redemptions` | `004_cart_orders` | ⚠️ Unknown | Coupon redemption records |
| `payments` | `005_payments_fulfillment` | ⚠️ Unknown | Payment records |
| `payment_transactions` | `005_payments_fulfillment` | ⚠️ Unknown | Gateway transaction details |
| `payment_webhook_events` | `005_payments_fulfillment` | ⚠️ Unknown | Received webhook events |
| `refunds` | `005_payments_fulfillment` | ⚠️ Unknown | Refund requests/processing |
| `expenses` | `005_payments_fulfillment` | ⚠️ Unknown | Operating expenses |
| `couriers` | `005_payments_fulfillment` | ⚠️ Unknown | Shipping carrier configs |
| `shipments` | `005_payments_fulfillment` | ⚠️ Unknown | Shipment tracking |
| `shipment_events` | `005_payments_fulfillment` | ⚠️ Unknown | Shipment status events |
| `financial_entries` | `005_payments_fulfillment` | ⚠️ Unknown | Double-entry accounting |

### 1.4 Inventory & Stock

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `warehouses` | `003_inventory` | ⚠️ Unknown | Physical warehouse locations |
| `inventory_balances` | `003_inventory` | ⚠️ Unknown | Current stock per product×store |
| `stock_movements` | `003_inventory` | ⚠️ Unknown | Append-only log of all stock changes |
| `inventory_reservations` | `003_inventory` | ⚠️ Unknown | Active reservations (order→reservation→fulfill) |
| `product_batches` | `003_inventory` | ⚠️ Unknown | Lot/batch tracking |
| `product_serials` | `003_inventory` | ⚠️ Unknown | Individual unit serial numbers |

### 1.5 Community & Support

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `user_community_profiles` | `006_community` | ❌ **NO RLS enablement** | Optional bio/display_name/avatar for users |
| `conversations` | `006_community` | ✅ Enabled | Chat conversation headers |
| `conversation_members` | `006_community` | ✅ Enrolled | User↔conversation memberships |
| `messages` | `006_community` | ✅ Enabled | Individual chat messages |
| `return_requests` | `006_returns_support` | ⚠️ Unknown | Customer return initiation |
| `return_items` | `006_returns_support` | ⚠️ Unknown | Individual return line items |
| `support_tickets` | `006_returns_support` | ⚠️ Unknown | Support ticket system |
| `support_messages` | `006_returns_support` | ⚠️ Unknown | Ticket reply messages |

### 1.6 Operations & Analytics

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `audit_logs` | `007_operations` | ❓ Unknown | Append-only administrative action log |
| `outbox_events` | `007_operations` | ❓ Unknown | CDC-style event bus for async processing |
| `notifications` | `007_operations` | ❓ Unknown | Notification queue entries |
| `notification_templates` | `007_operations` | ❓ Unknown | Reusable notification HTML/text templates |
| `idempotency_keys` | `007_operations` | ❓ Unknown | Deduplication keys for webhook/events |
| `daily_reports` | `007_operations` | ❓ Unknown | Generated daily summary reports |

### 1.7 Floors & Layout

| Table | Migrations | RLS Status | Primary Purpose |
|-------|-----------|------------|-----------------|
| `floors` | `012_floors_foundation` | ⚠️ Unknown | Physical store floor plans |

### 1.8 Other

(Nothing additional — all tables are listed above.)

---

## 2. Row Level Security (RLS) Matrix

### 2.1 RLS-Enabled Tables (Verified)

| Table | Policies | Verified In |
|-------|----------|-------------|
| `conversations` | `conversations_member_read` | Migration `006_community` |
| `conversation_members` | `conversation_members_own_read`, `conversation_members_conversation_read`, `conversation_members_own_update` | Migration `006_community` |
| `messages` | `messages_member_read`, `messages_member_insert` | Migration `006_community` |

### 2.2 Tables Without Explicit RLS Enablement

| Table | Phase 0 Finding | Risk | Required Action |
|-------|----------------|------|-----------------|
| `profiles` | No explicit `ALTER TABLE ENABLE ROW LEVEL SECURITY` | Medium: Any authenticated user can read all profiles (including email). | Add `ALTER TABLE ENABLE ROW LEVEL SECURITY` + policies (Phase 2+). |
| `user_community_profiles` | **No RLS** — confirmed gap (S1) | **High**: Any authenticated user can read all bios, display names, avatars across all stores. | **Urgent**: Add `ALTER TABLE ENABLE ROW LEVEL SECURITY` + policy `user_community_profiles_owner_read` (`user_id = auth.uid()`). |
| `stores` | Unknown — verify in Phase 1+ | Medium: Store data exposure risk. | Verify; add RLS if not enabled. |
| `products` | Unknown | Medium | Verify; add RLS if not enabled. |
| `orders` | Unknown | Medium-high: Order data includes customer info, totals. | Verify; add RLS scoped to store. |
| `payments` | Unknown | High: Payment data is PCI-sensitive. | Verify; add RLS; never expose raw payment data. |
| `inventory_balances` | Unknown | Medium: Stock levels are commercial-sensitive. | Verify; add RLS store-scoped. |
| `carts`, `cart_items` | Unknown | Medium: Cart data includes user selections. | Verify; add RLS store-scoped. |
| `audit_logs` | Unknown | **Critical**: Audit data is sensitive; should restrict to Super Admin only. | Add RLS: `actor_role IN ('super_admin')` for read; insert via service role only. |
| `outbox_events` | Unknown | Medium: Event bus may contain sensitive payload data. | Verify; restrict to service role. |
| `notifications` | Unknown | Low-Medium: Notification content may be user-facing. | Verify. |
| `roles`, `permissions` | Unknown | Low: Role definitions are not secret but should be scoped. | Maintain current `authenticated + true` policy; add own-roles policy if needed. |
| `user_roles` | Leaky policies fixed in `015_fix_user_roles_rls_leak.sql` | Critical: Previously any authenticated user could read ALL user role+store assignments (cross-store leak). | **Fixed**: Own-roles policy + admin override policy (see Security Architecture). |
| `return_requests`, `return_items` | Unknown | Medium | Verify; add store-scoped RLS. |
| `support_tickets`, `support_messages` | Unknown | Medium-High: Support data may include PII. | Verify; add store-scoped RLS. |
| `promotions`, `promotion_products`, `promotion_stores` | Unknown | Low-Medium | Verify. |

### 2.3 Recommended RLS Policy Summary (Planned — Phase 2+)

**Minimum policies across all tables:**

| Table | Read Policy | Write Policy | Scope |
|-------|------------|-------------|-------|
| `profiles` | `user_id = auth.uid()` (own) or admin role check | Service role only (insert via onboarding) | Store-scoped or global |
| `user_community_profiles` | `user_id = auth.uid()` (own) | Service role only | Own only |
| `stores` | `store_owner_check()` or `super_admin` | Service role only (create at onboarding) | Super Admin global; Admin owned |
| `products` | `store_id = auth.stored_id()` via JWT + role check | Service role | Store Admin: own store only |
| `orders` | `store_id = auth.stored_id()` + role check | Service role | Store Admin: own store orders only |
| `payments` | `super_admin` only (read) | Service role only (insert via webhook) | Global — Super Admin only |
| `inventory_balances` | `store_id = auth.stored_id()` + role check | Service role | Store Admin: own store only |
| `audit_logs` | `actor_role IN ('super_admin')` (read) | Service role insert only | Super Admin only |
| `user_roles` | `user_id = auth.uid()` or admin role check | Service role only | Own or admin override |
| `support_tickets` | `store_id = auth.stored_id()` + role check | Service role | Store Admin: own store tickets |

**Design Note**: `auth.stored_id()` is not a native Supabase function. Store scoping must be implemented via JWT claims (`role`, `store_id`) or custom PostgreSQL functions. The design should use JWT claims with middleware injection.

---

## 3. Database Ownership Boundaries

| Entity | Owner | Transfer Rules | Tenant Isolation |
|--------|-------|---------------|-----------------|
| `profiles` | Assigned at signup (Supabase Auth link) | Super Admin can reassign; Admin cannot change owner | Store Admin: cannot modify owner |
| `stores` | Created by `owner` (linked to `profiles.id`) | Super Admin can reassign/merge; Owner can update non-owner fields | Store Admin: scoped to own store |
| `products` | Store owner (via admin UI) | Super Admin can modify any store's products | Store Admin: own store only |
| `orders` | Store system (automatic) | Super Admin can view/modify any; Store Admin own only | Store Admin: only own store's orders |
| `inventory_balances` | Store owner (via admin UI) | Super Admin can modify any store's inventory | Store Admin: own store only |
| `payments` | Payment gateway (webhook) | Super Admin can view all; Owner cannot access | Global — read-only for Super Admin |
| `audit_logs` | System (automatic insert) | Super Admin can view all; others denied | Global — Super Admin only |
| `user_roles` | Admin (role assignment) | Super Admin can assign any role; Store Admin limited | Own or admin override |
| `conversations`, `messages` | Participants (via app logic) | Super Admin can view all; Store Admin own conversations only | Participant-scoped |

**Ownership Principle**: Data is owned by the creating store/admin; Super Admin has platform-wide oversight; Store Admin is strictly scoped to their assigned store.

---

## 4. RLS Design Considerations

### 4.1 Store Scoping via JWT Claims

The backend injects `store_id` into the JWT payload during authentication (via `middleware.ts`). RLS policies use `auth.stored_id()`-equivalent logic:

```sql
-- Example policy pattern for store-scoped tables
CREATE POLICY "store_admin_own_read" ON public.products
FOR SELECT TO authenticated
USING (store_id = current_setting('app.store_id')::uuid);

-- Or via role-based check
CREATE POLICY "store_admin_own_read" ON public.products
FOR SELECT TO authenticated
USING (
    store_id IN (
        SELECT store_id FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        WHERE ur.user_id = auth.uid()
          AND r.name IN ('store_admin', 'super_admin', 'owner')
    )
);
```

### 4.2 Super Admin Override

```sql
-- Super Admin can read all rows regardless of store_id
CREATE POLICY "super_admin_global_read" ON public.products
FOR SELECT TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.roles r
        WHERE r.name = 'super_admin'
          AND r.id IN (
            SELECT role_id FROM public.user_roles ur
            WHERE ur.user_id = auth.uid()
          )
    )
);
```

### 4.3 Policy Evaluation Order

1. RLS checks `auth.uid()` → JWT `sub` claim.
2. `USING` clause evaluates role + store_id from JWT.
3. If `super_admin` → bypass store_id checks for global resources.
4. If store role → enforce `store_id` match.

### 4.4 Migrations Already Applied

| Migration | Change |
|-----------|--------|
| `015_fix_user_roles_rls_leak.sql` | Dropped leaky `user_roles` policy; added own-roles + admin override policies. |
| `016_fix_stores_anon_read_leak.sql` | (Verify — assumed fixes store anon read). |
| `017_finalize_rls_permissive_cleanup.sql` | Finalizes RLS policy cleanup across tables. |
| `018_store_admin_role_and_rls.sql` | (Verify — may add `store_admin` role RLS). |
| `019_stores_floor_id_not_null.sql` | Schema fix: `floors.store_id NOT NULL`. |

### 4.5 Unknown RLS Status Tables

Tables without verified RLS status (from Phase 0 audit): `profiles`, `stores`, `products`, `orders`, `payments`, `inventory_balances`, `carts`, `cart_items`, `audit_logs`, `outbox_events`, `notifications`, `roles`, `permissions`, `user_community_profiles`, `return_requests`, `return_items`, `support_tickets`, `support_messages`, `promotions`, `product_variants`, `product_images`, `product_attributes`, `product_prices`, `promotion_products`, `promotion_stores`, `warehouses`, `inventory_reservations`, `product_batches`, `product_serials`, `floors`, `daily_reports`, `conversation_members`, `message_reads` (may exist).

**Phase 1 Action**: Verify RLS status of all tables; prioritize `user_community_profiles`, `profiles`, `audit_logs`, `payments`.

---

## 5. Indexing Considerations (Planning Notes)

| Table | Indexes (Existing) | Recommended |
|-------|-------------------|-------------|
| `profiles` | Primary key on `id` | Index on `email` (if unique constraint) |
| `stores` | Primary key on `id` | Index on `slug` (unique); index on `owner_id` |
| `products` | Primary key on `id` | Index on `store_id`; index on `category_id`; index on `slug` |
| `orders` | Primary key on `id` | Index on `store_id`; index on `status`; index on `created_at` |
| `inventory_balances` | Primary key on `id` | Composite index on `(store_id, product_id)` |
| `user_roles` | Primary key on `id` | Composite index on `(user_id, role_id)` |
| `conversation_members` | Primary key on `id` | Composite index on `(conversation_id, user_id)`; index on `user_id` |
| `messages` | Primary key on `id` | Index on `conversation_id`; index on `sender_id` |
| `payments` | Primary key on `id` | Index on `order_id`; index on `created_at` |
| `audit_logs` | Primary key on `id` | Index on `timestamp`; index on `actor_id`; index on `entity_id, entity_type` |

---

## 5. Transaction Requirements

| Operation | Required Isolation | Rationale |
|-----------|-------------------|-----------|
| Product CRUD (store admin) | `READ COMMITTED` | Standard; row-level locks handle concurrency. |
| Stock reservation | `SERIALIZABLE` or `SELECT ... FOR UPDATE` | Prevent overselling race conditions. |
| Order status transition | `READ COMMITTED` + `order_status_history` audit | Audit records state before commit. |
| Payment webhook handling | `REPEATABLE READ` or idempotency key | Prevent duplicate processing. |
| Role assignment | `READ COMMITTED` | Admin overrides need explicit checks. |
| Audit log insert | `REPEATABLE READ` | Must capture exact state at insert time. |

---

## 6. Migration Dependencies

| Migration | Depends On | Required Before |
|-----------|-----------|-----------------|
| `002_stores_catalog` | `001_core_identity` | Tables `profiles`, `roles`, `permissions`, `stores`, `categories`, `products`. |
| `003_inventory` | `002_stores_catalog` | Tables `warehouses`, `inventory_balances`, `stock_movements`, etc. |
| `004_cart_orders` | `002_stores_catalog` | Tables `carts`, `cart_items`, `orders`, `order_items`, etc. |
| `005_payments_fulfillment` | `004_cart_orders` | Tables `payments`, `payment_transactions`, `refunds`, etc. |
| `006_community` | `002_stores_catalog` | Tables `conversations`, `conversation_members`, `messages`, `user_community_profiles`. |
| `006_returns_support` | `006_community` | Tables `return_requests`, `return_items`, `support_tickets`, `support_messages`. |
| `007_operations` | All prior | Tables `audit_logs`, `outbox_events`, `notifications`, etc. |
| `012_floors_foundation` | `002_stores_catalog` | Table `floors`. |
| `015_fix_user_roles_rls_leak.sql` | `001_core_identity` | Table `user_roles` — **already applied**. |
| `016_fix_stores_anon_read_leak.sql` | `002_stores_catalog` | Table `stores` — **verify status**. |
| `017_finalize_rls_permissive_cleanup.sql` | All prior | Full RLS policy cleanup — **verify status**. |
| `018_store_admin_role_and_rls.sql` | `002_stores_catalog` | Table `roles` + RLS policies — **verify status**. |
| `019_stores_floor_id_not_null.sql` | `012_floors_foundation` | Table `floors` schema fix. |

---

## 7. Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_ARCHITECTURE.md` | High-level architecture, diagrams |
| `ADMIN_PERMISSION_MATRIX.md` | Role-permission mapping |
| `ADMIN_MODULE_MAP.md` | Module inventory |
| `ADMIN_SECURITY_ARCHITECTURE.md` | Auth, RLS, multi-tenant design |
| `ADMIN_IMPLEMENTATION_ROADMAP.md` | Phase sequencing |
| `ADMIN_DECISIONS.md` | Decision log |

---