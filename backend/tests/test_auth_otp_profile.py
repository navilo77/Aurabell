"""Tests for OTP login profile auto-creation (BE-02).

Covers:
- verify_otp() creates public.profiles row idempotently (ON CONFLICT DO NOTHING)
  when no profile exists for the auth user.
- Re-verification does not error (idempotent).
- /users-me goal: new OTP user gets a profile on first login.
"""

from __future__ import annotations

from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock

import pytest

from app.core.config import settings
from app.modules.auth.schema import OTPVerify
from app.modules.auth.service import AuthService


class FakeExecResult:
    def __init__(self, row=None):
        self._row = row

    def mappings(self):
        return self

    def first(self):
        return self._row

    def scalar_one(self):
        return self._row


class FakeSession:
    def __init__(self, access_token, user_id, email):
        self.access_token = access_token
        self.refresh_token = "refresh-token"
        self.expires_in = 3600
        self.user = MagicMock(id=user_id, email=email)


class FakeResp:
    def __init__(self, session):
        self.session = session
        self.user = session.user


@pytest.fixture
def service():
    return AuthService()


class TestVerifyOtpProfileCreation:
    @pytest.mark.asyncio
    async def test_verify_otp_creates_profile_when_missing(self, service):
        """First OTP login: profile row inserted idempotently, commit called."""
        db = AsyncMock()
        db.commit = AsyncMock()
        db.rollback = AsyncMock()
        db.execute.return_value = FakeExecResult(None)

        mock_verify = MagicMock(
            return_value=FakeResp(FakeSession("access-token-1", "user-otp-1", "c@example.com"))
        )
        service._client.auth.verify_otp = mock_verify

        token = await service.verify_otp(
            OTPVerify(email="c@example.com", code="123456"), db
        )

        assert token.access_token == "access-token-1"

        # INSERT ... ON CONFLICT DO NOTHING must be used
        sql_text = db.execute.call_args.args[0].text
        assert "ON CONFLICT" in sql_text
        assert "DO NOTHING" in sql_text
        assert "public.profiles" in sql_text
        params = db.execute.call_args.args[1]
        assert params["email"] == "c@example.com"

        db.commit.assert_awaited_once()

    @pytest.mark.asyncio
    async def test_verify_otp_idempotent_on_reverify(self, service):
        """Re-verifying same OTP user does not error (ON CONFLICT DO NOTHING)."""
        db = AsyncMock()
        db.commit = AsyncMock()
        db.rollback = AsyncMock()
        db.execute.return_value = FakeExecResult(None)

        mock_verify = MagicMock(
            return_value=FakeResp(FakeSession("access-token-2", "user-otp-2", "d@example.com"))
        )
        service._client.auth.verify_otp = mock_verify

        token1 = await service.verify_otp(
            OTPVerify(email="d@example.com", code="111111"), db
        )
        token2 = await service.verify_otp(
            OTPVerify(email="d@example.com", code="222222"), db
        )

        assert token1.access_token == "access-token-2"
        assert token2.access_token == "access-token-2"
        assert db.execute.await_count == 2
        assert db.commit.await_count == 2

    @pytest.mark.asyncio
    async def test_verify_otp_uses_email_from_auth_user(self, service):
        """Profile email comes from auth user record when available."""
        db = AsyncMock()
        db.commit = AsyncMock()
        db.rollback = AsyncMock()
        db.execute.return_value = FakeExecResult(None)

        mock_verify = MagicMock(
            return_value=FakeResp(FakeSession("access-token-3", "user-otp-3", "auth@example.com"))
        )
        service._client.auth.verify_otp = mock_verify

        await service.verify_otp(
            OTPVerify(email="request@example.com", code="333333"), db
        )

        sql_text = db.execute.call_args.args[0].text
        params = db.execute.call_args.args[1]
        assert "ON CONFLICT" in sql_text
        assert "DO NOTHING" in sql_text
        assert params["email"] == "auth@example.com"
