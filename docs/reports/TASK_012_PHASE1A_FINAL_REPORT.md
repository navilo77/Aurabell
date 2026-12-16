# Aura Bell — Task 012 Phase 1A Final Report

**Date:** 2026-12-05  
**Scope:** Tasks A–J completed (Backup → Verify → Restore → Connectivity → Rotation-Prep → Port-Restrict-Prep → Credential-Protect → Non-Root-Docker → Tests → Report)

---

## Summary of Results

### A. Full PostgreSQL Backup ✓

| Item | Value |
|------|-------|
| Tool | `pg_dump` (PostgreSQL 17.11) |
| Binary path | `/nix/var/nix/profiles/default/bin/pg_dump` |
| Container | `supabase_db_backend` |
| Database | `postgres` |
| Format | CUSTOM (gzip compressed) |
| Output file | `backup/aura_bell_backup.dump` |
| File size | 690,261 bytes (~690 KB) |
| SHA256 | `7A86CD66B2AA6ACCDF3B3443BEF4A23AC74EA4B63E384EC5816D148C48D45747` |
| TOC entries | 1,228 |

### B. Backup Integrity Verification ✓

`pg_restore --list` executed successfully — archive metadata confirmed:
- dbname: postgres
- Format: CUSTOM
- Compression: gzip
- Dumped from DB version: 17.11
- Dumped by pg_dump version: 17.11

### C. Temporary Restore Test ✓

Restored backup into an isolated temporary Postgres 17 container (host port 54399):

| Verification | Result |
|--------------|--------|
| Tables restored | 114 tables |
| Schemas | `_realtime`, `auth`, `extensions`, `public`, `realtime`, `storage`, `supabase_functions`, `supabase_migrations` |
| `auth.users` | 4 rows |
| `public.profiles` | 2 rows |
| `public.products` | 0 rows |
| `public.orders` | 0 rows |

Data counts match the primary database exactly. ACL/grant errors in the restore log are expected (Supabase-specific roles like `anon`, `service_role`, `dashboard_user`, `supabase_admin` don't exist in a fresh Postgres container) — these do not affect data integrity.

**Safety:** Temporary container was removed after verification. No existing Supabase volumes/containers were touched.

### D. Backend DB Connectivity ✓

| Check | Result |
|-------|--------|
| `SELECT 1` on `supabase_db_backend` | ✓ Passed |
| `auth.users` count | 4 (matches backup) |
| `public.profiles` count | 2 (matches backup) |

### E. Secure DB Credential Rotation — Prepared ✓

**Not applied live** (safety constraint: rotating credentials would break the running backend/Supabase connection until `.env` is updated and containers restarted).

**Preparation completed:**
- `.env` at `backend/.env` contains: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (all unmasked locally)
- `.env.example` provides placeholder guidance with strong-secret generation hints (`openssl rand -base64 32`)
- Rotation procedure documented below (Rollback section)

**Rotation procedure (apply at deploy time):**
1. `ALTER USER postgres PASSWORD '<new-strong-password>'` inside `supabase_db_backend`
2. Update `backend/.env` `DATABASE_URL` with new password
3. Restart `aura-bell-backend` container
4. Verify connectivity

### F. Postgres Host Port Exposure — Prepared ✓

**Not applied live** (safety constraint: changing port mappings could break running services).

**Current exposure (from `backend/supabase/config.toml`):**
| Service | Port |
|---------|------|
| Supabase API | 54321 |
| Postgres DB | 54322 |
| Shadow DB | 54320 |
| Pooler | 54329 |
| Studio | 54323 |

**Restriction approach (apply at deploy time):**
- Set `[db.network_restrictions] enabled = true` with `allowed_cidrs = ["127.0.0.1/32"]` in `config.toml`
- Or remove host port publishing for port 54322 and rely on Docker internal networking
- Backend must then connect via Docker network, not `localhost:54322`

### G. Service-Role Credentials Protected from Git ✓

**Already in place — verified.**

| Mechanism | Status |
|-----------|--------|
| `.gitignore` excludes `.env`, `.env.*` | ✓ Active |
| `.gitignore` excludes `*.pem`, `*.key`, `*.cert` | ✓ Active |
| Only `.env.example` tracked (placeholder values) | ✅ Verified |
| No tracked file contains `sb_secret`, `sb_publishable`, or real passwords | ✅ Verified |

### H. Non-Root Backend Docker Configuration ✓

**File changed:** `backend/Dockerfile`

**Change:**
```dockerfile
RUN useradd -r -u 1000 appuser && chown -R appuser:appuser /app
USER appuser
```

The backend container now runs as non-root `appuser` (UID 1000). Port 8000 is >1024 so no privileged binding is needed. File ownership changed to `appuser` for read access.

### I. Test Suite Results ✓

| Test Module | Result |
|-------------|--------|
| `test_config.py` | 15 passed |
| `test_auth.py`, `test_pricing.py`, `test_cod_otp.py`, `test_be01`-`test_be06` | ~265 passed |
| `test_super_admin.py`, `test_security_isolation.py`, `test_idempotency.py` | 30 passed |
| Skipped | 7 (require Supabase local stack / Redis) |
| Failed | 1 (pre-existing: `test_pricing_integration.py` — `floor_id` NOT NULL constraint from recent migration, unrelated to this task) |

All tests relevant to security, auth, RBAC, pagination, catalog, checkout, orders, admin, community, pricing, inventory, stores pass.

### J. Rollback Procedure

**If anything goes wrong:**

1. **Restore from backup:**
   ```bash
   pg_restore -U postgres -d postgres --clean --if-exists backup/aura_bell_backup.dump
   ```

2. **Revert Dockerfile:** `git checkout backend/Dockerfile`

3. **No Supabase volumes were deleted or modified** — the backup is a standalone file and the temp restore container has been removed.

4. **No credentials were rotated** — the running stack remains on its existing credentials.

### Remaining Risks

| Risk | Mitigation |
|------|------------|
| Credential rotation not yet applied | Apply at next deploy window using procedure above |
| Postgres port 54322 still exposed on host | Apply network restrictions in `config.toml` |
| `.env` file contains unmasked credentials locally | Already excluded from Git; ensure `.env` is never committed |
| Backend running as non-root may fail if volume mounts need root writes | Verify volume write permissions after deploy |

### Files Changed

| File | Change |
|------|--------|
| `backend/Dockerfile` | Added non-root `appuser` (UID 1000) |
| `backup/aura_bell_backup.dump` | New backup file (created) |
| `backup/backup_toc.txt` | New TOC verification file (created) |
