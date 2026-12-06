"""Active tenant portal (My Kost) for viewing active stay, invoices, and filing maintenance tickets."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.bookings import BOOKING_COLUMNS, INVOICE_COLUMNS, _enrich_rows

logger = logging.getLogger("carikostkita_api.my_kost")
router = APIRouter(prefix="/api/v1/my-kost", tags=["my-kost"])


class TenantTicketCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: str = Field(default="Fasilitas", min_length=2, max_length=60)
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(default="", max_length=2000)


def _find_active_booking(db: Any, user_id: int) -> dict[str, Any] | None:
    rows = (
        db.table("bookings")
        .select(BOOKING_COLUMNS)
        .eq("pencari_id", user_id)
        .eq("status", "LUNAS")
        .order("updated_at", desc=True)
        .limit(1)
        .execute()
        .data
        or []
    )
    return rows[0] if rows else None


@router.get("")
def get_my_kost(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return active kost stay, invoices, and maintenance tickets for the logged-in seeker."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        active_booking = _find_active_booking(db, user_id)
        invoices = (
            db.table("invoices")
            .select(INVOICE_COLUMNS)
            .eq("pencari_id", user_id)
            .order("created_at", desc=True)
            .limit(20)
            .execute()
            .data
            or []
        )
        invoices = _enrich_rows(db, invoices, user_id, include_invoices=False)

        if not active_booking:
            return {
                "data": {
                    "has_active_kost": False,
                    "booking": None,
                    "kost": None,
                    "room": None,
                    "invoices": invoices,
                    "tickets": [],
                }
            }

        enriched_booking = _enrich_rows(db, [active_booking], user_id, include_invoices=True)[0]
        kost_id = int(active_booking["kost_id"])
        kost_rows = (
            db.table("kosts")
            .select("id,name,address,district,city,price,owner_id")
            .eq("id", kost_id)
            .execute()
            .data
            or []
        )
        kost_info = kost_rows[0] if kost_rows else {"id": kost_id, "name": enriched_booking.get("nama_kost")}

        room_info = None
        if active_booking.get("room_id") is not None:
            r_rows = (
                db.table("rooms")
                .select("id,name,room_type,price,status")
                .eq("id", active_booking["room_id"])
                .execute()
                .data
                or []
            )
            room_info = r_rows[0] if r_rows else None

        tickets: list[dict[str, Any]] = []
        try:
            u_rows = db.table("users").select("name").eq("id", user_id).execute().data or []
            seeker_name = u_rows[0].get("name") if u_rows else None
            t_query = (
                db.table("maintenance_tickets")
                .select("id,kost_id,tenant_name,category,title,description,status,created_at")
                .eq("kost_id", kost_id)
                .order("created_at", desc=True)
                .limit(20)
            )
            all_tickets = t_query.execute().data or []
            if seeker_name:
                tickets = [t for t in all_tickets if t.get("tenant_name") == seeker_name]
            else:
                tickets = all_tickets
        except Exception:
            logger.debug("Optional ticket fetch in my-kost skipped")

        return {
            "data": {
                "has_active_kost": True,
                "booking": enriched_booking,
                "kost": kost_info,
                "room": room_info,
                "invoices": invoices,
                "tickets": tickets,
            }
        }
    except Exception as exc:
        logger.error("Failed to load my-kost portal: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat portal Kost Saya.",
        ) from exc


@router.post("/tickets", status_code=status.HTTP_201_CREATED)
def submit_my_kost_ticket(
    payload: TenantTicketCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Allow an active tenant to submit a maintenance complaint directly to the kost owner."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        active_booking = _find_active_booking(db, user_id)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memeriksa status penghuni aktif.",
        ) from exc

    if not active_booking:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya penghuni aktif (booking LUNAS) yang dapat mengirim komplain.",
        )

    u_rows = db.table("users").select("name").eq("id", user_id).execute().data or []
    tenant_name = (u_rows[0].get("name") if u_rows else None) or f"Penghuni #{user_id}"

    ticket_data = {
        "kost_id": int(active_booking["kost_id"]),
        "tenant_name": tenant_name,
        "category": payload.category.strip(),
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "status": "BARU",
    }
    try:
        res = db.table("maintenance_tickets").insert(ticket_data).execute()
        created = res.data[0] if res.data else ticket_data
        return {"data": created, "message": "Komplain berhasil dikirim ke pemilik kost."}
    except Exception as exc:
        logger.error("Failed to create my-kost ticket: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal mengirim komplain.",
        ) from exc
