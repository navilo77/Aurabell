# Architecture Decision — Aura Bell Docker Deployment

**Document ID**: ADR-010
**Date**: December 5, 2026
**Author**: Senior DevOps Architect (Read-Only Audit)
**Status**: Proposed — awaiting owner approval
**Supersedes**: PROPOSED_ARCHITECTURE.md (Option B recommendation)

---

## 1. Context

This Architecture Decision Record (ADR) validates the proposed Docker architecture
from the initial audit (docs/docker/PROPOSED_ARCHITECTURE.md) against the actual
Aura Bell codebase, running Docker environment, and operational constraints.

### Evidence Base

All findings are based on read-only inspection of:
- Running Docker containers (11 total, 10 running, 1 exited)
- Source code (backend FastAPI app, frontend Next.js app)
- Configuration files (Dockerfile, docker-compose.yml, config.toml, .env)
- Runtime connectivity tests (from inside backend container)
- Container logs (edge runtime)

---

## 2. Decision Drivers

| Driver | Description | Weight |
|--------|-------------|--------|
| **Portability** | Must work on Windows, Linux, macOS, CI/CD without modification | HIGH |
| **Security** | No publicly exposed database, no root containers, no hardcoded secrets | HIGH |
| **Maintainability** | Single source of truth for infrastructure; easy upgrades | HIGH |
| **Developer Experience** | `docker compose up` brings full stack; hot-reload in dev | MEDIUM |
| **Supabase Compatibility** | Must work with Supabase CLI for migrations and local dev | MEDIUM |
| **Operational Risk** | Minimal downtime during migration; easy rollback | MEDIUM |
| **Scalability** | Ready for future Kubernetes / cloud deployment | LOW |

---

## 3. Options Considered

### Option A: Keep Supabase CLI Managing Its Own Containers (Current)

**Description**: Supabase CLI (`supabase start`) launches and manages the Supabase stack
independently. Backend runs in a separate compose file.

**Technical Evidence**:
- Supabase CLI v3.1.0 installed (v3.5.0 available)
- `supabase status` fails: "No such container: supabase_db_Aura_bell" — CLI is looking for
  a container from a different project instance ("Aura_bell" vs "backend")
- Orphan volumes exist: `supabase_db_Aura_bell`, `supabase_edge_runtime_Aura_bell`,
  `supabase_storage_Aura_bell` — evidence of dual project instances
- Current running containers use `_backend` suffix, but CLI config project_id = "backend"
  — mismatch between CLI state and running stack

**Pros**:
- Familiar Supabase workflow (`supabase start`, `supabase db reset`)
- Supabase CLI handles version management and image pulls
- Easy Supabase upgrades via CLI

**Cons**:
- **Separate Docker networks** (backend_default vs supabase_network_backend)
- **Requires `host.docker.internal`** (Docker Desktop Windows-only) for cross-network
  connectivity — **breaks on Linux/CI**
- **Frontend not containerized** — runs on host
- **No unified health monitoring** — no dependency health gating
- **Cannot use Docker service names** for inter-service communication
- **Supabase CLI may recreate containers**, breaking external references
- **Orphan volumes** from previous project instances accumulate
- **CLI state drift** — CLI thinks project is "Aura_bell" but running is "backend"

**Portability**: ❌ Low — Windows-specific `host.docker.internal`
**Maintenance Complexity**: Medium — Two orchestration systems (CLI + compose)
**Operational Risk**: High — Network isolation causes runtime failures on Linux/CI

**Verdict**: ❌ **REJECTED** — Not portable, not maintainable, CLI state drift is a hazard.

---

### Option B: Unified Docker Compose Orchestration (RECOMMENDED)

**Description**: Single `docker-compose.yml` (or modularized with `include:`) that defines
all services: backend, frontend, and all Supabase components on **one shared bridge network**.

**Technical Evidence**:
- Docker Compose v5.1.4 available (supports `include:`, `depends_on: condition`, healthchecks)
- All Supabase images are publicly available on ECR (`public.ecr.aws/supabase/*`)
- config.toml settings are mappable to compose service definitions
- Backend code already uses environment variables for all configuration (no hardcoded IPs)
- Frontend `next.config.js` rewrites are configurable (currently `127.0.0.1:8000`)
- Redis is a Python dependency (`redis>=5.0`) and used in code (rate limiting, COD OTP)

**Pros**:
- **Single network** — all services communicate via Docker DNS (`db`, `kong`, `auth`, etc.)
- **Portable** — works identically on Windows, Linux, macOS, CI/CD
- **Frontend containerized** — reproducible dev/prod builds
- **Unified health checks** and restart policies
- **Service discovery** via container names
- **Consistent environment** via shared `.env` or per-service env_files
- **Single source of truth** for infrastructure
- **No `host.docker.internal`** dependency
- **Supabase CLI still usable** for migrations (`supabase db push`) against the containerized DB

**Cons**:
- Larger compose file (can be modularized with `include:` or multiple files via `docker compose -f`)
- Supabase version upgrades require compose updates (not `supabase start`)
- Edge runtime needs dedicated handling (currently exited; no edge functions exist)

**Portability**: ✅ High — standard Docker Compose
**Maintenance Complexity**: Low — single orchestration layer
**Operational Risk**: Low — standard Docker patterns

**Verdict**: ✅ **RECOMMENDED** — Best balance of portability, security, and maintainability.

---

### Option C: Separate Compose Files for Application and Infrastructure

**Description**: `docker-compose.infra.yml` (Supabase services) + `docker-compose.app.yml`
(frontend, backend). Linked via `network_mode: "service:..."` or external network.

**Technical Evidence**:
- Would require `external: true` network definition in both compose files
- `network_mode: "service:<name>"` couples containers tightly (shares network namespace)
- Complex startup ordering across two compose invocations
- Health checks across compose boundaries are hard to coordinate

**Pros**:
- Separation of concerns (infra vs app)
- Infra can be managed by platform team
- Supabase updates independent of app

**Cons**:
- Still requires **external network** bridging two compose projects
- `network_mode: "service:<name>"` couples containers tightly
- Complex startup ordering
- Dual `docker compose` invocations
- Health checks across compose boundaries are hard
- No single `docker compose up` for full stack

**Portability**: Medium — external network works but adds complexity
**Maintenance Complexity**: High — two compose projects, explicit dependencies
**Operational Risk**: Medium — network boundary is a failure domain

**Verdict**: ❌ **REJECTED** — Unnecessary complexity for Aura Bell's single-team context.

---

## 4. Decision

**Option B — Unified Docker Compose Orchestration** is the recommended architecture.

### Rationale

1. **Single network eliminates `host.docker.internal`** — the current architecture's
   biggest portability flaw. All services communicate via Docker DNS service names.

2. **Frontend containerization** enables CI/CD parity and reproducible deployments.
   Currently the frontend runs on the host, which is not reproducible.

3. **Unified health checks** allow orchestration-aware restarts and dependency ordering.
   Currently the backend has no healthcheck and starts independently of Supabase.

4. **Service DNS names** (`db`, `kong`, `auth`, `rest`, `storage`, `realtime`) replace
   hardcoded IPs and Windows-specific host resolution.

5. **Single `docker compose up`** brings the entire stack up with correct ordering.

6. **Modularity via `include:`** (Docker Compose v2.20+) keeps the file maintainable.

7. **Supabase CLI remains usable** for migrations (`supabase db push`, `supabase db diff`)
   against the containerized DB — no need to abandon the CLI entirely.

8. **Redis is added** as a first-class service, fixing the missing dependency that
   currently causes rate limiting to fail-open and COD OTP to break.

9. **Edge runtime is excluded** (no edge functions exist; exit code 255 is a crash with
   no functional impact).

---

## 5. Final Recommended Architecture

### 5.1 Network Topology

```mermaid
flowchart TB
    subgraph Aura_Network [aura-network: bridge]
        direction TB
        
        subgraph App_Services [Application Services]
            FE[frontend<br/>Next.js :3000]
            BE[backend<br/>FastAPI :8000]
            RD[redis<br/>:6379]
        end
        
        subgraph Supabase_Services [Supabase Services]
            DB[(db<br/>PostgreSQL :5432)]
            KG[kong<br/>API Gateway :8000]
            AU[auth<br/>GoTrue :9999]
            RE[rest<br/>PostgREST :3000]
            RT[realtime<br/>:4000]
            ST[storage<br/>:5000]
            PM[pg-meta<br/>:8080]
            SB[studio<br/>:3000]
            MB[mailpit<br/>:8025]
        end
    end
    
    Browser([Browser]) -->|localhost:3000| FE
    Browser -->|localhost:54321| KG
    Browser -->|localhost:54323| SB
    Browser -->|localhost:54324| MB
    
    FE -->|/api/* rewrite| BE
    FE -->|NEXT_PUBLIC_SUPABASE_URL| KG
    BE -->|DATABASE_URL| DB
    BE -->|JWKS / SUPABASE_URL| KG
    BE -->|REDIS_URL| RD
    
    KG --> DB
    KG --> AU
    KG --> RE
    KG --> RT
    KG --> ST
    KG --> PM
```

### 5.2 Service Communication Matrix

| From | To | Protocol | Address | Port | Purpose |
|------|-----|----------|---------|------|---------|
| Browser | frontend | HTTP | localhost | 3000 | UI |
| Browser | kong | HTTP | localhost | 54321 | Supabase API |
| Browser | studio | HTTP | localhost | 54323 | Studio UI |
| Browser | mailpit | HTTP | localhost | 54324 | Email testing |
| frontend | backend | HTTP | backend | 8000 | API calls (`/api/*`) |
| frontend | kong | HTTP | kong | 8000 | Supabase JS (REST, Realtime) |
| backend | db | PostgreSQL | db | 5432 | Database (asyncpg) |
| backend | kong | HTTP | kong | 8000 | JWKS fetch, Auth |
| backend | redis | Redis | redis | 6379 | Rate limiting, COD OTP |
| kong | db | PostgreSQL | db | 5432 | Proxy to PostgREST |
| kong | auth | HTTP | auth | 9999 | Proxy to GoTrue |
| kong | rest | HTTP | rest | 3000 | Proxy to PostgREST |
| kong | realtime | WebSocket | realtime | 4000 | Proxy to Realtime |
| kong | storage | HTTP | storage | 5000 | Proxy to Storage |
| kong | pg-meta | HTTP | pg-meta | 8080 | Proxy to pg-meta |

### 5.3 Environment Configuration

**Root `.env` (gitignored, shared)**:
```
POSTGRES_PASSWORD=<strong-password>
POSTGRES_USER=postgres
POSTGRES_DB=postgres
JWT_SECRET=<generated-32-byte-base64>
ANON_KEY=<generated>
SERVICE_ROLE_KEY=<generated>

DATABASE_URL=postgresql+asyncpg://postgres:${POSTGRES_PASSWORD}@db:5432/postgres
SUPABASE_URL=http://kong:8000
SUPABASE_ANON_KEY=${ANON_KEY}
SUPABASE_SERVICE_ROLE_KEY=${SERVICE_ROLE_KEY}
REDIS_URL=redis://redis:6379/0
APP_ENV=development

NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON_KEY}
```

### 5.4 Volume Strategy

| Volume | Mount | Purpose | Backup |
|--------|-------|---------|--------|
| `postgres-data` | `/var/lib/postgresql/data` | PostgreSQL data | pg_dump + WAL |
| `redis-data` | `/data` | Redis persistence | RDB snapshot |
| `storage-data` | `/mnt` | Supabase Storage | S3 sync / rsync |

### 5.5 Health Checks

| Service | Health Check | Interval | Timeout | Retries | Start Period |
|---------|-------------|----------|---------|---------|-------------|
| db | `pg_isready -U postgres` | 10s | 5s | 5 | 30s |
| redis | `redis-cli ping` | 10s | 3s | 5 | 10s |
| backend | `wget -q --spider http://localhost:8000/health` | 30s | 5s | 3 | 10s |
| frontend | `wget -q --spider http://localhost:3000` | 30s | 10s | 3 | 30s |
| kong | `kong health` | 30s | 10s | 3 | 30s |
| auth | `wget -q --spider http://localhost:9999/health` | 30s | 10s | 3 | 30s |

### 5.6 Restart Policies

All services: `restart: unless-stopped` (production: `always` with monitoring).

### 5.7 Development vs Production

| Aspect | Development | Production |
|--------|-------------|------------|
| Frontend build target | `development` (hot-reload) | `production` (standalone) |
| Backend reload | `--reload` flag | No reload |
| Volume mounts | Bind mounts (`./app:/app/app`) | Named volumes only |
| Port publishing | All dev ports on `127.0.0.1` | Only frontend (80/443) |
| Secrets | `.env` file | Docker secrets / env injection |
| Health checks | Basic | Full + external monitoring |
| Logging | Docker json-file | Centralized (Loki/ELK) |
| TLS | None | Reverse proxy (nginx/Caddy) |

---

## 6. Supabase CLI Compatibility

### 6.1 Current State

- Supabase CLI v3.1.0 installed (v3.5.0 available)
- `supabase status` fails: looking for `supabase_db_Aura_bell` container
- Running containers use `_backend` suffix (project_id = "backend" in config.toml)
- Orphan volumes from previous "Aura_bell" project instance exist
- **CLI state drift**: CLI thinks project is "Aura_bell" but running is "backend"

### 6.2 Recommended CLI Usage with Option B

The Supabase CLI remains valuable for:
- **Migrations**: `supabase db push` (applies migrations to the containerized DB)
- **Diff**: `supabase db diff` (generates migration from schema changes)
- **Reset**: `supabase db reset` (recreates DB from migrations + seed)

The CLI is **NOT** used for:
- **Starting/stopping containers** — use `docker compose up -d` / `docker compose down`
- **Managing the Supabase stack** — compose file is the source of truth

### 6.3 CLI Configuration for Option B

1. Fix the project_id mismatch: ensure `config.toml` `project_id = "backend"` matches
   the compose service names.
2. Link the CLI to the running stack: `supabase link --project-ref backend` (if needed).
3. Use `supabase db push` for migrations (connects to `db:5432` via published port or
   `supabase start` with `--exclude` to skip container management).

### 6.4 Maintenance Implications

- **Supabase image updates**: Edit compose file, `docker compose pull`, `docker compose up -d`
- **Config changes**: Edit `config.toml` AND compose file (keep in sync)
- **Migration workflow**: `supabase db push` → `docker compose exec db psql` to verify
- **Rollback**: `git revert` compose changes, `docker compose up -d`

---

## 7. Redis Dependency Analysis

### 7.1 Current State

- `redis>=5.0` in `backend/requirements.txt`
- `REDIS_URL` NOT set in `backend/.env` (only 7 vars present)
- Redis used in two places:
  1. **Rate limiting** (`app/core/rate_limit.py`): Fail-open if Redis unavailable
  2. **COD OTP storage** (`app/core/redis_otp.py`): Fail-closed — raises `RuntimeError`
     if `REDIS_URL` not configured

### 7.2 Impact of Missing Redis

- Rate limiting: Silently disabled (fail-open) — no rate limiting protection
- COD OTP: **Broken** — COD verification will fail with `RuntimeError("REDIS_URL not
  configured")` when a user tries to verify a COD order

### 7.3 Recommendation

Add Redis as a first-class service in the compose file:
```yaml
redis:
  image: redis:7-alpine
  container_name: aura-redis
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

Set `REDIS_URL=redis://redis:6379/0` in the root `.env`.

---

## 8. Edge Runtime Analysis

### 8.1 Current State

- `supabase_edge_runtime_backend` exited with code 255
- Logs: "Serving functions on http://127.0.0.1:54321/functions/v1/<function-name>"
  and "Using supabase-edge-runtime-1.78.1 (compatible with Deno v2.1.4)"
- **No edge functions exist** in the project (`backend/supabase/functions/` does not exist)
- Exit code 255 indicates a crash (not OOM, not graceful shutdown)

### 8.2 Root Cause

The edge runtime started but crashed. Without edge functions, it has no work to do.
The crash is likely due to:
- Missing or misconfigured Deno runtime
- Port conflict (it tries to bind to 54321 which is Kong's port)
- Missing environment variables

### 8.3 Recommendation

**Exclude edge runtime from the compose file**:
```yaml
# edge-runtime service omitted — no edge functions exist
```

Or if needed in future:
```yaml
edge-runtime:
  image: public.ecr.aws/supabase/edge-runtime:v1.78.1
  # ... configuration
  profiles: ["edge"]  # only start with --profile edge
```

Update `config.toml`: `[edge_runtime] enabled = false`

---

## 9. Security Prioritization

### 9.1 Critical (P0) — Must Fix Before Production

| Issue | Current State | Risk | Fix |
|-------|--------------|------|-----|
| PostgreSQL port 54322 published on `0.0.0.0` | Anyone on network can connect | **CRITICAL** | Remove port publication; keep internal to Docker network |
| Weak DB password (`postgres:postgres`) | Trivial to guess | **CRITICAL** | Use strong random password (min 32 chars) |
| Service role key in plaintext `.env` | Full DB access if leaked | **CRITICAL** | Use Docker secrets; rotate key; never commit |

### 9.2 High (P1) — Must Fix Before Production

| Issue | Current State | Risk | Fix |
|-------|--------------|------|-----|
| Backend runs as root | No `USER` directive in Dockerfile | **HIGH** | Add non-root `USER` |
| No backend healthcheck | No `HEALTHCHECK` in Dockerfile | **HIGH** | Add healthcheck + `/health` endpoint |
| `host.docker.internal` dependency | Windows-only; breaks on Linux | **HIGH** | Migrate to shared Docker network |

### 9.3 Medium (P2) — Should Fix

| Issue | Current State | Risk | Fix |
|-------|--------------|------|-----|
| No image scanning | No Trivy/Grype in CI | MEDIUM | Add to CI pipeline |
| No centralized logging | Docker json-file only | MEDIUM | Configure Loki/ELK |
| DB superuser for app | App uses `postgres` user | MEDIUM | Create least-privilege role |
| No backup strategy | No pg_dump/WAL archiving | MEDIUM | Implement automated backups |

### 9.4 Low (P3) — Nice to Have

| Issue | Current State | Risk | Fix |
|-------|--------------|------|-----|
| Image digests not pinned | Uses tags (e.g., `:v1.78.1`) | LOW | Pin to SHA digests |
| No network policies | Flat network | LOW | Add network segmentation |

---

## 10. Backup and Recovery Strategy

### 10.1 Current State

- PostgreSQL data: Named volume `supabase_db_backend` — no backup
- Storage data: Named volume `supabase_storage_backend` — no backup
- Redis: Not running — no persistence

### 10.2 Recommended Strategy

| Component | Method | Frequency | Retention | Restore |
|-----------|--------|-----------|-----------|---------|
| PostgreSQL | `pg_dump` (custom format) | Daily | 7 days | `pg_restore` |
| PostgreSQL WAL | Archive to S3 | Continuous | 30 days | Point-in-time recovery |
| Storage | `rsync` to S3 | Daily | 30 days | `rsync` restore |
| Redis | RDB snapshot | Hourly | 3 days | `redis-cli --pipe` |

### 10.3 Implementation

```yaml
# Backup service (optional)
backup:
  image: postgres:17-alpine
  volumes:
    - postgres-data:/var/lib/postgresql/data:ro
    - ./backups:/backups
  command: >
    sh -c "pg_dump -U postgres -F c -f /backups/db_$$(date +%Y%m%d).dump &&
           find /backups -name '*.dump' -mtime +7 -delete"
  networks:
    - aura-network
  profiles: ["backup"]
```

### 10.4 Recovery Procedure

1. Stop services: `docker compose down`
2. Restore volume: `docker run --rm -v postgres-data:/data -v ./backups:/backup alpine
   sh -c "rm -rf /data/* && pg_restore -U postgres -d postgres /backup/db_YYYYMMDD.dump"`
3. Start services: `docker compose up -d`
4. Verify: `curl http://localhost:8000/health/ready`

---

## 11. Consequences

### Positive

- **Portable**: Works on Windows, Linux, macOS, CI without modification
- **Secure**: No exposed DB, non-root containers, proper secrets management
- **Maintainable**: Single source of truth, declarative infrastructure
- **Developer Experience**: `docker compose up` brings full stack
- **Observable**: Unified health checks, centralized logging ready
- **Scalable**: Ready for Kubernetes via Kompose or direct translation

### Negative

- **Migration effort**: Requires creating new compose file, testing, and deprecating old files
- **Supabase CLI workflow change**: `supabase start` → `docker compose up -d`
- **Learning curve**: Team must learn compose healthchecks and dependency ordering

### Neutral

- Supabase CLI remains available for migrations
- Existing `.env` structure is preserved (values change, not structure)

---

## 12. Validation

This decision is validated against:
- ✅ Actual running Docker environment (11 containers inspected)
- ✅ Actual source code (backend, frontend, config files read)
- ✅ Runtime connectivity tests (backend → Supabase via host.docker.internal confirmed)
- ✅ Container logs (edge runtime exit code 255 confirmed)
- ✅ Dependency analysis (Redis usage in rate_limit.py and redis_otp.py confirmed)

**Unknowns requiring further investigation before implementation**:
1. Exact Supabase CLI version compatibility with compose-managed stack
2. Production TLS termination strategy (nginx vs Caddy vs cloud LB)
3. Backup storage target (S3 vs local vs cloud)
4. Monitoring stack choice (Prometheus/Grafana vs Datadog vs CloudWatch)