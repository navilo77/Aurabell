# Security Hardening Plan

**Document ID**: SEC-011
**Date**: December 5, 2026
**Status**: Preparation design — awaiting explicit approval
**Basis**: SECURITY_REVIEW.md §1–4

---

## 1. Critical Security Issues (P0)

### 1.1 PostgreSQL port exposure

**Current state**:
- Container `supabase_db_backend` published on `0.0.0.0:54322:5432`
- Reachable from any host interface

**Evidence**: `docker ps` shows `0.0.0.0:54322->5432/tcp`

**Impact**: Anyone on the network can connect to the local database (with trivial password).

**Hardening design**:
1. In the unified compose file, **do not publish** the database port at all. Keep it internal to `aura-network` (reachable only as `db:5432` via Docker DNS).
2. If host access is needed for local admin (psql/pgadmin), publish **only** to `127.0.0.1`:
   ```yaml
   db:
     ports:
       - "127.0.0.1:54322:5432"   # localhost-only, dev only
   ```
3. Production: no port publication; connect via `db:5432` from within the network.

**Risks**:
- Removing port publication breaks any local admin tool that connects via `localhost:54322`.
  Mitigation: Use `docker exec supabase_db_backend psql -U postgres -d postgres` for admin instead.

**Verification**:
- `docker inspect supabase_db_backend --format '{{json .NetworkSettings.Ports}}'`
  Expected: port 5432 bound to `127.0.0.1:54322` or not published at all.

**Rollback**:
- Restore port publication in compose file (`"54322:5432"`).

### 1.2 Weak database password

**Current state**:
- `DATABASE_URL` uses `postgres:postgres` (trivial password)

**Evidence**: `backend/.env` line 3

**Impact**: Trivial to guess. Combined with public port, full database access.

**Hardening design**:
1. Generate a strong random password (min 32 chars, URL-safe).
2. Change the PostgreSQL role password via `ALTER USER postgres WITH PASSWORD '...'` **without restarting** the database.
3. Update `DATABASE_URL` in root `.env` and `backend/.env`.
4. Restart the backend container to pick up the new `DATABASE_URL` (asyncpg pool reconnects).

**Commands (to be run after approval)**:
```bash
# 1. Generate a strong password (do not print it in logs)
python -c "import secrets; print(secrets.token_urlsafe(32))"

# 2. Change the DB role password (run inside db container)
docker exec supabase_db_backend psql -U postgres -d postgres \
  -c "ALTER USER postgres WITH PASSWORD '<new-strong-password>';"
# Note: does NOT require a restart; existing sessions keep working until reconnect.

# 3. Update .env files with new DATABASE_URL (value not shown here)
# 4. Recreate backend container to pick up new env:
docker compose up -d backend  # (after Phase A compose exists)
# Or: docker restart aura-bell-backend
```

**Risks**:
- Changing the DB password while backend has open connections: existing connections keep working (PostgreSQL doesn't kill them), new connections use the new password. Since DATABASE_URL is read at startup, the backend must be restarted to use the new URL.
- Losing access if password change fails: keep the old `.env` as rollback.

**Verification**:
- `docker exec supabase_db_backend psql -U postgres -d postgres -c "SELECT 1;"` (using new password)
- Backend health: `curl http://localhost:8000/health/ready` shows database: ok

**Rollback**:
- Restore old `DATABASE_URL` in `.env` files
- Restore old password via `ALTER USER postgres WITH PASSWORD 'postgres';`
- `docker restart aura-bell-backend`

### 1.3 Service role key protection

**Current state**:
- `SUPABASE_SERVICE_ROLE_KEY` stored in plaintext in `backend/.env`

**Evidence**: `backend/.env` line 7 (value redacted)

**Impact**: Full database access bypassing RLS if leaked.

**Hardening design**:
1. Keep `.env` gitignored (already: root `.gitignore` has `.env`, `.env.*`, `!.env.example`).
2. **Do not** add the service role key to any tracked file.
3. Production: use Docker secrets / environment injection instead of `.env` file:
   ```yaml
   backend:
     secrets:
       - supabase_service_role_key
     environment:
       SUPABASE_SERVICE_ROLE_KEY_FILE: /run/secrets/supabase_service_role_key
   ```
   (or inject via orchestrator secrets)
4. Rotate the key if it has ever been shared or committed.

**Risks**:
- Docker secrets are not natively supported by `docker compose` v1; requires compose v2+ (available: v5.1.4).
- Changing the key requires updating Supabase config and restarting services that use it.

**Verification**:
- `docker exec aura-bell-backend env | grep SERVICE_ROLE_KEY` shows a value (not the value itself)
- `.env` is not tracked: `git status` shows `.env` ignored

**Rollback**:
- Restore old `.env` with service role key (gitignored, still works)
- Revert compose secrets configuration

### 1.4 Backend root user

**Current state**:
- Backend Dockerfile has no `USER` directive; container runs as root.

**Evidence**: `backend/Dockerfile` (no USER line)

**Impact**: Container compromise gives root access to container filesystem.

**Hardening design**:
1. Add non-root user creation and `USER` directive in `backend/Dockerfile`:
   ```dockerfile
   RUN groupadd -r appgroup && useradd -r -g appgroup appuser
   COPY --chown=appuser:appgroup app/ ./app/
   USER appuser
   ```
2. Ensure runtime-writable directories (if any) are owned by `appuser`.

**Risks**:
- `appuser` may not have write permission to `/app` for runtime needs (e.g., cache, tmp). Mitigation: use `WORKDIR` with pre-created dirs or mount writable volumes.
- Healthcheck uses `wget`; if not present in image, use Python-based check instead.

**Verification**:
- `docker run --rm aura-bell-backend whoami` → `appuser`
- `docker run --rm aura-bell-backend python -c "import os; print(os.getuid())"` → non-zero (not 0)

**Rollback**:
- Restore original `backend/Dockerfile`
- Rebuild original image

---

## 2. Additional Security Measures

### 2.1 Network restrictions (config.toml)

**Current state**:
- `[db.network_restrictions] allowed_cidrs = ["0.0.0.0/0"]` — allows all IPv4

**Hardening design**:
- Set `allowed_cidrs` to `["127.0.0.1/32"]` (dev) or the Docker subnet (e.g., `172.20.0.0/16`).
- Consider `[db.ssl_enforcement] enabled = true` for production.

**Verification**:
- `docker exec supabase_db_backend psql -U postgres -d postgres -c "SHOW listen_addresses;"`

**Rollback**:
- Restore original `config.toml`

### 2.2 CORS configuration

**Current state**:
- `CORS_ALLOW_CREDENTIALS=true`
- `CORS_ALLOWED_ORIGINS` default: `http://localhost:3000,http://127.0.0.1:3000`

**Assessment**: Acceptable for dev if origins are strict. Production validation forbids wildcard.

**Hardening design**:
- Keep explicit origins (never `*`).
- Production: use exact production domain.

### 2.3 Rate limiting and Redis

**Current state**:
- Rate limiting middleware present (BE-08) but Redis not configured → fail-open.

**Hardening design**:
- Add Redis (see REDIS_INTEGRATION_PLAN.md).
- Consider fail-closed for production (requires owner decision).

### 2.4 JWT verification (already strong)

**Current state**:
- ES256 with JWKS, audience + issuer checks (`app/core/security.py`)

**Assessment**: Strong. No change needed.

---

## 3. Summary of Changes

| Issue | Priority | File | Change |
|-------|----------|------|--------|
| DB port exposure | P0 | `docker-compose.yml` | Remove publication or bind `127.0.0.1` |
| Weak DB password | P0 | `.env` files | Rotate to strong password; update DATABASE_URL |
| Service role key | P0 | `.env` / compose secrets | Keep gitignored; use secrets in prod |
| Backend root user | P1 | `backend/Dockerfile` | Add non-root `USER` |
| Network restrictions | P1 | `backend/supabase/config.toml` | Restrict `allowed_cidrs` |
| Rate limiting (Redis) | P1 | compose + `.env` | Add Redis; verify enforcement |

---

## 4. Go/No-Go for Security Hardening

### Go (after implementation):

- [ ] DB port not published on `0.0.0.0` (either internal-only or `127.0.0.1`-only)
- [ ] DB password rotated to strong value; `DATABASE_URL` updated
- [ ] Backend container runs as non-root
- [ ] `SUPABASE_SERVICE_ROLE_KEY` not exposed; `.env` gitignored
- [ ] `allowed_cidrs` not `0.0.0.0/0`
- [ ] Health check passes with new config

### No-Go (blocks Phase 2):

- [ ] Any secret value printed or committed
- [ ] DB unreachable after password change
- [ ] Backend container fails to start as non-root
- [ ] `.env` accidentally tracked by git

---

## 5. Rollback

If any hardening change causes issues:

1. Restore original `.env` values (DATABASE_URL with old password, service role key)
2. Restore original `backend/Dockerfile`
3. Restore original `config.toml`
4. `docker compose down && docker compose up -d` (no `-v`)
5. Verify original state: `docker ps -a`, `docker volume ls`