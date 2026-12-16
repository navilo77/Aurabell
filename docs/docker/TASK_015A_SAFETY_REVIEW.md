# TASK 015A — Migration Plan Independent Safety Review

**Document ID**: SR-015A
**Date**: December 5, 2026
**Status**: Independent Read-Only Review Complete
**Scope**: Review of MP-015 (Plan), RP-015 (Rollback), MP-REPORT-015 (Report)

---

## Executive Summary

The migration plan is **technically sound but has several critical and high-risk gaps that must be addressed before Phase A can safely begin**. The architecture is well-designed with proper least-privilege networking, but the plan contains unverified assumptions about Supabase service compatibility, Kong routing configuration, and frontend build requirements. The rollback plan is comprehensive but has untested dependencies on Supabase CLI state drift.

**Overall Recommendation: CONDITIONAL GO — with mandatory pre-flight fixes.**

---

## 1. Database and Supabase — CRITICAL FINDINGS

### ✅ Correctly Identified
- Primary PostgreSQL volume: `supabase_db_backend` (not the orphan `supabase_db_Aura_bell`)
- 55 tables, 4 auth users, 2 profiles — baseline verified
- Backup `aura_bell_backup.dump` SHA256 verified, restore tested

### ❌ Critical Gaps

| ID | Issue | Risk | Required Fix |
|----|-------|------|--------------|
| **DB-01** | **No `kong.yml` file referenced exists** — Plan assumes `./supabase/kong.yml` but this file is not in the audit inventory (only `backend/supabase/` files listed) | Kong will fail to start or route incorrectly | Verify `kong.yml` location; if missing, generate from running Kong config or create declarative config matching current routes |
| **DB-02** | **Supabase service environment variables incomplete** — Auth, REST, Realtime, Storage, Studio require additional env vars not in plan (e.g., `GOTRUE_SMTP_*`, `PGRST_DB_POOL`, `STUDIO_*`) | Services may start but fail to function correctly | Compare against current running container envs (`docker inspect supabase_*_backend --format '{{json .Config.Env}}'`) and populate all required vars |
| **DB-03** | **Realtime service requires Erlang clustering config** — Current `realtime` container uses `ERL_AFLAGS: "-proto_dist inet_tcp"` but may need `RELEASE_NODE`, `RELEASE_COOKIE`, `SECRET_KEY_BASE` matching across services | Realtime will start but may not connect to Phoenix PubSub correctly | Extract full env from running `supabase_realtime_backend`; ensure `SECRET_KEY_BASE` matches `SUPABASE_JWT_SECRET` |
| **DB-04** | **Storage service depends on REST service** — Plan has `depends_on: [rest, db]` but REST must be healthy first; REST healthcheck not defined | Storage may start before REST is ready | Add healthcheck to REST service; ensure Storage `depends_on` uses `condition: service_healthy` |
| **DB-05** | **Auth service `GOTRUE_JWT_ISSUER` mismatch** — Plan uses `SUPABASE_URL` (http://localhost:54321) but current config has `auth.external_url` or `auth.jwt_issuer` = `http://host.docker.internal:54321/auth/v1` | JWT tokens issued with wrong issuer; backend validation will fail | Align `GOTRUE_JWT_ISSUER` with actual Kong published URL; verify backend `SUPABASE_URL` matches |
| **DB-06** | **pg-meta requires direct DB connection** — `PG_META_DATABASE_URL` uses `SUPABASE_DB_URL` but pg-meta may need superuser access for introspection | Studio schema explorer will fail | Verify pg-meta works with `postgres` role (non-superuser); if not, create dedicated pg-meta role |
| **DB-07** | **CLI drift: `project_id = "backend"` vs expected `Aura_bell`** — Plan documents this but doesn't resolve how `supabase db push` will work against new compose stack | Migration commands may target wrong project or fail | Document exact `supabase` CLI command with `--project-ref` or env override; test `supabase db push --dry-run` against new `db:5432` |

---

## 2. Docker Networking — HIGH RISK FINDINGS

### ✅ Correctly Designed
- Single `aura-network` (172.20.0.0/16) for all services
- Docker DNS for internal communication (`db:5432`, `redis:6379`, `kong:8000`)
- DB and Redis internal-only (no 0.0.0.0 publication)

### ❌ High-Risk Gaps

| ID | Issue | Risk | Required Fix |
|----|-------|------|--------------|
| **NET-01** | **Kong declarative config (`kong.yml`) routing not validated** — Kong routes to internal service names (`auth:9999`, `rest:3000`, `realtime:4000`, `storage:5000`, `studio:3000`, `pgmeta:8080`) but no verification that these match service names in compose | All Supabase APIs unreachable via Kong | Create `kong.yml` with correct upstream names matching compose service names; test `curl http://localhost:54321/auth/v1/health` |
| **NET-02** | **Frontend SSR rewrites to `http://backend:8000`** — `next.config.js` currently rewrites to `http://127.0.0.1:8000`; plan assumes Docker DNS `backend:8000` works in SSR context | Server-side API calls from frontend will fail (localhost inside container ≠ host) | Update `next.config.js` rewrites to `http://backend:8000` for Docker build; keep `localhost:8000` for host dev via conditional logic |
| **NET-03** | **No healthcheck on Kong, Auth, REST, Realtime, Storage, Studio, pg-meta** — Only DB and Redis have healthchecks; `depends_on: condition: service_healthy` on these services will hang indefinitely | Stack startup deadlocks; services report healthy but aren't ready | Add healthchecks to ALL services with Kong/upstream dependencies; use `start_period` for slow starters |
| **NET-04** | **Realtime port 4000 internal but Phoenix expects external port** — Realtime container binds 4000; Kong routes to `realtime:4000` but Phoenix PubSub may advertise wrong port | WebSocket connections fail silently | Verify Realtime `PORT=4000` and Kong upstream `realtime:4000` match; test WebSocket connection via Kong |
| **NET-05** | **Studio connects to pg-meta at `http://pgmeta:8080`** — Plan has this but pg-meta must expose 8080 internally; verify no auth required | Studio schema tab empty | Test `curl http://pgmeta:8080` from inside network |

---

## 3. Migration Safety — HIGH RISK FINDINGS

### ✅ Good Practices
- Explicit no `-v` / no `docker volume rm` rules
- Pre-migration backups required and verified
- Phased approach with verification gates
- Old compose files preserved as rollback path

### ❌ High-Risk Gaps

| ID | Issue | Risk | Required Fix |
|----|-------|------|--------------|
| **SAFE-01** | **Container name conflicts** — Plan uses `aura-bell-backend`, `aura-bell-db`, `aura-bell-redis` etc. but current containers are `aura-bell-backend`, `aura-redis`, `supabase_*_backend`. Phase A5 says "Stop old Supabase CLI stack" but `supabase stop` may not clean up all containers; `docker compose down` on old project won't work (no compose file) | New stack fails to start (name conflicts) | Phase A5 must explicitly: `docker rm -f supabase_auth_backend supabase_rest_backend supabase_realtime_backend supabase_storage_backend supabase_studio_backend supabase_pg_meta_backend supabase_inbucket_backend supabase_kong_backend supabase_db_backend` — verify all removed before A6 |
| **SAFE-02** | **Network collision** — Old networks `backend_aura_net`, `backend_default`, `supabase_network_backend` will persist. New `aura-network` (172.20.0.0/16) doesn't overlap but old containers on old networks may still run | Confusion; old backend may still connect via `host.docker.internal` | Phase A5 must verify `docker network ls` shows no `supabase_network_backend` containers; prune unused networks after old stack removed |
| **SAFE-03** | **Volume name mismatch** — Plan creates named volumes `aura-bell-db`, `aura-bell-storage`, `aura-bell-redis` but existing volumes are `supabase_db_backend`, `supabase_storage_backend`, `backend_redis-data`. New stack will create EMPTY volumes; old data inaccessible | Complete data loss appearance (empty DB) | Phase A4 backup must include VOLUME TARBALLS (not just SQL dump). Phase A6 must either: (a) use existing volumes by referencing external: true, or (b) restore tarballs into new named volumes BEFORE starting services |
| **SAFE-04** | **Frontend Dockerfile requires `output: 'standalone'`** — Current `next.config.js` has NO `output` setting. Multi-stage Dockerfile COPYs `.next/standalone` which won't exist | Frontend build fails; container won't start | Add `output: 'standalone'` to `next.config.js` BEFORE Phase A3; verify `npm run build` produces `.next/standalone` |
| **SAFE-05** | **Redis COD OTP dependency on `REDIS_URL`** — Plan sets `REDIS_URL=redis://redis:6379/0` but backend code raises `RuntimeError` if not configured (confirmed in audit). Current `.env` has it but new root `.env` must have it too | COD OTP flow broken silently | Add `REDIS_URL` to root `.env.example` and verify backend `/health/ready` includes Redis check |
| **SAFE-06** | **Phase A6 starts ALL 12 services simultaneously** — No staggered startup; DB may not be ready when Auth/REST/Realtime start | Cascading startup failures; healthchecks may not catch dependency readiness | Add `depends_on: db: condition: service_healthy` to ALL Supabase services (already in plan for most); verify `start_period` sufficient for Postgres init (30s may be too short for cold start) |

---

## 4. Security — MEDIUM/HIGH RISK FINDINGS

### ✅ Correctly Addressed
- `.env` gitignored, `.env.example` placeholders only
- DB port restricted to `127.0.0.1` in dev, internal-only in prod
- Backend non-root (uid 1000) with `USER appuser`
- HEALTHCHECK added to backend Dockerfile

### ❌ Gaps

| ID | Issue | Risk | Required Fix |
|----|-------|------|--------------|
| **SEC-01** | **IPv6 localhost `::1/128` trust in pg_hba.conf** — Audit shows `host all all ::1/128 trust` in container pg_hba.conf; plan doesn't address IPv6 exposure | IPv6 localhost connections bypass auth | Update pg_hba.conf in new stack init to `scram-sha-256` for `::1/128` or disable IPv6 if unused |
| **SEC-02** | **Service role key in Studio environment** — Plan includes `SUPABASE_SERVICE_ROLE_KEY` in Studio env; Studio is a browser-accessible UI | If Studio exposed, service role key leaks via browser dev tools | Remove service role key from Studio env; Studio only needs anon key for UI; admin operations use separate API |
| **SEC-03** | **JWT secret and JWKS in root `.env`** — `SUPABASE_JWT_SECRET` and `SUPABASE_INTERNAL_JWKS` in single `.env` file used by all services | Single file compromise = full auth bypass | Document that production must use Docker secrets / external secret manager; dev `.env` acceptable but must be rotated |
| **SEC-04** | **Kong CORS and rate limiting not configured** — Plan enables `cors`, `key-auth`, `acl` plugins but no configuration shown | Auth bypass or DoS via Kong | Define Kong plugin configs in `kong.yml` or declarative config; verify rate limits align with backend `RATE_LIMIT_*` |
| **SEC-05** | **No TLS/SSL in dev stack** — All internal HTTP; plan doesn't address `db.ssl_enforcement` or Kong HTTPS | Credentials in transit on shared networks (CI, VPS) | Document production TLS requirement; dev acceptable but note risk |

---

## 5. Missing Prerequisites (Must Complete Before Phase A)

| Prerequisite | Status | Blocking |
|--------------|--------|----------|
| `kong.yml` declarative config file created and validated | ❌ Missing | YES — Kong won't route |
| `next.config.js` updated with `output: 'standalone'` | ❌ Missing | YES — Frontend build fails |
| All Supabase service env vars extracted from running containers | ❌ Incomplete | YES — Services misconfigured |
| Volume tarball backups (`pg-data.tar.gz`, `storage-data.tar.gz`) created | ❌ Not done | YES — Data loss risk |
| Root `.env` with all required vars (including `REDIS_URL`, `DB_PASSWORD`, `SUPABASE_JWT_SECRET`, `SUPABASE_INTERNAL_JWKS`) | ❌ Not created | YES — Stack won't start |
| `supabase db push --dry-run` tested against `db:5432` | ❌ Not tested | YES — Migration workflow unverified |
| Healthchecks added to ALL Supabase services | ❌ Missing | YES — Startup deadlocks |
| Frontend `NEXT_PUBLIC_API_URL` logic for Docker vs host | ❌ Not implemented | YES — SSR API calls fail |

---

## 6. Incorrect Assumptions

| Assumption | Reality | Impact |
|------------|---------|--------|
| "Supabase CLI retained only for migrations" | CLI expects `project_id = "Aura_bell"` but config.toml has `"backend"`; `supabase db push` will fail or target wrong project | Migration commands fail |
| "Current Kong config works as-is" | Kong runs on `supabase_network_backend` with different service names; declarative config not exported | All API routes broken |
| "Frontend builds with current next.config.js" | `output: 'standalone'` missing; Dockerfile COPY fails | Frontend container unbuildable |
| "Volume names can change" | New named volumes (`aura-bell-db`) ≠ existing (`supabase_db_backend`); data not auto-migrated | Empty database on startup |
| "Backend healthcheck at `/health` sufficient" | `/health/ready` checks DB, Redis, Supabase JWKS; backend HEALTHCHECK only hits `/health` | Container marked healthy but not ready |
| "Realtime works with default config" | Requires `SECRET_KEY_BASE` matching JWT secret, Erlang clustering config | WebSocket connections fail |
| "Storage works with only REST dependency" | Storage needs PostgREST URL and JWT secret; may need `STORAGE_BACKEND` config | Upload/download fails |

---

## 7. Required Corrections Before GO

### P0 — Must Fix (Blocks Phase A Start)
1. **Create `kong.yml`** from running Kong config: `docker exec supabase_kong_backend kong config db_export` or manually craft with correct upstream names
2. **Add `output: 'standalone'` to `next.config.js`** and verify `npm run build` produces `.next/standalone`
3. **Extract ALL env vars** from running Supabase containers (`docker inspect ... | jq '.[0].Config.Env'`) and populate compose environment sections
4. **Create volume tarballs** (`pg-data.tar.gz`, `storage-data.tar.gz`) and verify restore procedure
5. **Add healthchecks to ALL services** (Kong, Auth, REST, Realtime, Storage, Studio, pg-meta, Inbucket)
6. **Fix pg_hba.conf IPv6 trust** — change `::1/128 trust` to `scram-sha-256` in DB init script
7. **Remove service role key from Studio env** — Studio only needs anon key
8. **Document Supabase CLI migration command** with explicit project reference for new stack

### P1 — Should Fix (Before Phase B)
9. **Update `next.config.js` rewrites** to use `http://backend:8000` for Docker context
10. **Verify Realtime Phoenix config** — `SECRET_KEY_BASE`, `RELEASE_NODE`, `RELEASE_COOKIE`
11. **Test `supabase db push --dry-run`** against `db:5432` in test stack
12. **Add Kong plugin configs** (CORS, rate limit, key-auth) to `kong.yml`
13. **Verify Storage service env** — `POSTGREST_URL`, `PGRST_JWT_SECRET`, `DATABASE_URL` all present

### P2 — Nice to Have (Before Phase C)
14. **Add production TLS documentation** for Kong and DB
15. **Implement conditional `next.config.js`** for Docker vs host rewrites
16. **Add comprehensive integration tests** for COD OTP, rate limit, auth flows

---

## 8. GO / NO-GO Recommendation

### CONDITIONAL GO — Phase A Can Begin AFTER P0 Fixes Complete

| Criteria | Status |
|----------|--------|
| Backup verified and restorable | ✅ (SQL dump yes; volume tarballs NO — must create) |
| No secrets in git | ✅ |
| Architecture design sound | ✅ (with P0 fixes) |
| Rollback plan comprehensive | ✅ |
| Owner approval pending | ⏳ |

### Phase A Start Gates (All Must Pass)

- [ ] `kong.yml` created and validated
- [ ] `next.config.js` has `output: 'standalone'`
- [ ] Volume tarballs created and verified
- [ ] Root `.env` with all required vars
- [ ] All service healthchecks defined
- [ ] `docker compose config --quiet` passes (base + dev)
- [ ] P0 security fixes applied (pg_hba.conf IPv6, Studio service role key)

### Final Statement

**The migration plan is architecturally correct and the rollback plan is thorough. However, 8 P0-blocking issues must be resolved before Phase A can safely begin. The most critical are: missing `kong.yml`, missing `output: 'standalone'` in Next.js config, missing volume tarballs, and incomplete Supabase service environment variables. Once these are addressed, Phase A can proceed with the defined verification gates.**

---

*End of Safety Review — TASK 015A Complete*