# A-4 শেয়ার্ড UI স্টেটস — বর্তমান Shared UI Components Inventory

**প্রকল্প:** Aura Bell (Multi-Store E-commerce)
**টাস্ক:** A-4 Shared UI States — Discovery & Planning (শুধুমাত্র অনুমোদিত)
**তারিখ:** 2026-11-30
**ভাষা:** বাংলা + English technical terms
**অবস্থা:** Discovery complete — কোনো application code পরিবর্তন করা হয়নি

> এই নথিটি `frontend/` কোডবেসের **static inspection** থেকে তৈরি। যেখানে পুরোনো ডকুমেন্টেশন ও বাস্তব কোড ভিন্ন, কোডকে সত্য হিসেবে ধরা হয়েছে। কোনো runtime দাবি এখানে করা হয়নি (নিচের Verification footer দেখুন)।

---

## ১. সারসংক্ষেপ (Executive Summary)

Aura Bell-এ ইতিমধ্যে একটি **প্রাথমিক Shared UI State লেয়ার বিদ্যমান**। অর্থাৎ "কিছুই নেই" ধরে নেওয়া ভুল হবে। মূল চারটি primitive কম্পোনেন্ট আছে: `LoadingState`, `EmptyState`, `ErrorState`, `Skeleton`। তবে এগুলো:

- শুধু কিছু পেজে ব্যবহৃত হয়েছে (অনেক পেজ এখনও ad-hoc inline loading/empty/error দেখায়)।
- `Skeleton`-এর কোনো composed variant (list/card/table/detail) নেই — শুধু একটিমাত্র primitive।
- কোনো route-level `loading.tsx` / `error.tsx` নেই (শুধু root-এ আছে)।
- কোনো unit test নেই যা এই চারটি কম্পোনেন্টের rendering যাচাই করে।

সুতরাং A-4 মূলত **নতুন কিছু আবিষ্কার নয়, বরং বিদ্যমান কম্পোনেন্টকে সম্পূর্ণ করা (skeleton variants, route-level boundaries) এবং সব পেজে একীভূতভাবে প্রয়োগ করা**।

---

## ২. বিদ্যমান Shared UI State কম্পোনেন্ট (frontend/components/ui/)

| কম্পোনেন্ট | ফাইল | Props | Accessibility | অবস্থা | মন্তব্য |
|---|---|---|---|---|---|
| `LoadingState` | `ui/loading-state.tsx` | `label?`, `className?`, `fullscreen?` | `role="status"`, `aria-live="polite"` ✅ | সম্পূর্ণ (প্রাথমিক) | `Loader2` spinner + uppercase label। Fullscreen option আছে। |
| `EmptyState` | `ui/empty-state.tsx` | `icon?`, `title`, `description?`, `actionLabel?`, `actionHref?`, `className?` | কোনো explicit `role` নেই ⚠️ | সম্পূর্ণ (প্রাথমিক) | `next/link` action। Illustration নেই (শুধু icon)। |
| `ErrorState` | `ui/error-state.tsx` | `title?`, `message?`, `onRetry?`, `retryLabel?`, `className?` | `role="alert"` ✅ | সম্পূর্ণ (প্রাথমিক) | Retry button conditional। Sensitive detail দেখায় না (শুধু message prop)। |
| `Skeleton` | `ui/skeleton.tsx` | `className?` (+ HTML attrs, forwardRef) | নেই (decorative) | শুধু primitive ⚠️ | `animate-pulse bg-muted`। কোনো composed variant নেই। |
| `Toaster` / `useToast` | `ui/toast.tsx` | — | (toast system) | সম্পূর্ণ | Global notifications; API error এ ব্যবহৃত হয় না। |

**অন্যান্য UI primitives (স্টেট-নির্দিষ্ট নয়, তবে প্রাসঙ্গিক):** `badge.tsx`, `button.tsx`, `card.tsx`, `dialog.tsx`, `input.tsx`, `tabs.tsx`।

---

## ৩. Route-level Loading / Error / Not-Found ফাইল

| ফাইল | অবস্থা | বিষয়বস্তু |
|---|---|---|
| `app/loading.tsx` | ✅ আছে (root) | Full-screen `Loader2` spinner, gold theme। |
| `app/error.tsx` | ✅ আছে (root) | `"use client"` error boundary; `reset()` + "Return Home"; `console.error(error)` (UI-তে sensitive detail নেই)। শেয়ার্ড `ErrorState` ব্যবহার করে না — raw markup। |
| `app/not-found.tsx` | ✅ আছে (root) | 404 page (Compass icon, Return Home / Explore)。 |
| `app/(storefront)/**/loading.tsx` | ❌ নেই | কোনো segment/group-ভিত্তিক loading নেই। |
| `app/(admin)/**/loading.tsx` | ❌ নেই | নেই। |
| `app/(storefront)/**/error.tsx` | ❌ নেই | group/segment error boundary নেই — সব error root `app/error.tsx`-এ যায়। |
| `app/(admin)/**/error.tsx` | ❌ নেই | নেই। |

**Layout ফাইল যা আছে (error boundary যোগ করে না):** `(storefront)/[storeSlug]/layout.tsx`, `(storefront)/account/layout.tsx`, `(storefront)/shop/layout.tsx`, `(admin)/store-admin/layout.tsx`, `(admin)/super-admin/layout.tsx`।

---

## ৪. API Error Handling ও Retry Behavior (lib/api.ts)

| ফিচার | বিদ্যমান আচরণ | মূল্যায়ন |
|---|---|---|
| Error object | `Error` throw করে; `error.status` (HTTP status) সংযুক্ত; message `detail` → `message` → `API error: <status>` fallback | ✅ পরিষ্কার, sensitive backend detail filter করা |
| 401 handling | `/auth/refresh` → সফল হলে original request **একবার** retry; ব্যর্থ হলে logout + `/login` redirect | ✅ সঠিক auth lifecycle |
| Concurrent 401 | একক shared `refreshPromise` (coalescing) | ✅ |
| Network error | throw হয়, auth-failure হিসেবে গণ্য হয় না, redirect হয় না | ✅ |
| `apiFetchOptional` | non-2xx / refresh-fail হলে `null` return | ✅ |
| 5xx / transient retry | **নেই** — শুধু 401 refresh retry আছে; 5xx বা network-এ কোনো auto-retry/backoff নেই | ⚠️ পেজ-লেভেল retry UI-র উপর নির্ভরশীল |
| Global error surface | নেই — প্রতিটি পেজ localভাবে `try/catch` করে | ⚠️ পেজ-ভেদে অসঙ্গতি (কিছু error swallow করে) |

---

## ৫. কোথায় শেয়ার্ড কম্পোনেন্ট ব্যবহৃত (verified usage)

**শেয়ার্ড কম্পোনেন্ট ব্যবহার করে (ভালো উদাহরণ):**
- `app/(storefront)/account/settings/page.tsx` — `LoadingState` + `ErrorState`
- `app/(storefront)/account/profile/page.tsx` — `LoadingState` + `ErrorState`
- `app/(storefront)/account/addresses/page.tsx` — `LoadingState` + `ErrorState` + `EmptyState`
- `app/(storefront)/checkout/page.tsx` — `LoadingState` + `ErrorState` + `EmptyState`
- `app/(storefront)/shop/cart/page.tsx` — `LoadingState` + `ErrorState` + `EmptyState`
- `app/(storefront)/stores/page.tsx` — `EmptyState`
- `app/(storefront)/categories/page.tsx` — `EmptyState`
- `app/(storefront)/shop/[id]/product-detail-client.tsx` — `Skeleton` (primitive)

**শেয়ার্ড কম্পোনেন্ট ব্যবহার করে না (ad-hoc inline — gap):**
- `app/(storefront)/account/page.tsx` — inline `Loader2` spinner, inline error `div`, inline empty state
- `app/(storefront)/account/orders/page.tsx` — redirect stub + inline spinner
- `app/(storefront)/[storeSlug]/page.tsx` — কোনো loading/empty/error UI নেই (server, `force-dynamic`)
- `app/(storefront)/[storeSlug]/products/page.tsx` — inline empty state (emoji 🏛️ ব্যবহার — design rule লঙ্ঘন), loading নেই
- `app/(storefront)/[storeSlug]/products/[id]/page.tsx` — `notFound()` ব্যবহার করে, loading নেই
- `app/(storefront)/search/page.tsx` — inline spinner (Suspense fallback)
- `app/(storefront)/floors/page.tsx` — inline skeleton + inline empty state
- `app/(storefront)/community/page.tsx` — inline spinner + inline guest/empty state
- `app/(admin)/store-admin/page.tsx` — inline spinner + inline error text + inline "no store"
- `app/(admin)/store-admin/products/page.tsx` — inline spinner + inline error + inline empty
- `app/(admin)/super-admin/page.tsx` — `"Loading..."` text + `"No products"` text; `.catch()` error **swallow** করে
- `app/(admin)/super-admin/stores/page.tsx` — `"Loading..."` text + inline empty; `.catch()` error **swallow** করে

---

## ৬. বিদ্যমান টেস্ট যা এই আচরণ কভার করে

| টেস্ট ফাইল | বিষয় | শেয়ার্ড UI State কভারেজ |
|---|---|---|
| `tests/apiFetch.test.ts` (16 tests) | `apiFetch`/`apiFetchOptional` — 401 refresh, retry, network error, status | ✅ API error/retry behavior |
| `tests/auth-context.test.tsx` (6 tests) | AuthProvider/useAuth | ❌ |
| `tests/password-reset.test.tsx` (5 tests) | Password reset flow (A-3) | ❌ |
| `tests/route-redirects.test.tsx` (8 tests) | Route canonicalization (A-2) | ❌ |
| `e2e/e6-auth-lifecycle.spec.ts`, `e2e/smoke.spec.ts` | Playwright E2E | আংশিক |

**গ্যাপ:** `LoadingState`, `EmptyState`, `ErrorState`, `Skeleton` — কোনোটির জন্যই কোনো unit test নেই। Loading/empty/error rendering, retry action, accessibility (role/aria) — কোনোটিই টেস্ট-কভারড নয়।

---

## ৭. Verification Footer (এই সেশনে যা রান করা হয়েছে)

| যাচাই | কমান্ড | ফলাফল |
|---|---|---|
| TypeScript | `npm run typecheck` (`tsc --noEmit`) | ✅ PASS (কোনো error নেই) |
| Unit tests | `npx vitest run` | ✅ 4 files, **35 tests passed** |
| Static inspection | `Read`/`Grep`/`Glob` | ✅ সম্পন্ন |

> **পুরোনো ডকুমেন্টেশনের সংশোধন:** `PROJECT_STATUS.md`-এর "typecheck FAIL (test-file only)" এবং "vitest declared but not installed" দাবিগুলো আর বর্তমানে সত্য নয় — এই সেশনে typecheck PASS এবং vitest চলছে (35 tests)। এই অসঙ্গতিটি `A4_RISKS_AND_DEPENDENCIES.md`-এ "outside A-4 finding" হিসেবে নথিভুক্ত।