# FULL FRONTEND ROUTE INVENTORY — Aura Bell

## Existing Routes (42)

| # | Route | File | Exists | UI Complete | API Connected | Actions Work | Responsive | Status |
|---|---|---|---|---|---|---|---|---|
| 1 | / | app/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 2 | /login | app/login/page.tsx | Yes | Yes | Yes | Yes | Yes | Complete |
| 3 | /register | app/register/page.tsx | Yes | Yes | Yes | Yes | Yes | Complete |
| 4 | /forgot-password | app/forgot-password/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 5 | /unauthorized | app/unauthorized/page.tsx | Yes | Yes | N/A | N/A | Yes | Complete |
| 6 | /[storeSlug] | app/(storefront)/[storeSlug]/page.tsx | Yes | Yes | Yes | Partial | Yes | Incomplete |
| 7 | /[storeSlug]/categories/[slug] | app/(storefront)/[storeSlug]/categories/[slug]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 8 | /[storeSlug]/products/[id] | app/(storefront)/[storeSlug]/products/[id]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 9 | /[storeSlug]/products | app/(storefront)/[storeSlug]/products/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 10 | /cart | app/(storefront)/cart/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 11 | /shop/cart | app/(storefront)/shop/cart/page.tsx | Yes | Partial | Partial | Partial | Yes | Duplicate |
| 12 | /checkout | app/(storefront)/checkout/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 13 | /account | app/(storefront)/account/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 14 | /account/profile | app/(storefront)/account/profile/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 15 | /account/addresses | app/(storefront)/account/addresses/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 16 | /account/orders | app/(storefront)/account/orders/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 17 | /account/orders/[id] | app/(storefront)/account/orders/[id]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 18 | /account/settings | app/(storefront)/account/settings/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 19 | /categories | app/(storefront)/categories/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 20 | /search | app/(storefront)/search/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 21 | /floors | app/(storefront)/floors/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 22 | /floors/[floorSlug] | app/(storefront)/floors/[floorSlug]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 23 | /stores | app/(storefront)/stores/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 24 | /community | app/(storefront)/community/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 25 | /payment/[paymentId] | app/(storefront)/payment/[paymentId]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 26 | /payment/processing/[paymentId] | app/(storefront)/payment/processing/[paymentId]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 27 | /shop | app/(storefront)/shop/page.tsx | Yes | Partial | Partial | Partial | Yes | Duplicate |
| 28 | /shop/[id] | app/(storefront)/shop/[id]/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 29 | /store-admin | app/(admin)/store-admin/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 30 | /store-admin/products | app/(admin)/store-admin/products/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 31 | /store-admin/products/new | app/(admin)/store-admin/products/new/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 32 | /store-admin/products/[id]/edit | app/(admin)/store-admin/products/[id]/edit/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 33 | /store-admin/orders | app/(admin)/store-admin/orders/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 34 | /store-admin/settings | app/(admin)/store-admin/settings/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 35 | /super-admin | app/(admin)/super-admin/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 36 | /super-admin/stores | app/(admin)/super-admin/stores/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 37 | /super-admin/stores/new | app/(admin)/super-admin/stores/new/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 38 | /super-admin/stores/[id]/edit | app/(admin)/super-admin/stores/[id]/edit/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 39 | /super-admin/floors | app/(admin)/super-admin/floors/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 40 | /super-admin/floors/new | app/(admin)/super-admin/floors/new/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 41 | /super-admin/floors/[id]/edit | app/(admin)/super-admin/floors/[id]/edit/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |
| 42 | /super-admin/catalog | app/(admin)/super-admin/catalog/page.tsx | Yes | Partial | Partial | Partial | Yes | Incomplete |

## Duplicates
- /cart vs /shop/cart (same purpose)
- /shop vs storefront listing (overlap)

## Missing System Pages
- /not-found (404)
- /reset-password
- /order-confirmation (or reuse payment success)
- /wishlist (if supported by backend; no wishlist module exists → not required)
