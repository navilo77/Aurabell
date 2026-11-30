---
id: DOC-AUR-090
title: Aura Bell — End-to-End User Flows Specification
type: design
status: confirmed
version: 2.0
language: Bangla with English technical terms
source: AB-PV-001, AB-SA-001
last_updated: 2026-11-29
---

# Aura Bell — End-to-End User Flows (ব্যবহারকারী প্রবাহ)

> **Reconciliation (2026-11-29, code-verified):** ফ্লো ৭–১১ বাস্তব API-এর সাথে মিলিয়ে দেখা হয়েছে। সংশোধন: (ক) চেকআউট পাথ `POST /orders/checkout` (পুরোনো `POST /checkout` নয়); (খ) `GET /admin/orders/{id}` কোডে **নেই** (শুধু list + `PATCH .../status`) — নিচে চিহ্নিত; (গ) পেমেন্ট শুরু `POST /payments/initiate`। কোনো নতুন ফ্লো যোগ করা হয়নি। 3D মল (ফ্লো ১২) = পরিকল্পিত/অবাস্তবায়িত।

```mermaid
flowchart TD
    Start([গ্রাহকের আগমন]) --> Browse[পণ্য ব্রাউজিং / সার্চ]
    Browse --> Select[ভ্যারিয়েন্ট নির্বাচন: সাইজ/কালার]
    Select --> AddCart[Add to Cart]
    AddCart --> ViewCart[শেয়ার্ড কার্ট পর্যবেক্ষণ]
    ViewCart --> AuthCheck{লগইন আছেন কি?}
    AuthCheck -- না --> Login[দ্রুত ফোন/ইমেইল লগইন বা OTP]
    Login --> Checkout
    AuthCheck -- হ্যাঁ --> Checkout[চেকআউট স্ক্রিন]
    Checkout --> AddressSelect[ডেলিভERY ঠিকানা নির্বাচন]
    AddressSelect --> PaySelect{পেমেন্ট নির্বাচন}
    PaySelect -- ক্যাশ-অন-ডেলিভারি --> PlaceOrder[অর্ডার প্লেস করুন]
    PaySelect -- অনলাইন পেমেন্ট --> Gateway[গেটওয়ে পেমেন্ট সম্পন্ন]
    Gateway --> PlaceOrder
    PlaceOrder --> Split[ব্যাকএন্ড: প্যারেন্ট ও স্টোর অর্ডার তৈরি]
    Split --> Success([সফল অর্ডার নিশ্চিতকরন পেজ])
```

## 7. Authentication Flow (রেজিস্টার/লগইন/OTP/পাসওয়ার্ড রিসেট)

```mermaid
flowchart TD
    subgraph Auth "Authentication Module (POST /api/v1/auth)"
        AuthStart[ফ্লো শুরু]
        Register[রেজিস্টার: POST /auth/register<br/>email + password + full_name + phone]
        Register -->|bcrypt hash| DB[(Supabase DB)]
        Register -->|create JWT tokens| SetCookie[সেট করে cookies: aura_access_token, aura_refresh_token]
        SetCookie --> AuthEnd
        
        Login[লগইন: POST /auth/login]
        Login -->|bcrypt verify| DB
        Login -->|create JWT tokens| SetCookie
        SetCookie --> AuthEnd
        
        RequestOTP[OTP অনুরোধ: POST /auth/otp/request]
        RequestOTP -->|4-digit OTP| SMS_Gateway[SMS Gateway / Email]
        SMS_Gateway --> VerifyOTP[OTP.verify: POST /auth/otp/verify]
        VerifyOTP -->|code valid| SetCookie2[স cookies: aura_access_token, aura_refresh_token]
        SetCookie2 --> AuthEnd
        
        Refresh[রিফ্রেশ: POST /auth/refresh]
        Refresh -->|rotate| SetCookie3[স cookies: new aura_access_token + aura_refresh_token]
        SetCookie3 --> AuthEnd
        
        Logout[লগআউট: POST /auth/logout]
        Logout -->|clear| ClearCookie[হটাবে cookies]
        ClearCookie --> AuthEnd
    end
```

## 8. Logged-in User Dashboard Flow (অ্যাক্টিভ usuario ড্যাশボード: অর্ডার হিস্ট্রি, প্রোফাইল, অ্যাড্রেস)

```mermaid
flowchart TD
    subgraph User "Authenticated User Flow (POST /api/v1/)"
        Me[পروفাইল দেখুন: GET /users/me]
        Me -->|ProfileRead| Profile[পারোফাইল আপডেট: PATCH /users/me]
        
        Addresses[অ্যাড্রেস তালিকা: GET /users/me/addresses]
        Addresses -->|AddressRead list| AddCreate[নতুন অ্যাড্রেস জমা: POST /users/me/addresses]
        AddCreate -->|AddressRead| AddressUpdate[অ্যাড্রেস আপডেট: PATCH /users/me/addresses/{id}]
        AddressUpdate -->|AddressRead| AddressDelete[অ্যাড্রেস ডিলিট: DELETE /users/me/addresses/{id}]
        
        Orders[অর্ডার হিস্ট্রি: GET /orders]
        Orders -->|OrderRead list| OrderDetail[অর্ডার বিস্তার: GET /orders/{id}]
        OrderDetail -->|OrderTimelineEntry list| Timeline[অর্ডার টিমলাইন: GET /orders/{id}/timeline]
    end
```

## 9. Admin Flow (স্টোর ম্যানেজমেন্ট, অর্ডার প্রসেসিং)

```mermaid
flowchart TD
    subgraph Admin "Admin Module (POST /api/v1/admin/)"
        Dashboard[ড্যাশボード stats: GET /admin/dashboard]
        Dashboard -->|AdminDashboardStats| Users[তопольhasználók তালিকা: GET /admin/users]
        Users -->|AdminUserRead| RoleAssign[ক fulfills roles assign: POST /admin/users/{id}/roles]
        RoleAssign -->|RoleRemove| RoleRemove[role remove: DELETE /admin/users/{id}/roles]
        
        OrdersAdmin[অর্ডার তালিকা: GET /admin/orders]
        OrdersAdmin -->|OrderRead| OrderAdminDetails[অর্ডার বিস্তার: GET /admin/orders/{id} — NOT IMPLEMENTED]
        OrderAdminDetails -->|OrderStatusUpdate| StatusUpdate[অর্ডার স্ট্যাটাস আপডেট: PATCH /admin/orders/{id}/status]
        
        Reports[রিপোর্ট: GET /admin/reports/sales]
        Reports -->|AdminSalesReport| Inventory[ইনVENTORY রিপোর্ট: GET /admin/reports/inventory]
    end
```

## 10. Checkout Split-order Flow (মাল্টি-স্টোর অর্ডার লজিক)

```mermaid
flowchart TD
    subgraph Cart "Cart Module (POST /api/v1/cart)"
        GetCart[কার্ট জমা/প Border: GET /cart]
        AddItem[ আইটেম যোগ: POST /cart/{cart_id}/items]
        Preview[চেকআউট 미리চвіт: GET /cart/{id}/checkout-preview]
    end
    
    subgraph Order "Orders Module (POST /api/v1/orders)"
        Place[অর্ডার placement: POST /orders/checkout]
        Place -->|Parent Order| StoreOrders[Store orders per store]
        Place -->|Stock reserv.| StockRes[Stock reservation (15 min TTL)]
        Place -->|Promo| Promo[Promotion redemption]
        Place -->|Status hist.| StatusHist[Status history]
    end
    
    subgraph Pay "Payment Module (POST /api/v1/payments)"
        Initiate[পেমেন্ট শুরু: POST /payments/initiate]
        Initiate -->|PaymentInitiateResponse| Verify[OTP verify: POST /{payment_id}/verify]
    end
    
    CheckoutStart[চেকআউট] --> GetCart
    AddItem --> CheckoutStart
    Preview -->|per-store breakdown| Place
    Place --> Split
    Split --> Initiate
    Initiate --> Verify
    Verify --> Success[সফলতা পেজ]
```

## 11. Passwordless/OTP-only Login Flow (পাসওয়ার্ড-হীন/OTP-মুই লগইন)

```mermaid
flowchart TD
    subgraph Auth "Auth Module (POST /api/v1/auth)"
        OTPReq[OTP অনুরোধ: POST /auth/otp/request]
        OTPReq -->|6-digit code| SMS_Email[SMS/Email delivers OTP]
        SMS_Email --> OTPVerify[OTP verify: POST /auth/otp/verify]
        OTPVerify -->|code valid| SetCookie[স cookies: aura_access_token + aura_refresh_token]
        SetCookie --> Dashboard[ড্যাশボード redirect]
    end
```

## 12. 3D মল এক্সপিরিয়েন্স (ভ)

*(কোনো আলাদা ফ্লো — 3D মলে থেকে 2D স্টোরফ্রন্টে ট্রানজিশন, ত Bengal) as per DOC-AUR-090 v1.0.*
* **3D মল থেকে এন্ট্রি:** `Start` নোড থেকে নতুন ব্রাঞ্চ যোগ করা:
    `Start --> 3D_Mall_Entry[3D মল এন্ট্রি করুন (স্বেচ্ছাসেবিক)]`
* **3D মল নেভিগেশন:** 3D মল এন্ট্রিতে প্রবেশ করলে:
    `3D_Mall_Entry --> 3D_Environment[3D ভার্চুয়াল মল পরিবেশ]
    3D_Environment --> Enter_Store[যে কোনো স্টোর এন্ট্রি এপ্রোচ করুন]
    Enter_Store --> 3D_To_2D_Transition[3D থেকে 2D স্টোরফ্রন্টে ট্রানজিশন]
    3D_To_2D_Transition --> Success([2D স্টোরফ্রন্টে অবতরণ])`
* **3D বিকল্প:** 2D স্টোরিং বিকল্পটি বেছে নিলে:
    `Start --> 2D_Shopping[2D শপিং পছন্দ করুন]
    2D_Shopping --> Browse[পণ্য ব্রাউজিং / সার্চ]
    Browse --> Select[ভ্যারিয়েন্ট নির্বাচন: সাইজ/কালার]
    Select --> AddCart[Add to Cart]
    AddCart --> ViewCart[শেয়ার্ড কার্ট পর্যবেক্ষণ]`
* **মোবাইল সেটিংস:** মোবাইল ডিভাইসে 3D মল এক্সপেরিয়েন্স:
    `3D_Environment --> Mobile_3D_Controls[মোবাইল জয়স্টিক + টাচ কন্ট্রোল]
    Mobile_3D_Controls --> Enter_Store[এপ্রোচ করা যায়]`
