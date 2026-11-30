"""Floors router - Public floor discovery and Admin floor management."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import User, require_role
from app.core.database import get_db
from app.core.exceptions import AuthError
from app.modules.floors.schema import (
    FloorCreate,
    FloorDetail,
    FloorRead,
    FloorUpdate,
)
from app.modules.floors.service import FloorsService

# Public endpoints for floor discovery
public_router = APIRouter(prefix="/floors", tags=["Public - Floors"])

# Admin endpoints for floor management
admin_router = APIRouter(prefix="/admin/floors", tags=["Admin - Floors"])


def get_floors_service(db: AsyncSession = Depends(get_db)):
    return FloorsService(db)


# ─── Public Floor Discovery ─────────────────────────────────────────────────────


@public_router.get(
    "",
    summary="List all active floors",
)
async def list_floors(
    page: int = Query(default=1, ge=1, description="Page number"),
    per_page: int = Query(default=20, ge=1, le=100, description="Items per page"),
    format: str | None = Query(None, description="Response format: 'v2' for paginated {data, meta}"),
    service: FloorsService = Depends(get_floors_service),
):
    """List all active floors with pagination."""
    try:
        return await service.list_floors(page=page, per_page=per_page, is_active=True, format=format)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e


@public_router.get(
    "/{slug}",
    response_model=None,  # FloorDetail is not always needed; use dict
    summary="Get floor detail with stores",
)
async def get_floor_detail(
    slug: str = Path(..., description="Floor slug"),
    service: FloorsService = Depends(get_floors_service),
):
    """Get floor detail with its active stores."""
    try:
        return await service.get_floor_detail(slug)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e


@public_router.get(
    "/{slug}/stores",
    summary="List active stores in a floor",
)
async def list_floor_stores(
    slug: str = Path(..., description="Floor slug"),
    page: int = Query(default=1, ge=1, description="Page number"),
    per_page: int = Query(default=20, ge=1, le=100, description="Items per page"),
    service: FloorsService = Depends(get_floors_service),
):
    """List active stores assigned to a floor."""
    try:
        return await service.get_floor_stores(slug, page=page, per_page=per_page)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e


# ─── Admin Floor Management ─────────────────────────────────────────────────────


@admin_router.get(
    "",
    response_model=None,
    summary="List all floors (admin - includes inactive)",
)
async def list_floors_admin(
    page: int = Query(default=1, ge=1, description="Page number"),
    per_page: int = Query(default=20, ge=1, le=100, description="Items per page"),
    format: str | None = Query(None, description="Response format: 'v2' for paginated {data, meta}"),
    service: FloorsService = Depends(get_floors_service),
    user=Depends(require_role("super_admin")),
):
    """List all floors including inactive (super_admin only)."""
    try:
        return await service.list_floors_admin(page=page, per_page=per_page, format=format)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e


@admin_router.post(
    "",
    response_model=None,
    status_code=status.HTTP_201_CREATED,
    responses={
        409: {"description": "Floor with this slug already exists"},
        400: {"description": "Invalid floor data"},
    },
    summary="Create a new floor",
)
async def create_floor(
    data: FloorCreate,
    service: FloorsService = Depends(get_floors_service),
    user=Depends(require_role("super_admin")),
):
    """Create a new floor (super_admin only)."""
    try:
        return await service.create_floor(data)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e


@admin_router.get(
    "/{floor_id}",
    response_model=None,
    summary="Get floor by ID (admin)",
)
async def get_floor(
    floor_id: str = Path(..., description="Floor UUID"),
    service: FloorsService = Depends(get_floors_service),
    user=Depends(require_role("super_admin")),
):
    """Get a floor by ID (admin view)."""
    try:
        return await service.get_floor(floor_id)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e


@admin_router.patch(
    "/{floor_id}",
    response_model=None,
    summary="Update floor",
)
async def update_floor(
    floor_id: str = Path(..., description="Floor UUID"),
    data: FloorUpdate = ...,
    service: FloorsService = Depends(get_floors_service),
    user=Depends(require_role("super_admin")),
):
    """Update a floor (super_admin only). Supports deactivation via is_active=false."""
    try:
        return await service.update_floor(floor_id, data)
    except AuthError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={"detail": e.message, "code": e.code},
        ) from e