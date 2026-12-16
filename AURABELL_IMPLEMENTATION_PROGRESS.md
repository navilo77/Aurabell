# AURABELL IMPLEMENTATION PROGRESS — Payment Integrity + Async Webhook

PROJECT: Aurabell
BRANCH: auth-remediation-cookie
STARTED: 2026-12-13

## Phase Status

- PHASE 1 (Payment Identity Fix): COMPLETE (unit-verified; PG integration in Phase 8)
- PHASE 2 (Amount & Currency Validation): COMPLETE (unit-verified; PG integration in Phase 8)
- PHASE 3 (Async Webhook DB Migration): COMPLETE (applied + idempotency verified on local PG 17)
- PHASE 4 (Event Receiver): COMPLETE (code; tests in Phase 8)
- PHASE 5 (Background Worker): COMPLETE (code; tests in Phase 8)
- PHASE 6 (Lease, Retry & Fencing): COMPLETE (code; tests in Phase 8)
- PHASE 7 (Atomic Finalization): COMPLETE (code; tests in Phase 8)
- PHASE 8 (Concurrency & Failure Testing): COMPLETE
- PHASE 9 (Documentation): COMPLETE

## Investigation Findings (verified from code + local DB schema)

1. `payments.provider_reference` একই column-এ প্রথমে Aurabell merchant `tran_id`
   (`AB-{order8}-{timestamp}`) store হয়, তারপর AmarPay initiation response-এর
   `pg_txnid` দিয়ে overwrite হয়। Merchant ID হারিয়ে যায়।
   (backend/app/modules/payments/service.py initiate_payment)
2. `parse_callback` (adapter.py) `pg_txnid or mer_txnid` এক ক্ষেত্রে মিশিয়ে দেয়।
3. `verify_payment`: amount শুধু থাকলেই check করে (NULL হলে pass), currency check নেই,
   status_code/pay_status contradiction check নেই (OR logic-এ paid হয়ে যায়)।
4. AmarPay search API-তে `request_id` হিসেবে merchant ID পাঠানো দরকার; বর্তমানে
   overwrite-এর পর `provider_reference` (= pg_txnid) পাঠানো হয়।
5. `handle_callback` একই request-এ gateway verification করে (async নয়);
   event insert PG `processing` status দিয়ে, lease/retry নেই।
6. Pre-existing defect: real `orders` schema-তে `grand_total` + `order_status`,
   কিন্তু payment service `total_amount` + `status` ব্যবহার করে (mock test-এ ধরা পড়ে না)।
   এই কাজে `grand_total AS total_amount`, `order_status AS status` alias দিয়ে ঠিক করা হবে।
7. Frontend: processing page `GET /payments/{id}` polling ব্যবহার করে — API বিদ্যমান।

## Baseline

- Payment tests (pre-change): 39 passed, 1 skipped
  (test_payments_provider, test_payments_initiate, test_payment_verification, test_be07_payment)
- Local DB (aura-bell-db, Postgres 17): payments=0 rows, webhook_events=0 rows

## External Blockers

- AmarPay IPN signature protocol: official spec/confirmation এখনো নেই।
  Signature verification implement করা হবে না (fake implementation নিষিদ্ধ)।
  Production security approval এই কারণে BLOCKED থাকবে।

## Completed Tasks

- Codebase + schema investigation (MCP graph + direct file/DB schema read)
- Baseline payment tests green
- Phase 1: merchant/gateway identity separation (code + DB columns/unique/trigger)
- Phase 2: strict amount/currency/identity/status validation, contradiction detection, paid-downgrade guard (service + DB trigger)
- Phase 3: migration 020 written, applied twice (idempotent) on local PostgreSQL 17
- Phase 4: durable receiver (200-after-commit, 503 on storage failure), browser 303 redirect contract, verify by merchant ID
- Phase 5: background worker (poll/claim/verify-outside-txn), lifespan start/stop
- Phase 6: lease token fencing, heartbeat, exponential backoff, max 5 attempts, permanent quarantine
- Phase 7: atomic event+payment+order finalization with lease re-check and row locks
- Phase 8: 36 new unit tests, 8 real-PostgreSQL integration tests, existing suites updated & green, full-suite regression categorized
- Phase 9: PAYMENT_ASYNC_WEBHOOK_ARCHITECTURE.md, abstraction doc updated, .env.example updated, final report written

## Incomplete Tasks

- কোনো development task বাকি নেই।
- External (এই কাজের বাইরে): AmarPay IPN signature specification সংগ্রহ;
  sandbox-এ আসল transaction দিয়ে `mer_txnid` echo/`opt_b` যাচাই;
  production-এ migration 020 apply + deployment (release process)।

## Files Created

- backend/app/modules/payments/worker.py
- backend/supabase/migrations/20261213000001_020_payment_integrity.sql
- backend/tests/test_payment_integrity_unit.py (36 tests)
- backend/tests/test_payment_integration_pg.py (8 tests, gated by DB reachability)
- docs/architecture/PAYMENT_ASYNC_WEBHOOK_ARCHITECTURE.md
- AURABELL_PAYMENT_INTEGRITY_FINAL_REPORT.md
- AURABELL_IMPLEMENTATION_PROGRESS.md (এই ফাইল)

## Files Modified

- backend/app/modules/payments/base.py — merchant/provider_txn fields, alias sync, contradiction flags
- backend/app/modules/payments/adapter.py — tran_id from merchant ID, pg/mer separation, status contradiction detection
- backend/app/modules/payments/service.py — identity-safe initiate, strict validation, receiver-only callback, atomic finalize_claimed_event with lease fencing
- backend/app/modules/payments/router.py — durable /ipn 200-after-commit, browser 303 redirect to frontend processing page, verify by merchant ID, form+JSON payload parsing
- backend/app/modules/payments/worker.py — NEW: polling worker, atomic SKIP LOCKED claim, heartbeat, exponential backoff (max 5), permanent quarantine, graceful stop
- backend/app/modules/payments/schema.py — merchant_tran_id/provider_txn_id in read + initiate responses
- backend/app/core/config.py — PAYMENT_WORKER_* + FRONTEND_BASE_URL settings
- backend/app/main.py — worker lifecycle in lifespan (isolated, graceful stop with timeout)
- backend/supabase/migrations/20261213000001_020_payment_integrity.sql — NEW migration (applied locally)
- backend/tests/test_payments_provider.py, tests/test_payment_verification.py — updated to new strict contract (currency required, paid never downgraded, receiver does not verify inline)

## Tests Passed / Failed

- Passed: baseline + updated payment suites 39 passed, 1 skipped (pre-change baseline একই সংখ্যা)
- Passed: নতুন unit suite 36 passed (মোট payment unit run: 75 passed, 1 skipped)
- Passed: PostgreSQL integration 8 passed (local PG 17, one-off container; host-এ DB unreachable বলে 8 skipped gracefully)
- Passed: config + be08 reliability + password-reset 38 passed
- Full backend suite (host): 334 passed, 18 failed, 97 errors, 15 skipped —
  সব failure/error external-service (Redis/Supabase httpx) ও DB-fixture socket;
  payment area-তে কোনো regression নেই। বিস্তারিত final report §12।
- Migration 020 applied twice on local DB (idempotent) — OK; test rows cleanup verified (0 leftover)

## Remaining Risks

- AmarPay IPN signature protocol unverified — production security approval BLOCKED (external)।
- AmarPay search response-এ `mer_txnid` echo থাকার নিশ্চয়তা নেই — adapter অনুপস্থিতি সামলায়; sandbox যাচাই বাকি।
- Browser redirect-এর `payment_id` নির্ভর করে AmarPay `opt_b` echo করার উপর; fallback আছে।
- Worker DB user-কে `payment_webhook_events` (RLS enabled, no policy) bypass করতে হবে
  (service-role/postgres connection) — deployment note-এ লেখা আছে।
- Legacy rows: আগের overwrite হওয়া merchant ID পুনরুদ্ধারযোগ্য নয়; fallback lookup + historical preservation বজায় আছে।

## Last Successful Checkpoint

সব Phase 1–9 COMPLETE (unit + real PostgreSQL integration সহ); final report তৈরি।
Verdict: DEVELOPMENT COMPLETE — PRODUCTION SECURITY BLOCKED।

## Exact Next Action

Owner review → sandbox-এ আসল AmarPay transaction দিয়ে end-to-end যাচাই →
AmarPay-এর কাছ থেকে IPN signature spec নেওয়া → production-এ backup নিয়ে
migration 020 apply করে deploy (final report §15)। কোনো commit/push করা হয়নি (নির্দেশ ছিল না)।

## Production Readiness Audit (2026-12-15, READ-ONLY)

- Task 1 (AmarPay signature): official AmarPay ReadMe docs পড়া হয়েছে।
  IPN page-এ "signed" দাবি আছে, কিন্তু sample payload-এ signature field নেই;
  কোথাও header/algorithm/signed-data/encoding/verification example/replay
  specification নেই। Classification: EXTERNAL BLOCKER + NOT VERIFIED (live behavior)।
  আমাদের code সঠিকভাবে কোনো protocol guess করেনি; payload trust করে না —
  finalization শুধু authenticated Search API থেকে strict validation-সহ।
- Task 2 (code audit): 33টি finding file:line evidence-সহ report-এ।
  Identity/validation/receiver/worker/lease/fencing/atomic finalize সব CONFIRMED।
  নতুন gap: `/health/ready` worker/migration check করে না; repo-তে backup
  tooling নেই; `get_payment`-এ pre-existing minor super-admin edge (SUSPECTED)।
- Task 3 (staging): entry criteria + failure recovery runbook + rollback
  পদ্ধতি report §4-এ। সবই operator action; কোনো code change প্রয়োজন নেই।
- Task 4+5: `AURABELL_PRODUCTION_READINESS_REPORT.md` তৈরি।
  **Verdict: PRODUCTION SECURITY BLOCKED** (কারণ: signature spec অনুপস্থিত,
  sandbox e2e + production migration/backup NOT VERIFIED)।
  Audit-এ পুনরায় unit tests: 75 passed, 1 skipped। কোনো code/config/DB
  পরিবর্তন, commit বা push করা হয়নি।

## Exact Next Action (updated)

Owner review → staging entry criteria পূরণ (report §4) → sandbox আসল
transaction দিয়ে end-to-end + IPN capture → AmarPay support-এর কাছ থেকে
written signature spec → production gate (§5) পুনর্মূল্যায়ন।
