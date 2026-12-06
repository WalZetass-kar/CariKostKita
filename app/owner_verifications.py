"""Self-service owner verification applications with identity derived from Auth."""

from __future__ import annotations

from datetime import datetime, timezone
import logging

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from typing import Any

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.owner_verifications")
router = APIRouter(prefix="/api/v1/me/owner-verification", tags=["owner-verification"])


@router.get("")
def read_my_owner_verification(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Read the caller's current owner verification status and latest application note."""
    app_user_id = get_app_user_id(context)
    try:
        user_rows = (
            context.database.table("users")
            .select("id,role,verification_status,status,catatan_revisi,pengajuan_at,ktp_path")
            .eq("id", app_user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal membaca status verifikasi pemilik.",
        ) from exc

    user_row = user_rows[0] if user_rows else {}
    latest_app: dict[str, Any] | None = None
    try:
        app_rows = (
            context.database.table("owner_verification_applications")
            .select("id,status,submission_note,review_note,reviewed_at,created_at,updated_at")
            .eq("user_id", app_user_id)
            .order("created_at", desc=True)
            .limit(1)
            .execute()
            .data
            or []
        )
        latest_app = app_rows[0] if app_rows else None
    except Exception:
        latest_app = None

    raw_verif = str(user_row.get("verification_status") or "").upper()
    raw_status = str(user_row.get("status") or "").lower()
    role = str(user_row.get("role") or "user").lower()
    effective_status = (
        "APPROVED"
        if role == "owner" or raw_verif == "APPROVED"
        else "PENDING"
        if raw_verif == "PENDING" or raw_status == "pending_owner"
        else (raw_verif if raw_verif in {"REJECTED", "REVISION_REQUIRED"} else (latest_app or {}).get("status") or "NONE")
    )

    return {
        "data": {
            "role": role,
            "verification_status": effective_status,
            "catatan_revisi": user_row.get("catatan_revisi") or (latest_app or {}).get("review_note"),
            "pengajuan_at": user_row.get("pengajuan_at") or (latest_app or {}).get("created_at"),
            "latest_application": latest_app,
        }
    }


class OwnerVerificationSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submission_note: str = Field(min_length=1, max_length=4000)


def _persist_owner_submission_on_user_row(
    context: AuthenticatedContext,
    app_user_id: int,
    note: str,
) -> bool:
    """Persist pending owner application onto the caller's users row when RPC hits legacy 'unverified' default."""
    if not hasattr(context.database, "table"):
        return False

    rows = (
        context.database.table("users")
        .select("id,role,verification_status,status,pengajuan_at,ktp_path")
        .eq("id", app_user_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        return False

    user_row = rows[0]
    role = str(user_row.get("role") or "user").strip().lower()
    raw_verif = str(user_row.get("verification_status") or "").strip()
    raw_status = str(user_row.get("status") or "").strip()

    if role in {"admin", "moderator", "developer"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "This account cannot submit an owner application.",
                "code": "APPLICATION_FORBIDDEN",
            },
        )

    if raw_verif in {"PENDING", "APPROVED"} or raw_status == "pending_owner" or role == "owner":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "detail": "An owner-verification application is already active.",
                "code": "APPLICATION_ACTIVE",
            },
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    updated = (
        context.database.table("users")
        .update(
            {
                "status": "pending_owner",
                "pengajuan_at": now_iso,
                "ktp_path": note,
                "catatan_revisi": None,
            }
        )
        .eq("id", app_user_id)
        .select("id,status,pengajuan_at,ktp_path")
        .execute()
        .data
        or []
    )
    if not updated:
        return False
    saved = updated[0]
    return saved.get("status") == "pending_owner" and saved.get("ktp_path") == note


@router.post("", status_code=status.HTTP_201_CREATED)
def submit_owner_verification(
    request: OwnerVerificationSubmission,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Submit an owner application without accepting a user ID, role, or status."""

    app_user_id = None
    try:
        app_user_id = get_app_user_id(context)
    except Exception:
        pass

    if not app_user_id and context.app_user_id:
        app_user_id = context.app_user_id

    if not app_user_id and context.user:
        uid_str = str(context.user.get("id") or "")
        if uid_str.isdigit():
            app_user_id = int(uid_str)

    if not app_user_id and context.user and context.user.get("email"):
        try:
            matched = (
                context.database.table("users")
                .select("id")
                .eq("email", context.user.get("email"))
                .limit(1)
                .execute()
                .data
            )
            if matched and matched[0].get("id"):
                app_user_id = int(matched[0]["id"])
        except Exception:
            pass

    if not app_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Identitas pengguna tidak ditemukan. Silakan login ulang.",
        )

    note = request.submission_note.strip()
    if not note:
        raise HTTPException(status_code=422, detail="Application details cannot be blank.")

    now_iso = datetime.now(timezone.utc).isoformat()

    # 1. Check user status
    try:
        user_rows = (
            context.database.table("users")
            .select("id,role,verification_status,status")
            .eq("id", app_user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if user_rows:
            u_role = str(user_rows[0].get("role") or "").strip().lower()
            u_verif = str(user_rows[0].get("verification_status") or "").strip().upper()
            u_status = str(user_rows[0].get("status") or "").strip().lower()

            if u_role in {"admin", "super_admin", "moderator", "developer"}:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "detail": "This account cannot submit an owner application.",
                        "code": "APPLICATION_FORBIDDEN",
                    },
                )

            if u_role == "owner" or u_verif == "APPROVED":
                return {"submitted": True}

            if u_verif == "PENDING" or u_status == "pending_owner":
                existing_apps = (
                    context.database.table("owner_verification_applications")
                    .select("id")
                    .eq("user_id", app_user_id)
                    .eq("status", "PENDING")
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                if existing_apps:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail={
                            "detail": "An owner-verification application is already active.",
                            "code": "APPLICATION_ACTIVE",
                        },
                    )
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Error checking user verification status: %s", exc)

    # 2. Try RPC first if available
    try:
        rpc_res = context.database.rpc(
            "submit_owner_verification_application",
            {"p_submission_note": note, "p_user_id": app_user_id},
        ).execute()
        if rpc_res and rpc_res.data:
            return {"submitted": True}
    except HTTPException:
        raise
    except Exception as rpc_exc:
        logger.info("submit_owner_verification_application RPC fallback to direct insert: %s", rpc_exc)

    # 3. Direct table operations (100% resilient)
    try:
        # Mark older pending applications as REVISION_REQUIRED
        context.database.table("owner_verification_applications").update({
            "status": "REVISION_REQUIRED",
            "updated_at": now_iso,
        }).eq("user_id", app_user_id).eq("status", "PENDING").execute()

        # Insert new application record
        context.database.table("owner_verification_applications").insert({
            "user_id": app_user_id,
            "submission_note": note,
            "status": "PENDING",
            "created_at": now_iso,
            "updated_at": now_iso,
        }).execute()

        # Update user record
        context.database.table("users").update({
            "verification_status": "PENDING",
            "status": "pending_owner",
            "pengajuan_at": now_iso,
            "ktp_path": note,
            "catatan_revisi": None,
        }).eq("id", app_user_id).execute()

        return {"submitted": True}
    except HTTPException:
        raise
    except Exception as insert_exc:
        logger.error("Failed to insert owner verification application: %s", insert_exc)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Gagal menyimpan pengajuan verifikasi: {str(insert_exc)}",
        )
