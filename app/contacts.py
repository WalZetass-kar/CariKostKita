"""Minimal public owner cards and RLS-scoped chat participant profiles."""

from __future__ import annotations

import logging
import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.auth_routes import _make_rate_limiter
from app.mailer import send_contact_support_email
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.contacts")
router = APIRouter(tags=["user-lookup"])
DISPLAY_COLUMNS = "id,name,role,avatar_url,created_at,is_active"
_CONTACT_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class PublicContactRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=3, max_length=254)
    topic: str = Field(default="Bantuan Umum", min_length=2, max_length=120)
    message: str = Field(min_length=5, max_length=2000)


def _user(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(row["id"]),
        "nama": row.get("name"),
        "role": row.get("role"),
        "avatar_url": row.get("avatar_url"),
        "created_at": row.get("created_at"),
        "is_active": row.get("is_active") is not False,
    }


def _unavailable() -> HTTPException:
    logger.warning("Supabase user lookup failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "User profile is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("/api/v1/public/owners/{owner_id}")
def read_public_owner(owner_id: int = Path(ge=1)) -> dict[str, Any]:
    """Return a non-sensitive owner card only for an active approved listing."""

    db = get_database_client()
    rows: list[dict[str, Any]] = []
    try:
        result = db.rpc("get_public_kost_owner", {"p_owner_id": owner_id}).execute()
        rows = result.data or []
    except Exception:
        # Fallback when RPC is not deployed: verify active APPROVED listing exists first
        try:
            active_kosts = (
                db.table("kosts")
                .select("id")
                .eq("owner_id", owner_id)
                .eq("verification_status", "APPROVED")
                .neq("status", "TIDAK_AKTIF")
                .limit(1)
                .execute()
                .data
                or []
            )
            if not active_kosts:
                raise HTTPException(status_code=404, detail="Public owner profile not found.")
            rows = (
                db.table("users")
                .select(DISPLAY_COLUMNS)
                .eq("id", owner_id)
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
        raise HTTPException(status_code=404, detail="Public owner profile not found.")
    return {"data": _user(rows[0])}


@router.get("/api/v1/me/contacts/{user_id}")
def read_chat_contact(
    user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Read only a participant-visible profile; Supabase RLS enforces chat relation."""

    get_app_user_id(context)
    try:
        rows = (
            context.database.table("users")
            .select(DISPLAY_COLUMNS)
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="Chat contact not found.")
    return {"data": _user(rows[0])}


@router.post(
    "/api/v1/public/contact",
    dependencies=[Depends(_make_rate_limiter("public_contact", limit=5, window_seconds=60))],
)
async def submit_public_contact(payload: PublicContactRequest) -> dict[str, Any]:
    """Forward a public support message from /kontak to the official admin mailbox."""
    sender_email = payload.email.strip().lower()
    if not _CONTACT_EMAIL_RE.match(sender_email):
        raise HTTPException(status_code=422, detail="Format email pengirim tidak valid.")
    await send_contact_support_email(
        sender_name=payload.name.strip(),
        sender_email=sender_email,
        topic=payload.topic.strip(),
        message=payload.message.strip(),
    )
    return {"message": "Pesan Anda telah dikirim ke tim dukungan CariKostKita."}
