"""Admin-only analytics aggregates backed by caller JWT and Supabase RLS."""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.admin_auth import get_admin_management_context
from app.auth import AuthenticatedContext

logger = logging.getLogger("carikostkita_api.admin_analytics")
router = APIRouter(prefix="/api/v1/admin/analytics", tags=["admin-analytics"])
FUNNEL_EVENTS = ("search", "view_detail", "chat_start", "survey_request", "favorite_add")


def _unavailable() -> HTTPException:
    logger.warning("Admin crash report count failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Admin analytics is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("/funnel")
def read_admin_funnel(
    days: int = Query(default=30, ge=1, le=365),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Count allowlisted product events only within the caller's RLS visibility."""
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    try:
        counts = []
        for event in FUNNEL_EVENTS:
            result = (
                context.database.table("app_events")
                .select("id", count="exact", head=True)
                .eq("event", event)
                .gte("created_at", cutoff)
                .execute()
            )
            if result.count is None:
                raise RuntimeError("Exact event count was not returned.")
            counts.append({"event": event, "total": int(result.count)})
    except Exception as exc:
        raise _unavailable() from exc
    return {
        "data": counts,
        "days": days,
        "scope": "visible_to_authorized_admin_under_rls",
    }


@router.get("/crashes")
def read_recent_crash_count(
    days: int = Query(default=7, ge=1, le=365),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Return an exact aggregate only; crash messages and stack traces stay private."""
    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    try:
        result = (
            context.database.table("crash_reports")
            .select("id", count="exact", head=True)
            .gte("created_at", cutoff)
            .execute()
        )
        if result.count is None:
            raise RuntimeError("Exact row count was not returned.")
    except Exception as exc:
        raise _unavailable() from exc
    return {
        "data": {"count": int(result.count), "days": days},
        "scope": "visible_to_authorized_admin_under_rls",
    }
