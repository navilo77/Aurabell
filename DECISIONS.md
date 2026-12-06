# AURA BELL — Implementation Decisions (Day 0)

Generated: 2026-11-14

## D1: Auth Provider — CLOSED
**Decision**: Supabase GoTrue (mandated by blueprint)
**JWT Validation**: ES256 via local JWKS (`kid=b81269f1-21d8-4f2e-b719-c2240a840d90`, `alg=ES256`)
**Verify on Day 2**: Exact algorithm confirmed — ES256 (was RS256 in Day 0 plan)

---

## D2: Warehouse Ownership — RESOLVED
**Decision**: Option (i) — Link central warehouse to **Aura Gadget** (slug `aura-gadget`)
**Rationale**: Primary revenue store, simpler, matches migration 010 seed order (first store inserted)
**Implementation**: Migration 011 INSERT uses `WHERE slug = 'aura-gadget'`

---

## D3: Role Count Resolution — RESOLVED
**Decision**: Option (A) — Keep all 7 seeded roles; update MILESTONES.md M1.4 to list 7
**Roles from seed (010)**:
1. `owner` — Platform owner
2. `admin` — Platform administrator
3. `store_manager` — Store management
4. `inventory_manager` — Inventory management
5. `order_manager` — Order management
6. `support_agent` — Customer support
7. `customer` — Customer account
**Matrix alignment**: Auth spec matrix has 6 (includes Anonymous); Anonymous handled in auth logic, not DB role

---

## D4: aud/iss Strict Validation — RESOLVED
**Decision**: Validate both strictly
- `iss` must equal `settings.SUPABASE_URL + "/auth/v1"`
- `aud` must equal `"authenticated"`
**Implementation**: In `security.py:verify_token()` using `jose.jwt.decode` with `options={"verify_iss": True, "verify_aud": True}`

---

## D5: Test Database Strategy — CLOSED
**Decision**: Supabase local Docker (`supabase start`)
**Configuration**: `backend/tests/conftest.py` starts Supabase local, provides async DB fixture

---

## D6: Payment Architecture — PROVIDER-INDEPENDENT (Owner Decision 2026-11-29)
**Decision**: Payment layer is **provider-agnostic**. Payment provider MUST NOT be coupled to Checkout, Orders, Cart, or other business-domain logic.
**Flow**: Checkout/Order → Payment Service → Payment Gateway Interface → Provider Adapter → (AmarPay / bKash / SSLCommerz / future).
**Provider-independent operations**: create/initiate, verify, callback/IPN/webhook, refund/cancel (where supported).
**Isolation**: provider-specific API details, credentials, request/response formats, webhook handling live only inside the adapter.
**Provider selection** = business/deployment configuration concern (not core business logic). Switching provider must NOT require rewriting Cart/Checkout/Orders/Order lifecycle/Payment domain model/payment service contract.
**Current provider status**: AmarPay = CURRENTLY IMPLEMENTED; bKash = PLANNED; SSLCommerz = PLANNED; future providers architecturally supported. AmarPay is NOT the permanently selected provider — only the current implementation.
**Current code state (accurate)**: `app/modules/payments/base.py` defines the `PaymentProvider` ABC + provider-agnostic dataclasses; `factory.py` implements config-driven `create_provider()` mapping `PAYMENT_PROVIDER` → `{amarpay (real), bkash (placeholder), sslcommerz (placeholder)}`; `service.py`'s `PaymentService` depends on the interface via `_get_provider()`. **Interface + factory + config selector are IMPLEMENTED**. AmarPay = current implemented provider; bKash/SSLCommerz = registered placeholders (`ProviderNotImplementedError`) awaiting real adapters + credentials. No code was changed for this decision.