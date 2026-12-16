"""Provider-independent payment foundation tests.

Uses fakes at the provider boundary (no real gateway, no real credentials).
Proves PaymentService depends on the PaymentProvider interface, the factory
selects providers by config, statuses normalize, and callback/verify safety
(duplicate, mismatch, invalid, transitions) holds.
"""

from __future__ import annotations

from decimal import Decimal
from unittest.mock import AsyncMock

import pytest

from app.core.config import settings
from app.modules.payments.adapter import AmarPayGateway
from app.modules.payments.base import (
    NormalizedCallback,
    PaymentInitRequest,
    PaymentInitResult,
    PaymentProvider,
    PaymentVerifyResult,
    ProviderNotConfiguredError,
    ProviderNotImplementedError,
    UnsupportedProviderError,
)
from app.modules.payments.factory import available_providers, create_provider
from app.modules.payments.service import PaymentError, PaymentService


# ─── Fakes ──────────────────────────────────────────────────────────────────


class FakeExecResult:
    def __init__(self, row=None, scalar=None):
        self._row = row
        self._scalar = scalar

    def mappings(self):
        return self

    def first(self):
        return self._row

    def scalar_one_or_none(self):
        return self._scalar

    def scalar_one(self):
        return self._scalar


class FakeProvider(PaymentProvider):
    name = "fake"

    def __init__(self, init_result=None, verify_result=None, callback=None):
        self.init_result = init_result or PaymentInitResult(success=True, payment_url="https://pay/fake", provider_reference="ref-1")
        self.verify_result = verify_result or PaymentVerifyResult(success=True, status="paid", amount="100.00", currency="BDT", provider_reference="ref-1")
        self.callback = callback or NormalizedCallback(provider="fake", status="paid", provider_reference="ref-1", event_id="evt-1")
        self.initiate_calls = 0
        self.verify_calls = 0

    async def initiate_payment(self, request: PaymentInitRequest) -> PaymentInitResult:
        self.initiate_calls += 1
        self.last_request = request
        return self.init_result

    async def verify_transaction(self, provider_reference: str) -> PaymentVerifyResult:
        self.verify_calls += 1
        return self.verify_result

    def parse_callback(self, payload: dict) -> NormalizedCallback:
        return self.callback


def _fake_db(results):
    db = AsyncMock()
    db.execute = AsyncMock(side_effect=list(results))
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    return db


def _order_row():
    return {"id": "order-1", "user_id": "user-1", "total_amount": Decimal("100.00"), "currency_code": "BDT", "status": "pending"}


def _payment_row(status="pending", amount="100.00"):
    return {"id": "pay-1", "order_id": "order-1", "amount": amount, "currency_code": "BDT", "status": status, "merchant_tran_id": "ref-1", "provider_txn_id": None}


# ─── 1. Service depends on the interface ──────────────────────────────────────


@pytest.mark.asyncio
async def test_service_uses_injected_provider_interface():
    provider = FakeProvider()
    db = _fake_db([FakeExecResult(_order_row()), FakeExecResult(None), FakeExecResult(None, scalar="pay-1"), FakeExecResult(None)])
    service = PaymentService(db, gateway=provider)

    await service.initiate_payment(order_id="order-1", user_id="user-1", user_email="c@x.com", user_name="C")

    assert provider.initiate_calls == 1
    assert isinstance(provider.last_request, PaymentInitRequest)


# ─── 2. AmarPay selected when configured ──────────────────────────────────────


def test_amarpay_selected_when_configured(monkeypatch):
    monkeypatch.setattr(settings, "PAYMENT_PROVIDER", "amarpay")
    monkeypatch.setattr(settings, "AMARPAY_STORE_ID", "store-x")
    monkeypatch.setattr(settings, "AMARPAY_SIGNATURE_KEY", "sig-x")
    provider = create_provider()
    assert isinstance(provider, AmarPayGateway)
    assert provider.name == "amarpay"


def test_amarpay_missing_credentials_fails(monkeypatch):
    monkeypatch.setattr(settings, "PAYMENT_PROVIDER", "amarpay")
    monkeypatch.setattr(settings, "AMARPAY_STORE_ID", None)
    monkeypatch.setattr(settings, "AMARPAY_SIGNATURE_KEY", None)
    with pytest.raises(ProviderNotConfiguredError):
        create_provider()


# ─── 3. Unsupported / not-implemented providers fail safely ──────────────────


def test_unsupported_provider_raises():
    assert "amarpay" in available_providers()
    with pytest.raises(UnsupportedProviderError):
        create_provider("paypal")


def test_placeholder_provider_not_implemented():
    provider = create_provider("bkash")
    with pytest.raises(ProviderNotImplementedError):
        provider.parse_callback({})


@pytest.mark.asyncio
async def test_service_unconfigured_provider_is_503(monkeypatch):
    monkeypatch.setattr(settings, "PAYMENT_PROVIDER", "paypal")
    service = PaymentService(_fake_db([]))
    with pytest.raises(PaymentError) as exc:
        service._get_provider()
    assert exc.value.status_code == 503


# ─── 4. Provider status normalization ─────────────────────────────────────────


def test_amarpay_status_normalization():
    gw = AmarPayGateway(store_id="s", signature_key="k", base_url="https://x")
    assert gw.normalize_status("Successful", None) == "paid"
    assert gw.normalize_status(None, "2") == "paid"
    assert gw.normalize_status("Failed", None) == "failed"
    assert gw.normalize_status("Cancelled", None) == "failed"
    assert gw.normalize_status("Pending", None) == "pending"
    # provider-specific names never leak; always an app status
    assert gw.normalize_status("weird") in {"pending", "authorized", "paid", "failed", "partially_refunded", "refunded"}


# ─── 5. Duplicate callback handled safely ─────────────────────────────────────


@pytest.mark.asyncio
async def test_duplicate_callback_is_safe():
    provider = FakeProvider()
    # INSERT ... ON CONFLICT DO NOTHING RETURNING id -> None means duplicate
    db = _fake_db([FakeExecResult(None)])
    service = PaymentService(db, gateway=provider)

    result = await service.handle_callback({"foo": "bar"})

    assert result["status"] == "duplicate"
    assert provider.verify_calls == 0  # not reprocessed


# ─── 6. Amount / transaction mismatch rejected ───────────────────────────────


@pytest.mark.asyncio
async def test_amount_mismatch_rejected():
    provider = FakeProvider(verify_result=PaymentVerifyResult(success=True, status="paid", amount="999.00", provider_reference="ref-1"))
    db = _fake_db([FakeExecResult(_payment_row(amount="100.00"))])
    service = PaymentService(db, gateway=provider)

    with pytest.raises(PaymentError) as exc:
        await service.verify_payment("ref-1")
    assert exc.value.code == "AMOUNT_MISMATCH"


@pytest.mark.asyncio
async def test_transaction_mismatch_rejected():
    # Gateway echoes a different merchant transaction ID than ours.
    provider = FakeProvider(verify_result=PaymentVerifyResult(success=True, status="paid", amount="100.00", currency="BDT", merchant_tran_id="DIFFERENT", provider_reference="pg-1"))
    db = _fake_db([FakeExecResult(_payment_row())])
    service = PaymentService(db, gateway=provider)

    with pytest.raises(PaymentError) as exc:
        await service.verify_payment("ref-1")
    assert exc.value.code == "TRANSACTION_MISMATCH"


# ─── 7. Invalid verification rejected ───────────────────────────────────────


@pytest.mark.asyncio
async def test_invalid_verification_rejected():
    provider = FakeProvider(verify_result=PaymentVerifyResult(success=False, error="boom"))
    service = PaymentService(_fake_db([]), gateway=provider)

    with pytest.raises(PaymentError) as exc:
        await service.verify_payment("ref-1")
    assert exc.value.code == "GATEWAY_ERROR"


# ─── 8. Success / failure transitions ────────────────────────────────────────


@pytest.mark.asyncio
async def test_success_transition_marks_paid_and_confirms_order():
    provider = FakeProvider(verify_result=PaymentVerifyResult(success=True, status="paid", amount="100.00", currency="BDT", provider_reference="ref-1"))
    db = _fake_db([FakeExecResult(_payment_row(status="pending")), FakeExecResult(None), FakeExecResult(None)])
    service = PaymentService(db, gateway=provider)

    result = await service.verify_payment("ref-1")

    assert result["status"] == "paid"
    # UPDATE payments + UPDATE orders both issued
    assert db.execute.await_count == 3


@pytest.mark.asyncio
async def test_failed_transition_does_not_confirm_order():
    provider = FakeProvider(verify_result=PaymentVerifyResult(success=True, status="failed", amount="100.00", currency="BDT", provider_reference="ref-1"))
    db = _fake_db([FakeExecResult(_payment_row(status="pending")), FakeExecResult(None)])
    service = PaymentService(db, gateway=provider)

    result = await service.verify_payment("ref-1")

    assert result["status"] == "failed"
    # only UPDATE payments (no order confirm)
    assert db.execute.await_count == 2


@pytest.mark.asyncio
async def test_paid_payment_not_reverted():
    provider = FakeProvider(verify_result=PaymentVerifyResult(success=True, status="failed", amount="100.00", currency="BDT", provider_reference="ref-1"))
    db = _fake_db([FakeExecResult(_payment_row(status="paid"))])
    service = PaymentService(db, gateway=provider)

    result = await service.verify_payment("ref-1")

    # already paid -> no further update; effective status stays paid
    assert db.execute.await_count == 1
    assert result["status"] == "paid"