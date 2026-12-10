"""Participant-scoped survey scheduling and status transitions."""

from __future__ import annotations

import logging
import secrets
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.surveys")
router = APIRouter(prefix="/api/v1/surveys", tags=["surveys"])
SURVEY_COLUMNS = (
    "id,kost_id,pencari_id,owner_id,jadwal,catatan,status,alasan,slot_id,qr_token,"
    "qr_issued_at,checked_in_at,created_at,updated_at"
)
SURVEY_SLOT_COLUMNS = "id,owner_id,kost_id,starts_at,ends_at,is_active,created_at,updated_at"


class SurveyCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(gt=0)
    jadwal: datetime | None = None
    slot_id: int | None = Field(default=None, gt=0)
    catatan: str | None = Field(default=None, max_length=2000)

    @field_validator("jadwal")
    @classmethod
    def require_future_timezone_aware_schedule(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return value
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("jadwal must include a timezone")
        if value.astimezone(timezone.utc) <= datetime.now(timezone.utc):
            raise ValueError("jadwal must be in the future")
        return value

    @model_validator(mode="after")
    def require_schedule_or_slot(self) -> "SurveyCreate":
        if self.jadwal is None and self.slot_id is None:
            raise ValueError("jadwal or slot_id is required")
        return self


class SurveyStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["DIKONFIRMASI", "DITOLAK", "DIBATALKAN", "SELESAI"]
    alasan: str | None = Field(default=None, max_length=2000)


class SurveySlotCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(gt=0)
    starts_at: datetime
    ends_at: datetime

    @field_validator("starts_at", "ends_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("slot times must include a timezone")
        return value

    @model_validator(mode="after")
    def require_valid_future_range(self) -> "SurveySlotCreate":
        if self.starts_at.astimezone(timezone.utc) <= datetime.now(timezone.utc):
            raise ValueError("slot start must be in the future")
        if self.ends_at <= self.starts_at:
            raise ValueError("slot end must be after its start")
        return self


class SurveySlotUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool


class SurveyCheckIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    qr_token: str = Field(min_length=16, max_length=256)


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


def _owner_kost_or_404(kost_id: int, owner_id: int, context: AuthenticatedContext) -> None:
    try:
        rows = (
            context.database.table("kosts")
            .select("id")
            .eq("id", kost_id)
            .eq("owner_id", owner_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="Kost not found for this owner.")


@router.get("/slots")
def list_survey_slots(
    kost_id: int = Query(ge=1),
    include_inactive: bool = Query(default=False),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, list[dict[str, Any]]]:
    """List future slots for one kost; inactive slots are visible only to the kost owner."""
    if include_inactive:
        _owner_kost_or_404(kost_id, get_app_user_id(context), context)
    try:
        query = (
            context.database.table("owner_survey_slots")
            .select(SURVEY_SLOT_COLUMNS)
            .eq("kost_id", kost_id)
        )
        if not include_inactive:
            query = query.eq("is_active", True)
        rows = (
            query.gt("starts_at", datetime.now(timezone.utc).isoformat())
            .order("starts_at")
            .limit(100)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    return {"data": rows}


@router.post("/slots", status_code=status.HTTP_201_CREATED)
def create_survey_slot(
    request: SurveySlotCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, dict[str, Any]]:
    """Create an availability slot for a kost owned by the authenticated caller."""
    owner_id = get_app_user_id(context)
    _owner_kost_or_404(request.kost_id, owner_id, context)
    payload = {
        "owner_id": owner_id,
        "kost_id": request.kost_id,
        "starts_at": request.starts_at.astimezone(timezone.utc).isoformat(),
        "ends_at": request.ends_at.astimezone(timezone.utc).isoformat(),
        "is_active": True,
    }
    try:
        rows = (
            context.database.table("owner_survey_slots")
            .insert(payload)
            .select(SURVEY_SLOT_COLUMNS)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise _unavailable()
    return {"data": rows[0]}


@router.patch("/slots/{slot_id}")
def update_survey_slot(
    request: SurveySlotUpdate,
    slot_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, dict[str, Any]]:
    """Activate or deactivate one slot owned by the authenticated caller."""
    owner_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("owner_survey_slots")
            .update({"is_active": request.is_active, "updated_at": datetime.now(timezone.utc).isoformat()})
            .eq("id", slot_id)
            .eq("owner_id", owner_id)
            .select(SURVEY_SLOT_COLUMNS)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="Survey slot not found.")
    return {"data": rows[0]}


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
        schedule = request.jadwal
        if request.slot_id is not None:
            slots = (
                context.database.table("owner_survey_slots")
                .select("id,kost_id,owner_id,starts_at,ends_at,is_active")
                .eq("id", request.slot_id)
                .eq("kost_id", request.kost_id)
                .eq("owner_id", owner_id)
                .eq("is_active", True)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not slots:
                raise HTTPException(status_code=404, detail="Survey slot not found or unavailable.")
            slot_start = datetime.fromisoformat(str(slots[0]["starts_at"]).replace("Z", "+00:00"))
            if slot_start <= datetime.now(timezone.utc):
                raise HTTPException(status_code=409, detail="This survey slot has already passed.")
            schedule = slot_start
        if schedule is None:
            raise HTTPException(status_code=422, detail="A survey schedule is required.")
        payload = {
            "kost_id": request.kost_id,
            "owner_id": owner_id,
            "pencari_id": user_id,
            "jadwal": schedule.astimezone(timezone.utc).isoformat(),
            "catatan": request.catatan.strip() if request.catatan and request.catatan.strip() else None,
            "status": "MENUNGGU",
        }
        if request.slot_id is not None:
            payload["slot_id"] = request.slot_id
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
            raise HTTPException(status_code=409, detail="This survey or survey slot is no longer available.") from exc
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
            .select("id,owner_id,slot_id,qr_token")
            .eq("id", survey_id)
            .or_(f"pencari_id.eq.{user_id},owner_id.eq.{user_id}")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not existing:
            raise HTTPException(status_code=404, detail="Survey not found.")
        if (
            request.status == "DIKONFIRMASI"
            and int(existing[0]["owner_id"]) == user_id
            and existing[0].get("slot_id") is not None
            and not existing[0].get("qr_token")
        ):
            payload["qr_token"] = secrets.token_urlsafe(32)
            payload["qr_issued_at"] = datetime.now(timezone.utc).isoformat()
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


@router.post("/check-in")
def check_in_survey(
    request: SurveyCheckIn,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, dict[str, Any]]:
    """Mark one confirmed slot-backed survey as present using its opaque QR token."""
    owner_id = get_app_user_id(context)
    try:
        existing = (
            context.database.table("survey_requests")
            .select("id")
            .eq("qr_token", request.qr_token)
            .eq("owner_id", owner_id)
            .eq("status", "DIKONFIRMASI")
            .is_("checked_in_at", "null")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not existing:
            raise HTTPException(status_code=404, detail="A valid unchecked survey ticket was not found.")
        rows = (
            context.database.table("survey_requests")
            .update({"checked_in_at": datetime.now(timezone.utc).isoformat()})
            .eq("id", existing[0]["id"])
            .eq("owner_id", owner_id)
            .is_("checked_in_at", "null")
            .select(SURVEY_COLUMNS)
            .limit(1)
            .execute()
            .data
            or []
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=409, detail="This survey has already been checked in.")
    return {"data": _view(rows, owner_id, context)[0]}
