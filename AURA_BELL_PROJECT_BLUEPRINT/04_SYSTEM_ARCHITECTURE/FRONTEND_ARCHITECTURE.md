---
id: DOC-AUR-062
title: Aura Bell — Frontend Architecture (Next.js & TypeScript)
type: technical
status: confirmed
version: 1.2
language: Bangla with English technical terms
source: AB-SA-001 (Section 11)
last_updated: 2026-11-29
---

# Aura Bell — Frontend Architecture (ফ্রন্টএন্ড আর্কিটেকচার)

## ১. ফ্রন্টএন্ড ওভারভিউ
Next.js 14+ (App Router) ব্যবহার করে প্ল্যাটফর্মের গ্রাহক ও এডমিন ইন্টারফেস নির্মিত হবে।

### প্রস্তাবিত ডিরেক্টরি কাঠামো:
```text
frontend/
├── app/
│   ├── (storefront)/             # কাস্টমার ফেসিং স্টোরফ্রন্ট
│   │   ├── [storeSlug]/          # ডাইনামিক স্টোর রুট: /{storeSlug} → resolveStoreBySlug()
│   │   │   └── page.tsx          # StoreHomePage (storeSlug param → GET /api/v1/stores/{slug})
│   │   ├── cart/                 # শেয়ার্ড কার্ট পেজ
│   │   ├── checkout/             # ইউনিফাইড চেকআউট পেজ
│   │   ├── account/              # কাস্টমার প্রোফাইল ও অর্ডার হিস্ট্রি
│   │   └── search/               # সার্চ পেজ
│   ├── (admin)/                  # এডমিন ব্যাকঅফিস পোর্টাল
│   │   ├── dashboard/
│   │   ├── orders/
│   │   ├── inventory/
│   │   └── reports/
│   └── api/                      # নেক্সট.জেএস বিএফএফ (BFF / Proxy) রাউটস
│       └── stores/               # APIs: GET /api/v1/stores/{slug}, POST /admin/stores
├── components/                   # রিইউজেবল ইউআই কম্পোনেন্টস
├── lib/                          # এপিআই ক্লায়েন্ট, ফরম্যাটার ও ইউটিলিটি
│   └── store-resolver.ts         # resolveStoreBySlug() → storeSlug param
├── styles/                       # Tailwind CSS গ্লোবাল স্টাইলিং
```

---

## ৩. ডাইনামিক স্টোর রাউটিং ও ডেটা-চালিত ব্র্যান্ডিং (বাস্তবায়িত)

### ৩.১ ডাইনামিক স্টোর রাউট (Storefront Route)
স্টোরফ্রন্ট কেবল একটি ডাইনামিক রুট ব্যবহার করে: `/{storeSlug}` → `(storefront)/[storeSlug]/page.tsx`

- **রাউট পারামিটার**: `storeSlug` (string) — স্টোরের অনন্য স্লাগ (যেমন `aura-gadget`, `aura-skin-care`)
- **রেজোলভেশন**: `resolveStoreBySlug(storeSlug)` ফাংশন (`lib/store-resolver.ts`) ব্যবহার করে:
  1. `GET /api/v1/stores/{storeSlug}` কল করে `StoreRead` পায়
  2. `StoreRead` থেকে `buildStoreConfig()` তৈরি করে UI-রিডি কনফিগ প্রদান করে
- **SEO**: সার্ভার-সাইড রেন্ডারড (SSR) `force-dynamic` — প্রতিটি রিকোয়েস্টে ফ্রেশ ডেটা

> **নোট:** কোনো হার্ডকোডেড স্টোর পাথ নেই (পুরানো `best-gadget/`, `aura-skin-care/` ডিরেক্টরি অস্তিত্বहीন)।

### ৩.২ ডেটা-চালিত ব্র্যান্ডিং (Data-Driven Branding)
স্টোর ব্র্যান্ডিং সম্পূর্ণ `StoreRead` থেকে আসে — কোনো ফলব্যাক ম্যাপ বা কনস্ট্যান্ট নেই:

| StoreRead ফিল্ড | UI ব্যবহার |
|---|---|
| `primary_color` | CSS variable `--store-primary` (gradient banner, badge, accent) |
| `name` | Store banner title (`{store.name} Official Boutique`) |
| `description` | Banner subtitle (`{store.description ?? "Explore our curated collection."}`) |
| `logo_url` | Logo display (যদি থাকে) |

**ইমপ্লিমেন্টেশন (StoreHomePage.tsx):**
```tsx
const store = await resolveStoreBySlug(params.storeSlug);
// Inline style uses store.primary_color as CSS variable
<div style={{ "--store-primary": store.primary_color ?? "#d4af37" }}>
  <h3>{store.name} Official Boutique</h3>
  <p style={{ color: store.primary_color }}>{store.description}</p>
</div>
```

**পুরানো অস্তিত্বহীন প্যাটার্ন:**
- ❌ `STORE_SLUG_MAP` — নেই
- ❌ `FALLBACK_TAGLINES` — নেই  
- ❌ `FALLBACK_DESCRIPTIONS` — নেই
- ✅ সব ব্র্যান্ডিং `StoreRead` → `buildStoreConfig()` → UI

### ৩.৩ নেস্টেড ক্যাটাগরি/প্রোডাক্ট রাউট
- `/{storeSlug}/categories/[slug]` → ক্যাটাগরি পেজ
- `/{storeSlug}/products/[id]` → প্রোডাক্ট ডিটেইল পেজ
- উভয়ই একই `storeSlug` রেজোল্ভেশন ব্যবহার করে

### হাইব্রিড লোকাল-ফাস্ট লেয়ার (টার্গেট আর্কিটেকচার)
ক্লায়েন্ট-সাইড ডেটা ফ্লো নিচের লেয়ার অনুযায়ী বসবে:

```text
UI / Components
      ↓
Client State (Zustand/Context)
      ↓
Local Cache / IndexedDB
      ↓
Sync / Mutation Queue
      ↓
API Layer
      ↓
FastAPI
```

### Client State
জুস্ত্যান্ড/কন্টেক্সট ভিত্তিক ক্লায়েন্ট স্টেট আর্কিটেকচার বজায় থাকবে। শপিং কার্ট এবং ক্লায়েন্ট সেশন স্টেট ম্যানেজ করা হবে।

### Local Persistence (Target)
IndexedDB ক্লায়েন্ট-সাইড লোকাল ক্যাশ/পারসিস্টেন্স লেয়ার হিসেবে ব্যবহার হবে। ক্যাশড ক্যাটালগ, প্রোডাক্ট ডিটেইলস, কার্ট ড্রাফট, wishlist/recently viewed এবং পেন্ডিং মিউটেশন কিউ এখানে রাখা যেতে পারে।

### Offline-Capable Data
ক্যাশড ক্যাটালগ ব্রাউজিং, ক্যাশড প্রোডাক্ট ডিটেইলস, কার্ট ড্রাফট, wishlist/recently viewed পোল-এ নিরাপদ লোকাল অপারেশন অফলাইন-সক্ষম হতে পারে।

### Optimistic UI
কার্টে আইটেম বাড়ানো বা কমানোর মতো নিরাপদ ইউজার ইন্টারঅ্যাকশনের ক্ষেত্রে অপটিমিস্টিক আপডেট থাকবে।

### Mutation Queue (Target)
অফলাইন-সক্ষম মিউটেশন পেন্ডিং স্টেট হিসেবে কিউ করা যাবে এবং অনলাইন হলে সার্ভারের সাথে সিঙ্ক হবে। রিট্রাই/রিকনসিলিয়েশন কনসেপচুয়ালি ডকুমেন্ট করা হবে, কিন্তু এক্সাক্ট অ্যালগরিদম ফাইনালাইজ করা হবে না।

### Server-Required Operations (Authoritative)
নিচের bijনেস-ক্রিটিক্যাল অপারেশনের চূড়ান্ত প্রাধিকার সার্ভারে থাকে:
- চূড়ান্ত চেকআউট
- পেমেন্ট
- চূড়ান্ত মূল্য ভ্যালিডেশন
- চূড়ান্ত স্টক ভ্যালিডেশন
- চূড়ান্ত অর্ডার কনফার্মেশন
- অথরিটেটিভ অর্ডার স্টেট

### Current Implementation vs Target
বর্তমান ইমপ্লিমেন্টেশনে IndexedDB ক্লায়েন্ট-সাইড লোকাল ক্যাশ/পারসিস্টেন্স লেয়ার ইমপ্লিমেন্ট করা হয়েছে, মিউটেশন কিউ (`drainPromise` লক, অ্যাকাউন্ট-স্কোপড মিউটেশন, idempotency কী হেডার, ব্যাকঅফ+জিটার, ডেড-লেটার) এবং অফলাইন সিঙ্ক ইমপ্লিমেন্ট করা হয়েছে। লোকালস্টোরেজ-বেসড টোকেন স্টোরেজ বাদ দিয়ে HTTPOnly কুকি (`aura_access_token`, `aura_refresh_token`) ব্যবহার করা হচ্ছে।

হাইব্রিড লোকাল-ফাস্ট টার্গেট আর্কিটেকচার ইমপ্লিমেন্টেশন গ্যাপ সমাধান করা হয়েছে।

Server Components এসইও এবং দ্রুত ফার্স্ট কন্টেন্টফুল পেইন্ট (FCP) এর জন্য প্রোডাক্ট লিস্টিং ও ক্যাটাগরি পেজ সার্ভারে রেন্ডার হবে।
