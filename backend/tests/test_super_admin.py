"""Tests for the `super_admin` role being usable end-to-end.

Covers:
- The role definition is seeded (migration 014).
- A known development user is seeded with the role (seed.sql, local only).
- Authorization: super_admin reaches super-admin endpoints; normal users are
  blocked; owner/admin roles are unchanged (not merged).
- RLS for super_admin is still present (not weakened).
"""

from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.core.auth import User, get_current_user
from app.core.database import get_db
from app.main import app


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
async def client(db_session):
    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as c:
        yield c
    app.dependency_overrides.clear()


def _auth_as(user: User):
    async def _override_user():
        return user

    app.dependency_overrides[get_current_user] = _override_user


# ─── Seed presence ────────────────────────────────────────────────────────────


@pytest.mark.integration
def test_super_admin_role_seeded(supabase_admin_client) -> None:
    """Migration 014 seeds the super_admin role definition."""
    result = supabase_admin_client.table("roles").select("name").eq("name", "super_admin").execute()
    assert len(result.data) == 1


@pytest.mark.integration
def test_dev_super_admin_user_seeded(supabase_admin_client) -> None:
    """seed.sql creates a known dev user that actually holds super_admin."""
    prof = (
        supabase_admin_client.table("profiles")
        .select("id,email,status")
        .eq("email", "superadmin@aurabell.local")
        .execute()
    )
    assert len(prof.data) == 1
    assert prof.data[0]["status"] == "active"

    user_id = prof.data[0]["id"]
    roles = (
        supabase_admin_client.table("user_roles")
        .select("role_id")
        .eq("user_id", user_id)
        .execute()
    )
    role_ids = {r["role_id"] for r in roles.data}
    sa = (
        supabase_admin_client.table("roles")
        .select("id")
        .eq("name", "super_admin")
        .execute()
    )
    assert sa.data[0]["id"] in role_ids


@pytest.mark.integration
def test_owner_and_admin_roles_unchanged(supabase_admin_client) -> None:
    """owner/admin roles still exist and were not merged into super_admin."""
    result = supabase_admin_client.table("roles").select("name").execute()
    names = {r["name"] for r in result.data}
    assert {"owner", "admin", "super_admin"}.issubset(names)


# ─── Authorization end-to-end ─────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_super_admin_can_reach_admin_endpoint(client) -> None:
    """A super_admin is authorized for the super-admin-only roles endpoint."""
    _auth_as(User(id="sa-1", email="sa@test.com", roles=["super_admin"], store_ids=[]))
    resp = await client.get("/api/v1/admin/roles")
    assert resp.status_code == 200, resp.text
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "roles",
    [
        ["customer"],
        ["store_manager"],
        ["admin"],
        ["owner"],
    ],
)
async def test_non_super_admin_forbidden(client, roles) -> None:
    """Normal/other roles cannot reach the super-admin-only endpoint."""
    _auth_as(User(id="u-1", email="u@test.com", roles=roles, store_ids=["store-a"]))
    resp = await client.get("/api/v1/admin/roles")
    assert resp.status_code == 403


# ─── RLS not weakened ──────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_super_admin_rls_policy_present(db_session) -> None:
    """The floors super_admin RLS policy still exists (authorization enforced)."""
    result = await db_session.execute(
        text(
            "SELECT policyname FROM pg_policies "
            "WHERE tablename = 'floors' AND policyname = 'Floors super_admin all'"
        )
    )
    assert result.scalar_one_or_none() is not None