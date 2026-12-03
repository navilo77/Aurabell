# Payment Provider Abstraction (Provider-Independent Foundation)

Status: implemented (2026-11-30). Owner Decision D6 (provider-independent).

## Architecture

```
Checkout / Order
  → PaymentService           (app/modules/payments/service.py — provider-agnostic)
    → PaymentProvider (ABC)  (app/modules/payments/base.py — the contract)
      → PaymentProviderFactory (app/modules/payments/factory.py — config selector)
        → AmarPayGateway      (app/modules/payments/adapter.py — implemented)
        → bKash / SSLCommerz  (placeholders — ProviderNotImplementedError)
```

`PaymentService` never references a concrete provider and never hardcodes
`provider='amarpay'`; the active provider and its `provider` label come from
config / the adapter's `name`.

## Contract (base.py)

- `PaymentProvider` (ABC): `initiate_payment(request)`, `verify_transaction(ref)`,
  `parse_callback(payload)`, `normalize_status(...)`.
- Provider-agnostic dataclasses: `PaymentInitRequest`, `PaymentInitResult`,
  `PaymentVerifyResult`, `NormalizedCallback`.
- Application payment states only: `pending, authorized, paid, failed,
  partially_refunded, refunded`. Provider-specific status names never reach
  order/business logic.

## Configuration (environment only — never commit secrets)

- `PAYMENT_PROVIDER` = `amarpay` | `bkash` | `sslcommerz`
- `PAYMENT_SANDBOX` = sandbox/production mode
- Per-provider credentials: `AMARPAY_*`, `BKASH_*`, `SSLCOMMERZ_*` (see
  `backend/.env.example` for safe placeholders).
- Production startup validates the active provider's credentials
  (`Settings.validate_production_config`).

## Safety

- Callbacks are provider-normalized, recorded once in `payment_webhook_events`
  (`UNIQUE(provider, provider_event_id)`); duplicates are acknowledged without
  reprocessing.
- Server-side re-verification on every callback.
- Amount mismatch, transaction/reference mismatch, and invalid verification are
  rejected; a `paid` payment is never reverted.
- Unsupported provider → `UnsupportedProviderError`; missing credentials →
  `ProviderNotConfiguredError` (HTTP 503); placeholder provider →
  `ProviderNotImplementedError` (HTTP 501).

## Database

No schema change required. `payments` already stores `provider`,
`provider_reference`, `payment_method`, `amount`, `currency_code`, `status`;
`payment_transactions.response_data` (JSONB) and `payment_webhook_events`
(provider, provider_event_id, payload JSONB) are already provider-independent.

## READY NOW (implemented & testable without credentials)

- Provider-independent `PaymentService` + interface + factory.
- AmarPay adapter behind the interface (unit-tested with fakes).
- Config-driven provider selection; clear failure for unsupported/unconfigured.
- Status normalization, callback idempotency, amount/order/transaction mismatch
  protection, success/failure transitions.
- Existing COD flow and order/payment behavior unchanged (full suite green).

## BLOCKED BY CREDENTIALS (needs a real gateway account)

- Any real AmarPay transaction (sandbox/live) — requires real `AMARPAY_STORE_ID`
  / `AMARPAY_SIGNATURE_KEY`.
- End-to-end redirect + real callback/IPN from the provider.

## FUTURE (requires actual provider integration)

- bKash adapter (replace placeholder) + credentials.
- SSLCommerz adapter (replace placeholder) + credentials.
- Refund/reconciliation flows per provider.