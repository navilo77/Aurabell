"""User-scoped idempotency middleware tests (BE-05).

Covers:
- Two different users with the same Idempotency-Key + body get separate
  responses (no cross-user cache leakage).
- Lookup/insert params include user_id.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from starlette.responses import Response

from app.core.idempotency import IdempotencyMiddleware


class FakeResult:
    def __init__(self, row):
        self._row = row

    def fetchone(self):
        return self._row


USER_BY_TOKEN = {"tok-user-a": "user-a", "tok-user-b": "user-b"}


def _make_request(user_id, key="k1", body=b'{"qty":1}'):
    request = MagicMock()
    request.method = "POST"
    request.headers.get = MagicMock(return_value=key)
    request.body = AsyncMock(return_value=body)
    request.url.path = "/api/v1/cart/1/items"
    request.cookies.get = MagicMock(
        side_effect=lambda k, default=None: {"aura_access_token": f"tok-{user_id}"}.get(k, default)
    )
    return request


def _make_response(body: bytes = b'{"id":"fresh"}'):
    response = MagicMock(spec=Response)
    response.status_code = 200
    response.body = body
    response.body_iterator = AsyncMock(return_value=iter([body]))
    response.headers = {}
    response.media_type = "application/json"
    return response


@pytest.mark.asyncio
async def test_different_users_same_key_get_separate_responses():
    """User-a has a cached entry; user-b with same key must NOT receive it."""
    session = MagicMock()

    def execute_side_effect(*args, **kwargs):
        params = args[1] if args and len(args) > 1 else kwargs
        sql = str(args[0]) if args else ""
        uid = params.get("user_id")
        if "SELECT" in sql:
            if uid == "user-a":
                # User-a already has a completed cached entry
                return FakeResult(("completed", '{"id":"cached-A"}', "hash-abc", None))
            return FakeResult(None)
        # INSERT / UPDATE
        return FakeResult(None)

    session.execute = AsyncMock(side_effect=execute_side_effect)
    session.commit = AsyncMock()

    call_next_a = AsyncMock(return_value=None)  # not used; user-a served from cache
    call_next_b = AsyncMock(return_value=_make_response(b'{"id":"fresh-B"}'))

    with patch("app.core.idempotency.async_session_factory") as mock_factory, patch(
        "app.core.idempotency.verify_token",
        new=AsyncMock(side_effect=lambda t: {"sub": USER_BY_TOKEN[t]}),
    ), patch("app.core.idempotency._compute_request_hash", return_value="hash-abc"):
        mock_factory.return_value.__aenter__ = AsyncMock(return_value=session)
        mock_factory.return_value.__aexit__ = AsyncMock(return_value=None)
        middleware = IdempotencyMiddleware(MagicMock())

        # User-a → cache hit
        resp_a = await middleware.dispatch(_make_request("user-a"), call_next_a)
        # User-b same key → cache miss (different user_id), executes fresh
        resp_b = await middleware.dispatch(_make_request("user-b"), call_next_b)

    assert resp_a.status_code == 200
    assert resp_a.body == b'{"id":"cached-A"}'
    assert resp_b.status_code == 200
    assert resp_b.body == b'{"id":"fresh-B"}'
    assert resp_a.body != resp_b.body

    # User-b's lookup must have used user_id=user-b (not user-a)
    select_calls = [
        c for c in session.execute.call_args_list if "SELECT" in str(c.args[0])
    ]
    assert any(c.args[1].get("user_id") == "user-b" for c in select_calls)
    # User-b executed the endpoint (not served from cache)
    call_next_b.assert_awaited_once()
