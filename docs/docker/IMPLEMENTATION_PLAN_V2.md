# Implementation Plan V2 — Aura Bell Docker Architecture

**Document ID**: IP-V2-010
**Date**: December 5, 2026
**Status**: Proposed — awaiting owner approval
**Basis**: Architecture Decision ADR-010 (Option B — Unified Docker Compose)

---

## 1. Overview

This implementation plan transforms Aura Bell from its current hybrid Docker
architecture (two isolated networks, `host.docker.internal` dependency, frontend on host)
into a production-grade, unified Docker Compose architecture.

**Total phases**: 3
**Total tasks**: 11 (grouped across phases)
**Estimated effort**: 2–3 sprints
**Approval required**: Yes — no changes are implemented until explicit owner approval

---

## 2. Phase Order

| Phase | Name | Scope | Risk |
|-------|------|-------|------|
| Phase A | Foundation: Network, Compose, Env | Unified compose file, shared network, root `.env`, backend Dockerfile hardening | HIGH |
| Phase B | Frontend & Redis | Containerize frontend, add Redis service, update health checks | MEDIUM |
| Phase C | Verification & Cleanup | End-to-end testing, deprecate old files, docs, CI integration | LOW |

---

## 3. Required File Changes

### 3.1 New Files

| File | Purpose | Phase |
|------|---------|-------|
| `docker-compose.yml` | Root unified compose with all services | Phase A |
| `docker-compose.dev.yml` | Dev overrides (bind mounts, reload, published ports) | Phase A |
| `docker-compose.prod.yml` | Production overrides (no bind mounts, resource limits) | Phase A |
| `.env.example` | Root environment template (no secrets) | Phase A |
| `backend/Dockerfile` | Updated with non-root user + healthcheck | Phase A |
| `frontend/Dockerfile` | Multi-stage Next.js Dockerfile | Phase B |
| `.dockerignore` | Exclude `.env`, `tests`, `__pycache__`, `node_modules` | Phase A |
| `docs/docker/ARCHITECTURE_DECISION.md` | Architecture decision record | Phase A |
| `docs/docker/IMPLEMENTATION_PLAN_V2.md` | This plan | Phase A |
| `docs/docker/MIGRATION_RISKS.md` | Migration risk assessment | Phase C |

### 3.2 Modified Files

| File | Change | Phase |
|------|--------|-------|
| `backend/.env` | Update DATABASE_URL and SUPABASE_URL to Docker DNS names | Phase A |
| `frontend/next.config.js` | Rewrite `/api/*` to `http://backend:8000` | Phase B |
| `backend/supabase/config.toml` | Disable edge runtime; fix network restrictions | Phase A |
| `backend/app/modules/health/router.py` | Add Redis dependency to readiness (if Redis URL set) | Phase B |
| `backend/requirements.txt` | Confirm `redis` dependency present | Phase A |

### 3.3 Deprecated Files (do not delete; mark deprecated)

| File | Deprecation Phase | Replacement |
|------|-------------------|-------------|
| `backend/docker-compose.yml` | Phase C | `docker-compose.yml` (root) |
| `backend/Dockerfile` | Phase A | Updated `backend/Dockerfile` |
| `backend/.env` | Phase A | Root `.env` |

---

## 4. Detailed Task Breakdown

### Phase A — Foundation: Network, Compose, Env

#### Task A1: Create Root Unified Docker Compose

**Files created**:
- `docker-compose.yml` (new)
- `docker-compose.dev.yml` (new)
- `docker-compose.prod.yml` (new)
- `.env.example` (new)
- `.dockerignore` (new)

**Exact changes**:
- Define `aura-network` (bridge driver)
- Define `postgres-data`, `redis-data`, `storage-data` named volumes
- Define `backend` service (build context: `./backend`)
- Define `db`, `kong`, `auth`, `rest`, `realtime`, `storage`, `studio`, `pg-meta`,
  `inbucket` services using Supabase images pinned to versions matching config.toml
- Attach all services to `aura-network`
- `db` port: **not published** (internal only)
- `kong` port: `127.0.0.1:54321:8000` (localhost only)
- `studio` port: `127.0.0.1:54323:3000` (localhost only)
- `mailpit` port: `127.0.0.1:54324:8025` (localhost only)
- Edge runtime: **excluded** (`[edge_runtime] enabled = false` in config.toml)
- Redis service added (`redis:7-alpine`)

**Reason**: Single network enables Docker DNS service discovery; eliminates
`host.docker.internal`.

**Risk level**: HIGH (new compose file is central to everything)

**Dependencies**: None

**Verification commands**:
```bash
docker compose config --quiet
docker compose ps
docker network inspect aura-network
```

**Rollback**:
- Delete root compose files; restore `backend/docker-compose.yml` workflow

#### Task A2: Harden Backend Dockerfile

**Files modified**:
- `backend/Dockerfile` (rebuilt)

**Exact changes**:
```dockerfile
FROM python:3.11-slim
RUN groupadd -r appgroup && useradd -r -g appgroup appuser
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=appuser:appgroup app/ ./app/
USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://localhost:8000/health || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

**Reason**: Non-root user + healthcheck + faster rebuilds (layer caching)

**Risk level**: LOW (image build only)

**Dependencies**: Task A1

**Verification commands**:
```bash
docker build -t aura-bell-backend ./backend
docker run --rm -d --name test-backend aura-bell-backend
curl -f http://localhost:8000/health
docker stop test-backend && docker rm test-backend
```

**Rollback**:
- Restore original Dockerfile from git

#### Task A3: Create Root Environment Configuration

**Files created**:
- `.env.example` (new)

**Files modified**:
- `backend/.env` (update DATABASE_URL and SUPABASE_URL)

**Exact changes**:
- Root `.env.example` with all variables using Docker DNS names:
  `DATABASE_URL=postgresql+asyncpg://postgres:postgres@db:5432/postgres`
  `SUPABASE_URL=http://kong:8000`
  `REDIS_URL=redis://redis:6379/0`
- Backend `.env`: `DATABASE_URL` and `SUPABASE_URL` updated to match compose
- `.gitignore` ensures `.env` is never committed

**Reason**: Single source of truth; service DNS names instead of host IPs

**Risk level**: MEDIUM (env changes affect runtime)

**Dependencies**: Task A1

**Verification commands**:
```bash
docker exec aura-bell-backend env | grep -E "DATABASE_URL|SUPABASE_URL|REDIS_URL"
docker compose config
```

**Rollback**:
- Restore old `.env` values

#### Task A4: Configure Supabase config.toml for Compose

**Files modified**:
- `backend/supabase/config.toml`

**Exact changes**:
- `[edge_runtime] enabled = false` (no edge functions exist)
- `[db.network_restrictions] allowed_cidrs` restricted (not `0.0.0.0/0`)
- Ensure `project_id = "backend"` matches compose service names

**Reason**: Disable unused edge runtime; tighten DB network access

**Risk level**: MEDIUM

**Dependencies**: Task A1

**Verification commands**:
```bash
supabase db push --dry-run
```

**Rollback**:
- Restore original config.toml from git

---

### Phase B — Frontend & Redis

#### Task B1: Containerize Frontend

**Files created**:
- `frontend/Dockerfile` (new, multi-stage)

**Files modified**:
- `docker-compose.yml` (add frontend service)
- `frontend/next.config.js` (rewrite target to Docker DNS)

**Exact changes**:
- `frontend/Dockerfile`:
  ```dockerfile
  FROM node:20-alpine AS base
  WORKDIR /app
  COPY package*.json ./
  RUN npm ci
  
  FROM base AS development
  EXPOSE 3000
  CMD ["npm", "run", "dev"]
  
  FROM base AS builder
  COPY . .
  RUN npm run build
  
  FROM node:20-alpine AS production
  WORKDIR /app
  COPY --from=builder /app/.next/standalone ./
  COPY --from=builder /app/.next/static ./.next/static
  COPY --from=builder /app/public ./public
  USER node
  EXPOSE 3000
  CMD ["node", "server.js"]
  ```
- Frontend service attached to `aura-network`, depends on `backend` healthy
- `next.config.js`: rewrite `http://127.0.0.1:8000` → `http://backend:8000`

**Reason**: Reproducible frontend builds; CI/CD parity

**Risk level**: MEDIUM

**Dependencies**: Task A1, Task A2

**Verification commands**:
```bash
docker build -f frontend/Dockerfile --target development ./frontend
docker compose up -d frontend
curl -f http://localhost:3000
```

**Rollback**:
- Remove frontend service from compose; frontend runs on host

#### Task B2: Add Redis Service

**Files created**:
- `docker-compose.yml` (add redis service)

**Exact changes**:
- Redis service: `redis:7-alpine`, named volume `redis-data`, healthcheck
- Backend gets `REDIS_URL=redis://redis:6379/0`

**Reason**: Rate limiting (currently fail-open) and COD OTP (currently broken)
both require Redis

**Risk level**: MEDIUM

**Dependencies**: Task A1

**Verification commands**:
```bash
docker compose up -d redis
docker exec aura-redis redis-cli ping
```

**Rollback**:
- Remove redis service; restore old `.env` without REDIS_URL

#### Task B3: Update Health Checks & Dependencies

**Files modified**:
- `docker-compose.yml` (healthcheck blocks, depends_on conditions)
- `backend/app/modules/health/router.py` (Redis dependency logic)

**Exact changes**:
- Add `healthcheck` blocks for all services
- `depends_on` with `condition: service_healthy` for db → backend → frontend
- Backend `/health/ready` includes Redis check when `REDIS_URL` is set

**Reason**: Orchestration-aware startup; observability

**Risk level**: MEDIUM

**Dependencies**: Task A1, Task B1, Task B2

**Verification commands**:
```bash
docker compose up -d
docker inspect <service> --format '{{json .State.Health}}'
curl -f http://localhost:8000/health/ready
```

**Rollback**:
- Remove healthcheck blocks

---

### Phase C — Verification & Cleanup

#### Task C1: End-to-End Testing

**Files modified**:
- CI workflow (if exists): add `docker compose up -d` + health checks

**Exact changes**:
- CI: build all services, run `docker compose up -d`, verify health endpoints
- Backend: `pytest` inside container
- Frontend: `npm run build` inside container
- Connectivity: `getent hosts db`, `getent hosts kong` from backend container

**Reason**: Prove new architecture works before deprecating old one

**Risk level**: MEDIUM

**Dependencies**: Tasks A1–B3

**Verification commands**:
```bash
docker compose up -d
docker compose ps
curl -f http://localhost:8000/health/ready
curl -f http://localhost:3000
docker exec aura-bell-backend getent hosts db kong redis
```

**Rollback**:
- Switch CI to old compose files

#### Task C2: Deprecate Old Files

**Files marked deprecated** (do not delete; add comments):
- `backend/docker-compose.yml`
- Old `backend/Dockerfile`
- Old `backend/.env` references

**Reason**: Single source of truth; avoid confusion

**Risk level**: LOW

**Dependencies**: Task C1

**Verification commands**:
- Confirm no CI references old compose files

**Rollback**:
- Restore old files from git

#### Task C3: Documentation & CI Integration

**Files created**:
- `docs/docker/MIGRATION_RISKS.md`
- Update root `README.md` with `docker compose up` instructions

**Reason**: Keep documentation accurate

**Risk level**: LOW

**Dependencies**: Task C1

---

## 5. Migration Sequence

```mermaid
flowchart TD
    A[Start: Current hybrid architecture] --> B[Task A1: Root compose + shared network]
    B --> C[Task A2: Backend Dockerfile hardening]
    C --> D[Task A3: Root .env configuration]
    D --> E[Task A4: Supabase config.toml updates]
    E --> F[Task B1: Frontend containerization]
    F --> G[Task B2: Redis service]
    G --> H[Task B3: Health checks + dependencies]
    H --> I[Task C1: End-to-end testing]
    I --> J[Task C2: Deprecate old files]
    J --> K[Task C3: Documentation + CI]
    K --> L[End: Unified architecture]
    
    style A fill:#ffebee
    style L fill:#e8f5e9
```

### Step-by-Step Order

1. **Create root compose files** (Task A1) — do NOT start containers yet
2. **Update backend Dockerfile** (Task A2)
3. **Update backend `.env`** (Task A3)
4. **Update config.toml** (Task A4)
5. **Bring up stack**: `docker compose up -d` (dev)
6. **Verify backend health**: `curl http://localhost:8000/health/ready`
7. **Containerize frontend** (Task B1)
8. **Add Redis** (Task B2)
9. **Add health checks** (Task B3)
10. **Full e2e test** (Task C1)
11. **Deprecate old files** (Task C2)
12. **Docs + CI** (Task C3)

---

## 6. Rollback Procedures

### 6.1 Full Rollback (All Phases)

```bash
# Stop new stack
docker compose down

# Restart old stack
cd backend
docker compose up -d
# Supabase CLI (if needed)
supabase start
```

**What is preserved**: All volumes (`supabase_db_backend`, `supabase_storage_backend`),
networks, and old compose files (not deleted, only deprecated).

**Data loss risk**: None (volumes preserved; no `docker volume rm` performed).

### 6.2 Partial Rollback (Single Task)

| Task | Rollback Action |
|------|-----------------|
| A1 | Delete root compose files; use `backend/docker-compose.yml` |
| A2 | `git checkout backend/Dockerfile` |
| A3 | Restore old `backend/.env` values |
| A4 | Restore old `config.toml` |
| B1 | Remove frontend service from compose |
| B2 | Remove redis service; unset `REDIS_URL` |
| B3 | Remove healthcheck blocks |

### 6.3 Rollback Triggers

Rollback immediately if:
- Stack fails to start (`docker compose ps` shows unhealthy services)
- Backend cannot reach DB (`getent hosts db` fails)
- Frontend cannot reach backend (502 errors)
- COD OTP fails (Redis connection error)

---

## 7. Verification Commands

### 7.1 Pre-Implementation Baseline

```bash
# Record current state for rollback comparison
docker ps -a > /tmp/baseline-containers.txt
docker volume ls > /tmp/baseline-volumes.txt
docker network ls > /tmp/baseline-networks.txt
docker inspect aura-bell-backend > /tmp/baseline-backend.json
```

### 7.2 Post-Implementation Verification

```bash
# 1. Compose validates
docker compose config --quiet

# 2. All services running and healthy
docker compose ps
# Expected: all services "Up" with health: healthy

# 3. Network connectivity (Docker DNS)
docker exec aura-bell-backend getent hosts db
docker exec aura-bell-backend getent hosts kong
docker exec aura-bell-backend getent hosts redis

# 4. Backend health
curl -f http://localhost:8000/health/ready
# Expected: {"status": "ready", "checks": {...}}

# 5. Frontend loads
curl -f http://localhost:3000

# 6. Supabase API via Kong
curl -f http://localhost:54321/health

# 7. Database accessible via service DNS
docker exec aura-bell-backend python -c "
import socket; s=socket.socket(); s.settimeout(2);
print(s.connect_ex(('db', 5432)))
"

# 8. Redis accessible
docker exec aura-bell-backend python -c "
import redis; r=redis.Redis.from_url('redis://redis:6379/0'); print(r.ping())
"
```

### 7.3 CI Verification

```bash
# In CI pipeline
docker compose build
docker compose up -d --wait
docker compose ps --format json | jq -e '.State == "running"'
curl -f http://localhost:8000/health/ready
curl -f http://localhost:3000
docker compose down -v
```

---

## 8. Risk Assessment

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Compose file syntax error | Medium | High | `docker compose config --quiet` before `up` |
| Port conflict (54321, 54322, 54323, 54324) | Medium | Medium | Bind to `127.0.0.1` only; check for existing processes |
| Service DNS resolution failure | Low | Medium | Verify `getent hosts` from backend container |
| DB migration incompatibility | Medium | High | Test `supabase db push` against containerized DB first |
| Redis connection failure | Low | High | Graceful degradation (fail-open for rate limiting) |
| Edge runtime crash persists | Low | Low | Edge runtime excluded entirely |
| Orphan volumes cause confusion | Medium | Low | Document volume naming; clean up orphan volumes (`*_Aura_bell`) |
| Secrets exposed in compose | Low | Critical | Use `.env` (gitignored); never commit real values |
| Frontend browser Supabase URL | Medium | Medium | Browser uses `localhost:54321` (published Kong port), not Docker DNS |

---

## 9. Exit Criteria

All of the following must pass before implementation is considered complete:

- [ ] `docker compose config --quiet` passes
- [ ] All 11 services (backend, frontend, db, kong, auth, rest, realtime, storage, studio, pg-meta, mailpit, redis) report healthy
- [ ] Backend `/health/ready` returns status "ready"
- [ ] Frontend `/` returns 200
- [ ] `getent hosts db kong redis` resolves from backend container
- [ ] COD OTP flow works end-to-end (Redis configured)
- [ ] No `host.docker.internal` references in any config
- [ ] Database port 5432 NOT published externally
- [ ] Backend container runs as non-root user
- [ ] All `.env` values are gitignored
- [ ] Rollback procedure tested in staging

---

## 10. Approval Gate

**Do not implement any changes until explicit owner approval.**

On approval, proceed with Phase A → Task A1.
On rejection, no changes are made; current architecture remains as-is.
