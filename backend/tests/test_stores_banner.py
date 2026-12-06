"""Regression tests for the PUT /stores/{store_id}/banner endpoint.

These exercise the HTTP route (not just the service) so a regression of the
router's DB-session dependency wiring is caught. The original defect assigned
``db = get_db`` (the dependency function) and then called ``await db.execute``,
producing a runtime 500. The endpoint must obtain a real AsyncSession via
``Depends(get_db)``.
"""

from __future__ import annotations

from uuid import uuid4

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core.auth import User
from app.core.database import get_db
from app.main import app
from app.modules.stores.schema import StoreCreate
from app.modules.stores.service import StoresService


def _suffix() -> str:
    return uuid4().hex[:8]


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def client(db_session):
    """AsyncClient bound to the test DB session, bypassing real auth."""

    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as c:
        yield c
    app.dependency_overrides.clear()


def _auth_as(user: User):
    from app.core.auth import get_current_user

    async def _override_user():
        return user

    app.dependency_overrides[get_current_user] = _override_user


@pytest.mark.asyncio
async def test_update_banner_success(client, db_session):
    """Authorized super_admin update succeeds and persists banner_url (regression)."""
    service = StoresService(db_session)
    store = await service.create_store(
        StoreCreate(name=f"Banner Store {_suffix()}", status="active", floor_id="5c03b650-0f37-4a89-83f3-0a2be2cedcf5")
    )

    _auth_as(User(id="sa-1", email="sa@test.com", roles=["super_admin"], store_ids=[]))

    url = "https://cdn.example.com/banner.png"
    resp = await client.put(f"/api/v1/stores/{store.id}/banner", json={"banner_url": url})

    assert resp.status_code == 200, resp.text
    assert resp.json()["id"] == store.id

    row = await db_session.execute(
        text("SELECT banner_url FROM stores WHERE id = :sid"), {"sid": store.id}
    )
    assert row.scalar_one() == url


@pytest.mark.asyncio
async def test_update_banner_store_manager_without_access_forbidden(client, db_session):
    """Store manager not owning the store is rejected with 403 (unchanged)."""
    service = StoresService(db_session)
    store = await service.create_store(
        StoreCreate(name=f"Banner Store {_suffix()}", status="active", floor_id="5c03b650-0f37-4a89-83f3-0a2be2cedcf5")
    )

    _auth_as(
        User(id="sm-1", email="sm@test.com", roles=["store_manager"], store_ids=["other-store"])
    )

    resp = await client.put(
        f"/api/v1/stores/{store.id}/banner",
        json={"banner_url": "https://cdn.example.com/banner.png"},
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_update_banner_invalid_url_rejected(client, db_session):
    """Invalid banner URL is rejected before persistence (422 schema validation)."""
    service = StoresService(db_session)
    store = await service.create_store(
        StoreCreate(name=f"Banner Store {_suffix()}", status="active", floor_id="5c03b650-0f37-4a89-83f3-0a2be2cedcf5")
    )

    _auth_as(User(id="sa-1", email="sa@test.com", roles=["super_admin"], store_ids=[]))

    resp = await client.put(
        f"/api/v1/stores/{store.id}/banner", json={"banner_url": "not-a-url"}
    )
    assert resp.status_code == 422

    row = await db_session.execute(
        text("SELECT banner_url FROM stores WHERE id = :sid"), {"sid": store.id}
    )
    assert row.scalar_one() is None