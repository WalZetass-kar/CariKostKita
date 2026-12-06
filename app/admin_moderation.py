"""Staff moderation endpoints for reviews, chat oversight, and system notification broadcasts."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.activity_logs import record_activity
from app.admin_auth import get_admin_context, get_admin_management_context
from app.auth import AuthenticatedContext, get_app_user_id

logger = logging.getLogger("carikostkita_api.admin_moderation")
router = APIRouter(prefix="/api/v1/admin", tags=["admin-moderation"])


class NotificationBroadcastRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=2, max_length=150)
    message: str = Field(min_length=2, max_length=1000)
    type: str = Field(default="ANNOUNCEMENT", max_length=50)
    target_scope: Literal["all", "owners", "users", "user"] = "all"
    target_user_id: int | None = Field(default=None, ge=1)


def _unavailable(msg: str = "Layanan moderasi admin sementara tidak tersedia.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": msg, "code": "DATA_UNAVAILABLE"},
    )


@router.get("/reviews")
def list_admin_reviews(
    context: AuthenticatedContext = Depends(get_admin_context),
    kost_id: int | None = Query(default=None, ge=1),
    rating: int | None = Query(default=None, ge=1, le=5),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
) -> dict[str, Any]:
    """List reviews across kosts for staff moderation."""
    start = (page - 1) * page_size
    try:
        try:
            query = context.database.table("reviews").select("id,kost_id,user_id,nama_user,rating,komentar,created_at")
            if kost_id is not None:
                query = query.eq("kost_id", kost_id)
            if rating is not None:
                query = query.eq("rating", rating)
            rows = query.order("created_at", desc=True).range(start, start + page_size).execute().data or []
        except Exception:
            query = context.database.table("reviews").select("id,kost_id,user_id,rating,review_text,created_at")
            if kost_id is not None:
                query = query.eq("kost_id", kost_id)
            if rating is not None:
                query = query.eq("rating", rating)
            raw_rows = query.order("created_at", desc=True).range(start, start + page_size).execute().data or []
            rows = [
                {
                    **r,
                    "nama_user": r.get("nama_user") or f"User #{r.get('user_id', '-')}",
                    "komentar": r.get("komentar") or r.get("review_text") or "",
                }
                for r in raw_rows
            ]
    except Exception as exc:
        raise _unavailable("Gagal memuat ulasan.") from exc

    has_more = len(rows) > page_size
    page_rows = rows[:page_size]
    kost_ids = sorted({int(r["kost_id"]) for r in page_rows if r.get("kost_id") is not None})
    kost_names: dict[int, str] = {}
    if kost_ids:
        try:
            k_rows = context.database.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            kost_names = {int(k["id"]): k.get("name") or f"Kost #{k['id']}" for k in k_rows}
        except Exception:
            pass

    for r in page_rows:
        kid = r.get("kost_id")
        r["kost_name"] = kost_names.get(int(kid)) if kid is not None else None

    return {
        "data": page_rows,
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.delete("/reviews/{review_id}")
def delete_admin_review(
    review_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Delete an inappropriate review and record audit trail."""
    actor_id = get_app_user_id(context)
    try:
        context.database.table("reviews").delete().eq("id", review_id).execute()
    except Exception as exc:
        raise _unavailable("Gagal menghapus ulasan.") from exc

    record_activity(
        context,
        actor_id=actor_id,
        action_type="DELETE_REVIEW",
        description=f"Menghapus ulasan ID {review_id}",
        target_type="review",
        target_id=str(review_id),
    )
    return {"deleted": True, "review_id": review_id}


@router.get("/chats")
def list_admin_chats(
    context: AuthenticatedContext = Depends(get_admin_management_context),
    kost_id: int | None = Query(default=None, ge=1),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
) -> dict[str, Any]:
    """List platform conversations for safety and dispute oversight."""
    start = (page - 1) * page_size
    try:
        query = context.database.table("chats").select(
            "id,kost_id,user_id,owner_id,last_message,last_message_at,created_at"
        )
        if kost_id is not None:
            query = query.eq("kost_id", kost_id)
        rows = (
            query.order("last_message_at", desc=True, nullsfirst=False)
            .order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable("Gagal memuat daftar percakapan.") from exc

    has_more = len(rows) > page_size
    page_rows = rows[:page_size]
    user_ids = sorted({int(uid) for r in page_rows for uid in (r.get("user_id"), r.get("owner_id")) if uid is not None})
    kost_ids = sorted({int(r["kost_id"]) for r in page_rows if r.get("kost_id") is not None})
    users_by_id: dict[int, dict[str, Any]] = {}
    kosts_by_id: dict[int, str] = {}

    if user_ids:
        try:
            u_rows = context.database.table("users").select("id,name,email,role").in_("id", user_ids).execute().data or []
            users_by_id = {int(u["id"]): u for u in u_rows}
        except Exception:
            pass
    if kost_ids:
        try:
            k_rows = context.database.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            kosts_by_id = {int(k["id"]): k.get("name") or f"Kost #{k['id']}" for k in k_rows}
        except Exception:
            pass

    for r in page_rows:
        seeker = users_by_id.get(int(r["user_id"])) if r.get("user_id") is not None else None
        owner = users_by_id.get(int(r["owner_id"])) if r.get("owner_id") is not None else None
        r["pencari_name"] = seeker.get("name") if seeker else None
        r["pencari_email"] = seeker.get("email") if seeker else None
        r["owner_name"] = owner.get("name") if owner else None
        r["owner_email"] = owner.get("email") if owner else None
        r["nama_kost"] = kosts_by_id.get(int(r["kost_id"])) if r.get("kost_id") is not None else None

    return {
        "data": page_rows,
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/chats/{chat_id}/messages")
def read_admin_chat_messages(
    chat_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_management_context),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> dict[str, Any]:
    """Read messages of a specific chat for dispute moderation."""
    start = (page - 1) * page_size
    try:
        rows = (
            context.database.table("messages")
            .select("id,chat_id,sender_id,message,is_read,created_at")
            .eq("chat_id", chat_id)
            .order("created_at", desc=False)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable("Gagal memuat isi percakapan.") from exc

    has_more = len(rows) > page_size
    return {
        "data": rows[:page_size],
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/notifications")
def list_admin_notifications(
    context: AuthenticatedContext = Depends(get_admin_management_context),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=40, ge=1, le=100),
) -> dict[str, Any]:
    """List recent notifications dispatched on the platform."""
    start = (page - 1) * page_size
    try:
        rows = (
            context.database.table("notifications")
            .select("id,user_id,title,message,type,is_read,data,created_at")
            .order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable("Gagal memuat riwayat notifikasi.") from exc

    has_more = len(rows) > page_size
    return {
        "data": rows[:page_size],
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.post("/notifications/broadcast", status_code=status.HTTP_201_CREATED)
def broadcast_admin_notification(
    payload: NotificationBroadcastRequest,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Dispatch an in-app notification to one user or a bounded cohort (max 500)."""
    actor_id = get_app_user_id(context)
    recipient_ids: list[int] = []

    if payload.target_scope == "user":
        if not payload.target_user_id:
            raise HTTPException(status_code=422, detail="target_user_id wajib diisi untuk target perorangan.")
        recipient_ids = [payload.target_user_id]
    else:
        try:
            u_query = context.database.table("users").select("id").eq("is_active", True)
            if payload.target_scope == "owners":
                u_query = u_query.eq("role", "owner")
            elif payload.target_scope == "users":
                u_query = u_query.eq("role", "user")
            u_rows = u_query.limit(500).execute().data or []
            recipient_ids = [int(u["id"]) for u in u_rows if u.get("id") is not None]
        except Exception as exc:
            raise _unavailable("Gagal memilih penerima notifikasi.") from exc

    if not recipient_ids:
        return {"sent": 0, "message": "Tidak ada penerima aktif yang cocok."}

    records = [
        {
            "user_id": uid,
            "title": payload.title.strip(),
            "message": payload.message.strip(),
            "type": payload.type.strip().upper(),
            "is_read": False,
            "data": {"source": "admin_broadcast", "actor_id": actor_id},
        }
        for uid in recipient_ids
    ]

    try:
        context.database.table("notifications").insert(records).execute()
    except Exception as exc:
        raise _unavailable("Gagal mengirim notifikasi broadcast.") from exc

    record_activity(
        context,
        actor_id=actor_id,
        action_type="BROADCAST_NOTIFICATION",
        description=f"Mengirim notifikasi '{payload.title.strip()}' ke {len(recipient_ids)} akun ({payload.target_scope})",
        target_type="notification",
        target_id=payload.target_scope,
    )
    return {
        "sent": len(recipient_ids),
        "target_scope": payload.target_scope,
        "message": f"Notifikasi berhasil dikirim ke {len(recipient_ids)} pengguna.",
    }
