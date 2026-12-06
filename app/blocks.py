"""User-scoped blocking endpoints; block ownership comes only from the JWT bridge."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, status

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.blocks")
router = APIRouter(prefix="/api/v1/me/blocks", tags=["user-blocks"])
BLOCK_COLUMNS = "blocker_id,blocked_id,created_at"


def _unavailable() -> HTTPException:
    logger.warning("Supabase user-block request failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Block settings are temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def _find(context: AuthenticatedContext, blocker_id: int, blocked_id: int) -> list[dict[str, Any]]:
    return (
        context.database.table("user_blocks")
        .select(BLOCK_COLUMNS)
        .eq("blocker_id", blocker_id)
        .eq("blocked_id", blocked_id)
        .limit(1)
        .execute()
        .data
        or []
    )


def _require_visible_user(context: AuthenticatedContext, user_id: int) -> None:
    rows = (
        context.database.table("users")
        .select("id")
        .eq("id", user_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(status_code=404, detail="User not found.")


@router.get("/{other_user_id}")
def read_block_status(
    other_user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Return both block directions for a participant-visible user pair."""

    user_id = get_app_user_id(context)
    if user_id == other_user_id:
        raise HTTPException(status_code=422, detail="Cannot query a block relationship with yourself.")
    try:
        blocked_by_me = bool(_find(context, user_id, other_user_id))
        blocked_me = bool(_find(context, other_user_id, user_id))
    except Exception as exc:
        raise _unavailable() from exc
    return {"blocked_by_me": blocked_by_me, "blocked_me": blocked_me}


@router.post("/{other_user_id}", status_code=status.HTTP_201_CREATED)
def block_user(
    other_user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Create or reuse the caller's block relation; self/cross-user blocks are denied."""

    user_id = get_app_user_id(context)
    if user_id == other_user_id:
        raise HTTPException(status_code=422, detail="Cannot block yourself.")
    try:
        # User RLS exposes only the caller, staff, and verified chat peers. This
        # prevents a block row from being created for a nonexistent/hidden ID.
        _require_visible_user(context, other_user_id)
        if _find(context, user_id, other_user_id):
            return {"blocked": True, "created": False}
        try:
            rows = (
                context.database.table("user_blocks")
                .insert({"blocker_id": user_id, "blocked_id": other_user_id})
                .select(BLOCK_COLUMNS)
                .limit(1)
                .execute()
                .data
                or []
            )
        except Exception:
            # If a unique pair constraint wins a concurrent request, return the
            # existing relation without confusing it with arbitrary DB errors.
            if _find(context, user_id, other_user_id):
                return {"blocked": True, "created": False}
            raise
        if rows:
            return {"blocked": True, "created": True}
        # A concurrent request may have inserted the unique relation first.
        if _find(context, user_id, other_user_id):
            return {"blocked": True, "created": False}
    except Exception as exc:
        raise _unavailable() from exc
    raise _unavailable()


@router.delete("/{other_user_id}")
def unblock_user(
    other_user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Delete only the caller-owned block relation; the blocked user cannot undo it."""

    user_id = get_app_user_id(context)
    if user_id == other_user_id:
        raise HTTPException(status_code=422, detail="Cannot unblock yourself.")
    try:
        context.database.table("user_blocks").delete().eq(
            "blocker_id", user_id
        ).eq("blocked_id", other_user_id).execute()
    except Exception as exc:
        raise _unavailable() from exc
    return {"blocked": False}
