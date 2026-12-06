"""Staff-only owner-verification queue and moderation actions."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.admin_auth import get_admin_context
from app.auth import AuthenticatedContext

logger = logging.getLogger("carikostkita_api.admin_owner_verifications")
router = APIRouter(
    prefix="/api/v1/admin/owner-verifications", tags=["admin-owner-verifications"]
)
APPLICATION_COLUMNS = (
    "id,user_id,submission_note,status,review_note,reviewed_by,reviewed_at,created_at,updated_at"
)
OWNER_COLUMNS = (
    "id,email,name,role,no_hp,phone,avatar_url,is_active,verification_status,catatan_revisi,status,pengajuan_at,ktp_path,created_at"
)
ReviewStatus = Literal["APPROVED", "REJECTED", "REVISION_REQUIRED"]


class OwnerVerificationReview(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ReviewStatus
    review_note: str | None = Field(default=None, max_length=1000)


def _unavailable() -> HTTPException:
    logger.warning("Supabase owner-verification moderation request failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Owner-verification data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def _clean_owner_projection(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if not row:
        return None
    verif = row.get("verification_status")
    if row.get("status") == "pending_owner":
        verif = "PENDING"
    return {
        "id": row.get("id"),
        "email": row.get("email"),
        "name": row.get("name"),
        "role": row.get("role"),
        "no_hp": row.get("no_hp") or row.get("phone"),
        "phone": row.get("phone") or row.get("no_hp"),
        "avatar_url": row.get("avatar_url"),
        "is_active": row.get("is_active"),
        "verification_status": verif,
        "catatan_revisi": row.get("catatan_revisi"),
        "created_at": row.get("created_at"),
    }


@router.get("")
def list_owner_verifications(
    context: AuthenticatedContext = Depends(get_admin_context),
    application_status: Literal["PENDING", "APPROVED", "REJECTED", "REVISION_REQUIRED"] | None = Query(
        default="PENDING", alias="status"
    ),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """List applications and safe owner identity fields through caller JWT/RLS."""

    query = context.database.table("owner_verification_applications").select(APPLICATION_COLUMNS)
    if application_status:
        query = query.eq("status", application_status)
    start = (page - 1) * page_size
    try:
        applications = (
            query.order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
        user_ids = list({row["user_id"] for row in applications})
        existing_user_ids = set(user_ids)

        # Sinkronisasi pengajuan pemilik dari tabel users (termasuk status='pending_owner' maupun verification_status)
        try:
            candidate_users: list[dict[str, Any]] = []
            if application_status in (None, "PENDING"):
                verif_pending = (
                    context.database.table("users")
                    .select(OWNER_COLUMNS)
                    .eq("verification_status", "PENDING")
                    .execute()
                    .data
                    or []
                )
                status_pending = (
                    context.database.table("users")
                    .select(OWNER_COLUMNS)
                    .eq("status", "pending_owner")
                    .execute()
                    .data
                    or []
                )
                seen_candidates: set[Any] = set()
                for row in verif_pending + status_pending:
                    rid = row.get("id")
                    if rid is not None and rid not in seen_candidates:
                        seen_candidates.add(rid)
                        candidate_users.append(row)
            elif application_status in ("APPROVED", "REJECTED", "REVISION_REQUIRED"):
                candidate_users = (
                    context.database.table("users")
                    .select(OWNER_COLUMNS)
                    .eq("verification_status", application_status)
                    .execute()
                    .data
                    or []
                )

            for pu in candidate_users:
                puid = pu.get("id")
                if puid is None or puid in existing_user_ids:
                    continue
                is_pending_row = (
                    pu.get("verification_status") == "PENDING"
                    or pu.get("status") == "pending_owner"
                )
                effective_status = (
                    "PENDING"
                    if is_pending_row
                    else (pu.get("verification_status") or application_status or "PENDING")
                )
                raw_ktp = str(pu.get("ktp_path") or "").strip()
                if (
                    not is_pending_row
                    and not raw_ktp
                    and not pu.get("pengajuan_at")
                    and not pu.get("catatan_revisi")
                ):
                    continue
                note_text = raw_ktp or "Pengajuan verifikasi pemilik kost dari aplikasi mobile"

                # Jika baris masih bertanda status='pending_owner' dengan verification_status='unverified',
                # normalisasikan verification_status='PENDING' dengan hak akses staf admin.
                if is_pending_row and pu.get("verification_status") != "PENDING" and hasattr(
                    context.database.table("users"), "update"
                ):
                    try:
                        context.database.table("users").update(
                            {"verification_status": "PENDING"}
                        ).eq("id", puid).execute()
                        pu["verification_status"] = "PENDING"
                    except Exception:
                        pass

                synthetic = {
                    "id": puid,
                    "user_id": puid,
                    "submission_note": note_text,
                    "status": effective_status,
                    "review_note": pu.get("catatan_revisi"),
                    "reviewed_by": None,
                    "reviewed_at": None,
                    "created_at": pu.get("pengajuan_at") or pu.get("created_at"),
                    "updated_at": pu.get("pengajuan_at") or pu.get("created_at"),
                }
                applications.insert(0, synthetic)
                user_ids.append(puid)
                existing_user_ids.add(puid)
        except Exception as e:
            logger.warning("Sinkronisasi antrean verifikasi pemilik dari users gagal: %s", e)

        users = (
            context.database.table("users")
            .select(OWNER_COLUMNS)
            .in_("id", user_ids)
            .execute()
            .data
            or []
            if user_ids
            else []
        )
    except Exception as exc:
        raise _unavailable() from exc

    users_by_id = {row["id"]: _clean_owner_projection(row) for row in users}
    has_more = len(applications) > page_size
    return {
        "data": [
            {**application, "owner": users_by_id.get(application["user_id"])}
            for application in applications[:page_size]
        ],
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.patch("/{application_id}")
def review_owner_verification(
    request: OwnerVerificationReview,
    application_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, bool]:
    """Review one active application; user ID/role changes remain server-side."""

    note = request.review_note.strip() if request.review_note else None
    if request.status in {"REJECTED", "REVISION_REQUIRED"} and not note:
        raise HTTPException(status_code=422, detail="A review note is required for this decision.")
    try:
        context.database.rpc(
            "review_owner_verification_application",
            {
                "p_application_id": application_id,
                "p_status": request.status,
                "p_review_note": note,
            },
        ).execute()
        if hasattr(context.database, "table"):
            try:
                app_rows = (
                    context.database.table("owner_verification_applications")
                    .select("user_id")
                    .eq("id", application_id)
                    .limit(1)
                    .execute()
                    .data
                    or []
                )
                target_uid = app_rows[0]["user_id"] if app_rows else application_id
                context.database.table("users").update(
                    {
                        "status": "active",
                        "catatan_revisi": note if request.status in {"REJECTED", "REVISION_REQUIRED"} else None,
                    }
                ).eq("id", target_uid).execute()
            except Exception:
                pass
    except HTTPException:
        raise
    except Exception as exc:
        code = getattr(exc, "code", None)
        if code == "P0002" or "not found" in str(exc).lower():
            if hasattr(context.database, "table"):
                try:
                    target_rows = (
                        context.database.table("users")
                        .select("id,role,verification_status,status")
                        .eq("id", application_id)
                        .limit(1)
                        .execute()
                        .data
                        or []
                    )
                except Exception as db_exc:
                    raise _unavailable() from db_exc

                if target_rows:
                    target_user = target_rows[0]
                    cur_verif = str(target_user.get("verification_status") or "").strip()
                    cur_status = str(target_user.get("status") or "").strip()
                    if cur_verif != "PENDING" and cur_status != "pending_owner":
                        raise HTTPException(
                            status_code=409,
                            detail={
                                "detail": "This application has already been reviewed.",
                                "code": "APPLICATION_REVIEWED",
                            },
                        ) from exc
                    new_role = "owner" if request.status == "APPROVED" else "user"
                    try:
                        updated = (
                            context.database.table("users")
                            .update(
                                {
                                    "verification_status": request.status,
                                    "role": new_role,
                                    "status": "active",
                                    "catatan_revisi": note
                                    if request.status in {"REJECTED", "REVISION_REQUIRED"}
                                    else None,
                                }
                            )
                            .eq("id", application_id)
                            .select("id,role,verification_status,status,catatan_revisi")
                            .execute()
                            .data
                            or []
                        )
                    except Exception as upd_exc:
                        raise _unavailable() from upd_exc
                    if not updated or updated[0].get("verification_status") != request.status:
                        raise _unavailable() from exc
                    try:
                        from app.admin_overview import _overview_cache

                        _overview_cache.clear()
                    except Exception:
                        pass
                    return {"reviewed": True}
            raise HTTPException(status_code=404, detail="Owner-verification application not found.") from exc
        if code == "23505":
            raise HTTPException(
                status_code=409,
                detail={"detail": "This application has already been reviewed.", "code": "APPLICATION_REVIEWED"},
            ) from exc
        if code in {"42501", "55000"}:
            raise HTTPException(status_code=403, detail="This account cannot review the application.") from exc
        if code == "22023":
            raise HTTPException(status_code=422, detail="Invalid review decision or note.") from exc
        raise _unavailable() from exc
    try:
        from app.admin_overview import _overview_cache

        _overview_cache.clear()
    except Exception:
        pass
    return {"reviewed": True}
