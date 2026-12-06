"""Participant-scoped unread message summary for Android notifications."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.unread_messages")
router = APIRouter(prefix="/api/v1/me/unread-messages", tags=["notifications"])


def _unavailable() -> HTTPException:
    logger.warning("Supabase unread message query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Unread message summary is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def read_my_unread_messages(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Count unread messages from other participants under caller JWT/RLS."""

    app_user_id = get_app_user_id(context)
    try:
        chat_rows = (
            context.database.table("chats")
            .select("id")
            .or_(f"user_id.eq.{app_user_id},owner_id.eq.{app_user_id}")
            .execute()
            .data
            or []
        )
        chat_ids = [int(row["id"]) for row in chat_rows if row.get("id") is not None]
        if not chat_ids:
            return {"data": {"unread_count": 0, "latest_message": None}}

        count_result = (
            context.database.table("messages")
            .select("id", count="exact", head=True)
            .in_("chat_id", chat_ids)
            .eq("is_read", False)
            .neq("sender_id", app_user_id)
            .execute()
        )
        if count_result.count is None:
            raise RuntimeError("Exact unread message count was not returned.")

        latest: dict[str, Any] | None = None
        if count_result.count:
            rows = (
                context.database.table("messages")
                .select("id,chat_id,message,created_at")
                .in_("chat_id", chat_ids)
                .eq("is_read", False)
                .neq("sender_id", app_user_id)
                .order("created_at", desc=True)
                .limit(1)
                .execute()
                .data
                or []
            )
            if rows:
                latest = rows[0]
    except Exception as exc:
        raise _unavailable() from exc

    return {"data": {"unread_count": int(count_result.count), "latest_message": latest}}
