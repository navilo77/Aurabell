"""Regression tests for P-20: cart router must use the User model, not dict access.

Before the fix, endpoints did ``user["id"]`` which raised
``TypeError: 'User' object is not subscriptable`` (HTTP 500) for logged-in users.
"""

from unittest.mock import AsyncMock, MagicMock

import pytest

from app.core.auth import User
from app.modules.cart.router import get_or_create_cart


def _user() -> User:
    return User(id="user-123", email="a@b.com", roles=["customer"], store_ids=[])


@pytest.mark.asyncio
async def test_get_or_create_cart_with_user_model() -> None:
    """Authenticated user (User model) → service receives user_id string, no 500."""
    user = _user()
    service = MagicMock()
    service.get_or_create_cart = AsyncMock(return_value={"id": "cart-1"})

    result = await get_or_create_cart(session_id=None, service=service, user=user)

    service.get_or_create_cart.assert_awaited_once_with(user_id="user-123", session_id=None)
    assert result == {"id": "cart-1"}


@pytest.mark.asyncio
async def test_get_or_create_cart_guest() -> None:
    """Guest (user=None) → service receives user_id=None."""
    service = MagicMock()
    service.get_or_create_cart = AsyncMock(return_value={"id": "cart-1"})

    result = await get_or_create_cart(session_id="sess-1", service=service, user=None)

    service.get_or_create_cart.assert_awaited_once_with(user_id=None, session_id="sess-1")
    assert result == {"id": "cart-1"}