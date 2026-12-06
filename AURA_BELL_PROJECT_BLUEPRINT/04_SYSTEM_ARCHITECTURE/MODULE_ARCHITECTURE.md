---
id: DOC-AUR-061
title: Aura Bell — Backend Module Architecture & Boundaries
type: technical
status: confirmed
version: 1.0
language: Bangla with English technical terms
source: AB-SA-001 (Section 4)
last_updated: 2026-11-29
---

# Aura Bell — Backend Module Architecture (মডিউল আর্কিটেকচার)

FastAPI ব্যাকএন্ডটি মনোলিথ হলেও কোডবেসটি অভ্যন্তরীণভাবে ১৪টি স্বতন্ত্র বিজনেস মডিউলে বিভক্ত। কোনো মডিউল অন্য মডিউলের টেবিল সরাসরি কোয়ারি বা পরিবর্তন করতে পারবে না; শুধুমাত্র পাবলিক সার্ভিস মেথড বা ইভেন্টের মাধ্যমে যোগাযোগ হবে।

> **সিঙ্ক্রোনাইজেশন নোট (2026-11-29):** এই তালিকা বাস্তবায়িত কোডবেস (`backend/app/modules/`) অনুযায়ী হালনাগাদ করা হয়েছে। পূর্বের ১১-মডিউল তালিকায় `identity`, `store`, `catalog`, `order`, `payment`, `fulfillment`, `support`, `reporting` ছিল; বাস্তবে মডিউলগুলো ভিন্ন নামে ও সীমায় বিভক্ত।

## ১৪টি ব্যাকএন্ড মডিউল (বাস্তবায়িত `backend/app/modules/`):

1. **Admin Module (`app.modules.admin`)**: দায়িত্ব: অ্যাডমিন ব্যাকঅফিসের জন্য সারসংক্ষেপ, মেট্রিক্স ও ক্রস-স্টোর অপারেশনস এন্ডপয়েন্ট।
2. **Auth Module (`app.modules.auth`)**: দায়িত্ব: ইউজার অথেনটিকেশন, JWT/সেশন ভ্যালিডেশন ও রোল-ভিত্তিক অ্যাক্সেস (`RBAC`) এনফোর্সমেন্ট।
3. **Users Module (`app.modules.users`)**: দায়িত্ব: ইউজার প্রোফাইল, ঠিকানা বুক ও অ্যাকাউন্ট ম্যানেজমেন্ট।
4. **Stores Module (`app.modules.stores`)**: দায়িত্ব: স্টোর ক্রিয়েশন, স্টোর সেটিংস, ব্র্যান্ডিং (`StoreRead` → `buildStoreConfig()`) ও `stores.floor_id` (**NOT NULL**, প্রতিটি স্টোরের জন্য ফ্লোর বাধ্যতামূলক, DEC-FLOOR-019 / ADR-018) সম্পর্ক।
5. **Floors Module (`app.modules.floors`)**: দায়িত্ব: ফ্লোর (Floor) এনটিটি ও Store-এর সাথে ১:N সম্পর্ক; `stores.floor_id` NOT NULL, স্বাভাবিক Floor DELETE API নেই।
6. **Categories Module (`app.modules.categories`)**: দায়িত্ব: ক্যাটাগরি হায়ারার্কি ও ক্যাটালগ শ্রেণিবিন্দন।
7. **Products Module (`app.modules.products`)**: দায়িত্ব: প্রোডাক্টস, ভ্যারিয়েন্টস, ইমেজ ও বিশেষ অ্যাট্রিবিউটস (Warranty/Expiry/Batch)।
8. **Pricing Module (`app.modules.pricing`)**: দায়িত্ব: সার্ভার-সাইড প্রাইস ক্যালকুলেশন, ডিসকাউন্ট/কুপন ভ্যালিডেশন ও কার্ট টোটাল ভেরিফিকেশন।
9. **Inventory Module (`app.modules.inventory`)**: দায়িত্ব: রিয়েলটাইম স্টক ব্যালেন্স (`inventory_balances`), অ্যাটমিক রিজার্ভেশন এবং ইমিউটেবল স্টক লেজার (`stock_movements`)।
10. **Cart Module (`app.modules.cart`)**: দায়িত্ব: শেয়ার্ড শপিং কার্ট সেশন, আইটেম যোগ/বিয়োগ এবং মাল্টি-স্টোর কার্ট ভ্যালিডেশন।
11. **Orders Module (`app.modules.orders`)**: দায়িত্ব: প্যারেন্ট অর্ডার তৈরি, স্টোরভিত্তিক স্প্লিট অর্ডার জেনারেশন এবং অর্ডার আইটেম স্ন্যাপশট সংরক্ষণ।
12. **Payments Module (`app.modules.payments`)**: দায়িত্ব: সিওডি অর্ডার ট্র্যাকিং, অনলাইন পেমেন্ট এডাপ্টার এবং ক্রিপ্টোগ্রাফিক ওয়েবহুক সিগনেচার যাচাই।
13. **Community Module (`app.modules.community`)**: দায়িত্ব: গ্রাহক কমিউনিটি/রিভিউ ও সামাজিক এনগেজমেন্ট (মাইগ্রেশন `006_community.sql`)।
14. **Health Module (`app.modules.health`)**: দায়িত্ব: লাইভनेस/রিডিনেস হেলথ চেক ও প্ল্যাটফর্ম স্ট্যাটাস এন্ডপয়েন্ট।

> **নোট:** পূর্বের পরিকল্পনায় থাকা `order`, `payment`, `fulfillment`, `support`, `reporting` মডিউলগুলো বাস্তব কোডবেসে ভিন্ন নাম/সীমায় বিদ্যমান (যেমন `orders`, `payments`)। ফুলফিলমেন্ট/সাপোর্ট/রিপোর্টিং এখন `orders` ও `admin` মডিউলের অংশ হিসেবে বিবেচিত।
