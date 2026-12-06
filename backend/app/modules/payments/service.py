"""Payment service (BE-07) — provider-independent.

Depends only on the :class:`~app.modules.payments.base.PaymentProvider`
interface (supplied via the factory or injected). No concrete provider is
referenced here; provider-specific status names never reach order/business
logic — adapters normalize them into application payment states.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import User
from app.core.config import settings
from app.core.exceptions import AuthError
from app.modules.payments.base import (
    STATUS_PAID,
    PaymentInitRequest,
    PaymentProvider,
    PaymentProviderError,
    ProviderNotConfiguredError,
    ProviderNotImplementedError,
    UnsupportedProviderError,
)
from app.modules.payments.factory import create_provider


class PaymentError(AuthError):
    pass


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
        result = await self.db.execute(
            text("SELECT id, user_id, total_amount, currency_code, status FROM orders WHERE id = :oid"),
            {"oid": order_id},
        )
        row = result.mappings().first()
        if not row:
            raise PaymentError(message="Order not found", code="ORDER_NOT_FOUND", status_code=404)
        if str(row["user_id"]) != str(user_id):
            raise PaymentError(message="Order not found", code="ORDER_NOT_FOUND", status_code=404)
        return dict(row)

    # ─── Initiate ─────────────────────────────────────────────────────────────

    async def initiate_payment(self, order_id: str, user_id: str, user_email: str, user_name: str, user_phone: str = "01700000000", address: str = "Dhaka") -> dict:
        order = await self._get_order(order_id, user_id)

        if order["status"] not in ("pending", "confirmed"):
            raise PaymentError(message="Order is not payable", code="ORDER_NOT_PAYABLE", status_code=400)

        amount = Decimal(str(order["total_amount"]))
        currency = order["currency_code"] or "BDT"

        existing = await self.db.execute(
            text("SELECT id, status, provider_reference FROM payments WHERE order_id = :oid AND status = 'pending'"),
            {"oid": order_id},
        )
        existing_row = existing.mappings().first()
        if existing_row:
            payment_id = str(existing_row["id"])
            tran_id = str(existing_row["provider_reference"]) if existing_row["provider_reference"] else payment_id
        else:
            tran_id = f"AB-{order_id[:8]}-{int(datetime.now(timezone.utc).timestamp())}"
            try:
                result = await self.db.execute(
                    text(
                        "INSERT INTO payments (order_id, provider, provider_reference, payment_method, amount, currency_code, status) "
                        "VALUES (:oid, :provider, :ref, :provider, :amount, :currency, 'pending') RETURNING id"
                    ),
                    {"oid": order_id, "provider": provider_name(self.gateway), "ref": tran_id, "amount": float(amount), "currency": currency},
                )
                payment_id = str(result.scalar_one())
                await self.db.commit()
            except Exception:
                await self.db.rollback()
                raise

        provider = self._get_provider()
        request = PaymentInitRequest(
            provider_reference=tran_id,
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

        if init_result.provider_reference:
            await self.db.execute(
                text("UPDATE payments SET provider_reference = :ref WHERE id = :pid"),
                {"ref": init_result.provider_reference, "pid": payment_id},
            )
            await self.db.commit()

        return {
            "payment_id": payment_id,
            "payment_url": init_result.payment_url,
            "transaction_id": init_result.provider_reference or tran_id,
        }

    # ─── Verify ───────────────────────────────────────────────────────────────

    async def verify_payment(self, tran_id: str) -> dict:
        provider = self._get_provider()
        verify_result = await provider.verify_transaction(tran_id)

        if not verify_result.success:
            raise PaymentError(message=verify_result.error or "Verification failed", code="GATEWAY_ERROR", status_code=502)

        internal_status = verify_result.status or "pending"

        result = await self.db.execute(
            text("SELECT id, order_id, amount, status FROM payments WHERE provider_reference = :ref OR provider_reference = :tran"),
            {"ref": tran_id, "tran": tran_id},
        )
        payment = result.mappings().first()
        if not payment:
            raise PaymentError(message="Payment not found", code="PAYMENT_NOT_FOUND", status_code=404)

        payment_id = str(payment["id"])
        order_id = str(payment["order_id"])

        # Transaction/reference mismatch protection.
        if verify_result.provider_reference and str(verify_result.provider_reference) != str(tran_id):
            raise PaymentError(message="Transaction reference mismatch", code="TRANSACTION_MISMATCH", status_code=400)

        # Amount mismatch protection.
        if verify_result.amount and Decimal(str(verify_result.amount)) != Decimal(str(payment["amount"])):
            raise PaymentError(message="Amount mismatch", code="AMOUNT_MISMATCH", status_code=400)

        # Idempotent: never revert a paid payment.
        if payment["status"] == STATUS_PAID:
            pass
        else:
            try:
                await self.db.execute(
                    text("UPDATE payments SET status = :status, paid_at = :paid_at WHERE id = :pid"),
                    {"status": internal_status, "paid_at": datetime.now(timezone.utc) if internal_status == STATUS_PAID else None, "pid": payment_id},
                )
                if internal_status == STATUS_PAID:
                    await self.db.execute(
                        text("UPDATE orders SET status = 'confirmed' WHERE id = :oid AND status = 'pending'"),
                        {"oid": order_id},
                    )
                await self.db.commit()
            except Exception:
                await self.db.rollback()
                raise

        return {
            "payment_id": payment_id,
            "order_id": order_id,
            "status": internal_status,
            "gateway_status": verify_result.provider_status,
            "amount": verify_result.amount,
        }

    # ─── Callback / IPN ───────────────────────────────────────────────────────

    async def handle_callback(self, payload: dict) -> dict:
        """Handle a provider callback/IPN in a provider-independent way.

        The adapter normalizes the payload; the raw event is recorded once for
        idempotency (duplicate callbacks are acknowledged without reprocessing),
        then the transaction is re-verified server-side.
        """
        provider = self._get_provider()
        try:
            event = provider.parse_callback(payload or {})
        except PaymentProviderError as exc:
            raise PaymentError(message=str(exc), code="INVALID_CALLBACK", status_code=400) from exc

        reference = event.provider_reference
        if not reference:
            raise PaymentError(message="Missing transaction ID", code="INVALID_CALLBACK", status_code=400)

        # Idempotency: record the event; a duplicate (same provider + event id)
        # is acknowledged without reprocessing.
        event_id = event.event_id or reference
        recorded = await self.db.execute(
            text(
                "INSERT INTO payment_webhook_events (provider, provider_event_id, event_type, payload, processing_status) "
                "VALUES (:provider, :event_id, :event_type, :payload, 'processing') "
                "ON CONFLICT (provider, provider_event_id) DO NOTHING RETURNING id"
            ),
            {
                "provider": event.provider,
                "event_id": event_id,
                "event_type": event.status or "unknown",
                "payload": json.dumps(event.raw),
            },
        )
        if recorded.scalar_one_or_none() is None:
            # Duplicate event — already seen.
            return {"status": "duplicate", "provider": event.provider, "event_id": event_id}

        try:
            verify = await self.verify_payment(reference)
        except PaymentError:
            await self.db.execute(
                text("UPDATE payment_webhook_events SET processing_status = 'failed' WHERE provider = :p AND provider_event_id = :e"),
                {"p": event.provider, "e": event_id},
            )
            await self.db.commit()
            raise

        await self.db.execute(
            text("UPDATE payment_webhook_events SET processing_status = 'processed', processed_at = :now WHERE provider = :p AND provider_event_id = :e"),
            {"now": datetime.now(timezone.utc), "p": event.provider, "e": event_id},
        )
        await self.db.commit()
        return {"status": "processed", **verify}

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