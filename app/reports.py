"""Authenticated kost-report submission using the production reports schema."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.reports")
router = APIRouter(prefix="/api/v1/reports", tags=["reports"])
REPORT_COLUMNS = "id,kost_id,reporter_id,reason,description,status,created_at,updated_at"


class ReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(gt=0)
    reason: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=4000)


def _unavailable() -> HTTPException:
    logger.warning("Supabase report submission failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Report submission is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.post("", status_code=status.HTTP_201_CREATED)
def create_report(
    request: ReportCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Submit a report against an existing listing; reporter identity is server-derived."""

    reporter_id = get_app_user_id(context)
    reason = request.reason.strip()
    description = request.description.strip()
    if not reason or not description:
        raise HTTPException(status_code=422, detail="Reason and description cannot be blank.")
    try:
        kosts = (
            context.database.table("kosts")
            .select("id")
            .eq("id", request.kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not kosts:
            raise HTTPException(status_code=404, detail="Kost not found.")
        rows = (
            context.database.table("reports")
            .insert({
                "kost_id": request.kost_id,
                "reporter_id": reporter_id,
                "reason": reason,
                "description": description,
            })
            .select(REPORT_COLUMNS)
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
        raise _unavailable()
    return {"data": rows[0]}
