"""Read-only admin advertisement inventory using admin JWT and Supabase RLS."""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.admin_auth import get_admin_management_context
from app.auth import AuthenticatedContext

logger = logging.getLogger("carikostkita_api.admin_ads")
router = APIRouter(prefix="/api/v1/admin/ads", tags=["admin-ads"])
ADMIN_AD_COLUMNS = "id,title,image_url,target_url,start_date,end_date,is_active,impressions,clicks,created_at,updated_at"


class AdCreate(BaseModel):
    title: str = Field(min_length=3, max_length=150)
    image_url: str
    target_url: str
    platform: str = "Website"
    ad_type: str = "Banner"
    position: str = "Top"
    start_date: str | date | None = None
    end_date: str | date | None = None
    is_active: bool = True


class AdUpdate(BaseModel):
    title: str | None = None
    image_url: str | None = None
    target_url: str | None = None
    platform: str | None = None
    ad_type: str | None = None
    position: str | None = None
    start_date: str | date | None = None
    end_date: str | date | None = None
    is_active: bool | None = None


def _unavailable() -> HTTPException:
    logger.warning("Supabase admin ads query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Advertisement data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def list_admin_ads(
    context: AuthenticatedContext = Depends(get_admin_management_context),
    q: str | None = Query(default=None, max_length=100),
    is_active: bool | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """Return only verified advertisement columns; authorization and rows obey RLS."""

    query = context.database.table("advertisements").select(ADMIN_AD_COLUMNS)
    if is_active is not None:
        query = query.eq("is_active", is_active)
    if q and q.strip():
        keyword = q.strip().replace("%", "\\%").replace("_", "\\_")
        query = query.ilike("title", f"%{keyword}%")
    start = (page - 1) * page_size
    try:
        rows = query.order("created_at", desc=True).range(start, start + page_size).execute().data or []
    except Exception as exc:
        raise _unavailable() from exc
    has_more = len(rows) > page_size
    return {
        "data": rows[:page_size],
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_admin_ad(
    payload: AdCreate,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Create a new advertisement record in PostgreSQL."""
    data = payload.model_dump(exclude_none=True)
    if not data.get("start_date"):
        data["start_date"] = date.today().isoformat()
    elif hasattr(data["start_date"], "isoformat"):
        data["start_date"] = data["start_date"].isoformat()
    if not data.get("end_date"):
        data["end_date"] = (date.today() + timedelta(days=30)).isoformat()
    elif hasattr(data["end_date"], "isoformat"):
        data["end_date"] = data["end_date"].isoformat()

    try:
        res = context.database.table("advertisements").insert(data).execute()
        return {"data": res.data[0] if res.data else None}
    except Exception as exc:
        logger.error("Failed to create advertisement: %s", exc)
        raise _unavailable() from exc


@router.patch("/{ad_id}")
def update_admin_ad(
    ad_id: int,
    payload: AdUpdate,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Update an existing advertisement record."""
    data = payload.model_dump(exclude_none=True)
    if "start_date" in data and hasattr(data["start_date"], "isoformat"):
        data["start_date"] = data["start_date"].isoformat()
    if "end_date" in data and hasattr(data["end_date"], "isoformat"):
        data["end_date"] = data["end_date"].isoformat()

    try:
        res = context.database.table("advertisements").update(data).eq("id", ad_id).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Iklan tidak ditemukan.")
        return {"data": res.data[0]}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to update advertisement: %s", exc)
        raise _unavailable() from exc


@router.delete("/{ad_id}")
def delete_admin_ad(
    ad_id: int,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Delete an advertisement record."""
    try:
        context.database.table("advertisements").delete().eq("id", ad_id).execute()
        return {"message": "Iklan berhasil dihapus.", "deleted_id": ad_id}
    except Exception as exc:
        logger.error("Failed to delete advertisement: %s", exc)
        raise _unavailable() from exc
