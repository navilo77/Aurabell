"""Health JWKS content-check unit tests (mocked HTTP, no live stack).

Covers Revision 2 Correction 3: keys non-empty, expected EC key with
alg=ES256 + kid present, expected-kid match, fetch failure -> not ready.
"""

import asyncio

import httpx
import pytest

import app.modules.health.router as health_mod
from app.core.config import settings
from app.modules.health.router import ready

EC_KEY = {
    "kty": "EC",
    "alg": "ES256",
    "crv": "P-256",
    "use": "sig",
    "kid": "test-kid-1",
    "x": "x-value",
    "y": "y-value",
}
OCT_KEY = {"kty": "oct", "k": "b2N0LW1hdGVyaWFs"}


class _FakeResp:
    def __init__(self, payload=None, exc=None):
        self._payload = payload
        self._exc = exc

    def raise_for_status(self):
        if self._exc:
            raise self._exc

    def json(self):
        return self._payload


class _FakeClient:
    def __init__(self, resp=None, exc=None):
        self._resp = resp
        self._exc = exc

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def get(self, url):
        if self._exc:
            raise self._exc
        return self._resp


class _FakeSession:
    async def execute(self, *a, **k):
        raise RuntimeError("no db in unit test")


class _FakeSessionCM:
    async def __aenter__(self):
        return _FakeSession()

    async def __aexit__(self, *a):
        return False


@pytest.fixture(autouse=True)
def _health_env(monkeypatch):
    monkeypatch.setattr(settings, "SUPABASE_URL", "http://kong:8000")
    monkeypatch.setattr(settings, "REDIS_URL", None)
    monkeypatch.setattr(settings, "JWKS_EXPECTED_KID", None)
    monkeypatch.setattr(
        health_mod, "async_session_factory", lambda: _FakeSessionCM()
    )


def _run_ready(monkeypatch, payload=None, exc=None, expected_kid=None):
    monkeypatch.setattr(settings, "JWKS_EXPECTED_KID", expected_kid)
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        lambda *a, **k: _FakeClient(resp=_FakeResp(payload=payload), exc=exc),
    )
    return asyncio.run(ready())


def test_valid_ec_jwks_ok(monkeypatch):
    body = _run_ready(
        monkeypatch,
        payload={"keys": [EC_KEY, OCT_KEY]},
        expected_kid="test-kid-1",
    )
    assert body["checks"]["supabase_jwks"] == "ok"


def test_valid_ec_jwks_ok_without_expected_kid(monkeypatch):
    body = _run_ready(monkeypatch, payload={"keys": [EC_KEY]})
    assert body["checks"]["supabase_jwks"] == "ok"


def test_empty_keys_degraded(monkeypatch):
    body = _run_ready(monkeypatch, payload={"keys": []})
    assert body["checks"]["supabase_jwks"].startswith("error:")
    assert body["status"] == "degraded"


def test_oct_only_keys_no_ec(monkeypatch):
    body = _run_ready(monkeypatch, payload={"keys": [OCT_KEY]})
    assert body["checks"]["supabase_jwks"] == "error:NoEcKey"


def test_ec_wrong_alg_rejected(monkeypatch):
    bad = dict(EC_KEY, alg="HS256")
    body = _run_ready(monkeypatch, payload={"keys": [bad]})
    assert body["checks"]["supabase_jwks"] == "error:NoEcKey"


def test_ec_missing_kid_rejected(monkeypatch):
    bad = {k: v for k, v in EC_KEY.items() if k != "kid"}
    body = _run_ready(monkeypatch, payload={"keys": [bad]})
    assert body["checks"]["supabase_jwks"] == "error:NoEcKey"


def test_kid_mismatch_rejected(monkeypatch):
    body = _run_ready(
        monkeypatch,
        payload={"keys": [EC_KEY]},
        expected_kid="some-other-kid",
    )
    assert body["checks"]["supabase_jwks"] == "error:KidMismatch"


def test_fetch_failure_not_ok(monkeypatch):
    body = _run_ready(
        monkeypatch, exc=httpx.ConnectError("refused", request=None)
    )
    assert body["checks"]["supabase_jwks"].startswith("error:")
    assert body["status"] == "degraded"
