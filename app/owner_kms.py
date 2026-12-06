"""Owner Kost Management System (KMS): Tenants and Maintenance Tickets."""

from __future__ import annotations

import logging
from datetime import date
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.owner_rooms import _sync_kost_counts

logger = logging.getLogger("carikostkita_api.owner_kms")
router = APIRouter(prefix="/api/v1/owner", tags=["owner-kms"])

TENANT_COLUMNS = "id,kost_id,room_id,user_id,name,phone,start_date,due_date,rent_price,payment_status,notes,created_at,updated_at"
TICKET_COLUMNS = "id,kost_id,room_id,tenant_id,tenant_name,category,title,description,status,created_at,updated_at"


class TenantCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(ge=1)
    room_id: int | None = Field(default=None, ge=1)
    name: str = Field(min_length=1, max_length=100)
    phone: str | None = Field(default=None, max_length=32)
    start_date: str | date | None = None
    due_date: int = Field(default=1, ge=1, le=31)
    rent_price: float = Field(default=0, ge=0)
    payment_status: Literal["LUNAS", "BELUM_BAYAR", "JATUH_TEMPO"] = "BELUM_BAYAR"
    notes: str | None = Field(default=None, max_length=500)


class TenantUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    room_id: int | None = None
    name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = None
    start_date: str | date | None = None
    due_date: int | None = Field(default=None, ge=1, le=31)
    rent_price: float | None = Field(default=None, ge=0)
    payment_status: Literal["LUNAS", "BELUM_BAYAR", "JATUH_TEMPO"] | None = None
    notes: str | None = None


class TicketCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(ge=1)
    room_id: int | None = None
    tenant_name: str = Field(min_length=1, max_length=100)
    category: str = Field(default="FASILITAS", max_length=50)
    title: str = Field(min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=1000)


class TicketUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["BARU", "PROSES", "SELESAI"]
    notes: str | None = None


def _is_authoritative_admin(context: AuthenticatedContext, user_id: int) -> bool:
    """Resolve admin role from authoritative DB users table."""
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
            return str(u_row[0].get("role", "")).lower() in {"admin", "super_admin", "developer"}
    except Exception as exc:
        logger.warning(f"Failed to check DB role for user {user_id}: {exc}")
    return False


def _assert_kost_access(context: AuthenticatedContext, kost_id: int) -> None:
    """Verify kost exists and caller is its owner or an authoritative admin."""
    user_id = get_app_user_id(context)
    is_admin = _is_authoritative_admin(context, user_id)
    kost_rows = (
        context.database.table("kosts")
        .select("id,owner_id")
        .eq("id", kost_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not kost_rows:
        raise HTTPException(status_code=404, detail=f"Kost dengan ID #{kost_id} tidak ditemukan.")
    if not is_admin and str(kost_rows[0].get("owner_id")) != str(user_id):
        raise HTTPException(status_code=403, detail="Akses ditolak untuk kost ini.")


def _get_owner_kost_ids(context: AuthenticatedContext) -> list[int]:
    """Retrieve all kost IDs owned by caller or empty list for admin."""
    user_id = get_app_user_id(context)
    if _is_authoritative_admin(context, user_id):
        return []  # Admin has access to all

    try:
        rows = context.database.table("kosts").select("id").eq("owner_id", user_id).execute().data or []
        return [int(r["id"]) for r in rows]
    except Exception as exc:
        logger.error(f"Failed to lookup owner kosts: {exc}")
        return []


# --- Tenants Endpoints ---

@router.get("/tenants")
def list_tenants(
    kost_id: int | None = Query(default=None, ge=1),
    payment_status: Literal["LUNAS", "BELUM_BAYAR", "JATUH_TEMPO"] | None = None,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List tenants for owner's kost(s)."""
    allowed_ids = _get_owner_kost_ids(context)

    query = context.database.table("tenants").select(TENANT_COLUMNS)
    if kost_id:
        if allowed_ids and kost_id not in allowed_ids:
            raise HTTPException(status_code=403, detail="Akses ditolak untuk kost ini.")
        query = query.eq("kost_id", kost_id)
    elif allowed_ids:
        query = query.in_("kost_id", allowed_ids)

    if payment_status:
        query = query.eq("payment_status", payment_status)

    try:
        rows = query.order("created_at", desc=True).execute().data or []
        return {"data": rows, "total": len(rows)}
    except Exception as exc:
        logger.error(f"Failed to list tenants: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat data penghuni.",
        ) from exc


@router.post("/tenants", status_code=status.HTTP_201_CREATED)
def create_tenant(
    payload: TenantCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Register a new tenant in a kost."""
    _assert_kost_access(context, payload.kost_id)

    if payload.room_id:
        room_rows = (
            context.database.table("rooms")
            .select("id,kost_id")
            .eq("id", payload.room_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not room_rows or int(room_rows[0].get("kost_id", 0)) != payload.kost_id:
            raise HTTPException(
                status_code=400,
                detail="Kamar yang dipilih tidak ditemukan pada kost ini.",
            )

    data = payload.model_dump(exclude_none=True)
    if not data.get("start_date"):
        data["start_date"] = date.today().isoformat()
    elif hasattr(data["start_date"], "isoformat"):
        data["start_date"] = data["start_date"].isoformat()

    try:
        res = context.database.table("tenants").insert(data).execute()
        if payload.room_id:
            context.database.table("rooms").update({"status": "TERISI"}).eq("id", payload.room_id).eq("kost_id", payload.kost_id).execute()
            _sync_kost_counts(payload.kost_id, context)
        return {"data": res.data[0] if res.data else data, "message": "Penghuni berhasil ditambahkan."}
    except Exception as exc:
        logger.error(f"Failed to create tenant: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menambahkan data penghuni.",
        ) from exc


@router.patch("/tenants/{tenant_id}")
def update_tenant(
    tenant_id: int = Path(ge=1),
    payload: TenantUpdate = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update tenant data or payment status."""
    existing_rows = (
        context.database.table("tenants")
        .select("id,kost_id,room_id")
        .eq("id", tenant_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing_rows:
        raise HTTPException(status_code=404, detail="Penghuni tidak ditemukan.")
    kost_id = int(existing_rows[0]["kost_id"])
    _assert_kost_access(context, kost_id)

    data = payload.model_dump(exclude_none=True)
    if "room_id" in data and data["room_id"] is not None:
        room_rows = (
            context.database.table("rooms")
            .select("id,kost_id")
            .eq("id", data["room_id"])
            .limit(1)
            .execute()
            .data
            or []
        )
        if not room_rows or int(room_rows[0].get("kost_id", 0)) != kost_id:
            raise HTTPException(
                status_code=400,
                detail="Kamar yang dipilih tidak ditemukan pada kost ini.",
            )

    if "start_date" in data and hasattr(data["start_date"], "isoformat"):
        data["start_date"] = data["start_date"].isoformat()

    try:
        res = context.database.table("tenants").update(data).eq("id", tenant_id).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Penghuni tidak ditemukan.")
        return {"data": res.data[0], "message": "Data penghuni berhasil diperbarui."}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Failed to update tenant: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui data penghuni.",
        ) from exc


@router.delete("/tenants/{tenant_id}")
def delete_tenant(
    tenant_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Remove a tenant record."""
    existing_rows = (
        context.database.table("tenants")
        .select("id,kost_id,room_id")
        .eq("id", tenant_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing_rows:
        raise HTTPException(status_code=404, detail="Penghuni tidak ditemukan.")
    kost_id = int(existing_rows[0]["kost_id"])
    room_id = existing_rows[0].get("room_id")
    _assert_kost_access(context, kost_id)

    try:
        context.database.table("tenants").delete().eq("id", tenant_id).execute()
        if room_id:
            context.database.table("rooms").update({"status": "TERSEDIA"}).eq("id", room_id).eq("kost_id", kost_id).execute()
            _sync_kost_counts(kost_id, context)
        return {"message": "Data penghuni berhasil dihapus.", "deleted_id": tenant_id}
    except Exception as exc:
        logger.error(f"Failed to delete tenant: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menghapus data penghuni.",
        ) from exc


# --- Maintenance Tickets Endpoints ---

@router.get("/maintenance-tickets")
def list_tickets(
    kost_id: int | None = Query(default=None, ge=1),
    ticket_status: Literal["BARU", "PROSES", "SELESAI"] | None = Query(default=None, alias="status"),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List maintenance complaints for owner's kost(s)."""
    allowed_ids = _get_owner_kost_ids(context)

    query = context.database.table("maintenance_tickets").select(TICKET_COLUMNS)
    if kost_id:
        if allowed_ids and kost_id not in allowed_ids:
            raise HTTPException(status_code=403, detail="Akses ditolak untuk kost ini.")
        query = query.eq("kost_id", kost_id)
    elif allowed_ids:
        query = query.in_("kost_id", allowed_ids)

    if ticket_status:
        query = query.eq("status", ticket_status)

    try:
        rows = query.order("created_at", desc=True).execute().data or []
        return {"data": rows, "total": len(rows)}
    except Exception as exc:
        logger.error(f"Failed to list tickets: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat tiket komplain.",
        ) from exc


@router.post("/maintenance-tickets", status_code=status.HTTP_201_CREATED)
def create_ticket(
    payload: TicketCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Submit a maintenance complaint ticket."""
    _assert_kost_access(context, payload.kost_id)

    data = payload.model_dump(exclude_none=True)
    try:
        res = context.database.table("maintenance_tickets").insert(data).execute()
        return {"data": res.data[0] if res.data else data, "message": "Komplain berhasil dikirim."}
    except Exception as exc:
        logger.error(f"Failed to create ticket: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal membuat tiket komplain.",
        ) from exc


@router.patch("/maintenance-tickets/{ticket_id}")
def update_ticket(
    ticket_id: int = Path(ge=1),
    payload: TicketUpdate = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update ticket resolution status."""
    existing_rows = (
        context.database.table("maintenance_tickets")
        .select("id,kost_id")
        .eq("id", ticket_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing_rows:
        raise HTTPException(status_code=404, detail="Tiket komplain tidak ditemukan.")
    _assert_kost_access(context, int(existing_rows[0]["kost_id"]))

    data = {"status": payload.status}
    try:
        res = context.database.table("maintenance_tickets").update(data).eq("id", ticket_id).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Tiket komplain tidak ditemukan.")
        return {"data": res.data[0], "message": f"Tiket ditandai {payload.status}."}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error(f"Failed to update ticket: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui tiket.",
        ) from exc
