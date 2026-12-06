"""Activity log adapter: actor identity comes from verified JWT and Supabase RLS."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.admin_auth import get_admin_context
from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.activity_logs")
me_router = APIRouter(prefix="/api/v1/me/activity-logs", tags=["activity-logs"])
admin_router = APIRouter(prefix="/api/v1/admin/activity-logs", tags=["admin-activity-logs"])
LOG_COLUMNS = "id,user_id,actor_name,action_type,description,target_type,target_id,created_at"


class ActivityLogCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action_type: str = Field(min_length=1, max_length=80)
    description: str = Field(min_length=1, max_length=1000)
    target_type: str | None = Field(default=None, max_length=80)
    target_id: str | None = Field(default=None, max_length=100)
    # Display-only legacy field; never used for identity or authorization.
    actor_name: str | None = Field(default=None, max_length=120)


def _unavailable() -> HTTPException:
    logger.warning("Supabase activity log operation failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Activity log service is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def record_activity(
    context: AuthenticatedContext,
    *,
    action_type: str,
    description: str,
    target_type: str | None = None,
    target_id: str | None = None,
    actor_id: int | None = None,
    actor_name: str | None = None,
) -> bool:
    """Append an audit row for a server-side action.

    The row must match the production schema exactly: ``user_id`` (bigint,
    NOT NULL), ``actor_name``, ``action_type``, ``description``,
    ``target_type`` and ``target_id``, each with the documented length limit.
    Any other column name is rejected by PostgREST, which used to make the
    audit trail disappear silently while the action itself succeeded.

    Returns ``True`` when the row was written. Failures are logged and
    reported as ``False`` so a caller can decide whether the action itself
    must be rolled back.
    """
    resolved_actor = actor_id
    if resolved_actor is None:
        resolved_actor = context.app_user_id
    if resolved_actor is None:
        try:
            resolved_actor = get_app_user_id(context)
        except HTTPException:
            resolved_actor = None
    if resolved_actor is None:
        logger.warning("Activity log skipped: no verified actor identity")
        return False

    row: dict[str, Any] = {
        "user_id": int(resolved_actor),
        "action_type": (action_type or "").strip()[:80],
        "description": (description or "").strip()[:1000],
    }
    if not row["action_type"] or not row["description"]:
        logger.warning("Activity log skipped: empty action or description")
        return False
    if target_type:
        row["target_type"] = target_type.strip()[:80]
    if target_id:
        row["target_id"] = str(target_id).strip()[:100]
    if actor_name:
        row["actor_name"] = actor_name.strip()[:120]
    try:
        context.database.table("activity_logs").insert(row).execute()
    except Exception as exc:
        logger.warning("Could not write activity log: %s", exc)
        return False
    return True


@me_router.post("", status_code=status.HTTP_201_CREATED)
def create_my_activity_log(
    request: ActivityLogCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Append a log owned by the authenticated actor; caller cannot supply user_id."""

    actor_id = get_app_user_id(context)
    row: dict[str, Any] = {
        "user_id": actor_id,
        "action_type": request.action_type.strip(),
        "description": request.description.strip(),
        "target_type": request.target_type.strip() if request.target_type else None,
        "target_id": request.target_id.strip() if request.target_id else None,
        "actor_name": request.actor_name.strip() if request.actor_name else None,
    }
    if not row["action_type"] or not row["description"]:
        raise HTTPException(status_code=422, detail="Action and description are required.")
    try:
        context.database.table("activity_logs").insert(row).execute()
    except Exception as exc:
        raise _unavailable() from exc
    return {"created": True}


@admin_router.get("")
def list_admin_activity_logs(
    context: AuthenticatedContext = Depends(get_admin_context),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=500),
) -> dict[str, Any]:
    """Read recent staff-visible logs; the caller's JWT and table RLS both apply."""

    start = (page - 1) * page_size
    try:
        result = (
            context.database.table("activity_logs")
            .select(LOG_COLUMNS, count="exact")
            .order("created_at", desc=True)
            .range(start, start + page_size - 1)
            .execute()
        )
    except Exception as exc:
        raise _unavailable() from exc
    rows = result.data or []
    count = int(result.count) if result.count is not None else None
    return {
        "data": rows,
        "pagination": {
            "page": page,
            "page_size": page_size,
            "count": count,
            "has_more": (start + len(rows) < count) if count is not None else len(rows) == page_size,
        },
    }
