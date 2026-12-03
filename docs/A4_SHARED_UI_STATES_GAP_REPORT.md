# A-4 শেয়ার্ড UI স্টেটস — Gap Report

**প্রকল্প:** Aura Bell
**টাস্ক:** A-4 Shared UI States — Discovery & Planning
**তারিখ:** 2026-11-30
**অবস্থা:** Planning — কোনো code পরিবর্তন নয়

> ইনভেন্টরি (`A4_SHARED_UI_COMPONENTS_INVENTORY.md`) ভিত্তিক। প্রতিটি gap কোড-যাচাইকৃত, অনুমান নয়।

---

## ১. মূল Gap-সমূহ (এক নজরে)

| # | Gap | প্রভাব | Severity |
|---|---|---|---|
| G1 | `Skeleton`-এর composed variant নেই (list/card/table/detail) | Skeleton শুধু product detail-এ; বাকি সব জায়গায় spinner/text | High |
| G2 | কোনো route-level `loading.tsx` / `error.tsx` নেই (শুধু root) | Server-rendered পেজে route transition-এ loading নেই; সব error root-এ | High |
| G3 | অধিকাংশ পেজ ad-hoc inline loading/empty/error ব্যবহার করে | অসঙ্গত UX, অ্যাক্সেসিবিলিটি অসঙ্গতি | High |
| G4 | কিছু পেজ error **swallow** করে (`.catch(() => setX([]))`) | ব্যবহারকারী বুঝতে পারে না কিছু ভুল হয়েছে | High |
| G5 | inline empty state-এ emoji (🏛️) আইকন হিসেবে | Design rule লঙ্ঘন ("Do not use emojis as icons") | Medium |
| G6 | `EmptyState`-এ `role`/`aria` নেই, illustration নেই | অ্যাক্সেসিবিলিটি ও context-specific বার্তা সীমিত | Medium |
| G7 | API 5xx/network transient retry নেই (শুধু 401) | সাময়িক ব্যর্থতায় ব্যবহারকারী আটকে যায় | Medium |
| G8 | শেয়ার্ড কম্পোনেন্টের কোনো unit test নেই | regression ঝুঁকি | Medium |
| G9 | Context-specific empty message নেই (cart/products/orders/search/admin) | জেনেরিক বার্তা, কম গাইডেড | Low–Medium |

---

## ২. বিস্তারিত Gap বিশ্লেষণ

### G1 — Skeleton variant অনুপস্থিত
- **প্রমাণ:** `ui/skeleton.tsx` কেবল `animate-pulse rounded-md bg-muted` primitive। `Grep` অনুযায়ী শুধু `product-detail-client.tsx`-এ ব্যবহৃত।
- **প্রয়োজন:** `SkeletonList`, `SkeletonCard`, `SkeletonTable`, `SkeletonDetail` (composition, নতুন dependency নয়)।
- **কেন জরুরি:** Server components-এ `Suspense fallback` ও admin list পেজে skeleton হলে layout shift কমে, premium অনুভূতি থাকে।

### G2 — Route-level boundary অনুপস্থিত
- **প্রমাণ:** `Glob frontend/app/**/loading.tsx` → কেবল root; `error.tsx` → কেবল root।
- **প্রয়োজন:** group/segment-ভিত্তিক `loading.tsx` ও `error.tsx` (যেমন `(storefront)`, `(admin)`, `[storeSlug]`, `account`)।
- **কেন জরুরি:** App Router-এ nested `error.tsx` পেজ-লেভেল recovery দেয়; root error পুরো shell প্রতিস্থাপন করে (UX খারাপ)। Duplicate/conflicting error UI এড়াতে স্পষ্ট সীমানা দরকার।

### G3 — অসঙ্গত inline state
- **প্রমাণ:** §৫ inventory-এর "ad-hoc inline" তালিকা (account, storefront home, products, search, floors, community, store-admin, super-admin)।
- **প্রয়োজন:** সব পেজে শেয়ার্ড কম্পোনেন্টে migrate করা।
- **ঝুঁকি:** বড় পরিবর্তন — ছোট ছোট issue-তে ভাগ করা হবে।

### G4 — Error swallow
- **প্রমাণ:** `super-admin/page.tsx` ও `super-admin/stores/page.tsx`-এ `.catch(() => setProducts([]))` / `.catch(() => setStores([]))`।
- **প্রয়োজন:** `ErrorState` দেখানো (message সহ), চাইলে retry।
- **নীতি:** sensitive backend detail কখনো দেখাবে না — শুধু user-friendly বার্তা।

### G5 — Emoji আইকন
- **প্রমাণ:** `[storeSlug]/products/page.tsx:128` → `🏛️`।
- **প্রয়োজন:** `lucide-react` আইকন (আগে থেকেই dependency) দিয়ে প্রতিস্থাপন।

### G6 — EmptyState accessibility/context
- **প্রমাণ:** `ui/empty-state.tsx`-এ `role` নেই; illustration prop নেই।
- **প্রয়োজন:** `role="status"` যোগ, optional illustration, context-specific title/description।

### G7 — Transient retry অনুপস্থিত
- **প্রমাণ:** `lib/api.ts` কেবল 401-এ refresh+retry করে; 5xx/network-এ নয়।
- **প্রয়োজন:** এটি **আচরণগত সিদ্ধান্ত** — A-4-তে `ErrorState`-এর `onRetry` দিয়ে পেজ-লেভেল retry যথেষ্ট। `api.ts`-তে সীমিত (১ বার) 5xx/network retry যোগ করা যেতে পারে, তবে এটি API contract পরিবর্তন নয় — শুধু একটা configurable helper। **সতর্কতা:** এটি ঐচ্ছিক; মূল দায়িত্ব পেজ-লেভেল `onRetry`।

### G8 — টেস্ট অনুপস্থিত
- **প্রমাণ:** `tests/`-এ শেয়ার্ড UI state-এর কোনো test নেই।
- **প্রয়োজন:** নতুন `tests/ui-states.test.tsx` (rendering + a11y + retry callback)।

### G9 — Context-specific empty message
- **প্রয়োজন:** cart, products, orders, search, admin lists — প্রত্যেকের জন্য উপযুক্ত title/description/action। এটি নতুন কম্পোনেন্ট নয়, শুধু সঠিক props ব্যবহার।

---

## ৩. যা Gap **নয়** (verify করা হয়েছে — নতুন বানানো যাবে না)

- `LoadingState`, `EmptyState`, `ErrorState`, `Skeleton` — **আগেই আছে**; পুনরায় লেখা নয়, শুধু সম্প্রসারণ/প্রয়োগ।
- `app/error.tsx`, `app/loading.tsx`, `app/not-found.tsx` — আগেই আছে; root স্তরে সম্পূর্ণ।
- API 401 refresh/retry lifecycle — আগেই সঠিক ও টেস্ট-কভারড (`apiFetch.test.ts`)।
- `lucide-react`, `clsx`, `tailwind-merge` (`cn`) — আগেই dependency; নতুন কিছু লাগবে না।

---

## ৪. অগ্রাধিকার (Priority)

1. **P1 (High):** G1 (skeleton variants), G2 (route-level boundaries), G4 (error swallow fix)।
2. **P2 (Medium):** G3 (page migration — phased), G6 (EmptyState a11y), G7 (retry)।
3. **P3 (Low–Medium):** G5 (emoji), G8 (tests — আসলে P1 থেকে শুরু), G9 (context messages)।

> টেস্ট (G8) কে P1-এর সাথে যুক্ত করা হয়েছে যাতে প্রতিটি নতুন/পরিবর্তিত কম্পোনেন্ট সাথে সাথে কভার হয়।