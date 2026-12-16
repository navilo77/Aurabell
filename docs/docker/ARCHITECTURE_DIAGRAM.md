# Architecture Diagram — Aura Bell Docker Deployment

## Overview Diagram

```mermaid
flowchart TD
    subgraph Host
        direction TB
        
        %% Frontend
        F[Frontend (Next.js)<br/>port 3000]:::frontend
        
        %% Backend
        B[Backend (FastAPI)<br/>port 8000]:::backend
        
        %% Supabase Stack
        subgraph Supabase_Stack [Supabase Local Stack<br/>(aura-network bridge)]
            D[PostgreSQL (db)<br/>port 5432]:::db
            K[Kong (API Gateway)<br/>port 8000]:::kong
            A[Auth (GoTrue)<br/>port 9999]:::auth
            R[REST API (postgrest)<br/>port 3000]:::rest
            T[Realtime (websockets)<br/>port 4000]:::realtime
            S[Storage API<br/>port 5000]:::storage
            PG[pg-meta (monitoring)<br/>port 8080]:::meta
            ST[Supabase Studio<br/>port 54323]:::studio
            MB[Mailpit (email testing)<br/>port 54324]:::mailpit
            ER[Edge Runtime<br/>exited]:::edge
        end
        
        %% Redis
        RD[Redis<br/>port 6379]:::redis
    end
    
    %% Connections
    F <-->|HTTP, API calls| B
    F <-->|NEXT_PUBLIC_SUPABASE_URL| K
    F <-->|Supabase JS client| R
    F <-->|Supabase JS client| T
    F <-->|Supabase JS client| S
    
    B <-->|DATABASE_URL| D
    B <-->|JWKS / SUPABASE_URL| K
    B <-->|Rate limiting| RD
    
    K <-->|Proxy to| D
    K <-->|Proxy to| A
    K <-->|Proxy to| R
    K <-->|Proxy to| T
    K <-->|Proxy to| S
    
    %% Frontend → Backend rewrites
    style frontend fill:#e3f2fd,stroke:#1976c2,stroke-width:2px
    style backend fill:#e8f5e9,stroke:#388e3c,stroke-width:2px
    style db fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style kong fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style auth fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style rest fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style realtime fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style storage fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style meta fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style studio fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style mailpit fill:#fff3e0,stroke:#f57c00,stroke-width:2px
    style edge fill:#ffebee,stroke:#b71c1c,stroke-width:2px,stroke-dasharray: 5 5
    style redis fill:#e3f2fd,stroke:#1976c2,stroke-width:2px
```

## Key Communication Paths

| Path | Mechanism | Notes |
|------|-----------|-------|
| Frontend → Backend | HTTP (`/api/:path*`) | `next.config.js` rewrite to `backend:8000` (Docker DNS) |
| Frontend → Supabase JS | HTTPS (REST + Realtime) | `NEXT_PUBLIC_SUPABASE_URL` via Kong service name |
| Backend → PostgreSQL | `postgresql+asyncpg://...@db:5432` | SQLAlchemy async engine, asyncpg driver |
| Backend → Supabase Auth | `http://kong:8000/auth/v1/.well-known/jwks.json` | JWKS fetch for ES256 JWT verification |
| Backend → Kong → Supabase services | Kong internal proxy | Kong routes to auth/rest/realtime/storage |
| Frontend Supabase client | `createClient(url, anonKey)` | `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

## Current Architecture Comparison (Legacy)

```mermaid
flowchart TD
    subgraph HOST [Host / OS Level]
        F2[Frontend (Next.js)<br/>port 3000 on host]
        B2[Backend (FastAPI)<br/>container port 8000→host 8000]
        S2[Supabase Stack<br/>separate network 172.18.0.x]
    end
    
    F2 -- rewrite /api/* -->|http://127.0.0.1:8000| B2
    B2 -- DATABASE_URL -->|127.0.0.1:54322| S2
    B2 -- host.docker.internal -->|ports 54321/54322| S2
    Note[Critical: host.docker.internal<br/>Windows-only dependency]:::note
    
    style note fill:#fff3e0,stroke:#f57c00,stroke-width:2px,stroke-dasharray: 5 5
```

## Network Topology Comparison

### Current (Two Separate Networks)

```mermaid
flowchart BP
    subgraph Backend_Net [backend_default: 172.19.0.x]
        B[backend container]
    end
    
    subgraph Supa_Net [supabase_network_backend: 172.18.0.x]
        S1[db]
        S2[auth]
        S3[rest]
        S4[realtime]
        S5[storage]
        S6[kong]
        S7[studio]
        S8[pg-meta]
        S9[mailpit]
        S10[edge-runtime]
    end
    
    note: "Cross-network: host.docker.internal (Windows only)"
    
    %% No direct links between groups
```

### Proposed (Single Shared Network)

```mermaid
flowchart BP
    subgraph Aura_Net [aura-network: 172.20.0.x]
        B[backend container]
        F[frontend container]
        S1[db]
        S2[auth]
        S3[rest]
        S4[realtime]
        S5[storage]
        S6[kong]
        S7[pg-meta]
        S8[studio]
        S9[mailpit]
        S10[edge-runtime]
        RD[redis]
    end
    
    %% All on same network with service names
    F -- API calls --> B
    B -- DATABASE_URL --> S1
    B -- JWKS fetch --> S6
    F -- Supabase JS --> S6
    S6 --> S1
    S6 --> S2
    S6 --> S3
    S6 --> S4
    S6 --> S5
```

---

## Summary

The diagram transitions from a **two-network, host.docker.internal-dependent** model to a
**single-network, service-name-based** model. All inter-service communication uses Docker DNS
(service names like `db`, `kong`, `auth`) instead of hardcoded IPs or Windows-specific host
resolution. This makes the architecture portable across all Docker environments.