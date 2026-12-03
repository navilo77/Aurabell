# A-4 শেয়ার্ড UI স্টেটস — Risks ও Dependency Report

**প্রকল্প:** Aura Bell
**টাস্ক:** A-4 Shared UI States — Discovery & Planning
**তারিখ:** 2026-11-30
**অবস্থা:** Planning — কোনো code পরিবর্তন নয়

---

## ১. ঝুঁকি (Risks)

| # | ঝুঁকি | সম্ভাবনা | প্রভাব | প্রশমন (Mitigation) |
|---|---|---|---|---|
| R1 | inline state সরাতে গিয়ে pagination/filter/business logic ভাঙা | মধ্যম | High | ছোট issue; প্রতিটি page-এ logic অপরিবর্তন রেখে শুধু presentation বদল; Vitest regression |
| R2 | route error boundary duplicate/conflicting UI | মধ্যম | Medium | group ও root-এর scope স্পষ্ট; root `app/error.tsx` অপরিবর্তিত |
| R3 | server component-এ `force-dynamic`/Suspense আচরণ পরিবর্তন | মধ্যম | Medium | `export const dynamic` বজায়; Suspense fallback-এ skeleton |
| R4 | payment flow-এ ভুল পরিবর্তন | কম | High | A4-9 আলাদা issue; flow logic অক্ষত; শুধু UI state |
| R5 | অতিরিক্ত animation/regression (premium UX নষ্ট) | কম | Medium | শুধু spin/pulse; নতুন animation নয় |
| R6 | sensitive error leak | কম | High | ErrorState শুধু user-friendly `message`; raw error কখনো নয় |
| R7 | নতুন dependency/install হয়ে যাওয়া | কম | Medium | আগেই সব dep আছে; কোনো install নয় |
| R8 | test না লিখে দ্রুত migrate | মধ্যম | Medium | A4-3 আগে; প্রতি issue-এ test বাধ্যতামূলক |

---

## ২. নির্ভরতা (Dependencies)

### ২.১ Code dependencies (আগে থেকেই আছে — নতুন নয়)
- `react`, `next/link` — আছে।
- `lucide-react` — আইকন (আছে)।
- `clsx` + `tailwind-merge` (`cn` in `lib/utils.ts`) — আছে।
- Vitest + jsdom — configured ও চলছে (এই সেশনে 35 tests pass)।

### ২.২ Issue dependencies
- A4-1, A4-2 → A4-3 → (A4-6, A4-7, A4-8, A4-9)।
- A4-1 → A4-5 → A4-7।
- A4-4 স্বাধীন (ErrorState আগেই আছে)।
- সব → A4-10 (ঐচ্ছিক)।

### ২.৩ ব্লকিং/অনুমোদন
- **কোনো issue অনুমোদিত নয়।** A-4 Implementation শুরু করতে Owner-এর explicit অনুমোদন লাগবে (বিশেষত A4-1)।
- A4-10 (API retry) আলাদা অনুমোদন চায় (API helper পরিবর্তন)।

---

## ৩. A-4-এর বাইরের ফাইন্ডিং (นอก scope — ঠিক করা হয়নি)

> নিচের সবগুলো শুধু নথিভুক্ত; A-4-এ ঠিক করা হবে না। Owner/আলাদা টাস্ক-এ যাবে।

1. **PROJECT_STATUS.md অসঙ্গতি:** "typecheck FAIL (test-file only)" ও "vitest not installed" দাবি বর্তমানে ভুল। এই সেশনে `npm run typecheck` PASS এবং `npx vitest run` 35 tests PASS। (সংশোধনের জন্য আলাদা অনুমোদন দরকার।)
2. **Duplicate routes:** `/cart` vs `/shop/cart`, `/shop` vs storefront listing (route inventory-এও চিহ্নিত)। A-2 canonicalization-এর অংশ, A-4 নয়।
3. **Emoji আইকন (G5):** `[storeSlug]/products/page.tsx:128` — A4-7-এ ঠিক হবে (A-4 অন্তর্ভুক্ত)।
4. **Error swallow (G4):** super-admin পেজে `.catch(()=>[])` — A4-6-এ ঠিক হবে (A-4 অন্তর্ভুক্ত)।
5. **`update_store_banner` runtime defect:** `docs/KNOWN_ISSUES.md`-এ OPEN — backend, A-4-এর বাইরে।
6. **Verification debt:** runtime DB/HTTP/E2E যাচাই বাকি (KNOWN_ISSUES) — A-4-এর বাইরে।

---

## ৪. নিশ্চিতকরণ (এই সেশনে)

- ✅ কোনো application code পরিবর্তন হয়নি।
- ✅ কোনো DB migration/schema/API/auth/payment পরিবর্তন হয়নি।
- ✅ কোনো dependency install হয়নি।
- ✅ কোনো commit/push হয়নি।
- ✅ শুধু `docs/`-এ ৭টি planning নথি তৈরি হয়েছে।
- ✅ `typecheck` ও `vitest` শুধু **পঠন/যাচাই** হিসেবে চালানো হয়েছে (কোনো mutation নয়)।