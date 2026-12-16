# Current Architecture — Aura Bell Docker Deployment

## Overview

A professional Docker architecture audit of the Aura Bell project (December 2026),
conducted as a read-only inspection of the running environment and codebase.

---

## 1. Root Directory Structure

```
D:\navil\TCH\Aura bell/
├── backend/                    # FastAPI / Python backend
│   ├── Dockerfile              # python:3.11-slim based
│   ├── docker-compose.yml      # single-service compose for backend
│   ├── .env                    # runtime configuration (7 vars)
│   ├── .env.example            # example env with all vars
│   ├── supabase/               # Supabase local dev config (config.toml, migrations, seeds)
│   └── app/                    # Python application code
├── frontend/                   # Next.js 14 frontend
│   ├── next.config.js          # Rewrites /api/:path* -> http://127.0.0.1:8000/api/:path*
│   ├── package.json            # Dependencies including @supabase/supabase-js v2.119.2
│   └── lib/supabase.ts         # Supabase JS client config
├── supabase/                   # Supabase config (AURA_BELL_PROJECT_BLUEPRINT/)
├── docs/                       # Existing project documentation
└── AURA_BELL_PROJECT_BLUEPRINT/  # Blueprint governance documents
```

---

## 2. Frontend Architecture

- **Framework**: Next.js 14.2.15 (React 18, TypeScript 5)
- **Runtime**: Development server (`next dev`) on host, port 3000 (no Docker container)
- **Supabase client**: `frontend/lib/supabase.ts` — creates `@supabase/supabase-js` client
  - Uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from environment
  - Auth config: `persistSession: false`, `autoRefreshToken: false`, `detectSessionInUrl: false`
  - Realtime config: `eventsPerSecond: 10`
- **API communication**: `next.config.js` rewrites `/api/:path*` to `http://127.0.0.1:8000/api/:path*`
- **No Dockerfile or docker-compose** in the frontend directory — runs externally on the host

---

## 3. Backend Architecture

- **Framework**: FastAPI 0.110, Python 3.11
- **Container**: `aura-bell-backend`, built from `backend/Dockerfile` (python:3.11-slim)
- **Entry point**: `uvicorn app.main:app --host 0.0.0.0 --port 8000`
- **Network**: `backend_default` (bridge, 172.19.0.2) — isolated from Supabase network
- **Published port**: `8000:8000/tcp` on host
- **Volume**: bind mount `./backend/app → /app/app` (hot-reload)
- **Environment**: `backend/.env` (7 vars: DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY, plus payment/rate limiting/CORS settings)
- **Python dependencies**: fastapi, uvicorn, sqlalchemy, asyncpg, supabase, redis, httpx,
  python-dotenv, python-jose

### Backend-to-Supabase Communication

- Uses `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` for GoTrue JWT verification
  (`backend/app/core/security.py` — fetches JWKS, validates ES256 signatures)
- Uses `DATABASE_URL = postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres`
  for async SQLAlchemy engine (asyncpg pool)
- **Critical**: Backend connects to Supabase PostgreSQL and Kong via `host.docker.internal`
  (Docker Desktop Windows feature), NOT via Docker service names across networks.
  127.0.0.1 inside the container resolves to the container itself, not the host.
- The Supabase Kong container maps port 54321 externally; backend DATABASE_URL references
  port 54322 (PostgreSQL). Both are published on the host and reachable via
  `host.docker.internal` from within the backend container.

### Backend Internal Services

- Rate limiting via Redis (configured but Redis not observed in running containers)
- Idempotency middleware for mutating endpoints
- Inventory cleanup via lifespan background task
- HSTS, CORS, TrustedHost, secure cookie middleware
- Global exception handler (production-safe, development with details)

---

## 4. Dockerfiles and Docker Compose

### `backend/Dockerfile`

```
FROM python:3.11-slim
ENV PYTHONUNBUFFERD=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ ./app/
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

No healthcheck defined. No user/non-root. Minimal — suitable for production with hardening.

### `backend/docker-compose.yml`

```yaml
services:
  backend:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: aura-bell-backend
    ports:
      - "8000:8000"
    env_file:
      - .env
    volumes:
      - ./app:/app/app
    restart: unless-stopped
```

**Limitations**: Single service, no networks specified (defaults to bridge), no healthcheck,
no user directive, no restart policy beyond `unless-stopped`.

---

## 5. Supabase Configuration

### Local Development Stack (all on `supabase_network_backend`, bridge 172.18.0.x)

| Container                | Image                                      | Published Port | Purpose                        |
|--------------------------|--------------------------------------------|----------------|-------------------------------|
| `supabase_db_backend`    | postgres:17.11.0.018                       | 54322/tcp      | PostgreSQL database            |
| `supabase_kong_backend`  | kong:2.8.1                                 | 54321/tcp      | API gateway (Kong)             |
| `supabase_rest_backend`  | postgrest:v16.5                            | 3000/tcp       | REST API gateway               |
| `supabase_realtime_backend` | realtime:v2.154.0                       | 4000/tcp       | Realtime (websocket)           |
| `supabase_storage_backend` | storage-api:v1.90.1                      | 5000/tcp       | Storage API                    |
| `supabase_studio_backend` | studio:2026.11.09-sha-1567384            | 54323/tcp      | Supabase Studio (UI)           |
| `supabase_pg_meta_backend` | postgres-meta:v0.100.0                   | 8080/tcp       | Postgres meta/monitoring       |
| `supabase_auth_backend`  | gotrue:v2.197.0                            | 9999/tcp       | Auth (GoTrue)                  |
| `supabase_inbucket_backend` | mailpit:v1.31.3                         | 54324/tcp      | Email testing (Mailpit)        |
| `supabase_edge_runtime_backend` | edge-runtime:v1.78.1                  | N/A — **EXITED** | Edge runtime for Deno functions |

### `backend/supabase/config.toml`

- `project_id = "backend"`
- API port: 54321, DB port: 54322, Studio port: 54323
- `realtime.enabled = true`, `studio.enabled = true`, `auth.enabled = true`, `storage.enabled = true`
- `db.network_restrictions.allowed_cidrs = ["0.0.0.0/0"]` (open — no IP restriction)
- `[edge_runtime] policy = "per_worker"`, `enabled = true`
- `[local_smtp] enabled = true, port = 54324`
- `[storage.s3_protocol] enabled = true`

### Critical Supabase Settings

- `auth.jwt_expiry = 3600` (1 hour)
- `auth.enable_refresh_token_rotation = true`
- `storage.file_size_limit = "50MiB"`
- `api.schemas = ["public", "graphql_public"]`
- `db.pooler.enabled = false` (using direct connections)

---

## 6. Environment Configuration

### `backend/.env` (7 lines — never commit real secrets)

```
APP_NAME="Aura Bell API"
APP_ENV=development
DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY="sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"
SUPABASE_SERVICE_ROLE_KEY="sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz"
```

### `backend/.env.example`

Complete 93-line example with all configuration categories (DB, Supabase, Redis, rate limits,
payment providers, CORS, trusted hosts, session security). Contains placeholder values — **never
commit real credentials**.

### Key Environment Issues

- `DATABASE_URL` uses `127.0.0.1:54322` — only works from backend container via
  `host.docker.internal` (Docker Desktop Windows feature). On Linux/CI, this must be the
  host's published IP or a shared network.
- `SUPABASE_URL` uses `http://127.0.0.1:54321` — same connectivity constraint.
- No Redis URL configured in current `.env` despite `redis` package in requirements.
- Service role key present in `.env` — **must never be exposed in client code or version control**.
- Frontend uses `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (prefixed for
  browser exposure; anon key is safe but URL should be production-specific).

---

## 7. Database Connection Architecture

- **PostgreSQL 17** via Supabase local container (`supabase_db_backend`)
- **Port**: 54322 on host (published from container)
- **Access from backend**: `postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres`
  — reaches host via `host.docker.internal` from within the backend container
- **Access from frontend**: Not direct — frontend uses Supabase JS client which connects
  to the Supabase project APIs (REST + Realtime) over HTTPS
- **Connection pool**: SQLAlchemy `AsyncAdaptedQueuePool` with `pool_size=10`, `max_overflow=20`,
  `pool_recycle=3600`, `pool_pre_ping=True`
- **No connection pooling layer** (pgbouncer disabled in config.toml `[db.pooler]`)
- **Database user**: `postgres` with password `postgres` (local dev only — not for production)

---

## 8. API Communication: Frontend ↔ Backend

- Frontend (Next.js, port 3000 on host) → `next.config.js` rewrites `/api/:path*`
  → `http://127.0.0.1:8000/api/:path*`
- Backend (FastAPI, container port 8000, published on host port 8000)
- Communication: HTTP over TCP. No mutual TLS. CORS configured per `settings.cors_origins`.
- **Critical**: Frontend reaches backend via host `127.0.0.1:8000`, which is the published
  port from the backend container. This works in Docker Desktop for Windows but would require
  host network mode or shared networking in production/Kubernetes.

---

## 9. Backend-to-Supabase Communication

- **PostgreSQL**: Backend → `host.docker.internal:54322` → Supabase PostgreSQL container
- **Auth/JWT**: Backend → `host.docker.internal:54321` (Kong) → Supabase GoTrue services
  for JWKS fetch and token verification
- **Real-time**: Frontend only — via Supabase Realtime service (port 4000)
- **Storage**: Frontend only — via Supabase Storage API (port 5000)
- **Note**: Backend does NOT use Supabase JS client; it uses asyncpg + SQLAlchemy against
  its own DATABASE_URL pointing to the local Supabase PostgreSQL.

---

## 10. Docker Networks and Persistent Volumes

### Networks

| Network | Scope | Containers |
|---------|-------|------------|
| `backend_default` | bridge | `aura-bell-backend` only |
| `supabase_network_backend` | bridge | All 9 supabase services |

**Inter-network communication**: None. The two networks are isolated. Cross-network access
requires `host.docker.internal` (Docker Desktop Windows feature) to reach the host's published
ports. This is **not portable** to Linux environments or CI pipelines.

### Volumes

| Volume | Container | Purpose |
|--------|-----------|---------|
| `supabase_db_Aura_bell` | — | Label only; no explicit mount observed |
| `supabase_db_backend` | `supabase_db_backend` | `supabase_db_backend:/var/lib/postgresql/data` — PostgreSQL data persistence |
| `supabase_edge_runtime_Aura_bell` | `supabase_edge_runtime_backend` | Edge runtime data |
| `supabase_edge_runtime_backend` | `supabase_edge_runtime_backend` | Edge runtime data |
| `supabase_storage_Aura_bell` | `supabase_storage_backend` | Storage API data |
| `supabase_storage_backend` | `supabase_storage_backend` | Storage API persistence |
| `context-os_context-os-postgres` | — | System volume |
| `context-os_context-os-postgres` | — | System volume |

---

## Key Architectural Weaknesses

1. **Separate Docker networks with no intra-network communication** — backend and Supabase
   containers are on different bridge networks (`backend_default` vs `supabase_network_backend`).
   Forced to use `host.docker.internal` (Docker Desktop Windows-only feature) for cross-network
   connectivity. Breaks on Linux and in CI/CD.

2. **`127.0.0.1` in DATABASE_URL only works via `host.docker.internal`** — from inside the
   backend container, `127.0.0.1` is the container's own loopback, not the host. Connectivity
   to ports 54321/54322 works only because Docker Desktop for Windows maps host ports and
   resolves `host.docker.internal`. On Linux, the DATABASE_URL must reference the host's IP
   or services must be on the same network.

3. **Edge runtime container exited** — `supabase_edge_runtime_backend` exited with code 255.
   Edge functions will not work locally until resolved.

4. **No health checks** — Backend Dockerfile has no `HEALTHCHECK` instruction. Supabase services
   have internal health but are not integrated with any orchestrated health monitoring.

5. **Frontend not containerized** — Runs on host via `next dev`. No Dockerfile, no compose,
   no reproducible deployment pipeline for the frontend.

6. **No Redis observed** — `redis` is a dependency but no Redis container is running; rate
   limiting middleware may fall back or fail silently.

7. **Supabase Kong exposed port 54321** — Kong's port is published on the host. Combined with
   backend connecting via `host.docker.internal`, this creates an indirect path that adds
   latency and potential failure modes.

8. **No user/non-root directive in Dockerfile** — Backend runs as root inside the container.

9. **Open network restrictions in config.toml** — `db.network_restrictions.allowed_cidrs =
   ["0.0.0.0/0"]` allows all IPv4 connections to the local database.

10. **Service role key in `.env`** — `SUPABASE_SERVICE_ROLE_KEY` is a powerful credential that
    bypasses RLS. Must be guarded against exposure.

---

## 11. Current Container Inventory

| Container | Image | Status | Networks |
|-----------|-------|--------|----------|
| `aura-bell-backend` | backend-backend | Up 6 min | `backend_default` |
| `supabase_studio_backend` | studio:2026.11.09 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_pg_meta_backend` | postgres-meta:v0.100.0 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_edge_runtime_backend` | edge-runtime:v1.78.1 | **Exited** (255) | `supabase_network_backend` |
| `supabase_storage_backend` | storage-api:v1.90.1 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_rest_backend` | postgrest:v16.5 | Up 28 min | `supabase_network_backend` |
| `supabase_realtime_backend` | realtime:v2.154.0 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_inbucket_backend` | mailpit:v1.31.3 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_auth_backend` | gotrue:v2.197.0 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_kong_backend` | kong:2.8.1 | Up 28 min (healthy) | `supabase_network_backend` |
| `supabase_db_backend` | postgres:17.11.0.018 | Up 28 min (healthy) | `supabase_network_backend` |

- **Total containers**: 11 (1 backend + 10 supabase-related)
- **Running**: 10
- **Stopped**: 1 (`supabase_edge_runtime_backend`)

---

## 12. Restart Policies

| Container | Restart Policy |
|-----------|----------------|
| `aura-bell-backend` | `unless-stopped` |
| All supabase services | `unless-stopped` (set by Supabase images) |

---

## Summary

The current architecture is a **hybrid**: Supabase CLI manages its own containerized services
on an isolated bridge network, while the backend runs separately on another bridge network.
Cross-network communication relies on Docker Desktop `host.docker.internal` (Windows-only),
making the setup non-portable. The frontend runs entirely outside Docker. No health checks,
no proper user directives, and critical credentials in `.env` represent security and
operational risks.