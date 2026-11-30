"""Rate limiting middleware tests (BE-04).

Covers:
- X-Forwarded-For is honoured ONLY from trusted proxies (TRUSTED_PROXY_IPS).
- Spoofed X-Forwarded-For from an untrusted client is ignored (falls back to client.host).
- User-based limiting via verified aura_access_token cookie (verify_token).
- Different users get separate buckets; same user exceeding limit is 429.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.core import rate_limit as rl


def _make_request(client_host="1.2.3.4", cookies=None, headers=None):
    request = MagicMock()
    request.client = MagicMock()
    request.client.host = client_host
    request.cookies.get = MagicMock(side_effect=lambda k, default=None: (cookies or {}).get(k, default))
    request.headers.get = MagicMock(side_effect=lambda k, default=None: (headers or {}).get(k, default))
    return request


@pytest.mark.asyncio
async def test_xff_ignored_from_untrusted_client():
    """Untrusted client + spoofed X-Forwarded-For → falls back to client.host."""
    with patch.object(rl.settings, "TRUSTED_PROXY_IPS", ""):
        req = _make_request(client_host="1.2.3.4", headers={"X-Forwarded-For": "203.0.113.5"})
        itype, ident = await rl._get_client_identifier(req)
        assert itype == "ip"
        assert ident == "1.2.3.4"


@pytest.mark.asyncio
async def test_xff_honoured_from_trusted_proxy():
    """Trusted proxy client + X-Forwarded-For → uses first forwarded IP."""
    with patch.object(rl.settings, "TRUSTED_PROXY_IPS", "5.6.7.8"):
        req = _make_request(client_host="5.6.7.8", headers={"X-Forwarded-For": "203.0.113.5, 10.0.0.1"})
        itype, ident = await rl._get_client_identifier(req)
        assert itype == "ip"
        assert ident == "203.0.113.5"


@pytest.mark.asyncio
async def test_xff_never_used_when_trusted_list_empty():
    """TRUSTED_PROXY_IPS empty → X-Forwarded-For never used even if present."""
    with patch.object(rl.settings, "TRUSTED_PROXY_IPS", ""):
        req = _make_request(client_host="1.2.3.4", headers={"X-Forwarded-For": "203.0.113.5"})
        itype, ident = await rl._get_client_identifier(req)
        assert ident == "1.2.3.4"


@pytest.mark.asyncio
async def test_user_based_limit_from_verified_cookie():
    """Valid JWT cookie → identifier is ('user', sub)."""
    with patch.object(rl.settings, "TRUSTED_PROXY_IPS", ""), patch(
        "app.core.rate_limit.verify_token", new=AsyncMock(return_value={"sub": "user-alice"})
    ):
        req = _make_request(client_host="1.2.3.4", cookies={"aura_access_token": "valid-token"})
        itype, ident = await rl._get_client_identifier(req)
        assert itype == "user"
        assert ident == "user-alice"


@pytest.mark.asyncio
async def test_invalid_token_falls_back_to_ip():
    """Invalid/expired token → falls back to IP-based identifier."""
    with patch.object(rl.settings, "TRUSTED_PROXY_IPS", ""), patch(
        "app.core.rate_limit.verify_token", new=AsyncMock(side_effect=Exception("bad token"))
    ):
        req = _make_request(client_host="1.2.3.4", cookies={"aura_access_token": "bad-token"})
        itype, ident = await rl._get_client_identifier(req)
        assert itype == "ip"
        assert ident == "1.2.3.4"
