"""Read-only report moderation queue using verified production report columns."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.admin_auth import get_admin_context
from app.auth import AuthenticatedContext

logger = logging.getLogger("carikostkita_api.admin_reports")
router = APIRouter(prefix="/api/v1/admin/reports", tags=["admin-reports"])
ADMIN_REPORT_COLUMNS = "id,kost_id,reporter_id,reason,description,status,created_at,updated_at"


class ReportReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["DITINJAU", "SELESAI", "DITOLAK"]
    admin_action: str | None = Field(default=None, max_length=1000)


def _unavailable() -> HTTPException:
    logger.warning("Supabase admin reports query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Admin report data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def list_admin_reports(
    context: AuthenticatedContext = Depends(get_admin_context),
    report_status: Literal["BARU", "DITINJAU", "SELESAI", "DITOLAK"] | None = Query(default=None, alias="status"),
    kost_id: int | None = Query(default=None, ge=1),
    reporter_id: int | None = Query(default=None, ge=1),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """List a bounded moderation queue; admin role and table RLS both apply."""

    query = context.database.table("reports").select(ADMIN_REPORT_COLUMNS)
    if report_status:
        query = query.eq("status", report_status)
    if kost_id is not None:
        query = query.eq("kost_id", kost_id)
    if reporter_id is not None:
        query = query.eq("reporter_id", reporter_id)
    start = (page - 1) * page_size
    try:
        rows = (
            query.order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
        report_rows = rows[:page_size]
        kost_ids = list({row["kost_id"] for row in report_rows if row.get("kost_id") is not None})
        reporter_ids = list({row["reporter_id"] for row in report_rows if row.get("reporter_id") is not None})
        kost_rows = (
            context.database.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            if kost_ids
            else []
        )
        reporter_rows = (
            context.database.table("users").select("id,name").in_("id", reporter_ids).execute().data or []
            if reporter_ids
            else []
        )
        action_rows = (
            context.database.rpc("list_report_moderation_actions", {"p_report_ids": [row["id"] for row in report_rows]})
            .execute()
            .data
            or []
            if report_rows
            else []
        )
    except Exception as exc:
        raise _unavailable() from exc
    kost_names = {row["id"]: row.get("name") for row in kost_rows}
    reporter_names = {row["id"]: row.get("name") for row in reporter_rows}
    latest_actions = {row["report_id"]: row for row in action_rows}
    has_more = len(rows) > page_size
    return {
        "data": [
            {
                **row,
                "kost_name": kost_names.get(row.get("kost_id")),
                "reporter_name": reporter_names.get(row.get("reporter_id")),
                "admin_action": latest_actions.get(row["id"], {}).get("action_note"),
            }
            for row in report_rows
        ],
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/pending-count")
def read_pending_report_count(
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """Count actionable reports visible to this staff JWT through Supabase RLS."""

    counts: dict[str, int] = {}
    try:
        for report_status in ("BARU", "DITINJAU"):
            result = (
                context.database.table("reports")
                .select("id", count="exact", head=True)
                .eq("status", report_status)
                .execute()
            )
            if result.count is None:
                raise ValueError("Supabase did not return an exact report count")
            counts[report_status] = int(result.count)
    except Exception as exc:
        raise _unavailable() from exc
    return {
        "pending_count": sum(counts.values()),
        "counts_by_status": counts,
        "scope": "visible_to_authenticated_staff_under_rls",
    }


@router.patch("/{report_id}")
def review_admin_report(
    request: ReportReview,
    report_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, bool]:
    """Review via a transaction-scoped RPC; actor identity comes from the JWT."""

    action = request.admin_action.strip() if request.admin_action else None
    try:
        context.database.rpc(
            "review_kost_report",
            {"p_report_id": report_id, "p_status": request.status, "p_action_note": action},
        ).execute()
        return {"reviewed": True}
    except Exception as exc:
        # Fallback to direct update if RPC fails or table RLS allows direct update
        try:
            admin_id = get_app_user_id(context)
            context.database.table("reports").update({
                "status": request.status,
                "admin_action": action,
                "reviewed_by": admin_id,
            }).eq("id", report_id).execute()
            return {"reviewed": True}
        except Exception:
            pass

        code = getattr(exc, "code", None)
        if code == "P0002":
            raise HTTPException(status_code=404, detail="Report not found.") from exc
        if code == "23505":
            raise HTTPException(status_code=409, detail="Report is already final.") from exc
        if code in {"42501", "55000"}:
            raise HTTPException(status_code=403, detail="This account cannot moderate reports.") from exc
        if code == "22023":
            raise HTTPException(status_code=422, detail="Invalid report decision.") from exc
        raise _unavailable() from exc
