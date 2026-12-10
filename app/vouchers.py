"""Fitur H (Ezar): Promo Engine, Kuliah Entry Vouchers, and Annual Rent Discounts."""

from __future__ import annotations

from datetime import datetime, timezone
import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.vouchers")
router = APIRouter(prefix="/api/v1/vouchers", tags=["vouchers"])

VOUCHER_COLUMNS = (
    "id,owner_id,kost_id,code,title,description,discount_type,discount_value,"
    "max_discount_amount,min_duration_months,quota,used_count,is_active,"
    "starts_at,expires_at,created_at,updated_at"
)
_OWNER_ROLES = {"owner", "pemilik", "admin", "staff", "developer", "super_admin"}
_ADMIN_ROLES = {"admin", "staff", "developer", "super_admin"}


class VoucherCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    title: str = Field(min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    discount_type: Literal["PERCENTAGE", "FIXED"] = "PERCENTAGE"
    discount_value: float = Field(gt=0, le=50_000_000)
    max_discount_amount: float | None = Field(default=None, ge=0, le=50_000_000)
    min_duration_months: int = Field(default=1, ge=1, le=24)
    quota: int = Field(default=50, ge=1, le=100_000)
    kost_id: int | None = Field(default=None, ge=1)
    starts_at: datetime | None = None
    expires_at: datetime | None = None


class VoucherUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    max_discount_amount: float | None = Field(default=None, ge=0, le=50_000_000)
    min_duration_months: int | None = Field(default=None, ge=1, le=24)
    quota: int | None = Field(default=None, ge=1, le=100_000)
    is_active: bool | None = None
    expires_at: datetime | None = None


class VoucherValidateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    code: str = Field(min_length=2, max_length=40)
    kost_id: int = Field(ge=1)
    duration_months: int = Field(default=1, ge=1, le=24)
    base_amount: float = Field(default=0, ge=0)


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _parse_dt(val: Any) -> datetime | None:
    if not val:
        return None
    if isinstance(val, datetime):
        return val if val.tzinfo else val.replace(tzinfo=timezone.utc)
    try:
        parsed = datetime.fromisoformat(str(val).replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _resolve_role(context: AuthenticatedContext, user_id: int) -> str:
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
        logger.debug("Role lookup fell back to token metadata")
    meta = (context.user or {}).get("user_metadata") or {}
    return str(meta.get("role") or "user").strip().lower()


def _require_owner_or_admin(context: AuthenticatedContext) -> tuple[int, str]:
    user_id = get_app_user_id(context)
    role = _resolve_role(context, user_id)
    if role not in _OWNER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya Pemilik Kost atau Admin yang dapat mengelola voucher.",
        )
    return user_id, role


def evaluate_voucher(
    db: Any,
    *,
    code: str,
    kost_id: int,
    duration_months: int,
    base_amount: float,
    user_id: int | None = None,
) -> dict[str, Any]:
    """Validate voucher rules and compute discount amount safely."""
    clean_code = code.strip().upper()
    if not clean_code:
        raise HTTPException(status_code=400, detail="Kode voucher tidak boleh kosong.")

    try:
        rows = (
            db.table("vouchers")
            .select(VOUCHER_COLUMNS)
            .eq("code", clean_code)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to lookup voucher %s: %s", clean_code, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memeriksa kode voucher.",
        ) from exc

    if not rows:
        raise HTTPException(status_code=404, detail=f"Voucher '{clean_code}' tidak ditemukan.")

    voucher = rows[0]
    if not bool(voucher.get("is_active", True)):
        raise HTTPException(status_code=400, detail="Voucher sudah tidak aktif.")

    now = _now_utc()
    starts_at = _parse_dt(voucher.get("starts_at"))
    expires_at = _parse_dt(voucher.get("expires_at"))
    if starts_at and now < starts_at:
        raise HTTPException(status_code=400, detail="Masa berlaku voucher belum dimulai.")
    if expires_at and now > expires_at:
        raise HTTPException(status_code=400, detail="Voucher sudah kedaluwarsa.")

    quota = int(voucher.get("quota") or 0)
    used_count = int(voucher.get("used_count") or 0)
    if quota > 0 and used_count >= quota:
        raise HTTPException(status_code=400, detail="Kuota voucher sudah habis.")

    v_kost_id = voucher.get("kost_id")
    if v_kost_id is not None and int(v_kost_id) != int(kost_id):
        raise HTTPException(status_code=400, detail="Voucher ini tidak berlaku untuk kost yang dipilih.")

    min_months = int(voucher.get("min_duration_months") or 1)
    if duration_months < min_months:
        raise HTTPException(
            status_code=400,
            detail=f"Voucher '{clean_code}' membutuhkan minimal sewa {min_months} bulan.",
        )

    if user_id is not None:
        try:
            prior = (
                db.table("voucher_redemptions")
                .select("id")
                .eq("voucher_id", int(voucher["id"]))
                .eq("user_id", user_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            if prior:
                raise HTTPException(
                    status_code=400,
                    detail="Anda sudah pernah menggunakan voucher ini sebelumnya.",
                )
        except HTTPException:
            raise
        except Exception as exc:
            logger.debug("Optional redemption duplicate check skipped: %s", exc)

    discount_type = str(voucher.get("discount_type") or "PERCENTAGE").upper()
    discount_val = float(voucher.get("discount_value") or 0)
    max_cap = voucher.get("max_discount_amount")

    if discount_type == "PERCENTAGE":
        raw_discount = base_amount * (min(100.0, max(0.0, discount_val)) / 100.0)
        if max_cap is not None and float(max_cap) > 0:
            raw_discount = min(raw_discount, float(max_cap))
    else:
        raw_discount = discount_val

    discount_amount = round(max(0.0, min(base_amount, raw_discount)), 2)
    final_amount = round(max(0.0, base_amount - discount_amount), 2)

    return {
        "valid": True,
        "voucher": voucher,
        "code": clean_code,
        "discount_type": discount_type,
        "discount_amount": discount_amount,
        "base_amount": round(base_amount, 2),
        "final_amount": final_amount,
    }


def record_voucher_redemption(
    db: Any,
    *,
    voucher: dict[str, Any],
    user_id: int,
    booking_id: int | None,
    discount_amount: float,
) -> None:
    """Persist voucher redemption and increment used_count safely."""
    try:
        db.table("voucher_redemptions").insert(
            {
                "voucher_id": int(voucher["id"]),
                "user_id": user_id,
                "booking_id": booking_id,
                "discount_amount": discount_amount,
                "redeemed_at": _now_utc().isoformat(),
            }
        ).execute()
        new_used = int(voucher.get("used_count") or 0) + 1
        db.table("vouchers").update(
            {"used_count": new_used, "updated_at": _now_utc().isoformat()}
        ).eq("id", int(voucher["id"])).execute()
    except Exception as exc:
        logger.warning("Failed to record voucher redemption safely: %s", exc)


@router.get("/public")
def list_public_vouchers(
    kost_id: int | None = Query(default=None, ge=1),
) -> dict[str, Any]:
    """List active, unexpired promos (global + optionally specific to kost_id)."""
    try:
        rows = (
            get_database_client()
            .table("vouchers")
            .select(VOUCHER_COLUMNS)
            .eq("is_active", True)
            .order("created_at", desc=True)
            .limit(50)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to load public vouchers: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat daftar promo.",
        ) from exc

    now = _now_utc()
    visible: list[dict[str, Any]] = []
    for v in rows:
        starts_at = _parse_dt(v.get("starts_at"))
        expires_at = _parse_dt(v.get("expires_at"))
        if starts_at and now < starts_at:
            continue
        if expires_at and now > expires_at:
            continue
        if int(v.get("quota") or 0) > 0 and int(v.get("used_count") or 0) >= int(v.get("quota") or 0):
            continue
        v_kost = v.get("kost_id")
        if kost_id is not None and v_kost is not None and int(v_kost) != kost_id:
            continue
        visible.append(v)

    return {"data": visible, "total": len(visible)}


@router.post("/validate")
def validate_voucher_endpoint(payload: VoucherValidateRequest) -> dict[str, Any]:
    """Validate a voucher code and preview discount calculation."""
    result = evaluate_voucher(
        get_database_client(),
        code=payload.code,
        kost_id=payload.kost_id,
        duration_months=payload.duration_months,
        base_amount=payload.base_amount,
    )
    v = result["voucher"]
    return {
        "valid": True,
        "code": result["code"],
        "title": v.get("title"),
        "discount_type": result["discount_type"],
        "discount_value": v.get("discount_value"),
        "min_duration_months": v.get("min_duration_months"),
        "base_amount": result["base_amount"],
        "discount_amount": result["discount_amount"],
        "final_amount": result["final_amount"],
        "message": f"Voucher {result['code']} valid! Hemat Rp{int(result['discount_amount']):,}".replace(",", "."),
    }


@router.get("/manage")
def list_manageable_vouchers(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List vouchers owned by caller (or all vouchers for admin)."""
    user_id, role = _require_owner_or_admin(context)
    try:
        query = context.database.table("vouchers").select(VOUCHER_COLUMNS)
        if role not in _ADMIN_ROLES:
            query = query.eq("owner_id", user_id)
        rows = query.order("created_at", desc=True).limit(100).execute().data or []
        return {"data": rows, "total": len(rows)}
    except Exception as exc:
        logger.warning("Failed to list owner vouchers: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat voucher Anda.",
        ) from exc


@router.post("", status_code=status.HTTP_201_CREATED)
def create_voucher(
    payload: VoucherCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a new promo voucher (Owner for own kost, Admin for any/global)."""
    user_id, role = _require_owner_or_admin(context)
    is_admin = role in _ADMIN_ROLES
    clean_code = payload.code.strip().upper()

    if payload.discount_type == "PERCENTAGE" and payload.discount_value > 100:
        raise HTTPException(status_code=400, detail="Diskon persentase maksimal 100%.")
    if payload.starts_at and payload.expires_at and payload.expires_at <= payload.starts_at:
        raise HTTPException(status_code=400, detail="Tanggal berakhir harus setelah tanggal mulai.")

    if payload.kost_id is not None and not is_admin:
        kost_rows = (
            context.database.table("kosts")
            .select("id,owner_id")
            .eq("id", payload.kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not kost_rows:
            raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")
        if int(kost_rows[0]["owner_id"]) != user_id:
            raise HTTPException(status_code=403, detail="Anda bukan pemilik kost ini.")
    elif payload.kost_id is None and not is_admin:
        raise HTTPException(
            status_code=400,
            detail="Pemilik harus memilih properti kost untuk voucher ini.",
        )

    existing = (
        context.database.table("vouchers")
        .select("id")
        .eq("code", clean_code)
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing:
        raise HTTPException(status_code=409, detail=f"Kode voucher '{clean_code}' sudah digunakan.")

    now_iso = _now_utc().isoformat()
    insert_data = {
        "owner_id": user_id,
        "kost_id": payload.kost_id,
        "code": clean_code,
        "title": payload.title.strip(),
        "description": payload.description.strip() if payload.description else None,
        "discount_type": payload.discount_type,
        "discount_value": payload.discount_value,
        "max_discount_amount": payload.max_discount_amount,
        "min_duration_months": payload.min_duration_months,
        "quota": payload.quota,
        "used_count": 0,
        "is_active": True,
        "starts_at": payload.starts_at.isoformat() if payload.starts_at else None,
        "expires_at": payload.expires_at.isoformat() if payload.expires_at else None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    try:
        res = context.database.table("vouchers").insert(insert_data).execute()
        created = res.data[0] if res.data else insert_data
        return {"data": created, "message": f"Voucher '{clean_code}' berhasil dibuat."}
    except Exception as exc:
        logger.error("Failed to create voucher: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal membuat voucher.",
        ) from exc


@router.patch("/{voucher_id}")
def update_voucher(
    payload: VoucherUpdate,
    voucher_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update voucher quota, active flag, or expiry."""
    user_id, role = _require_owner_or_admin(context)
    is_admin = role in _ADMIN_ROLES

    rows = (
        context.database.table("vouchers")
        .select(VOUCHER_COLUMNS)
        .eq("id", voucher_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Voucher tidak ditemukan.")
    if not is_admin and int(rows[0]["owner_id"]) != user_id:
        raise HTTPException(status_code=403, detail="Anda tidak berhak mengubah voucher ini.")

    update_data = payload.model_dump(exclude_none=True)
    if not update_data:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan data.")
    if "expires_at" in update_data and isinstance(update_data["expires_at"], datetime):
        update_data["expires_at"] = update_data["expires_at"].isoformat()
    update_data["updated_at"] = _now_utc().isoformat()

    res = (
        context.database.table("vouchers")
        .update(update_data)
        .eq("id", voucher_id)
        .execute()
    )
    updated = res.data[0] if res.data else {**rows[0], **update_data}
    return {"data": updated, "message": "Voucher berhasil diperbarui."}


@router.delete("/{voucher_id}")
def deactivate_voucher(
    voucher_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Soft-deactivate a voucher without deleting historical redemptions."""
    user_id, role = _require_owner_or_admin(context)
    is_admin = role in _ADMIN_ROLES

    rows = (
        context.database.table("vouchers")
        .select("id,owner_id")
        .eq("id", voucher_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Voucher tidak ditemukan.")
    if not is_admin and int(rows[0]["owner_id"]) != user_id:
        raise HTTPException(status_code=403, detail="Anda tidak berhak menonaktifkan voucher ini.")

    context.database.table("vouchers").update(
        {"is_active": False, "updated_at": _now_utc().isoformat()}
    ).eq("id", voucher_id).execute()
    return {"deactivated": True, "id": voucher_id}
