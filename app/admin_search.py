"""Global admin search over RLS-visible Supabase records."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.admin_auth import get_admin_context
from app.auth import AuthenticatedContext

logger = logging.getLogger("carikostkita_api.admin_search")
router = APIRouter(prefix="/api/v1/admin/search", tags=["admin-search"])


def _unavailable() -> HTTPException:
    logger.warning("Supabase global admin search failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Global search is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def _find(context: AuthenticatedContext, table: str, columns: str, field: str, q: str) -> list[dict[str, Any]]:
    # Escape PostgREST pattern metacharacters; the surrounding wildcards are ours.
    escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_").replace("*", "\\*")
    return (
        context.database.table(table)
        .select(columns)
        .ilike(field, f"%{escaped}%")
        .limit(8)
        .execute()
        .data
        or []
    )


@router.get("")
def search_admin_records(
    context: AuthenticatedContext = Depends(get_admin_context),
    q: str = Query(min_length=1, max_length=100),
) -> dict[str, Any]:
    """Search only records visible to the authenticated staff member under RLS."""

    keyword = q.strip()
    if not keyword:
        return {"results": []}
    try:
        kost_columns = "id,name,address,city,district,status,verification_status"
        user_columns = "id,name,email,no_hp,role,is_active,verification_status"
        report_columns = "id,kost_id,reason,description,status"
        kosts = [row for field in ("name", "address", "city", "district") for row in _find(context, "kosts", kost_columns, field, keyword)]
        users = [row for field in ("name", "email", "no_hp") for row in _find(context, "users", user_columns, field, keyword)]
        reports = [row for field in ("reason", "description") for row in _find(context, "reports", report_columns, field, keyword)]
        if keyword.isdecimal() and len(keyword) <= 18:
            reports += (
                context.database.table("reports")
                .select(report_columns)
                .eq("id", int(keyword))
                .limit(1)
                .execute()
                .data
                or []
            )
    except Exception as exc:
        raise _unavailable() from exc

    results: list[dict[str, Any]] = []
    seen_kost_ids: set[str] = set()
    for row in kosts:
        kost_id = str(row["id"])
        if kost_id in seen_kost_ids:
            continue
        seen_kost_ids.add(kost_id)
        results.append({
            "id": kost_id, "category": "Kost", "title": row.get("name") or "Tanpa nama",
            "subtitle": " · ".join(part for part in (row.get("district"), row.get("city"), row.get("status"), row.get("verification_status")) if part),
            "targetView": "fastapi_kosts",
        })
    seen_user_ids: set[str] = set()
    for row in users:
        user_id = str(row["id"])
        if user_id in seen_user_ids:
            continue
        seen_user_ids.add(user_id)
        is_owner = row.get("role") == "owner"
        results.append({
            "id": user_id, "category": "Pemilik" if is_owner else "Pengguna",
            "title": row.get("name") or row.get("email") or "Tanpa nama",
            "subtitle": " · ".join(part for part in (row.get("email"), row.get("no_hp"), row.get("verification_status"), "Aktif" if row.get("is_active") else "Nonaktif") if part),
            "targetView": "fastapi_owners" if is_owner else "fastapi_users",
        })
    seen_report_ids: set[str] = set()
    for row in reports:
        report_id = str(row["id"])
        if report_id in seen_report_ids:
            continue
        seen_report_ids.add(report_id)
        results.append({
            "id": report_id, "category": "Laporan", "title": row.get("reason") or f"Laporan {report_id}",
            "subtitle": " · ".join(part for part in (row.get("description"), row.get("status")) if part),
            "targetView": "fastapi_reports",
        })
    return {"results": results[:20]}
