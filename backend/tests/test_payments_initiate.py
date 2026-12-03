"""Tests for PaymentService.initiate_payment.

Covers:
- _base_url() NameError fix (uses settings.APP_BASE_URL).
- No "transaction already begun": explicit commit()/rollback() instead of
  async with self.db.begin() after an execute() on the same session.
- New payment creation and existing pending payment reuse both succeed.
"""

from __future__ import annotations

from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.modules.payments.adapter import PaymentInitResult
from app.modules.payments.service import PaymentService, PaymentError


class FakeExecResult:
    """Mimics SQLAlchemy Result object returned by session.execute()."""

    def __init__(self, row, scalar="pay-id-new"):
        self._row = row
        self._scalar = scalar

    def mappings(self):
        return self

    def first(self):
        return self._row

    def scalar_one(self):
        return self._scalar


def _order_row():
    return {
        "id": "order-1",
        "user_id": "user-1",
        "total_amount": Decimal("100.00"),
        "currency_code": "BDT",
        "status": "pending",
    }


@pytest.fixture
def mock_db():
    db = AsyncMock()
    db.commit = AsyncMock()
    db.rollback = AsyncMock()
    # begin() must NOT be used (replaced by explicit commit/rollback)
    db.begin = MagicMock(side_effect=RuntimeError("db.begin() must not be used"))
    return db


@pytest.fixture
def mock_gateway():
    gateway = AsyncMock()
    gateway.name = "amarpay"
    gateway.initiate_payment.return_value = PaymentInitResult(
        success=True,
        payment_url="https://sandbox.aamarpay.com/pay/abc",
        provider_reference="pg_txn_123",
    )
    return gateway


@pytest.fixture
def service(mock_db, mock_gateway):
    return PaymentService(mock_db, gateway=mock_gateway)


class TestInitiatePaymentBaseUrl:
    """_base_url() must not raise NameError; must use settings.APP_BASE_URL."""

    @pytest.mark.asyncio
    async def test_initiate_payment_uses_app_base_url(self, service, mock_db, mock_gateway):
        """New payment path must not raise NameError and must build callback URLs from APP_BASE_URL."""
        # execute call 1: _get_order -> order row; 2: existing check -> None;
        # 3: INSERT -> pay id; 4: UPDATE payments (gateway returns txn id)
        mock_db.execute = AsyncMock(
            side_effect=[
                FakeExecResult(_order_row()),
                FakeExecResult(None),
                FakeExecResult(None, scalar="pay-id-new"),
                FakeExecResult(None),
            ]
        )

        from app.core.config import settings

        await service.initiate_payment(
            order_id="order-1",
            user_id="user-1",
            user_email="c@example.com",
            user_name="Customer",
        )

        # No NameError reached this point; verify callback URLs use APP_BASE_URL
        request = mock_gateway.initiate_payment.call_args.args[0]
        expected_prefix = settings.APP_BASE_URL.rstrip("/")
        assert request.success_url == f"{expected_prefix}/api/v1/payments/callback/success"
        assert request.fail_url == f"{expected_prefix}/api/v1/payments/callback/fail"
        assert request.cancel_url == f"{expected_prefix}/api/v1/payments/callback/cancel"

    @pytest.mark.asyncio
    async def test_initiate_payment_commits_not_begins(self, service, mock_db, mock_gateway):
        """Explicit commit() used; begin() context manager must NOT be called."""
        # execute call 1: _get_order -> order row; 2: existing check -> None;
        # 3: INSERT -> pay id; 4: UPDATE payments
        mock_db.execute = AsyncMock(
            side_effect=[
                FakeExecResult(_order_row()),
                FakeExecResult(None),
                FakeExecResult(None, scalar="pay-id-new"),
                FakeExecResult(None),
            ]
        )

        await service.initiate_payment(
            order_id="order-1",
            user_id="user-1",
            user_email="c@example.com",
            user_name="Customer",
        )

        mock_db.commit.assert_awaited()
        mock_db.begin.assert_not_called()


class TestInitiatePaymentReuse:
    """Existing pending payment must be reused without a new insert."""

    @pytest.mark.asyncio
    async def test_reuse_existing_pending_payment(self, service, mock_db, mock_gateway):
        existing = {"id": "pay-existing", "provider_reference": "ref-existing"}
        # execute call 1: _get_order -> order row; 2: existing check -> existing;
        # 3: UPDATE payments (gateway returns txn id)
        mock_db.execute = AsyncMock(
            side_effect=[FakeExecResult(_order_row()), FakeExecResult(existing), FakeExecResult(None)]
        )

        result = await service.initiate_payment(
            order_id="order-1",
            user_id="user-1",
            user_email="c@example.com",
            user_name="Customer",
        )

        assert result["payment_id"] == "pay-existing"
        # রিঅউজ প্রমাণ: গেটওয়েতে আগের provider_reference-ই tran_id হিসেবে পাঠানো হয়েছে
        request = mock_gateway.initiate_payment.call_args.args[0]
        assert request.provider_reference == "ref-existing"
        # নতুন INSERT করা হয়নি (শুধু lookup + update, ৩টি execute কল)
        assert mock_db.execute.await_count == 3
        # গেটওয়ে transaction_id রিটার্ন করলেই UPDATE+commit চলে (উভয় পathe সাধারণ আচরণ)
        mock_db.commit.assert_awaited()
