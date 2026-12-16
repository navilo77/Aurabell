# Phase 1 Implementation Plan — AuraBell Docker Migration

**Document ID**: FP-011-PHASE1
**Date**: December 5, 2026
**Status**: Preparation — read-only design, awaiting explicit approval
**Basis**: Architecture Decision ADR-010 (Option B — Unified Docker Compose)

**CRITICAL SAFETY**: Never delete or overwrite existing volumes, never run `docker compose down -v`, never reset or recreate the database, never expose service-role keys, never print secrets, never remove running containers, never change active Docker configuration during this preparation task.

---

## 1. Overview

Phase 1 establishes the foundation for the unified Docker Compose architecture. It
consists of four tasks (A1–A4) that must be completed sequentially before Phase 2
(Frontend & Redis) and Phase 3 (Verification & Cleanup). This document only
designates the changes; none are implemented until explicit approval.

### 1.1 Phase 1 Scope

| Task | Description | Key Outcomes |
|------|-------------|--------------|
| A1 | Root unified compose + dev/prod overlays | Network, volumes, service definitions |
| A2 | Backend Dockerfile hardening | Non-root user + healthcheck |
| A3 | Root environment configuration | Shared `.env`, migrated backend `.env` |
| A4 | Supabase config updates | Disable edge runtime, tighten network restrictions |

### 1.2 Critical Safety Rules (Reinforced)

- No `docker compose down -v` at any point
- No volume deletion or recreation
- No database schema or data changes
- No secret value disclosure
- No container stop/start/remove
- All modifications are declarative (compose/env/config edits only)

---

## 2. Task A1: Root Unified Docker Compose

### 2.1 Files to Create

| File | Purpose |
|------|---------|
| `docker-compose.yml` (root) | Single source of truth for all services |
| `docker-compose.dev.yml` (root) | Development overrides (bind mounts, reload) |
| `docker-compose.prod.yml` (root) | Production overrides (resource limits, no mounts) |
| `.env.example` (root) | Template environment variables (no secrets) |
| `.dockerignore` (root) | Build context exclusion rules |

### 2.2 Docker Compose Design (Conceptual — not yet created)

**Network**: `aura-network` (bridge driver, shared by all services)

**Services**:

| Service | Image | Ports (dev) | Network | Purpose |
|---------|-------|-------------|---------|---------|
| backend | build: ./backend | 127.0.0.1:8000:8000 | aura-network | FastAPI app |
| db | postgres:17.11.0.018 | none (internal) | aura-network | PostgreSQL |
| redis | redis:7-alpine | 127.0.0.1:6379:6379 | aura-network | Redis |
| kong | kong:2.8.1 | 127.0.0.1:54321:8000 | aura-network | API gateway |
| auth | gotrue:v2.197.0 | none (internal) | aura-network | GoTrue |
| rest | postgrest:v16.5 | none (internal) | aura-network | PostgREST |
| realtime | realtime:v2.154.0 | none (internal) | aura-network | Realtime |
| storage | storage-api:v1.90.1 | none (internal) | aura-network | Storage API |
| studio | studio:2026.11.09 | 127.0.0.1:54323:3000 | aura-network | Studio UI |
| inbucket | mailpit:v1.31.3 | 127.0.0.1:54324:8025 | aura-network | Mailpit |
| edge-runtime | excluded | — | — | — (no edge functions) |

**Volumes**: `postgres-data`, `redis-data`, `storage-data`

**Key Design**: All services attach to `aura-network`. No `host.docker.internal`.
Internal communication via Docker DNS: `db:5432`, `redis:6379`, `kong:8000`, etc.

### 2.3 Commands (for use after approval)

```bash
# Verify compose config validates
docker compose config --quiet

# Verify network creation
docker network create aura-network

# Preview stack
docker compose config
```

### 2.4 Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Compose file syntax error preventing startup | Medium | High | `docker compose config --quiet` before any `up` |
| Port conflict on 127.0.0.1:54321 (existing host service) | Low | Medium | Verify host port availability; use different dev port if needed |
| Service name collision with existing compose project | Low | Medium | Use project name consistently (default: dirname) |

### 2.5 Rollback

- Delete all root compose files (`docker-compose.yml`, `docker-compose.dev.yml`, `docker-compose.prod.yml`, `.env.example`, `.dockerignore`)
- Restore `backend/docker-compose.yml` as source of truth
- Resume `supabase start` workflow
- Verify volumes preserved (`docker volume ls`)

### 2.6 Tests

- `docker compose config --quiet` must pass
- Validate network: `docker network ls` lists `aura-network`

---

## 3. Task A2: Backend Dockerfile Hardening

### 3.1 Files to Modify

| File | Change |
|------|--------|
| `backend/Dockerfile` | Rewrite with non-root user and healthcheck |

### 3.2 Dockerfile Design (Conceptual — not yet applied)

```dockerfile
FROM python:3.11-slim

# Create non-root user
RUN groupadd -r appgroup && useradd -r -g appgroup appuser

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Install deps first (layer caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy source with ownership
COPY --chown=appuser:appgroup app/ ./app/

# Switch to non-root
USER appuser

EXPOSE 8000

# Health check for orchestration
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 3.4 Commands (for use after approval)

```bash
# Rebuild image with new Dockerfile
docker build -t aura-bell-backend ./backend

# Verify non-root user
docker run --rm --name test-backend aura-bell-backend whoami

# Verify healthcheck
docker inspect aura-bell-backend --format '{{json .State.Health}}'

# Quick runtime test
docker run -d --name temp-backend -p 8000:8000 aura-bell-backend
curl -f http://localhost:8000/health
docker stop temp-backend && docker rm temp-backend
```

### 3.5 Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Non-root user cannot write to /app/app for runtime files | Medium | Medium | Ensure all files are pre-owned; use volumes for runtime data |
| Healthcheck fails due to missing dependencies at startup | Medium | Medium | Use `start-period: 10s` to tolerate slow startup |
| wget not available in python:3.11-slim base | Medium | Low | Use `python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"` instead |

### 3.5 Rollback

- `git checkout backend/Dockerfile` (restore original)
- Rebuild original image: `docker build -t aura-bell-backend ./backend`

### 3.6 Tests

- `docker build -t aura-bell-backend ./backend` must succeed
- `docker run --rm --name test_backend whoami aura-bell-backend` must output `appuser` (not `root`)
- `curl -f http://localhost:8000/health` must return `{"status": "ok"}`

---

## 4. Task A3: Root Environment Configuration

### 4.1 Files to Modify

| File | Change |
|------|--------|
| `backend/.env` | Update DATABASE_URL and SUPABASE_URL to Docker DNS names |
| `.env.example` (root) | Create with all variables using service DNS |

### 4.2 Environment Design (Conceptual — not yet created)

**Root `.env.example`**:

```
# Aura Bell — Root Environment Configuration
# All values use Docker service DNS names; not host IPs.

# Supabase
POSTGRES_PASSWORD=postgres  # To be rotated to strong value in prod
POSTGRES_USER=postgres
POSTGRES_DB=postgres
JWT_SECRET=<generate-32-byte>
ANON_KEY=<generate>
SERVICE_ROLE_KEY=<generate>

# Database
DATABASE_URL=postgresql+asyncpg://postgres:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB}

# Supabase URLs (via Kong)
SUPABASE_URL=http://kong:8000
SUPABASE_ANON_KEY=${ANON_KEY}
SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}

# Redis
REDIS_URL=redis://redis:6379/0

# Application
APP_ENV=development

# Frontend
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321  # Published Kong port
NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_KEY}
```

**Backend `.env`** (updated):

```
APP_NAME="Aura Bell API"
APP_ENV=development
DATABASE_URL=postgresql+asyncpg://postgres:postgres@db:5432/postgres
SUPABASE_URL=http://kong:8000
SUPABASE_ANON_KEY="sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH"
SUPABASE_SERVICE_ROLE_KEY="sb_secret_N7UND0UgjKTVK-Uodkm0Hg_xSvEMPvz"
```

### 4.3 Commands (for use after approval)

```bash
# Update backend .env with new DATABASE_URL and SUPABASE_URL values
# Create root .env.example

# Validate compose reads env correctly
docker compose config

# Verify backend container reads new env
docker exec aura-bell-backend env | grep -E "DATABASE_URL|SUPABASE_URL"
```

### 4.4 Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Backend cannot resolve `db:5432` DNS name | Medium | Critical | Ensure `aura-network` exists; test `docker exec <container> getent hosts db` |
| Frontend `NEXT_PUBLIC_SUPABASE_URL` uses `localhost:54321` | Medium | Medium | This is correct — browser cannot use Docker DNS; binds to host port 54321 |
| Root `.env.example` accidentally committed | Low | Critical | `.gitignore` includes `.env`; `!.env.example` allowlist ensures only template is safe |

### 4.5 Rollback

- Restore old `backend/.env` (DATABASE_URL=127.0.0.1:54322, SUPABASE_URL=http://127.0.0.1:54321)
- Delete root `.env.example`
- Restore compose state as before

### 4.5 Tests

- `docker exec aura-bell-backend env | grep DATABASE_URL` shows `db:5432`
- `docker exec aura-bell-backend env | grep SUPABASE_URL` shows `kong:8000`
- `docker compose config --quiet` passes

---

## 5. Task A4: Supabase Configuration Updates

### 4.1 Files to Modify

| File | Change |
|------|--------|
| `backend/supabase/config.toml` | Disable edge runtime; tighten network restrictions; ensure project_id |

### 4.2 config.toml Design (Conceptual — not yet applied)

```toml
# ... existing config ...
project_id = "backend"  # must match compose service reference

# ... existing ...

[edge_runtime]
enabled = false  # no edge functions exist

# ... existing ...

[db.network_restrictions]
enabled = false  # or set allowed_cidrs explicitly; 0.0.0.0/0 is insecure

# ... existing ...
```

### 4.3 Commands (for use after approval)

```bash
# Edit config.toml: enabled = false for edge_runtime
# Verify supabase CLI still works for migrations
supabase db push --dry-run

# Also validate config.toml syntax
supabase config validate 2>&1 || true
```

### 4.5 Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| config.toml edit breaks supabase CLI commands | Low | Medium | Always test `supabase db push --dry-run` after edit |
| project_id = "backend" doesn't match compose service names | Low | Medium | Consistently use `backend` throughout; verify in compose file |

### 4.6 Rollback

- Restore original config.toml (git checkout)
- Retest `supabase start` if edge runtime needed

### 4.7 Tests

- `supabase db push --dry-run` succeeds
- `supabase status` no longer fails on project mismatch (note: may still need `supabase link`)

---

## 6. Phase 1 Deliverable Summary

| Task | New Files | Modified Files | Key Risk | Rollback |
|------|-----------|----------------|----------|----------|
| A1 | docker-compose.yml, docker-compose.dev.yml, docker-compose.prod.yml, .env.example, .dockerignore | — | Compose syntax error | Delete root files; restore backend compose |
| A2 | — | backend/Dockerfile | Non-root user issues | git checkout Dockerfile |
| A3 | .env.example (root) | backend/.env | DNS resolution failure | Restore old .env values |
| A4 | — | backend/supabase/config.toml | CLI breakage | git checkout config.toml |

---

## 7. Phase 1 Go/No-Go Criteria

### Go (all must pass before Phase 2 begins):

- [ ] `docker compose config --quiet` passes
- [ ] Backend `.env` has `DATABASE_URL` referencing `db:5432`
- [ ] Backend `.env` has `SUPABASE_URL` referencing `kong:8000`
- [ ] Backend Dockerfile rebuilds successfully
- [ ] `docker exec aura-bell-backend whoami` outputs non-root user
- [ ] `backend/supabase/config.toml` has `edge_runtime enabled = false`
- [ ] `backend/supabase/config.toml` has updated `network_restrictions` (if changed)
- [ ] Root `.env.example` created with all Docker DNS references
- [ ] All orphaned volumes (`supabase_db_Aura_bell`, etc.) documented (not deleted)
- [ ] Owner explicitly approves Phase 1 plan

### No-Go (any one blocks Phase 2):

- [ ] `docker compose config --quiet` fails
- [ ] Backend cannot resolve `db:5432` after compose up
- [ ] Backend Dockerfile fails to rebuild or non-root user test fails
- [ ] config.toml edit breaks `supabase db push --dry-run`
- [ ] Owner does not approve Phase 1 plan
