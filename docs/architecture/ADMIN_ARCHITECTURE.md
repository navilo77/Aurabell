# Aura Bell — Admin Architecture

> **Document Status**: Phase 1 Design Only — No Implementation
>
> **Based on**: Phase 0 Verification (completed), Repository Baseline `auth-remediation-cookie`

---

## 1. Executive Summary

This document defines the target Admin Architecture for Aura Bell. It captures the approved architectural decisions, the current implementation state verified in Phase 0, and the target design for a coherent dual-admin system.

**Core Principle**: Two separate admin experiences (`/store-admin` and `/super-admin`) operating on shared foundations — not a merged dashboard.

---

## 2. Approved Architectural Decisions

| Decision | Summary |
|----------|---------|
| **A** | Maintain two separate admin experiences: Store Admin (`/store-admin`) and Super Admin (`/super-admin`). Do not merge. |
| **B** | Super Admin can access **both** admin areas. Store Admin remains restricted to its authorized store. Super Admin actions in Store Admin retain Super Admin identity in audit logs. |
| **C** | Both admin experiences share a coherent architecture: authentication, permissions, API conventions, reusable UI components, error handling, logging, audit infrastructure, validation, and backend services where appropriate. |
| **D** | Modular feature architecture: 14 planned modules (Dashboard, Products, Orders, Inventory, Customers, Coupons, Notifications, Analytics, Search, Stores, Subscriptions, Support, Audit, Settings). |
| **E** | Future Feature Management: design minimum extension points only. No implementation, UI, database tables, or marketplace. |
| **F** | Phase 1 scope: **Architecture Design + Documentation only**. No code implementation. |

---

## 3. Current Architecture (Verified Phase 0)

### 3.1 Frontend Structure

```
frontend/
├── app/
│   ├── (admin)/
│   │   ├── store-admin/
│   │   │   ├── layout.tsx              # RoleGuard(STORE_ADMIN_ROLES) + AdminShell
│   │   │   ├── page.tsx                # Dashboard
│   │   │   ├── orders/page.tsx         # Order list (with pagination)
│   │   │   ├── products/page.tsx       # Product list (with pagination)
│   │   │   ├── products/new/page.tsx
│   │   │   ├── products/[id]/edit/page.tsx
│   │   │   ├── settings/page.tsx
│   │   │   └── MISSING: orders/[id]/page.tsx
│   │   ├── super-admin/
│   │   │   ├── layout.tsx              # RoleGuard(SUPER_ADMIN_ROLES) + Header + SuperAdminNav
│   │   │   ├── page.tsx                # Dashboard
│   │   │   ├── catalog/page.tsx        # Global catalog (NO pagination)
│   │   │   ├── floors/page.tsx
│   │   │   ├── floors/new/page.tsx
│   │   │   ├── floors/[id]/edit/page.tsx
│   │   │   ├── stores/page.tsx
│   │   │   ├── stores/new/page.tsx
│   │   │   ├── stores/[id]/edit/page.tsx
│   │   │   ├── users/page.tsx
│   │   │   └── MISSING: stores/[id]/page.tsx
│   ├── forgot-password/page.tsx
│   ├── reset-password/page.tsx
│   └── middleware.ts                   # JWT cookie validation (aura_access_token)
├── components/
│   ├── role-guard.tsx                  # Returns null while loading; blank on unauthorized (DEFECT)
│   ├── admin-shell.tsx                 # Store Admin navigation wrapper
│   ├── super-admin-nav.tsx             # Super Admin navigation
│   ├── header.tsx
│   └── ui/ (LoadingState, ErrorState, EmptyState)
├── lib/
│   ├── roles.ts                        # STORE_ADMIN_ROLES, SUPER_ADMIN_ROLES
│   ├── api.ts                          # apiFetch wrapper
│   └── types.ts
└── hooks/
    └── use-store-context.tsx           # Store-scoped context
```

### 3.2 Backend Structure

```
backend/
├── app/
│   ├── modules/
│   │   ├── admin/router.py             # Admin endpoints (require_role)
│   │   ├── auth/router.py              # Auth + password reset
│   │   ├── cart/router.py
│   │   ├── categories/router.py
│   │   ├── community/router.py
│   │   ├── floors/router.py
│   │   ├── health/router.py
│   │   ├── inventory/router.py
│   │   ├── orders/router.py            # GET /admin/orders (v2 pagination), /orders/{id}, /timeline
│   │   ├── payments/router.py
│   │   ├── pricing/router.py
│   │   ├── products/router.py          # GET /admin/products (v2 pagination)
│   │   ├── stores/router.py            # GET /stores, /stores/{id}, PUT /stores/{id}
│   │   └── users/router.py
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   └── security.py                 # require_role(), JWT verification
│   └── main.py
└── supabase/
    └── migrations/                     # 24 migrations, RLS on 53/54 tables
```

### 3.3 Key Verified Gaps (Phase 0)

| Finding | Priority | Status |
|---------|----------|--------|
| RoleGuard renders blank `null` for unauthorized authenticated users (no redirect/message) | P1 | Partially Verified |
| Frontend blocks `super_admin` from Store Admin despite backend permission | P1 | Confirmed |
| `user_community_profiles` has no RLS enablement | P2 | Confirmed |
| Missing `/store-admin/orders/[id]` detail page | P2 | Confirmed |
| Missing `/super-admin/stores/[id]` view page | P2 | Confirmed |
| Super Admin catalog fetches all products without pagination | P2 | Confirmed |
| Password reset tests are render-only | P2 | Partially Verified |
| Layout divergence: AdminShell vs Header+SuperAdminNav | P3 | Confirmed |
| Broken "View" links referencing missing routes | P3 | Confirmed |

---

## 4. Target Architecture

### 4.1 High-Level Diagram

```mermaid
flowchart TB
    subgraph FE["Frontend (Next.js 14)"]
        direction TB
        
        subgraph SA["Store Admin (/store-admin)"]
            SA_Layout[StoreAdminLayout<br/>RoleGuard(STORE_ADMIN_ROLES)]
            SA_Shell[AdminShell<br/>Shared Nav Components]
            SA_Pages[Dashboard, Orders, Products, Settings]
            SA_Context[useStoreContext<br/>Store-scoped]
        end
        
        subgraph SUA["Super Admin (/super-admin)"]
            SUA_Layout[SuperAdminLayout<br/>RoleGuard(SUPER_ADMIN_ROLES)]
            SUA_Header[Header Component]
            SUA_Nav[SuperAdminNav<br/>Sidebar Navigation]
            SUA_Pages[Dashboard, Catalog, Floors, Stores, Users]
        end
        
        subgraph Shared_FE["Shared Frontend Infrastructure"]
            RoleGuard[RoleGuard Component<br/>FIX: loading indicator + unauthorized redirect]
            Auth[midddleware.ts<br/>JWT Cookie Validation]
            API[apiFetch Wrapper]
            UI[UI Components<br/>LoadingState, ErrorState, EmptyState]
            Types[Shared Types]
            Hooks[Shared Hooks]
        end
    end
    
    subgraph BE["Backend (FastAPI)"]
        direction TB
        
        subgraph Auth["Authentication & Authorization"]
            JWT[JWT Verification<br/>aura_access_token cookie]
            RequireRole[require_role()<br/>Role + Store Scoping]
            ServiceRole[Supabase Service Role<br/>Admin Operations]
        end
        
        subgraph Routers["Module Routers"]
            AdminR[Admin Router]
            AuthR[Auth Router]
            OrdersR[Orders Router<br/>v2 Pagination]
            ProductsR[Products Router<br/>v2 Pagination]
            StoresR[Stores Router]
            FloorsR[Floors Router]
            UsersR[Users Router]
            InventoryR[Inventory Router]
            OtherR[Other Routers...]
        end
        
        subgraph Services["Services Layer"]
            AuthS[AuthService]
            OrderS[OrderService]
            ProductS[ProductService]
            StoreS[StoreService]
            InventoryS[InventoryService]
        end
    end
    
    subgraph DB["Database (Supabase PostgreSQL)"]
        direction TB
        RLS[Row Level Security<br/>53/54 tables enabled]
        Profiles[profiles table]
        Stores[stores table]
        Products[products table]
        Orders[orders table]
        Inventory[inventory tables]
        Community[conversations, messages<br/>RLS enabled]
        GAP[user_community_profiles<br/>MISSING RLS ENABLEMENT]
        Audit[audit_logs (planned)]
    end
    
    subgraph External["External"]
        SupabaseAuth[Supabase Auth<br/>Password Reset, OTP]
        Redis[Redis<br/>Sessions, Rate Limit]
        Email[Email Provider]
    end
    
    %% Connections
    SA_Layout --> SA_Shell
    SA_Layout --> SA_Context
    SA_Shell --> SA_Pages
    
    SUA_Layout --> SUA_Header
    SUA_Layout --> SUA_Nav
    SUA_Layout --> SUA_Pages
    
    SA_Layout --> Shared_FE
    SUA_Layout --> Shared_FE
    
    Shared_FE -.->|HTTP + Cookie| Auth
    Auth --> RequireRole
    RequireRole --> Routers
    Routers --> Services
    Services --> DB
    Services --> External
    
    %% Super Admin Cross-Access
    SUA_Layout -.->|Super Admin<br/>access both| SA_Context
    SUA_Layout -.->|Super Admin<br/>identity in audit| Services
    
    classDef adminStyle fill:#e3f2fd,stroke:#1565c0,stroke-width:2px;
    classDef superStyle fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;
    classDef sharedStyle fill:#fff3e0,stroke:#ef6c00,stroke-width:2px;
    classDef backendStyle fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    classDef dbStyle fill:#fce4ec,stroke:#c2185b,stroke-width:2px;
    classDef gapStyle fill:#ffebee,stroke:#c62828,stroke-width:2px,stroke-dasharray: 5 5;
    
    class SA_Layout,SA_Shell,SA_Pages,SA_Context adminStyle;
    class SUA_Layout,SUA_Header,SUA_Nav,SUA_Pages superStyle;
    class RoleGuard,Auth,API,UI,Types,Hooks sharedStyle;
    class JWT,RequireRole,ServiceRole,AdminR,AuthR,OrdersR,ProductsR,StoresR,FloorsR,UsersR,InventoryR,OtherR,AuthS,OrderS,ProductS,StoreS,InventoryS backendStyle;
    class RLS,Profiles,Stores,Products,Orders,Inventory,Community dbStyle;
    class GAP gapStyle;
```

### 4.2 Frontend-Backend Boundaries

| Layer | Responsibility | Location |
|-------|---------------|----------|
| **Route Guard** | Redirect unauthenticated; block unauthorized with feedback | `middleware.ts`, `RoleGuard` |
| **Store Scoping** | Inject `store_id` into requests; validate ownership | `useStoreContext`, `require_role()` |
| **API Contract** | Request/response types; pagination format v2 | `lib/types.ts`, backend routers |
| **Error Handling** | Standardized error responses; user-facing messages | `ErrorState`, FastAPI exception handlers |
| **Audit Context** | Attach actor identity (role + user_id) to mutations | Backend services, middleware |

---

## 5. Separate Admin Experiences

### 5.1 Store Admin (`/store-admin`)

| Aspect | Design |
|--------|--------|
| **Layout** | `AdminShell` with top navigation + sidebar |
| **Role Guard** | `STORE_ADMIN_ROLES = ["store_manager", "owner", "store_admin"]` |
| **Store Context** | Auto-scoped to authenticated user's assigned store |
| **Permissions** | Store-scoped: products, orders, inventory, settings |
| **Navigation** | Dashboard → Orders → Products → Settings |

### 5.2 Super Admin (`/super-admin`)

| Aspect | Design |
|--------|--------|
| **Layout** | `Header` + sidebar `SuperAdminNav` + main content area |
| **Role Guard** | `SUPER_ADMIN_ROLES = ["super_admin"]` |
| **Store Context** | Optional — can select any store; operates platform-wide |
| **Permissions** | Global: users, stores, floors, catalog, system settings |
| **Navigation** | Dashboard → Catalog → Floors → Stores → Users |

### 5.3 Shared Components (Target)

| Component | Current | Target |
|-----------|---------|--------|
| RoleGuard | Two divergent usages | **Single component** with loading indicator, unauthorized redirect, configurable roles |
| Navigation | AdminShell vs SuperAdminNav | **Unified NavItem/NavGroup primitives**; separate configs |
| Layout Wrapper | None | **AdminLayout** base component accepting nav config |
| Data Fetching | `apiFetch` in each page | **React Query / SWR** with shared cache, store-scoped keys |
| Forms | Ad-hoc | **Shared form primitives** with Zod validation |

---

## 6. Shared Infrastructure

| Infrastructure | Current State | Target |
|----------------|---------------|--------|
| **Authentication** | `middleware.ts` validates JWT cookie | Keep; add refresh token rotation |
| **Authorization** | `require_role()` in backend; RoleGuard in frontend | Centralized permission service |
| **API Integration** | `apiFetch` wrapper | Add React Query, request deduplication, retry |
| **Error Handling** | `ErrorState` component + FastAPI handlers | Standardized error codes, user-friendly messages |
| **Loading States** | `LoadingState` component | Consistent skeleton loaders |
| **Empty States** | `EmptyState` component | Consistent across modules |
| **Audit Logging** | Not implemented | Structured audit trail (Phase 2+) |
| **Validation** | Zod schemas in components | Shared validation library |

---

## 7. Backward Compatibility Principles

1. **No Breaking Route Changes** — Existing `/store-admin/*` and `/super-admin/*` routes preserved.
2. **Progressive Enhancement** — Shared components introduced behind feature flags or gradual migration.
3. **API Versioning** — `format=v2` pagination already in use; maintain compatibility.
4. **Role Definitions** — Existing role strings preserved; permissions additive.
5. **Database** — No schema changes in Phase 1; migrations only in Phase 2+ with approval.

---

## 8. Unresolved Decisions Requiring User Confirmation

| Decision | Context |
|----------|---------|
| **Owner Role Semantics** | `owner` is in `STORE_ADMIN_ROLES` but excluded from backend `require_role()` for admin routes. Is this intentional? |
| **Audit Log Schema** | Structure, retention, and query patterns need definition before implementation. |
| **React Query Adoption** | Whether to introduce React Query/SWR now or stay with `useEffect` + `apiFetch`. |
| **Component Library** | Whether to extract a shared `@aura-bell/admin-ui` package or keep in monorepo. |

---

## 9. Documentation Cross-References

| Document | Purpose |
|----------|---------|
| `ADMIN_MODULE_MAP.md` | Module inventory, boundaries, dependencies |
| `ADMIN_PERMISSION_MATRIX.md` | Role-permission mapping, store/global scope |
| `ADMIN_SECURITY_ARCHITECTURE.md` | Auth, RLS, multi-tenant, audit design |
| `ADMIN_DATABASE_DESIGN.md` | Entity ownership, relationships, RLS gaps |
| `ADMIN_IMPLEMENTATION_ROADMAP.md` | Phase dependencies, deliverables, risks |
| `ADMIN_DECISIONS.md` | Approved/deferred/open decisions log |

---