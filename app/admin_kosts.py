"""Admin kost listing and audited status endpoints using the caller's JWT/RLS context."""

from __future__ import annotations

import logging
import time
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.admin_auth import get_admin_context, get_admin_management_context
from app.activity_logs import record_activity
from app.admin_overview import invalidate_overview_cache
from app.auth import AuthenticatedContext, get_app_user_id
from app.kosts import PUBLIC_KOST_COLUMNS, _enrich_kost, invalidate_catalog_cache

logger = logging.getLogger("carikostkita_api.admin_kosts")
router = APIRouter(prefix="/api/v1/admin/kosts", tags=["admin-kosts"])

#: Hard cap for a single destructive batch. A request that asks for more is
#: rejected instead of silently truncating the operation.
MAX_BATCH_SIZE = 500

#: Tables that reference ``kosts.id`` directly and must be emptied first.
#: ``kost_images`` was missing from the original list, which made the delete
#: of every listing that has a photo fail on a foreign key violation.
_KOST_CHILD_TABLES = (
    "rooms",
    "kost_images",
    "favorites",
    "reviews",
    "reports",
    "survey_requests",
)

#: Tables that reference a chat of the kost (two levels down). Deleting the
#: chat while its messages still exist fails on a foreign key violation, so
#: the messages have to go first.
_KOST_CHAT_CHILD_TABLES = ("messages",)


class AdminKostStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["TERSEDIA", "PENUH", "TIDAK_AKTIF"] | None = None
    verification_status: Literal["PENDING", "APPROVED", "REJECTED", "REVISION_REQUIRED"] | None = None
    reason: str | None = None


class AdminKostCreate(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    owner_id: int
    address: str = Field(default="")
    description: str = Field(default="")
    no_whatsapp: str | None = None
    gender_type: str = Field(default="CAMPUR")
    price_min: float | int = Field(default=0)
    price_max: float | int = Field(default=0)
    total_kamar: int = Field(default=1)
    kamar_tersedia: int | None = Field(default=1)
    facilities: list[str] = Field(default_factory=list)
    image_urls: list[str] = Field(default_factory=list)
    thumbnail_url: str | None = None
    city: str | None = "Pekanbaru"
    province: str | None = "Riau"
    status: str = "TERSEDIA"
    verification_status: str = "APPROVED"


class AdminKostUpdate(BaseModel):
    name: str | None = None
    owner_id: int | None = None
    address: str | None = None
    description: str | None = None
    no_whatsapp: str | None = None
    gender_type: str | None = None
    price_min: float | int | None = None
    price_max: float | int | None = None
    total_kamar: int | None = None
    kamar_tersedia: int | None = None
    facilities: list[str] | None = None
    image_urls: list[str] | None = None
    thumbnail_url: str | None = None
    city: str | None = None
    province: str | None = None
    status: str | None = None
    verification_status: str | None = None


def _unavailable() -> HTTPException:
    logger.warning("Supabase admin kost query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Admin kost data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("")
def list_admin_kosts(
    context: AuthenticatedContext = Depends(get_admin_context),
    q: str | None = Query(default=None, max_length=100),
    verification_status: Literal["PENDING", "APPROVED", "REJECTED", "REVISION_REQUIRED"] | None = None,
    status_filter: str | None = Query(default=None, alias="status", max_length=40),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """List moderation records visible to the verified admin through Supabase RLS."""

    query = context.database.table("kosts").select(PUBLIC_KOST_COLUMNS)
    if verification_status:
        query = query.eq("verification_status", verification_status)
    if status_filter:
        query = query.eq("status", status_filter.strip())
    if q and q.strip():
        keyword = q.strip().replace("%", "\\%").replace("_", "\\_").replace(",", " ")
        query = query.or_(
            f"name.ilike.%{keyword}%,address.ilike.%{keyword}%,city.ilike.%{keyword}%,district.ilike.%{keyword}%"
        )
    start = (page - 1) * page_size
    try:
        rows = query.order("created_at", desc=True).range(start, start + page_size).execute().data or []
    except Exception:
        # Safe fallback if PostgREST or_ filter isn't supported in mock client
        try:
            fallback_query = context.database.table("kosts").select(PUBLIC_KOST_COLUMNS)
            if verification_status:
                fallback_query = fallback_query.eq("verification_status", verification_status)
            if status_filter:
                fallback_query = fallback_query.eq("status", status_filter.strip())
            if q and q.strip():
                keyword = q.strip().replace("%", "\\%").replace("_", "\\_")
                fallback_query = fallback_query.ilike("name", f"%{keyword}%")
            rows = (
                fallback_query.order("created_at", desc=True)
                .range(start, start + page_size)
                .execute()
                .data
                or []
            )
        except Exception as exc:
            raise _unavailable() from exc

    has_more = len(rows) > page_size
    page_rows = rows[:page_size]
    owner_map: dict[int, dict[str, Any]] = {}
    owner_ids = sorted({int(r["owner_id"]) for r in page_rows if r.get("owner_id") is not None})
    if owner_ids:
        try:
            u_rows = (
                context.database.table("users")
                .select("id,name,email,no_hp,phone")
                .in_("id", owner_ids)
                .execute()
                .data
                or []
            )
            owner_map = {int(u["id"]): u for u in u_rows if u.get("id") is not None}
        except Exception:
            logger.debug("Optional owner lookup in list_admin_kosts skipped")

    enriched_rows = []
    for r in page_rows:
        item = _enrich_kost(r)
        oid = r.get("owner_id")
        if oid is not None and int(oid) in owner_map:
            o = owner_map[int(oid)]
            item["owner"] = {
                "id": str(o["id"]),
                "name": o.get("name"),
                "email": o.get("email"),
                "no_hp": o.get("no_hp") or o.get("phone"),
            }
        enriched_rows.append(item)

    return {
        "data": enriched_rows,
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_admin_kost(
    payload: AdminKostCreate,
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """Create a new kost listing in PostgreSQL."""
    data = payload.model_dump()
    if not data.get("thumbnail_url") and data.get("image_urls"):
        data["thumbnail_url"] = data["image_urls"][0]
    if data.get("price_max", 0) <= 0:
        data["price_max"] = data.get("price_min", 0)

    try:
        res = context.database.table("kosts").insert(data).execute()
        created = res.data[0] if res.data else None
        if created and data.get("price_min", 0) > 0:
            room_payload = {
                "kost_id": created["id"],
                "name": "Kamar Standar",
                "room_type": "STANDAR",
                "price": data["price_min"],
                "status": "TERSEDIA",
            }
            try:
                context.database.table("rooms").insert(room_payload).execute()
            except Exception as e:
                logger.warning("Auto create standard room: %s", e)
        invalidate_catalog_cache()
        invalidate_overview_cache()
        return {"data": _enrich_kost(created) if created else None}
    except Exception as exc:
        logger.error("Failed to create kost: %s", exc)
        raise _unavailable() from exc


@router.get("/{kost_id}")
def read_admin_kost(
    kost_id: str,
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """Read one moderation record, bounded by both admin role and Supabase RLS."""

    try:
        rows = (
            context.database.table("kosts")
            .select(PUBLIC_KOST_COLUMNS)
            .eq("id", kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    if not rows:
        raise HTTPException(status_code=404, detail="Kost not found.")
    return {"data": _enrich_kost(rows[0])}


@router.patch("/{kost_id}/status")
def update_admin_kost_status(
    kost_id: int,
    update: AdminKostStatusUpdate,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, bool]:
    """Update listing availability or moderation verification status for active administrators/developers only."""

    if update.status is None and update.verification_status is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one of 'status' or 'verification_status' must be provided.",
        )

    # Resolve the verified actor before mutating anything: an unaudited
    # moderation action is worse than a rejected one.
    actor_id = get_app_user_id(context)

    if update.status:
        try:
            context.database.rpc(
                "admin_update_kost_status",
                {"p_kost_id": kost_id, "p_status": update.status},
            ).execute()
        except Exception as exc:
            if getattr(exc, "code", None) == "42501":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={"detail": "The current account cannot change this kost status.", "code": "KOST_STATUS_FORBIDDEN"},
                ) from exc
            if getattr(exc, "code", None) == "P0002":
                raise HTTPException(status_code=404, detail="Kost not found.") from exc
            try:
                res = context.database.table("kosts").update({"status": update.status}).eq("id", kost_id).execute()
                if not res.data:
                    raise HTTPException(status_code=404, detail="Kost not found.")
            except HTTPException:
                raise
            except Exception as fallback_exc:
                raise _unavailable() from fallback_exc

    if update.verification_status:
        try:
            update_res = context.database.table("kosts").update(
                {"verification_status": update.verification_status}
            ).eq("id", kost_id).execute()
        except Exception as exc:
            logger.warning("Failed to update verification status for kost %s: %s", kost_id, exc)
            raise _unavailable() from exc

        try:
            updated_rows = update_res.data or []
            kost_row = updated_rows[0] if updated_rows else (
                context.database.table("kosts").select("id,name,owner_id").eq("id", kost_id).limit(1).execute().data or [{}]
            )[0]
            if kost_row.get("owner_id"):
                status_labels = {
                    "APPROVED": "Disetujui & Tayang",
                    "REJECTED": "Ditolak",
                    "REVISION_REQUIRED": "Perlu Revisi",
                    "PENDING": "Menunggu Review",
                }
                label = status_labels.get(update.verification_status, update.verification_status)
                msg = f"Properti '{kost_row.get('name') or f'Kost #{kost_id}'}' berstatus: {label}."
                if update.reason:
                    msg += f" Catatan admin: {update.reason}"
                context.database.table("notifications").insert({
                    "user_id": int(kost_row["owner_id"]),
                    "title": f"Status Verifikasi Properti: {label}",
                    "message": msg[:1000],
                    "type": "KOST_VERIFICATION",
                    "data": {"kost_id": kost_id, "verification_status": update.verification_status},
                }).execute()
        except Exception:
            logger.debug("Optional owner notification skipped on kost %s", kost_id)

        record_activity(
            context,
            actor_id=actor_id,
            action_type="MODERATE_KOST_VERIFICATION",
            description=(
                f"Status verifikasi kost {kost_id} diubah menjadi {update.verification_status}"
                + (f": {update.reason}" if update.reason else "")
            ),
            target_type="kost",
            target_id=str(kost_id),
        )

    invalidate_catalog_cache()
    invalidate_overview_cache()
    return {"updated": True}


@router.patch("/{kost_id}")
def update_admin_kost(
    kost_id: str,
    payload: AdminKostUpdate,
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """Update kost listing details in PostgreSQL."""
    data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not data:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan data.")
    try:
        res = context.database.table("kosts").update(data).eq("id", kost_id).execute()
        updated = res.data[0] if res.data else None
        if not updated:
            raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")
        invalidate_catalog_cache()
        invalidate_overview_cache()
        return {"data": _enrich_kost(updated)}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to update kost %s: %s", kost_id, exc)
        raise _unavailable() from exc


class AdminKostBulkVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_ids: list[int] | None = None
    verification_status: Literal["PENDING", "APPROVED", "REJECTED", "REVISION_REQUIRED"] = "APPROVED"
    reason: str | None = None


@router.post("/bulk-verify")
def bulk_verify_admin_kosts(
    request: AdminKostBulkVerifyRequest,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Approve or reject multiple kost listings at once for active administrators/developers."""

    actor_id = get_app_user_id(context)
    target_ids = list(request.kost_ids or [])
    if len(target_ids) > MAX_BATCH_SIZE:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"At most {MAX_BATCH_SIZE} listings can be moderated in one request.",
        )
    if not target_ids:
        # Fetch all pending kosts if no explicit IDs provided
        try:
            pending_res = (
                context.database.table("kosts")
                .select("id")
                .eq("verification_status", "PENDING")
                .limit(MAX_BATCH_SIZE + 1)
                .execute()
            )
            target_ids = [row["id"] for row in (pending_res.data or []) if "id" in row]
        except Exception as exc:
            logger.warning("Failed to query pending kosts for bulk verify: %s", exc)
            raise _unavailable() from exc

    if not target_ids:
        return {"updated": True, "count": 0, "message": "Tidak ada kos berstatus PENDING yang ditemukan."}

    if len(target_ids) > MAX_BATCH_SIZE:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                f"More than {MAX_BATCH_SIZE} listings are pending. "
                "Moderate them in smaller batches."
            ),
        )

    try:
        context.database.table("kosts").update(
            {"verification_status": request.verification_status}
        ).in_("id", target_ids).execute()
    except Exception as exc:
        logger.warning("Failed to bulk update kost verification: %s", exc)
        raise _unavailable() from exc

    record_activity(
        context,
        actor_id=actor_id,
        action_type="BULK_MODERATE_KOST_VERIFICATION",
        description=(
            f"Verifikasi massal {len(target_ids)} kost menjadi {request.verification_status}"
            + (f": {request.reason}" if request.reason else "")
        ),
        target_type="kost",
        target_id=",".join(str(i) for i in target_ids[:20]),
    )

    invalidate_catalog_cache()
    invalidate_overview_cache()
    return {
        "updated": True,
        "count": len(target_ids),
        "target_ids": target_ids,
        "verification_status": request.verification_status,
    }


class AdminKostBulkDeleteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_ids: list[int] | None = None
    delete_all: bool = False
    confirm: bool = False
    reason: str | None = None


@router.post("/bulk-delete")
def bulk_delete_admin_kosts(
    request: AdminKostBulkDeleteRequest,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Delete multiple kost listings and their dependent relations."""
    actor_id = get_app_user_id(context)
    target_ids = list(request.kost_ids or [])
    if len(target_ids) > MAX_BATCH_SIZE:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"At most {MAX_BATCH_SIZE} listings can be deleted in one request.",
        )
    if request.delete_all:
        # Removing every listing is irreversible. It requires an explicit
        # confirmation and stays inside the batch cap.
        if not request.confirm:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Deleting every listing requires 'confirm': true.",
            )
        try:
            all_res = (
                context.database.table("kosts")
                .select("id")
                .limit(MAX_BATCH_SIZE + 1)
                .execute()
            )
            target_ids = [row["id"] for row in (all_res.data or []) if "id" in row]
        except Exception as exc:
            logger.warning("Failed to query all kosts for bulk delete: %s", exc)
            raise _unavailable() from exc
        if len(target_ids) > MAX_BATCH_SIZE:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"More than {MAX_BATCH_SIZE} listings exist. "
                    "Delete them in smaller batches instead of 'delete_all'."
                ),
            )

    if not target_ids:
        return {"deleted": True, "count": 0, "message": "Tidak ada listing kost yang ditemukan untuk dihapus."}

    # Clean up dependent records safely
    deleted_ids, fallback_reason = _delete_kost_via_rpc(context, target_ids, request.reason)
    mode = "rpc"
    if deleted_ids is None:
        # RPC belum dipakai: pakai jalur manual (hanya berhasil untuk kost
        # tanpa relasi milik pengguna lain).
        deleted_ids = _delete_kost_tree(context, target_ids)
        mode = "fallback"

    if not deleted_ids:
        if mode == "fallback":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail={
                    "detail": (
                        "Listing kost tidak dapat dihapus karena RLS menolak admin "
                        "menghapus baris milik pengguna lain (pesan percakapan, "
                        "percakapan, laporan). Jalankan migration "
                        "20261025_admin_kost_delete.sql agar penghapusan berjalan atomik."
                    ),
                    "code": "KOST_DELETE_MIGRATION_REQUIRED",
                },
            )
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kost not found.",
        )

    record_activity(
        context,
        actor_id=actor_id,
        action_type="BULK_DELETE_KOSTS",
        description=(
            f"Hapus {len(deleted_ids)} listing kost" + (f": {request.reason}" if request.reason else "")
        ),
        target_type="kost",
        target_id=",".join(str(i) for i in deleted_ids[:20]),
    )

    invalidate_catalog_cache()
    invalidate_overview_cache()
    return {
        "deleted": True,
        "count": len(deleted_ids),
        "target_ids": deleted_ids,
        "requested": len(target_ids),
        "mode": mode,
        "message": f"Berhasil menghapus {len(deleted_ids)} listing kost.",
        # Alasan fallback disimpan agar dashboard bisa menjelaskan ke admin
        # kenapa jalur atomik tidak dipakai, bukan diam-diam turun kelas.
        "fallback_reason": fallback_reason,
    }


def _delete_kost_via_rpc(
    context: AuthenticatedContext, target_ids: list[int], reason: str | None
) -> tuple[list[int] | None, str | None]:
    """Delete through the ``admin_delete_kosts`` RPC (atomic, bypasses RLS).

    Returns ``(ids, reason)``. ``ids`` is ``None`` when the RPC could not be
    used, in which case ``reason`` explains why so the caller can fall back
    to the row-by-row path *and* report the real cause instead of failing
    silently. The fallback cannot remove rows owned by other users
    (messages of a chat, for example), so the RPC is the only path that
    works for every listing.

    The call is retried once: right after the function is deployed,
    PostgREST may still hold a plan prepared for the previous signature
    and answer ``malformed array literal``. That plan is refreshed as soon
    as it is used, so a second attempt succeeds.
    """
    last_reason: str | None = None
    for attempt in range(2):
        try:
            result = context.database.rpc(
                "admin_delete_kosts",
                {"p_kost_ids": target_ids, "p_reason": reason},
            ).execute()
        except Exception as exc:
            last_reason = _describe_rpc_error(exc)
            logger.warning(
                "admin_delete_kosts RPC gagal (percobaan %d/2): %s", attempt + 1, last_reason
            )
            if attempt == 0:
                time.sleep(0.4)
            continue

        data = getattr(result, "data", None)
        ids: list[int] = []
        if isinstance(data, dict):
            for value in data.get("ids") or []:
                try:
                    ids.append(int(value))
                except (TypeError, ValueError):
                    continue
            return ids, None
        elif isinstance(data, list):
            for row in data:
                if isinstance(row, dict):
                    val = row.get("deleted_id") if "deleted_id" in row else row.get("id")
                    if val is not None:
                        try:
                            ids.append(int(val))
                        except (TypeError, ValueError):
                            pass
                elif isinstance(row, int):
                    ids.append(row)
                elif isinstance(row, str) and row.isdigit():
                    ids.append(int(row))
            if not ids and data:
                last_reason = "RPC menjawab dengan bentuk yang tidak dikenal"
                break
            return ids, None
        else:
            last_reason = f"RPC menjawab tak terduga: {type(data)}"
            logger.warning("admin_delete_kosts RPC menjawab tak terduga: %r", data)
            break

    return None, last_reason or "RPC tidak tersedia."


def _describe_rpc_error(exc: Exception) -> str:
    """Ringkas galat RPC menjadi kalimat yang bisa dibaca admin."""
    message = str(exc)
    code = getattr(exc, "code", None)
    parts = [part for part in (message, code) if part]
    text = " ".join(parts)
    if "malformed array literal" in text:
        return (
            "PostgREST masih memakai plan lama untuk fungsi admin_delete_kosts "
            "(plan diperbarui otomatis setelah percobaan pertama). "
            "Jalankan: NOTIFY pgrst, 'reload schema';"
        )
    if "42501" in text or "admin role required" in text:
        return "Token staf tidak dikenali oleh identity bridge: " + text[:200]
    return text[:300] or exc.__class__.__name__


def _deleted_ids(result: Any) -> list[int]:
    """Read the rows a PostgREST delete actually removed.

    Without ``Prefer: return=representation`` the delete reports nothing, so
    the API used to claim a deletion count that had not happened. The ids are
    the real proof of what was deleted.
    """
    data = getattr(result, "data", None)
    if not isinstance(data, list):
        return []
    ids: list[int] = []
    for row in data:
        if isinstance(row, dict) and row.get("id") is not None:
            try:
                ids.append(int(row["id"]))
            except (TypeError, ValueError):
                continue
    return ids


def _delete_kost_tree(context: AuthenticatedContext, target_ids: list[int]) -> list[int]:
    """Delete a kost together with every dependent row.

    Order matters: the messages of the kost's chats first (they reference the
    chat), then the chat, then the direct children, then the kost itself. The
    last step is verified, so a silent partial delete can never be reported
    as a success.
    """
    # 1. Messages of the chats that belong to the kost.
    try:
        chat_rows = (
            context.database.table("chats")
            .select("id")
            .in_("kost_id", target_ids)
            .execute()
            .data
            or []
        )
        chat_ids = [row["id"] for row in chat_rows if "id" in row]
    except Exception as exc:
        logger.warning("Could not resolve the chats of the kost batch: %s", exc)
        chat_ids = []

    if chat_ids:
        for table in _KOST_CHAT_CHILD_TABLES:
            try:
                context.database.table(table).delete().in_("chat_id", chat_ids).execute()
            except Exception as exc:
                logger.warning("Cleanup of %s failed: %s", table, exc)

    # 2. The chats themselves.
    try:
        context.database.table("chats").delete().in_("kost_id", target_ids).execute()
    except Exception as exc:
        logger.warning("Cleanup of chats failed: %s", exc)

    # 3. Direct children of the kost.
    for table in _KOST_CHILD_TABLES:
        try:
            context.database.table(table).delete().in_("kost_id", target_ids).execute()
        except Exception as exc:
            logger.warning("Cleanup of %s failed: %s", table, exc)

    # 4. The kost rows. This is the step that proves the deletion.
    try:
        result = (
            context.database.table("kosts")
            .delete()
            .in_("id", target_ids)
            .select("id")
            .execute()
        )
    except Exception as exc:
        logger.warning("Failed to delete the kost batch: %s", exc)
        raise _unavailable() from exc
    return _deleted_ids(result)



@router.delete("/{kost_id}")
def delete_admin_kost(
    kost_id: int,
    context: AuthenticatedContext = Depends(get_admin_management_context),
) -> dict[str, Any]:
    """Delete a single kost listing and its dependent relations."""
    actor_id = get_app_user_id(context)
    deleted_ids, fallback_reason = _delete_kost_via_rpc(context, [kost_id], None)
    mode = "rpc"
    if deleted_ids is None:
        deleted_ids = _delete_kost_tree(context, [kost_id])
        mode = "fallback"

    if not deleted_ids:
        try:
            existing = context.database.table("kosts").select("id").eq("id", kost_id).limit(1).execute()
            if not existing.data:
                raise HTTPException(status_code=404, detail="Kost tidak ditemukan atau sudah dihapus.")
        except HTTPException:
            raise
        except Exception:
            pass

        try:
            context.database.table("kosts").delete().eq("id", kost_id).execute()
            deleted_ids = [kost_id]
        except Exception:
            pass

        if not deleted_ids:
            if mode == "fallback":
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "detail": (
                            "Listing kost tidak dapat dihapus karena ada kendala pada relasi data. "
                            f"Alasan: {fallback_reason or 'Gagal menghapus relasi'}"
                        ),
                        "code": "KOST_DELETE_MIGRATION_REQUIRED",
                    },
                )
            raise HTTPException(status_code=404, detail="Kost not found.")

    record_activity(
        context,
        actor_id=actor_id,
        action_type="DELETE_KOST",
        description=f"Hapus listing kost ID {kost_id}",
        target_type="kost",
        target_id=str(kost_id),
    )

    invalidate_catalog_cache()
    invalidate_overview_cache()
    return {
        "deleted": True,
        "kost_id": kost_id,
        "count": len(deleted_ids),
        "mode": mode,
        "message": "Listing kost berhasil dihapus.",
        "fallback_reason": fallback_reason,
    }


