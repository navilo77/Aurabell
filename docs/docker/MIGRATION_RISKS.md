# Migration Risks — Aura Bell Docker Architecture

**Document ID**: MR-010
**Date**: December 5, 2026
**Status**: Proposed — awaiting owner approval
**Basis**: Architecture Decision ADR-010 and Implementation Plan IP-V2-010

---

## 1. Purpose

This document identifies, assesses, and mitigates the risks of migrating Aura Bell from its
current hybrid Docker architecture to the proposed unified Docker Compose architecture (Option B).

No changes are implemented until explicit owner approval.

---

## 2. Executive Risk Summary

| Risk ID | Title | Probability | Impact | Overall Risk | Phase |
|---------|-------|-------------|--------|--------------|-------|
| MR-01 | Service DNS resolution failure | Medium | High | **HIGH** | A |
| MR-02 | Backend cannot reach Supabase DB | Medium | Critical | **CRITICAL** | A |
| MR-03 | Port conflicts on host | Medium | Medium | **MEDIUM** | A |
| MR-04 | Supabase image version mismatch | Low | High | **MEDIUM** | A |
| MR-05 | CLI state drift / orphan volumes | Medium | Medium | **MEDIUM** | A |
| MR-06 | Frontend browser Supabase URL | Medium | Medium | **MEDIUM** | B |
| MR-07 | Redis not available for COD OTP | Low | High | **MEDIUM** | B |
| MR-08 | Backend root user persists | Low | High | **HIGH** | A |
| MR-09 | Secrets exposure in `.env` | Low | Critical | **CRITICAL** | A |
| MR-10 | Database migration failure | Medium | Critical | **CRITICAL** | A |
| MR-11 | Health check misconfiguration | Medium | High | **HIGH** | B |
| MR-12 | Rollback data loss | Low | Critical | **CRITICAL** | C |
| MR-13 | Edge runtime crash persists | Low | Low | **LOW** | A |
| MR-14 | Frontend build failure in Docker | Medium | High | **HIGH** | B |
| MR-15 | No backup before migration | Low | Critical | **CRITICAL** | C |

---

## 3. Detailed Risk Assessments

### MR-01: Service DNS Resolution Failure

**Risk**: Containers cannot resolve service names (`db`, `kong`, `redis`) via Docker DNS.

**Probability**: Medium  
**Impact**: High — stack completely non-functional  
**Phase**: A

**Root cause**: Services attached to wrong network; custom network not created; compose
`networks` block missing.

**Evidence from audit**: Current architecture uses two isolated networks
(`backend_default`, `supabase_network_backend`) with no cross-network DNS. Backend reaches
Supabase only via `host.docker.internal`.

**Mitigation**:
- Verify all services attach to `aura-network` in compose file
- Test from backend container: `docker exec aura-bell-backend getent hosts db kong redis`
- Use `docker network inspect aura-network` to confirm all containers listed

**Rollback**: Restore old compose files; use `host.docker.internal` again.

---

### MR-02: Backend Cannot Reach Supabase DB

**Risk**: Backend `DATABASE_URL` references host IP `127.0.0.1:54322` which only works via
`host.docker.internal` from inside the container.

**Probability**: Medium  
**Impact**: Critical — database unreachable; backend fails to start  
**Phase**: A

**Evidence from audit**: Backend `.env` has `DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres`.
Connectivity test showed `127.0.0.1:54322` fails from inside the container, but
`host.docker.internal:54322` succeeds.

**Mitigation**:
- Change `DATABASE_URL` to `postgresql+asyncpg://postgres:postgres@db:5432/postgres`
- Attach both backend and db to `aura-network`
- Verify with: `docker exec aura-bell-backend python -c "import socket; s=socket.socket(); s.settimeout(2); print(s.connect_ex(('db',5432)))"`

**Rollback**: Restore old `.env` with `127.0.0.1:54322`; use `host.docker.internal`.

---

### MR-03: Port Conflicts on Host

**Risk**: Published ports (54321, 54322, 54323, 54324) conflict with existing host processes.

**Probability**: Medium  
**Impact**: Medium — stack fails to start on affected ports  
**Phase**: A

**Evidence from audit**: Current ports are `0.0.0.0:54321->8000`, `0.0.0.0:54322->5432`,
`0.0.0.0:54323->3000`, `0.0.0.0:54324->8025`. Binding to `0.0.0.0` conflicts with any
service on those ports.

**Mitigation**:
- Bind published ports to `127.0.0.1` only (not `0.0.0.0`)
- Do not publish DB port at all (internal only)
- Check for existing processes before starting: `netstat -ano | findstr :54321` (Windows)

**Rollback**: Change port mappings; use different published ports.

---

### MR-04: Supabase Image Version Mismatch

**Risk**: Supabase images in compose file differ from config.toml versions, causing
incompatibilities.

**Probability**: Low  
**Impact**: High — Supabase services may not interoperate  
**Phase**: A

**Evidence from audit**: config.toml specifies image versions implicitly via Supabase CLI
logic; running containers use specific tags (e.g., `postgres:17.11.0.018`, `kong:2.8.1`,
`gotrue:v2.197.0`, `postgrest:v16.5`, `realtime:v2.154.0`, `storage-api:v1.90.1`,
`studio:2026.11.09-sha-1567384`, `postgres-meta:v0.100.0`, `mailpit:v1.31.3`,
`edge-runtime:v1.78.1`).

**Mitigation**:
- Pin all Supabase images to exact tags matching running containers
- Do not use `:latest`
- Update `config.toml` AND compose file together

**Rollback**: Revert compose file to original tag versions.

---

### MR-05: CLI State Drift / Orphan Volumes

**Risk**: Supabase CLI state references project "Aura_bell" but running stack is "backend",
causing confusion and orphan volumes.

**Probability**: Medium  
**Impact**: Medium — CLI commands fail or operate on wrong project  
**Phase**: A

**Evidence from audit**: `supabase status` fails: "No such container: supabase_db_Aura_bell".
Orphan volumes exist: `supabase_db_Aura_bell`, `supabase_edge_runtime_Aura_bell`,
`supabase_storage_Aura_bell`. Config.toml `project_id = "backend"` but CLI looks for
"Aura_bell" containers.

**Mitigation**:
- Fix `config.toml` `project_id` to match intended project
- Document that CLI is used for migrations only, not container management
- Clean up orphan volumes in a controlled manner (only after confirming stack works)
- Use `docker compose` as source of truth for runtime state

**Rollback**: Restore original config.toml; continue using CLI for old stack.

---

### MR-06: Frontend Browser Supabase URL

**Risk**: Browser-side Supabase JS client cannot use Docker DNS (`kong:8000`); it needs a
host-reachable URL.

**Probability**: Medium  
**Impact**: Medium — frontend auth/Realtime/storage broken  
**Phase**: B

**Evidence from audit**: Frontend `lib/supabase.ts` reads `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY` from browser environment. No frontend `.env.local` tracked
in repo (supabase client warns about missing vars). Next.js runs on host port 3000; browser
cannot resolve `kong:8000`.

**Mitigation**:
- Frontend publishes port 3000 on host; browser reaches `localhost:3000`
- Frontend Supabase JS uses `http://localhost:54321` (published Kong port) via
  `NEXT_PUBLIC_SUPABASE_URL`
- Next.js SSR rewrites `/api/*` to `http://backend:8000` (Docker DNS — server-side only)

**Rollback**: Restore frontend running on host with `127.0.0.1:8000` rewrites.

---

### MR-07: Redis Not Available for COD OTP

**Risk**: COD OTP storage requires Redis (`CODOTPStore` raises `RuntimeError` if
`REDIS_URL` not configured). Current `.env` has no `REDIS_URL`.

**Probability**: Low  
**Impact**: High — COD verification broken at runtime  
**Phase**: B

**Evidence from audit**: `backend/app/core/redis_otp.py` line 36: `raise RuntimeError("REDIS_URL not configured")`.
`backend/app/core/rate_limit.py` gracefully fails open. `backend/.env` has only 7 vars, no
`REDIS_URL`.

**Mitigation**:
- Add Redis service to compose
- Set `REDIS_URL=redis://redis:6379/0` in root `.env`
- Test COD OTP flow end-to-end
- Health check includes Redis when `REDIS_URL` is set

**Rollback**: Remove Redis service; unset `REDIS_URL` (rate limiting fail-open, COD OTP broken).

---

### MR-08: Backend Root User Persists

**Risk**: Backend Dockerfile has no `USER` directive; container runs as root.

**Probability**: Low (configuration change, not runtime)  
**Impact**: High — container escape risk, full filesystem access  
**Phase**: A

**Evidence from audit**: `backend/Dockerfile` has no `USER` directive; container runs as root.

**Mitigation**:
- Add non-root `USER appuser` directive
- `COPY --chown=appuser:appgroup app/ ./app/`
- Verify: `docker exec aura-bell-backend whoami` returns non-root

**Rollback**: Restore original Dockerfile (root user).

---

### MR-09: Secrets Exposure in `.env`

**Risk**: Service role key, DB password, and other secrets stored in plaintext `.env`.

**Probability**: Low  
**Impact**: Critical — full DB access if `.env` leaked  
**Phase**: A

**Evidence from audit**: `backend/.env` contains `SUPABASE_SERVICE_ROLE_KEY` and DB
credentials `postgres:postgres` in plaintext.

**Mitigation**:
- `.env` is gitignored (never committed)
- Use root `.env.example` with placeholder values only
- Production: use Docker secrets or environment injection (not file-based)
- Rotate service role key if ever exposed

**Rollback**: Restore old `.env` (still gitignored; no new exposure).

---

### MR-10: Database Migration Failure

**Risk**: `supabase db push` fails against the containerized DB due to version mismatch or
connection issues.

**Probability**: Medium  
**Impact**: Critical — DB schema out of sync with migrations  
**Phase**: A

**Evidence from audit**: 55 tables, 22 migration files. Supabase CLI v3.1.0 installed but not
cleanly linked (state drift). Running DB is `supabase_db_backend` on port 54322.

**Mitigation**:
- Test `supabase db push --dry-run` before applying
- Backup DB volume before migration: `docker run --rm -v supabase_db_backend:/data ...`
- Apply migration: `supabase db push` against `db:5432`
- Verify: `docker exec supabase_db_backend psql -U postgres -c "SELECT count(*) FROM information_schema.tables"`

**Rollback**: Restore DB volume from backup; revert migration files.

---

### MR-11: Health Check Misconfiguration

**Risk**: Health checks fail due to wrong endpoint, wrong port, or missing `wget`.

**Probability**: Medium  
**Impact**: High — services marked unhealthy; dependency chain breaks  
**Phase**: B

**Evidence from audit**: Backend `/health` endpoint exists (returns `{"status": "ok"}`).
Backend `/health/ready` checks DB, Redis (if configured), Supabase JWKS. No `HEALTHCHECK`
instruction in current Dockerfile.

**Mitigation**:
- Test healthcheck locally: `docker run --rm -d ... && curl -f http://localhost:8000/health`
- Use `start-period` to tolerate slow startup
- Add `wget` to backend Dockerfile or use `python -c` for health check

**Rollback**: Remove healthcheck blocks from compose.

---

### MR-12: Rollback Data Loss

**Risk**: Rolling back causes data loss if volumes are modified during the new stack run.

**Probability**: Low  
**Impact**: Critical — permanent data loss  
**Phase**: C

**Evidence from audit**: PostgreSQL data in named volume `supabase_db_backend`; storage data
in `supabase_storage_backend`.

**Mitigation**:
- **Never** run `docker volume rm` during rollback
- Backup DB volume before migration: `docker run --rm -v supabase_db_backend:/data alpine tar czf /backup/pg-data.tar.gz -C /data .`
- Rollback procedure: stop new stack, start old stack, volumes preserved
- Verify data integrity after rollback

**Rollback**: Restore from backup if needed.

---

### MR-13: Edge Runtime Crash Persists

**Risk**: Edge runtime exits with code 255 if re-enabled.

**Probability**: Low  
**Impact**: Low — edge functions not used  
**Phase**: A

**Evidence from audit**: `supabase_edge_runtime_backend` exited with code 255; no edge
functions exist in project (`backend/supabase/functions/` does not exist); logs show it
started then crashed.

**Mitigation**:
- Exclude edge runtime entirely (`[edge_runtime] enabled = false`)
- Do not include edge-runtime service in compose

**Rollback**: N/A (edge runtime excluded; no impact if excluded).

---

### MR-14: Frontend Build Failure in Docker

**Risk**: Next.js build fails inside Docker container due to missing dependencies or build
cache issues.

**Probability**: Medium  
**Impact**: High — frontend cannot be deployed  
**Phase**: B

**Evidence from audit**: Frontend uses Next.js 14.2.15 with TypeScript 5 (tsc has 1 error in
test file only, app code compiles). `npm run build` passes statically.

**Mitigation**:
- Multi-stage Dockerfile with `npm ci` in base stage
- `.dockerignore` excludes `node_modules`, `.next`, `playwright-report`
- Test build: `docker build -f frontend/Dockerfile --target builder ./frontend`
- Use build cache in CI

**Rollback**: Frontend runs on host (current state).

---

### MR-15: No Backup Before Migration

**Risk**: No backup exists before attempting migration; if migration fails, no recovery path.

**Probability**: Low  
**Impact**: Critical — permanent data loss  
**Phase**: C

**Evidence from audit**: No backup strategy observed. PostgreSQL data only in named volume.

**Mitigation**:
- Create backup before any migration: DB volume tar, storage volume tar
- Store backups outside Docker volumes (host filesystem or S3)
- Verify backup is restorable before proceeding

**Rollback**: Restore from pre-migration backup.

---

## 4. Risk Matrix

```
Impact
Critical |   MR-02   MR-09   MR-10   MR-12   MR-15
         |   MR-04   MR-11   MR-14
High     |   MR-01   MR-03   MR-05   MR-06   MR-07   MR-08
Medium   |   MR-13
Low      |
         +------------------------------------
            Low     Medium     High     Probability
```

---

## 5. Risk Register (by Phase)

### Phase A Risks (Foundation)

| ID | Risk | Probability | Impact | Overall | Mitigation |
|----|------|-------------|--------|---------|------------|
| MR-01 | DNS resolution failure | Medium | High | HIGH | Verify `getent hosts` from backend container |
| MR-02 | Backend cannot reach DB | Medium | Critical | CRITICAL | Use `db:5432` service DNS; test connectivity |
| MR-03 | Port conflicts | Medium | Medium | MEDIUM | Bind to `127.0.0.1` only; don't publish DB port |
| MR-04 | Image version mismatch | Low | High | MEDIUM | Pin exact tags; match config.toml |
| MR-05 | CLI state drift | Medium | Medium | MEDIUM | Fix project_id; use compose as source of truth |
| MR-08 | Backend root user | Low | High | HIGH | Add non-root `USER` directive |
| MR-09 | Secrets exposure | Low | Critical | CRITICAL | `.env` gitignored; `.env.example` placeholders |
| MR-13 | Edge runtime crash | Low | Low | LOW | Exclude edge runtime entirely |

### Phase B Risks (Frontend & Redis)

| ID | Risk | Probability | Impact | Overall | Mitigation |
|----|------|-------------|--------|---------|------------|
| MR-06 | Frontend Supabase URL | Medium | Medium | MEDIUM | Browser uses `localhost:54321` (published port) |
| MR-07 | Redis for COD OTP | Low | High | MEDIUM | Add Redis service; test COD flow |
| MR-11 | Health check misconfig | Medium | High | HIGH | Test healthcheck locally; add `start-period` |
| MR-14 | Frontend build failure | Medium | High | HIGH | Multi-stage Dockerfile; test build |

### Phase C Risks (Verification & Cleanup)

| ID | Risk | Probability | Impact | Overall | Mitigation |
|----|------|-------------|--------|---------|------------|
| MR-12 | Rollback data loss | Low | Critical | CRITICAL | Backup volumes before migration; never `docker volume rm` |
| MR-15 | No backup before migration | Low | Critical | CRITICAL | Create DB + storage volume backups before migration |

---

## 6. Risk Mitigation Checklist

### Pre-Migration

- [ ] Backup `supabase_db_backend` volume (DB data)
- [ ] Backup `supabase_storage_backend` volume (storage data)
- [ ] Record baseline container/network/volume state
- [ ] Verify no secrets committed to git
- [ ] Test `supabase db push --dry-run` against containerized DB

### During Migration

- [ ] Validate compose file: `docker compose config --quiet`
- [ ] Verify all services attach to `aura-network`
- [ ] Verify backend can reach `db:5432`, `kong:8000`, `redis:6379`
- [ ] Verify backend `/health/ready` returns "ready"
- [ ] Verify frontend loads on port 3000
- [ ] Verify COD OTP flow works (Redis configured)

### Post-Migration

- [ ] Deprecate old compose files (mark, do not delete)
- [ ] Update documentation
- [ ] Update CI pipeline
- [ ] Monitor for 24 hours for unexpected restarts

### Rollback Readiness

- [ ] Backup restored successfully (tested)
- [ ] Old compose files intact (not deleted)
- [ ] Rollback procedure documented and tested
- [ ] No `docker volume rm` performed during migration

---

## 7. Contingency Plans

### Scenario: Stack fails to start

1. `docker compose down`
2. `cd backend && docker compose up -d`
3. Restore old `.env` values
4. Investigate compose syntax/network issues
5. Retry after fix

### Scenario: Backend cannot reach DB

1. Verify `aura-network` exists and both containers attached
2. `docker exec aura-bell-backend getent hosts db`
3. If DNS fails, check compose `networks` block
4. Fallback: publish DB port to `127.0.0.1:54322` temporarily
5. Investigate and fix network configuration

### Scenario: Data corruption during migration

1. Stop new stack: `docker compose down`
2. Restore volume from pre-migration backup
3. Start old stack: `cd backend && docker compose up -d`
4. Verify data integrity
5. Post-mortem and fix migration procedure

### Scenario: Secrets exposed

1. Rotate all exposed keys immediately
2. Remove `.env` from git history if accidentally committed
3. Update `.env.example` with new placeholder values
4. Implement Docker secrets for production

---

## 8. Go/No-Go Criteria

### Go Criteria (all must pass)

- [ ] Pre-migration backups created and verified restorable
- [ ] `docker compose config --quiet` passes
- [ ] All services healthy after `docker compose up -d`
- [ ] Backend `/health/ready` returns "ready"
- [ ] `getent hosts db kong redis` resolves from backend container
- [ ] Frontend loads on port 3000
- [ ] COD OTP flow works end-to-end
- [ ] Rollback procedure tested in staging

### No-Go Criteria (any one blocks migration)

- [ ] Pre-migration backup failed or unverified
- [ ] Backend cannot reach DB (`db:5432` unreachable)
- [ ] Secrets committed to git accidentally
- [ ] Data corruption detected during migration test
- [ ] Frontend cannot build/run in Docker
- [ ] Owner has not given explicit approval

---

## 9. Approval Gate

**Do not implement any migration changes until explicit owner approval.**

On approval:
1. Owner signs off on risk register (this document)
2. Implementation proceeds per IMPLEMENTATION_PLAN_V2.md
3. Risks are tracked and mitigated per phase

On rejection:
1. No changes are made to source code, Dockerfiles, compose files, `.env`, database, or volumes
2. Current architecture remains as-is
3. This document serves as a reference for future migration attempts
