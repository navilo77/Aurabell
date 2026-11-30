"""Tests for AuthService.logout session revocation (BE-03).

Covers:
- logout() revokes the session via Supabase admin API using the access token.
- logout() with no token does not error and clears cookies (router handles cookies).
- logout() is best-effort: an invalid/expired token does not raise.
"""

from __future__ import annotations

from unittest.mock import MagicMock

import pytest

from app.modules.auth.service import AuthService


@pytest.fixture
def service():
    return AuthService()


class TestLogoutRevocation:
    @pytest.mark.asyncio
    async def test_logout_revokes_session_via_admin_api(self, service):
        """Valid access token → admin.sign_out(jwt) called with the token."""
        service._admin_client.auth.admin.sign_out = MagicMock()

        await service.logout("access-token-abc")

        service._admin_client.auth.admin.sign_out.assert_called_once_with("access-token-abc")

    @pytest.mark.asyncio
    async def test_logout_no_token_does_not_error(self, service):
        """No token → no server-side call, no exception (cookie cleared by router)."""
        service._admin_client.auth.admin.sign_out = MagicMock()

        await service.logout(None)

        service._admin_client.auth.admin.sign_out.assert_not_called()

    @pytest.mark.asyncio
    async def test_logout_invalid_token_best_effort(self, service):
        """Revocation failure → swallowed, no exception propagates."""

        def boom(*args, **kwargs):
            raise RuntimeError("revoke failed")

        service._admin_client.auth.admin.sign_out = MagicMock(side_effect=boom)

        await service.logout("expired-or-invalid-token")

        service._admin_client.auth.admin.sign_out.assert_called_once_with("expired-or-invalid-token")
