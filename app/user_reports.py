"""Authenticated reports against another participant in a verified chat."""

from __future__ import annotations

import logging
from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.user_reports")
router = APIRouter(prefix="/api/v1/me/user-reports", tags=["user-reports"])


class UserReportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reported_user_id: int = Field(gt=0)
    reason: str = Field(min_length=1, max_length=200)
    details: str | None = Field(default=None, max_length=4000)


def submit_user_report(
    chat_id: int,
    request: UserReportCreate,
    context: AuthenticatedContext,
) -> dict[str, bool]:
    reporter_id = get_app_user_id(context)
    if reporter_id == request.reported_user_id:
        raise HTTPException(status_code=422, detail="You cannot report yourself.")
    reason = request.reason.strip()
    details = request.details.strip() if request.details else None
    if not reason:
        raise HTTPException(status_code=422, detail="Reason cannot be blank.")

    try:
        chats = (
            context.database.table("chats")
            .select("id,user_id,owner_id")
            .eq("id", chat_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not chats:
            raise HTTPException(status_code=404, detail="Chat not found.")
        chat = chats[0]
        is_pair = (
            int(chat["user_id"]) == reporter_id and int(chat["owner_id"]) == request.reported_user_id
        ) or (
            int(chat["owner_id"]) == reporter_id and int(chat["user_id"]) == request.reported_user_id
        )
        if not is_pair:
            raise HTTPException(status_code=403, detail="You can report only the other participant in this chat.")

        payload = {
            "reporter_id": reporter_id,
            "reported_user_id": request.reported_user_id,
            "reason": reason,
            "details": details,
        }
        context.database.table("user_reports").insert(payload).execute()
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Supabase user-report submission failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"detail": "User report submission is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
        ) from exc
    return {"submitted": True}


@router.post("/{chat_id}", status_code=status.HTTP_201_CREATED)
def create_user_report(
    request: UserReportCreate,
    chat_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Accept reports only from a chat participant; reporter identity is JWT-derived."""
    return submit_user_report(chat_id, request, context)
