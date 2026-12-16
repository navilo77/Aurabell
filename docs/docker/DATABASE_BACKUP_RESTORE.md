# Database Backup & Restore Procedure

**Document ID**: DB-BACKUP-011
**Date**: December 5, 2026
**Status**: Preparation design — awaiting explicit approval
**Basis**: ARCHITECTURE_DECISION.md §10

**CRITICAL SAFETY**: Never delete or overwrite existing volumes, never run `docker compose down -v`, never reset or recreate the database, never print secrets.

---

## 1. Current Database State (Read-Only Findings)

### 1.1 Database facts

| Fact | Value |
|------|-------|
| Container | `supabase_db_backend` |
| Image | `public.ecr.aws/supabase/postgres:17.11.0.018` |
| Database | `postgres` (default) |
| Database size | ~15 MB |
| Table count | 55 (public schema) |
| pg_dump availability | **Available** in the db container (`/nix/var/nix/profiles/default/bin/pg_dump`) |

### 1.2 Volume inventory

#### Active volumes (mounted by running containers)

| Volume | Mount point | Container | Purpose |
|--------|-------------|------------|---------|
| `supabase_db_backend` | `/var/lib/postgresql/data` | `supabase_db_backend` | PostgreSQL data files |
| `supabase_storage_backend` | `/mnt` | `supabase_storage_backend` | Storage API data |

#### Orphaned volumes (NOT mounted by any running container)

| Volume | Likely cause |
|--------|--------------|
| `supabase_db_Aura_bell` | Left over from earlier "Aura_bell" project instance |
| `supabase_edge_runtime_Aura_bell` | Leftover from earlier project instance |
| `supabase_edge_runtime_backend` | Edge runtime is exited; volume unused |
| `supabase_storage_Aura_bell` | Leftover from earlier project instance |

#### Non-AuraBell volume

| Volume | Purpose |
|--------|---------|
| `context-os_context-os-postgres` | Another project's volume (not AuraBell) |

**Rule**: Orphaned volumes must **not** be deleted in this phase. They are preserved as evidence. Any future cleanup requires explicit owner approval and a backup-first procedure.

### 1.3 Backup targets

The only data that must be backed up is the PostgreSQL data in volume
`supabase_db_backend`. Storage API data is in volume `supabase_storage_backend`.

---

## 2. Backup Procedures

### 2.1 pg_dump backup (Logical backup)

Run from the db container (or a helper container sharing the volume). This is **read-only** on the source.

```bash
# Command (run from host; uses docker exec)
docker exec supabase_db_backend pg_dump -U postgres -d postgres \
  --format=custom \
  --file=/tmp/aura-bell-backup.dump

# Copy out of the container to host
docker cp supabase_db_backend:/tmp/aura-bell-backup.dump \
  "D:\navil\TCH\Aura bell\backups\aura-bell-postgres-$(date +%Y%m%d).dump"
```

Or, more portable, run a helper container with the volume mounted read-only:

```bash
# Create a temporary helper container (does NOT modify the volume)
docker run --rm -v supabase_db_backend:/var/lib/postgresql/data:ro \
  -e PGPASSWORD=<password-from-env> \
  public.ecr.aws/supabase/postgres:17.11.0.018 \
  pg_dump -U postgres -d postgres --format=custom --file=/backup.dump
```

Note: do **not** put real password values in commands or logs. Read the password from the
existing environment or root `.env` (never print it).

### 2.2 Physical backup (filesystem snapshot)

Since the DB is ~15 MB, a filesystem-level copy is also viable:

```bash
# Stop the db container first? NO — do not stop containers in this phase.
# Instead, use a read-only bind of the volume directory via a helper container:
docker run --rm -v supabase_db_backend:/var/lib/postgresql/data:ro \
  -v "D:\navil\TCH\Aura bell\backups":/backup \
  alpine tar czf /backup/db-data-$(date +%Y%m%d).tar.gz -C /var/lib/postgresql/data .
```

### 2.3 Where to store backups

Recommended location (host): `D:\navil\TCH\Aura bell\backups\` (create only if missing).

Recommended naming:
- `aura-bell-postgres-YYYYMMDD.dump` (custom-format pg_dump)
- `db-data-YYYYMMDD.tar.gz` (filesystem snapshot)

### 2.4 Backup schedule recommendation

| Backup type | Frequency | Retention | Method |
|-------------|-----------|-----------|--------|
| Logical pg_dump | Daily | 7 days | Cron or scheduled task |
| Filesystem snapshot | Daily | 7 days | Cron or scheduled task |
| WAL archive | Continuous | 30 days | If enabled in Postgres config |

---

## 3. Restore Procedures

### 3.1 Restore a logical backup (pg_dump custom format)

This replaces the current database contents. It does **not** recreate volumes.

```bash
# 1. Identify the target container (db)
docker ps --filter name=supabase_db_backend --format '{{.Names}}'

# 2. Stop the db container ONLY for restore (planned, not executed in this phase).
#    In practice, restore is performed by a helper container over a new volume,
#    to avoid touching the active volume.
```

The safest design (recommended) is to restore into a **new temporary volume**, verify,
then swap. Do not overwrite the active volume.

```bash
# Step 1: Create a temporary volume for the restore
docker volume create aura-bell-db-restore

# Step 2: Start a helper container with that volume as data dir
docker run -d --name db-restore-temp \
  -v aura-bell-db-restore:/var/lib/postgresql/data \
  -e POSTGRES_PASSWORD=<from-root-env> \
  -e POSTGRES_DB=postgres \
  public.ecr.aws/supabase/postgres:17.11.0.018

# Step 3: Restore the dump into it
docker exec db-restore-temp pg_restore -U postgres -d postgres \
  --no-owner --no-privileges \
  "/path/on/host/or/volume/aura-bell-postgres-YYYYMMDD.dump"

# Step 4: Verify restore
docker exec db-restore-temp psql -U postgres -d postgres -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"

# Step 5: Only after verification, switch the stack to use the restored volume:
#    stop the current db container, remove the old volume mount (NOT the volume),
#    and start a container with the restored volume mounted at /var/lib/postgresql/data.
#    This step requires explicit owner approval and is OUT OF SCOPE for Phase 1.
```

### 3.2 Restore a filesystem snapshot

```bash
docker volume create aura-bell-db-restore
docker run --rm -v aura-bell-db-restore:/var/lib/postgresql/data -v "D:\navil\TCH\Aura bell\backups":/backup \
  alpine tar xzf /backup/db-data-YYYYMMDD.tar.gz -C /var/lib/postgresql/data
```

### 3.3 Data integrity check after restore

```bash
docker exec db-restore-temp psql -U postgres -d postgres -c \
  "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1 LIMIT 10;"
# Should list ~55 tables matching pre-migration count
```

---

## 4. Safety Rules (Never Violated)

- Never `docker volume rm <name>` for any existing volume
- Never `docker compose down -v`
- Never reset the database (no `docker compose down --volumes`, no `supabase db reset`)
- Never stop or remove running containers during backup (read-only operations only)
- Never print secret values (passwords, service role keys, anon keys)

---

## 5. Verification Commands (Post-Backup Design)

```bash
# 1. List volumes (record baseline)
docker volume ls

# 2. Check DB content before backup (read-only)
docker exec supabase_db_backend psql -U postgres -d postgres -t -c \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"

# 3. Create a backup (read-only)
docker exec supabase_db_backend pg_dump -U postgres -d postgres \
  --format=custom --file=/tmp/test-backup.dump

# 4. Verify backup file is non-empty
ls -la /tmp/test-backup.dump

# 5. Test restore into temp volume (safe)
# (see section 3.1 step 1-4)
```

---

## 6. Rollback of Backup Procedure

If a backup procedure itself fails:

- Do nothing; the original database is untouched (pg_dump is read-only)
- Remove any temporary helper container created (if used) via
  `docker rm -f db-restore-temp` (this is removing a container **created by the
  backup procedure**, not an existing production container — requires approval)
- Existing volumes are never modified by any command in this document
