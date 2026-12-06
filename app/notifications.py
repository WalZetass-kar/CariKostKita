"""Real-time In-App Notifications and Device FCM Token Registry."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.notifications")
router = APIRouter(prefix="/api/v1/notifications", tags=["notifications"])

NOTIFICATION_COLUMNS = "id,user_id,title,message,type,is_read,data,created_at"


class FCMTokenRegister(BaseModel):
    model_config = ConfigDict(extra="forbid")

    token: str = Field(min_length=10, max_length=1024)
    device_type: Literal["android", "ios", "web"] = "android"


class NotificationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    user_id: int = Field(ge=1)
    title: str = Field(min_length=1, max_length=150)
    message: str = Field(min_length=1, max_length=1000)
    type: str = Field(default="INFO", max_length=50)
    data: dict[str, Any] = Field(default_factory=dict)


@router.post("/fcm-token")
def register_fcm_token(
    payload: FCMTokenRegister,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Register or update device FCM token for push notifications."""
    user_id = get_app_user_id(context)
    token_str = payload.token.strip()

    try:
        # Check if token exists
        existing = (
            context.database.table("fcm_tokens")
            .select("id")
            .eq("token", token_str)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            context.database.table("fcm_tokens").update(
                {"user_id": user_id, "device_type": payload.device_type}
            ).eq("id", existing[0]["id"]).execute()
        else:
            context.database.table("fcm_tokens").insert(
                {"user_id": user_id, "token": token_str, "device_type": payload.device_type}
            ).execute()
        return {"registered": True, "message": "FCM token berhasil didaftarkan."}
    except Exception as exc:
        logger.error(f"Failed to register FCM token: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal mendaftarkan token notifikasi.",
        ) from exc


@router.get("")
def list_my_notifications(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
    is_read: bool | None = Query(default=None),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List caller's notifications ordered by newest first."""
    user_id = get_app_user_id(context)
    start = (page - 1) * page_size

    query = (
        context.database.table("notifications")
        .select(NOTIFICATION_COLUMNS)
        .eq("user_id", user_id)
    )
    if is_read is not None:
        query = query.eq("is_read", is_read)

    try:
        rows = (
            query.order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
        has_more = len(rows) > page_size
        return {
            "data": rows[:page_size],
            "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
        }
    except Exception as exc:
        logger.error(f"Failed to list notifications: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat notifikasi.",
        ) from exc


@router.get("/unread-count")
def get_unread_notification_count(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, int]:
    """Return count of unread notifications for current user."""
    user_id = get_app_user_id(context)
    try:
        res = (
            context.database.table("notifications")
            .select("id", count="exact", head=True)
            .eq("user_id", user_id)
            .eq("is_read", False)
            .execute()
        )
        count = int(res.count or 0)
        return {"unread_count": count}
    except Exception as exc:
        logger.error(f"Failed to count unread notifications: {exc}")
        return {"unread_count": 0}


@router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Mark a single notification as read."""
    user_id = get_app_user_id(context)
    try:
        context.database.table("notifications").update({"is_read": True}).eq("id", notification_id).eq("user_id", user_id).execute()
        return {"updated": True}
    except Exception as exc:
        logger.error(f"Failed to mark notification as read: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui status notifikasi.",
        ) from exc


@router.patch("/read-all")
def mark_all_notifications_read(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Mark all unread notifications as read for current user."""
    user_id = get_app_user_id(context)
    try:
        context.database.table("notifications").update({"is_read": True}).eq("user_id", user_id).eq("is_read", False).execute()
        return {"updated": True}
    except Exception as exc:
        logger.error(f"Failed to mark all notifications as read: {exc}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui notifikasi.",
        ) from exc
