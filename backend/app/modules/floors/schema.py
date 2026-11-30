"""Floors module schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class FloorCreate(BaseModel):
    """Schema for creating a new floor."""

    name: str = Field(..., min_length=1, max_length=150)
    slug: str | None = Field(None, min_length=1, max_length=150)
    description: str | None = None
    sort_order: int = Field(default=0, ge=0)


class FloorRead(BaseModel):
    """Schema for returning floor data."""

    id: str
    name: str
    slug: str
    description: str | None = None
    sort_order: int
    is_active: bool
    created_at: str | None = None
    updated_at: str | None = None
    store_count: int = 0


class FloorUpdate(BaseModel):
    """Schema for updating a floor."""

    name: str | None = Field(None, min_length=1, max_length=150)
    slug: str | None = Field(None, min_length=1, max_length=150)
    description: str | None = None
    sort_order: int | None = Field(None, ge=0)
    is_active: bool | None = None


class FloorStoreSummary(BaseModel):
    """Schema for store summary within a floor."""

    id: str
    name: str
    slug: str
    description: str | None = None
    logo_url: str | None = None
    primary_color: str | None = None
    status: str


class FloorDetail(FloorRead):
    """Floor detail with nested stores."""

    stores: list[FloorStoreSummary] = []