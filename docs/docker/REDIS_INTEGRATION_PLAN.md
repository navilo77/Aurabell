# Redis Integration Plan

**Document ID**: REDIS-011
**Date**: December 5, 2026
**Status**: Preparation design — awaiting explicit approval
**Basis**: ARCHITECTURE_DECISION.md §7

---

## 1. Redis Dependency Analysis (Evidence)

### 1.1 Code usage

| Location | Usage | Behavior when Redis missing |
|----------|-------|----------------------------|
| `backend/app/core/rate_limit.py` | Rate limiting token-bucket via Redis | **Fail-open**: request allowed (limit not enforced) |
| `backend/app/core/redis_otp.py` | COD OTP storage (`store_otp`, `verify_otp`, TTL/attempt limiting) | **Fail-closed**: raises `RuntimeError("REDIS_URL not configured")` |

### 1.2 Import evidence

- `backend/requirements.txt` line 11: `redis>=5.0`
- `backend/app/core/redis_otp.py` line 13: `import redis.asyncio as redis`
- `backend/app/core/rate_limit.py` line 7: `import redis.asyncio as redis`
- `backend/app/modules/orders/service.py` line 19: imports `get_cod_otp_store` (COD OTP usage)

### 1.3 Current configuration state

| Check | Result |
|-------|--------|
| `REDIS_URL` in `backend/.env` | **Missing** (only 7 vars present: APP_NAME, APP_ENV, DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY) |
| `REDIS_URL` in `backend/.env.example` | Present as a comment template: `REDIS_URL="redis://127.0.0.1:6379/0"` |
| Redis container running | **No** (no redis container in `docker ps`) |
| Redis service in any compose | **No** |
| COD OTP tests | Use `AsyncMock` (no real Redis needed) — tests pass without Redis |
| Rate limit tests | Mock-based — no real Redis needed |

**Conclusion**: Tests pass without Redis because they mock the Redis client. But the **runtime application is broken** without Redis:
- Rate limiting is silently disabled (fail-open)
- COD OTP verification raises `RuntimeError` at runtime

### 1.2 Required behavior summary

| Feature | Required? | Required behavior |
|---------|-----------|-------------------|
| Rate limiting | Yes (config default `RATE_LIMIT_ENABLED=true`) | Fail-open currently; with Redis added, it will enforce limits |
| COD OTP (orders/COD verification) | Yes (imported in orders service) | **Must** work; fail-closed today |

**Design decision**: Redis is a **hard dependency** for COD OTP; for rate limiting, keep the existing fail-open behavior as a fallback (do not force fail-closed without owner decision, to preserve current behavior).

---

## 2. Redis Service Design

### 2.1 New service in unified compose (Phase A / Task A1)

```yaml
redis:
  image: redis:7-alpine
  container_name: aura-redis
  restart: unless-stopped
  command: ["redis-server", "--appendonly", "yes"]
  volumes:
    - redis-data:/data
  healthcheck:
    test: ["CMD", "redis-cli", "ping"]
    interval: 10s
    timeout: 3s
    retries: 5
    start_period: 5s
  networks:
    - aura-network
```

- Volume `redis-data` for persistence
- Healthcheck via `redis-cli ping`

### 2.2 Environment changes

| File | Change |
|------|--------|
| Root `.env.example` (new in Phase A) | Add `REDIS_URL=redis://redis:6379/0` |
| `backend/.env` | Add `REDIS_URL=redis://redis:6379/0` (replace the commented template) |
| `frontend` | Not needed (Redis not used client-side) |

### 2.3 Backend connectivity

After adding Redis, the backend's `settings.REDIS_URL` will point to
`redis://redis:6379/0`. The code paths:

1. `rate_limit.py` `_get_redis()`: creates `redis.from_url(settings.REDIS_URL)`, pings, uses for token buckets
2. `redis_otp.py` `get_cod_otp_store()`: creates Redis client from `settings.REDIS_URL`, pings, used by COD OTP store

### 2.4 Verification commands (to be run after implementation)

```bash
# 1. Start redis
docker compose up -d redis

# 2. Verify Redis responds
docker exec aura-redis redis-cli ping
# Expected: PONG

# 3. Verify backend container can reach redis
docker exec aura-bell-backend python -c "
import redis, asyncio
async def main():
    r = redis.from_url('redis://redis:6379/0', socket_timeout=2)
    await r.ping()
    print('redis reachable')
asyncio.run(main())
"

# 4. Run COD OTP tests (should pass with mocked redis)
cd backend && python -m pytest tests/test_cod_otp.py -q

# 5. Run rate limit tests
python -m pytest tests/test_rate_limit.py -q

# 6. Verify health endpoint includes redis check
curl -f http://localhost:8000/health/ready
# Expected: checks.redis == "ok"
```

### 2.5 Risks

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Rate limit silently disabled (fail-open) continues | Low | Medium | After Redis is up, verify token buckets are enforced by sending > limit requests |
| COD OTP still fails (REDIS_URL not propagated to backend container) | Medium | Critical | Verify backend `.env` has REDIS_URL; restart backend container (or reload) |
| Redis data loss on recreate | Medium | High | Use named volume `redis-data`; never `docker compose down -v` |
| Redis connection exhausted (max_connections) | Low | Medium | Set `REDIS_MAX_CONNECTIONS` in backend config (default 10) |

### 2.6 Rollback

- Remove redis service from compose
- Remove `REDIS_URL` from backend `.env`
- COD OTP will fail (fail-closed) — this is the pre-existing behavior; document as known limitation until Redis added

### 2.7 Tests to add (after implementation, optional, requires owner approval)

- Integration test with real Redis (fakeredis or testcontainers)
- COD OTP end-to-end via API (order placement with COD → OTP verify)

---

## 3. Files Affected (Phase 1 Context)

| File | Change |
|------|--------|
| `docker-compose.yml` (root) | Add `redis` service + `redis-data` volume |
| `backend/.env` | Add `REDIS_URL=redis://redis:6379/0` |
| `.env.example` (root) | Add `REDIS_URL=redis://redis:6379/0` |
| `backend/app/core/rate_limit.py` | No change (already handles Redis) |
| `backend/app/core/redis_otp.py` | No change (already handles Redis) |

No application source code changes are required for Redis integration.