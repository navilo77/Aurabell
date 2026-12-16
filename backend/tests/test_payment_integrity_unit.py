"""Unit tests: payment identity, validation matrix, receiver, worker logic.

All gateway/DB access is faked at the provider boundary — no network, no
database. Real-PostgreSQL concurrency behaviour is covered separately in
test_payment_integration_pg.py.
"""

from __future__ import annotations

import asyncio
from decimal import Decimal
from unittest.mock import AsyncMock

import pytest

from app.modules.payments.adapter import AmarPayGateway
from app.modules.payments.base import (
    NormalizedCallback,
    PaymentProvider,
    PaymentVerifyResult,
)
from app.modules.payments.router import _browser_return, _receive_ipn
from app.modules.payments.service import (
    LeaseLostError,
    PaymentError,
    PaymentService,
    generate_merchant_tran_id,
)
from app.modules.payments.worker import (
    CLAIM_SQL,
    PaymentWorker,
    compute_backoff_seconds,
)

# ─── Fakes ────────────────────────────────────────────────────────────────────


class FakeResult:
    def __init__(self, row=None, scalar=None, rowcount=1):
        self._row = row
        self._scalar = scalar
        self.rowcount = rowcount

    def mappings(self):
        return self

    def first(self):
        return self._row

    def scalar_one_or_none(self):
        return self._scalar


class FakeDB:
    """AsyncSession stand-in recording executed SQL text."""

    def __init__(self, results=()):
        self.execute = AsyncMock(side_effect=list(results))
        self.commit = AsyncMock()
        self.rollback = AsyncMock()
        self.sql_texts: list[str] = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        return False


class StubProvider(PaymentProvider):
    name = "stub"

    def __init__(self, callback=None, verify_result=None):
        self.callback = callback
        self.verify_result = verify_result
        self.verify_calls = 0
        self.initiate_calls = 0

    async def initiate_payment(self, request):  # pragma: no cover - unused here
        self.initiate_calls += 1
        raise AssertionError("not used")

    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        self.verify_calls += 1
        return self.verify_result

    def parse_callback(self, payload: dict) -> NormalizedCallback:
        return self.callback


def _payment(**overrides):
    row = {
        "id": "pay-1",
        "order_id": "order-1",
        "amount": Decimal("100.00"),
        "currency_code": "BDT",
        "status": "pending",
        "merchant_tran_id": "AB-merchant1",
        "provider_txn_id": "pg-1",
        "provider_reference": "AB-merchant1",
    }
    row.update(overrides)
    return row


def _verified(**overrides):
    result = {
        "success": True,
        "status": "paid",
        "amount": "100.00",
        "currency": "BDT",
        "merchant_tran_id": "AB-merchant1",
        "provider_txn_id": "pg-1",
        "provider_status": "Successful",
    }
    result.update(overrides)
    return PaymentVerifyResult(**result)


# ─── Identity generation ──────────────────────────────────────────────────────


def test_merchant_tran_id_format_and_length():
    tran_id = generate_merchant_tran_id()
    assert tran_id.startswith("AB-")
    assert len(tran_id) <= 32  # AmarPay tran_id limit
    int(tran_id[3:], 16)  # hex entropy suffix


def test_merchant_tran_id_unique():
    ids = {generate_merchant_tran_id() for _ in range(1000)}
    assert len(ids) == 1000


# ─── AmarPay adapter identity separation ──────────────────────────────────────


def test_parse_callback_separates_merchant_and_gateway_ids():
    gw = AmarPayGateway(store_id="s", signature_key="k", base_url="https://x")
    event = gw.parse_callback(
        {"mer_txnid": "AB-merchant1", "pg_txnid": "pg-9", "opt_a": "order-1", "opt_b": "pay-1", "amount": "100.00"}
    )
    assert event.merchant_tran_id == "AB-merchant1"
    assert event.provider_txn_id == "pg-9"
    assert event.order_id == "order-1"
    assert event.payment_id == "pay-1"


def test_status_contradiction_detection():
    gw = AmarPayGateway(store_id="s", signature_key="k", base_url="https://x")
    assert gw._has_status_contradiction("Failed", "2") is True
    assert gw._has_status_contradiction("Successful", "1") is True
    assert gw._has_status_contradiction("Successful", "2") is False
    assert gw._has_status_contradiction("Failed", "0") is False
    # Single-sided signals never contradict.
    assert gw._has_status_contradiction("Successful", None) is False
    assert gw._has_status_contradiction(None, "2") is False


# ─── Validation matrix ────────────────────────────────────────────────────────


@pytest.fixture
def service():
    return PaymentService(AsyncMock(), gateway=StubProvider())


def _validate_error(service, payment, result):
    with pytest.raises(PaymentError) as exc:
        service._validate_verified(payment, result)
    return exc.value


def test_validate_missing_amount_rejected(service):
    err = _validate_error(service, _payment(), _verified(amount=None))
    assert err.code == "AMOUNT_MISSING"


def test_validate_amount_mismatch_rejected(service):
    err = _validate_error(service, _payment(), _verified(amount="999.00"))
    assert err.code == "AMOUNT_MISMATCH"


def test_validate_amount_exact_decimal_match(service):
    # "100.0" == Decimal("100.00") numerically — exact Decimal comparison.
    assert service._validate_verified(_payment(), _verified(amount="100.0")) == "paid"


def test_validate_missing_currency_rejected(service):
    err = _validate_error(service, _payment(), _verified(currency=None))
    assert err.code == "CURRENCY_MISSING"


def test_validate_currency_mismatch_rejected(service):
    err = _validate_error(service, _payment(), _verified(currency="USD"))
    assert err.code == "CURRENCY_MISMATCH"


def test_validate_currency_case_insensitive(service):
    assert service._validate_verified(_payment(), _verified(currency="bdt")) == "paid"


def test_validate_merchant_id_mismatch_rejected(service):
    err = _validate_error(service, _payment(), _verified(merchant_tran_id="AB-other"))
    assert err.code == "TRANSACTION_MISMATCH"


def test_validate_gateway_id_change_rejected(service):
    err = _validate_error(service, _payment(), _verified(provider_txn_id="pg-other"))
    assert err.code == "TRANSACTION_MISMATCH"


def test_validate_gateway_id_first_seen_accepted(service):
    payment = _payment(provider_txn_id=None)
    assert service._validate_verified(payment, _verified(provider_txn_id="pg-new")) == "paid"


def test_validate_contradiction_rejected(service):
    err = _validate_error(
        service, _payment(), _verified(status=None, status_contradiction=True)
    )
    assert err.code == "STATUS_CONTRADICTION"


def test_validate_unknown_status_not_finalized(service):
    err = _validate_error(service, _payment(), _verified(status="pending"))
    assert err.code == "VERIFICATION_INCOMPLETE"
    err = _validate_error(service, _payment(), _verified(status=None))
    assert err.code == "VERIFICATION_INCOMPLETE"


def test_validate_gateway_failure_rejected(service):
    err = _validate_error(
        service, _payment(), PaymentVerifyResult(success=False, error="timeout")
    )
    assert err.code == "GATEWAY_ERROR"


def test_validate_explicit_failed_accepted(service):
    result = _verified(status="failed", provider_status="Failed")
    assert service._validate_verified(_payment(), result) == "failed"


# ─── Receiver ─────────────────────────────────────────────────────────────────


def _callback_event():
    return NormalizedCallback(
        provider="amarpay",
        status="paid",
        merchant_tran_id="AB-merchant1",
        provider_txn_id="pg-1",
        payment_id="11111111-1111-1111-1111-111111111111",
        event_id="pg-1",
        raw={"mer_txnid": "AB-merchant1", "pg_txnid": "pg-1"},
    )


@pytest.mark.asyncio
async def test_receiver_records_without_gateway_verification():
    provider = StubProvider(callback=_callback_event())
    db = FakeDB([FakeResult(scalar="evt-1")])
    service = PaymentService(db, gateway=provider)

    result = await service.receive_callback({"mer_txnid": "AB-merchant1", "pg_txnid": "pg-1"})

    assert result["status"] == "received"
    assert result["event_id"] == "pg-1:AB-merchant1"
    assert provider.verify_calls == 0
    db.commit.assert_awaited_once()
    insert_sql = str(db.execute.call_args_list[0][0][0])
    assert "INSERT INTO payment_webhook_events" in insert_sql
    assert "'received'" in insert_sql
    assert "ON CONFLICT" in insert_sql


@pytest.mark.asyncio
async def test_receiver_duplicate_acknowledged():
    provider = StubProvider(callback=_callback_event())
    db = FakeDB([FakeResult(scalar=None)])
    service = PaymentService(db, gateway=provider)

    result = await service.receive_callback({"mer_txnid": "AB-merchant1", "pg_txnid": "pg-1"})

    assert result["status"] == "duplicate"
    assert provider.verify_calls == 0


@pytest.mark.asyncio
async def test_receiver_db_failure_is_503_and_rolls_back():
    provider = StubProvider(callback=_callback_event())
    db = FakeDB()
    db.execute = AsyncMock(side_effect=RuntimeError("db down"))
    service = PaymentService(db, gateway=provider)

    with pytest.raises(PaymentError) as exc:
        await service.receive_callback({"mer_txnid": "AB-merchant1", "pg_txnid": "pg-1"})

    assert exc.value.code == "EVENT_STORE_UNAVAILABLE"
    assert exc.value.status_code == 503
    db.rollback.assert_awaited_once()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_receiver_rejects_missing_ids():
    provider = StubProvider(callback=NormalizedCallback(provider="amarpay", raw={}))
    service = PaymentService(FakeDB(), gateway=provider)
    with pytest.raises(PaymentError) as exc:
        await service.receive_callback({})
    assert exc.value.code == "INVALID_CALLBACK"


# ─── Atomic finalize + lease fencing (fake DB) ────────────────────────────────


@pytest.mark.asyncio
async def test_finalize_stale_worker_lease_lost():
    db = FakeDB([FakeResult(row=None)])  # lease select: no current lease row
    service = PaymentService(db, gateway=StubProvider())
    with pytest.raises(LeaseLostError):
        await service.finalize_claimed_event(
            event_id="evt-1", lease_token="stale", merchant_tran_id="AB-merchant1", verify_result=_verified()
        )
    assert db.execute.await_count == 1  # nothing else touched
    db.rollback.assert_awaited()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_finalize_payment_not_found():
    db = FakeDB([FakeResult(row={"id": "evt-1"}), FakeResult(row=None)])
    service = PaymentService(db, gateway=StubProvider())
    with pytest.raises(PaymentError) as exc:
        await service.finalize_claimed_event(
            event_id="evt-1", lease_token="tok", merchant_tran_id="AB-x", verify_result=_verified()
        )
    assert exc.value.code == "PAYMENT_NOT_FOUND"
    db.rollback.assert_awaited()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_finalize_rolls_back_on_update_failure():
    db = FakeDB(
        [
            FakeResult(row={"id": "evt-1"}),  # lease
            FakeResult(row=_payment()),  # payment FOR UPDATE
            RuntimeError("orders update exploded"),  # UPDATE payments fails
        ]
    )
    service = PaymentService(db, gateway=StubProvider())
    with pytest.raises(RuntimeError):
        await service.finalize_claimed_event(
            event_id="evt-1", lease_token="tok", merchant_tran_id="AB-merchant1", verify_result=_verified()
        )
    db.rollback.assert_awaited()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_finalize_already_paid_is_idempotent_no_payment_update():
    db = FakeDB(
        [
            FakeResult(row={"id": "evt-1"}),  # lease
            FakeResult(row=_payment(status="paid")),  # payment already paid
            FakeResult(row=None),  # event processed update
        ]
    )
    service = PaymentService(db, gateway=StubProvider())
    result = await service.finalize_claimed_event(
        event_id="evt-1",
        lease_token="tok",
        merchant_tran_id="AB-merchant1",
        verify_result=_verified(status="failed", provider_status="Failed"),
    )
    assert result["status"] == "paid"  # never downgraded
    sqls = [str(call[0][0]) for call in db.execute.call_args_list]
    assert not any("UPDATE payments" in s for s in sqls)
    assert any("processing_status = 'processed'" in s for s in sqls)
    db.commit.assert_awaited_once()


# ─── Worker logic ─────────────────────────────────────────────────────────────


def test_backoff_exponential_capped():
    assert [compute_backoff_seconds(a, 5, 300) for a in range(1, 8)] == [5, 10, 20, 40, 80, 160, 300]


def test_claim_sql_is_atomic_and_lease_aware():
    sql = str(CLAIM_SQL)
    assert "FOR UPDATE SKIP LOCKED" in sql
    assert "lease_token" in sql
    assert "lease_expires_at <= NOW()" in sql  # expired-lease reclaim
    assert "next_retry_at" in sql  # retry due-time gate
    assert "attempt_count + 1" in sql


def _worker_with_captured_failures(monkeypatch, finalize_side_effect=None, merchant="AB-merchant1"):
    provider = StubProvider(verify_result=_verified())

    async def fake_finalize(self_, **kwargs):
        if finalize_side_effect is not None:
            raise finalize_side_effect
        return {"status": "paid"}

    monkeypatch.setattr(PaymentService, "finalize_claimed_event", fake_finalize)

    worker = PaymentWorker(
        session_factory=lambda: FakeDB(),
        provider=provider,
        poll_interval_seconds=0.01,
        lease_seconds=120,
        heartbeat_seconds=30,
        max_attempts=5,
    )
    failures: list[dict] = []

    async def fake_mark_failed(event_id, token, attempt, permanent, error):
        failures.append(
            {"event_id": event_id, "attempt": attempt, "permanent": permanent, "error": error}
        )
        return True

    async def fake_resolve(event):
        return merchant

    async def blocked_heartbeat(event_id, token, lost):
        await asyncio.Event().wait()

    worker._mark_failed = fake_mark_failed  # type: ignore[method-assign]
    worker._resolve_merchant_tran_id = fake_resolve  # type: ignore[method-assign]
    worker._heartbeat_loop = blocked_heartbeat  # type: ignore[method-assign]
    return worker, provider, failures


def _claimed_event():
    return {"id": "evt-1", "_lease_token": "tok-1", "attempt_count": 1, "merchant_tran_id": "AB-merchant1", "payload": {}}


@pytest.mark.asyncio
async def test_worker_success_path_no_failure_marking(monkeypatch):
    worker, provider, failures = _worker_with_captured_failures(monkeypatch)
    await worker.process_claimed(_claimed_event())
    assert provider.verify_calls == 1
    assert failures == []


@pytest.mark.asyncio
async def test_worker_permanent_validation_failure_quarantined(monkeypatch):
    worker, _, failures = _worker_with_captured_failures(
        monkeypatch, finalize_side_effect=PaymentError(message="Amount mismatch", code="AMOUNT_MISMATCH", status_code=400)
    )
    await worker.process_claimed(_claimed_event())
    assert len(failures) == 1
    assert failures[0]["permanent"] is True


@pytest.mark.asyncio
async def test_worker_transient_failure_retryable(monkeypatch):
    worker, _, failures = _worker_with_captured_failures(
        monkeypatch, finalize_side_effect=PaymentError(message="boom", code="GATEWAY_ERROR", status_code=502)
    )
    await worker.process_claimed(_claimed_event())
    assert len(failures) == 1
    assert failures[0]["permanent"] is False


@pytest.mark.asyncio
async def test_worker_lease_lost_does_not_mark_failed(monkeypatch):
    worker, _, failures = _worker_with_captured_failures(monkeypatch, finalize_side_effect=LeaseLostError())
    await worker.process_claimed(_claimed_event())
    assert failures == []  # another worker owns the event now


@pytest.mark.asyncio
async def test_worker_missing_merchant_permanent(monkeypatch):
    worker, provider, failures = _worker_with_captured_failures(monkeypatch, merchant=None)
    await worker.process_claimed(_claimed_event())
    assert provider.verify_calls == 0
    assert failures and failures[0]["permanent"] is True


@pytest.mark.asyncio
async def test_mark_failed_max_attempts_becomes_permanent():
    db = FakeDB([FakeResult(rowcount=1)])
    worker = PaymentWorker(session_factory=lambda: db, provider=StubProvider(), max_attempts=5)
    await worker._mark_failed("evt-1", "tok", attempt=5, permanent=False, error="x")
    sql = str(db.execute.call_args_list[0][0][0])
    assert "permanent_failed" in sql


@pytest.mark.asyncio
async def test_mark_failed_retry_sets_backoff_due_time():
    db = FakeDB([FakeResult(rowcount=1)])
    worker = PaymentWorker(
        session_factory=lambda: db, provider=StubProvider(), max_attempts=5, retry_base_seconds=5, retry_cap_seconds=300
    )
    await worker._mark_failed("evt-1", "tok", attempt=2, permanent=False, error="x")
    call = db.execute.call_args_list[0]
    sql = str(call[0][0])
    params = call[0][1]
    assert "retryable_failed" in sql
    assert params["next"] is not None  # backoff-scheduled due time submitted


# ─── Router contracts ─────────────────────────────────────────────────────────


class _FakeRequest:
    def __init__(self, payload: dict):
        self.headers = {"content-type": "application/json"}
        self._payload = payload

    async def json(self):
        return self._payload


@pytest.mark.asyncio
async def test_ipn_returns_200_after_durable_receive():
    service = AsyncMock()
    service.receive_callback = AsyncMock(return_value={"status": "received", "event_id": "pg-1:AB-1"})
    resp = await _receive_ipn(_FakeRequest({"mer_txnid": "AB-1", "pg_txnid": "pg-1"}), service)
    assert resp.status_code == 200
    service.receive_callback.assert_awaited_once()


@pytest.mark.asyncio
async def test_browser_return_redirects_to_processing_page():
    service = AsyncMock()
    service.receive_callback = AsyncMock(
        return_value={"status": "received", "payment_id": "11111111-1111-1111-1111-111111111111"}
    )
    resp = await _browser_return(_FakeRequest({"opt_b": "11111111-1111-1111-1111-111111111111"}), service)
    assert resp.status_code == 303
    assert resp.headers["location"].endswith("/payment/processing/11111111-1111-1111-1111-111111111111")
