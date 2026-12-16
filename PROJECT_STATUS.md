# AURA BELL — PROJECT STATUS

**প্রকল্প:** Aura Bell (Multi-Store E-commerce: Aura Gadget & Aura Skin Care)  
**আর্কিটেকচার:** Modular Monolith (FastAPI + Supabase PostgreSQL + Next.js)  
**ভার্সন:** 1.3  
**সর্বশেষ আপডেট:** 2026-12-16 (Phase 0 — codebase organization, safe cleanup & Git synchronization)

> **Phase 0 নোট (2026-12-16):** Repository সংগঠন ও নিরাপদ cleanup সম্পন্ন; কোনো feature/architecture পরিবর্তন করা হয়নি। Payment async webhook worker ও migration 020 repository-তে সংরক্ষিত হলেও production-ready দাবি করা হচ্ছে না — 16টি release-readiness task এখনো বাকি। বিস্তারিত প্রমাণ Phase 0 final report-এ।  

> **এই নথির ভিত্তি:** এই স্থিতি-প্রতিবেদন **কোডবেস পরিদর্শন (static inspection) থেকে** তৈরি, শুধুমাত্র পুরোনো দাবি থেকে নয়। যেখানে কোড ও পুরোনো ডকুমেন্টেশন ভিন্ন, কোডকে সত্য হিসেবে ধরা হয়েছে। কোনো runtime যাচাই দাবি করা হয়নি (নিচের Verification Matrix দেখুন)।

---

## বর্তমান অবস্থা (Current State)

`Floor phases 1–4 COMPLETE — Phase 5 (Legacy Migration) LOCKED — Phase 6 NOT STARTED`  
`Platform milestones: M1–M4 COMPLETE — M5 PARTIAL (AmarPay) — M6 PARTIAL (frontend/admin built, launch not verified)`

দুটি সমান্তরাল স্ট্যাটাস কাঠামো আছে — বিভ্রান্তি এড়াতে নিচে দুটোই আলাদা করে দেওয়া হলো:

1. **Master Architecture Phases (Floor implementation)** — `.kilo/plans/aura-bell-master-architecture-plan.md`
2. **Platform Milestones (M1–M6)** — `MILESTONES.md`

---

## A. Master Architecture — Floor Implementation Phases

| Phase | বিষয় | স্থিতি | ভিত্তি |
|-------|-------|--------|--------|
| Phase 1 | Database Foundation (floors, stores.floor_id, RLS, seed) | ✅ COMPLETE | `012_floors_foundation.sql` |
| Phase 2 | Backend Floors API | ✅ COMPLETE | `backend/app/modules/floors/` |
| Phase 3 | Frontend Floor Discovery | ✅ COMPLETE | `/floors`, `/floors/[slug]`, dynamic `[storeSlug]` |
| Phase 4 | Admin Floor Management | ✅ COMPLETE | `/super-admin/floors`, store↔floor assignment |
| Phase 5 | Legacy Migration (`/brand-shops`→`/floors`) | 🔒 LOCKED | 308 redirect live; hardcoded pages removed |
| Phase 6 | Final Regression (E2E/RLS/perf/SEO) | ⏳ NOT STARTED | — |

---

## B. Platform Milestones (M1–M6)

| মাইলস্টোন | শিরোনাম | স্থিতি (code-verified) |
|-----------|-----------|------------------------|
| **M1** | Infrastructure, Database & Auth | ✅ COMPLETE |
| **M2** | Multi-Store Catalog & Pricing Engine | ✅ COMPLETE |
| **M3** | Concurrency-Safe Inventory & Ledger | ✅ COMPLETE |
| **M4** | Shared Cart & Split-Order Checkout | ✅ COMPLETE |
| **M5** | Payment Gateway Adapters & Webhook Reliability | 🟡 PARTIAL — provider-independent architecture APPROVED; AmarPay = current provider; bKash/SSLCommerz PLANNED |
| **M6** | Storefronts, Admin & Production Launch | 🟡 PARTIAL — storefront/admin/cart/checkout UI built; launch/regression NOT verified |

> **পেমেন্ট আর্কিটেকচার (Owner Decision 2026-11-29, D6; implementation 2026-11-30):** পেমেন্ট লেয়ার **provider-independent**। প্রোভাইডার (AmarPay/bKash/SSLCommerz/future) Checkout/Orders/Cart-এর সাথে coupled নয় — Payment Service → Gateway Interface → Provider Adapter → Provider। **AmarPay = বর্তমানে implemented provider** (স্থায়ীভাবে নির্বাচিত নয়); bKash/SSLCommerz = PLANNED (registered placeholders raising `ProviderNotImplementedError`)। **বাস্তব কোডে `base.py` (`PaymentProvider` ABC), `factory.py` (config-driven `create_provider()`), `service.py` (`_get_provider()`), `adapter.py` (`AmarPayGateway`) — interface + factory + config selector IMPLEMENTED।** বাকি: bKash/SSLCommerz বাস্তব adapter + credentials। বিস্তারিত `DECISIONS.md` §D6।

---

## C. সাম্প্রতিক বাস্তবায়ন (Implemented, code-verified)

- **Auth:** HttpOnly cookie auth (`aura_access_token`, `aura_refresh_token`); Bearer fallback **নেই**; JWT **ES256**; `/users/me` এ `roles` + `store_ids`; logout cookies clear করে।
- **Floors:** `floors` টেবিল + `stores.floor_id` nullable FK (ON DELETE SET NULL); **কোনো Floor DELETE API নেই**; deactivation কেবল `is_active=false`; `store_count` query-time `COUNT(*)` হিসেবে গণনা করা হয় (কোনো materialized column/trigger নেই)।
- **Stores:** CRUD (create/list/get-by-id/get-by-slug/update/hard-delete/status/banner/policies); branding = `logo_url`, `primary_color`, `banner_url` (DB-only); কোনো `theme`/multi-color field নেই।
- **Catalog:** categories (tree, soft-delete), products (soft-delete via `status='archived'`), variants (auto SKU), images; `product_attributes` টেবিল আছে কিন্তু dedicated API নেই (variant JSONB হিসেবে handled)।
- **Cart/Checkout/Orders:** shared cart (guest+user), server-side pricing, split orders, COD OTP verify, order timeline/cancel — সব implemented।
- **Payments:** AmarPay (initiate/verify/callbacks/IPN) — implemented (sandbox default)।
- **Community/Chat:** conversations/messages — implemented।
- **Frontend:** dynamic storefront `/{storeSlug}`, `/floors`, `/shop/cart`, `/account`, `/store-admin/*`, `/super-admin/*`, `/community`, `/payment/*`। Legacy `/brand-shops` → 308 → `/floors`।
- **DB:** ৫৫টি টেবিল (মূল ৫০ + floors + কমিউনিটি ৪), ২২টি migration ফাইল।

---

## D. পরিবর্তনের সারসংক্ষেপ (Changes Summary)

1. ✅ M1–M4 সম্পূর্ণ।
2. ✅ Cross-Store Security & Hardening (IDOR fixes, store-scoped auth, RLS)।
3. ✅ Auth Remediation (cookie auth, ES256, Bearer removed, roles/store_ids, offline sync, idempotency)।
4. ✅ Floors foundation + Floor admin/discovery + legacy migration (Phase 1–5)।
5. 🟡 M5 Payments — **provider-independent (D6)**; AmarPay current provider implemented; bKash/SSLCommerz planned; interface/factory + config selector IMPLEMENTED.
6. 🟡 M6 Frontend/Admin — storefront ও admin UI তৈরি; launch/E2E regression যাচাই বাকি।

---

## E. Verification Matrix (যাচাই ম্যাট্রিক্স)

| স্তর | পদ্ধতি | ফলাফল | সূত্র/নোট |
|------|--------|-------|-----------|
| **Static — Frontend build** | `npm run build` | ✅ PASS | FE verification reports (routes generated) |
| **Static — Frontend lint** | `npm run lint` | ✅ PASS (pre-existing warnings) | FE reports |
| **Static — TypeScript** | `tsc` | ⚠️ FAIL (1 error, test-file only) | `tests/apiFetch.test.ts` (vitest not installed); app code compiles |
| **Automated Tests — Backend** | pytest | ⚠️ NOT RUN (this session) | ২৯টি test ফাইল, **৩৩৩টি `def test_`** (raw count); কোনো একক pytest আউটপুটে "325 passed/8 skipped" নেই |
| **Automated Tests — Frontend** | vitest | ⚠️ NOT RUNNABLE | vitest declared but not installed/configured; `.test.ts` mostly placeholders |
| **Automated Tests — E2E** | Playwright | ⚠️ NOT RUN | মাত্র **১টি spec (E6)** বিদ্যমান; "4 E2E (E1–E6)" দাবি কোডে সমর্থিত নয় |
| **Runtime — Database** | live DB | ❌ NOT VERIFIED | এই সেশনে DB query করা হয়নি |
| **Runtime — HTTP/API** | live server | ❌ NOT VERIFIED | এই সেশনে সার্ভার চালানো হয়নি |
| **Runtime — Browser/E2E** | browser | ❌ NOT VERIFIED | চালানো হয়নি |

> **নিয়ম:** static build/lint সফলতা বা পুরোনো test-count দাবিকে runtime verification হিসেবে গণ্য করা হয় না। পুরোনো "144 backend + 4 E2E" এবং "78 tests" হলো ঐতিহাসিক স্ন্যাপশট (floors/community test পরে যোগ হয়েছে); বর্তমান raw test-function সংখ্যা ৩৩৩, কিন্তু এই সেশনে রান করা হয়নি।

---

## F. পরবর্তী পদক্ষেপ (Immediate Next Steps)

1. **Payment (D6 resolved):** provider-independent architecture approved; remaining work = formal `PaymentGateway` interface + provider factory + config-driven selection (planned), and bKash/SSLCommerz adapters (planned).
2. **Owner/Architecture decision:** `super_admin` রোল code/RLS-এ ব্যবহৃত কিন্তু seed-এ নেই (owner/admin আছে) — seed করা হবে নাকি `owner`/`admin` ব্যবহার হবে?
3. Phase 6 Final Regression শুরু করা (E2E, RLS, performance, SEO)।
4. Runtime verification (DB/HTTP/E2E) সম্পন্ন করা।
5. `update_store_banner` প্রযুক্তিগত দেনা সংশোধন (একটি code defect — এখন মেরামত করা হয়নি)।

**রক্ষণাবেক্ষণকারী:** Kilo Code (Autonomous Implementation Agent)