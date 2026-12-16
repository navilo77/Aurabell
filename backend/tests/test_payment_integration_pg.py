"""PostgreSQL integration tests: payment webhook worker on a real database.

Covers behaviour mocks cannot prove: atomic SKIP LOCKED claiming under real
concurrency (separate connections), lease expiry/reclaim, stale-worker
fencing, atomic event+payment+order finalization, durable receiver commits,
retry due-time gating, duplicate finalization, quarantine, and the
migration-020 database guards.

Gated: marked ``integration`` and skipped (with reason) when no PostgreSQL
is reachable from the test process or migration 020 is not applied. Run it
where DATABASE_URL reaches the database — e.g. inside the backend container
on the compose network, or against a locally published Postgres port via
PAYMENT_TEST_DATABASE_URL. Requires at least one seeded ``profiles`` row to
attach test orders to (the local Supabase stack seeds users); test rows are
always cleaned up.
"""

from __future__ import annotations

import asyncio
import json
import os
import uuid
from decimal import Decimal
from types import SimpleNamespace

import pytest
import pytest_asyncio
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.modules.payments.adapter import AmarPayGateway
from app.modules.payments.base import PaymentVerifyResult
from app.modules.payments.service import LeaseLostError, PaymentService
from app.modules.payments.worker import PaymentWorker

pytestmark = [pytest.mark.integration, pytest.mark.asyncio]


def _db_url() -> str:
    raw = os.getenv("PAYMENT_TEST_DATABASE_URL") or settings.DATABASE_URL or ""
    if raw.startswith("postgresql://"):
        raw = "postgresql+asyncpg://" + raw[len("postgresql://") :]
    return raw


@pytest_asyncio.fixture(scope="session")
async def pg_engine():
    url = _db_url()
    if not url:
        pytest.skip("DATABASE_URL / PAYMENT_TEST_DATABASE_URL not configured")
    engine = create_async_engine(url, poolclass=NullPool, pool_pre_ping=True)
    try:
        async def _probe():
            async with engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
                # Migration 020 must be applied (merchant_tran_id column).
                row = (
                    await conn.execute(
                        text(
                            "SELECT 1 FROM information_schema.columns "
                            "WHERE table_name = 'payments' AND column_name = 'merchant_tran_id'"
                        )
                    )
                ).first()
                return row is not None

        applied = await asyncio.wait_for(_probe(), timeout=15)
    except Exception as exc:  # noqa: BLE001 - any reachability failure = skip
        await engine.dispose()
        pytest.skip(f"PostgreSQL not reachable from this process: {exc}")
    if not applied:
        await engine.dispose()
        pytest.skip("Migration 020 (payment integrity) not applied to this database")
    yield engine
    await engine.dispose()


class StubGateway:
    """Provider stub: canned verify result, real AmarPay callback parsing."""

    name = "amarpay"

    def __init__(self, verify_result: PaymentVerifyResult | None = None):
        self.verify_result = verify_result
        self.verify_calls: list[str] = []

    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        self.verify_calls.append(provider_reference)
        return self.verify_result

    def parse_callback(self, payload: dict):
        return AmarPayGateway(store_id="s", signature_key="k", base_url="https://x").parse_callback(payload)


def _valid_paid(merchant: str, pg: str, amount: str = "100.00", currency: str = "BDT") -> PaymentVerifyResult:
    return PaymentVerifyResult(
        success=True,
        status="paid",
        amount=amount,
        currency=currency,
        merchant_tran_id=merchant,
        provider_txn_id=pg,
        provider_status="Successful",
        status_code="2",
    )


@pytest_asyncio.fixture
async def pg(pg_engine):
    factory = async_sessionmaker(
        bind=pg_engine, class_=AsyncSession, expire_on_commit=False, autoflush=False, autocommit=False
    )
    async with pg_engine.connect() as conn:
        user_id = (await conn.execute(text("SELECT id FROM public.profiles LIMIT 1"))).scalar_one_or_none()
    if user_id is None:
        pytest.skip("No seeded profiles row available to attach test orders")

    created: dict[str, list[str]] = {"orders": [], "payments": [], "events": []}

    async def make_order(amount: str = "100.00", currency: str = "BDT") -> str:
        oid = str(uuid.uuid4())
        async with factory() as db:
            await db.execute(
                text(
                    "INSERT INTO public.orders (id, order_number, user_id, subtotal, discount_total, "
                    "delivery_total, grand_total, currency_code, order_status) VALUES "
                    "(:id, :num, :uid, :amt, 0, 0, :amt, :cur, 'pending')"
                ),
                {"id": oid, "num": f"TEST-{oid[:12]}", "uid": str(user_id), "amt": Decimal(amount), "cur": currency},
            )
            await db.commit()
        created["orders"].append(oid)
        return oid

    async def make_payment(order_id: str, merchant: str, amount: str = "100.00", currency: str = "BDT", status: str = "pending") -> str:
        from datetime import datetime, timezone

        paid_at = datetime.now(timezone.utc) if status == "paid" else None
        async with factory() as db:
            pid = (
                await db.execute(
                    text(
                        "INSERT INTO public.payments (order_id, provider, provider_reference, merchant_tran_id, "
                        "payment_method, amount, currency_code, status, paid_at) VALUES "
                        "(:oid, 'amarpay', :mer, :mer, 'amarpay', :amt, :cur, :st, :paid_at) RETURNING id"
                    ),
                    {"oid": order_id, "mer": merchant, "amt": Decimal(amount), "cur": currency, "st": status, "paid_at": paid_at},
                )
            ).scalar_one()
            await db.commit()
        created["payments"].append(str(pid))
        return str(pid)

    async def make_event(
        merchant: str,
        pg_txn: str | None = None,
        status: str = "received",
        next_retry_at=None,
    ) -> str:
        eid = str(uuid.uuid4())
        event_id = f"{pg_txn}:{merchant}" if pg_txn else merchant
        payload = {"mer_txnid": merchant, "pg_txnid": pg_txn, "amount": "100.00", "currency": "BDT"}
        async with factory() as db:
            await db.execute(
                text(
                    "INSERT INTO public.payment_webhook_events (id, provider, provider_event_id, event_type, "
                    "payload, processing_status, merchant_tran_id, provider_txn_id, next_retry_at) VALUES "
                    "(:id, 'amarpay', :ev, 'paid', CAST(:payload AS jsonb), :st, :mer, :pg, :next)"
                ),
                {
                    "id": eid,
                    "ev": event_id,
                    "payload": json.dumps(payload),
                    "st": status,
                    "mer": merchant,
                    "pg": pg_txn,
                    "next": next_retry_at,
                },
            )
            await db.commit()
        created["events"].append(eid)
        return eid

    ns = SimpleNamespace(
        factory=factory,
        engine=pg_engine,
        user_id=str(user_id),
        created=created,
        make_order=make_order,
        make_payment=make_payment,
        make_event=make_event,
    )
    yield ns

    # FK-safe cleanup: events (payment_id SET NULL) -> payments -> orders.
    async with factory() as db:
        for eid in created["events"]:
            await db.execute(text("DELETE FROM public.payment_webhook_events WHERE id = :i"), {"i": eid})
        for pid in created["payments"]:
            await db.execute(text("DELETE FROM public.payments WHERE id = :i"), {"i": pid})
        for oid in created["orders"]:
            await db.execute(text("DELETE FROM public.orders WHERE id = :i"), {"i": oid})
        await db.commit()


async def _scalar(factory, sql: str, params: dict):
    async with factory() as db:
        return (await db.execute(text(sql), params)).scalar_one_or_none()


# ─── Migration objects ────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_migration_020_objects_exist(pg):
    async with pg.engine.connect() as conn:
        cols = {
            r[0]
            for r in (
                await conn.execute(
                    text(
                        "SELECT column_name FROM information_schema.columns "
                        "WHERE table_name = 'payment_webhook_events'"
                    )
                )
            ).all()
        }
        triggers = {
            r[0]
            for r in (
                await conn.execute(
                    text("SELECT tgname FROM pg_trigger WHERE tgrelid = 'public.payments'::regclass AND NOT tgisinternal")
                )
            ).all()
        }
    assert {"lease_token", "lease_expires_at", "attempt_count", "next_retry_at", "last_attempt_at", "last_error"} <= cols
    assert "trg_guard_payment_integrity" in triggers


@pytest.mark.asyncio
async def test_db_guard_blocks_paid_downgrade_and_identity_change(pg):
    oid = await pg.make_order()
    pid = await pg.make_payment(oid, merchant=f"AB-guard{uuid.uuid4().hex[:8]}", status="paid")

    async with pg.factory() as db:
        with pytest.raises(DBAPIError):  # trigger raises on paid -> failed
            await db.execute(text("UPDATE public.payments SET status = 'failed' WHERE id = :i"), {"i": pid})
            await db.commit()
        await db.rollback()

    async with pg.factory() as db:
        with pytest.raises(DBAPIError):  # merchant ID immutable once set
            await db.execute(
                text("UPDATE public.payments SET merchant_tran_id = 'AB-hacked' WHERE id = :i"), {"i": pid}
            )
            await db.commit()
        await db.rollback()

    status = await _scalar(pg.factory, "SELECT status FROM public.payments WHERE id = :i", {"i": pid})
    assert status == "paid"


# ─── Claiming / lease ─────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_concurrent_claim_single_owner(pg):
    oid = await pg.make_order()
    merchant = f"AB-claim{uuid.uuid4().hex[:8]}"
    await pg.make_payment(oid, merchant=merchant)
    await pg.make_event(merchant, pg_txn="pg-claim-1")

    w1 = PaymentWorker(session_factory=pg.factory, provider=StubGateway(), poll_interval_seconds=0.05)
    w2 = PaymentWorker(session_factory=pg.factory, provider=StubGateway(), poll_interval_seconds=0.05)

    results = await asyncio.gather(w1.claim_next_event(), w2.claim_next_event())
    claimed = [r for r in results if r is not None]
    assert len(claimed) == 1  # exactly one owner under real concurrency
    assert claimed[0]["merchant_tran_id"] == merchant


@pytest.mark.asyncio
async def test_retry_event_not_claimed_before_due(pg):
    from datetime import datetime, timezone

    merchant = f"AB-due{uuid.uuid4().hex[:8]}"
    await pg.make_event(
        merchant, status="retryable_failed", next_retry_at=datetime(2099, 1, 1, tzinfo=timezone.utc)
    )
    worker = PaymentWorker(session_factory=pg.factory, provider=StubGateway(), poll_interval_seconds=0.05)
    assert await worker.claim_next_event() is None


@pytest.mark.asyncio
async def test_lease_reclaim_stale_fencing_and_atomic_finalize(pg):
    oid = await pg.make_order()
    merchant = f"AB-lease{uuid.uuid4().hex[:8]}"
    pid = await pg.make_payment(oid, merchant=merchant)
    eid = await pg.make_event(merchant, pg_txn="pg-lease-1")
    stub = StubGateway(verify_result=_valid_paid(merchant, "pg-lease-1"))

    w1 = PaymentWorker(session_factory=pg.factory, provider=stub, poll_interval_seconds=0.05)
    first = await w1.claim_next_event()
    assert first is not None and str(first["id"]) == eid

    # Expire w1's lease, then w2 reclaims the same event with a fresh token.
    async with pg.factory() as db:
        await db.execute(
            text("UPDATE public.payment_webhook_events SET lease_expires_at = NOW() - INTERVAL '1 second' WHERE id = :i"),
            {"i": eid},
        )
        await db.commit()

    w2 = PaymentWorker(session_factory=pg.factory, provider=stub, poll_interval_seconds=0.05)
    second = await w2.claim_next_event()
    assert second is not None and str(second["id"]) == eid
    assert second["_lease_token"] != first["_lease_token"]

    # Stale worker (old token) is fenced off: no payment/order mutation.
    async with pg.factory() as db:
        svc = PaymentService(db, gateway=stub)
        with pytest.raises(LeaseLostError):
            await svc.finalize_claimed_event(
                event_id=eid,
                lease_token=first["_lease_token"],
                merchant_tran_id=merchant,
                verify_result=_valid_paid(merchant, "pg-lease-1"),
            )
    assert await _scalar(pg.factory, "SELECT status FROM public.payments WHERE id = :i", {"i": pid}) == "pending"

    # Current owner finalizes atomically: payment paid + order confirmed + event processed.
    await w2.process_claimed(second)
    assert await _scalar(pg.factory, "SELECT status FROM public.payments WHERE id = :i", {"i": pid}) == "paid"
    assert await _scalar(pg.factory, "SELECT provider_txn_id FROM public.payments WHERE id = :i", {"i": pid}) == "pg-lease-1"
    assert await _scalar(pg.factory, "SELECT order_status FROM public.orders WHERE id = :i", {"i": oid}) == "confirmed"
    async with pg.factory() as db:
        ev = (await db.execute(text("SELECT processing_status, lease_token, processed_at FROM public.payment_webhook_events WHERE id = :i"), {"i": eid})).mappings().first()
    assert ev["processing_status"] == "processed"
    assert ev["lease_token"] is None
    assert ev["processed_at"] is not None


# ─── Receiver durability ──────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_receiver_durable_commit_then_duplicate(pg):
    merchant = f"AB-recv{uuid.uuid4().hex[:8]}"
    payload = {
        "mer_txnid": merchant,
        "pg_txnid": "pg-recv-1",
        "pay_status": "Successful",
        "status_code": "2",
        "amount": "100.00",
        "currency": "BDT",
    }
    gateway = AmarPayGateway(store_id="s", signature_key="k", base_url="https://x")
    async with pg.factory() as db:
        svc = PaymentService(db, gateway=gateway)
        first = await svc.receive_callback(payload)
    assert first["status"] == "received"

    # Durable: visible from a fresh connection immediately after the call.
    async with pg.engine.connect() as conn:
        row = (
            await conn.execute(
                text("SELECT id, processing_status FROM public.payment_webhook_events WHERE provider_event_id = :ev"),
                {"ev": f"pg-recv-1:{merchant}"},
            )
        ).mappings().first()
    assert row is not None and row["processing_status"] == "received"
    pg.created["events"].append(str(row["id"]))

    async with pg.factory() as db:
        svc = PaymentService(db, gateway=gateway)
        second = await svc.receive_callback(payload)
    assert second["status"] == "duplicate"

    count = await _scalar(
        pg.factory,
        "SELECT count(*) FROM public.payment_webhook_events WHERE provider_event_id = :ev",
        {"ev": f"pg-recv-1:{merchant}"},
    )
    assert count == 1


# ─── Finalization semantics ───────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_manual_verify_duplicate_finalize_idempotent(pg):
    oid = await pg.make_order()
    merchant = f"AB-idem{uuid.uuid4().hex[:8]}"
    pid = await pg.make_payment(oid, merchant=merchant)
    stub = StubGateway(verify_result=_valid_paid(merchant, "pg-idem-1"))

    async with pg.factory() as db:
        svc = PaymentService(db, gateway=stub)
        first = await svc.verify_payment(merchant)
        second = await svc.verify_payment(merchant)

    assert first["status"] == "paid" and second["status"] == "paid"
    assert await _scalar(pg.factory, "SELECT status FROM public.payments WHERE id = :i", {"i": pid}) == "paid"
    assert await _scalar(pg.factory, "SELECT order_status FROM public.orders WHERE id = :i", {"i": oid}) == "confirmed"


@pytest.mark.asyncio
async def test_worker_amount_mismatch_quarantined_payment_untouched(pg):
    oid = await pg.make_order()
    merchant = f"AB-quar{uuid.uuid4().hex[:8]}"
    pid = await pg.make_payment(oid, merchant=merchant, amount="100.00")
    eid = await pg.make_event(merchant, pg_txn="pg-quar-1")
    stub = StubGateway(verify_result=_valid_paid(merchant, "pg-quar-1", amount="999.00"))

    worker = PaymentWorker(session_factory=pg.factory, provider=stub, poll_interval_seconds=0.05)
    claimed = await worker.claim_next_event()
    assert claimed is not None
    await worker.process_claimed(claimed)

    status = await _scalar(pg.factory, "SELECT processing_status FROM public.payment_webhook_events WHERE id = :i", {"i": eid})
    assert status == "permanent_failed"
    assert await _scalar(pg.factory, "SELECT status FROM public.payments WHERE id = :i", {"i": pid}) == "pending"
