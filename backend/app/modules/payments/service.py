"""Payment service (BE-07) — provider-independent.

Depends only on the :class:`~app.modules.payments.base.PaymentProvider`
interface (supplied via the factory or injected). No concrete provider is
referenced here; provider-specific status names never reach order/business
logic — adapters normalize them into application payment states.

Payment integrity rules enforced here:

- Merchant transaction ID (``merchant_tran_id``, Aurabell-generated) and
  gateway transaction ID (``provider_txn_id``, provider ``pg_txnid``) are
  stored separately and never overwrite each other.
- A payment is finalized only from a server-side verified gateway result
  whose amount (exact Decimal), currency, merchant ID and gateway ID all
  match the stored payment, with a non-contradictory explicit success/failure
  status. Anything else is rejected and leaves the payment untouched.
- A ``paid`` payment is never downgraded (also enforced by a DB trigger).
- The webhook receiver only durably records the event; verification and
  finalization happen asynchronously in the background worker, where event,
  payment and order updates commit in a single transaction guarded by the
  event lease token.
"""

from __future__ import annotations

import json
import logging
import secrets
import uuid
from decimal import Decimal, InvalidOperation

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import User
from app.core.config import settings
from app.core.exceptions import AuthError
from app.modules.payments.base import (
    STATUS_FAILED,
    STATUS_PAID,
    STATUS_PARTIALLY_REFUNDED,
    STATUS_REFUNDED,
    PaymentInitRequest,
    PaymentProvider,
    PaymentProviderError,
    PaymentVerifyResult,
    ProviderNotConfiguredError,
    ProviderNotImplementedError,
    UnsupportedProviderError,
)
from app.modules.payments.factory import create_provider

logger = logging.getLogger(__name__)

#: AmarPay limits its merchant transaction reference (``tran_id``) to 32 chars.
MERCHANT_TRAN_ID_MAX_LENGTH = 32

#: Error codes that will not succeed on retry — the worker quarantines these
#: events as ``permanent_failed`` instead of burning retry attempts.
PERMANENT_ERROR_CODES = frozenset(
    {
        "AMOUNT_MISMATCH",
        "AMOUNT_MISSING",
        "CURRENCY_MISMATCH",
        "CURRENCY_MISSING",
        "TRANSACTION_MISMATCH",
        "STATUS_CONTRADICTION",
        "PAYMENT_NOT_FOUND",
        "INVALID_CALLBACK",
    }
)


class PaymentError(AuthError):
    pass


class LeaseLostError(PaymentError):
    """The event lease is held by another worker or has expired (stale worker)."""

    def __init__(self, message: str = "Event lease lost") -> None:
        super().__init__(message=message, code="LEASE_LOST", status_code=409)


def generate_merchant_tran_id() -> str:
    """Generate a collision-resistant Aurabell merchant transaction ID.

    Format ``AB-<22 hex chars>`` (25 chars, within AmarPay's 32-character
    ``tran_id`` limit) with 88 bits of entropy from :mod:`secrets`.
    """
    tran_id = f"AB-{secrets.token_hex(11)}"
    assert len(tran_id) <= MERCHANT_TRAN_ID_MAX_LENGTH
    return tran_id


class PaymentService:
    def __init__(self, db: AsyncSession, gateway: PaymentProvider | None = None) -> None:
        self.db = db
        self.gateway = gateway

    # ─── Provider resolution ──────────────────────────────────────────────────

    def _get_provider(self) -> PaymentProvider:
        if self.gateway is not None:
            return self.gateway
        try:
            return create_provider()
        except (UnsupportedProviderError, ProviderNotConfiguredError) as exc:
            raise PaymentError(message=str(exc), code="GATEWAY_NOT_CONFIGURED", status_code=503) from exc
        except ProviderNotImplementedError as exc:
            raise PaymentError(message=str(exc), code="GATEWAY_NOT_IMPLEMENTED", status_code=501) from exc

    # ─── Access control helpers ───────────────────────────────────────────────

    def _check_store_access(self, store_id: str, user: User) -> None:
        """Verify user has access to the store (store_manager must own store; super_admin bypasses)."""
        if "super_admin" not in user.roles:
            if "store_manager" in user.roles or "store_admin" in user.roles:
                if store_id not in (user.store_ids or []):
                    raise AuthError(
                        message="Access denied to store",
                        code="PERMISSION_DENIED",
                        status_code=403,
                    )
            else:
                raise AuthError(
                    message="Insufficient permissions for store operation",
                    code="PERMISSION_DENIED",
                    status_code=403,
                )

    async def _get_order_store_ids(self, order_id: str) -> list[str]:
        """Get store IDs associated with an order via store_orders."""
        result = await self.db.execute(
            text("SELECT store_id FROM store_orders WHERE order_id = :oid"),
            {"oid": order_id},
        )
        return [str(row[0]) for row in result.fetchall()]

    async def _check_store_access_for_order(self, order_id: str, user: User) -> None:
        """Check if user has access to at least one store in the order."""
        store_ids = await self._get_order_store_ids(order_id)
        if not store_ids:
            return
        if "super_admin" not in user.roles:
            if "store_manager" in user.roles or "store_admin" in user.roles:
                user_store_ids = set(user.store_ids or [])
                if not user_store_ids.intersection(store_ids):
                    raise AuthError(
                        message="Access denied to order's stores",
                        code="PERMISSION_DENIED",
                        status_code=403,
                    )
            else:
                raise AuthError(
                    message="Insufficient permissions for order operation",
                    code="PERMISSION_DENIED",
                    status_code=403,
                )

    async def _check_payment_store_access(self, payment: dict, user: User) -> None:
        """Check if user has access to the payment via its order's stores."""
        order_id = str(payment["order_id"])
        await self._check_store_access_for_order(order_id, user)

    async def _get_order(self, order_id: str, user_id: str) -> dict:
        # Real schema: orders.grand_total / orders.order_status (aliased here).
        result = await self.db.execute(
            text(
                "SELECT id, user_id, grand_total AS total_amount, currency_code, "
                "order_status AS status FROM orders WHERE id = :oid"
            ),
            {"oid": order_id},
        )
        row = result.mappings().first()
        if not row:
            raise PaymentError(message="Order not found", code="ORDER_NOT_FOUND", status_code=404)
        if str(row["user_id"]) != str(user_id):
            raise PaymentError(message="Order not found", code="ORDER_NOT_FOUND", status_code=404)
        return dict(row)

    # ─── Identity helpers ─────────────────────────────────────────────────────

    @staticmethod
    def _payment_merchant_id(payment: dict) -> str | None:
        """Merchant transaction ID of a payment row (legacy fallback included)."""
        merchant = payment.get("merchant_tran_id") if hasattr(payment, "get") else None
        if merchant:
            return str(merchant)
        legacy = payment.get("provider_reference") if hasattr(payment, "get") else None
        return str(legacy) if legacy else None

    async def _load_payment_by_merchant(self, merchant_tran_id: str, lock: bool = False) -> dict | None:
        """Load a payment by merchant transaction ID.

        Legacy rows created before the identity split may only have the value
        mirrored in ``provider_reference``; those are matched when
        ``merchant_tran_id`` is still NULL. ``lock`` takes a row lock
        (``FOR UPDATE``) for use inside a finalization transaction.
        """
        lock_clause = " FOR UPDATE" if lock else ""
        result = await self.db.execute(
            text(
                "SELECT id, order_id, amount, currency_code, status, merchant_tran_id, "
                "provider_txn_id, provider_reference FROM payments "
                "WHERE merchant_tran_id = :mid "
                "OR (merchant_tran_id IS NULL AND provider_reference = :mid)"
                + lock_clause
            ),
            {"mid": merchant_tran_id},
        )
        row = result.mappings().first()
        return dict(row) if row else None

    # ─── Validation ───────────────────────────────────────────────────────────

    def _validate_verified(self, payment: dict, verify_result: PaymentVerifyResult) -> str:
        """Validate a gateway verification result against the stored payment.

        Returns the verified application status (``paid`` or ``failed``).
        Raises :class:`PaymentError` — without mutating anything — on any
        missing/mismatched field, contradictory gateway status, or unknown /
        incomplete status. Only an explicit verified success becomes ``paid``.
        """
        if not verify_result.success:
            raise PaymentError(
                message=verify_result.error or "Verification failed",
                code="GATEWAY_ERROR",
                status_code=502,
            )

        if verify_result.status_contradiction:
            logger.warning(
                "Gateway status contradiction for merchant_tran_id=%s",
                self._payment_merchant_id(payment),
            )
            raise PaymentError(
                message="Gateway status code/text contradiction",
                code="STATUS_CONTRADICTION",
                status_code=409,
            )

        # Amount: required, exact Decimal comparison.
        if verify_result.amount is None or str(verify_result.amount).strip() == "":
            raise PaymentError(message="Missing verified amount", code="AMOUNT_MISSING", status_code=400)
        try:
            verified_amount = Decimal(str(verify_result.amount))
        except InvalidOperation as exc:
            raise PaymentError(message="Invalid verified amount", code="AMOUNT_MISMATCH", status_code=400) from exc
        if verified_amount != Decimal(str(payment["amount"])):
            raise PaymentError(message="Amount mismatch", code="AMOUNT_MISMATCH", status_code=400)

        # Currency: required, must match the payment currency.
        if verify_result.currency is None or str(verify_result.currency).strip() == "":
            raise PaymentError(message="Missing verified currency", code="CURRENCY_MISSING", status_code=400)
        payment_currency = str(payment.get("currency_code") or "BDT").strip().upper()
        if str(verify_result.currency).strip().upper() != payment_currency:
            raise PaymentError(message="Currency mismatch", code="CURRENCY_MISMATCH", status_code=400)

        # Transaction identity: merchant ID echoed by the gateway must match
        # ours, and a gateway transaction ID already stored must not change.
        payment_merchant = self._payment_merchant_id(payment)
        if (
            verify_result.merchant_tran_id
            and payment_merchant
            and str(verify_result.merchant_tran_id) != payment_merchant
        ):
            raise PaymentError(message="Transaction reference mismatch", code="TRANSACTION_MISMATCH", status_code=400)
        stored_pg = payment.get("provider_txn_id") if hasattr(payment, "get") else None
        if verify_result.provider_txn_id and stored_pg and str(verify_result.provider_txn_id) != str(stored_pg):
            raise PaymentError(message="Transaction reference mismatch", code="TRANSACTION_MISMATCH", status_code=400)

        # Status: only an explicit verified success/failure finalizes.
        if verify_result.status == STATUS_PAID:
            return STATUS_PAID
        if verify_result.status == STATUS_FAILED:
            return STATUS_FAILED
        raise PaymentError(
            message="Gateway verification incomplete or unknown status",
            code="VERIFICATION_INCOMPLETE",
            status_code=409,
        )

    # ─── Finalization (single transaction, called by verify + worker) ─────────

    async def _mark_event_processed(self, event_id: str) -> None:
        await self.db.execute(
            text(
                "UPDATE payment_webhook_events SET processing_status = 'processed', "
                "processed_at = NOW(), lease_token = NULL, lease_expires_at = NULL "
                "WHERE id = :eid"
            ),
            {"eid": event_id},
        )

    async def _apply_finalization(
        self,
        payment: dict,
        verified_status: str,
        verify_result: PaymentVerifyResult,
        event_id: str | None = None,
    ) -> str:
        """Apply a validated verification to payment (+ order + event).

        Must be called inside a transaction where the payment row is locked.
        The caller owns commit/rollback; any failure rolls back all three
        entities together. Returns the effective payment status — a payment
        already in a terminal state (paid/refunded) is never downgraded.
        """
        payment_id = str(payment["id"])
        order_id = str(payment["order_id"])
        current_status = str(payment["status"])
        provider_txn_id = verify_result.provider_txn_id or verify_result.provider_reference

        if current_status in (STATUS_PAID, STATUS_REFUNDED, STATUS_PARTIALLY_REFUNDED):
            if event_id:
                await self._mark_event_processed(event_id)
            return current_status

        if verified_status == STATUS_PAID:
            await self.db.execute(
                text(
                    "UPDATE payments SET status = 'paid', paid_at = NOW(), "
                    "provider_txn_id = COALESCE(provider_txn_id, :pg) "
                    "WHERE id = :pid AND status IN ('pending', 'authorized', 'failed')"
                ),
                {"pg": provider_txn_id, "pid": payment_id},
            )
            await self.db.execute(
                text("UPDATE orders SET order_status = 'confirmed' WHERE id = :oid AND order_status = 'pending'"),
                {"oid": order_id},
            )
        else:  # STATUS_FAILED — only from non-terminal states, never from paid.
            await self.db.execute(
                text(
                    "UPDATE payments SET status = 'failed', "
                    "provider_txn_id = COALESCE(provider_txn_id, :pg) "
                    "WHERE id = :pid AND status IN ('pending', 'authorized')"
                ),
                {"pg": provider_txn_id, "pid": payment_id},
            )

        if event_id:
            await self._mark_event_processed(event_id)
        return verified_status

    async def finalize_claimed_event(
        self,
        *,
        event_id: str,
        lease_token: str,
        merchant_tran_id: str,
        verify_result: PaymentVerifyResult,
    ) -> dict:
        """Atomically finalize event + payment + order for a claimed event.

        Verifies the caller's lease token is still current and unexpired
        (fencing): a stale worker raises :class:`LeaseLostError` and changes
        nothing. The whole finalization is one transaction — any failed
        condition rolls everything back.
        """
        try:
            lease_row = await self.db.execute(
                text(
                    "SELECT id FROM payment_webhook_events "
                    "WHERE id = :eid AND lease_token = :tok AND lease_expires_at > NOW() "
                    "FOR UPDATE"
                ),
                {"eid": event_id, "tok": lease_token},
            )
            if lease_row.mappings().first() is None:
                raise LeaseLostError()

            payment = await self._load_payment_by_merchant(merchant_tran_id, lock=True)
            if not payment:
                raise PaymentError(message="Payment not found", code="PAYMENT_NOT_FOUND", status_code=404)

            verified_status = self._validate_verified(payment, verify_result)
            effective_status = await self._apply_finalization(
                payment, verified_status, verify_result, event_id=event_id
            )
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise

        return {
            "payment_id": str(payment["id"]),
            "order_id": str(payment["order_id"]),
            "status": effective_status,
            "gateway_status": verify_result.provider_status,
            "amount": verify_result.amount,
            "merchant_tran_id": self._payment_merchant_id(payment),
            "provider_txn_id": verify_result.provider_txn_id or payment.get("provider_txn_id"),
            "event_id": event_id,
        }

    # ─── Initiate ─────────────────────────────────────────────────────────────

    async def initiate_payment(self, order_id: str, user_id: str, user_email: str, user_name: str, user_phone: str = "01700000000", address: str = "Dhaka") -> dict:
        order = await self._get_order(order_id, user_id)

        if order["status"] not in ("pending", "confirmed"):
            raise PaymentError(message="Order is not payable", code="ORDER_NOT_PAYABLE", status_code=400)

        amount = Decimal(str(order["total_amount"]))
        currency = order["currency_code"] or "BDT"
        provider_label = provider_name(self.gateway)

        existing = await self.db.execute(
            text(
                "SELECT id, status, provider_reference, merchant_tran_id FROM payments "
                "WHERE order_id = :oid AND status = 'pending'"
            ),
            {"oid": order_id},
        )
        existing_row = existing.mappings().first()
        if existing_row:
            payment_id = str(existing_row["id"])
            tran_id = self._payment_merchant_id(dict(existing_row)) or payment_id
        else:
            payment_id = None
            tran_id = None
            last_error: IntegrityError | None = None
            for _attempt in range(3):
                tran_id = generate_merchant_tran_id()
                try:
                    result = await self.db.execute(
                        text(
                            "INSERT INTO payments (order_id, provider, provider_reference, merchant_tran_id, "
                            "payment_method, amount, currency_code, status) "
                            "VALUES (:oid, :provider, :ref, :merchant, :provider, :amount, :currency, 'pending') "
                            "RETURNING id"
                        ),
                        {
                            "oid": order_id,
                            "provider": provider_label,
                            "ref": tran_id,  # legacy mirror; merchant_tran_id is authoritative
                            "merchant": tran_id,
                            "amount": float(amount),
                            "currency": currency,
                        },
                    )
                    payment_id = str(result.scalar_one())
                    await self.db.commit()
                    break
                except IntegrityError as exc:  # merchant ID collision — regenerate
                    await self.db.rollback()
                    last_error = exc
            if payment_id is None:
                raise PaymentError(
                    message="Could not allocate a unique merchant transaction ID",
                    code="TRANSACTION_ID_ALLOCATION_FAILED",
                    status_code=503,
                ) from last_error

        provider = self._get_provider()
        request = PaymentInitRequest(
            provider_reference=tran_id,
            merchant_tran_id=tran_id,
            amount=str(amount),
            currency=currency,
            customer_name=user_name,
            customer_email=user_email,
            customer_phone=user_phone,
            address=address,
            city="Dhaka",
            country="Bangladesh",
            success_url=f"{settings.APP_BASE_URL.rstrip('/')}/api/v1/payments/callback/success",
            fail_url=f"{settings.APP_BASE_URL.rstrip('/')}/api/v1/payments/callback/fail",
            cancel_url=f"{settings.APP_BASE_URL.rstrip('/')}/api/v1/payments/callback/cancel",
            description=f"Order {order_id}",
            metadata={"order_id": order_id, "payment_id": payment_id},
        )
        init_result = await provider.initiate_payment(request)

        if not init_result.success:
            raise PaymentError(message=init_result.error or "Payment initiation failed", code="GATEWAY_ERROR", status_code=502)

        # Store the gateway transaction ID separately; never overwrite the
        # merchant transaction ID. Absent pg_txnid is fine — verification by
        # merchant ID keeps tracking fully functional.
        provider_txn_id = init_result.provider_txn_id or init_result.provider_reference
        if provider_txn_id:
            await self.db.execute(
                text(
                    "UPDATE payments SET provider_txn_id = :pg "
                    "WHERE id = :pid AND provider_txn_id IS NULL"
                ),
                {"pg": provider_txn_id, "pid": payment_id},
            )
            await self.db.commit()

        return {
            "payment_id": payment_id,
            "payment_url": init_result.payment_url,
            "transaction_id": tran_id,
            "merchant_tran_id": tran_id,
            "provider_txn_id": provider_txn_id,
        }

    # ─── Verify (manual, synchronous — worker uses finalize_claimed_event) ────

    async def verify_payment(self, tran_id: str) -> dict:
        """Verify a payment by merchant transaction ID and finalize it.

        The gateway result is fetched outside any DB transaction, then
        validated and applied under a payment row lock in one transaction.
        """
        provider = self._get_provider()
        verify_result = await provider.verify_transaction(tran_id)

        if not verify_result.success:
            raise PaymentError(
                message=verify_result.error or "Verification failed",
                code="GATEWAY_ERROR",
                status_code=502,
            )

        try:
            payment = await self._load_payment_by_merchant(tran_id, lock=True)
            if not payment:
                raise PaymentError(message="Payment not found", code="PAYMENT_NOT_FOUND", status_code=404)

            verified_status = self._validate_verified(payment, verify_result)
            effective_status = await self._apply_finalization(payment, verified_status, verify_result)
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise

        return {
            "payment_id": str(payment["id"]),
            "order_id": str(payment["order_id"]),
            "status": effective_status,
            "gateway_status": verify_result.provider_status,
            "amount": verify_result.amount,
            "merchant_tran_id": self._payment_merchant_id(payment),
            "provider_txn_id": verify_result.provider_txn_id or payment.get("provider_txn_id"),
        }

    # ─── Event receiver (Phase 4: no gateway call, durable commit first) ──────

    async def receive_callback(self, payload: dict) -> dict:
        """Durably record a provider callback/IPN event and return promptly.

        Parses and validates only the envelope (merchant/gateway IDs), inserts
        the raw event with ``processing_status='received'`` and commits before
        acknowledging. The background worker performs gateway verification and
        finalization asynchronously. Duplicate events (same provider + event
        ID) are acknowledged without reprocessing. A storage failure raises
        503 so the provider retries delivery instead of losing the event.
        """
        provider = self._get_provider()
        try:
            event = provider.parse_callback(payload or {})
        except PaymentProviderError as exc:
            raise PaymentError(message=str(exc), code="INVALID_CALLBACK", status_code=400) from exc

        merchant_tran_id = (
            event.merchant_tran_id
            or (payload or {}).get("mer_txnid")
            or (payload or {}).get("tran_id")
        )
        provider_txn_id = event.provider_txn_id or (payload or {}).get("pg_txnid")
        if not merchant_tran_id and not provider_txn_id:
            raise PaymentError(message="Missing transaction ID", code="INVALID_CALLBACK", status_code=400)

        if provider_txn_id and merchant_tran_id:
            event_id = f"{provider_txn_id}:{merchant_tran_id}"
        else:
            event_id = str(provider_txn_id or merchant_tran_id)

        payment_uuid: str | None = None
        raw_payment_id = event.payment_id or (payload or {}).get("opt_b")
        if raw_payment_id:
            try:
                payment_uuid = str(uuid.UUID(str(raw_payment_id)))
            except (ValueError, AttributeError, TypeError):
                payment_uuid = None

        try:
            recorded = await self.db.execute(
                text(
                    "INSERT INTO payment_webhook_events (provider, provider_event_id, event_type, payload, "
                    "processing_status, merchant_tran_id, provider_txn_id, payment_id) "
                    "VALUES (:provider, :event_id, :event_type, :payload, 'received', :merchant, :pg, :payment_id) "
                    "ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id"
                ),
                {
                    "provider": event.provider,
                    "event_id": event_id,
                    "event_type": event.status or "callback",
                    "payload": json.dumps(event.raw or payload or {}),
                    "merchant": str(merchant_tran_id) if merchant_tran_id else None,
                    "pg": str(provider_txn_id) if provider_txn_id else None,
                    "payment_id": payment_uuid,
                },
            )
            new_id = recorded.scalar_one_or_none()
            await self.db.commit()
        except Exception as exc:
            await self.db.rollback()
            raise PaymentError(
                message="Webhook event storage unavailable",
                code="EVENT_STORE_UNAVAILABLE",
                status_code=503,
            ) from exc

        if new_id is None:
            return {"status": "duplicate", "provider": event.provider, "event_id": event_id}
        return {
            "status": "received",
            "provider": event.provider,
            "event_id": event_id,
            "merchant_tran_id": str(merchant_tran_id) if merchant_tran_id else None,
            "provider_txn_id": str(provider_txn_id) if provider_txn_id else None,
            "payment_id": payment_uuid,
        }

    async def handle_callback(self, payload: dict) -> dict:
        """Backward-compatible alias: record the event (async processing).

        Kept for existing callers; new code should call
        :meth:`receive_callback` directly. Verification/finalization happen
        in the background worker via :meth:`finalize_claimed_event`.
        """
        return await self.receive_callback(payload)

    # ─── Read ─────────────────────────────────────────────────────────────────

    async def get_payment(self, payment_id: str, user: User) -> dict:
        result = await self.db.execute(
            text("SELECT * FROM payments WHERE id = :pid"),
            {"pid": payment_id},
        )
        row = result.mappings().first()
        if not row:
            raise PaymentError(message="Payment not found", code="PAYMENT_NOT_FOUND", status_code=404)
        if "customer" in user.roles or "store_manager" not in user.roles:
            order_result = await self.db.execute(
                text("SELECT user_id FROM orders WHERE id = :oid"),
                {"oid": str(row["order_id"])},
            )
            order_row = order_result.mappings().first()
            if not order_row or str(order_row["user_id"]) != str(user.id):
                raise PaymentError(message="Payment not found", code="PAYMENT_NOT_FOUND", status_code=404)
        else:
            await self._check_store_access_for_order(str(row["order_id"]), user)
        return dict(row)


def provider_name(gateway: PaymentProvider | None) -> str:
    """Resolve the provider identifier for persistence."""
    if gateway is not None and getattr(gateway, "name", None):
        return gateway.name
    return (getattr(settings, "PAYMENT_PROVIDER", "amarpay") or "amarpay").strip().lower()
