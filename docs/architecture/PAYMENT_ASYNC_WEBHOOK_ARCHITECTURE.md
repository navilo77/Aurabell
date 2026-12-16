# Payment Integrity & Asynchronous Webhook Architecture

Status: implemented (2026-12-13, migration `020_payment_integrity`).
Supersedes the synchronous callback portion of
`payment-provider-abstraction.md` (the provider `PaymentProvider` contract
there is unchanged). Owner/SSOT note: the corresponding blueprint sections
(`AURA_BELL_PROJECT_BLUEPRINT/05_DATABASE`, `06_API_DOCUMENTATION`,
`08_SECURITY_AND_PRIVACY`) have **not** been edited by this change — see
"Blueprint amendment proposal" at the end.

## Flow

```
Checkout
  → PaymentService.initiate_payment        (merchant_tran_id generated, stored)
  → AmarPay initiation (tran_id = merchant_tran_id)
  → AmarPay redirects browser to success/fail/cancel URL
       browser return: event recorded durably, then 303 redirect to
       {FRONTEND_BASE_URL}/payment/processing/{payment_id}
       (frontend polls GET /payments/{id})
  → AmarPay IPN (server-to-server) → POST /payments/ipn
       event recorded + committed → HTTP 200 (5xx on storage failure)
  → Background worker (in-process asyncio task, lifespan-managed)
       claim (lease) → AmarPay search API verify (outside DB txn)
       → atomic finalize: event + payment + order in ONE transaction
```

The receiver never calls the gateway. The browser result is advisory only;
only the worker's server-side verification can mark a payment paid.

## Payment identity (migration 020)

| Field | Meaning | Source |
|---|---|---|
| `payments.merchant_tran_id` | Aurabell-generated, immutable, ≤32 chars (`AB-<22 hex>`, 88-bit entropy) | sent to AmarPay as `tran_id`; used as search-API `request_id` |
| `payments.provider_txn_id` | Gateway transaction ID | AmarPay `pg_txnid` (initiation response when present, else verification) |
| `payments.provider_reference` | **Deprecated mirror** of `merchant_tran_id` for backward compatibility | never written with a gateway ID again |

Rules:

- The two IDs are stored and verified independently; neither ever overwrites
  the other (initiation stores `pg_txnid` only into `provider_txn_id`, and
  only when still NULL).
- `merchant_tran_id` ≤ 32 chars by construction + DB `VARCHAR(32)` +
  `UNIQUE` partial index (duplicates impossible).
- `(provider, provider_txn_id)` partial unique index.
- DB trigger `trg_guard_payment_integrity`: both IDs immutable once set;
  `paid` cannot downgrade to `pending`/`authorized`/`failed`; `refunded`
  is terminal.
- Missing `pg_txnid` at initiation is normal: tracking continues via the
  merchant ID.
- Legacy rows: the migration backfills `merchant_tran_id` **only** where
  `provider_reference LIKE 'AB-%'` (provably Aurabell-generated). Other
  legacy values (possibly an old `pg_txnid` that overwrote the merchant ID)
  stay in `provider_reference`; lookups fall back to it only while
  `merchant_tran_id IS NULL`. No historical ID is ever guessed.

## Verification & validation (Phase 2)

A gateway result finalizes a payment only if **all** hold
(`PaymentService._validate_verified`):

1. `success` is true (transport/HTTP failure → reject, retryable).
2. No status contradiction: AmarPay `status_code` and `pay_status`, when
   both present, must agree on paid-ness. Contradiction → reject
   (`STATUS_CONTRADICTION`, permanent/quarantine). Previously either signal
   alone could mark paid.
3. Amount present (NULL → `AMOUNT_MISSING` reject) and exactly equal as
   `Decimal` (`AMOUNT_MISMATCH` → reject).
4. Currency present (`CURRENCY_MISSING`) and equal, case-insensitive
   (`CURRENCY_MISMATCH` → reject).
5. Identity: gateway-echoed `mer_txnid` (when returned) must equal the
   stored merchant ID; a stored `provider_txn_id` must never change
   (`TRANSACTION_MISMATCH` → reject).
6. Status explicitly normalized to `paid` or `failed`. Unknown/incomplete
   (`pending`, missing, unrecognized) → `VERIFICATION_INCOMPLETE`, no
   finalization (worker retries).

Callback payloads are untrusted input — only used to locate the payment;
amount/currency/status from the callback never finalize anything.

State guards (service + DB trigger): `paid`/`refunded`/`partially_refunded`
are never rewritten by a later verification; the effective status stays
`paid`. Orders confirm (`order_status: pending → confirmed`) only on
verified paid.

## Event receiver contracts

| Endpoint | Behaviour |
|---|---|
| `POST /payments/ipn` | Parse (JSON or form), derive `merchant_tran_id` (`mer_txnid`/`tran_id`) and `provider_txn_id` (`pg_txnid`) separately, insert event `processing_status='received'` with `ON CONFLICT (provider, provider_event_id) DO NOTHING`, **commit**, then HTTP 200. Duplicate → 200 `{"status":"duplicate"}`. Storage failure → rollback + 503 (provider retries). Event ID is `pg_txnid:mer_txnid` when both present. |
| `POST /payments/callback/success|fail|cancel` | Same durable recording, then `303` redirect to `{FRONTEND_BASE_URL}/payment/processing/{payment_id}` (`opt_b` payment UUID when echoed; otherwise frontend root with `?payment_event=received`). The redirect target polls `GET /payments/{id}` — browser outcome is never final. |
| `POST /payments/{id}/verify` | Manual synchronous path (authenticated): verifies by stored merchant ID using the same validation + row-locked finalization; no event lease. Used by the frontend processing page as a manual refresh. |

## Worker (Phases 5–6)

`app/modules/payments/worker.py`, started/stopped in the FastAPI lifespan
(`PAYMENT_WORKER_ENABLED`). One in-process asyncio task; multiple app
replicas are safe because claiming is atomic in SQL.

- **Claim**: single `UPDATE ... WHERE id = (SELECT ... FOR UPDATE SKIP
  LOCKED LIMIT 1)` over due `received`/`retryable_failed`/legacy-`failed`
  rows or `processing` rows with expired leases, ordered by
  `COALESCE(next_retry_at, received_at)`. Stamps `lease_token` (UUID),
  `lease_expires_at`, `attempt_count + 1`, `last_attempt_at`; short
  transaction, committed immediately.
- **Verify**: AmarPay search API called with **no** DB transaction open.
  A heartbeat task renews the lease every `HEARTBEAT` seconds (≤ lease/3).
- **Finalize**: `PaymentService.finalize_claimed_event` re-checks
  `lease_token` + `lease_expires_at > NOW()` under row lock, locks the
  payment row, re-validates, then updates payment + order + event
  (`processed`, lease cleared) and commits **once**. Any failure rolls
  back all three. Stale workers get `LEASE_LOST` and change nothing.
- **Retry**: transient failures (`GATEWAY_ERROR`,
  `VERIFICATION_INCOMPLETE`, unexpected) → `retryable_failed` with
  `next_retry_at = now + min(cap, base × 2^(attempt−1))`. After
  `MAX_ATTEMPTS` (5) claims → `permanent_failed`.
- **Quarantine**: validation failures retrying cannot fix
  (`AMOUNT_*`, `CURRENCY_*`, `TRANSACTION_MISMATCH`,
  `STATUS_CONTRADICTION`, `PAYMENT_NOT_FOUND`, `INVALID_CALLBACK`) →
  `permanent_failed` immediately, for manual review. The payment row is
  left untouched (`pending`).
- **Crash safety**: a dead worker's events are reclaimed after lease
  expiry. Graceful shutdown stops claiming; an in-flight event either
  finishes or its lease expires for another worker. The loop catches all
  exceptions per iteration — DB outages never crash the API.
- **Legacy `failed`**: pre-020 rows keep their meaning; the worker treats
  them as claimable with the same attempt bound (documented behaviour,
  nothing rewritten).

Status lifecycle: `received → processing → processed | retryable_failed →
processing … | permanent_failed`. (Legacy `failed` remains a valid,
claimable value.)

## Atomic finalization sequence

1. `SELECT … FOR UPDATE` event where `id AND lease_token AND lease_expires_at > NOW()` — else `LEASE_LOST`, rollback.
2. `SELECT … FOR UPDATE` payment by `merchant_tran_id` (legacy fallback).
3. Validate verified amount/currency/identity/status.
4. Terminal payment → only mark event `processed`.
5. Paid: `UPDATE payments … status paid, paid_at, provider_txn_id COALESCE` (from `pending|authorized|failed`) + `UPDATE orders … order_status='confirmed' WHERE order_status='pending'`. Failed: payment → `failed` only from `pending|authorized`.
6. Mark event `processed`, clear lease. Single commit.

## Configuration

See `backend/.env.example`: `PAYMENT_WORKER_ENABLED` (default `true`),
`PAYMENT_WORKER_POLL_INTERVAL_SECONDS` (2.0), `PAYMENT_WORKER_LEASE_SECONDS`
(120 — must exceed AmarPay 30s HTTP timeout + processing budget),
`PAYMENT_WORKER_HEARTBEAT_SECONDS` (30, clamped to lease/3),
`PAYMENT_WORKER_MAX_ATTEMPTS` (5), `PAYMENT_WORKER_RETRY_BASE_SECONDS` (5),
`PAYMENT_WORKER_RETRY_MAX_SECONDS` (300), `FRONTEND_BASE_URL`
(empty → first CORS origin).

## Deployment order

1. **Backup/snapshot** the database (production changes are out of scope of
   the local work that produced this; apply per your release process).
2. Apply `20261213000001_020_payment_integrity.sql` (additive, idempotent,
   existing data preserved). Old code tolerates the new columns;
   **new code requires them** — migrate before deploying new code.
3. Deploy backend. The worker starts with the app; ensure its DB user can
   read/write `payment_webhook_events` — that table has RLS enabled with no
   policies, so (as with the previous receiver) the backend connection must
   bypass RLS (service-role/postgres). No policy changes are made here.
4. Set `FRONTEND_BASE_URL` in production; verify IPN URL points at
   `/api/v1/payments/ipn` (or a callback URL) and browser returns at the
   callback URLs.

## Rollback

Roll back application code **first** (new code references new columns),
then optionally run the commented rollback block at the bottom of the
migration file (drops only objects added by 020; no existing data columns
are touched by the forward migration, and rollback discards the new
identity values — export them first if needed).

## Testing

- Unit (mocks/fakes): `tests/test_payment_integrity_unit.py` plus the
  existing payment suites — identity, validation matrix, receiver
  contracts, fencing, backoff/quarantine logic.
- Real PostgreSQL: `tests/test_payment_integration_pg.py` (marked
  `integration`; skips with a reason when no DB is reachable from the test
  process). Where the DB is only reachable on the compose network, run it
  in a one-off container on that network (see the module docstring for the
  exact `docker run` pattern). It seeds its own orders/payments against an
  existing seeded profile and deletes them afterwards.
- Note: results recorded in `AURABELL_PAYMENT_INTEGRITY_FINAL_REPORT.md`.

## Security

**BLOCKED — AmarPay IPN signature protocol is unverified.** No signature
scheme has been implemented or invented: header name, HMAC algorithm and
secret format all require AmarPay's official documentation or written
confirmation. Until then, IPN authenticity rests on (a) events being
untrusted input that can only *trigger* a server-side gateway search-API
verification — a forged callback cannot create a paid payment without the
gateway confirming amount/currency/IDs for our merchant transaction — and
(b) store credentials never leaving the server. Treat
**production security approval as blocked** on the signature specification;
everything else above is independent of it.

## Known limitations (honest)

- AmarPay search-API responses are assumed to possibly echo `mer_txnid`;
  if absent, identity validation relies on the request merchant ID +
  returned `pg_txnid` consistency. Confirm against a sandbox transaction.
- Browser-return `payment_id` for the redirect relies on AmarPay echoing
  `opt_b`; without it the user lands on the frontend root (polling API is
  unaffected; IPN remains authoritative).
- Legacy rows whose `provider_reference` was overwritten by `pg_txnid`
  before this change have no recoverable merchant ID; they stay
  `pending`/historical and are matched only via the legacy fallback.
- Worker is in-process per app instance (no separate worker deployment);
  scale via replicas + SKIP LOCKED claiming.

## Blueprint amendment proposal (not applied)

For owner approval, the SSOT blueprint should eventually record: the
`merchant_tran_id`/`provider_txn_id` split in `05_DATABASE`, the receiver
vs browser-redirect contracts and worker lifecycle in
`06_API_DOCUMENTATION`, and the signature-protocol blocker in
`08_SECURITY_AND_PRIVACY`. This change intentionally does not edit
`AURA_BELL_PROJECT_BLUEPRINT/` (SSOT edits require owner approval per
`AURABELL_AGENT_ROLE.md`).
