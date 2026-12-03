# FULL FRONTEND PAGE REQUIREMENTS — Aura Bell

## Required Pages (core)

### Public
- Home (/) — Hero, featured floors/stores/products, search entry.
- Floors directory (/floors) — list floors.
- Floor detail (/floors/[floorSlug]) — stores in floor.
- Stores directory (/stores) — list stores.
- Storefront (/[storeSlug]) — store home.
- Store categories (/[storeSlug]/categories/[slug]).
- Store products (/[storeSlug]/products).
- Product detail (/[storeSlug]/products/[id]).
- Categories (/categories).
- Search (/search).

### Shopping
- Cart (/cart).
- Checkout (/checkout).
- Payment (/payment/[paymentId], /payment/processing/[paymentId]).
- Order confirmation (post-checkout).

### Auth
- Login, Register, Forgot password, Reset password, Unauthorized.

### Account
- Profile, Addresses, Orders, Order detail, Settings.

### Admin
- Store admin dashboard, products CRUD, orders, settings.
- Super admin dashboard, stores CRUD, floors CRUD, catalog.

### Other
- Community, 404, error/empty states.

For each page: purpose, user, data source (FastAPI), components, functionality, dependencies, status, priority. All must render real data, handle empty/error states, responsive.
