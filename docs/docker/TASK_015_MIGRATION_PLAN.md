# TASK 015 — AuraBell Unified Docker Compose Migration Plan

**Document ID**: MP-015
**Date**: December 5, 2026
**Status**: Proposed — awaiting owner approval
**Basis**: CURRENT_ARCHITECTURE.md, MIGRATION_RISKS.md, SECURITY_HARDENING_PLAN.md

---

## 1. Executive Summary

Migrate AuraBell from its current **hybrid architecture** (Supabase CLI-managed stack on isolated `supabase_network_backend` + standalone backend on `backend_default` + host-run frontend) to a **unified, portable Docker Compose architecture** at the repository root.

### Current State (Audit Baseline)

| Component | Current State | Network | Port (Host) |
|-----------|---------------|---------|-------------|
| Frontend (Next.js) | Host `npm run dev` | N/A | 3000 |
| Backend (FastAPI) | `aura-bell-backend` container | `backend_default` | 8000 |
| Redis | `aura-redis` container | `backend_aura_net` | Internal |
| PostgreSQL | `supabase_db_backend` | `supabase_network_backend` | 54322 |
| Kong API Gateway | `supabase_kong_backend` | `supabase_network_backend` | 54321 |
| Auth (GoTrue) | `supabase_auth_backend` | `supabase_network_backend` | 9999 |
| REST (PostgREST) | `supabase_rest_backend` | `supabase_network_backend` | 3000 |
| Realtime | `supabase_realtime_backend` | `supabase_network_backend` | 4000 (54320) |
| Storage | `supabase_storage_backend` | `supabase_network_backend` | 5000 |
| Studio | `supabase_studio_backend` | `supabase_network_backend` | 54323 |
| pg-meta | `supabase_pg_meta_backend` | `supabase_network_backend` | 8080 |
| Inbucket (Mailpit) | `supabase_inbucket_backend` | `supabase_network_backend` | 54324 |
| Edge Runtime | `supabase_edge_runtime_backend` | `supabase_network_backend` | **EXITED** |

### Key Architectural Weaknesses (from audit)

1. **Two isolated bridge networks** with no cross-network DNS; backend uses `host.docker.internal` (Windows-only)
2. **Database port published on `0.0.0.0:54322`** — publicly exposed
3. **Weak database password** (`postgres:postgres`) in `.env`
4. **Frontend not containerized** — no reproducible deployment
5. **Edge runtime crashed** (exited 255) — not needed for current scope
6. **No health checks** on backend; Supabase health checks not integrated
7. **Service role key** in plaintext `.env` (gitignored but file-based)
8. **Backend runs as root** (Dockerfile has no `USER` — *fixed in TASK 014 Phase 1C*)
9. **Supabase CLI state drift** (`project_id = "backend"` vs CLI expects `Aura_bell`)

---

## 2. Migration Architecture (Target State)

### 2.1 Unified Compose Architecture

```
D:\navil\TCH\Aura bell/
├── docker-compose.yml              # Root compose (dev defaults)
├── docker-compose.dev.yml          # Development override
├── docker-compose.prod.yml         # Production override
├── .env.example                    # Template (no secrets)
├── .dockerignore                   # Root ignore
├── backend/
│   ├── Dockerfile                  # Hardened (non-root, healthcheck)
│   └── .dockerignore
├── frontend/
│   ├── Dockerfile                  # Multi-stage (builder + runner)
│   └── .dockerignore
└── docs/docker/
    ├── TASK_015_MIGRATION_PLAN.md
    ├── TASK_015_MIGRATION_REPORT.md
    └── TASK_015_ROLLBACK_PLAN.md
```

### 2.2 Network Topology

```
┌─────────────────────────────────────────────────────────────┐
│                   aura-network (bridge)                     │
│  172.20.0.0/16                                              │
│                                                             │
│  ┌─────────┐  ┌──────┐  ┌─────┐  ┌─────┐  ┌──────────┐    │
│  │ frontend│  │backend│  │ db  │  │kong │  │  redis   │    │
│  │  :3000  │──▶│ :8000 │──▶│:5432│◀──│ :8000 │  :6379   │    │
│  └─────────┘  └──────┘  └─────┘  └─────┘  └──────────┘    │
│       │                                    │                │
│       │         ┌──────────────────────────┘                │
│       │         ▼                                           │
│       │  ┌─────────┐  ┌──────────┐  ┌────────┐  ┌───────┐  │
│       └─▶│ auth    │  │ rest     │  │storage │  │studio │  │
│          │ :9999   │  │ :3000    │  │ :5000  │  │ :3000 │  │
│          └─────────┘  └──────────┘  └────────┘  └───────┘  │
└─────────────────────────────────────────────────────────────┘
```

- **Single network**: `aura-network` (bridge, `172.20.0.0/16`)
- **Docker DNS** for all internal communication (`db`, `kong`, `redis`, `auth`, `rest`, `realtime`, `storage`, `studio`, `pgmeta`)
- **Published ports**: only on `127.0.0.1` (localhost) — Kong 54321, Studio 54323, Frontend 3000, Backend 8000
- **PostgreSQL & Redis**: internal only (no host publication in production; dev may publish to `127.0.0.1` for admin)

### 2.3 Service Definitions

| Service | Image | Container Name | Internal Port | Published Port (Dev) | Networks |
|---------|-------|----------------|---------------|---------------------|----------|
| `frontend` | `aura-bell-frontend:dev` | `aura-bell-frontend` | 3000 | `127.0.0.1:3000:3000` | `aura-network` |
| `backend` | `aura-bell-backend:dev` | `aura-bell-backend` | 8000 | `127.0.0.1:8000:8000` | `aura-network` |
| `db` | `public.ecr.aws/supabase/postgres:17.11.0.018` | `aura-bell-db` | 5432 | `127.0.0.1:54322:5432` (dev only) | `aura-network` |
| `kong` | `public.ecr.aws/supabase/kong:2.8.1` | `aura-bell-kong` | 8000 | `127.0.0.1:54321:8000` | `aura-network` |
| `auth` | `public.ecr.aws/supabase/gotrue:v2.197.0` | `aura-bell-auth` | 9999 | None | `aura-network` |
| `rest` | `public.ecr.aws/supabase/postgrest:v16.5` | `aura-bell-rest` | 3000 | None | `aura-network` |
| `realtime` | `public.ecr.aws/supabase/realtime:v2.154.0` | `aura-bell-realtime` | 4000 | None | `aura-network` |
| `storage` | `public.ecr.aws/supabase/storage-api:v1.90.1` | `aura-bell-storage` | 5000 | None | `aura-network` |
| `studio` | `public.ecr.aws/supabase/studio:2026.11.09-sha-1567384` | `aura-bell-studio` | 3000 | `127.0.0.1:54323:3000` | `aura-network` |
| `pgmeta` | `public.ecr.aws/supabase/postgres-meta:v0.100.0` | `aura-bell-pgmeta` | 8080 | None | `aura-network` |
| `inbucket` | `public.ecr.aws/supabase/mailpit:v1.31.3` | `aura-bell-inbucket` | 8025/1080 | `127.0.0.1:54324:8025` | `aura-network` |
| `redis` | `redis:7-alpine` | `aura-bell-redis` | 6379 | None | `aura-network` |

**Excluded**: Edge Runtime (`enabled = false` in config.toml) — no functions exist.

---

## 3. Environment Configuration Strategy

### 3.1 Root `.env` (Single Source of Truth)

```bash
# Application
APP_NAME="Aura Bell API"
APP_ENV=development

# Database (internal Docker DNS)
DATABASE_URL=postgresql+asyncpg://postgres:${DB_PASSWORD}@db:5432/postgres
DB_PASSWORD=<strong-random-password>

# Supabase (browser uses published Kong port; backend uses internal)
SUPABASE_URL=http://localhost:54321
SUPABASE_ANON_KEY=<anon-key>
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>

# Supabase Internal (for Supabase services)
SUPABASE_DB_URL=postgresql://postgres:${DB_PASSWORD}@db:5432/postgres
SUPABASE_JWT_SECRET=<jwt-secret>
SUPABASE_INTERNAL_JWKS=<jwks-json>

# Redis
REDIS_URL=redis://redis:6379/0

# Rate Limiting
RATE_LIMIT_ENABLED=true
...

# CORS
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Security
SESSION_SECRET_KEY=<strong-secret>
SESSION_COOKIE_SECURE=false
...
```

### 3.2 Frontend Environment (`frontend/.env.local` — not tracked)

```bash
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 3.3 Security Notes

- `.env` is **gitignored** (root `.gitignore`: `.env`, `.env.*`, `!.env.example`)
- `.env.example` contains **placeholder values only** — never real secrets
- Production: use Docker secrets / orchestrator secret injection, not `.env` files
- Database password: generated once, stored in `.env`, rotated if ever exposed
- Service role key: never exposed to frontend; only backend + Supabase services

---

## 4. Migration Sequence (Phased, No-Downtime Target)

### Phase A: Foundation (Core Infra)

| Step | Action | Verification |
|------|--------|--------------|
| A1 | Create `docker-compose.yml` + overrides + `.env.example` + root `.dockerignore` | `docker compose config --quiet` passes |
| A2 | Harden `backend/Dockerfile` (non-root user, healthcheck, wget) | `docker build` succeeds; `whoami` → `appuser` |
| A3 | Create `frontend/Dockerfile` (multi-stage: builder → runner) | `docker build` succeeds; `npm run build` passes |
| A4 | Create pre-migration backups (DB volume, storage volume) | Backup tarballs created + integrity verified |
| A5 | Stop old Supabase CLI stack (`supabase stop` or `docker compose down` on old project) | No containers named `supabase_*_backend` running |
| A6 | Start unified stack: `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d` | All 12 containers Up (healthy) |
| A7 | Verify DNS resolution from backend: `getent hosts db kong redis auth rest` | All resolve to `172.20.x.x` |
| A8 | Verify backend DB connectivity: `DATABASE_URL` uses `db:5432` | `/health/ready` returns `database: ok` |
| A9 | Verify Supabase auth: `curl -f http://localhost:54321/auth/v1/health` | 200 OK |
| A10 | Verify Supabase REST: `curl -f http://localhost:54321/rest/v1/` | 200 OK (with anon key) |

### Phase B: Frontend & Redis

| Step | Action | Verification |
|------|--------|--------------|
| B1 | Start frontend container (already in Phase A stack) | `curl -f http://localhost:3000` returns HTML |
| B2 | Verify frontend → backend via Docker DNS: `next.config.js` rewrites to `http://backend:8000` | SSR API calls succeed |
| B3 | Verify browser Supabase: `NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321` | Auth, Realtime, Storage work in browser |
| B4 | Verify Redis COD OTP flow: create COD order → OTP sent → verify | End-to-end COD flow works |
| B5 | Verify rate limiting: hit auth endpoint > 10/min | 429 returned |

### Phase C: Verification & Cutover

| Step | Action | Verification |
|------|--------|--------------|
| C1 | Run full test suite: `pytest backend/tests/` + `npm test` in frontend | All tests pass |
| C2 | Verify data integrity: counts match pre-migration (55 tables, 4 auth users, 2 profiles) | Counts identical |
| C4 | Load test: concurrent API requests, COD OTP, rate limit | No errors |
| C5 | Owner sign-off | Migration complete |

---

## 5. Dockerfile Hardening Specifications

### 5.1 `backend/Dockerfile`

```dockerfile
FROM python:3.11-slim AS base
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/*

# Install deps first (cache layer)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy app code
COPY --chown=appuser:appgroup app/ ./app/

# Non-root user (created in base for both stages)
RUN groupadd -r appgroup && useradd -r -g appgroup appuser
RUN mkdir -p /app && chown -R appuser:appgroup /app

USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 5.2 `frontend/Dockerfile`

```dockerfile
# Builder stage
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runner stage
FROM node:20-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
```

> **Note**: Requires `next.config.js` to have `output: 'standalone'` for standalone output.

### 5.3 Root `.dockerignore`

```
.git
.gitignore
*.md
docs/
scripts/
backup/
tmp/
__pycache__/
*.pyc
*.log
.env
.env.*
!.env.example
node_modules/
.next/
dist/
build/
*.tar.gz
*.dump
coverage/
playwright-report/
test-results/
*.local
.vscode/
.idea/
```

---

## 6. Compose File Structure

### 6.1 `docker-compose.yml` (Base — shared by dev/prod)

```yaml
services:
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
      target: runner
    container_name: aura-bell-frontend
    env_file: .env
    restart: unless-stopped
    networks:
      - aura-network

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: aura-bell-backend
    env_file: .env
    volumes:
      - ./backend/app:/app/app:ro
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - aura-network

  db:
    image: public.ecr.aws/supabase/postgres:17.11.0.018
    container_name: aura-bell-db
    env_file: .env
    environment:
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_USER: postgres
      POSTGRES_DB: postgres
    volumes:
      - supabase_db:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d postgres"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s
    restart: unless-stopped
    networks:
      - aura-network

  kong:
    image: public.ecr.aws/supabase/kong:2.8.1
    container_name: aura-bell-kong
    env_file: .env
    environment:
      KONG_DATABASE: "off"
      KONG_DECLARATIVE_CONFIG: /kong/kong.yml
      KONG_DNS_ORDER: LAST,A,SRV
      KONG_PLUGINS: request-transformer,cors,key-auth,acl
    volumes:
      - ./supabase/kong.yml:/kong/kong.yml:ro
    depends_on:
      - auth
      - rest
      - realtime
      - storage
      - studio
    restart: unless-stopped
    networks:
      - aura-network

  auth:
    image: public.ecr.aws/supabase/gotrue:v2.197.0
    container_name: aura-bell-auth
    env_file: .env
    environment:
      GOTRUE_DB_DRIVER: postgres
      GOTRUE_DB_DATABASE_URL: ${SUPABASE_DB_URL}
      GOTRUE_JWT_SECRET: ${SUPABASE_JWT_SECRET}
      GOTRUE_JWT_ISSUER: ${SUPABASE_URL}
      GOTRUE_API_HOST: 0.0.0.0
      GOTRUE_API_PORT: 9999
      GOTRUE_SITE_URL: http://localhost:3000
      GOTRUE_URI_ALLOW_LIST: http://localhost:3000
      GOTRUE_DISABLE_SIGNUP: "false"
      GOTRUE_JWT_EXP: 3600
      GOTRUE_REFRESH_TOKEN_ROTATION_ENABLED: "true"
      GOTRUE_SECURE_PASSWORD_CHANGE_ENABLED: "false"
      GOTRUE_MAILER_AUTOCONFIRM: "true"
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - aura-network

  rest:
    image: public.ecr.aws/supabase/postgrest:v16.5
    container_name: aura-bell-rest
    env_file: .env
    environment:
      PGRST_DB_URI: ${SUPABASE_DB_URL}
      PGRST_DB_SCHEMAS: public,graphql_public
      PGRST_DB_EXTRA_SEARCH_PATH: public,extensions
      PGRST_DB_MAX_ROWS: 1000
      PGRST_DB_ANON_ROLE: anon
      PGRST_JWT_SECRET: ${SUPABASE_INTERNAL_JWKS}
      PGRST_ADMIN_SERVER_PORT: 3001
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - aura-network

  realtime:
    image: public.ecr.aws/supabase/realtime:v2.154.0
    container_name: aura-bell-realtime
    env_file: .env
    environment:
      PORT: 4000
      DB_HOST: db
      DB_PORT: 5432
      DB_USER: postgres
      DB_PASSWORD: ${DB_PASSWORD}
      DB_NAME: postgres
      DB_AFTER_CONNECT_QUERY: "SET search_path TO public"
      API_JWT_SECRET: ${SUPABASE_JWT_SECRET}
      API_JWT_ISSUER: ${SUPABASE_URL}
      SECRET_KEY_BASE: ${SUPABASE_JWT_SECRET}
      ERL_AFLAGS: "-proto_dist inet_tcp"
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - aura-network

  storage:
    image: public.ecr.aws/supabase/storage-api:v1.90.1
    container_name: aura-bell-storage
    env_file: .env
    environment:
      ANON_KEY: ${SUPABASE_ANON_KEY}
      SERVICE_KEY: ${SUPABASE_SERVICE_ROLE_KEY}
      POSTGREST_URL: http://rest:3000
      PGRST_JWT_SECRET: ${SUPABASE_INTERNAL_JWKS}
      DATABASE_URL: ${SUPABASE_DB_URL}
      FILE_SIZE_LIMIT: 52428800
      STORAGE_BACKEND: local
      LOCAL_STORAGE_ROOT: /var/lib/storage
      ENABLE_IMAGE_TRANSFORMATION: "true"
      ENABLE_S3_PROTOCOL: "true"
    volumes:
      - supabase_storage:/var/lib/storage
    depends_on:
      - rest
      - db
    restart: unless-stopped
    networks:
      - aura-network

  studio:
    image: public.ecr.aws/supabase/studio:2026.11.09-sha-1567384
    container_name: aura-bell-studio
    env_file: .env
    environment:
      STUDIO_PG_META_URL: http://pgmeta:8080
      STUDIO_SUPABASE_URL: ${SUPABASE_URL}
      SUPABASE_ANON_KEY: ${SUPABASE_ANON_KEY}
      SUPABASE_SERVICE_ROLE_KEY: ${SUPABASE_SERVICE_ROLE_KEY}
      SUPABASE_DB_URL: ${SUPABASE_DB_URL}
      STUDIO_DEFAULT_ORGANIZATION: AuraBell
      STUDIO_DEFAULT_PROJECT: backend
    depends_on:
      - pgmeta
      - kong
    restart: unless-stopped
    networks:
      - aura-network

  pgmeta:
    image: public.ecr.aws/supabase/postgres-meta:v0.100.0
    container_name: aura-bell-pgmeta
    env_file: .env
    environment:
      PG_META_PORT: 8080
      PG_META_DATABASE_URL: ${SUPABASE_DB_URL}
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
    networks:
      - aura-network

  inbucket:
    image: public.ecr.aws/supabase/mailpit:v1.31.3
    container_name: aura-bell-inbucket
    environment:
      MP_SMTP_AUTH_ACCEPT_ANY: "true"
      MP_SMTP_AUTH_ALLOW_INSECURE: "true"
    restart: unless-stopped
    networks:
      - aura-network

  redis:
    image: redis:7-alpine
    container_name: aura-bell-redis
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5
    restart: unless-stopped
    networks:
      - aura-network

volumes:
  supabase_db:
    name: aura-bell-db
  supabase_storage:
    name: aura-bell-storage
  redis_data:
    name: aura-bell-redis

networks:
  aura-network:
    driver: bridge
    name: aura-network
    ipam:
      config:
        - subnet: 172.20.0.0/16
```

### 6.2 `docker-compose.dev.yml` (Development Override)

```yaml
services:
  frontend:
    build:
      target: builder
    command: ["npm", "run", "dev"]
    volumes:
      - ./frontend:/app
      - /app/node_modules
      - /app/.next
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      - NODE_ENV=development
      - WATCHPACK_POLLING=true

  backend:
    command: ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
    ports:
      - "127.0.0.1:8000:8000"
    volumes:
      - ./backend/app:/app/app

  db:
    ports:
      - "127.0.0.1:54322:5432"  # localhost-only for admin tools

  kong:
    ports:
      - "127.0.0.1:54321:8000"

  studio:
    ports:
      - "127.0.0.1:54323:3000"

  inbucket:
    ports:
      - "127.0.0.1:54324:8025"
```

### 6.3 `docker-compose.prod.yml` (Production Override)

```yaml
services:
  frontend:
    # Uses base runner stage (no dev command, no volumes, no hot reload)
    ports: []  # Behind reverse proxy (nginx/traefik)

  backend:
    # No reload, no bind mount
    ports: []  # Behind reverse proxy

  db:
    # No port publication — internal only
    ports: []

  kong:
    # No port publication — internal only; frontend uses published Kong in dev
    # In production: frontend uses Supabase hosted project; Kong may be external
    ports: []

  studio:
    # Disabled in production
    profiles: ["studio"]
    ports: []

  inbucket:
    # Disabled in production
    profiles: ["tools"]
    ports: []
```

---

## 7. Pre-Migration Validation Checklist

- [ ] **Backup verified**: `aura_bell_backup.dump` (690261 bytes, SHA256 `7A86CD66B2AA6ACCDF3B3443BEF4A23AC74EA4B63E384EC5816D148C48D45747`) — restore test passed (55 tables, 4 auth users, 2 profiles)
- [ ] **No secrets in git**: `.env`, `.env.*` in `.gitignore`; `.env.example` placeholders only
- [ ] **Supabase CLI state documented**: `project_id = "backend"` in config.toml; CLI drift known
- [ ] **Port availability**: 3000, 54321, 54322, 54323, 54324, 8000 free on `127.0.0.1`
- [ ] **Old compose files preserved**: `backend/docker-compose.yml` unchanged (rollback path)
- [ ] **Owner approval obtained** for this plan

---

## 8. Go/No-Go Criteria

### Go (All Must Pass)

- [ ] Pre-migration backups created and verified restorable
- [ ] `docker compose config --quiet` passes (no syntax errors)
- [ ] All 12 services healthy after `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d`
- [ ] Backend `/health/ready` returns `{"database":"ok","redis":"ok","supabase_jwks":"ok"}`
- [ ] `docker exec aura-bell-backend getent hosts db kong redis auth rest` — all resolve
- [ ] Frontend loads on `http://localhost:3000`
- [ ] COD OTP flow works end-to-end (Redis configured)
- [ ] Frontend browser auth/realtime/storage works via `http://localhost:54321`
- [ ] Rollback procedure tested (stop new stack, start old backend compose)

### No-Go (Any One Blocks)

- [ ] Backup failed or unverified
- [ ] Backend cannot reach `db:5432` or `kong:8000`
- [ ] Secrets committed to git accidentally
- [ ] Data corruption detected during migration test
- [ ] Frontend cannot build/run in Docker
- [ ] Owner has not given explicit approval

---

## 9. Approval Gate

**Do not implement any migration changes until explicit owner approval of this plan.**

On approval:
1. Owner reviews and signs off on this Migration Plan (MP-015)
2. Owner reviews and signs off on Migration Risks (MR-010)
3. Owner reviews and signs off on Rollback Plan (RP-015)
4. Implementation proceeds per Phase A → B → C sequence
5. Migration Report (TASK_015_MIGRATION_REPORT.md) generated post-migration

On rejection:
1. No changes to source code, Dockerfiles, compose files, `.env`, database, or volumes
2. Current architecture remains as-is
3. This document serves as reference for future attempts

---

## 10. Deliverables

| Document | Path | Purpose |
|----------|------|---------|
| Migration Plan | `docs/docker/TASK_015_MIGRATION_PLAN.md` | This document — architecture, sequence, verification |
| Migration Report | `docs/docker/TASK_015_MIGRATION_REPORT.md` | Post-migration: actual steps, timings, issues, test results |
| Rollback Plan | `docs/docker/TASK_015_ROLLBACK_PLAN.md` | Step-by-step rollback with verification |

---

*End of Migration Plan — Awaiting Owner Approval*