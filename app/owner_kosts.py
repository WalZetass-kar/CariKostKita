"""Owner-scoped listing read and CRUD endpoints backed by JWT identity and PostgreSQL."""

from __future__ import annotations

import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.activity_logs import record_activity
from app.admin_overview import invalidate_overview_cache
from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.kosts import PUBLIC_KOST_COLUMNS, ROOM_COLUMNS, _enrich_kost, invalidate_catalog_cache
from app.recommendations import notify_waitlist_if_available

logger = logging.getLogger("carikostkita_api.owner_kosts")
router = APIRouter(prefix="/api/v1/me/owner-kosts", tags=["owner-kosts"])
OWNER_KOST_COLUMNS = "id,name,status,verification_status,created_at"
_ALLOWED_OWNER_ROLES = {"owner", "pemilik", "admin", "developer", "super_admin"}
_STAFF_ROLES = {"admin", "developer", "super_admin"}


class OwnerKostStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["TERSEDIA", "PENUH", "TIDAK_AKTIF"]


class OwnerKostCreate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str = Field(min_length=2, max_length=150)
    address: str = Field(min_length=5, max_length=500)
    description: str = Field(default="", max_length=4000)
    no_whatsapp: str | None = Field(default=None, max_length=32)
    gender_type: Literal["PUTRA", "PUTRI", "CAMPUR"] = "CAMPUR"
    price_min: float = Field(ge=0)
    price_max: float = Field(default=0, ge=0)
    total_kamar: int = Field(default=1, ge=1, le=1000)
    kamar_tersedia: int | None = Field(default=None, ge=0, le=1000)
    facilities: list[str] = Field(default_factory=list)
    image_urls: list[str] = Field(default_factory=list)
    thumbnail_url: str | None = Field(default=None, max_length=2048)
    province: str | None = Field(default="Riau", max_length=100)
    city: str | None = Field(default="Kota Pekanbaru", max_length=100)
    district: str | None = Field(default=None, max_length=100)
    village: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    save_as_draft: bool = False


class OwnerKostUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    name: str | None = Field(default=None, min_length=2, max_length=150)
    address: str | None = Field(default=None, min_length=5, max_length=500)
    description: str | None = Field(default=None, max_length=4000)
    no_whatsapp: str | None = Field(default=None, max_length=32)
    gender_type: Literal["PUTRA", "PUTRI", "CAMPUR"] | None = None
    price_min: float | None = Field(default=None, ge=0)
    price_max: float | None = Field(default=None, ge=0)
    total_kamar: int | None = Field(default=None, ge=1, le=1000)
    kamar_tersedia: int | None = Field(default=None, ge=0, le=1000)
    facilities: list[str] | None = None
    image_urls: list[str] | None = None
    thumbnail_url: str | None = Field(default=None, max_length=2048)
    province: str | None = Field(default=None, max_length=100)
    city: str | None = Field(default=None, max_length=100)
    district: str | None = Field(default=None, max_length=100)
    village: str | None = Field(default=None, max_length=100)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    status: Literal["TERSEDIA", "PENUH", "TIDAK_AKTIF"] | None = None
    submit_for_verification: bool = False


def _unavailable() -> HTTPException:
    logger.warning("Supabase owner kost query failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Owner listing data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def _resolve_caller_role(context: AuthenticatedContext, user_id: int) -> str:
    try:
        rows = (
            context.database.table("users")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if rows and rows[0].get("role"):
            return str(rows[0]["role"]).strip().lower()
    except Exception:
        logger.debug("Optional role lookup from users table fell back to token metadata")
    meta = (context.user or {}).get("user_metadata") or {}
    return str(meta.get("role") or "user").strip().lower()


def _require_owner_role(context: AuthenticatedContext) -> tuple[int, str]:
    owner_id = get_app_user_id(context)
    role = _resolve_caller_role(context, owner_id)
    if role not in _ALLOWED_OWNER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "detail": "Akun harus terverifikasi sebagai Pemilik Kost untuk mengelola properti.",
                "code": "OWNER_ROLE_REQUIRED",
            },
        )
    return owner_id, role


def _load_owned_kost(context: AuthenticatedContext, kost_id: int, caller_id: int, caller_role: str) -> dict[str, Any]:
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
        raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")
    kost = rows[0]
    if caller_role not in _STAFF_ROLES and str(kost.get("owner_id")) != str(caller_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"detail": "Anda tidak memiliki akses ke properti ini.", "code": "KOST_FORBIDDEN"},
        )
    return kost


def _invalidate_caches() -> None:
    invalidate_catalog_cache()
    invalidate_overview_cache()


@router.get("")
def list_my_owner_kosts(
    context: AuthenticatedContext = Depends(get_authenticated_context),
    q: str | None = Query(default=None, max_length=100),
    verification_status: str | None = Query(default=None, max_length=40),
    status_filter: str | None = Query(default=None, alias="status", max_length=40),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=100),
) -> dict[str, Any]:
    """List listings owned by the caller with enriched details and Android-compatible keys."""

    owner_id = get_app_user_id(context)
    start = (page - 1) * page_size

    def _run_query(columns: str) -> list[dict[str, Any]]:
        query = (
            context.database.table("kosts")
            .select(columns)
            .eq("owner_id", owner_id)
        )
        if verification_status and verification_status.strip():
            query = query.eq("verification_status", verification_status.strip().upper())
        if status_filter and status_filter.strip():
            query = query.eq("status", status_filter.strip().upper())
        if q and q.strip():
            keyword = q.strip().replace("%", "\\%").replace("_", "\\_")
            query = query.ilike("name", f"%{keyword}%")
        return (
            query.order("created_at", desc=True)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )

    try:
        try:
            rows = _run_query(PUBLIC_KOST_COLUMNS)
        except Exception:
            rows = _run_query(OWNER_KOST_COLUMNS)
    except Exception as exc:
        raise _unavailable() from exc

    has_more = len(rows) > page_size
    enriched = [_enrich_kost(r) for r in rows[:page_size]]
    return {
        "data": enriched,
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/{kost_id}")
def read_my_owner_kost(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Read detailed projection and room inventory for one owned listing."""
    caller_id, caller_role = _require_owner_role(context)
    kost = _load_owned_kost(context, kost_id, caller_id, caller_role)
    rooms: list[dict[str, Any]] = []
    try:
        rooms = (
            context.database.table("rooms")
            .select(ROOM_COLUMNS)
            .eq("kost_id", kost_id)
            .order("id")
            .execute()
            .data
            or []
        )
    except Exception:
        logger.debug("Optional rooms fetch skipped for owner kost %s", kost_id)
    return {"data": _enrich_kost(kost), "rooms": rooms}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_my_owner_kost(
    payload: OwnerKostCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a new kost listing as verified owner; status starts as PENDING for admin verification."""
    owner_id, _ = _require_owner_role(context)

    clean_images = [u.strip() for u in payload.image_urls if u and u.strip()]
    clean_facilities = [f.strip() for f in payload.facilities if f and f.strip()]
    thumb = (payload.thumbnail_url or "").strip() or (clean_images[0] if clean_images else None)
    price_min = float(payload.price_min)
    price_max = float(payload.price_max) if float(payload.price_max) >= price_min else price_min
    kamar_tersedia = (
        min(payload.kamar_tersedia, payload.total_kamar)
        if payload.kamar_tersedia is not None
        else payload.total_kamar
    )

    insert_data: dict[str, Any] = {
        "owner_id": owner_id,
        "name": payload.name.strip(),
        "address": payload.address.strip(),
        "description": payload.description.strip(),
        "no_whatsapp": payload.no_whatsapp.strip() if payload.no_whatsapp else None,
        "gender_type": payload.gender_type,
        "price_min": price_min,
        "price_max": price_max,
        "total_kamar": payload.total_kamar,
        "kamar_tersedia": kamar_tersedia,
        "facilities": clean_facilities,
        "image_urls": clean_images,
        "thumbnail_url": thumb,
        "province": payload.province.strip() if payload.province else "Riau",
        "city": payload.city.strip() if payload.city else "Kota Pekanbaru",
        "district": payload.district.strip() if payload.district else None,
        "village": payload.village.strip() if payload.village else None,
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "status": "TIDAK_AKTIF" if payload.save_as_draft else "TERSEDIA",
        # Owners can never self-approve; every new submission enters admin verification queue.
        "verification_status": "PENDING",
    }

    try:
        res = context.database.table("kosts").insert(insert_data).execute()
        created = res.data[0] if res.data else insert_data
    except Exception as exc:
        logger.error("Failed to create owner kost: %s", exc)
        raise _unavailable() from exc

    if created and created.get("id") and price_min > 0:
        try:
            context.database.table("rooms").insert({
                "kost_id": created["id"],
                "name": "Kamar Standar",
                "room_type": payload.gender_type,
                "price": price_min,
                "status": "TERSEDIA" if kamar_tersedia > 0 else "TERISI",
            }).execute()
        except Exception as room_exc:
            logger.debug("Optional initial room creation skipped: %s", room_exc)

    _invalidate_caches()
    record_activity(
        context,
        actor_id=owner_id,
        action_type="OWNER_CREATE_KOST",
        description=f"Pemilik mengajukan listing kost baru '{insert_data['name']}'",
        target_type="kost",
        target_id=str(created.get("id") or ""),
    )
    return {"data": _enrich_kost(created), "message": "Properti berhasil ditambahkan dan masuk antrean verifikasi admin."}


@router.patch("/{kost_id}")
def update_my_owner_kost(
    payload: OwnerKostUpdate,
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update fields on an owned kost listing without permitting self-approval."""
    caller_id, caller_role = _require_owner_role(context)
    existing = _load_owned_kost(context, kost_id, caller_id, caller_role)

    raw_data = payload.model_dump(exclude_unset=True)
    submit_for_verification = bool(raw_data.pop("submit_for_verification", False))
    update_data: dict[str, Any] = {}

    for key, val in raw_data.items():
        if key == "facilities" and isinstance(val, list):
            update_data[key] = [f.strip() for f in val if f and str(f).strip()]
        elif key == "image_urls" and isinstance(val, list):
            update_data[key] = [u.strip() for u in val if u and str(u).strip()]
        elif isinstance(val, str):
            update_data[key] = val.strip()
        elif val is not None:
            update_data[key] = val

    if "image_urls" in update_data and not update_data.get("thumbnail_url"):
        imgs = update_data["image_urls"]
        if imgs and not existing.get("thumbnail_url"):
            update_data["thumbnail_url"] = imgs[0]

    p_min = update_data.get("price_min", existing.get("price_min"))
    p_max = update_data.get("price_max", existing.get("price_max"))
    if p_min is not None and (p_max is None or float(p_max) < float(p_min)):
        update_data["price_max"] = float(p_min)

    if submit_for_verification:
        update_data["verification_status"] = "PENDING"
        if update_data.get("status") == "TIDAK_AKTIF" or (
            existing.get("status") == "TIDAK_AKTIF" and "status" not in update_data
        ):
            update_data["status"] = "TERSEDIA"

    if not update_data:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan data.")

    try:
        res = (
            context.database.table("kosts")
            .update(update_data)
            .eq("id", kost_id)
            .execute()
        )
        updated = res.data[0] if res.data else {**existing, **update_data}
    except Exception as exc:
        logger.error("Failed to update owner kost %s: %s", kost_id, exc)
        raise _unavailable() from exc

    _invalidate_caches()
    became_available = (
        str(updated.get("status") or "").upper() == "TERSEDIA"
        and (
            str(existing.get("status") or "").upper() == "PENUH"
            or int(existing.get("kamar_tersedia") or 0) <= 0
            or int(updated.get("kamar_tersedia") or 0) > 0
        )
    )
    if became_available:
        notify_waitlist_if_available(
            context.database, kost_id, kost_name=updated.get("name")
        )
    record_activity(
        context,
        actor_id=caller_id,
        action_type="OWNER_UPDATE_KOST",
        description=f"Pemilik memperbarui properti kost #{kost_id}",
        target_type="kost",
        target_id=str(kost_id),
    )
    return {"data": _enrich_kost(updated)}


@router.delete("/{kost_id}")
def archive_my_owner_kost(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Soft-archive an owned kost listing by setting status to TIDAK_AKTIF."""
    caller_id, caller_role = _require_owner_role(context)
    _load_owned_kost(context, kost_id, caller_id, caller_role)
    try:
        context.database.table("kosts").update({"status": "TIDAK_AKTIF"}).eq("id", kost_id).execute()
    except Exception as exc:
        logger.error("Failed to archive owner kost %s: %s", kost_id, exc)
        raise _unavailable() from exc

    _invalidate_caches()
    became_available = (
        str(updated.get("status") or "").upper() == "TERSEDIA"
        and (
            str(existing.get("status") or "").upper() == "PENUH"
            or int(existing.get("kamar_tersedia") or 0) <= 0
            or int(updated.get("kamar_tersedia") or 0) > 0
        )
    )
    if became_available:
        notify_waitlist_if_available(
            context.database, kost_id, kost_name=updated.get("name")
        )
    record_activity(
        context,
        actor_id=caller_id,
        action_type="OWNER_ARCHIVE_KOST",
        description=f"Pemilik menonaktifkan properti kost #{kost_id}",
        target_type="kost",
        target_id=str(kost_id),
    )
    return {"deleted": True, "archived": True, "id": kost_id}


@router.post("/{kost_id}/resubmit")
def resubmit_my_kost(
    kost_id: int,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Move only the caller's rejected/revision-requested kost back to review."""

    caller_id = get_app_user_id(context)
    try:
        context.database.rpc(
            "resubmit_kost_for_current_app_user", {"p_kost_id": kost_id}
        ).execute()
    except Exception as exc:
        if getattr(exc, "code", None) == "42501":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"detail": "This kost cannot be resubmitted by the current account.", "code": "RESUBMIT_FORBIDDEN"},
            ) from exc
        # Fallback if RPC is absent on VPS
        try:
            rows = (
                context.database.table("kosts")
                .select("id,owner_id,verification_status")
                .eq("id", kost_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not rows:
                raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")
            if str(rows[0].get("owner_id")) != str(caller_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={"detail": "This kost cannot be resubmitted by the current account.", "code": "RESUBMIT_FORBIDDEN"},
                )
            context.database.table("kosts").update(
                {"verification_status": "PENDING", "status": "TERSEDIA"}
            ).eq("id", kost_id).eq("owner_id", caller_id).execute()
        except HTTPException:
            raise
        except Exception as fallback_exc:
            logger.warning("Supabase owner kost resubmission failed: %s", fallback_exc)
            raise _unavailable() from fallback_exc

    _invalidate_caches()
    return {"resubmitted": True}


@router.patch("/{kost_id}/status")
def update_my_kost_status(
    kost_id: int,
    update: OwnerKostStatusUpdate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Change availability only on a listing owned by the active owner."""

    caller_id = get_app_user_id(context)
    try:
        context.database.rpc(
            "update_my_kost_status_for_current_app_user",
            {"p_kost_id": kost_id, "p_status": update.status},
        ).execute()
    except Exception as exc:
        if getattr(exc, "code", None) == "42501":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={"detail": "This kost status cannot be changed by the current account.", "code": "KOST_STATUS_FORBIDDEN"},
            ) from exc
        try:
            rows = (
                context.database.table("kosts")
                .select("id,owner_id")
                .eq("id", kost_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            if not rows:
                raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")
            if str(rows[0].get("owner_id")) != str(caller_id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={"detail": "This kost status cannot be changed by the current account.", "code": "KOST_STATUS_FORBIDDEN"},
                )
            context.database.table("kosts").update({"status": update.status}).eq("id", kost_id).eq("owner_id", caller_id).execute()
        except HTTPException:
            raise
        except Exception as fallback_exc:
            logger.warning("Supabase owner kost status update failed: %s", fallback_exc)
            raise _unavailable() from fallback_exc

    _invalidate_caches()
    if update.status == "TERSEDIA":
        notify_waitlist_if_available(context.database, kost_id)
    return {"updated": True}
