# A-4 শেয়ার্ড UI স্টেটস — Proposed Component Architecture

**প্রকল্প:** Aura Bell
**টাস্ক:** A-4 Shared UI States — Discovery & Planning
**তারিখ:** 2026-11-30
**অবস্থা:** Planning — কোনো code পরিবর্তন নয়

> নীতি: বিদ্যমান `LoadingState`/`EmptyState`/`ErrorState`/`Skeleton`-কে **পুনরায় লেখা নয়**, বরং **সম্প্রসারণ ও একীভূত প্রয়োগ**। কোনো নতুন dependency নয় (`lucide-react`, `clsx`, `tailwind-merge` ইতিমধ্যেই আছে)।

---

## ১. ডিজাইন নীতি (Architecture Rules)

1. **Reuse first:** বিদ্যমান চারটি primitive-ই ভিত্তি। নতুন কম্পোনেন্ট শুধু composition।
2. **No new deps:** শুধু `react`, `next/link`, `lucide-react`, `cn`।
3. **Accessible by default:** loading → `role="status"`+`aria-live`; error → `role="alert"`; empty → `role="status"`; retry → keyboard-focusable `<button>`।
4. **No sensitive data:** কখনো raw backend error/stack UI-তে দেখাবে না; শুধু user-friendly `message`।
5. **No store-specific hardcode:** সব কম্পোনেন্ট generic; store theme CSS variable (`--store-primary`) দিয়ে হয়।
6. **Premium & minimal motion:** শুধু `animate-spin`/`animate-pulse`; অতিরিক্ত animation নয়।
7. **Preserve contracts:** `apiFetch` signature, business logic, API endpoints অপরিবর্তিত।

---

## ২. প্রস্তাবিত কম্পোনেন্ট ট্রি

```
components/ui/
├── loading-state.tsx        (বিদ্যমান — অপরিবর্তিত মূল API)
├── empty-state.tsx          (সম্প্রসারণ: role, illustration)
├── error-state.tsx          (বিদ্যমান — অপরিবর্তিত)
├── skeleton.tsx             (বিদ্যমান primitive)
└── skeleton-variants.tsx    (নতুন: composition, no new dep)
    ├── SkeletonList
    ├── SkeletonCard
    ├── SkeletonTable
    └── SkeletonDetail
```

### ২.১ `skeleton-variants.tsx` (নতুন)
- `SkeletonList({ rows?, className? })` — list item placeholder।
- `SkeletonCard({ className? })` — product/store card placeholder।
- `SkeletonTable({ rows?, cols?, className? })` — admin table placeholder।
- `SkeletonDetail({ className? })` — product detail placeholder।
- সবই `Skeleton` primitive + `cn` দিয়ে গঠিত; নতুন কোনো logic/নেটওয়ার্ক নেই।

### ২.২ `empty-state.tsx` (সম্প্রসারণ)
- `role="status"` যোগ (screen reader-এর জন্য)।
- নতুন optional `illustration?: ReactNode` (icon-এর বদলে বড় illustration; emoji নয়)।
- বাকি API অপরিবর্তিত (backward compatible)।

### ২.৩ Route-level boundaries (নতুন ফাইল, App Router convention)
- `app/(storefront)/loading.tsx` — storefront shell skeleton।
- `app/(storefront)/error.tsx` — storefront-scoped error boundary (root নয়)।
- `app/(admin)/loading.tsx` — admin shell skeleton।
- `app/(admin)/error.tsx` — admin-scoped error boundary।
- (ঐচ্ছিক) `app/(storefront)/[storeSlug]/loading.tsx`, `app/(storefront)/account/loading.tsx` — segment-ভিত্তিক।
- প্রতিটি `error.tsx` শেয়ার্ড `ErrorState` ব্যবহার করবে (root `app/error.tsx`-এর raw markup-এর বদলে একীভূত)।

---

## ৩. ব্যবহারের প্যাটার্ন (Reference)

### Server component (Suspense)
```tsx
import { SkeletonCard } from "@/components/ui/skeleton-variants";
<Suspense fallback={<div className="grid gap-4 sm:grid-cols-3">{[...].map(...<SkeletonCard/>)}</div>}>
  <AsyncContent />
</Suspense>
```

### Client component (manual state)
```tsx
if (loading) return <LoadingState label="Loading products..." />;
if (error)   return <ErrorState title="Couldn't load products" message={error} onRetry={refetch} />;
if (items.length === 0) return <EmptyState icon={<Package/>} title="No products yet" description="..." actionLabel="Add product" actionHref="/store-admin/products/new" />;
```

### Route error boundary
```tsx
"use client";
import { ErrorState } from "@/components/ui/error-state";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title="Something went wrong" message="Please try again." onRetry={reset} />;
}
```

---

## ৪. Context-specific Empty Message ম্যাপিং (G9)

| Context | title | description | action |
|---|---|---|---|
| Cart | "Your cart is empty" | "Browse stores and add items." | "Start shopping" → `/shop` |
| Products (storefront) | "No products found" | "Try adjusting filters or search." | "Clear filters" (ঐচ্ছিক) |
| Orders (account) | "No orders yet" | "Your orders will appear here." | "Start shopping" → `/shop` |
| Search | "No results for …" | "Try a different keyword." | — |
| Admin list | "No items yet" | context-specific | "Create new" → relevant new page |

---

## ৫. API/Retry সিদ্ধান্ত (G7)

- **মূল:** পেজ-লেভেল `ErrorState onRetry={refetch}` — সব পেজে একীভূত।
- **ঐচ্ছিক (A-4-তে সীমিত):** `lib/api.ts`-এ **একবার** 5xx/network retry। এটি একটা ছোট additive helper; `apiFetch` signature ও existing 401 tests অপরিবর্তিত থাকবে। চাইলে এটি আলাদা issue হিসেবে চিহ্নিত, বাধ্যতামূলক নয়।
- sensitive detail কখনো UI-তে নয়।

---

## ৬. কেন এই আর্কিটেকচার

- **কম ঝুঁকি:** নতুন কম্পোনেন্ট = composition; বিদ্যমান API ভাঙে না।
- **একীভূত UX:** সব পেজ একই ভিজ্যুয়াল ভাষা।
- **টেস্টযোগ্য:** ছোট pure কম্পোনেন্ট সহজে unit test করা যায়।
- **SSOT-compliant:** নতুন dependency/schema/API নেই; শুধু frontend presentation।