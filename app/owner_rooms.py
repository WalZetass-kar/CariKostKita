"""Owner real-time room inventory management endpoints."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.recommendations import notify_waitlist_if_available

logger = logging.getLogger("carikostkita_api.owner_rooms")
router = APIRouter(prefix="/api/v1/owner/kosts/{kost_id}/rooms", tags=["owner-rooms"])

ROOM_COLUMNS = "id,kost_id,name,room_type,price,status,created_at"


class RoomCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=100)
    room_type: str = Field(default="Standar", max_length=50)
    price: float = Field(default=0, ge=0)
    status: Literal["TERSEDIA", "TERISI", "BOOKING", "MAINTENANCE"] = "TERSEDIA"


class RoomUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=100)
    room_type: str | None = Field(default=None, max_length=50)
    price: float | None = Field(default=None, ge=0)
    status: Literal["TERSEDIA", "TERISI", "BOOKING", "MAINTENANCE"] | None = None


def _check_kost_ownership(kost_id: int, context: AuthenticatedContext) -> dict[str, Any]:
    """Verify that caller owns the kost or has authoritative admin/developer access."""
    user_id = get_app_user_id(context)
    user_role = ""
    try:
        u_row = (
            context.database.table("users")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
        )
        if u_row:
            user_role = str(u_row[0].get("role", "")).lower()
    except Exception as exc:
        logger.warning(f"Failed to check DB role for user {user_id}: {exc}")

    is_admin = user_role in {"admin", "super_admin", "developer"}

    try:
        kost_rows = (
            context.database.table("kosts")
            .select("id,owner_id,total_kamar,kamar_tersedia")
            .eq("id", kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.error(f"Failed to lookup kost {kost_id}: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memeriksa kepemilikan kost.",
        ) from exc

    if not kost_rows:
        raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")

    kost = kost_rows[0]
    if not is_admin and str(kost.get("owner_id")) != str(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda bukan pemilik dari kost ini.",
        )
    return kost


def _sync_kost_counts(kost_id: int, context: AuthenticatedContext) -> None:
    """Recalculate total_rooms and available_rooms on the kost record."""
    try:
        rooms = (
            context.database.table("rooms")
            .select("id,status")
            .eq("kost_id", kost_id)
            .execute()
            .data
            or []
        )
        total = len(rooms)
        available = sum(1 for r in rooms if str(r.get("status", "")).upper() == "TERSEDIA")
        context.database.table("kosts").update(
            {"total_kamar": total, "kamar_tersedia": available}
        ).eq("id", kost_id).execute()
    except Exception as exc:
        logger.warning(f"Could not sync room counts for kost {kost_id}: {exc}")


@router.get("")
def list_rooms_for_kost(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List all rooms belonging to a kost."""
    _check_kost_ownership(kost_id, context)
    try:
        rooms = (
            context.database.table("rooms")
            .select(ROOM_COLUMNS)
            .eq("kost_id", kost_id)
            .order("id")
            .execute()
            .data
            or []
        )
        return {"data": rooms, "total": len(rooms)}
    except Exception as exc:
        logger.error(f"Failed to list rooms: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat daftar kamar.",
        ) from exc


@router.post("", status_code=status.HTTP_201_CREATED)
def create_room(
    payload: RoomCreate,
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Add a new room to a kost and sync availability counts."""
    _check_kost_ownership(kost_id, context)
    insert_data = {
        "kost_id": kost_id,
        "name": payload.name.strip(),
        "room_type": payload.room_type.strip(),
        "price": payload.price,
        "status": payload.status,
    }
    try:
        res = context.database.table("rooms").insert(insert_data).execute()
        created = res.data[0] if res.data else insert_data
        _sync_kost_counts(kost_id, context)
        if payload.status == "TERSEDIA":
            notify_waitlist_if_available(context.database, kost_id)
        return {"data": created, "message": "Kamar berhasil ditambahkan."}
    except Exception as exc:
        logger.error(f"Failed to create room: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menambahkan kamar.",
        ) from exc


@router.patch("/{room_id}")
def update_room(
    payload: RoomUpdate,
    kost_id: int = Path(ge=1),
    room_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update room details or occupancy status."""
    _check_kost_ownership(kost_id, context)
    update_data = payload.model_dump(exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="Tidak ada data untuk diperbarui.")

    try:
        res = (
            context.database.table("rooms")
            .update(update_data)
            .eq("id", room_id)
            .eq("kost_id", kost_id)
            .execute()
        )
        if not res.data:
            raise HTTPException(status_code=404, detail="Kamar tidak ditemukan.")
        _sync_kost_counts(kost_id, context)
        if payload.status == "TERSEDIA":
            notify_waitlist_if_available(context.database, kost_id)
        return {"data": res.data[0], "message": "Status kamar berhasil diperbarui."}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Failed to update room: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui kamar.",
        ) from exc


@router.delete("/{room_id}")
def delete_room(
    kost_id: int = Path(ge=1),
    room_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Delete a room and recalculate availability."""
    _check_kost_ownership(kost_id, context)
    try:
        context.database.table("rooms").delete().eq("id", room_id).eq("kost_id", kost_id).execute()
        _sync_kost_counts(kost_id, context)
        return {"message": "Kamar berhasil dihapus.", "deleted_id": room_id}
    except Exception as exc:
        logger.error(f"Failed to delete room: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menghapus kamar.",
        ) from exc
