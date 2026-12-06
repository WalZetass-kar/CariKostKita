"""Admin transaction monitoring for platform bookings and invoices."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.admin_auth import get_admin_management_context
from app.auth import AuthenticatedContext
from app.bookings import BOOKING_COLUMNS, INVOICE_COLUMNS, _enrich_rows

logger = logging.getLogger("carikostkita_api.admin_transactions")
router = APIRouter(prefix="/api/v1/admin/transactions", tags=["admin-transactions"])


@router.get("/overview")
def read_admin_transactions_overview(
    status_filter: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=30, ge=1, le=100),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Return platform-wide booking and invoice summary for admin supervision."""
    db = context.database
    try:
        b_query = db.table("bookings").select(BOOKING_COLUMNS).order("created_at", desc=True).limit(limit)
        if status_filter:
            b_query = b_query.eq("status", status_filter)
        bookings = b_query.execute().data or []
    except Exception as exc:
        logger.warning("Failed to load admin bookings: %s", exc)
        bookings = []

    try:
        i_query = db.table("invoices").select(INVOICE_COLUMNS).order("created_at", desc=True).limit(limit)
        invoices = i_query.execute().data or []
    except Exception as exc:
        logger.warning("Failed to load admin invoices: %s", exc)
        invoices = []

    enriched_bookings = _enrich_rows(db, bookings, viewer_id=0, include_invoices=True)
    enriched_invoices = _enrich_rows(db, invoices, viewer_id=0, include_invoices=False)

    pending_bookings = sum(1 for b in bookings if str(b.get("status") or "").upper() == "MENUNGGU_KONFIRMASI")
    lunas_bookings = sum(1 for b in bookings if str(b.get("status") or "").upper() == "LUNAS")
    pending_verif_invoices = sum(1 for i in invoices if str(i.get("status") or "").upper() == "MENUNGGU_VERIFIKASI")
    total_verified_revenue = sum(
        float(i.get("amount") or 0)
        for i in invoices
        if str(i.get("status") or "").upper() == "LUNAS"
    )

    return {
        "data": {
            "summary": {
                "total_bookings": len(bookings),
                "pending_bookings": pending_bookings,
                "lunas_bookings": lunas_bookings,
                "total_invoices": len(invoices),
                "pending_verification_invoices": pending_verif_invoices,
                "total_verified_revenue": total_verified_revenue,
            },
            "bookings": enriched_bookings,
            "invoices": enriched_invoices,
        }
    }
