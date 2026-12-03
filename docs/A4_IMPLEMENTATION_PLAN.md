# A-4 শেয়ার্ড UI স্টেটস — Implementation Plan (Issue Breakdown)

**প্রকল্প:** Aura Bell
**টাস্ক:** A-4 Shared UI States — Discovery & Planning
**তারিখ:** 2026-11-30
**অবস্থা:** Planning only — অনুমোদনের অপেক্ষায়

> প্রতিটি issue ছোট, স্বাধীনভাবে review-যোগ্য। "Expected files" শুধু পরিদর্শনের পর নির্ধারিত। কোনো issue অনুমোদিত নয় — শুধু পরিকল্পনা।

---

## নিরাপদ বাস্তবায়ন ক্রম (Recommended Order)

`A4-1 → A4-2 → A4-3 → A4-4 → A4-5 → A4-6 → A4-7 → A4-8 → A4-9 → A4-10`

কারণ: প্রথমে ভিত্তি (skeleton variants + a11y + tests), তারপর route boundaries, তারপর page migration (admin আগে, storefront পরে), শেষে optional retry ও regression।

---

## A4-1 — Skeleton Variants (ভিত্তি)

- **Objective:** `Skeleton` primitive-এর উপর ভিত্তি করে composed variant তৈরি।
- **Scope:** নতুন `skeleton-variants.tsx`; বিদ্যমান `skeleton.tsx` অপরিবর্তিত।
- **Expected files:** `frontend/components/ui/skeleton-variants.tsx` (নতুন)।
- **Dependencies:** কিছু নেই।
- **Acceptance:** `SkeletonList/Card/Table/Detail` render হয়; `cn` ব্যবহার; নতুন dep নেই; typecheck pass।
- **Tests:** `tests/ui-states.test.tsx`-এ snapshot/render (A4-3-এ যুক্ত)।
- **Risks:** কম; শুধু CSS layout সামঞ্জস্য।

## A4-2 — EmptyState Accessibility ও Illustration

- **Objective:** `EmptyState`-এ `role="status"` + optional `illustration` যোগ (backward compatible)।
- **Scope:** `frontend/components/ui/empty-state.tsx`।
- **Expected files:** `frontend/components/ui/empty-state.tsx`।
- **Dependencies:** A4-1 নয় (স্বাধীন)।
- **Acceptance:** পুরোনো call site ভাঙে না; `role="status"` উপস্থিত; illustration ঐচ্ছিক।
- **Tests:** `tests/ui-states.test.tsx`।
- **Risks:** কম।

## A4-3 — Shared UI State Unit Tests (ভিত্তি)

- **Objective:** চারটি কম্পোনেন্টের rendering + a11y + retry callback টেস্ট।
- **Scope:** নতুন টেস্ট ফাইল; product code নয়।
- **Expected files:** `frontend/tests/ui-states.test.tsx` (নতুন)।
- **Dependencies:** A4-1, A4-2 (variant ও a11y রেডি হলে)।
- **Acceptance:** vitest-এ সব pass; `role`/`aria` assert; `onRetry` click assert।
- **Tests:** নিজেই test suite।
- **Risks:** কম।

## A4-4 — Route-level Error Boundaries (storefront + admin)

- **Objective:** group-ভিত্তিক `error.tsx` যোগ যা শেয়ার্ড `ErrorState` ব্যবহার করে।
- **Scope:** নতুন ফাইল; root `app/error.tsx` অপরিবর্তিত (duplicate এড়াতে scope স্পষ্ট)।
- **Expected files:** `frontend/app/(storefront)/error.tsx`, `frontend/app/(admin)/error.tsx` (নতুন)।
- **Dependencies:** A4-2 (ErrorState ইতিমধ্যেই আছে; আসলে স্বাধীন)।
- **Acceptance:** error শুধু সংশ্লিষ্ট group-এ দেখা যায়; root shell অক্ষত; retry কাজ করে; sensitive detail নেই।
- **Tests:** unit (ErrorState) + manual/E2E।
- **Risks:** duplicate error UI এড়াতে স্পষ্ট boundary দরকার।

## A4-5 — Route-level Loading (storefront + admin)

- **Objective:** group/segment-ভিত্তিক `loading.tsx` যোগ (skeleton variants সহ)।
- **Scope:** নতুন ফাইল।
- **Expected files:** `frontend/app/(storefront)/loading.tsx`, `frontend/app/(admin)/loading.tsx` (নতুন; ঐচ্ছিক segment)।
- **Dependencies:** A4-1।
- **Acceptance:** route transition-এ skeleton দেখা যায়; layout shift কমে।
- **Tests:** manual/E2E।
- **Risks:** কম।

## A4-6 — Admin Pages Migration (store-admin + super-admin)

- **Objective:** inline loading/empty/error → শেয়ার্ড কম্পোনেন্ট; error-swallow (G4) দূরীকরণ।
- **Scope:** store-admin (dashboard/products/orders) + super-admin (dashboard/stores/floors)।
- **Expected files:** `(admin)/store-admin/page.tsx`, `.../products/page.tsx`, `.../orders/page.tsx`, `(admin)/super-admin/page.tsx`, `.../stores/page.tsx`, `.../floors/page.tsx`।
- **Dependencies:** A4-1, A4-3।
- **Acceptance:** সব admin list-এ loading/empty/error শেয়ার্ড কম্পোনেন্ট; কোনো `.catch(()=>[])` error swallow নেই; retry থাকে।
- **Tests:** `tests/ui-states.test.tsx` + regression ( Vitest ) + typecheck।
- **Risks:** pagination/filter logic অপরিবর্তন রাখতে সতর্কতা।

## A4-7 — Storefront Discovery Pages Migration

- **Objective:** Homepage, Floors (list+detail), Storefront home, Product listing, Category detail, Search, Stores, Categories → শেয়ার্ড কম্পোনেন্ট।
- **Scope:** storefront server + client পেজ।
- **Expected files:** `app/page.tsx`, `(storefront)/floors/page.tsx`, `.../floors/[floorSlug]/page.tsx`, `(storefront)/[storeSlug]/page.tsx`, `.../products/page.tsx`, `.../categories/[slug]/page.tsx`, `(storefront)/search/page.tsx` (+client), `(storefront)/stores/page.tsx`, `(storefront)/categories/page.tsx`।
- **Dependencies:** A4-1, A4-3, A4-5।
- **Acceptance:** emoji আইকন (G5) সরানো; inline state সরানো; Suspense fallback-এ skeleton; shop theme বজায়।
- **Tests:** Vitest + typecheck + build।
- **Risks:** server component-এ `force-dynamic` আচরণ বজায় রাখা।

## A4-8 — Account & Orders Migration

- **Objective:** `/account` (inline → শেয়ার্ড), orders redirect stub পরিষ্কার।
- **Scope:** account page + orders redirect।
- **Expected files:** `(storefront)/account/page.tsx`, `.../account/orders/page.tsx`।
- **Dependencies:** A4-3।
- **Acceptance:** শেয়ার্ড কম্পোনেন্ট; বাংলা বার্তা অপরিবর্তিত; order tab logic অক্ষত।
- **Tests:** Vitest + typecheck।
- **Risks:** কম–মধ্যম।

## A4-9 — Community & Payment Pages Migration

- **Objective:** community + payment pages-এ শেয়ার্ড কম্পোনেন্ট।
- **Scope:** community, payment, payment/processing।
- **Expected files:** `(storefront)/community/page.tsx`, `.../payment/[paymentId]/page.tsx`, `.../payment/processing/[paymentId]/page.tsx`।
- **Dependencies:** A4-3।
- **Acceptance:** guest/empty/error শেয়ার্ড কম্পোনেন্ট; payment flow logic অক্ষত।
- **Tests:** Vitest + typecheck।
- **Risks:** মধ্যম (payment flow সংবেদনশীল)।

## A4-10 — (ঐচ্ছিক) API Transient Retry + Final Regression

- **Objective:** `lib/api.ts`-এ একবার 5xx/network retry (সীমিত, additive); পুরো regression।
- **Scope:** `lib/api.ts` + existing test আপডেট (signature অপরিবর্তিত)।
- **Expected files:** `frontend/lib/api.ts`, `frontend/tests/apiFetch.test.ts`।
- **Dependencies:** সব আগের issue।
- **Acceptance:** existing 401 tests অপরিবর্তিত pass; নতুন 5xx retry test; typecheck/lint/build/vitest সব pass।
- **Tests:** `apiFetch.test.ts` mở rộng।
- **Risks:** মধ্যম — retry idempotency/ব্যবহারকারী-অভিজ্ঞতা; বাধ্যতামূলক নয়, আলাদা অনুমোদন চাই।

---

## নির্ভরতা গ্রাফ (সংক্ষেপে)

```
A4-1 ─┬─> A4-3 ─┬─> A4-6 (admin)
      │         ├─> A4-7 (storefront)   [A4-5 ও লাগবে]
      │         ├─> A4-8 (account)
      │         └─> A4-9 (community/pay)
A4-2 ──> A4-3
A4-1 ──> A4-5 ──> A4-7
A4-4 (স্বাধীন, ErrorState আছে)
সব ──> A4-10 (ঐচ্ছিক)
```