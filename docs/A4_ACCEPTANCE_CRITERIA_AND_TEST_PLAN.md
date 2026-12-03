# A-4 শেয়ার্ড UI স্টেটস — Acceptance Criteria ও Test Plan

**প্রকল্প:** Aura Bell
**টাস্ক:** A-4 Shared UI States — Discovery & Planning
**তারিখ:** 2026-11-30
**অবস্থা:** Planning — কোনো code পরিবর্তন নয়

---

## ১. সামগ্রিক Acceptance Criteria (A-4 Module)

1. চারটি শেয়ার্ড কম্পোনেন্ট (`LoadingState`, `EmptyState`, `ErrorState`, `Skeleton` + variants) বিদ্যমান ও একীভূত।
2. সব P1 পেজ শেয়ার্ড কম্পোনেন্ট ব্যবহার করে; কোনো inline duplicate state নেই।
3. কোনো error swallow নেই (`.catch(()=>[])` বাদ) — ব্যবহারকারী স্পষ্ট error + retry পায়।
4. route-level `loading.tsx`/`error.tsx` (storefront + admin) আছে; root shell অক্ষত থাকে।
5. কোনো sensitive backend detail UI-তে প্রকাশ পায় না।
6. কোনো নতুন dependency, schema, API, auth, payment পরিবর্তন নেই।
7. emoji আইকন নেই (G5)।
8. সব test (Vitest), typecheck, lint, production build পাস করে।

---

## ২. Issue-ভিত্তিক Acceptance (সারসংক্ষেপ)

| Issue | Acceptance (মূল) |
|---|---|
| A4-1 | চারটি skeleton variant render হয়, নতুন dep নেই |
| A4-2 | `EmptyState` role=status + ঐচ্ছিক illustration; backward compatible |
| A4-3 | vitest-এ সব UI state test pass; role/aria/retry assert |
| A4-4 | group error boundary শুধু নিজের scope-এ; retry কাজ করে |
| A4-5 | route transition-এ skeleton; layout shift কমে |
| A4-6 | admin পেজে শেয়ার্ড কম্পোনেন্ট; error swallow নেই |
| A4-7 | storefront discovery পেজে শেয়ার্ড কম্পোনেন্ট; emoji নেই |
| A4-8 | account/orders শেয়ার্ড কম্পোনেন্ট; বাংলা বার্তা অক্ষত |
| A4-9 | community/payment শেয়ার্ড কম্পোনেন্ট; flow অক্ষত |
| A4-10 (ঐচ্ছিক) | 5xx retry + সব regression pass |

---

## ৩. Test Strategy

### ৩.১ Unit Tests (Vitest — `frontend/tests/ui-states.test.tsx`)
- **Loading render:** `LoadingState` → `role="status"`, `aria-live="polite"`, label দেখায়।
- **Empty render:** `EmptyState` → title/description/action; `role="status"`; illustration থাকলে দেখায়।
- **Error render:** `ErrorState` → `role="alert"`, title/message; sensitive raw error দেখায় না।
- **Retry behavior:** `onRetry` থাকলে button click-এ callback একবার চলে।
- **Skeleton variants:** প্রতিটি variant render হয় (container/item count)।
- **Accessibility basics:** role/aria উপস্থিত; retry button keyboard-focusable (`<button>`)।

### ৩.২ Route-level Error Handling
- group `error.tsx` শুধু সংশ্লিষ্ট segment-এ দেখা যায় (root নয়) — manual/E2E যাচাই।
- `reset()` retry কাজ করে।

### ৩.৩ Regression Tests
- বিদ্যমান `apiFetch.test.ts` (16), `auth-context` (6), `password-reset` (5), `route-redirects` (8) — সব অপরিবর্তিত pass (মোট ≥35)।
- নতুন UI state test যুক্ত হলে মোট সংখ্যা বাড়ে; কোনো পুরোনো test ভাঙবে না।

### ৩.৪ Verification Commands (প্রতিটি issue-এর শেষে)
| ধাপ | কমান্ড | প্রত্যাশা |
|---|---|---|
| TypeScript | `npm run typecheck` | PASS |
| Lint | `npm run lint` | PASS (pre-existing warnings ছাড়া) |
| Unit | `npx vitest run` | সব pass |
| Build | `npm run build` | PASS |

> এই চারটি কমান্ড `frontend/`-এ চলে। A-4-তে কোনো নতুন test framework যোগ নয় — Vitest ইতিমধ্যেই configured ও চলছে।

---

## ৪. Coverage সারসংক্ষেপ

| আচরণ | পূর্বে | A-4-এর পর |
|---|---|---|
| Loading render | ❌ | ✅ unit |
| Empty render | ❌ | ✅ unit |
| Error render | ❌ | ✅ unit |
| Retry callback | আংশিক (apiFetch) | ✅ unit |
| Route error boundary | ❌ | ✅ manual/E2E |
| Accessibility (role/aria) | ❌ | ✅ unit |
| Existing regression | ✅ 35 | ✅ অক্ষত |
| typecheck/lint/build | ✅ | ✅ |