"""Asynchronous payment webhook worker.

Polls ``payment_webhook_events`` for claimable events, leases each event
atomically (``FOR UPDATE SKIP LOCKED`` + lease token fencing), verifies the
transaction with the gateway **outside** any database transaction, and
finalizes event + payment + order in a single transaction via
:meth:`PaymentService.finalize_claimed_event`.

Failure model:

- Transient failures (gateway unreachable/incomplete, unexpected errors)
  reschedule the event with exponential backoff; after
  ``PAYMENT_WORKER_MAX_ATTEMPTS`` claims it becomes ``permanent_failed``.
- Validation failures that retrying cannot fix (amount/currency/identity
  mismatch, contradictory gateway status, unknown payment) are quarantined
  as ``permanent_failed`` immediately for manual review.
- A worker that loses its lease (expired and reclaimed, or heartbeat renewal
  rejected) aborts: finalization is fenced by the lease token in SQL, so a
  stale worker can never mutate payment/order state.
- Every loop iteration is exception-isolated; a bug or DB outage logs and
  continues instead of killing the application.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Callable
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import text

from app.core.config import settings
from app.core.database import async_session_factory
from app.modules.payments.base import (
    PaymentProvider,
    ProviderNotConfiguredError,
    ProviderNotImplementedError,
    UnsupportedProviderError,
)
from app.modules.payments.factory import create_provider
from app.modules.payments.service import (
    PERMANENT_ERROR_CODES,
    LeaseLostError,
    PaymentError,
    PaymentService,
)

logger = logging.getLogger(__name__)

#: Atomically claim the oldest due event. The inner SELECT locks only the
#: chosen row (SKIP LOCKED so concurrent workers never wait on each other);
#: the UPDATE stamps a fresh lease token/expiry and counts the attempt.
CLAIM_SQL = text(
    """
    UPDATE payment_webhook_events e
    SET processing_status = 'processing',
        lease_token = CAST(:token AS uuid),
        lease_expires_at = :expires,
        attempt_count = e.attempt_count + 1,
        last_attempt_at = NOW(),
        last_error = NULL
    WHERE e.id = (
        SELECT id FROM payment_webhook_events
        WHERE (processing_status IN ('received', 'retryable_failed', 'failed')
               AND (next_retry_at IS NULL OR next_retry_at <= NOW()))
           OR (processing_status = 'processing'
               AND lease_expires_at IS NOT NULL AND lease_expires_at <= NOW())
        ORDER BY COALESCE(next_retry_at, received_at), received_at
        FOR UPDATE SKIP LOCKED
        LIMIT 1
    )
    RETURNING e.id, e.provider, e.provider_event_id, e.event_type, e.payload,
              e.merchant_tran_id, e.provider_txn_id, e.payment_id, e.attempt_count
    """
)

RENEW_LEASE_SQL = text(
    """
    UPDATE payment_webhook_events
    SET lease_expires_at = :expires
    WHERE id = :eid AND lease_token = CAST(:tok AS uuid) AND lease_expires_at > NOW()
    """
)

SessionFactory = Callable[[], Any]


def compute_backoff_seconds(attempt: int, base_seconds: int, cap_seconds: int) -> int:
    """Exponential retry delay for a 1-based attempt number (capped)."""
    exponent = max(attempt - 1, 0)
    return int(min(cap_seconds, base_seconds * (2**exponent)))


class PaymentWorker:
    """Lease-based polling worker for durable payment webhook events."""

    def __init__(
        self,
        session_factory: SessionFactory | None = None,
        provider: PaymentProvider | None = None,
        poll_interval_seconds: float | None = None,
        lease_seconds: int | None = None,
        heartbeat_seconds: int | None = None,
        max_attempts: int | None = None,
        retry_base_seconds: int | None = None,
        retry_cap_seconds: int | None = None,
    ) -> None:
        self._factory: SessionFactory = session_factory or async_session_factory
        self._provider = provider
        self.poll_interval = (
            poll_interval_seconds
            if poll_interval_seconds is not None
            else getattr(settings, "PAYMENT_WORKER_POLL_INTERVAL_SECONDS", 2.0)
        )
        self.lease_seconds = (
            lease_seconds if lease_seconds is not None else getattr(settings, "PAYMENT_WORKER_LEASE_SECONDS", 120)
        )
        heartbeat = (
            heartbeat_seconds
            if heartbeat_seconds is not None
            else getattr(settings, "PAYMENT_WORKER_HEARTBEAT_SECONDS", 30)
        )
        # Heartbeat must renew well inside the lease window.
        self.heartbeat_seconds = max(1, min(int(heartbeat), max(1, self.lease_seconds // 3)))
        self.max_attempts = (
            max_attempts if max_attempts is not None else getattr(settings, "PAYMENT_WORKER_MAX_ATTEMPTS", 5)
        )
        self.retry_base = (
            retry_base_seconds
            if retry_base_seconds is not None
            else getattr(settings, "PAYMENT_WORKER_RETRY_BASE_SECONDS", 5)
        )
        self.retry_cap = (
            retry_cap_seconds
            if retry_cap_seconds is not None
            else getattr(settings, "PAYMENT_WORKER_RETRY_MAX_SECONDS", 300)
        )
        self._stop_event = asyncio.Event()

    # ─── Provider ─────────────────────────────────────────────────────────────

    def _get_provider(self) -> PaymentProvider:
        if self._provider is not None:
            return self._provider
        try:
            return create_provider()
        except (UnsupportedProviderError, ProviderNotConfiguredError) as exc:
            raise PaymentError(message=str(exc), code="GATEWAY_NOT_CONFIGURED", status_code=503) from exc
        except ProviderNotImplementedError as exc:
            raise PaymentError(message=str(exc), code="GATEWAY_NOT_IMPLEMENTED", status_code=501) from exc

    # ─── Claiming / leasing ───────────────────────────────────────────────────

    async def claim_next_event(self) -> dict | None:
        """Atomically claim one due event; returns it with its lease token."""
        token = str(uuid.uuid4())
        expires = datetime.now(timezone.utc) + timedelta(seconds=self.lease_seconds)
        async with self._factory() as db:
            result = await db.execute(CLAIM_SQL, {"token": token, "expires": expires})
            row = result.mappings().first()
            await db.commit()
        if row is None:
            return None
        event = dict(row)
        event["_lease_token"] = token
        return event

    async def _renew_lease(self, event_id: str, token: str) -> bool:
        """Extend the lease; False means the token is no longer ours (fenced)."""
        expires = datetime.now(timezone.utc) + timedelta(seconds=self.lease_seconds)
        async with self._factory() as db:
            result = await db.execute(RENEW_LEASE_SQL, {"eid": event_id, "tok": token, "expires": expires})
            await db.commit()
            return (result.rowcount or 0) == 1

    async def _heartbeat_loop(self, event_id: str, token: str, lost: asyncio.Event) -> None:
        while True:
            await asyncio.sleep(self.heartbeat_seconds)
            try:
                renewed = await self._renew_lease(event_id, token)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.warning("Lease heartbeat renewal failed (transient)", exc_info=True)
                continue
            if not renewed:
                logger.warning("Lease lost for event %s (heartbeat fenced)", event_id)
                lost.set()
                return

    # ─── Failure handling ─────────────────────────────────────────────────────

    async def _mark_failed(
        self, event_id: str, token: str, attempt: int, permanent: bool, error: str
    ) -> bool:
        """Record retryable/permanent failure under the lease guard.

        Returns False when the lease is no longer ours (another worker owns
        the event now) — in that case this worker must not touch it further.
        """
        exhausted = permanent or attempt >= self.max_attempts
        now = datetime.now(timezone.utc)
        async with self._factory() as db:
            if exhausted:
                result = await db.execute(
                    text(
                        "UPDATE payment_webhook_events SET processing_status = 'permanent_failed', "
                        "last_error = :err, next_retry_at = NULL, lease_token = NULL, lease_expires_at = NULL "
                        "WHERE id = :eid AND lease_token = CAST(:tok AS uuid) AND lease_expires_at > NOW()"
                    ),
                    {"err": error[:2000], "eid": event_id, "tok": token},
                )
            else:
                backoff = compute_backoff_seconds(attempt, self.retry_base, self.retry_cap)
                result = await db.execute(
                    text(
                        "UPDATE payment_webhook_events SET processing_status = 'retryable_failed', "
                        "last_error = :err, next_retry_at = :next, lease_token = NULL, lease_expires_at = NULL "
                        "WHERE id = :eid AND lease_token = CAST(:tok AS uuid) AND lease_expires_at > NOW()"
                    ),
                    {
                        "err": error[:2000],
                        "next": now + timedelta(seconds=backoff),
                        "eid": event_id,
                        "tok": token,
                    },
                )
            await db.commit()
            return (result.rowcount or 0) == 1

    # ─── Processing ───────────────────────────────────────────────────────────

    async def _resolve_merchant_tran_id(self, event: dict) -> str | None:
        merchant = event.get("merchant_tran_id")
        if merchant:
            return str(merchant)
        payload = event.get("payload") or {}
        if isinstance(payload, dict):
            found = payload.get("mer_txnid") or payload.get("tran_id")
            if found:
                return str(found)
        payment_id = event.get("payment_id")
        if payment_id:
            async with self._factory() as db:
                result = await db.execute(
                    text("SELECT merchant_tran_id, provider_reference FROM payments WHERE id = :pid"),
                    {"pid": str(payment_id)},
                )
                row = result.mappings().first()
                if row:
                    found = row.get("merchant_tran_id") or row.get("provider_reference")
                    return str(found) if found else None
        return None

    async def process_claimed(self, event: dict) -> None:
        """Verify (outside any DB txn) and atomically finalize one claimed event."""
        event_id = str(event.get("id"))
        token = str(event.get("lease_token") or event.get("_lease_token") or "")
        attempt = int(event.get("attempt_count") or 1)
        lost = asyncio.Event()
        heartbeat = asyncio.create_task(self._heartbeat_loop(event_id, token, lost))
        try:
            merchant_tran_id = await self._resolve_merchant_tran_id(event)
            if not merchant_tran_id:
                await self._mark_failed(event_id, token, attempt, True, "Missing merchant transaction ID")
                return

            provider = self._get_provider()
            # Gateway HTTP call — deliberately outside any DB transaction.
            verify_result = await provider.verify_transaction(merchant_tran_id)

            if lost.is_set():
                logger.warning("Aborting event %s: lease lost during verification", event_id)
                return

            async with self._factory() as db:
                service = PaymentService(db, gateway=provider)
                await service.finalize_claimed_event(
                    event_id=event_id,
                    lease_token=token,
                    merchant_tran_id=merchant_tran_id,
                    verify_result=verify_result,
                )
            logger.info(
                "Payment event %s processed (merchant_tran_id=%s)",
                event_id,
                merchant_tran_id,
            )
        except LeaseLostError:
            logger.warning("Stale worker fenced off event %s at finalization", event_id)
            return
        except PaymentError as exc:
            permanent = exc.code in PERMANENT_ERROR_CODES
            logger.warning(
                "Event %s verification failed (%s): %s",
                event_id,
                exc.code,
                exc.message,
            )
            await self._mark_failed(event_id, token, attempt, permanent, f"{exc.code}: {exc.message}")
        except Exception as exc:
            logger.exception("Unexpected worker error processing event %s", event_id)
            await self._mark_failed(event_id, token, attempt, False, f"UNEXPECTED: {exc}")
        finally:
            heartbeat.cancel()
            try:
                await heartbeat
            except asyncio.CancelledError:
                pass

    # ─── Main loop / lifecycle ────────────────────────────────────────────────

    async def _sleep_before_next_poll(self) -> None:
        try:
            await asyncio.wait_for(self._stop_event.wait(), timeout=self.poll_interval)
        except asyncio.TimeoutError:
            pass

    async def run(self) -> None:
        """Poll-claim-process loop until :meth:`stop` is called."""
        logger.info(
            "Payment worker started (poll=%.1fs lease=%ss heartbeat=%ss max_attempts=%s)",
            self.poll_interval,
            self.lease_seconds,
            self.heartbeat_seconds,
            self.max_attempts,
        )
        while not self._stop_event.is_set():
            try:
                event = await self.claim_next_event()
                if event is None:
                    await self._sleep_before_next_poll()
                    continue
                await self.process_claimed(event)
            except asyncio.CancelledError:
                logger.info("Payment worker cancelled")
                raise
            except Exception:
                logger.exception("Payment worker iteration failed")
                await self._sleep_before_next_poll()
        logger.info("Payment worker stopped")

    async def stop(self) -> None:
        """Signal graceful shutdown (current event finishes; lease protects it)."""
        self._stop_event.set()
