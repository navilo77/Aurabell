# Aura Bell — Multi-Store E-commerce Platform

> **Aura Gadget** & **Aura Skin Care** — Unified marketplace with shared cart, split-order checkout, and COD fraud prevention.

---

## Quick Start (Development)

### Prerequisites
- Docker Desktop (with Compose v2)
- Node.js 20+ (for frontend development outside Docker)

### 1. Configure Environment
```bash
cp .env.example .env
# Edit .env with your secrets (JWT, DB passwords, etc.)
```

### 2. Start Unified Stack
```bash
# Build and start all 11 services (dev mode with hot-reload)
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

### 3. Verify Services
| Service | URL |
|---------|-----|
| Frontend (Next.js) | http://localhost:3000 |
| Backend API (FastAPI) | http://localhost:8000 |
| Backend Health | http://localhost:8000/health |
| Supabase Kong Gateway | http://localhost:54321 |
| Supabase Studio | http://localhost:54323 |
| Inbucket (Email Testing) | http://localhost:54324 |
| Realtime | http://localhost:54320 |
| Database (PostgreSQL) | localhost:54322 (loopback only) |

### 4. Check Status
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
curl -f http://localhost:8000/health/ready  # {"status":"ready","checks":{"database":"ok","redis":"ok","supabase_jwks":"ok"}}
```

---

## Production Deployment

```bash
# Build and start production stack (no bind mounts, resource limits)
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                      aura-network (bridge)                   │
├─────────────┬─────────────┬─────────────┬───────────────────┤
│  frontend   │  backend    │    db       │    redis          │
│  (Next.js)  │  (FastAPI)  │  (PostgreSQL)│  (Redis 7)       │
├─────────────┼─────────────┼─────────────┼───────────────────┤
│   auth      │   rest      │  realtime   │    storage        │
│  (GoTrue)   │ (PostgREST) │  (Realtime) │  (Storage API)    │
├─────────────┼─────────────┼─────────────┼───────────────────┤
│   studio    │   pgmeta    │   inbucket  │     kong          │
│  (Studio)   │ (pg-meta)   │  (Mailpit)  │  (API Gateway)    │
└─────────────┴─────────────┴─────────────┴───────────────────┘
```

**Key Design Decisions:**
- **Docker DNS Service Discovery**: Services communicate via container names (`db`, `kong`, `redis`) — no `host.docker.internal`
- **Non-root Containers**: Backend runs as `appuser:1000`
- **Healthchecks**: All critical services have liveness/readiness probes
- **Port Binding**: Dev ports bound to `127.0.0.1` only (no `0.0.0.0`)
- **Database Port**: 5432 NOT published externally in base compose

---

## Environment Variables

| Variable | Description | Dev Default |
|----------|-------------|-------------|
| `SUPABASE_URL` | Internal Kong URL (backend) | `http://kong:8000` |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser-reachable Kong URL | `http://localhost:54321` |
| `DATABASE_URL` | Internal DB connection | `postgresql+asyncpg://postgres:xxx@db:5432/postgres` |
| `REDIS_URL` | Redis connection | `redis://redis:6379/0` |
| `SUPABASE_JWT_SECRET` | JWT signing secret | (generate secure value) |

> **Note**: Root `.env` is shared by all services. Backend uses internal DNS names; frontend uses published ports.

---

## Supabase CLI (Migration-Only)

The Supabase CLI is now used **only for database migrations** — it no longer manages containers.

```bash
# Push migrations to containerized DB
cd backend
supabase db push --db-url postgresql://postgres:xxx@db:5432/postgres
```

Configuration: `backend/supabase/config.toml` (already updated for Docker DNS).

---

## Useful Commands

```bash
# View logs
docker compose -f docker-compose.yml -f docker-compose.dev.yml logs -f backend

# Run backend tests
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec backend pytest

# Run frontend build
docker compose -f docker-compose.yml -f docker-compose.dev.yml build frontend

# Stop stack (preserves volumes)
docker compose -f docker-compose.yml -f docker-compose.dev.yml down

# Full reset (⚠️ destroys data)
docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v
```

---

## Rollback Procedure

```bash
# Stop new stack
docker compose -f docker-compose.yml -f docker-compose.dev.yml down

# Start old stack (legacy)
cd backend
docker compose up -d
supabase start  # if needed
```

---

## Project Structure

```
Aura Bell/
├── docker-compose.yml          # Base unified stack (11 services)
├── docker-compose.dev.yml      # Dev overrides (loopback ports, hot-reload)
├── docker-compose.prod.yml     # Prod overrides (no bind mounts, limits)
├── .env.example                # Environment template
├── supabase/kong.yml           # Kong declarative config
├── backend/
│   ├── Dockerfile              # Hardened (non-root, healthcheck)
│   ├── .env                    # Backend-specific env
│   ├── app/                    # FastAPI application
│   ├── requirements.txt
│   └── supabase/
│       ├── config.toml         # Supabase CLI config (migration-only)
│       └── migrations/         # SQL migrations
├── frontend/
│   ├── Dockerfile              # Multi-stage (development/production)
│   ├── next.config.js          # Rewrites /api/* → http://backend:8000
│   └── src/                    # Next.js application
└── scripts/
    ├── dev-start.ps1           # Updated for unified compose
    ├── dev-stop.ps1
    ├── dev-status.ps1
    └── dev-restart.ps1
```

---

## Documentation

- [Architecture Decision](docs/docker/ARCHITECTURE_DECISION.md)
- [Security Hardening](docs/docker/SECURITY_HARDENING_PLAN.md)
- [Migration Plan](docs/docker/TASK_015_MIGRATION_PLAN.md)
- [Rollback Plan](docs/docker/TASK_015_ROLLBACK_PLAN.md)

---

## License

Proprietary — Aura Bell Project