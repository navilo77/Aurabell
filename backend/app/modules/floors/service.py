"""Floors service - Floor CRUD and store listing."""

from __future__ import annotations

from datetime import datetime
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import User
from app.core.exceptions import AuthError
from app.modules.floors.schema import (
    FloorCreate,
    FloorDetail,
    FloorRead,
    FloorStoreSummary,
    FloorUpdate,
)


class FloorsService:
    """Floor management and store listing service."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    # ─── Floor CRUD ───────────────────────────────────────────────────────────────

    async def create_floor(self, data: FloorCreate) -> FloorRead:
        """Create a new floor."""
        # Generate slug from name if not provided
        slug = data.slug
        if not slug:
            slug = data.name.lower().replace(" ", "-").replace("_", "-")
            slug = await self._generate_unique_slug(slug)

        # Check if slug already exists
        existing = await self.db.execute(
            text("SELECT id FROM floors WHERE slug = :slug"),
            {"slug": slug},
        )
        if existing.scalar_one_or_none():
            raise AuthError(
                message="Floor with this slug already exists",
                code="CONFLICT",
                status_code=409,
            )

        result = await self.db.execute(
            text(
                "INSERT INTO floors "
                "(name, slug, description, sort_order, is_active) "
                "VALUES (:name, :slug, :description, :sort_order, :is_active) "
                "RETURNING id, name, slug, description, sort_order, is_active, created_at, updated_at"
            ),
            {
                "name": data.name,
                "slug": slug,
                "description": data.description,
                "sort_order": data.sort_order,
                "is_active": True,
            },
        )
        await self.db.commit()

        row = result.mappings().first()
        return FloorRead(
            id=str(row["id"]),
            name=row["name"],
            slug=row["slug"],
            description=row["description"],
            sort_order=row["sort_order"],
            is_active=row["is_active"],
            created_at=str(row["created_at"]),
            updated_at=str(row["updated_at"]),
        )

    async def get_floor(self, floor_id: str) -> FloorRead:
        """Get floor by ID."""
        result = await self.db.execute(
            text(
                "SELECT id, name, slug, description, sort_order, is_active, "
                "created_at, updated_at FROM floors WHERE id = :floor_id"
            ),
            {"floor_id": floor_id},
        )
        row = result.mappings().first()
        if not row:
            raise AuthError(message="Floor not found", code="NOT_FOUND", status_code=404)

        return FloorRead(
            id=str(row["id"]),
            name=row["name"],
            slug=row["slug"],
            description=row["description"],
            sort_order=row["sort_order"],
            is_active=row["is_active"],
            created_at=str(row["created_at"]),
            updated_at=str(row["updated_at"]),
        )

    async def get_floor_by_slug(self, slug: str) -> FloorRead:
        """Get floor by slug."""
        result = await self.db.execute(
            text(
                "SELECT id, name, slug, description, sort_order, is_active, "
                "created_at, updated_at FROM floors WHERE slug = :slug"
            ),
            {"slug": slug},
        )
        row = result.mappings().first()
        if not row:
            raise AuthError(message="Floor not found", code="NOT_FOUND", status_code=404)

        return FloorRead(
            id=str(row["id"]),
            name=row["name"],
            slug=row["slug"],
            description=row["description"],
            sort_order=row["sort_order"],
            is_active=row["is_active"],
            created_at=str(row["created_at"]),
            updated_at=str(row["updated_at"]),
        )

    async def list_floors(
        self,
        page: int = 1,
        per_page: int = 20,
        is_active: bool = True,
        format: str | None = None,
    ):
        """List floors with pagination."""
        where_clauses = []
        params: dict = {}

        if is_active is not None:
            where_clauses.append("is_active = :is_active")
            params["is_active"] = is_active

        where_sql = " AND ".join(where_clauses) if where_clauses else "TRUE"

        # Count total
        count_query = f"SELECT COUNT(*) FROM floors WHERE {where_sql}"
        count_result = await self.db.execute(text(count_query), params)
        total = count_result.scalar() or 0

        # Same filter but qualified with the table alias used in the join query
        aliased_where = where_sql.replace("is_active = :is_active", "f.is_active = :is_active")

        # Fetch floors with store count
        offset = (page - 1) * per_page
        result = await self.db.execute(
            text(
                f"""
                SELECT f.id, f.name, f.slug, f.description, f.sort_order, f.is_active, 
                       f.created_at, f.updated_at,
                       COALESCE(sc.store_count, 0) AS store_count
                FROM floors f
                LEFT JOIN (
                    SELECT floor_id, COUNT(*) AS store_count
                    FROM stores
                    GROUP BY floor_id
                ) sc ON f.id = sc.floor_id
                WHERE {aliased_where}
                ORDER BY f.sort_order, f.created_at
                LIMIT :limit OFFSET :offset
                """
            ),
            {**params, "limit": per_page, "offset": offset},
        )
        rows = result.mappings().all()
        floors = [
            FloorRead(
                id=str(row["id"]),
                name=row["name"],
                slug=row["slug"],
                description=row["description"],
                sort_order=row["sort_order"],
                is_active=row["is_active"],
                created_at=str(row["created_at"]) if row["created_at"] else None,
                updated_at=str(row["updated_at"]) if row["updated_at"] else None,
                store_count=row["store_count"] or 0,
            )
            for row in rows
        ]

        from app.core.pagination import paginate
        return paginate(floors, total, page, per_page, format)

    async def list_floors_admin(
        self,
        page: int = 1,
        per_page: int = 20,
        format: str | None = None,
    ):
        """List all floors (active and inactive) for super_admin."""
        return await self.list_floors(page=page, per_page=per_page, is_active=None, format=format)

    async def update_floor(self, floor_id: str, data: FloorUpdate) -> FloorRead:
        """Update floor."""
        update_data = data.model_dump(exclude_unset=True)
        if not update_data:
            return await self.get_floor(floor_id)

        # If slug is being updated, check uniqueness
        if "slug" in update_data:
            existing = await self.db.execute(
                text("SELECT id FROM floors WHERE slug = :new_slug AND id != :floor_id"),
                {"new_slug": update_data["slug"], "floor_id": floor_id},
            )
            if existing.scalar_one_or_none():
                raise AuthError(
                    message="Floor with this slug already exists",
                    code="CONFLICT",
                    status_code=409,
                )

        update_data["updated_at"] = datetime.utcnow()

        set_clause = ", ".join(f"{key} = :{key}" for key in update_data)
        await self.db.execute(
            text(f"UPDATE floors SET {set_clause} WHERE id = :floor_id"),
            {"floor_id": floor_id, **update_data},
        )
        await self.db.commit()

        return await self.get_floor(floor_id)

    async def _generate_unique_slug(self, base_slug: str) -> str:
        """Generate a unique slug by appending numbers if needed."""
        slug = base_slug
        counter = 1
        while True:
            existing = await self.db.execute(
                text("SELECT id FROM floors WHERE slug = :slug"),
                {"slug": slug},
            )
            if not existing.scalar_one_or_none():
                break
            slug = f"{base_slug}-{counter}"
            counter += 1
        return slug

    # ─── Floor Stores ──────────────────────────────────────────────────────────────

    async def get_floor_stores(
        self,
        slug: str,
        page: int = 1,
        per_page: int = 20,
        format: str | None = None,
    ):
        """Get active stores assigned to a floor."""
        # First verify floor exists and is active
        floor = await self.get_floor_by_slug(slug)
        if not floor.is_active:
            raise AuthError(message="Floor not found", code="NOT_FOUND", status_code=404)

        # Count total
        count_result = await self.db.execute(
            text("SELECT COUNT(*) FROM stores WHERE floor_id = :floor_id AND status = 'active'"),
            {"floor_id": floor.id},
        )
        total = count_result.scalar() or 0

        # Fetch stores
        offset = (page - 1) * per_page
        result = await self.db.execute(
            text(
                """
                SELECT id, name, slug, description, logo_url, primary_color, status
                FROM stores
                WHERE floor_id = :floor_id AND status = 'active'
                ORDER BY created_at
                LIMIT :limit OFFSET :offset
                """
            ),
            {"floor_id": floor.id, "limit": per_page, "offset": (page - 1) * per_page},
        )
        rows = result.mappings().all()
        stores = [
            FloorStoreSummary(
                id=str(row["id"]),
                name=row["name"],
                slug=row["slug"],
                description=row["description"],
                logo_url=row["logo_url"],
                primary_color=row["primary_color"],
                status=row["status"],
            )
            for row in rows
        ]

        from app.core.pagination import paginate
        return paginate(stores, total, page, per_page, None)

    async def get_floor_detail(self, slug: str) -> FloorDetail:
        """Get floor with its active stores (for detail page)."""
        floor = await self.get_floor_by_slug(slug)
        if not floor.is_active:
            raise AuthError(message="Floor not found", code="NOT_FOUND", status_code=404)

        # Get active stores for this floor
        result = await self.db.execute(
            text(
                """
                SELECT id, name, slug, description, logo_url, primary_color, status
                FROM stores
                WHERE floor_id = :floor_id AND status = 'active'
                ORDER BY created_at
                """
            ),
            {"floor_id": floor.id},
        )
        rows = result.mappings().all()
        stores = [
            FloorStoreSummary(
                id=str(row["id"]),
                name=row["name"],
                slug=row["slug"],
                description=row["description"],
                logo_url=row["logo_url"],
                primary_color=row["primary_color"],
                status=row["status"],
            )
            for row in rows
        ]

        return FloorDetail(
            id=floor.id,
            name=floor.name,
            slug=floor.slug,
            description=floor.description,
            sort_order=floor.sort_order,
            is_active=floor.is_active,
            created_at=floor.created_at,
            updated_at=floor.updated_at,
            stores=stores,
        )