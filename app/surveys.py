"""Participant-scoped survey scheduling and status transitions."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.surveys")
router = APIRouter(prefix="/api/v1/surveys", tags=["surveys"])
SURVEY_COLUMNS = (
    "id,kost_id,pencari_id,owner_id,jadwal,catatan,status,alasan,created_at,updated_at"
)


class SurveyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(gt=0)
    jadwal: datetime
    catatan: str | None = Field(default=None, max_length=2000)

    @field_validator("jadwal")
    @classmethod
    def require_future_timezone_aware_schedule(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("jadwal must include a timezone")
        if value.astimezone(timezone.utc) <= datetime.now(timezone.utc):
            raise ValueError("jadwal must be in the future")
        return value


class SurveyStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["DIKONFIRMASI", "DITOLAK", "DIBATALKAN", "SELESAI"]
    alasan: str | None = Field(default=None, max_length=2000)


def _unavailable() -> HTTPException:
    logger.warning("Supabase survey request failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Survey data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def _view(rows: list[dict[str, Any]], user_id: int, context: AuthenticatedContext) -> list[dict[str, Any]]:
    if not rows:
        return rows
    kost_ids = sorted({int(row["kost_id"]) for row in rows if row.get("kost_id") is not None})
    kost_names: dict[int, str] = {}
    if kost_ids:
        try:
            kosts = context.database.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            kost_names = {int(row["id"]): row["name"] for row in kosts if row.get("name")}
        except Exception:
            logger.info("Optional survey listing-name enrichment unavailable")
    for row in rows:
        row["nama_kost"] = kost_names.get(int(row["kost_id"])) if row.get("kost_id") is not None else None
        row["viewer_role"] = "seeker" if int(row["pencari_id"]) == user_id else "owner"
    return rows


@router.get("")
def list_surveys(
    context: AuthenticatedContext = Depends(get_authenticated_context),
    scope: Literal["seeker", "owner", "all"] = Query(default="all"),
    kost_id: int | None = Query(default=None, ge=1),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> dict[str, Any]:
    """List only rows RLS exposes to the verified caller; scope never accepts a user ID."""
    user_id = get_app_user_id(context)
    start = (page - 1) * page_size
    try:
        query = context.database.table("survey_requests").select(SURVEY_COLUMNS)
        if scope == "seeker":
            query = query.eq("pencari_id", user_id)
        elif scope == "owner":
            query = query.eq("owner_id", user_id)
        else:
            query = query.or_(f"pencari_id.eq.{user_id},owner_id.eq.{user_id}")
        if kost_id is not None:
            query = query.eq("kost_id", kost_id)
        rows = (
            query.order("jadwal", desc=True, nullsfirst=False)
            .order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    has_more = len(rows) > page_size
    return {
        "data": _view(rows[:page_size], user_id, context),
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/eligibility/{kost_id}")
def survey_review_eligibility(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Return whether the authenticated seeker completed a survey for this kost."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("survey_requests")
            .select("id")
            .eq("kost_id", kost_id)
            .eq("pencari_id", user_id)
            .eq("status", "SELESAI")
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    return {"eligible": bool(rows)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_survey(
    request: SurveyCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a survey as the verified seeker; owner ID is read from the approved kost."""
    user_id = get_app_user_id(context)
    try:
        kosts = (
            context.database.table("kosts")
            .select("id,owner_id,verification_status,status")
            .eq("id", request.kost_id)
            .eq("verification_status", "APPROVED")
            .neq("status", "TIDAK_AKTIF")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not kosts:
            raise HTTPException(status_code=404, detail="Kost not found or unavailable.")
        owner_id = int(kosts[0]["owner_id"])
        if owner_id == user_id:
            raise HTTPException(status_code=403, detail="You cannot request a survey for your own kost.")
        blocked = (
            context.database.table("user_blocks")
            .select("id")
            .or_(f"and(blocker_id.eq.{user_id},blocked_id.eq.{owner_id}),and(blocker_id.eq.{owner_id},blocked_id.eq.{user_id})")
            .limit(1)
            .execute()
            .data
            or []
        )
        if blocked:
            raise HTTPException(status_code=403, detail="Survey requests are unavailable for this user pair.")
        payload = {
            "kost_id": request.kost_id,
            "owner_id": owner_id,
            "pencari_id": user_id,
            "jadwal": request.jadwal.astimezone(timezone.utc).isoformat(),
            "catatan": request.catatan.strip() if request.catatan and request.catatan.strip() else None,
            "status": "MENUNGGU",
        }
        rows = (
            context.database.table("survey_requests")
            .insert(payload)
            .select(SURVEY_COLUMNS)
            .limit(1)
            .execute()
            .data
            or []
        )
    except HTTPException:
        raise
    except Exception as exc:
        if getattr(exc, "code", None) == "23505":
            raise HTTPException(status_code=409, detail="An active survey request already exists for this kost.") from exc
        raise _unavailable() from exc
    if not rows:
        raise _unavailable()
    return {"data": _view(rows, user_id, context)[0]}


@router.patch("/{survey_id}")
def update_survey_status(
    request: SurveyStatusUpdate,
    survey_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update status only; database trigger validates participant-specific transitions."""
    user_id = get_app_user_id(context)
    payload: dict[str, Any] = {"status": request.status}
    if request.alasan is not None:
        payload["alasan"] = request.alasan.strip() or None
    try:
        existing = (
            context.database.table("survey_requests")
            .select("id")
            .eq("id", survey_id)
            .or_(f"pencari_id.eq.{user_id},owner_id.eq.{user_id}")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Survey not found.")
        rows = (
            context.database.table("survey_requests")
            .update(payload)
            .eq("id", survey_id)
            .select(SURVEY_COLUMNS)
            .limit(1)
            .execute()
            .data
            or []
        )
    except HTTPException:
        raise
    except Exception as exc:
        code = getattr(exc, "code", None)
        if code == "42501":
            raise HTTPException(status_code=403, detail="This survey status transition is not allowed.") from exc
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="Survey not found.")
    return {"data": _view(rows, user_id, context)[0]}
