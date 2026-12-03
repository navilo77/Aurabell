# A-4 শেয়ার্ড UI স্টেটস — Page-by-Page Integration Matrix

**প্রকল্প:** Aura Bell
**টাস্ক:** A-4 Shared UI States — Discovery & Planning
**তারিখ:** 2026-11-30
**অবস্থা:** Planning — কোনো code পরিবর্তন নয়

> লেজেন্ড: ✅ = শেয়ার্ড কম্পোনেন্ট ব্যবহৃত / ⚠️ = আংশিক inline / ❌ = অনুপস্থিত / N/A = প্রযোজ্য নয়।
> "Route boundary" = segment/group-ভিত্তিক `loading.tsx`+`error.tsx`।

---

## ১. Homepage ও Storefront

| পেজ | File | Loading | Empty | Error | Route boundary | অগ্রাধিকার |
|---|---|---|---|---|---|---|
| Homepage `/` | `app/page.tsx` | ⚠️ inline | ⚠️ inline | ❌ | ❌ | P1 |
| Global stores `/stores` | `(storefront)/stores/page.tsx` | ❌ | ✅ EmptyState | ❌ | ❌ | P2 |
| Floors `/floors` | `(storefront)/floors/page.tsx` | ⚠️ inline skeleton | ⚠️ inline | ❌ | ❌ | P1 |
| Floor detail `/floors/[slug]` | `(storefront)/floors/[floorSlug]/page.tsx` | ❌ | ⚠️ | ❌ | ❌ | P1 |
| Storefront home `/[storeSlug]` | `(storefront)/[storeSlug]/page.tsx` | ❌ | ❌ | ❌ (root) | ❌ | P1 |
| Product listing `/[storeSlug]/products` | `(storefront)/[storeSlug]/products/page.tsx` | ❌ | ⚠️ inline+emoji | ❌ (root) | ❌ | P1 |
| Category `/[storeSlug]/categories/[slug]` | `(storefront)/[storeSlug]/categories/[slug]/page.tsx` | ❌ | ⚠️ | ❌ | ❌ | P1 |
| Product detail `/[storeSlug]/products/[id]` | `.../products/[id]/page.tsx` | ❌ (notFound) | N/A | notFound() | ❌ | P2 |
| Search `/search` | `(storefront)/search/page.tsx` (+client) | ⚠️ inline | ⚠️ (client) | ⚠️ (client) | ❌ | P1 |
| Categories index `/categories` | `(storefront)/categories/page.tsx` | ❌ | ✅ EmptyState | ❌ | ❌ | P2 |

## ২. Cart / Checkout

| পেজ | File | Loading | Empty | Error | Route boundary | অগ্রাধিকার |
|---|---|---|---|---|---|---|
| Cart `/shop/cart` | `(storefront)/shop/cart/page.tsx` | ✅ | ✅ | ✅ | ❌ | — (reference) |
| Cart alias `/cart` | `(storefront)/cart/page.tsx` | N/A (redirect) | N/A | N/A | N/A | — |
| Checkout `/checkout` | `(storefront)/checkout/page.tsx` | ✅ | ✅ | ✅ | ❌ | — (reference) |

## ৩. Account / Orders

| পেজ | File | Loading | Empty | Error | Route boundary | অগ্রাধিকার |
|---|---|---|---|---|---|---|
| Account `/account` | `(storefront)/account/page.tsx` | ⚠️ inline | ⚠️ inline | ⚠️ inline | ❌ | P1 |
| Orders redirect `/account/orders` | `.../account/orders/page.tsx` | ⚠️ inline spinner | N/A | N/A | N/A | P3 |
| Profile `/account/profile` | `.../account/profile/page.tsx` | ✅ | N/A | ✅ | ❌ | — |
| Addresses `/account/addresses` | `.../account/addresses/page.tsx` | ✅ | ✅ | ✅ | ❌ | — |
| Settings `/account/settings` | `.../account/settings/page.tsx` | ✅ | N/A | ✅ | ❌ | — |

## ৪. Store Admin

| পেজ | File | Loading | Empty | Error | Route boundary | অগ্রাধিকার |
|---|---|---|---|---|---|---|
| Dashboard `/store-admin` | `(admin)/store-admin/page.tsx` | ⚠️ inline | ⚠️ inline | ⚠️ inline | ❌ | P1 |
| Products `/store-admin/products` | `.../store-admin/products/page.tsx` | ⚠️ inline | ⚠️ inline | ⚠️ inline | ❌ | P1 |
| New product `/store-admin/products/new` | `.../products/new/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |
| Edit product `/store-admin/products/[id]/edit` | `.../products/[id]/edit/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |
| Orders `/store-admin/orders` | `.../store-admin/orders/page.tsx` | ⚠️ | ⚠️ | ⚠️ | ❌ | P1 |
| Settings `/store-admin/settings` | `.../store-admin/settings/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |

## ৫. Super Admin

| পেজ | File | Loading | Empty | Error | Route boundary | অগ্রাধিকার |
|---|---|---|---|---|---|---|
| Dashboard `/super-admin` | `(admin)/super-admin/page.tsx` | ⚠️ text | ⚠️ text | ❌ swallow | ❌ | P1 |
| Stores `/super-admin/stores` | `.../super-admin/stores/page.tsx` | ⚠️ text | ⚠️ inline | ❌ swallow | ❌ | P1 |
| New store `/super-admin/stores/new` | `.../stores/new/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |
| Edit store `/super-admin/stores/[id]/edit` | `.../stores/[id]/edit/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |
| Floors `/super-admin/floors` | `.../super-admin/floors/page.tsx` | ⚠️ | ⚠️ | ⚠️ | ❌ | P1 |
| New floor `/super-admin/floors/new` | `.../floors/new/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |
| Edit floor `/super-admin/floors/[id]/edit` | `.../floors/[id]/edit/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |
| Catalog `/super-admin/catalog` | `.../super-admin/catalog/page.tsx` | ⚠️ | ⚠️ | ⚠️ | ❌ | P2 |

## ৬. Community / Payment

| পেজ | File | Loading | Empty | Error | Route boundary | অগ্রাধিকার |
|---|---|---|---|---|---|---|
| Community `/community` | `(storefront)/community/page.tsx` | ⚠️ inline | ⚠️ inline | ❌ | ❌ | P2 |
| Payment `/payment/[paymentId]` | `(storefront)/payment/[paymentId]/page.tsx` | ⚠️ | ⚠️ | ⚠️ | ❌ | P2 |
| Payment processing | `.../payment/processing/[paymentId]/page.tsx` | ⚠️ | N/A | ⚠️ | ❌ | P2 |

---

## ৭. অগ্রাধিকার সারসংক্ষেপ

- **P1 (প্রথমে):** Homepage, Floors (list+detail), Storefront home, Product listing, Category detail, Search, Account, Store-admin (dashboard/products/orders), Super-admin (dashboard/stores/floors) + route-level boundaries (G2) + error-swallow fix (G4)।
- **P2 (পরে):** Stores index, Categories index, Product detail, New/Edit forms (admin), Community, Payment pages।
- **P3 (শেষে):** Orders redirect stub ইত্যাদি minor।

> প্রতিটি "⚠️ inline" পেজ একই শেয়ার্ড কম্পোনেন্টে migrate হবে — store-specific কোনো hardcoded UI নয়।