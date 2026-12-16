# Security Review — Aura Bell Docker Deployment

Read-only security assessment of the current Docker/container architecture and configuration.
No secret values are printed; credential names are masked where applicable.

---

## 1. Secret Management

### Findings

| Area | Finding | Severity |
|------|---------|----------|
| `backend/.env` | Contains `SUPABASE_ANON_KEY` (publishable, safe for browser) and `SUPABASE_SERVICE_ROLE_KEY` (secret, bypasses RLS). Both present in plaintext on disk. | **CRITICAL** |
| `.gitignore` | `backend/.gitignore` and root `.gitignore` should exclude `.env`. Verified `.env` files are present in working tree — ensure never committed. | **CRITICAL** |
| Frontend env | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` are browser-exposed by design. Anon key is publishable (safe). Service-role key must **never** be prefixed NEXT_PUBLIC. | HIGH |
| Payment credentials | `.env.example` contains placeholders for `AMARPAY_STORE_ID`, `AMARPAY_SIGNATURE_KEY`, etc. Real values must never be committed. | HIGH |
| Session secret | `SESSION_SECRET_KEY` (min 32 chars, per config). Current `.env` does not set it — defaults may be weak in dev. Production validation enforces presence. | MEDIUM |
| DATABASE_URL password | `postgres:postgres` — trivial local-dev password. Not for production. | MEDIUM |

### Recommendations
- **Never** commit `.env` with real secrets. Use `.env.example` templates only.
- Use Docker secrets / environment injection in production (not file-based `.env`).
- Rotate service-role key if it has ever been shared or committed.
- Ensure `SESSION_SECRET_KEY` is a strong random value (min 32 chars) in production.
- Use distinct credentials per environment (dev/staging/prod).

---

## 2. Service-Role Key Exposure Risks

### Current state
- `SUPABASE_SERVICE_ROLE_KEY` stored in `backend/.env`.
- Backend uses it server-side only (not in frontend). Frontend uses only anon key.
- The key bypasses Row-Level Security (RLS) — full table access.

### Risks
- If the backend container image or `.env` is leaked, the service-role key grants full DB
  access to an attacker.
- The current bind mount (`./backend/app:/app/app`) exposes source code to the container;
  `.env` is loaded via `env_file` (not mounted), reducing accidental exposure inside the
  container filesystem.
- No mechanism to rotate without editing `.env` and restarting.

### Recommendations
- Store service-role key in a secrets manager or Docker secret, injected at runtime.
- Restrict backend network egress to only required Supabase endpoints.
- Add audit logging for any service-role usage (backend logs requests; ensure key use is
  traceable).
- Rotate keys periodically; invalidate old keys in Supabase dashboard.

---

## 3. Database Credentials

### Current state
- `DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:54322/postgres`
- Local dev: superuser `postgres` with password `postgres`.
- Port 54322 published on host (`0.0.0.0:54322->5432/tcp`) — reachable from any host
  interface, not just localhost.

### Risks
- Trivial password + published port = anyone on the network can connect to the local DB.
- `config.toml` `[db.network_restrictions] allowed_cidrs = ["0.0.0.0/0"]` — no IP
  restriction on the local DB.
- Superuser access for the application is over-privileged; production should use a
  least-privilege role.

### Recommendations
- Do **not** publish the database port in production. Keep it internal to the Docker network.
- Use a dedicated application DB role with least privilege (not `postgres` superuser).
- Set `allowed_cidrs` to specific ranges (e.g., `127.0.0.1/32` or the Docker subnet) rather
  than `0.0.0.0/0`.
- Enforce TLS for DB connections in production (`[db.ssl_enforcement]`).
- Use strong, randomly generated passwords (not `postgres`).

---

## 4. Public vs Internal Ports

### Current published ports (dev)

| Service | Published | Exposure |
|---------|-----------|----------|
| `aura-bell-backend` | `0.0.0.0:8000->8000` | Public (all interfaces) |
| `supabase_kong_backend` | `0.0.0.0:54321->8000` | Public (all interfaces) |
| `supabase_db_backend` | `0.0.0.0:54322->5432` | **Public (all interfaces)** — DB directly exposed |
| `supabase_studio_backend` | `0.0.0.0:54323->3000` | Public (all interfaces) |
| `supabase_inbucket_backend` | `0.0.0.0:54324->8025` | Public (all interfaces) |

### Risks
- Binding to `0.0.0.0` exposes services on all network interfaces, including LAN.
- The database port (54322) being public is the highest risk.
- Kong (54321) being public means the full Supabase API surface (auth, rest, realtime,
  storage) is reachable from the network without going through the backend.

### Recommendations
- Bind published ports to `127.0.0.1` only in dev (e.g., `127.0.0.1:8000:8000`).
- Do not publish internal-only ports (db, auth, rest, realtime, storage, pg-meta) at all.
- In production, only expose the frontend (and optionally Kong) behind a reverse proxy / WAF.
- Use firewall rules to restrict access to the Docker host.

---

## 5. Network Isolation

### Current state
- Two isolated bridge networks: `backend_default` and `supabase_network_backend`.
- Backend reaches Supabase only via `host.docker.internal` (Docker Desktop Windows).
- No network policies; all containers on a network can reach each other freely.

### Risks
- `host.docker.internal` bypasses Docker's network isolation by routing through the host.
- On Linux, this fails; on Windows, it creates an implicit trust path.
- No egress filtering — a compromised backend container could reach any Supabase service.

### Recommendations
- Consolidate on a single network (per proposed architecture) and rely on Docker DNS.
- Add explicit `depends_on` and health checks to control startup order.
- Consider network segmentation: `frontend-net`, `backend-net`, `db-net` with controlled
  gateways if stronger isolation is needed.
- Use Docker's built-in network policies or a service mesh for production.

---

## 6. Volume Persistence

### Current state
- `supabase_db_backend` mounts named volume for `/var/lib/postgresql/data`.
- `supabase_storage_backend` mounts named volume for storage.
- Bind mount `./backend/app:/app/app` for hot-reload (dev only).

### Risks
- Bind mount exposes host source to the container; a container compromise could modify
  host files.
- Named volumes are not encrypted by default; DB data at rest is unencrypted.
- No backup strategy observed.

### Recommendations
- Use named volumes (not bind mounts) in production; remove the `./app:/app/app` bind mount.
- Encrypt volumes at rest (LUKS / cloud disk encryption).
- Implement automated DB backups (pg_dump cron, WAL archiving, or managed backups).
- Restrict volume access to the owning container only.

---

## 7. Container Health Checks

### Current state
- Supabase services have internal healthchecks (reported healthy).
- `aura-bell-backend` has **no** healthcheck defined in Dockerfile or compose.
- No orchestration-level health gating (services start independently).

### Risks
- Backend can be "up" but non-functional (e.g., DB unreachable) without detection.
- Frontend depends on backend but there is no dependency health gating.

### Recommendations
- Add `HEALTHCHECK` to backend Dockerfile (e.g., `wget --spider http://localhost:8000/health`).
- Define `depends_on: condition: service_healthy` in compose.
- Add a `/health` endpoint to FastAPI that checks DB and Redis connectivity.
- Monitor container health in production (Prometheus / Grafana / Datadog).

---

## 8. Startup Order

### Current state
- All services start independently via Supabase CLI and backend compose.
- No explicit ordering; backend may start before Supabase is ready.

### Risks
- Race conditions: backend starts, tries to connect to DB before it's ready, fails or
  enters retry loop.
- Inconsistent startup across environments.

### Recommendations
- Use compose `depends_on` with health conditions (proposed architecture).
- Add `start_period` to healthchecks to tolerate slow DB init.
- Document expected startup sequence.

---

## 9. Restart Behavior

### Current state
- All containers use `restart: unless-stopped` (backend and Supabase).
- Edge runtime has `restart: no` and is exited.

### Risks
- `unless-stopped` restarts containers after host reboot, which may be undesirable for
  dev environments.
- No backoff or max-retry limits; a crash-looping container restarts indefinitely.

### Recommendations
- Keep `unless-stopped` for production; use `no` or `on-failure` for dev.
- Add logging/alerting for repeated restarts.
- Investigate and fix the edge-runtime exit (code 255) before enabling it.

---

## 10. Additional Security Observations

| Area | Finding | Severity |
|------|---------|----------|
| Container user | Backend runs as **root** (no `USER` directive in Dockerfile). | HIGH |
| Image base | `python:3.11-slim` — acceptable, but pin digest for reproducibility. | LOW |
| Image scanning | No evidence of image vulnerability scanning (Trivy/Grype). | MEDIUM |
| Logging | No centralized logging; relies on Docker default json-file driver. | MEDIUM |
| TLS | No TLS termination in the stack; relies on external reverse proxy. | MEDIUM |
| CORS | `CORS_ALLOW_CREDENTIALS=true` with explicit origins — acceptable if origins are strict. | LOW |
| Trusted hosts | `TRUSTED_HOSTS` includes `localhost,127.0.0.1,*.localhost` in dev; production validation forbids localhost. | LOW |
| Rate limiting | Redis-backed rate limiting configured; Redis not currently running. | MEDIUM |
| Idempotency | Idempotency middleware present — good for payment safety. | — |
| JWT validation | ES256 with JWKS, audience + issuer checks — strong. | — |

---

## 11. Priority Remediation Summary

| Priority | Item | Action |
|----------|------|--------|
| **P0 (Critical)** | Service-role key in `.env` | Move to secrets manager; rotate; never commit |
| **P0 (Critical)** | DB port 54322 published on `0.0.0.0` | Bind to `127.0.0.1` or remove publication |
| **P1 (High)** | Backend runs as root | Add non-root `USER` in Dockerfile |
| **P1 (High)** | No backend healthcheck | Add `HEALTHCHECK` + `/health` endpoint |
| **P1 (High)** | `host.docker.internal` dependency | Migrate to shared Docker network |
| **P2 (Medium)** | No image scanning | Add Trivy/Grype in CI |
| **P2 (Medium)** | No centralized logging | Configure log driver / aggregator |
| **P2 (Medium)** | DB superuser for app | Create least-privilege role |
| **P3 (Low)** | Pin image digests | Use SHA-pinned images |

---

## 12. Compliance Notes

- No secrets are printed in this document.
- All findings are based on static inspection of the running environment and configuration
  files; no exploitation was performed.
- This review is advisory; implementation of remediations requires explicit owner approval
  per project governance (AURABELL_AGENT_ROLE.md).