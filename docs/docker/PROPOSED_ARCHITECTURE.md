# Proposed Professional Docker Architecture — Aura Bell

## Executive Summary

This document proposes a production-grade, portable, and maintainable Docker architecture for
Aura Bell that addresses the weaknesses identified in the current architecture audit. The
recommended approach is **Option B: Unified Docker Compose Orchestration** with a single
compose file (or modularized include files) that brings all services onto a shared Docker
network, enabling service-to-service communication via Docker DNS (service names) and
eliminating the `host.docker.internal` dependency.

---

## 1. Architecture Options Comparison

### Option A: Keep Supabase CLI Managing Its Own Containers

**Current approach** — Supabase CLI (`supabase start`) launches and manages the Supabase stack
independently. The backend runs in a separate compose file.

| Aspect | Assessment |
|--------|------------|
| **Pros** | - Familiar Supabase workflow<br>- Supabase CLI handles version management<br>- Easy Supabase upgrades via CLI |
| **Cons** | - **Separate Docker networks** (current state)<br>- Requires `host.docker.internal` (Windows-only)<br>- Frontend outside Docker<br>- No unified health monitoring<br>- Cannot use Docker service names for inter-service comms<br>- Supabase CLI may recreate containers, breaking external references |
| **Portability** | ❌ Low — Windows-specific |
| **Maintenance Complexity** | Medium — Two orchestration systems |
| **Operational Risk** | High — Network isolation causes runtime failures on Linux/CI |

---

### Option B: Unified Docker Compose Orchestration (RECOMMENDED)

Single `docker-compose.yml` (or modularized with `include:`) that defines all services:
backend, frontend, and all Supabase components on **one shared bridge network**.

| Aspect | Assessment |
|--------|------------|
| **Pros** | - **Single network** — all services communicate via Docker DNS (`db`, `auth`, `rest`, etc.)<br>- **Portable** — works identically on Windows, Linux, macOS, CI/CD<br>- **Frontend containerized** — reproducible dev/prod builds<br>- **Unified health checks** and restart policies<br>- **Service discovery** via container names<br>- **Consistent environment** via shared `.env` or per-service env_files<br>- **Single source of truth** for infrastructure |
| **Cons** | - Larger compose file (can be modularized with `include:` or multiple files via `docker compose -f`)<br>- Supabase version upgrades require compose updates (not `supabase start`)<br>- Edge runtime needs dedicated handling (currently exited) |
| **Portability** | ✅ High — standard Docker Compose |
| **Maintenance Complexity** | Low — single orchestration layer |
| **Operational Risk** | Low — standard Docker patterns |

**Key Design**: Map Supabase config.toml settings to compose service definitions. Supabase images
are publicly available on ECR (`public.ecr.aws/supabase/*`). All services share
`aura-network` (custom bridge). Database persistence via named volume `postgres-data`.

---

### Option C: Separate Compose Files for Application and Infrastructure

`docker-compose.infra.yml` (Supabase services) + `docker-compose.app.yml` (frontend, backend).
Linked via `network_mode: "service:..."` or external network.

| Aspect | Assessment |
|--------|------------|
| **Pros** | - Separation of concerns (infra vs app)<br>- Infra can be managed by platform team<br>- Supabase updates independent of app |
| **Cons** | - Still requires **external network** bridging two compose projects<br>- `network_mode: "service:<name>"` couples containers tightly<br>- Complex startup ordering<br>- Dual `docker compose` invocations<br>- Health checks across compose boundaries are hard |
| **Portability** | Medium — external network works but adds complexity |
| **Maintenance Complexity** | High — two compose projects, explicit dependencies |
| **Operational Risk** | Medium — network boundary is a failure domain |

---

### Recommendation: Option B — Unified Docker Compose

**Rationale**:
1. **Single network** eliminates the `host.docker.internal` anti-pattern
2. **Frontend containerization** enables CI/CD parity and reproducible deployments
3. **Unified health checks** allow orchestration-aware restarts
4. **Service DNS names** (`db`, `kong`, `auth`, `rest`, `storage`, `realtime`) replace hardcoded IPs
5. **Single `docker compose up`** brings the entire stack up
6. **Modularity via `include:`** (Docker Compose v2.20+) keeps the file maintainable

---

## 2. Proposed Service Architecture

### Shared Network

```yaml
networks:
  aura-network:
    driver: bridge
    # Optional: enable IPv6, custom subnet, etc.
```

All services attach to `aura-network`. No port publishing needed for internal communication.

### Services

| Service | Image | Internal Ports | Published Ports (Dev) | Purpose |
|---------|-------|----------------|----------------------|---------|
| `frontend` | Custom (Next.js multi-stage) | 3000 | 3000:3000 | Next.js dev/prod server |
| `backend` | Custom (python:3.11-slim) | 8000 | 8000:8000 | FastAPI API server |
| `db` | postgres:17 | 5432 | — (internal only) | PostgreSQL database |
| `kong` | kong:2.8.1 | 8000, 8443 | 54321:8000 | API gateway |
| `auth` | gotrue:v2.197.0 | 9999 | — | GoTrue auth |
| `rest` | postgrest:v16.5 | 3000 | — | PostgREST |
| `realtime` | realtime:v2.154.0 | 4000 | — | Realtime websockets |
| `storage` | storage-api:v1.90.1 | 5000 | — | Storage API |
| `studio` | studio:2026.11.09 | 3000 | 54323:3000 | Supabase Studio UI |
| `pg-meta` | postgres-meta:v0.100.0 | 8080 | — | Postgres metadata |
| `inbucket` | mailpit:v1.31.3 | 8025, 1025, 110 | 54324:8025 | Email testing |
| `edge-runtime` | edge-runtime:v1.78.1 | 8000, 8083 | — | Deno edge functions |

### Connectivity Matrix (Service Names)

```
Frontend (browser) ──▶ http://localhost:3000 ──▶ Frontend container
Frontend (API) ──▶ /api/* rewrites ──▶ http://backend:8000/api/*
Backend ──▶ DATABASE_URL ──▶ postgresql://postgres:postgres@db:5432/postgres
Backend ──▶ SUPABASE_URL ──▶ http://kong:8000 (or auth:9999 for JWKS)
Backend ──▶ REDIS_URL ──▶ redis://redis:6379/0 (new service)
Frontend (Supabase JS) ──▶ NEXT_PUBLIC_SUPABASE_URL ──▶ http://kong:8000
```

**No `127.0.0.1` or `host.docker.internal` in any configuration.**

---

## 3. Environment Configuration Strategy

### Shared `.env` (root, gitignored)

```
# Supabase
POSTGRES_PASSWORD=postgres
POSTGRES_USER=postgres
POSTGRES_DB=postgres
JWT_SECRET=<generated>
ANON_KEY=<generated>
SERVICE_ROLE_KEY=<generated>

# Backend
DATABASE_URL=postgresql+asyncpg://postgres:postgres@db:5432/postgres
SUPABASE_URL=http://kong:8000
SUPABASE_ANON_KEY=${ANON_KEY}
SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
REDIS_URL=redis://redis:6379/0
APP_ENV=development

# Frontend
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321  # Via Kong published port
NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_KEY}
```

### Per-Service `env_file` (optional overrides)

- `backend/.env` → dev-specific overrides (log levels, rate limits)
- `frontend/.env.local` → Next.js public vars (auto-loaded)
- Production uses separate `.env.prod` with secure values

---

## 4. Frontend Containerization (New)

### `frontend/Dockerfile` (Multi-stage)

```dockerfile
# Base
FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci

# Development
FROM base AS development
EXPOSE 3000
CMD ["npm", "run", "dev"]

# Build
FROM base AS builder
COPY . .
RUN npm run build

# Production
FROM node:20-alpine AS production
WORKDIR /app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
EXPOSE 3000
USER node
CMD ["node", "server.js"]
```

### Compose Service

```yaml
frontend:
  build:
    context: ./frontend
    dockerfile: Dockerfile
    target: development  # or 'production'
  container_name: aura-frontend
  ports:
    - "3000:3000"
  env_file:
    - .env
  volumes:
    - ./frontend:/app
    - /app/node_modules
  networks:
    - aura-network
  depends_on:
    - backend
  restart: unless-stopped
  healthcheck:
    test: ["CMD", "wget", "-q", "--spider", "http://localhost:3000"]
    interval: 30s
    timeout: 10s
    retries: 3
```

---

## 5. Backend Dockerfile Hardening

```dockerfile
FROM python:3.11-slim

# Security: non-root user
RUN groupadd -r appgroup && useradd -r -g appgroup appuser

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install deps first (layer caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source
COPY --chown=appuser:appgroup app/ ./app/

# Switch to non-root
USER appuser

EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 6. Redis Service (Missing in Current)

```yaml
redis:
  image: redis:7-alpine
  container_name: aura-redis
  ports:
    - "6379:6379"
  volumes:
    - redis-data:/data
  networks:
    - aura-network
  restart: unless-stopped
  healthcheck:
    test: ["CMD", "redis-cli", "ping"]
    interval: 10s
    timeout: 3s
    retries: 5
```

---

## 7. Volumes

```yaml
volumes:
  postgres-data:
  redis-data:
```

PostgreSQL data persists across container restarts. Named volumes are portable and
managed by Docker.

---

## 8. Health Checks and Dependencies

All services declare `healthcheck`. Backend depends on `db` and `redis` with
`condition: service_healthy`. Frontend depends on `backend`. Supabase services
depend on `db` (Kong, Auth, REST, Realtime, Storage, pg-meta, Studio).

```yaml
backend:
  depends_on:
    db:
      condition: service_healthy
    redis:
      condition: service_healthy
    kong:
      condition: service_healthy

frontend:
  depends_on:
    backend:
      condition: service_healthy
```

---

## 9. Development vs Production

### Development Overlay (`docker-compose.override.yml`)

```yaml
services:
  backend:
    volumes:
      - ./backend/app:/app/app
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

  frontend:
    build:
      target: development
    volumes:
      - ./frontend:/app
      - /app/node_modules
```

### Production (`docker-compose.prod.yml`)

```yaml
services:
  backend:
    build:
      target: production
    volumes: []
    deploy:
      resources:
        limits:
          cpus: '0.5'
          memory: 512M

  frontend:
    build:
      target: production
    volumes: []
```

---

## 10. Supabase Version Management

- Pin all Supabase images to specific SHA tags (as in current config.toml)
- Update via compose file edit + `docker compose pull` + `docker compose up -d`
- Avoids `supabase start` recreating containers with potentially different configs

---

## 11. Migration Path from Current Architecture

1. Create `docker-compose.yml` at project root with all services
2. Migrate `backend/.env` values to root `.env` with service DNS names
3. Add `frontend/Dockerfile` and frontend service
4. Add `redis` service
5. Move `backend/Dockerfile` to include non-root user + healthcheck
6. Test on Linux CI (GitHub Actions / GitLab CI)
7. Deprecate `backend/docker-compose.yml` and `supabase start` workflow
8. Document new `docker compose up` workflow

---

## 12. Advantages of Proposed Architecture

| Dimension | Improvement |
|-----------|-------------|
| **Portability** | Works on Windows, macOS, Linux, CI without modification |
| **Security** | Non-root containers, no exposed internal ports, service-to-service isolation |
| **Observability** | Unified health checks, centralized logging via Docker |
| **Maintainability** | Single source of truth, declarative infrastructure |
| **Developer Experience** | `docker compose up` brings full stack; hot-reload via override |
| **Scalability** | Ready for Kubernetes via Kompose or direct translation |
| **Disaster Recovery** | Named volumes + compose down/up = fast recovery |

---

## 13. Risk Mitigation

| Risk | Mitigation |
|------|------------|
| Supabase image incompatibility | Test in CI before merge; use exact tags from config.toml |
| Edge runtime stability | Start with edge-runtime disabled; enable after validation |
| Database migration during upgrade | Use init containers or separate migration step |
| Secrets in `.env` | Use Docker secrets / GitHub Actions secrets in CI; never commit `.env` |
| Frontend build time | Use multi-stage build + build cache; pre-install deps in base image |