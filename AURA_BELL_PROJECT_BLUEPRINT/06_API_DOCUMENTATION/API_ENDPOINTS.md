---
id: DOC-AUR-081
title: Aura Bell — Complete API Endpoints Catalog
type: technical
status: confirmed
version: 1.1
language: Bangla with English technical terms
source: AB-SA-001 (Section 5) + code-verified reconciliation 2026-11-29
last_updated: 2026-11-29
---

# Aura Bell — Complete API Endpoints Catalog (এন্ডপয়েন্ট তালিকা)

> **Reconciliation (2026-11-29):** এই তালিকা বাস্তব FastAPI router থেকে যাচাই করা হয়েছে (`backend/app/modules/*/router.py`, prefix `/api/v1`)। পুরোনো ভুল পাথ (যেমন `/api/v1/me`, `/api/v1/checkout`, `/api/v1/payments`, `/api/v1/webhooks/payments/{provider}`) সংশোধন করা হয়েছে। **Authentication = HttpOnly cookie** (`aura_access_token`); Bearer নেই। নিচের প্রতিটি এন্ডপয়েন্ট **কোডে Implemented** (এই সেশনে runtime যাচাই করা হয়নি)।

| মডিউল | মেথড | এন্ডপয়েন্ট | বিবরণ | অথেনটিকেশন / রোল |
|---|---|---|---|---|
| **Auth** | `POST` | `/api/v1/auth/login` | ইমেইল+পাসওয়ার্ড লগইন, cookie সেট | Public |
| | `POST` | `/api/v1/auth/register` | রেজিস্ট্রেশন (profile তৈরি) | Public |
| | `POST` | `/api/v1/auth/otp/request` | OTP/magic link রিকোয়েস্ট (204) | Public |
| | `POST` | `/api/v1/auth/otp/verify` | OTP যাচাই → টোকেন | Public |
| | `POST` | `/api/v1/auth/refresh` | অ্যাক্সেস টোকেন রিফ্রেশ (cookie-primary, body fallback) | Token |
| | `POST` | `/api/v1/auth/logout` | সেশন revoke + cookie clear (204) | Public |
| **Users** | `GET` | `/api/v1/users/me` | বর্তমান প্রোফাইল (roles + store_ids) | Authenticated (নিজে) |
| | `PATCH` | `/api/v1/users/me` | প্রোফাইল আপডেট | Authenticated (নিজে) |
| | `GET/POST` | `/api/v1/users/me/addresses` | ঠিকানা তালিকা / তৈরি | Authenticated (নিজে) |
| | `GET/PATCH/DELETE` | `/api/v1/users/me/addresses/{address_id}` | ঠিকানা দেখা/আপডেট/মুছা | Authenticated (নিজে) |
| **Stores** | `POST` | `/api/v1/stores/` | স্টোর তৈরি (201; `floor_id` শুধু super_admin) | store_manager, super_admin |
| | `GET` | `/api/v1/stores` | স্টোর তালিকা (pagination, status, `format=v2`) | Public |
| | `GET` | `/api/v1/stores/id/{store_id}` | ID দিয়ে স্টোর | Authenticated |
| | `GET` | `/api/v1/stores/{slug}` | স্লাগ দিয়ে স্টোর + active policies | Public |
| | `PUT` | `/api/v1/stores/{store_id}` | স্টোর আপডেট | store_manager (নিজের), super_admin |
| | `DELETE` | `/api/v1/stores/{store_id}` | স্টোর hard delete + policies | store_manager (নিজের), super_admin |
| | `PATCH` | `/api/v1/stores/{store_id}/status` | স্ট্যাটাস active/inactive | store_manager (নিজের), super_admin |
| | `PUT` | `/api/v1/stores/{store_id}/banner` | banner_url আপডেট (⚠ tech debt, §KNOWN_ISSUES) | store_manager (নিজের), super_admin |
| | `POST` | `/api/v1/stores/{store_id}/policies/{return|warranty|terms}` | পলিসি তৈরি (201) | store_manager, super_admin |
| | `GET` | `/api/v1/stores/{store_id}/policies` | পলিসি তালিকা | store_manager, super_admin |
| | `GET` | `/api/v1/stores/{slug}/categories` | স্টোরের ক্যাটাগরি ট্রি | Public |
| **Floors** | `GET` | `/api/v1/floors` | সক্রিয় ফ্লোর তালিকা (pagination) | Public |
| | `GET` | `/api/v1/floors/{slug}` | ফ্লোর বিস্তারিত + active stores | Public |
| | `GET` | `/api/v1/floors/{slug}/stores` | ফ্লোরের active স্টোর | Public |
| **Admin Floors** | `GET` | `/api/v1/admin/floors` | সকল ফ্লোর (inactive সহ, `format=v2`) | super_admin |
| | `POST` | `/api/v1/admin/floors` | নতুন ফ্লোর (201) | super_admin |
| | `GET` | `/api/v1/admin/floors/{floor_id}` | ID দিয়ে ফ্লোর | super_admin |
| | `PATCH` | `/api/v1/admin/floors/{floor_id}` | ফ্লোর আপডেট (deactivate `is_active=false`) | super_admin |
| **Catalog (public)** | `GET` | `/api/v1/products` | প্রোডাক্ট তালিকা (filter/sort/pagination) | Public |
| | `GET` | `/api/v1/products/{product_id}` | প্রোডাক্ট বিস্তারিত (active only) | Public |
| | `GET` | `/api/v1/categories` | পূর্ণ ক্যাটাগরি ট্রি (active) | Public |
| | `GET` | `/api/v1/categories/{category_id}` | ক্যাটাগরি বিস্তারিত | Public |
| | `GET` | `/api/v1/categories/store/{slug}` | স্টোরভিত্তিক ক্যাটাগরি ট্রি | Public |
| **Admin Categories** | `POST` | `/api/v1/admin/categories` | নতুন ক্যাটাগরি (201) | store_manager, super_admin |
| | `GET` | `/api/v1/admin/categories/{category_id}` | ক্যাটাগরি বিস্তারিত | store_manager, super_admin |
| | `PATCH` | `/api/v1/admin/categories/{category_id}` | ক্যাটাগরি আপডেট | store_manager, super_admin |
| | `DELETE` | `/api/v1/admin/categories/{category_id}` | ক্যাটাগরি soft delete (`is_active=false`, 204) | store_manager, super_admin |
| **Admin Products** | `GET` | `/api/v1/admin/products` | তালিকা (manager-এ store_id বাধ্যতামূলক) | store_manager, super_admin |
| | `POST` | `/api/v1/admin/products` | প্রোডাক্ট+ভ্যারিয়েন্ট+ইমেজ (201) | store_manager, super_admin |
| | `GET` | `/api/v1/admin/products/{product_id}` | বিস্তারিত | store_manager, super_admin |
| | `PATCH` | `/api/v1/admin/products/{product_id}` | আপডেট | store_manager, super_admin |
| | `DELETE` | `/api/v1/admin/products/{product_id}` | soft delete (`status='archived'`, 204) | store_manager, super_admin |
| **Cart** | `GET` | `/api/v1/cart` | কার্ট (auth user বা guest session) | Optional |
| | `POST` | `/api/v1/cart/merge-guest` | guest কার্ট user-এ merge (204) | Authenticated |
| | `GET/POST` | `/api/v1/cart/{cart_id}/items` | আইটেম তালিকা / যোগ (201) | Optional (নিজ কার্ট) |
| | `PATCH/DELETE` | `/api/v1/cart/{cart_id}/items/{variant_id}` | পরিমাণ আপডেট / রিমুভ (204) | Optional (নিজ কার্ট) |
| | `GET` | `/api/v1/cart/{cart_id}/checkout-preview` | সার্ভার-সাইড প্রাইস প্রিভিউ | Optional (নিজ কার্ট) |
| **Checkout / Orders** | `POST` | `/api/v1/orders/checkout` | অ্যাটমিক অর্ডার প্লেস (201); COD হলে SMS OTP | Authenticated |
| | `POST` | `/api/v1/orders/{order_id}/verify-cod` | COD OTP যাচাই | Authenticated (মালিক) |
| | `GET` | `/api/v1/orders` | ব্যবহারকারীর অর্ডার তালিকা | Authenticated (নিজে) |
| | `GET` | `/api/v1/orders/{order_id}` | অর্ডার বিস্তারিত | Authenticated (মালিক) |
| | `GET` | `/api/v1/orders/{order_id}/timeline` | স্ট্যাটাস টাইমলাইন | Authenticated (মালিক) |
| | `POST` | `/api/v1/orders/{order_id}/cancel` | বাতিল (PENDING/CONFIRMED) | Authenticated (মালিক) |
| **Admin Orders** | `GET` | `/api/v1/admin/orders` | স্টোর অর্ডার তালিকা | store_manager, super_admin |
| | `PATCH` | `/api/v1/admin/orders/{order_id}/status` | স্ট্যাটাস আপডেট | store_manager, super_admin |
| **Payments** | `POST` | `/api/v1/payments/initiate` | পেমেন্ট শুরু (AmarPay, 201) | Authenticated |
| | `GET` | `/api/v1/payments/{payment_id}` | পেমেন্ট স্ট্যাটাস | Authenticated (মালিক) |
| | `POST` | `/api/v1/payments/{payment_id}/verify` | পেমেন্ট যাচাই | Authenticated (মালিক) |
| | `POST` | `/api/v1/payments/callback/{success|fail|cancel}` | গেটওয়ে callback | Public |
| | `POST` | `/api/v1/payments/ipn` | IPN ওয়েবহুক | Public |
| **Pricing (public)** | `GET` | `/api/v1/pricing/calculate` | BDT মূল্য + প্রমোশন গণনা | Public |
| | `GET` | `/api/v1/pricing/validate` | ক্লায়েন্ট মূল্য যাচাই | Public |
| **Admin Pricing** | `POST/PATCH/DELETE` | `/api/v1/admin/prices[/{price_id}]` | দাম তৈরি/আপডেট/নিষ্ক্রিয় | store_manager, super_admin |
| | `POST/PATCH/DELETE` | `/api/v1/admin/promotions[/{promotion_id}]` | প্রমোশন/কুপন তৈরি/আপডেট/নিষ্ক্রিয় | store_manager, super_admin |
| | `POST/DELETE` | `/api/v1/admin/promotions/{id}/products[/{product_id}]` | প্রমোশনে পণ্য ম্যাপ/আনম্যাপ | store_manager, super_admin |
| | `POST/DELETE` | `/api/v1/admin/promotions/{id}/stores[/{store_id}]` | প্রমোশনে স্টোর ম্যাপ/আনম্যাপ | store_manager, super_admin |
| **Admin (cross-cutting)** | `GET` | `/api/v1/admin/users[/{user_id}]` | ইউজার তালিকা/বিস্তারিত | super_admin |
| | `PATCH` | `/api/v1/admin/users/{user_id}/status` | activate/deactivate (204) | super_admin |
| | `POST/DELETE` | `/api/v1/admin/users/{user_id}/roles` | রোল assign/remove (201/204) | super_admin, admin |
| | `GET` | `/api/v1/admin/roles` | রোল তালিকা | super_admin |
| | `GET` | `/api/v1/admin/dashboard` | ড্যাশবোর্ড stats (manager-এ store-scoped) | Authenticated |
| | `GET` | `/api/v1/admin/reports/sales` | সেলস রিপোর্ট (store-scoped) | Authenticated |
| | `GET` | `/api/v1/admin/reports/inventory` | ইনভেন্টরি সামারি (store-scoped) | Authenticated |
| **Admin Inventory** | `GET/POST` | `/api/v1/admin/inventory/balances/{warehouse_id}/{variant_id}[/adjust]` | স্টক ব্যালেন্স / অ্যাডজাস্ট | store_manager, inventory_manager, super_admin |
| | `POST/GET` | `/api/v1/admin/inventory/reservations[/{id}]` | রিজার্ভেশন তৈরি/তালিকা/বিস্তারিত | inventory_manager, store_manager, super_admin |
| | `POST` | `/api/v1/admin/inventory/reservations/{id}/{consume|release}` | রিজার্ভেশন consume/release | inventory_manager, super_admin |
| | `GET` | `/api/v1/admin/inventory/movements` | লেজার (read-only) | inventory_manager, store_manager, super_admin |
| | `POST/GET/PATCH` | `/api/v1/admin/inventory/batches[/{id}]`, `/serials[/{id}]` | ব্যাচ/সিরিয়াল | inventory_manager / store_manager / super_admin |
| | `GET` | `/api/v1/inventory/stock/{warehouse_id}/{variant_id}` | পাবলিক স্টক | Public |
| **Community** | `GET` | `/api/v1/community/users/{user_id}/profile` | পাবলিক প্রোফাইল | Public |
| | `GET/PATCH` | `/api/v1/community/profile/me` | নিজের প্রোফাইল | Authenticated |
| | `GET/POST` | `/api/v1/community/conversations` | কনভারসেশন তালিকা/তৈরি (201) | Authenticated |
| | `GET` | `/api/v1/community/conversations/{conversation_id}` | কনভারসেশন বিস্তারিত | Member |
| | `GET/POST` | `/api/v1/community/conversations/{conversation_id}/messages` | বার্তা তালিকা/পাঠান (201) | Member |
| | `POST` | `/api/v1/community/conversations/{conversation_id}/read` | রিড স্ট্যাটাস (204) | Member |
| **Health** | `GET` | `/api/v1/health`, `/api/v1/health/ready` | liveness / readiness | Public |

> **ফ্লোর লজিক:** `GET /api/v1/floors` — শুধু `is_active = true` (RLS)। `stores.floor_id` **NOT NULL** (প্রতি স্টোরের জন্য ফ্লোর বাধ্যতামূলক, DEC-FLOOR-019 / ADR-018)। **স্বাভাবিক Floor DELETE API নেই**; deactivation কেবল `PATCH /api/v1/admin/floors/{id}` (`is_active=false`)। `store_count` পাবলিক ফ্লোর রেসপন্সে query-time `COUNT(*)` হিসেবে আসে (কোনো materialized column নেই)।

> **এন্ডপয়েন্ট যা কোডে নেই (planned / table-only):** returns (`return_requests`), support tickets, shipments/couriers, expenses, notifications, audit_logs, outbox, daily_reports — এদের টেবিল/RLS আছে কিন্তু কোনো router/service নেই। এগুলোকে implemented হিসেবে ডকুমেন্ট করা হয়নি।

> **পেমেন্ট প্রোভাইডার:** বাস্তব কোড **AmarPay** ব্যবহার করে। **Owner Decision D6 (2026-11-29):** পেমেন্ট আর্কিটেকচার **provider-independent** — AmarPay = বর্তমানে implemented provider; bKash/SSLCommerz = PLANNED। (পূর্বের bKash/SSLCommerz-vs-AmarPay দ্বন্দ্ব মীমাংসিত।)