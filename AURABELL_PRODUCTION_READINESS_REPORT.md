# AURABELL PRODUCTION READINESS REPORT — Payment Identity & Async Webhook Audit

তারিখ: 2026-12-15
ব্রাঞ্চ: `auth-remediation-cookie` (HEAD `ddd576a`)
মোড: **READ-ONLY audit** — এই পর্যায়ে কোনো code, configuration, database,
migration, commit, push বা merge পরিবর্তন করা হয়নি। `git status` যাচাই করা
হয়েছে: working tree-তে শুধু আগের Phase 1–9 implementation-এর পরিবর্তন আছে।

---

## চূড়ান্ত Verdict

# PRODUCTION SECURITY BLOCKED

এক লাইনে কারণ: AmarPay IPN signature-এর official যাচাইযোগ্য specification পাওয়া
যায়নি (external blocker), sandbox end-to-end যাচাই হয়নি, এবং production
database-এ migration 020 apply ও backup/rollback-এর কোনো প্রমাণ নেই।

**গুরুত্বপূর্ণ পার্থক্য:** আমাদের code-এর payment integrity নিজে শক্তিশালী ও
পরীক্ষিত (এই audit-এ আবার চালিয়ে `75 passed, 1 skipped`; real PostgreSQL
integration `8 passed`)। Blocker code-এর ভুল নয় — external verification এবং
deployment evidence-এর অনুপস্থিতি। Staging-এ operator entry criteria পূরণ করে
এগিয়ে যাওয়া যায় (§4); production-এ যাওয়া যাবে না যতক্ষণ §5-এর gate গুলো
পূরণ না হয়।

---

## 1. AmarPay IPN Signature Investigation (Task 1)

Official AmarPay ReadMe documentation (`aamarpay.readme.io`) ও developer docs
সরাসরি পড়া হয়েছে।

| # | Official source | যা পাওয়া গেছে | যা পাওয়া যায়নি |
|---|---|---|---|
| 1 | IPN reference page | "Each notification message delivered to your webhook listener is signed by aamarPay" — signing আছে বলে দাবি। Listener URL merchant-কে onboarding-এর সময় AmarPay technical support-কে দিতে হয়। IPN শুধু সফল transaction-এর জন্য পাঠানো হয়। Sample payload-এ `pg_txnid`, `mer_txnid`, `store_id`, `amount`, `pay_status="Successful"`, `status_code="2"`, `currency`, `opt_a`–`opt_d` ইত্যাদি আছে। | **Sample payload-এ কোনো signature field নেই।** Header-এর নাম, algorithm, signed data-এর গঠন, encoding — কিছুই লেখা নেই। Verification example নেই। Replay protection-এর কোনো উল্লেখ নেই। |
| 2 | Search Transaction page | `request_id` = merchant transaction ID (আমাদের Phase 1 fix-এর official সমর্থন)। Sample response-এ `mer_txnid` echo, `status_code`, `amount` আছে। Sandbox/live base URL ও credential ধারণা নথিভুক্ত। | IPN signature-এর কোনো specification নেই। |
| 3 | Security and Compliance page | PCI DSS + Bangladesh Bank PSO licence-এর দাবি। | Signature/IPN verification-এর কোনো প্রযুক্তিগত বিবরণ নেই। |
| 4 | Sample Code page | Official SDK repository-গুলোর link (Laravel, Python, Node ইত্যাদি)। | কোনো page-এই verification code/example নেই। |

### আমাদের কোডের অবস্থা

- `signature_key` শুধু credential হিসেবে initiation (`adapter.py:63`) ও
  Search API (`adapter.py:117`) request-এ পাঠানো হয় — official AmarPay
  protocol অনুযায়ী। **IPN signature verification কোথাও implement করা হয়নি
  এবং ইচ্ছাকৃতভাবে guess-ও করা হয়নি** (নিয়ম অনুযায়ী fake protocol নিষিদ্ধ)।
- Receiver payload-কে বিশ্বাস করে না: event শুধু durable ভাবে queue হয়
  (`service.py:545-620`)। Finalization হয় একমাত্র authenticated Search API
  response থেকে (`worker.py:273` → `service.py:218-283`), কঠোর
  amount/currency/ID/status যাচাইয়ের পর।

### Classification

- **EXTERNAL BLOCKER** — AmarPay-এর কাছ থেকে written signature specification
  (location/header বা field, algorithm, signed data, encoding, official
  verification example, replay behavior) নেওয়া ছাড়া IPN authenticity দাবি
  করা যাবে না।
- **NOT VERIFIED** — আসল sandbox IPN-এ signature আসলে কোথায় থাকে, আদৌ
  merchant-পর্যায়ে পাঠানো হয় কিনা।

### Threat model অনুযায়ী প্রভাব (সত্যভিত্তিক মূল্যায়ন)

- **জাল IPN পাঠালে:** well-formed payload queue হবে, কিন্তু worker Search
  API-তে যাচাই করে ব্যর্থ হবে → retry → quarantine। Payment `paid` হবে না।
- **আসল সফল IPN replay করলে:** composite event ID
  (`pg_txnid:mer_txnid`, `service.py:570-573`) + `ON CONFLICT DO NOTHING`
  (`service.py:589`) দিয়ে duplicate চিহ্নিত হয়; আবার process হলেও
  finalization idempotent এবং paid কখনো downgrade হয় না
  (`service.py:316-319`)।
- **Amount tamper করলে:** `AMOUNT_MISMATCH` → permanent quarantine
  (`service.py:251-252`, `worker.py:296`)।
- **অবশিষ্ট ঝুঁকি:** জাল event দিয়ে DB bloat/flooding সম্ভব (receiver-এ
  rate-limit নেই — staging/production proxy স্তরে mitigate করতে হবে), এবং
  raw payload-তে customer PII থাকে (`service.py:595`) — retention ও access
  control operator-এর দায়িত্ব।

সিদ্ধান্ত: **architecture-এর defense-in-depth integrity রক্ষা করে, কিন্তু
provider-এর নিজের authentication channel যাচাই করা যায়নি বলে production
security sign-off দেওয়া যাচ্ছে না।**

---

## 2. Code Audit — Finding Table (Task 2)

Classification শুধু: `CONFIRMED` / `SUSPECTED` / `NOT VERIFIED` /
`EXTERNAL BLOCKER` / `FALSE POSITIVE`।

| # | এলাকা | Classification | প্রমাণ (file:line) |
|---|---|---|---|
| 1 | Merchant/provider ID separation | CONFIRMED | `service.py:86-94` generation (25 char, ≤32), `:431-441` insert দুটো column-এ, `:484-493` gateway ID আলাদা column-এ `WHERE provider_txn_id IS NULL`; `adapter.py:72,97-99,137-138,157-166`; `migration:35-39` columns |
| 2 | Amount validation (exact Decimal) | CONFIRMED | `service.py:245-252` — missing/blank/invalid/mismatch সব reject |
| 3 | Currency validation | CONFIRMED | `service.py:255-259` — missing হলে reject, mismatch হলে reject |
| 4 | ID matching (merchant + gateway) | CONFIRMED | `service.py:263-272` — echo করা merchant ID ও stored gateway ID দুটোই মিলতে হবে |
| 5 | Status contradiction detection | CONFIRMED | `adapter.py:146-154` paid-ness disagreement; `service.py:233-242` reject; status `None` (`adapter.py:133`) |
| 6 | শুধু explicit success-ই paid | CONFIRMED | `service.py:275-283` — paid/failed ছাড়া সব `VERIFICATION_INCOMPLETE` reject |
| 7 | Paid/refunded কখনো downgrade নয় | CONFIRMED | `service.py:316-342` + DB trigger `migration:149-159` |
| 8 | Receiver durability (commit-এর পর ack) | CONFIRMED | `service.py:583-609` commit `:602`, storage failure-এ 503 `:605-609`; `router.py:112-125` 200 শুধু তারপর |
| 9 | Receiver gateway call করে না | CONFIRMED | `service.py:555-559` শুধু `parse_callback`; কোনো verify call নেই |
| 10 | Duplicate event handling | CONFIRMED | `service.py:570-573` composite ID, `:589` `ON CONFLICT DO NOTHING`, `:611-612` duplicate ack |
| 11 | Browser callback advisory only | CONFIRMED | `router.py:128-159` event record করে 303 redirect; finalization worker-এর কাজ |
| 12 | Atomic claim (SKIP LOCKED) | CONFIRMED | `worker.py:56-78` `FOR UPDATE SKIP LOCKED` + lease stamp; multi-worker নিরাপদ design |
| 13 | Lease heartbeat + fencing | CONFIRMED | `worker.py:84` renew token+expiry guard; `:179-192` heartbeat; `:275-277` lost হলে abort; `service.py:364-373` finalize-এ lease re-check `FOR UPDATE` |
| 14 | Retry/backoff/quarantine | CONFIRMED | `worker.py:91-94` exponential cap, `:204-232` 5 attempt-এর পর `permanent_failed`; permanent codes `service.py:61-72` |
| 15 | Expired lease reclaim | CONFIRMED | `worker.py:69-70` claim SQL-এ expired `processing` আবার claimable |
| 16 | Atomic finalization (event+payment+order) | CONFIRMED | `service.py:348-397` এক transaction, commit `:383`, rollback `:385`; order শুধু `pending` থেকে `confirmed` `:331` |
| 17 | Worker lifecycle ও isolation | CONFIRMED | Start `main.py:64-69` (`PAYMENT_WORKER_ENABLED` gate); shutdown `:77-90` 15s wait → cancel; loop isolation `worker.py:338-343` |
| 18 | Manual verify (merchant ID keyed) | CONFIRMED | `router.py:94-109`; gateway call DB transaction-এর বাইরে `service.py:512`, lock+validate+commit `:522-528` |
| 19 | Payment endpoint authentication | CONFIRMED | `router.py:66,84,98` `get_current_user`; ownership/store check `service.py:633-651` |
| 20 | `get_payment` super-admin edge | SUSPECTED (minor, pre-existing) | `service.py:641` — `store_manager` role নেই এমন super-admin ownership branch-এ পড়ে অন্যের payment-এ 404 পেতে পারে। Availability/correctness ইস্যু, security hole নয়। Payment-integrity scope-এর বাইরে; আলাদা অনুমোদিত কাজে ঠিক করা উচিত। |
| 21 | Secret management | CONFIRMED | Production validation `config.py:171-209` শুধু missing key-এর **নাম** ছাপায়, মান নয়; fail-closed `factory.py:48-53`; credentials শুধু settings থেকে `adapter.py:41-51` |
| 22 | `signature_key` GET URL-এ যায় | CONFIRMED (official protocol) + residual risk NOT VERIFIED | `adapter.py:114-120` — AmarPay-এর official sample-ও একই পদ্ধতি দেখায়। Proxy/access log-এ key যেতে পারে; log redaction আছে কিনা যাচাই হয়নি। |
| 23 | Production-এ sandbox URL রয়ে যাওয়ার ঝুঁকি | SUSPECTED | Default sandbox `config.py:84`; production validation (`:171-209`) live base URL enforce করে না। ভুল config হলে payment paid হবে না (fail-safe দিক), কিন্তু operator checklist-এ অবশ্যই রাখতে হবে। |
| 24 | Logging / monitoring | CONFIRMED (basic) | Event processed/failed/lease-lost log: `worker.py:187,190,287-291,297-302,305,324-342`; contradiction warning `service.py:234-237`। Metrics/alerting code repo-তে নেই — `permanent_failed` backlog manual SQL দিয়ে দেখতে হবে। |
| 25 | Health/readiness | CONFIRMED gap | `health/router.py:15-18` liveness; `:21-74` readiness শুধু DB/Redis/JWKS। **Worker বেঁচে আছে কিনা বা migration 020 আছে কিনা কোনো check নেই** — worker মরলেও `/health/ready` "ready" দেখাবে। |
| 26 | Migration 020 safety | CONFIRMED (local) | Additive + idempotent `migration:16-31,35-125`; guard trigger `:129-168`; rollback block `:170-194`। Local-এ দুবার apply সফল (Phase 3)। Production apply: **NOT VERIFIED** |
| 27 | RLS | CONFIRMED (local) / NOT VERIFIED (production role) | `payment_webhook_events`-এ RLS enabled (`20261114000000_comprehensive_rls_fix.sql:17`)। Local integration-এ একই `DATABASE_URL` দিয়ে worker/query কাজ করেছে (`8 passed`)। Supabase production-এ backend কোন role-এ connect করে (service-role/postgres bypass) — যাচাই বাকি। |
| 28 | Frontend polling | CONFIRMED | Processing page প্রতি 3s poll `page.tsx:82-106`, terminal-এ থামে; poll-এ auto-redirect নেই (`:93-95`) — server status-ই source of truth; manual verify button `:57-71` |
| 29 | Worker throughput | SUSPECTED limitation | এক process-এ sequential একটা-একটা event (`worker.py:331-337`)। বেশি volume-এ backlog বাড়তে পারে; `SKIP LOCKED` বলে একাধিক process দিয়ে scale-out সম্ভব, প্রমাণিত নয়। |
| 30 | Tests (এই audit-এ পুনরায় চালানো) | CONFIRMED | Payment unit suites: **75 passed, 1 skipped** (0.96s)। PG integration: **8 passed** (আগের session, one-off container; cleanup 0 leftover যাচাই ছিল)। Full backend suite সবুজ নয় — environmental failure (Redis/Supabase/DB host), payment area-তে regression নেই (আগের final report §12)। |
| 31 | Legacy data | CONFIRMED (by design) | Backfill শুধু `AB-%` pattern (`migration:42-45`); overwrite হওয়া পুরনো merchant ID পুনরুদ্ধারযোগ্য নয়, guess করা হয়নি; historical row অপরিবর্তিত। |
| 32 | AmarPay IPN authenticity | **EXTERNAL BLOCKER** | §1 দেখুন — official spec অনুপস্থিত; আমাদের code সঠিকভাবে verification guess করেনি। |
| 33 | Backup tooling (repo) | CONFIRMED absent | Repo-তে কোনো backup/snapshot script নেই (glob খালি)। Production backup = operator/Supabase snapshot দায়িত্ব, এখনো **NOT VERIFIED**। |

---

## 3. সত্যভাবে যা যাচাই হয়নি (NOT VERIFIED তালিকা)

1. Sandbox-এ আসল AmarPay transaction: IPN delivery-র আসল shape/headers,
   `opt_b` echo, Search response-এ `mer_txnid` echo।
2. Migration 020 staging/production DB-তে apply + rollback rehearsal।
3. Production DB connection role-এর RLS bypass আচরণ।
4. Production backup/snapshot-এর অস্তিত্ব ও restore যাচাই।
5. Proxy/access log-এ `signature_key` URL redaction।
6. Multi-process worker scale-out আচরণ।

---

## 4. Staging Entry Criteria (Task 3 — operator actions, কোনো code change লাগবে না)

Staging deploy-এর আগে নিচের গুলো পূরণ করতে হবে:

1. **Backup:** staging DB-এর snapshot নেওয়া (Supabase snapshot বা `pg_dump`) —
   repo-তে tooling নেই, operator দায়িত্ব।
2. **Migration 020 apply:** idempotent SQL চালানো; columns, indexes, trigger
   যাচাই (`\d public.payment_webhook_events` ইত্যাদি)।
3. **Environment:** sandbox credentials; `AMARPAY_BASE_URL=https://sandbox.aamarpay.com`;
   `PAYMENT_WORKER_ENABLED=true`; `FRONTEND_BASE_URL` ও `APP_BASE_URL` সঠিক মান।
4. **IPN registration (external):** AmarPay support-কে staging IPN listener URL
   দেওয়া — official process অনুযায়ী এটা onboarding ধাপ।
5. **Sandbox end-to-end:** আসল sandbox transaction দিয়ে initiate → payment →
   IPN capture (headers/body সংরক্ষণ করে signature কোথায় আছে যাচাই করা) →
   worker finalization → frontend-এ paid দেখা।
6. **Worker যাচাই:** startup log-এ "Payment worker started" (`worker.py:324-330`)
   আছে কিনা; `permanent_failed` backlog দেখার query তৈরি রাখা।
7. **DB role যাচাই:** staging-এ backend connection role RLS bypass করে কিনা
   (service-role/postgres হলে ঠিক আছে)।

### Failure recovery runbook (operator)

- **আটকে যাওয়া event:** lease expiry-র পর automatic reclaim হয়
  (`worker.py:69-70`) — কিছু করতে হবে না।
- **`permanent_failed` event:** row-এর `last_error` দেখে কারণ ঠিক করা
  (credentials, amount ইত্যাদি), তারপর operator SQL দিয়ে
  `processing_status='received', next_retry_at=NULL, lease_token=NULL`
  reset করলে worker আবার নেবে। (Audit-এ কোনো SQL চালানো হয়নি — এটা
  ভবিষ্যৎ operator পদ্ধতি।)
- **Rollback:** প্রথমে application code আগের version-এ ফেরত, তারপর
  migration-এর commented rollback block (`migration:170-194`) চালানো।
  নতুন columns additive বলে rollback-এ data loss নেই; কিন্তু code আগে
  rollback না করলে নতুন column reference করে error হবে।

---

## 5. Production Gate Checklist

Production-এর আগে **সবগুলো** পূরণ হতে হবে:

- [ ] AmarPay-এর কাছ থেকে written IPN signature specification পাওয়া, অথবা
      sandbox-captured IPN থেকে spec প্রমাণ করে আলাদা অনুমোদিত কাজে
      verification implement করা।
- [ ] Sandbox end-to-end pass-এর প্রমাণ (IPN → worker → paid, frontend polling)।
- [ ] Production backup/snapshot + migration 020 apply + rollback rehearsal।
- [ ] Worker monitoring: `permanent_failed` queue ও backlog age-এর alert।
- [ ] `/health/ready`-তে worker/migration check যোগ করা (আলাদা অনুমোদিত কাজ)
      অথবা সমতুল্য operator monitoring।
- [ ] Secret hygiene যাচাই: production log/proxy-তে live `signature_key`
      URL redaction।
- [ ] Project Owner approval (SSOT blueprint amendment proposal-এর জন্য)।

---

## 6. উপসংহার

Payment identity, validation, durable receiver, lease/retry/fencing এবং atomic
finalization — সব `CONFIRMED` ভিত্তিতে সঠিক ও পরীক্ষিত (75 unit + 8 PostgreSQL
integration passed; এই audit-এ unit suite পুনরায় চালানো হয়েছে)। কিন্তু
AmarPay IPN signature-এর official specification অনুপস্থিত থাকায়
(**EXTERNAL BLOCKER**) এবং sandbox e2e, production migration ও backup
**NOT VERIFIED** থাকায় production deployment-এর অনুমতি দেওয়া যায় না।

**চূড়ান্ত Verdict: PRODUCTION SECURITY BLOCKED**

পরবর্তী পদক্ষেপ: Owner review → staging entry criteria (§4) পূরণ →
AmarPay support-এর কাছ থেকে IPN signature spec নেওয়া → sandbox e2e প্রমাণ →
তখন production gate (§5) পুনর্মূল্যায়ন। কোনো commit/push করা হয়নি।
