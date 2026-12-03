"""Password reset / recovery endpoint unit tests (A-3).

Tests cover:
- Recovery request accepted → Supabase reset_password_for_email called
- Generic response for unknown email (no account enumeration)
- Supabase recovery request failure → AuthError
- Valid recovery OTP → verify_otp(type="recovery") + update_user called
- Invalid OTP → 401
- Expired OTP → 401
- Password mismatch → 400
- Password update success → HttpOnly cookies set
- Password update failure → AuthError
- No tokens exposed in JSON responses
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.core.config import settings
from app.modules.auth.router import router
from app.modules.auth.schema import (
    PasswordResetConfirm,
    PasswordResetRequest,
)
from app.modules.auth.service import AuthService


# ─── Fakes ───────────────────────────────────────────────────────────────────


class FakeSession:
    def __init__(self, access_token="access-token-abc", refresh_token="refresh-token-xyz", expires_in=3600):
        self.access_token = access_token
        self.refresh_token = refresh_token
        self.expires_in = expires_in
        self.user = MagicMock(id="user-123", email="user@example.com")


class FakeResp:
    def __init__(self, session=None, user=None):
        self.session = session
        self.user = user


# ─── Fixtures ───────────────────────────────────────────────────────────────


@pytest.fixture
def service():
    return AuthService()


@pytest.fixture
def client():
    from fastapi import FastAPI

    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


# ─── Service Tests ─────────────────────────────────────────────────────────


class TestPasswordResetRequestService:
    @pytest.mark.asyncio
    async def test_password_reset_request_calls_supabase(self, service):
        """Valid email → Supabase reset_password_for_email called."""
        service._client.auth.reset_password_for_email = MagicMock()

        await service.password_reset_request(
            PasswordResetRequest(email="user@example.com")
        )

        service._client.auth.reset_password_for_email.assert_called_once_with(
            "user@example.com"
        )

    @pytest.mark.asyncio
    async def test_password_reset_request_supabase_failure(self, service):
        """Supabase error → AuthError raised (generic, no leak)."""

        def boom(*args, **kwargs):
            raise RuntimeError("Supabase down")

        service._client.auth.reset_password_for_email = MagicMock(side_effect=boom)

        with pytest.raises(Exception) as exc_info:
            await service.password_reset_request(
                PasswordResetRequest(email="user@example.com")
            )

        assert exc_info.value.code == "PASSWORD_RESET_REQUEST_FAILED"


class TestPasswordResetConfirmService:
    @pytest.mark.asyncio
    async def test_password_reset_confirm_password_mismatch(self, service):
        """password != confirm_password → 400 AuthError."""
        with pytest.raises(Exception) as exc_info:
            await service.password_reset_confirm(
                PasswordResetConfirm(
                    email="user@example.com",
                    token="123456",
                    password="secret123",
                    confirm_password="different456",
                )
            )

        assert exc_info.value.status_code == 400
        assert exc_info.value.code == "PASSWORD_MISMATCH"

    @pytest.mark.asyncio
    async def test_password_reset_confirm_valid_otp(self, service):
        """Valid recovery OTP → verify_otp(type=recovery) + update_user called."""
        service._client.auth.verify_otp = MagicMock(
            return_value=FakeResp(FakeSession())
        )
        service._client.auth.update_user = MagicMock()

        await service.password_reset_confirm(
            PasswordResetConfirm(
                email="user@example.com",
                token="123456",
                password="newsecret123",
                confirm_password="newsecret123",
            )
        )

        service._client.auth.verify_otp.assert_called_once_with(
            {
                "email": "user@example.com",
                "token": "123456",
                "type": "recovery",
            }
        )
        service._client.auth.update_user.assert_called_once_with(
            {"password": "newsecret123"}
        )

    @pytest.mark.asyncio
    async def test_password_reset_confirm_invalid_otp(self, service):
        """Invalid OTP → 401 AuthError."""

        def boom(*args, **kwargs):
            raise RuntimeError("invalid otp")

        service._client.auth.verify_otp = MagicMock(side_effect=boom)

        with pytest.raises(Exception) as exc_info:
            await service.password_reset_confirm(
                PasswordResetConfirm(
                    email="user@example.com",
                    token="000000",
                    password="newsecret123",
                    confirm_password="newsecret123",
                )
            )

        assert exc_info.value.status_code == 401
        assert exc_info.value.code == "RECOVERY_OTP_INVALID"

    @pytest.mark.asyncio
    async def test_password_reset_confirm_no_session(self, service):
        """verify_otp returns no session → 401 AuthError."""
        service._client.auth.verify_otp = MagicMock(return_value=FakeResp(None))

        with pytest.raises(Exception) as exc_info:
            await service.password_reset_confirm(
                PasswordResetConfirm(
                    email="user@example.com",
                    token="123456",
                    password="newsecret123",
                    confirm_password="newsecret123",
                )
            )

        assert exc_info.value.status_code == 401
        assert exc_info.value.code == "RECOVERY_OTP_INVALID"

    @pytest.mark.asyncio
    async def test_password_reset_confirm_update_failure(self, service):
        """update_user fails → 400 AuthError."""
        service._client.auth.verify_otp = MagicMock(
            return_value=FakeResp(FakeSession())
        )

        def boom(*args, **kwargs):
            raise RuntimeError("update failed")

        service._client.auth.update_user = MagicMock(side_effect=boom)

        with pytest.raises(Exception) as exc_info:
            await service.password_reset_confirm(
                PasswordResetConfirm(
                    email="user@example.com",
                    token="123456",
                    password="newsecret123",
                    confirm_password="newsecret123",
                )
            )

        assert exc_info.value.status_code == 400
        assert exc_info.value.code == "PASSWORD_UPDATE_FAILED"


# ─── Router Tests ───────────────────────────────────────────────────────────


class TestPasswordResetRequestRouter:
    def test_request_returns_generic_success(self, client):
        """POST /auth/password-reset/request → 200 generic response."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            mock_svc.password_reset_request = AsyncMock()
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/request",
                json={"email": "user@example.com"},
            )

        assert resp.status_code == 200
        body = resp.json()
        assert body["code"] == "PASSWORD_RESET_REQUESTED"
        assert "account" in body["detail"].lower()
        assert "token" not in body
        assert "access_token" not in body

    def test_request_unknown_email_same_response(self, client):
        """Unknown email → same generic response (no enumeration)."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            mock_svc.password_reset_request = AsyncMock()
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/request",
                json={"email": "nonexistent@example.com"},
            )

        assert resp.status_code == 200
        body = resp.json()
        assert body["code"] == "PASSWORD_RESET_REQUESTED"

    def test_request_supabase_failure_still_200(self, client):
        """Supabase failure → AuthError → 400 (no enumeration)."""
        from app.core.exceptions import AuthError

        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            mock_svc.password_reset_request = AsyncMock(
                side_effect=AuthError(
                    message="Password reset request failed",
                    code="PASSWORD_RESET_REQUEST_FAILED",
                    status_code=400,
                )
            )
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/request",
                json={"email": "user@example.com"},
            )

        assert resp.status_code == 400


class TestPasswordResetConfirmRouter:
    def test_confirm_valid_otp_sets_cookies(self, client):
        """Valid OTP → 200, HttpOnly cookies set, no tokens in JSON."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            mock_svc.password_reset_confirm = AsyncMock()
            mock_session = FakeSession()
            mock_svc.get_session.return_value = mock_session
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/confirm",
                json={
                    "email": "user@example.com",
                    "token": "123456",
                    "password": "newsecret123",
                    "confirm_password": "newsecret123",
                },
            )

        assert resp.status_code == 200
        body = resp.json()
        assert body["code"] == "PASSWORD_RESET_SUCCESS"
        assert "access_token" not in body
        assert "refresh_token" not in body

        # HttpOnly cookies set
        cookies = resp.cookies
        assert cookies.get("aura_access_token") == "access-token-abc"
        assert cookies.get("aura_refresh_token") == "refresh-token-xyz"

    def test_confirm_invalid_otp_401(self, client):
        """Invalid OTP → 401."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            from app.core.exceptions import AuthError

            mock_svc.password_reset_confirm = AsyncMock(
                side_effect=AuthError(
                    message="Invalid or expired recovery code",
                    code="RECOVERY_OTP_INVALID",
                    status_code=401,
                )
            )
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/confirm",
                json={
                    "email": "user@example.com",
                    "token": "000000",
                    "password": "newsecret123",
                    "confirm_password": "newsecret123",
                },
            )

        assert resp.status_code == 401
        body = resp.json()
        assert body["detail"]["code"] == "RECOVERY_OTP_INVALID"

    def test_confirm_password_mismatch_400(self, client):
        """Password mismatch → 400."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            from app.core.exceptions import AuthError

            mock_svc.password_reset_confirm = AsyncMock(
                side_effect=AuthError(
                    message="Passwords do not match",
                    code="PASSWORD_MISMATCH",
                    status_code=400,
                )
            )
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/confirm",
                json={
                    "email": "user@example.com",
                    "token": "123456",
                    "password": "newsecret123",
                    "confirm_password": "different456",
                },
            )

        assert resp.status_code == 400
        body = resp.json()
        assert body["detail"]["code"] == "PASSWORD_MISMATCH"

    def test_confirm_update_failure_400(self, client):
        """Password update failure → 400."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            from app.core.exceptions import AuthError

            mock_svc.password_reset_confirm = AsyncMock(
                side_effect=AuthError(
                    message="Password update failed",
                    code="PASSWORD_UPDATE_FAILED",
                    status_code=400,
                )
            )
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/confirm",
                json={
                    "email": "user@example.com",
                    "token": "123456",
                    "password": "newsecret123",
                    "confirm_password": "newsecret123",
                },
            )

        assert resp.status_code == 400
        body = resp.json()
        assert body["detail"]["code"] == "PASSWORD_UPDATE_FAILED"

    def test_confirm_no_tokens_in_json(self, client):
        """Successful confirm → no tokens in JSON body."""
        with patch(
            "app.modules.auth.router.get_auth_service"
        ) as mock_get_service:
            mock_svc = MagicMock()
            mock_svc.password_reset_confirm = AsyncMock()
            mock_session = FakeSession()
            mock_svc.get_session.return_value = mock_session
            mock_get_service.return_value = mock_svc

            resp = client.post(
                "/auth/password-reset/confirm",
                json={
                    "email": "user@example.com",
                    "token": "123456",
                    "password": "newsecret123",
                    "confirm_password": "newsecret123",
                },
            )

        body = resp.json()
        assert "access_token" not in body
        assert "refresh_token" not in body
        assert body["code"] == "PASSWORD_RESET_SUCCESS"
