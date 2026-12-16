# TASK 015 — AuraBell Unified Docker Compose Rollback Plan

**Document ID**: RP-015
**Date**: December 5, 2026
**Status**: Proposed — awaiting owner approval
**Basis**: MP-015 Migration Plan, MR-010 Migration Risks

---

## 1. Purpose

This document defines the complete rollback procedure if the unified Docker Compose migration (TASK 015) fails or causes unacceptable regressions. It ensures **zero data loss** and **minimal downtime**.

**Core principle**: Never delete volumes. Never run `docker compose down -v`. Never reset the database.

---

## 2. Pre-Rollback Safety Net

Before any migration step, these must exist:

### 2.1 Backups (Verified)

| Backup | Location | Verification |
|--------|----------|--------------|
| PostgreSQL dump | `backup/aura_bell_backup.dump` (690261 bytes) | SHA256 `7A86CD66B2AA6ACCDF3B3443BEF4A23AC74EA4B63E384EC5816D148C48D45747`; restore test passed (55 tables, 4 auth users, 2 profiles) |
| PostgreSQL volume tarball | `backup/pg-data.tar.gz` (to be created) | `tar tzf` lists expected directories |
| Storage volume tarball | `backup/storage-data.tar.gz` (to be created) | `tar tzf` lists expected files |
| Redis persistence | AOF (`appendonly yes`) — no separate backup needed | Verify AOF file exists |

### 2.2 Old Configuration Preserved

| File | Path | Status |
|------|------|--------|
| Old backend compose | `backend/docker-compose.yml` | **Unchanged** — rollback entry point |
| Old backend Dockerfile | `backend/Dockerfile` | Hardened but compatible (non-root) |
| Supabase CLI config | `backend/supabase/config.toml` | Unchanged — CLI-managed stack |
| Old `.env` values | `backend/.env` | Contains `host.docker.internal:54322` URL (working fallback) |

### 2.3 Container/Network Baseline

Recorded in `TASK_015_MIGRATION_REPORT.md` pre-migration section:
- All container names, images, statuses
- All network names, subnets
- All volume names, mount points

---

## 3. Rollback Decision Matrix

| Scenario | Trigger | Action | Downtime |
|----------|---------|--------|----------|
| **R1: Compose config fails** | `docker compose config` errors | Fix compose; no rollback needed | None |
| **R2: Backend can't reach DB** | `/health/ready` → `database: fail` | Rollback to old backend compose | ~2 min |
| **R3: Supabase services fail** | Auth/REST/Realtime health checks fail | Rollback to Supabase CLI stack | ~5 min |
| **R4: Frontend fails** | Container build or runtime error | Rollback to host `npm run dev` | ~1 min |
| **R5: Data corruption** | Table counts mismatch or data errors | Restore from backup + old stack | ~15 min |
| **R6: Full rollback** | Owner decides migration failed | Complete rollback to original state | ~15 min |
| **R7: Secrets exposed** | `.env` committed to git | Rotate keys immediately; continue | Immediate |

---

## 4. Rollback Procedures

### R2: Backend Connectivity Rollback

**Trigger**: Backend `/health/ready` returns `database: fail` or cannot reach `db:5432`.

**Procedure**:
```powershell
# 1. Stop the unified stack backend
docker compose -f docker-compose.yml -f docker-compose.dev.yml stop backend

# 2. Start old backend with old compose (uses host.docker.internal:54322)
docker compose -f backend/docker-compose.yml up -d backend

# 3. Verify backend health
Start-Sleep 10
Invoke-WebRequest -Uri "http://localhost:8000/health/ready" -TimeoutSec 10

# 4. Verify DB connectivity from old backend
docker exec aura-bell-backend python -c "import asyncpg; print('ok')"
```

**Rollback verification**:
- `curl http://localhost:8000/health/ready` → `{"status":"ok","database":"ok"}`
- `docker ps` shows `aura-bell-backend` running with old compose

**Data impact**: None — DB untouched.

---

### R3: Supabase Services Rollback

**Trigger**: Auth, REST, Realtime, or Storage health checks fail in unified stack.

**Procedure**:
```powershell
# 1. Stop unified Supabase services
docker compose -f docker-compose.yml -f docker-compose.dev.yml stop auth rest realtime storage studio pgmeta inbucket kong

# 2. Restart Supabase CLI stack (manages its own containers on supabase_network_backend)
#    Use the working directory where config.toml lives
Set-Location "D:\navil\TCH\Aura bell\backend"
supabase start

# 3. Verify Supabase services
supabase status
# Or: docker ps --filter name=supabase_

# 4. Verify Kong health
Invoke-WebRequest -Uri "http://localhost:54321/auth/v1/health" -TimeoutSec 10
```

**Rollback verification**:
- `supabase status` shows all services healthy
- `curl http://localhost:54321/auth/v1/health` → 200 OK

**Data impact**: None — same `supabase_db_backend` volume.

---

### R4: Frontend Rollback

**Trigger**: Frontend container build failure or runtime error.

**Procedure**:
```powershell
# 1. Stop frontend container
docker compose -f docker-compose.yml -f docker-compose.dev.yml stop frontend

# 2. Start frontend on host (original method)
Set-Location "D:\navil\TCH\Aura bell\frontend"
npm run dev

# 3. Verify
Start-Sleep 15
Invoke-WebRequest -Uri "http://localhost:3000" -TimeoutSec 10
```

**Rollback verification**:
- `curl http://localhost:3000` → HTML response
- Browser loads frontend

**Data impact**: None.

---

### R5: Data Corruption Rollback (Critical)

**Trigger**: Table counts differ from baseline (55 tables, 4 auth users, 2 profiles) or data integrity errors detected.

**Procedure**:
```powershell
# 1. STOP ALL SERVICES IMMEDIATELY — do NOT write more data
docker compose -f docker-compose.yml -f docker-compose.dev.yml down

# 2. Do NOT delete any volumes

# 3. Restore PostgreSQL from verified backup
#    Option A: Restore into the existing volume (data overwritten by backup)
docker run --rm -v aura-bell-db:/data -v "D:\navil\TCH\Aura bell\backup:/backup" alpine sh -c "rm -rf /data/* && tar xzf /backup/pg-data.tar.gz -C /data"

#    Option B: Restore from SQL dump (if volume tar unavailable)
#    docker exec -i aura-bell-db psql -U postgres -d postgres < "D:\navil\TCH\Aura bell\backup\aura_bell_backup.dump"

# 4. Restore storage volume
docker run --rm -v aura-bell-storage:/data -v "D:\navil\TCH\Aura bell\backup:/backup" alpine sh -c "rm -rf /data/* && tar xzf /backup/storage-data.tar.gz -C /data"

# 5. Restart old stack
docker compose -f backend/docker-compose.yml up -d
Set-Location "D:\navil\TCH\Aura bell\backend"
supabase start

# 6. Verify data integrity
docker exec supabase_db_backend psql -U postgres -d postgres -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
docker exec supabase_db_backend psql -U postgres -d postgres -c "SELECT count(*) FROM auth.users;"
docker exec supabase_db_backend psql -U postgres -d postgres -c "SELECT count(*) FROM public.profiles;"
```

**Rollback verification**:
- Table count = 55
- Auth users count = 4
- Profiles count = 2
- Products/orders match last known good state

**Data impact**: **Restored to last backup point** — any data written after backup is lost. This is why backups must be taken immediately before migration.

---

### R6: Full Rollback to Original State

**Trigger**: Owner decides migration failed entirely.

**Procedure**:
```powershell
# 1. Stop unified stack (NO -v flag!)
docker compose -f docker-compose.yml -f docker-compose.dev.yml down

# 2. Start original backend
docker compose -f backend/docker-compose.yml up -d

# 3. Start original Supabase CLI stack
Set-Location "D:\navil\TCH\Aura bell\backend"
supabase start

# 4. Restore original .env files (from git or backup)
#    backend/.env should have DATABASE_URL with host.docker.internal:54322

# 5. Verify original state
docker ps -a
docker volume ls
docker network ls
```

**Rollback verification**:
- `docker ps` shows original containers (`aura-bell-backend`, `supabase_*_backend`)
- `docker volume ls` shows all original volumes intact (no deletions)
- Frontend runs on host: `npm run dev`

**Data impact**: None — all volumes preserved.

---

### R7: Secrets Exposure Emergency

**Trigger**: `.env` file accidentally committed to git or exposed.

**Procedure**:
```powershell
# 1. IMMEDIATELY rotate all exposed credentials
#    - Database password: ALTER USER postgres WITH PASSWORD '<new>'
#    - Service role key: regenerate in Supabase dashboard
#    - JWT secret: regenerate

# 2. Remove .env from git history (if committed)
#    git filter-branch --force --index-filter "git rm --cached --ignore-unmatch .env"

# 3. Update .env files with new credentials

# 4. Restart affected services
```

**Rollback verification**:
- Old credentials no longer work
- New credentials work
- `.env` is gitignored

---

## 5. Rollback Decision Tree

```
Migration Issue Detected
│
├── Is data corrupted?
│   ├── YES → R5: Data Corruption Rollback (restore from backup)
│   └── NO  → Continue
│
├── Which component failed?
│   ├── Backend DB connectivity → R2: Backend Rollback
│   ├── Supabase services       → R3: Supabase Rollback
│   ├── Frontend                → R4: Frontend Rollback
│   └── Multiple/Unknown        → R6: Full Rollback
│
└── Is it a security issue?
    ├── YES → R7: Secrets Emergency
    └── NO  → Fix forward (no rollback needed)
```

---

## 6. Post-Rollback Verification Checklist

After any rollback, verify:

- [ ] `docker ps` shows expected containers running
- [ ] `docker volume ls` shows all volumes present (none deleted)
- [ ] `curl http://localhost:8000/health/ready` → `{"status":"ok"}`
- [ ] `curl http://localhost:54321/auth/v1/health` → 200 OK
- [ ] `curl http://localhost:3000` → HTML (if frontend rolled back to host)
- [ ] Table count = 55, auth users = 4, profiles = 2
- [ ] COD OTP flow works
- [ ] No secrets in git: `git log --all --full-history -- .env` returns nothing

---

## 7. Rollback Contacts & Escalation

| Role | Responsibility |
|------|---------------|
| Migration Engineer | Executes rollback procedure |
| Owner | Approves rollback decision |
| On-call (if production) | Monitors during rollback |

**Escalation**: If rollback fails or data cannot be restored, escalate immediately to owner. Do NOT attempt further fixes without approval.

---

## 8. Rollback Testing (Pre-Migration)

Before migration, test rollback in a non-destructive way:

1. **Dry-run compose validation**: `docker compose config --quiet` — no errors
2. **Volume backup test**: Create tarballs, verify contents
3. **Old stack start test**: `docker compose -f backend/docker-compose.yml config` — valid
4. **Supabase CLI test**: `supabase status` — works

**Do NOT** test actual rollback by stopping the production stack.

---

## 9. Important Warnings

- **NEVER** run `docker compose down -v` — the `-v` flag deletes volumes
- **NEVER** run `docker volume rm` on any `aura-bell-*` or `supabase_*` volume
- **NEVER** run `supabase db reset` — this wipes the database
- **ALWAYS** create a fresh backup before any destructive operation
- **ALWAYS** verify backup integrity before relying on it

---

*End of Rollback Plan — Awaiting Owner Approval*