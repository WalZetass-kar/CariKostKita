"""Minimal product-event ingestion with caller-derived identity and RLS."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, bearer_scheme, get_app_user_id, verify_access_token
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.analytics")
router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


class ProductEvent(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event: Literal["search", "view_detail", "chat_start", "survey_request", "favorite_add"]
    kost_id: str | None = Field(default=None, min_length=1, max_length=100)


def get_optional_event_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedContext | None:
    """Permit anonymous telemetry, but verify and bind any supplied bearer token."""
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Invalid authorization scheme.")
    return verify_access_token(credentials.credentials)


@router.post("/events", status_code=status.HTTP_202_ACCEPTED)
def record_product_event(
    event: ProductEvent,
    context: AuthenticatedContext | None = Depends(get_optional_event_context),
) -> dict[str, Any]:
    """Record a bounded event; clients cannot assign a user ID or event timestamp."""
    payload: dict[str, Any] = {"event": event.event}
    if event.kost_id is not None:
        payload["kost_id"] = event.kost_id
    if context is not None:
        # app_events.user_id is bigint in the verified runtime schema. Never
        # write the Supabase Auth UUID into a domain-ID column.
        payload["user_id"] = get_app_user_id(context)
        database = context.database
    else:
        database = get_database_client()
    try:
        database.table("app_events").insert(payload).execute()
    except Exception as exc:
        logger.warning("Product event insert failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"detail": "Analytics is temporarily unavailable.", "code": "ANALYTICS_UNAVAILABLE"},
        ) from exc
    return {"accepted": True}
