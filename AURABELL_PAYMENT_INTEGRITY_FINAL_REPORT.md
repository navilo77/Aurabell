# Aurabell Payment Integrity — Final Implementation Report

Date: 2026-12-13 · Branch: `auth-remediation-cookie` · Scope: Master Prompt
Phases 1–9 (payment identity, validation, async webhook architecture)

## 1. Executive Summary

Aurabell's payment flow had a critical identity defect: the merchant
transaction ID and AmarPay's gateway transaction ID (`pg_txnid`) shared one
column (`provider_reference`), and the gateway ID overwrote the merchant ID
at initiation — after which verification queried AmarPay with the wrong ID
and validated almost nothing (amount optional, currency unchecked,
contradictory gateway statuses could mark a payment paid). Callbacks were
verified synchronously inside the HTTP request.

This work separates the two identities end-to-end (schema, adapter, service),
enforces strict verified-amount/currency/identity/status validation, moves
webhook handling to a durable receiver + leased background worker with
retry/quarantine and stale-worker fencing, and finalizes
event+payment+order atomically in one transaction guarded additionally by a
database trigger. Nine phases were implemented, unit-tested with fakes,
integration-tested against real PostgreSQL 17 (including concurrent
claiming with separate connections), and documented.

**Verdict: DEVELOPMENT COMPLETE — PRODUCTION SECURITY BLOCKED**
(AmarPay IPN signature protocol still requires official specification;
no real payment was initiated, no production system was touched.)

## 2. Phase-wise Completion Status

| Phase | Status | Evidence |
|---|---|---|
| 1 Payment Identity Fix | COMPLETE | `merchant_tran_id`/`provider_txn_id` separation in schema, adapter, service; unique indexes + immutability trigger (PG-verified) |
| 2 Amount & Currency Validation | COMPLETE | Validation matrix unit tests; PG quarantine test; contradiction detection in adapter |
| 3 Async Webhook DB Migration | COMPLETE | Migration 020 applied twice (idempotent) on local PostgreSQL 17; objects asserted by integration test |
| 4 Event Receiver | COMPLETE | Durable-commit receiver (unit + PG tests); router contracts unit-tested (`/ipn` 200-after-commit, browser 303→processing page); frontend polling API (`GET /payments/{id}`) verified in existing processing page |
| 5 Background Worker | COMPLETE | `worker.py` polling loop, lifespan-managed start/stop (exercised by existing TestClient suites), exception isolation |
| 6 Lease, Retry & Fencing | COMPLETE | PG tests: concurrent single-owner claim, lease-expiry reclaim, stale-worker fence; unit: backoff schedule, max-attempts quarantine |
| 7 Atomic Finalization | COMPLETE | PG test asserts payment+order+event commit together; unit rollback-on-failure test; duplicate finalize idempotent (PG) |
| 8 Concurrency & Failure Testing | COMPLETE | 36 new unit tests + 8 real-PostgreSQL integration tests + existing suites; see §11–12 |
| 9 Documentation | COMPLETE | Architecture doc + updated abstraction doc + env example + this report. Blueprint (SSOT) intentionally **not** edited — amendment proposed in §16 |

Classification detail: **AmarPay IPN signature verification = BLOCKED**
(external). **Production deployment = NOT VERIFIED** (only the local dev
database was migrated, per safety rules; production application is a
release-time step in §15).

## 3. Database Migration Summary

File: `backend/supabase/migrations/20261213000001_020_payment_integrity.sql`
(additive, idempotent — applied twice successfully on local PG 17):

- `payments`: `merchant_tran_id VARCHAR(32)`, `provider_txn_id VARCHAR(150)`;
  backfill of `merchant_tran_id` only where `provider_reference LIKE 'AB-%'`
  (provably ours; nothing guessed); partial unique indexes on
  `merchant_tran_id` and `(provider, provider_txn_id)`; lookup index.
- `payment_webhook_events`: `lease_token`, `lease_expires_at`,
  `attempt_count` (default 0), `next_retry_at`, `last_attempt_at`,
  `last_error`, `merchant_tran_id`, `provider_txn_id`, `payment_id` (FK).
  Status CHECK allows `received|processing|retryable_failed|processed|
  permanent_failed` plus legacy `failed` (meaning preserved, claimable
  within attempt bound). Indexes: claimable (partial, no `NOW()`),
  lease-expiry (partial), status/retry, merchant ID.
- Trigger `guard_payment_integrity()`: both IDs immutable once set;
  `paid → pending/authorized/failed` forbidden; `refunded` terminal.

Pre-existing defect also fixed: the payment service queried
`orders.total_amount`/`orders.status`, which do not exist (real columns:
`grand_total`/`order_status`) — now aliased correctly; this was invisible to
mock tests and would have failed against the real database.

## 4. Payment Identity Changes

- Initiation generates `AB-<22 hex>` (25 chars ≤ AmarPay's 32-char limit,
  88-bit entropy, collision-retry ×3 on unique violation), stores it in
  `merchant_tran_id` (+ deprecated `provider_reference` mirror), sends it as
  AmarPay `tran_id`.
- Initiation response `pg_txnid` (when present) is stored only into
  `provider_txn_id`, only if still NULL — merchant ID never overwritten.
  Absent `pg_txnid` is fully supported (verification is merchant-keyed).
- Adapter `verify_transaction` sends merchant ID as AmarPay `request_id`
  and returns `merchant_tran_id` (`mer_txnid`/`tran_id` when echoed) and
  `provider_txn_id` (`pg_txnid`) separately; callback parsing likewise
  (`mer_txnid` vs `pg_txnid`, plus `opt_b` → `payment_id`).
- Base dataclasses keep `provider_reference` as a synced backward-compatible
  alias; new explicit fields carry the separated identities. API responses
  expose `merchant_tran_id` and `provider_txn_id` alongside legacy
  `transaction_id` (= merchant ID).

## 5. Amount & Currency Validation Changes

`PaymentService._validate_verified` (shared by manual verify and worker
finalize) rejects without mutating anything when: gateway call failed;
status code/text contradict (`STATUS_CONTRADICTION`); amount missing
(`AMOUNT_MISSING`) or not exactly equal as `Decimal` (`AMOUNT_MISMATCH`);
currency missing (`CURRENCY_MISSING`) or different (`CURRENCY_MISMATCH`);
echoed merchant ID or previously stored gateway ID differs
(`TRANSACTION_MISMATCH`); status unknown/incomplete
(`VERIFICATION_INCOMPLETE`). Only explicit verified `paid`/`failed`
finalize; orders confirm only on verified paid; paid payments are never
downgraded (service + DB trigger). Callback fields are untrusted locators
only.

## 6. Event Receiver Changes

`receive_callback` parses/validates the envelope only, inserts the event as
`received` with composite event ID (`pg_txnid:mer_txnid`), commits, then
acknowledges — duplicates acknowledged via `ON CONFLICT DO NOTHING`,
storage failure → rollback + HTTP 503 for provider retry. No gateway call
in-request. Router: `POST /payments/ipn` (200 after commit; JSON or form
bodies), browser `callback/success|fail|cancel` → same durable recording +
303 redirect to `{FRONTEND_BASE_URL}/payment/processing/{payment_id}`
(frontend polls `GET /payments/{id}`; browser outcome never final).
`handle_callback` retained as a receiver alias.

## 7. Worker Architecture

`app/modules/payments/worker.py` (`PaymentWorker`), started in the FastAPI
lifespan when `PAYMENT_WORKER_ENABLED` (default true), graceful stop with
15s drain then cancel (lease protects in-flight work). Poll loop:
atomic claim → verify outside any DB transaction → finalize. Per-iteration
exception isolation (DB outages log and continue; the API never crashes
because of the worker). Replicas are safe via SKIP LOCKED claiming.
`stop()` is responsive (poll sleep wakes on the stop event).

## 8. Lease & Retry Mechanism

Claim stamps UUID `lease_token` + expiry (`PAYMENT_WORKER_LEASE_SECONDS`,
default 120s ≫ AmarPay 30s HTTP timeout) and increments `attempt_count`.
Heartbeat renews every ≤ lease/3 seconds; renewal is token- and
expiry-guarded in SQL. Expired leases are reclaimable by the claim query.
Retry: `next_retry_at = now + min(300s, 5s × 2^(attempt−1))`
(`retryable_failed`); not claimable before due (PG-tested). After 5 claims
→ `permanent_failed`. Validation failures that retrying cannot fix →
`permanent_failed` immediately (quarantine for manual review); the payment
row stays untouched.

## 9. Atomic Finalization

`finalize_claimed_event` in one transaction: lease re-check under row lock
(fencing) → payment row lock → re-validation → payment transition (guarded
status lists, `provider_txn_id` COALESCE-fill) + order confirm
(`pending → confirmed` only) + event `processed` (lease cleared) → single
commit. Any failure rolls back all three (unit-tested); re-finalizing an
already-paid payment is a no-op that still marks the event processed
(PG-tested); stale workers raise `LEASE_LOST` and change nothing
(PG-tested with two real leases).

## 10. Security Review

- No secrets touched, logged, or printed; no real payment initiated; no
  production credentials used (all gateway calls faked; local dev DB only).
- Forged/tampered callbacks cannot create a paid payment: receiver input
  only locates the payment; finalization requires a server-side AmarPay
  search-API result matching merchant ID, gateway ID, exact amount and
  currency with a non-contradictory explicit status.
- **AmarPay IPN signature protocol: BLOCKED (external).** Header, HMAC
  algorithm and secret format were deliberately not guessed and no fake
  verification was implemented. Production security approval remains
  blocked on AmarPay's official specification/written confirmation.
- Worker DB identity must bypass RLS on `payment_webhook_events` exactly as
  the previous receiver did (documented deployment requirement; no policy
  changes made).

## 11. Test Results

| Suite | Result |
|---|---|
| Existing payment suites (provider, initiate, verification, BE-07) | 39 passed, 1 skipped (unchanged counts vs baseline; mocks updated to the strict contract: currency required, paid never downgraded, receiver does not verify inline) |
| New unit suite `test_payment_integrity_unit.py` (identity, validation matrix, receiver, fencing, rollback, worker retry/quarantine, router contracts) | 36 passed |
| New PostgreSQL suite `test_payment_integration_pg.py` (real PG 17: migration objects, DB guards, concurrent claim, retry due-gating, lease reclaim + stale fence + atomic finalize, receiver durability/duplicate, idempotent finalize, mismatch quarantine) | **8 passed** (one-off container on the compose network; host run without DB reachability: 8 skipped gracefully). Test rows verified cleaned up (0 leftovers) |
| Config + reliability + password-reset (TestClient incl. lifespan/worker) | 38 passed |

Mock tests and real-PostgreSQL tests are kept separate; concurrency safety
is proven only by the PostgreSQL suite (separate connections, `asyncio.gather`
claims), not by mocks.

## 12. Regression Results

Full backend suite on the host: **334 passed, 18 failed, 97 errors,
15 skipped**. Every failure/error is environmental and outside the payment
area: the 18 failures are external-service integration tests
(`test_cod_otp` real Redis; `test_rbac_security`/`test_seed`/
`test_super_admin` reaching Supabase over httpx), and the 97 errors are
DB-fixture socket failures because compose service hostnames
(`DATABASE_URL` host `db`) are unresolvable from the host process. No
payment, config, router, or lifespan test regressed (see §11). This report
does **not** claim a green full suite.

Ruff on the new/changed payment files: clean for new code
(`worker.py`, both new test files pass); remaining findings in touched
legacy files are pre-existing repo-wide patterns (e.g. FastAPI `Depends`
defaults).

## 13. Remaining External Blockers

1. **AmarPay IPN signature specification** (header/algorithm/secret format)
   — needs official docs or written AmarPay confirmation. Blocks
   production security approval only; all development above is complete
   without it.
2. Sandbox confirmation that AmarPay's search API echoes `mer_txnid`
   (adapter handles its absence; identity then rests on request ID +
   `pg_txnid` consistency) and that browser returns echo `opt_b`
   (redirect fallback exists). Requires real sandbox credentials/transaction.
3. Production application of migration 020 + deployment (release-time;
   deliberately not performed here).

## 14. Rollback Strategy

Roll back application code first (new code references new columns), then
optionally execute the commented rollback block at the bottom of migration
020: drops the guard trigger/function, the new indexes, the status CHECK,
and the added columns — nothing pre-existing is restored away, but the new
identity values are discarded by a column rollback (export first if
needed). Forward migration is additive and idempotent; re-applying it after
a rollback is safe. Worker leases in flight at rollback are harmless:
events remain rows with an old status that the previous code ignores.

## 15. Deployment Requirements

1. Snapshot/backup the target database.
2. Apply migration 020 **before** deploying new backend code (old code
   tolerates the migration; new code requires it).
3. Deploy backend; confirm `PAYMENT_WORKER_*` values (lease 120s default)
   and set `FRONTEND_BASE_URL` in production.
4. Ensure the backend DB user bypasses RLS for
   `payment_webhook_events` (service-role/postgres connection, as before).
5. Point AmarPay IPN at `/api/v1/payments/ipn` and browser returns at the
   callback URLs on the public base URL; smoke-test in sandbox first.
6. Watch `payment_webhook_events` for `permanent_failed` (quarantine) after
   go-live; none should be auto-replayed without investigation.

## 16. Production Readiness Verdict

- Development (Phases 1–9): **COMPLETE**
- AmarPay IPN signature security: **BLOCKED** (external specification)
- Production deployment: **NOT VERIFIED** (local dev database only, by design)

**Final verdict: DEVELOPMENT COMPLETE — PRODUCTION SECURITY BLOCKED**

Proposed SSOT follow-up (owner approval required, not applied here): record
the identity split in `05_DATABASE`, receiver/worker contracts in
`06_API_DOCUMENTATION`, and the signature blocker in
`08_SECURITY_AND_PRIVACY` of `AURA_BELL_PROJECT_BLUEPRINT/`. Operational
detail lives in `docs/architecture/PAYMENT_ASYNC_WEBHOOK_ARCHITECTURE.md`;
live progress state in `AURABELL_IMPLEMENTATION_PROGRESS.md`.
