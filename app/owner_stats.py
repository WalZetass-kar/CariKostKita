"""Authenticated owner statistics backed by narrowly scoped database RPCs."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.owner_stats")
router = APIRouter(prefix="/api/v1/me/owner-stats", tags=["owner-stats"])


@router.get("/favorites")
def read_my_favorite_count(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Count favorites on listings owned by the caller; resilient fallback."""

    user_id = get_app_user_id(context)
    try:
        # First query owner's kost IDs
        kosts = context.database.table("kosts").select("id").eq("owner_id", user_id).execute().data or []
        kost_ids = [int(k["id"]) for k in kosts if k.get("id")]
        if not kost_ids:
            return {"data": {"favorite_count": 0}}
        res = context.database.table("favorites").select("id", count="exact").in_("kost_id", kost_ids).execute()
        count = res.count if res.count is not None else len(res.data or [])
        return {"data": {"favorite_count": count}}
    except Exception as exc:
        logger.warning(f"Failed to calculate owner favorite count: {exc}")
        return {"data": {"favorite_count": 0}}


@router.get("/performance")
def read_owner_performance(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return aggregated occupancy, booking, favorite, and verified revenue metrics for the owner."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        kosts = (
            db.table("kosts")
            .select("id,total_kamar,kamar_tersedia")
            .eq("owner_id", user_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to fetch owner kosts for performance: %s", exc)
        kosts = []

    kost_ids = [int(k["id"]) for k in kosts if k.get("id") is not None]
    total_rooms = sum(int(k.get("total_kamar") or 0) for k in kosts)
    available_rooms = sum(int(k.get("kamar_tersedia") or 0) for k in kosts)
    occupied_rooms = max(0, total_rooms - available_rooms)

    favorite_count = 0
    pending_bookings = 0
    active_bookings = 0
    pending_invoices = 0
    total_verified_revenue = 0.0

    if kost_ids:
        try:
            fav_res = db.table("favorites").select("id", count="exact").in_("kost_id", kost_ids).execute()
            favorite_count = fav_res.count if fav_res.count is not None else len(fav_res.data or [])
        except Exception:
            pass

    try:
        b_rows = db.table("bookings").select("id,status").eq("owner_id", user_id).execute().data or []
        for b in b_rows:
            st = str(b.get("status") or "").upper()
            if st == "MENUNGGU_KONFIRMASI":
                pending_bookings += 1
            elif st == "LUNAS":
                active_bookings += 1
    except Exception:
        pass

    try:
        inv_rows = db.table("invoices").select("id,amount,status").eq("owner_id", user_id).execute().data or []
        for inv in inv_rows:
            st = str(inv.get("status") or "").upper()
            if st in {"BELUM_BAYAR", "MENUNGGU_VERIFIKASI"}:
                pending_invoices += 1
            elif st == "LUNAS":
                total_verified_revenue += float(inv.get("amount") or 0)
    except Exception:
        pass

    return {
        "data": {
            "total_kosts": len(kosts),
            "total_rooms": total_rooms,
            "available_rooms": available_rooms,
            "occupied_rooms": occupied_rooms,
            "favorite_count": favorite_count,
            "pending_bookings": pending_bookings,
            "active_bookings": active_bookings,
            "pending_invoices": pending_invoices,
            "total_verified_revenue": total_verified_revenue,
        }
    }
