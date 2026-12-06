"""Authenticated self-profile endpoints backed by Supabase RLS."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.profiles")
router = APIRouter(prefix="/api/v1/me/profile", tags=["profile"])

PROFILE_COLUMNS = (
    "id,email,name,role,no_hp,phone,avatar_url,bio,is_active,"
    "verification_status,catatan_revisi,status,pengajuan_at,ktp_path,auth_provider,created_at"
)


class ProfileUpdate(BaseModel):
    """Editable self-profile fields; identity, role, and account status are immutable here."""

    model_config = ConfigDict(extra="forbid")

    nama: str | None = Field(default=None, min_length=1, max_length=100)
    no_hp: str | None = Field(default=None, max_length=32)
    bio: str | None = Field(default=None, max_length=1000)
    avatar_url: str | None = Field(default=None, max_length=2048)


def _normalize_verification_status(row: dict[str, Any]) -> str | None:
    """Resolve consistent verification_status across RPC and user-row pending submissions."""
    raw_verif = row.get("verification_status")
    raw_status = row.get("status")
    if raw_status == "pending_owner":
        return "PENDING"
    if raw_verif in ("PENDING", "APPROVED", "REJECTED", "REVISION_REQUIRED"):
        return str(raw_verif)
    if raw_status == "rejected_owner":
        return "REJECTED"
    if raw_status == "revision_owner":
        return "REVISION_REQUIRED"
    if raw_status == "approved_owner" or row.get("role") == "owner":
        return "APPROVED"
    if raw_verif in (None, "", "NONE", "unverified"):
        return None
    return str(raw_verif)


def _profile(row: dict[str, Any]) -> dict[str, Any]:
    """Map verified database columns to the Android-facing stable profile shape."""

    user_role = str(row.get("role", "user")).lower()
    if user_role in {"developer", "super_admin", "admin"}:
        avail_roles = ["developer", "owner", "user"]
    elif user_role == "owner":
        avail_roles = ["owner", "user"]
    elif user_role == "moderator":
        avail_roles = ["moderator", "user"]
    else:
        avail_roles = ["user"]

    return {
        "id": str(row["id"]),
        "email": row.get("email"),
        "nama": row.get("name"),
        "role": row.get("role"),
        "available_roles": avail_roles,
        "no_hp": row.get("no_hp") or row.get("phone"),
        "avatar_url": row.get("avatar_url"),
        "bio": row.get("bio"),
        "is_active": row.get("is_active"),
        "verification_status": _normalize_verification_status(row),
        "catatan_revisi": row.get("catatan_revisi"),
        "auth_provider": row.get("auth_provider"),
        "created_at": row.get("created_at"),
    }


def _unavailable() -> HTTPException:
    logger.warning("Supabase self-profile request failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Profile data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def read_my_profile(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Read only the caller's profile; Supabase RLS remains active."""

    try:
        app_user_id = get_app_user_id(context)
    except HTTPException as exc:
        if exc.status_code == status.HTTP_409_CONFLICT:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"detail": "Profile not found.", "code": "PROFILE_NOT_FOUND"},
            ) from exc
        raise
    try:
        rows = (
            context.database.table("users")
            .select(PROFILE_COLUMNS)
            .eq("id", app_user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Profile not found.", "code": "PROFILE_NOT_FOUND"},
        )
    return {"data": _profile(rows[0])}


@router.put("")
def provision_my_profile(
    profile: ProfileUpdate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Idempotently provision a missing profile without accepting identity or role claims."""

    changes = profile.model_dump(exclude_unset=True)
    email = context.user.get("email")
    display_name = (changes.get("nama") or (email.split("@", 1)[0] if email else "Pengguna"))[:100]
    # The database RPC creates a least-privilege bigint row only for a genuinely
    # new email. Legacy accounts require an operator-verified UUID/ID link.
    app_user_id = get_app_user_id(context, provision_name=display_name)
    profile_changes = {
        {"nama": "name"}.get(key, key): value
        for key, value in changes.items()
    }
    try:
        query = context.database.table("users")
        if profile_changes:
            query = query.update(profile_changes)
        rows = query.select(PROFILE_COLUMNS).eq("id", app_user_id).limit(1).execute().data or []
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise _unavailable()
    return {"data": _profile(rows[0])}


@router.patch("")
def update_my_profile(
    update: ProfileUpdate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update a strict allowlist on the caller's own profile only."""

    changes = update.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=422, detail="At least one profile field is required.")
    app_user_id = get_app_user_id(context)
    database_changes = {
        {"nama": "name"}.get(key, key): value for key, value in changes.items()
    }
    try:
        rows = (
            context.database.table("users")
            .update(database_changes)
            .eq("id", app_user_id)
            .select(PROFILE_COLUMNS)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(
            status_code=404,
            detail={"detail": "Profile not found.", "code": "PROFILE_NOT_FOUND"},
        )
    return {"data": _profile(rows[0])}
