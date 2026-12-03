# FULL FRONTEND USER JOURNEYS — Aura Bell

Five documented user journeys with exact routes, API dependencies, expected behavior, and acceptance criteria.

---

## Journey 1: Guest Browse & Product Discovery (No Auth)

**User:** Unauthenticated visitor  
**Goal:** Browse stores, floors, categories, and products without logging in.

### Routes
| Step | Route | Purpose |
|------|-------|---------|
| 1 | `/` | Home — hero, featured floors/stores/products, search entry |
| 2 | `/floors` | Floors directory — list active floors |
| 3 | `/floors/[floorSlug]` | Floor detail — stores in floor |
| 4 | `/stores` | Stores directory — list active stores |
| 5 | `/[storeSlug]` | Storefront — store home |
| 6 | `/[storeSlug]/categories/[slug]` | Store categories — category tree for store |
| 7 | `/[storeSlug]/products` | Store products — product listing with filters |
| 8 | `/[storeSlug]/products/[id]` | Product detail — variant selection, pricing |
| 9 | `/categories` | Global category tree |
| 10 | `/search` | Product search results |

### API Dependencies
| Endpoint | Method | Auth | Used By |
|----------|--------|------|---------|
| `/api/v1/floors` | GET | No | `/floors` |
| `/api/v1/floors/{slug}` | GET | No | `/floors/[floorSlug]` |
| `/api/v1/floors/{slug}/stores` | GET | No | `/floors/[floorSlug]` |
| `/api/v1/stores` | GET | No | `/stores` |
| `/api/v1/stores/{slug}` | GET | No | `/[storeSlug]` |
| `/api/v1/categories` | GET | No | `/categories` |
| `/api/v1/categories/store/{slug}` | GET | No | `/[storeSlug]/categories/[slug]` |
| `/api/v1/products` | GET | No | `/[storeSlug]/products`, `/search` |
| `/api/v1/products/{product_id}` | GET | No | `/[storeSlug]/products/[id]` |
| `/api/v1/pricing/calculate` | GET | No | Product detail pricing |

### Expected Behavior
- All catalog pages render real data from backend.
- Empty states shown when no floors/stores/products exist.
- Search supports `search`, `category_id`, `brand`, `min_price`, `max_price`, `sort` query params.
- Product detail shows variants, images (fallback when `images[]` empty), and calculated price.
- Pricing endpoint is unauthenticated but must not leak margin/wholesale data.

### Acceptance Criteria
- Every route in this journey renders without crash.
- Real data displayed from backend (not mock).
- Empty/error/loading states present on all catalog pages.
- Responsive on mobile and desktop.
- No console errors on critical paths.

---

## Journey 2: Registered Customer Purchase (Auth Required)

**User:** Authenticated customer  
**Goal:** Add items to cart, checkout, place order, pay (COD or gateway), view order history.

### Routes
| Step | Route | Purpose |
|------|-------|---------|
| 1 | `/login` | Login — email/password, sets HttpOnly cookies |
| 2 | `/[storeSlug]/products/[id]` | Product detail — add to cart |
| 3 | `/cart` | Cart — view items, update quantity, remove |
| 4 | `/checkout` | Checkout — delivery address, payment method, preview |
| 5 | `/payment/[paymentId]` | Payment — gateway redirect or COD OTP |
| 6 | `/payment/processing/[paymentId]` | Payment processing — polling status |
| 7 | `/order-confirmation` | Order confirmation — order summary |
| 8 | `/account/orders` | Order history — list user orders |
| 9 | `/account/orders/[id]` | Order detail — timeline, items |
| 10 | `/account/addresses` | Addresses — CRUD saved addresses |
| 11 | `/account/profile` | Profile — view/update |
| 12 | `/account/settings` | Settings — logout |

### API Dependencies
| Endpoint | Method | Auth | Used By |
|----------|--------|------|---------|
| `/api/v1/auth/login` | POST | No (sets cookies) | `/login` |
| `/api/v1/users/me` | GET | Yes | Login redirect, `/account/*` |
| `/api/v1/cart` | GET | Optional | `/cart` |
| `/api/v1/cart/{cart_id}/items` | GET | Optional | `/cart` |
| `/api/v1/cart/{cart_id}/items` | POST | Optional | Add to cart from product detail |
| `/api/v1/cart/{cart_id}/items/{variant_id}` | PATCH | Optional | Quantity update |
| `/api/v1/cart/{cart_id}/items/{variant_id}` | DELETE | Optional | Remove item |
| `/api/v1/cart/{cart_id}/checkout-preview` | GET | Optional | `/checkout` preview |
| `/api/v1/cart/merge-guest` | POST | Yes | Merge guest cart on login |
| `/api/v1/orders/checkout` | POST | Yes | Place order |
| `/api/v1/orders/{order_id}/verify-cod` | POST | Yes | COD OTP verification |
| `/api/v1/orders` | GET | Yes | `/account/orders` |
| `/api/v1/orders/{order_id}` | GET | Yes | `/account/orders/[id]` |
| `/api/v1/orders/{order_id}/timeline` | GET | Yes | Order timeline |
| `/api/v1/payments/initiate` | POST | Yes | Payment initiation |
| `/api/v1/payments/{payment_id}` | GET | Yes | Payment status |
| `/api/v1/payments/{payment_id}/verify` | POST | Yes | Payment verification |
| `/api/v1/users/me/addresses` | GET | Yes | `/account/addresses` |
| `/api/v1/users/me/addresses` | POST | Yes | Create address |
| `/api/v1/users/me/addresses/{address_id}` | PATCH/DELETE | Yes | Update/delete address |
| `/api/v1/users/me` | PATCH | Yes | Update profile |
| `/api/v1/auth/logout` | POST | Yes | Logout (clears cookies) |

### Expected Behavior
- Login sets `aura_access_token` and `aura_refresh_token` HttpOnly cookies.
- AuthContext calls `/users/me` on mount to populate user (roles, store_ids).
- Cart supports authenticated and guest carts; guest cart merges on login.
- Add to cart validates variant exists, is active, product is active.
- Checkout preview computes per-store subtotal, discount, delivery, grand total.
- Order placement creates parent order + store orders + stock reservations (15-min TTL).
- COD orders send 4-digit SMS OTP; verification confirms order.
- Payment initiation returns gateway URL; verify polls status.
- Order detail shows timeline, items with snapshots, delivery address.
- Logout clears both cookies and dispatches `auth-updated` event.

### Acceptance Criteria
- Auth flows work with HttpOnly cookies.
- Cart/checkout/order journey completes end-to-end.
- Store isolation enforced (customer cannot access other users' carts/orders).
- Empty/error/loading states present.
- Login/logout state synchronization via `auth-updated` event.
- E2E tests pass for the full purchase journey.

---

## Journey 3: Store Manager Product CRUD (Auth: store_manager/owner)

**User:** Store manager or store owner  
**Goal:** Manage own store's products (create, read, update, delete).

### Routes
| Step | Route | Purpose |
|------|-------|---------|
| 1 | `/login` | Login (store_manager/owner role) |
| 2 | `/store-admin` | Store admin dashboard |
| 3 | `/store-admin/products` | Product list (scoped to assigned store) |
| 4 | `/store-admin/products/new` | Create product |
| 5 | `/store-admin/products/[id]/edit` | Edit product |
| 6 | `/store-admin/orders` | Store orders |
| 7 | `/store-admin/settings` | Store settings |

### API Dependencies
| Endpoint | Method | Auth | Used By |
|----------|--------|------|---------|
| `/api/v1/auth/login` | POST | No | `/login` |
| `/api/v1/users/me` | GET | Yes | Role-based redirect |
| `/api/v1/admin/products` | GET | Yes (store_manager/super_admin) | `/store-admin/products` |
| `/api/v1/admin/products` | POST | Yes (store_manager/super_admin) | `/store-admin/products/new` |
| `/api/v1/admin/products/{product_id}` | GET | Yes (store_manager/super_admin) | `/store-admin/products/[id]/edit` |
| `/api/v1/admin/products/{product_id}` | PATCH | Yes (store_manager/super_admin) | Edit product |
| `/api/v1/admin/products/{product_id}` | DELETE | Yes (store_manager/super_admin) | Soft delete |
| `/api/v1/admin/orders` | GET | Yes (store_manager/super_admin) | `/store-admin/orders` |
| `/api/v1/admin/orders/{order_id}/status` | PATCH | Yes (store_manager/super_admin) | Order status update |
| `/api/v1/admin/dashboard` | GET | Yes | `/store-admin` dashboard stats |
| `/api/v1/stores/{store_id}` | GET | Yes | Store settings |
| `/api/v1/stores/{store_id}` | PUT | Yes (store_manager/super_admin) | Update store |
| `/api/v1/stores/{store_id}/status` | PATCH | Yes (store_manager/super_admin) | Toggle store status |

### Expected Behavior
- Store managers see only their assigned store's products/orders (`user.store_ids` enforced).
- Super_admin can access any store.
- Product CRUD includes variants and images.
- Soft delete sets status=`archived`.
- Store managers cannot assign floor during store creation (super_admin only).
- Order status updates by store manager are scoped to their store's orders.

### Acceptance Criteria
- Admin CRUD functional where backend supports.
- Store isolation enforced (403 for cross-store access).
- Role-based redirects after login.
- Empty/error/loading states on admin pages.
- Responsive on mobile/desktop.

---

## Journey 4: Super Admin Catalog & Floors (Auth: super_admin)

**User:** Super administrator  
**Goal:** Manage stores, floors, catalog, users, roles, and system-wide settings.

### Routes
| Step | Route | Purpose |
|------|-------|---------|
| 1 | `/login` | Login (super_admin role) |
| 2 | `/super-admin` | Super admin dashboard |
| 3 | `/super-admin/stores` | Stores list |
| 4 | `/super-admin/stores/new` | Create store |
| 5 | `/super-admin/stores/[id]/edit` | Edit store |
| 6 | `/super-admin/floors` | Floors list |
| 7 | `/super-admin/floors/new` | Create floor |
| 8 | `/super-admin/floors/[id]/edit` | Edit floor |
| 9 | `/super-admin/catalog` | Catalog (admin products) |

### API Dependencies
| Endpoint | Method | Auth | Used By |
|----------|--------|------|---------|
| `/api/v1/auth/login` | POST | No | `/login` |
| `/api/v1/users/me` | GET | Yes | Role-based redirect |
| `/api/v1/stores` | GET | No | Store list (also super-admin) |
| `/api/v1/stores` | POST | Yes (store_manager/super_admin) | Create store |
| `/api/v1/stores/{store_id}` | GET | Yes | Store detail |
| `/api/v1/stores/{store_id}` | PUT | Yes (store_manager/super_admin) | Edit store |
| `/api/v1/stores/{store_id}/status` | PATCH | Yes (store_manager/super_admin) | Toggle status |
| `/api/v1/floors` | GET | No | Floor list |
| `/api/v1/admin/floors` | GET | Yes (super_admin) | Admin floor list |
| `/api/v1/admin/floors` | POST | Yes (super_admin) | Create floor |
| `/api/v1/admin/floors/{floor_id}` | GET | Yes (super_admin) | Floor detail |
| `/api/v1/admin/floors/{floor_id}` | PATCH | Yes (super_admin) | Edit floor |
| `/api/v1/admin/products` | GET | Yes (store_manager/super_admin) | Catalog |
| `/api/v1/admin/users` | GET | Yes (super_admin) | User management |
| `/api/v1/admin/users/{user_id}` | GET | Yes (super_admin) | User detail |
| `/api/v1/admin/users/{user_id}/status` | PATCH | Yes (super_admin) | Activate/deactivate |
| `/api/v1/admin/users/{user_id}/roles` | POST/DELETE | Yes (super_admin/admin) | Role assignment |
| `/api/v1/admin/roles` | GET | Yes (super_admin) | List roles |

### Expected Behavior
- Super_admin has full access to all stores, floors, products, users.
- Store creation: only super_admin can assign floor_id.
- Floor CRUD is super_admin only.
- User management includes role assignment and account status.
- Catalog view shows admin products across all stores.

### Acceptance Criteria
- Super admin dashboard, stores CRUD, floors CRUD, catalog functional.
- Role enforcement (super_admin-only endpoints return 403 for others).
- Empty/error/loading states present.
- Responsive on mobile/desktop.

---

## Journey 5: Auth Lifecycle: Login → Session → Refresh → Logout

**User:** Any registered user  
**Goal:** Verify cookie-based authentication, session refresh, and logout synchronization.

### Routes
| Step | Route | Purpose |
|------|-------|---------|
| 1 | `/login` | Login — sets HttpOnly cookies |
| 2 | `/` | Home — AuthContext reads `/users/me` via cookies |
| 3 | `/account` | Account pages — authenticated |
| 4 | (background) | `/auth/refresh` — silent token refresh on 401 |
| 5 | `/logout` (via settings) | Logout — clears cookies, redirects to `/login` |
| 6 | `/unauthorized` | Access denied page when role insufficient |

### API Dependencies
| Endpoint | Method | Auth | Used By |
|----------|--------|------|---------|
| `/api/v1/auth/login` | POST | No | Sets `aura_access_token`, `aura_refresh_token` HttpOnly cookies |
| `/api/v1/users/me` | GET | Yes | AuthContext initial fetch + login/register redirect |
| `/api/v1/auth/refresh` | POST | Yes (refresh cookie) | Silent refresh on 401 (coalesced) |
| `/api/v1/auth/logout` | POST | Yes | Clears both cookies server-side + client |
| `/api/v1/auth/otp/request` | POST | No | Forgot password |
| `/api/v1/auth/otp/verify` | POST | No | Reset password (sets cookies if session created) |
| `/api/v1/auth/register` | POST | No | Register (sets cookies if session created) |

### Expected Behavior
- `apiFetch` uses `credentials: "include"` so cookies are sent with every request.
- On 401 (non-refresh endpoint), `apiFetch` silently calls `/auth/refresh` once and retries.
- Refresh failures trigger `handleAuthFailure()` → redirect to `/login`.
- AuthContext calls `/users/me` on mount via `apiFetchOptional` (null if unauthenticated).
- Login/register call `/users/me` after token set, then `refetch()` to sync context.
- Logout calls `/auth/logout`, clears local user state, dispatches `window.dispatchEvent("auth-updated")`.
- All `useAuth()` consumers re-fetch on `auth-updated` event.
- `/unauthorized` rendered when role insufficient (no API needed).

### Acceptance Criteria
- Auth flows work with HttpOnly cookies.
- Login/logout state synchronization via `auth-updated` event.
- Session refresh transparent to user (no unexpected redirect on token expiry).
- 401 → refresh → retry lifecycle works.
- Logout clears cookies and redirects appropriately.
- E2E auth lifecycle tests pass (see `e6-auth-lifecycle.spec.ts`).

---

## Cross-Journey Acceptance Criteria (All Journeys)

- Every required route renders without crash.
- Real data displayed from backend.
- Empty/error/loading states present.
- Auth flows work with HttpOnly cookies.
- Cart/checkout/order journey completes.
- Store isolation enforced.
- Admin CRUD functional where backend supports.
- Responsive on mobile/desktop.
- No console errors on critical paths.
- E2E tests pass for journeys.
