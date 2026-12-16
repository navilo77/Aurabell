# Improvement Roadmap — Aura Bell Docker Architecture

Step-by-step improvement plan to transform the current hybrid architecture into the
proposed unified Docker Compose architecture. Each task is designed to be independently
deployable and reversible.

---

## Task 1: Architecture Corrections

**Goal**: Fix the fundamental architecture mistake (two isolated networks, Windows-only
`host.docker.internal` connectivity).

### Files to modify
- `backend/.env` (DATABASE_URL, SUPABASE_URL host references)
- `backend/app/core/config.py` (defaults for SUPABASE_URL/DATABASE_URL if needed)
- `backend/supabase/config.toml` (network restrictions, JWT issuer)
- `frontend/next.config.js` (API rewrite target: `http://backend:8000`)

### Exact changes
1. Create a root `docker-compose.yml` with a single custom network `aura-network`
   (bridge driver).
2. Attach `aura-bell-backend`, all Supabase containers, and (planned) frontend to
   `aura-network`.
3. Change backend `DATABASE_URL` to use service DNS name, e.g.
   `postgresql+asyncpg://postgres:postgres@db:5432/postgres`
4. Change backend `SUPABASE_URL` to `http://kong:8000` (Kong as API entrypoint).
5. Change frontend `next.config.js` rewrite destination from
   `http://127.0.0.1:8000` to `http://backend:8000`.

### Reason
The current setup requires `host.docker.internal` (Docker Desktop Windows-only) to reach
host-published ports. On Linux/CI this breaks. Using a shared network with Docker DNS makes
all services portable and eliminates host dependencies.

### Risk level: HIGH (but contained to configuration)
### Dependencies: Task 0 (docker compose installed) — no; depends on environment only
### Verification commands
- `docker compose config` (validate compose file)
- `docker inspect` to confirm backend container attached to `aura-network`
- From backend container: `getent hosts db` should resolve

### Rollback
- Restore old `.env` values; the backend container was never reconfigured
  (compose changes were planned for a new root file; old `backend/docker-compose.yml`
  remains untouched)

---

## Task 2: Docker Compose Improvements

**Goal**: Consolidate compose configuration into a single root file with version pinning,
service definitions, and explicit dependency ordering.

### Files to modify
- Create root `docker-compose.yml`
- Create root `.env` (shared)
- Deprecate `backend/docker-compose.yml`
- Create root `.env.example`

### Exact changes
1. Move the backend service definition into the root compose, keeping `build` context
   pointing to `backend/`.
2. Add `version` pinning comments (Compose v2 spec) and explicit `networks: aura-network`.
3. Convert to declarative structure: each service defines `image` (or `build`), `ports`
   (dev only), `environment`, `env_file`, `volumes`, `restart`, `healthcheck`, and
   `depends_on` with `condition`.
4. Keep `backend/docker-compose.yml` temporarily as a reference; remove in Task 6.

### Reason
One compose file provides a single source of truth for service definitions, health
checks, and dependencies.

### Risk level: MEDIUM
### Dependencies: Task 1
### Verification commands
- `docker compose config`
- `docker compose ps` — verify all services listed

### Rollback
- Revert to `backend/docker-compose.yml` (git revert of compose changes)

---

## Task 3: Network Improvements

**Goal**: Consolidate all services on one shared network; remove cross-network usage.

### Files to modify
- Root `docker-compose.yml` (network definition)
- All Supabase container network attachments (via compose `networks`)

### Exact changes
1. Define `aura-network` in root compose.
2. Attach all services to `aura-network`.
3. Remove port publishing for internal-only services (db 5432, kong 8000, auth 9999,
   rest 3000, realtime 4000, storage 5000, pg-meta 8080) — only publish ports needed for
   host access in dev (e.g., frontend 3000, backend 8000, kong 54321, studio 54323,
   mailpit 54324).
4. Add `network_mode: "none"` is NOT applicable; instead remove cross-network DNS reliance.

### Reason
Internal services should be reachable only via the shared network, reducing attack
surface and improving isolation.

### Risk level: MEDIUM
### Dependencies: Task 1, Task 2
### Verification commands
- `docker network inspect aura-network` — confirm all AuraBell services listed
- `docker exec <container> getent hosts db` should resolve

### Rollback
- Restore old compose files (git)

---

## Task 4: Environment Configuration

**Goal**: Move environment configuration to root `.env` with proper separation and secret
management.

### Files to modify
- Create root `.env` (gitignored) and root `.env.example`
- Update `backend/.env` to remove host-based URLs
- Create `.env.prod` template for production
- Update `frontend/lib/supabase.ts` (already reads NEXT_PUBLIC_* vars; ensure values)

### Exact changes
1. Root `.env` contains shared variables (POSTGRES_PASSWORD, JWT_SECRET, ANON_KEY,
   SERVICE_ROLE_KEY, REDIS_URL, etc.).
2. Backend service gets `DATABASE_URL=postgresql+asyncpg://...@db:5432/postgres`
   and `SUPABASE_URL=http://kong:8000`.
3. Frontend gets `NEXT_PUBLIC_SUPABASE_URL=http://<host>:54321` (published Kong port)
   and `NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>`.
4. Add `.gitignore` entries for `.env` (already exists for backend; extend for root).
5. Document that service-role key must never be used in frontend or exposed via NEXT_PUBLIC.

### Reason
Single source of truth; consistent service DNS names; separation of public (anon) and
private (service-role) credentials.

### Risk level: MEDIUM
### Dependencies: Task 1, Task 2
### Verification commands
- `docker compose config` (shows resolved env)
- Check backend container env: `docker exec aura-bell-backend env`

### Rollback
- Restore old `.env` files; root `.env` was new (no rollback needed for new file)

---

## Task 5: Health Checks and Reliability

**Goal**: Add health checks to all services; define dependency ordering and restart
policies.

### Files to modify
- `backend/Dockerfile` (add HEALTHCHECK, use non-root user)
- Root `docker-compose.yml` (healthcheck definitions, depends_on conditions)
- Backend FastAPI app: add `/health` endpoint (if not present) for container health

### Exact changes
1. Add `HEALTHCHECK` instruction to `backend/Dockerfile`:
   `CMD wget -q --spider http://localhost:8000/health || exit 1`
2. Define `healthcheck` blocks for db, redis, kong, auth, rest, realtime, storage,
   studio, pg-meta, mailpit in root compose.
3. Set `depends_on` with `condition: service_healthy` for db (backend), backend
   (frontend), etc.
4. Set `restart: unless-stopped` for all services.
5. Add `start_period` to healthchecks to tolerate slow startup.

### Reason
Health checks enable orchestration-aware startup ordering and automatic remediation.

### Risk level: MEDIUM
### Dependencies: Task 1, Task 2, Task 3
### Verification commands
- `docker inspect <container> --format '{{json .State.Health}}'`
- `curl -f http://localhost:8000/health` (or equivalent)

### Rollback
- Remove healthcheck blocks from compose; remove HEALTHCHECK from Dockerfile (git revert)

---

## Task 6: Frontend Containerization

**Goal**: Containerize the Next.js frontend with multi-stage Dockerfile.

### Files to modify
- Create `frontend/Dockerfile`
- Create root compose frontend service
- Update `frontend/next.config.js` (rewrites to use Docker DNS if needed)

### Exact changes
1. Create `frontend/Dockerfile` multi-stage:
   - `base`: node:20-alpine, install deps
   - `development`: node image, CMD npm run dev
   - `builder`: node image, run npm run build
   - `production`: node:20-alpine, copy standalone, CMD node server.js
2. Add frontend service to root compose:
   - `build: context: ./frontend, dockerfile: Dockerfile, target: development`
   - `ports: - "3000:3000"`
   - `volumes: - ./frontend:/app` (dev override)
3. Update `next.config.js` rewrites:
   `/api/:path*` → `http://backend:8000/api/:path*` (was 127.0.0.1)

### Reason
Frontend currently runs on host; containerization enables reproducible builds and full-stack
`docker compose up`.

### Risk level: MEDIUM
### Dependencies: Task 1, Task 2
### Verification commands
- `docker build -f frontend/Dockerfile --target development ./frontend`
- `docker run -p 3000:3000 ...` and check page loads

### Rollback
- Remove frontend service from compose; frontend runs on host again

---

## Task 7: Backend Containerization Improvements

**Goal**: Harden the backend Dockerfile: non-root user, healthcheck, layer caching,
minimal image.

### Files to modify
- `backend/Dockerfile`

### Exact changes
1. Add non-root user creation and `USER` directive.
2. Add `HEALTHCHECK` (wget/spider on `/health` endpoint).
3. Use `python:3.11-slim` (already), pin Python version, add `PIP_NO_CACHE_DIR=1`
   (already).
4. Combine `COPY requirements.txt` and install before copying `app/` for layer caching
   (already done).
5. Add `.dockerignore` to reduce build context (e.g., exclude `.env`, `tests`, `__pycache__`).
6. Use `uvicorn` with `--proxy-headers` and `--forwarded-allow-ips` for reverse proxy
   support if behind nginx.

### Reason
Security and operational hardening; smaller image; faster rebuilds.

### Risk level: LOW (contained to image build)
### Dependencies: Task 2 (compose build context)
### Verification commands
- `docker build -t aura-bell-backend ./backend`
- `docker run --rm aura-bell-backend curl -f http://localhost:8000/health` (or exec)

### Rollback
- Restore original Dockerfile from git

---

## Task 8: Testing and Verification

**Goal**: Verify the new architecture end-to-end without breaking existing functionality.

### Files to modify
- Add CI workflow (e.g., `.github/workflows/docker.yml` if GitHub)
- Add compose config validation scripts
- Extend existing tests (backend pytest, frontend vitest) to run in container

### Exact changes
1. Add `docker compose config --quiet` validation in CI.
2. Add build validation for each Dockerfile (multi-stage targets).
3. Add runtime smoke tests:
   - Backend health endpoint
   - Frontend page loads
   - Supabase auth health (GoTrue `/health`)
   - Database connectivity (psql or backend test)
4. Run existing backend tests inside container (pytest via compose service or `docker run`).
5. Verify port mappings: frontend 3000, backend 8000, kong 54321, studio 54323, db 54322,
   mailpit 54324 (dev only).
6. Verify service-to-service DNS: from backend container, `getent hosts kong` resolves.

### Reason
Prove the new architecture works before deprecating the old one.

### Risk level: MEDIUM
### Dependencies: Tasks 1–7
### Verification commands
- `docker compose up -d`
- `docker compose ps` (check health: healthy)
- `curl -f http://localhost:8000/health`
- `curl -f http://localhost:3000`

### Rollback
- Switch CI to old compose files temporarily

---

## Task 9: Documentation

**Goal**: Update documentation to reflect the new architecture.

### Files to modify
- `docs/docker/` (the new docs)
- `README.md` (root, if exists)
- Update `backend/README.md`, `frontend/README.md` with new run instructions
- `DEVELOPMENT_LAUNCHER.md` (if exists)
- `KNOWN_ISSUES.md` (update)

### Exact changes
1. Document new `docker compose up -d` workflow.
2. Document service DNS names and networking model.
3. Document environment variable changes (root `.env`).
4. Document health check endpoints.
5. Update architecture diagrams in `docs/docker/` to reflect proposed state.

### Reason
Keep documentation accurate and consistent with the infrastructure.

### Risk level: LOW
### Dependencies: Tasks 1–8 (completed)
### Verification commands
- Review docs for accuracy; link from root README

### Rollback
- Git revert of doc changes

---

## Task Ordering Summary

| Task | Order | Priority | Risk | Depends On |
|------|-------|----------|------|------------|
| 1 | 1 | HIGH | HIGH | — |
| 2 | 2 | HIGH | MEDIUM | 1 |
| 3 | 3 | HIGH | MEDIUM | 1,2 |
| 4 | 4 | HIGH | MEDIUM | 1,2 |
| 5 | 5 | MEDIUM | MEDIUM | 1,2,3 |
| 6 | 6 | MEDIUM | MEDIUM | 1,2,5 |
| 7 | 6 | MEDIUM | LOW | 2 |
| 8 | 7 | HIGH | MEDIUM | 1–7 |
| 9 | 8 | LOW | LOW | 8 |

## Deployment Phases

Phase A (Tasks 1–4): Establish unified network and correct env (old stack still works via
dev compose overrides).
Phase B (Tasks 5–7): Harden health checks, containerize frontend, harden backend image.
Phase C (Tasks 8–9): Verify, then deprecate old files (`backend/docker-compose.yml`,
Supabase CLI workflow).
