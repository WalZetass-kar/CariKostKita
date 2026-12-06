"""User-scoped favorites endpoints; caller identity always comes from Supabase Auth."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.favorites")
router = APIRouter(prefix="/api/v1/favorites", tags=["favorites"])


def _database_unavailable() -> HTTPException:
    logger.warning("Supabase favorites query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Favorite data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def list_favorites(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List only the signed-in user's favorites, with RLS still enforced."""
    app_user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("favorites")
            .select("id,user_id,kost_id,created_at")
            .eq("user_id", app_user_id)
            .order("created_at", desc=True)
            .execute()
            .data
            or []
        )
        if rows:
            kost_ids = sorted({str(r["kost_id"]) for r in rows if r.get("kost_id") is not None})
            if kost_ids:
                kost_rows = (
                    context.database.table("kosts")
                    .select(
                        "id,name,address,description,no_whatsapp,latitude,longitude,status,"
                        "verification_status,province,city,district,village,total_kamar,kamar_tersedia,"
                        "thumbnail_url,image_urls,facilities,gender_type,created_at,rating_avg,rating_count,"
                        "rooms(price,room_type,status)"
                    )
                    .in_("id", kost_ids)
                    .execute()
                    .data
                    or []
                )
                from app.kosts import _enrich_kost
                kost_by_id = {str(k["id"]): _enrich_kost(k) for k in kost_rows}
                for r in rows:
                    kid = str(r.get("kost_id"))
                    k_data = kost_by_id.get(kid)
                    if k_data:
                        r["kost"] = k_data
                        r["nama_kost"] = k_data.get("nama_kost")
                        r["alamat"] = k_data.get("alamat")
                        r["harga"] = k_data.get("harga")
                        r["thumbnail_url"] = k_data.get("thumbnail_url")
                        r["tipe_kost"] = k_data.get("tipe_kost")
                        r["kamar_tersedia"] = k_data.get("kamar_tersedia")
                        r["status"] = k_data.get("status")
                        r["verification_status"] = k_data.get("verification_status")
                        r["top_facilities"] = k_data.get("top_facilities", [])
    except Exception as exc:
        raise _database_unavailable() from exc
    return {"data": rows}


@router.get("/availability")
def list_favorite_availability(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return availability only for this user's favorites and RLS-visible kosts."""

    app_user_id = get_app_user_id(context)
    try:
        favorites = (
            context.database.table("favorites")
            .select("kost_id")
            .eq("user_id", app_user_id)
            .execute()
            .data
            or []
        )
        kost_ids = sorted({int(row["kost_id"]) for row in favorites if row.get("kost_id") is not None})
        if not kost_ids:
            return {"data": []}

        visible_kosts = (
            context.database.table("kosts")
            .select("id,name,status,verification_status")
            .in_("id", kost_ids)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _database_unavailable() from exc

    by_id = {int(row["id"]): row for row in visible_kosts}
    return {
        "data": [
            {
                "kost_id": kost_id,
                "name": by_id[kost_id].get("name") if kost_id in by_id else None,
                "is_available": bool(
                    kost_id in by_id
                    and by_id[kost_id].get("verification_status") == "APPROVED"
                    and by_id[kost_id].get("status") == "TERSEDIA"
                ),
            }
            for kost_id in kost_ids
        ]
    }


@router.post("/{kost_id}", status_code=status.HTTP_201_CREATED)
def add_favorite(
    kost_id: str,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Favorite an approved listing; user_id is never accepted from the body."""
    app_user_id = get_app_user_id(context)
    try:
        kost = (
            context.database.table("kosts")
            .select("id")
            .eq("id", kost_id)
            .eq("verification_status", "APPROVED")
            .neq("status", "TIDAK_AKTIF")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not kost:
            raise HTTPException(status_code=404, detail="Kost not found.")

        existing = (
            context.database.table("favorites")
            .select("id,user_id,kost_id,created_at")
            .eq("user_id", app_user_id)
            .eq("kost_id", kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            return {"data": existing[0]}

        result = (
            context.database.table("favorites")
            .insert({"user_id": app_user_id, "kost_id": kost_id})
            .select("id,user_id,kost_id,created_at")
            .limit(1)
            .execute()
        )
        rows = result.data or []
    except HTTPException:
        raise
    except Exception as exc:
        raise _database_unavailable() from exc

    if not rows:
        raise _database_unavailable()
    return {"data": rows[0]}


@router.get("/{kost_id}")
def read_favorite(
    kost_id: str,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Check one favorite without accepting a caller-supplied user ID."""

    app_user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("favorites")
            .select("id,user_id,kost_id,created_at")
            .eq("user_id", app_user_id)
            .eq("kost_id", kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _database_unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="Favorite not found.")
    return {"data": rows[0]}


@router.delete("/{kost_id}")
def remove_favorite(
    kost_id: str,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Remove a favorite only within the verified user's namespace."""
    app_user_id = get_app_user_id(context)
    try:
        context.database.table("favorites").delete().eq(
            "user_id", app_user_id
        ).eq("kost_id", kost_id).execute()
    except Exception as exc:
        raise _database_unavailable() from exc
    return {"success": True}
