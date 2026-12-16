# TASK 015 — AuraBell Unified Docker Compose Migration Report

**Document ID**: MP-REPORT-015
**Date**: December 5, 2026
**Status**: Audit Complete — Plan Proposed (cutover NOT performed)
**Basis**: TASK 015 Migration Plan (MP-015)

---

## 1. Executive Summary

TASK 015 Phase 1 (Pre-Migration Audit) is complete. The migration plan has been prepared and documented in `TASK_015_MIGRATION_PLAN.md`. **No cutover has been performed** — the plan awaits explicit owner approval, per the strict rule: "Do not perform the actual cutover until the plan is reviewed and explicitly approved."

---

## 2. Audit Baseline (Phase 1 Results)

### 2.1 Container Inventory

| Container | Image | Status | Published Ports |
|-----------|-------|--------|-----------------|
| `aura-bell-backend` | backend-backend | Up | 8000 |
| `aura-redis` | redis:7-alpine | Up (healthy) | — (internal) |
| `supabase_realtime_backend` | realtime:v2.154.0 | Up | 0.0.0.0:54320→4000 |
| `supabase_studio_backend` | studio:2026.11.09 | Up (healthy) | 3000 |
| `supabase_pg_meta_backend` | postgres-meta:v0.100.0 | Up (healthy) | 8080 |
| `supabase_rest_backend` | postgrest:v16.5 | Up | 3000 |
| `supabase_storage_backend` | storage-api:v1.90.1 | Up | 5000 |
| `supabase_auth_backend` | gotrue:v2.197.0 | Up | — |
| `supabase_edge_runtime_backend` | edge-runtime:v1.78.1 | **Exited (255)** | — |
| `supabase_inbucket_backend` | mailpit:v1.31.3 | Up (healthy) | 0.0.0.0:54324→8025 |
| `supabase_kong_backend` | kong:2.8.1 | Up (healthy) | 0.0.0.0:54321→8000 |
| `supabase_db_backend` | postgres:17.11.0.018 | Up (healthy) | 0.0.0.0:54322→5432 |

**Total: 12 containers. Running: 11. Stopped: 1 (edge-runtime).**

### 2.2 Network Inventory

| Network | Name | Driver | Subnet |
|---------|------|--------|--------|
| `backend_aura_net` | `backend_aura_net` | bridge | 172.23.0.0/16 |
| `backend_default` | `backend_default` | bridge | 172.19.0.0/16 |
| `supabase_network_backend` | `supabase_network_backend` | bridge | 172.18.0.0/16 |
| host | `host` | host | — |

**Observation**: Three application-relevant networks exist; `backend_aura_net` (backend+redis from TASK 013) and `backend_default` (legacy backend) are separate from `supabase_network_backend`.

### 2.3 Volume Inventory

| Volume | Purpose |
|--------|---------|
| `supabase_db_backend` | PostgreSQL data (supabase_db_backend container) |
| `supabase_storage_backend` | Storage data |
| `supabase_edge_runtime_backend` | Edge runtime data |
| `supabase_edge_runtime_Aura_bell` | Edge runtime data (orphan) |
| `supabase_db_Aura_bell` | Postgres data (orphan) |
| `supabase_storage_Aura_bell` | Storage data (orphan) |
| `backend_redis-data` | Redis data (aura-redis container) |
| `context-os_context-os-postgres` | System volume |

### 2.4 Backup Verification (TASK 014 baseline)

| Backup | Location | Size | SHA256 |
|--------|----------|------|--------|
| `aura_bell_backup.dump` | `backup/` | 690261 bytes | `7A86CD66B2AA6ACCDF3B3443BEF4A23AC74EA4B63E384EC5816D148C48D45747` |
| `backup_toc.txt` | `backup/` | 191734 bytes | — |

**Restore test**: 114 tables, 4 `auth.users`, 2 `public.profiles`. Non-fatal `supabase_admin` role warnings observed (expected).

### 2.5 Database Content Baseline (live DB)

| Check | Result |
|-------|--------|
| Total public tables | 55 |
| `auth.users` count | 4 |
| `public.profiles` count | 2 |
| `public.products` count | 0 |
| `public.orders` count | 0 |

### 2.6 Environment Configuration

**Backend `.env`** (current, rotated):
```
DATABASE_URL=postgresql+asyncpg://postgres:51D1B...@host.docker.internal:54322/postgres
SUPABASE_URL=http://127.0.0.1:54321
REDIS_URL=redis://redis:6379/0
```
(Database URL now uses `host.docker.internal:54322` since the backend container cannot reach the DB via `127.0.0.1`.)

**Frontend env vars** (required, from code):
- `NEXT_PUBLIC_SUPABASE_URL` (Supabase project URL, e.g. `http://localhost:54321`)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_API_URL` (backend API base, e.g. `http://localhost:8000`)

**Supabase config.toml** (current):
- `project_id = "backend"` (CLI drift: CLI expects `Aura_bell`)
- `[db.network_restrictions] allowed_cidrs = ["127.0.0.1/32", "172.18.0.0/16"]`
- `[db.pooler] enabled = false`
- `[edge_runtime] enabled = true` (but edge runtime crashed — exclusion recommended)

### 2.7 Security Post-TASK-014 State

| Hardening | Status |
|-----------|--------|
| pg_hba.conf restricted to 127.0.0.1/32, ::1/128, 172.18.0.0/16 | ✅ Done |
| Password rotated (8 roles) | ✅ Done (new password in `.env` files only) |
| Backend non-root (uid 1000) | ✅ Done (`USER appuser`) |
| Backend → DB via `host.docker.internal:54322` | ✅ Working (DATABASE_URL updated) |
| Redis AOF enabled, internal-only | ✅ Done |
| `.env` gitignored | ✅ Done |

---

## 3. Architecture Design (Target)

Detailed target architecture is specified in the Migration Plan (Section 2). Key decisions:

1. **Single shared network** `aura-network` (172.20.0.0/16) — all containers communicate via Docker DNS service names.
2. **Supabase services re-imaged manually** (postgres, kong, gotrue, postgrest, realtime, storage, studio, postgres-meta) — validated against current image versions (see plan Section 2.3). Edge runtime **excluded** (crashed, no functions).
3. **Port publication restricted to `127.0.0.1`** for dev (localhost-only). Production: no DB/Redis publication.
4. **Frontend containerized** (Next.js multi-stage Dockerfile).
5. **Backend remains non-root** (uid 1000).
6. **Redis** included with AOF persistence, internal-only.
7. **Three compose files**: base `docker-compose.yml`, `docker-compose.dev.yml` (dev overrides: hot reload, localhost-only ports), `docker-compose.prod.yml` (no DB/Redis port publication, no hot reload).
8. **Kong declarative config** (`supabase/kong.yml`) to route to internal services.

### Design Decision: Supabase CLI vs Manual Compose

**Decision: Manual compose file is the source of truth for runtime; Supabase CLI retained only for migrations.**

Rationale:
- CLI state drift confirmed (`project_id = "backend"` vs CLI expectations `Aura_bell`).
- CLI-managed containers have inconsistent port bindings and network placement.
- Manual compose allows strict least-privilege networking (internal-only DB/Redis).
- Migrations can still be applied via `supabase db push` using the migrated compose's DB.

**Alternative rejected**: Using `supabase start` under a new project ID. Rejected because it would preserve all current inconsistencies (port exposure, network separation, host.docker.internal usage).

---

## 4. Validation Checklist (from plan, all currently unverified until cutover)

- [ ] `docker compose config --quiet` passes (base + dev + prod)
- [ ] All 12 services healthy after `docker compose up -d -f docker-compose.yml -f docker-compose.dev.yml`
- [ ] Backend `/health/ready` → `database: ok, redis: ok, supabase_jwks: ok`
- [ ] DNS resolution from backend: `db`, `kong`, `redis`, `auth`, `rest` (and `realtime`, `storage`, `studio`, `pgmeta`)
- [ ] Frontend loads at `http://localhost:3000`
- [ ] Auth health: `curl http://localhost:54321/auth/v1/health` → 200
- [ ] REST health: `curl -H "apikey: <anon>" http://localhost:54321/rest/v1/` → 200
- [ ] Storage health: `curl http://localhost:5000/storage/v1/status` → 200/401 (auth-gated)
- [ ] Studio loads at `http://localhost:54323`
- [ ] pg-meta healthy
- [ ] COD OTP flow (Redis) works
- [ ] Rate limit enforced (429 above threshold)
- [ ] Data integrity: 55 tables, 4 auth users, 2 profiles
- [ ] Backend tests (333 test functions) pass
- [ ] Frontend tests (vitest) pass

---

## 5. Audit Findings Requiring Action Before Cutover (Non-blocking, documented)

| ID | Finding | Action in Plan |
|----|---------|----------------|
| F1 | Edge runtime container exited (255) | Exclude edge-runtime service from compose; set `[edge_runtime] enabled = false` |
| F2 | `supabase_config.toml` `project_id = "backend"` mismatch | Document CLI drift; use compose as source of truth for runtime |
| F3 | Database port published on `0.0.0.0:54322` | Plan removes DB port publication (dev: `127.0.0.1:54322`) |
| F4 | Backend `DATABASE_URL` uses `host.docker.internal:54322` | Plan changes to internal `db:5432` (no host.docker.internal dependency) |
| F5 | Frontend has no Dockerfile | Plan creates `frontend/Dockerfile` (multi-stage) |
| F6 | Backend Dockerfile lacks healthcheck / non-root | Plan hardens backend Dockerfile (non-root, HEALTHCHECK) |
| F7 | `backend/.env.example` still has weak `postgres:postgres` URL | Plan root `.env.example` with new structure; `.env` values must be rotated |

---

## 6. Conclusion

Phase 1 audit complete. The unified Compose architecture design (Section 2 of plan) covers all required components (Frontend, Backend, PostgreSQL, Kong, Auth, REST, Realtime, Storage, Studio, pg-meta, Redis) with least-privilege networking and preserved data. The plan, rollback plan, and this report are the deliverables. **Cutover is intentionally deferred pending explicit owner approval.**

---

*End of Migration Report*