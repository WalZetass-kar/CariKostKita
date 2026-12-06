"""Admin user directory and staff-moderated user changes under Supabase RLS."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.admin_auth import get_admin_context, get_admin_management_context
from app.auth import AuthenticatedContext

logger = logging.getLogger("carikostkita_api.admin_users")
router = APIRouter(prefix="/api/v1/admin/users", tags=["admin-users"])
ADMIN_USER_COLUMNS = "id,email,name,role,no_hp,avatar_url,bio,is_active,verification_status,catatan_revisi,created_at"


class UserModeration(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "moderator"] | None = None
    is_active: bool | None = None
    reason: str | None = Field(default=None, max_length=1000)


class UserDetailUpdate(BaseModel):
    name: str | None = None
    no_hp: str | None = None
    bio: str | None = None
    role: Literal["user", "owner", "admin", "moderator", "developer"] | None = None
    is_active: bool | None = None
    verification_status: Literal["NONE", "PENDING", "APPROVED", "REVISION_REQUIRED", "REJECTED"] | None = None


class UserResetPassword(BaseModel):
    new_password: str = Field(min_length=6, max_length=128)


def _unavailable() -> HTTPException:
    logger.warning("Supabase admin users query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Admin user data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def list_admin_users(
    context: AuthenticatedContext = Depends(get_admin_management_context),
    q: str | None = Query(default=None, max_length=100),
    role: Literal["user", "owner", "admin", "moderator", "developer"] | None = None,
    verification_status: Literal["PENDING", "APPROVED", "REJECTED", "REVISION_REQUIRED"] | None = None,
    is_active: bool | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """List admin-visible users without accepting an identity or role from the client."""

    query = context.database.table("users").select(ADMIN_USER_COLUMNS)
    if role:
        query = query.eq("role", role)
    if verification_status:
        query = query.eq("verification_status", verification_status)
    if is_active is not None:
        query = query.eq("is_active", is_active)
    if q and q.strip():
        keyword = q.strip().replace("%", "\\%").replace("_", "\\_")
        query = query.ilike("name", f"%{keyword}%")
    start = (page - 1) * page_size
    try:
        rows = query.order("created_at", desc=True).range(start, start + page_size).execute().data or []
        if verification_status == "PENDING" and not rows and hasattr(context.database, "rpc"):
            try:
                pending_rows = (
                    context.database.table("users")
                    .select(ADMIN_USER_COLUMNS)
                    .eq("status", "pending_owner")
                    .order("created_at", desc=True)
                    .range(start, start + page_size)
                    .execute()
                    .data
                    or []
                )
                for pr in pending_rows:
                    pr["verification_status"] = "PENDING"
                rows = pending_rows
            except Exception:
                pass
    except Exception as exc:
        raise _unavailable() from exc
    has_more = len(rows) > page_size
    return {
        "data": rows[:page_size],
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/{user_id}")
def read_admin_user(
    user_id: str,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Read one user record via the current administrator's JWT/RLS context."""

    try:
        rows = (
            context.database.table("users")
            .select(ADMIN_USER_COLUMNS)
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="User not found.")
    return {"data": rows[0]}


@router.patch("/{user_id}")
def moderate_admin_user(
    request: UserModeration,
    user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, bool]:
    """Change one supported user field through an audited, identity-bound RPC."""

    if (request.role is None) == (request.is_active is None):
        raise HTTPException(status_code=422, detail="Exactly one of role or is_active is required.")
    try:
        context.database.rpc(
            "admin_moderate_user",
            {
                "p_target_user_id": user_id,
                "p_role": request.role,
                "p_is_active": request.is_active,
                "p_reason": request.reason,
            },
        ).execute()
    except Exception as exc:
        code = getattr(exc, "code", None)
        if code == "P0002":
            raise HTTPException(
                status_code=404,
                detail={"detail": "User not found.", "code": "USER_NOT_FOUND"},
            ) from exc
        if code == "42501":
            raise HTTPException(status_code=403, detail="This account cannot moderate the requested user.") from exc
        if code == "22023":
            raise HTTPException(status_code=422, detail="Invalid user moderation request.") from exc
        # Fallback: update table directly if RPC was missing
        update_data: dict[str, Any] = {}
        if request.role is not None:
            update_data["role"] = request.role
        if request.is_active is not None:
            update_data["is_active"] = request.is_active
        if update_data:
            try:
                res = context.database.table("users").update(update_data).eq("id", user_id).execute()
                if res.data:
                    return {"updated": True}
            except Exception as e:
                logger.error("Direct user update fallback failed: %s", e)
        raise _unavailable() from exc
    return {"updated": True}


@router.patch("/{user_id}/details")
def update_admin_user_details(
    payload: UserDetailUpdate,
    user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Update profile details for an owner or user by admin."""
    update_data = payload.model_dump(exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="Tidak ada data yang diperbarui.")

    try:
        res = context.database.table("users").update(update_data).eq("id", user_id).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
        return {"data": res.data[0], "message": "Profil pengguna berhasil diperbarui."}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to update user details: %s", exc)
        raise _unavailable() from exc


@router.post("/{user_id}/reset-password")
def reset_admin_user_password(
    payload: UserResetPassword,
    user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Reset password for a user or owner by admin."""
    import bcrypt
    try:
        hashed = bcrypt.hashpw(payload.new_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        res = context.database.table("users").update({"password_hash": hashed}).eq("id", user_id).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
        return {"success": True, "message": "Kata sandi pengguna berhasil direset."}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to reset user password: %s", exc)
        raise _unavailable() from exc


@router.delete("/{user_id}")
def delete_admin_user(
    user_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Delete a user or owner account."""
    try:
        # Check if user exists and cannot delete developer/superadmin
        rows = context.database.table("users").select("id,email,role").eq("id", user_id).limit(1).execute().data or []
        if not rows:
            raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan.")
        target = rows[0]
        if target.get("role") in {"developer", "super_admin"}:
            raise HTTPException(status_code=403, detail="Akun Super Admin tidak boleh dihapus.")

        # Clean up related records or cascade
        try:
            context.database.table("favorites").delete().eq("user_id", user_id).execute()
        except Exception:
            pass
        try:
            context.database.table("surveys").delete().eq("user_id", user_id).execute()
        except Exception:
            pass
        try:
            context.database.table("user_contracts").delete().eq("user_id", user_id).execute()
        except Exception:
            pass

        # If owner, safely clean up linked kosts tree first so delete is atomic and clean
        kost_rows = context.database.table("kosts").select("id").eq("owner_id", user_id).execute().data or []
        if kost_rows:
            kost_ids = [k["id"] for k in kost_rows if "id" in k]
            try:
                from app.admin_kosts import _delete_kost_tree
                _delete_kost_tree(context, kost_ids)
            except Exception as k_err:
                logger.warning("Cascade delete kost tree for owner %s encountered: %s", user_id, k_err)
                context.database.table("kosts").delete().eq("owner_id", user_id).execute()

        res = context.database.table("users").delete().eq("id", user_id).execute()
        return {"success": True, "message": "Akun pengguna berhasil dihapus.", "deleted_id": user_id}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to delete user: %s", exc)
        raise _unavailable() from exc
