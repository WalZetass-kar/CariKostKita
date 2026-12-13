"""Feature E (CariKostKita v2.0 - Iqbal): Utility Fee Components, Invoice Line Items & Living Cost Calculator.

Additive, non-breaking module:
- Does not alter v1 `public.kosts` columns or `_enrich_kost()` aliases.
- Preserves v1 `public.invoices` compatibility when an invoice has no `invoice_line_items`.
- Keeps `public.invoices.amount` synchronized when owner updates line items (respecting `discount_amount`).
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.kosts import PUBLIC_KOST_COLUMNS, ROOM_COLUMNS, _enrich_kost, _haversine_km
from app.recommendations import PEKANBARU_CAMPUSES
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.utilities")
router = APIRouter(tags=["utilities"])

FEE_COMPONENT_COLUMNS = (
    "id,kost_id,name,category,billing_type,amount,unit_label,"
    "is_mandatory,is_active,notes,created_at,updated_at"
)
INVOICE_LINE_ITEM_COLUMNS = (
    "id,invoice_id,fee_component_id,item_type,description,"
    "quantity,unit_price,amount,notes,created_at,updated_at"
)

FeeCategory = Literal["LISTRIK", "AIR", "WIFI", "KEBERSIHAN", "PARKIR", "KEAMANAN", "LAINNYA"]
BillingType = Literal["FIXED_MONTHLY", "INCLUDED", "USAGE_ESTIMATE", "ONE_TIME"]
LineItemType = Literal["BASE_RENT", "DEPOSIT", "UTILITY", "DISCOUNT", "OTHER"]
TransportMode = Literal["JALAN_KAKI", "MOTOR", "OJOL", "TRANS_METRO"]

ADMIN_ROLES = {"admin", "super_admin", "developer"}
OWNER_ROLES = {"owner", "pemilik", "admin", "super_admin", "developer"}
EDITABLE_INVOICE_STATUSES = {"BELUM_BAYAR", "DITOLAK"}

_CAMPUS_MAP: dict[str, dict[str, Any]] = {
    str(code).upper(): dict(info) for code, info in PEKANBARU_CAMPUSES.items()
}


class FeeComponentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=100)
    category: FeeCategory = "LAINNYA"
    billing_type: BillingType = "FIXED_MONTHLY"
    amount: float = Field(default=0.0, ge=0.0, le=50_000_000.0)
    unit_label: str | None = Field(default=None, max_length=50)
    is_mandatory: bool = True
    is_active: bool = True
    notes: str | None = Field(default=None, max_length=500)


class FeeComponentUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=100)
    category: FeeCategory | None = None
    billing_type: BillingType | None = None
    amount: float | None = Field(default=None, ge=0.0, le=50_000_000.0)
    unit_label: str | None = Field(default=None, max_length=50)
    is_mandatory: bool | None = None
    is_active: bool | None = None
    notes: str | None = Field(default=None, max_length=500)


class InvoiceLineItemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fee_component_id: int | None = Field(default=None, ge=1)
    item_type: LineItemType = "UTILITY"
    description: str = Field(min_length=2, max_length=200)
    quantity: float = Field(default=1.0, gt=0.0, le=10_000.0)
    unit_price: float = Field(default=0.0, ge=0.0, le=100_000_000.0)
    notes: str | None = Field(default=None, max_length=300)


class InvoiceLineItemsReplaceRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[InvoiceLineItemInput] = Field(min_length=1, max_length=50)


class LivingCostCalculatorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(ge=1)
    room_id: int | None = Field(default=None, ge=1)
    campus_code: str | None = Field(default=None, max_length=32)
    transport_mode: TransportMode = "MOTOR"
    commute_days_per_month: int = Field(default=22, ge=0, le=31)
    selected_optional_fee_ids: list[int] = Field(default_factory=list, max_length=50)
    extra_monthly_budget: float = Field(default=0.0, ge=0.0, le=50_000_000.0)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_db_role(context: AuthenticatedContext, user_id: int) -> str:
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
        if rows:
            return str(rows[0].get("role") or "user").strip().lower()
    except Exception as exc:
        logger.warning("Failed to resolve DB role for user %s: %s", user_id, exc)
    return "user"


def _assert_kost_owner_or_admin(context: AuthenticatedContext, kost_id: int) -> tuple[int, dict[str, Any]]:
    user_id = get_app_user_id(context)
    role = _resolve_db_role(context, user_id)
    if role not in OWNER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya pemilik kost atau admin yang dapat mengelola komponen biaya.",
        )

    rows = (
        context.database.table("kosts")
        .select("id,owner_id,name")
        .eq("id", kost_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Kost dengan ID #{kost_id} tidak ditemukan.",
        )

    kost = rows[0]
    if role not in ADMIN_ROLES and int(kost.get("owner_id") or 0) != int(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak memiliki akses ke komponen biaya kost ini.",
        )
    return user_id, kost


def _summarize_fee_components(rows: list[dict[str, Any]]) -> dict[str, Any]:
    active_rows = [r for r in rows if r.get("is_active", True)]
    included_count = 0
    mandatory_monthly_total = 0.0
    optional_monthly_total = 0.0
    one_time_total = 0.0

    for item in active_rows:
        btype = str(item.get("billing_type") or "FIXED_MONTHLY").upper()
        amt = float(item.get("amount") or 0.0)
        is_mandatory = bool(item.get("is_mandatory", True))
        if btype == "INCLUDED":
            included_count += 1
        elif btype == "ONE_TIME":
            one_time_total += amt
        elif is_mandatory:
            mandatory_monthly_total += amt
        else:
            optional_monthly_total += amt

    return {
        "total_components": len(active_rows),
        "included_count": included_count,
        "mandatory_monthly_total": round(mandatory_monthly_total, 2),
        "optional_monthly_total": round(optional_monthly_total, 2),
        "one_time_total": round(one_time_total, 2),
    }


def _estimate_monthly_transport(
    distance_km: float | None,
    transport_mode: TransportMode,
    commute_days_per_month: int,
) -> float:
    if commute_days_per_month <= 0 or transport_mode == "JALAN_KAKI":
        return 0.0
    if transport_mode == "TRANS_METRO":
        # Tarif resmi Trans Metro Pekanbaru Rp 4.000/trip (pulang-pergi Rp 8.000/hari)
        return float(round(4000.0 * 2 * commute_days_per_month, 2))
    if distance_km is None or distance_km <= 0:
        return 0.0
    if transport_mode == "MOTOR":
        per_trip = max(2000.0, distance_km * 1000.0)
        return float(round(per_trip * 2 * commute_days_per_month, 2))
    # OJOL
    per_trip = 8000.0 + (distance_km * 2500.0)
    return float(round(per_trip * 2 * commute_days_per_month, 2))


def _load_public_kost(db: Any, kost_id: int) -> dict[str, Any]:
    rows = (
        db.table("kosts")
        .select(PUBLIC_KOST_COLUMNS)
        .eq("id", kost_id)
        .eq("verification_status", "APPROVED")
        .neq("status", "TIDAK_AKTIF")
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kost tidak ditemukan atau belum dipublikasikan.",
        )
    return rows[0]


# --- Public Fee Components & Calculator Endpoints ---


@router.get("/api/v1/kost/{kost_id}/fees")
def list_public_kost_fees(kost_id: int = Path(ge=1)) -> dict[str, Any]:
    """Return active utility/fee components for an approved public kost."""
    db = get_database_client()
    try:
        _load_public_kost(db, kost_id)
        rows = (
            db.table("kost_fee_components")
            .select(FEE_COMPONENT_COLUMNS)
            .eq("kost_id", kost_id)
            .eq("is_active", True)
            .order("is_mandatory", desc=True)
            .order("id", desc=False)
            .execute()
            .data
            or []
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to fetch public fee components for kost %s: %s", kost_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Data komponen biaya sementara tidak tersedia.",
        ) from exc

    return {
        "kost_id": kost_id,
        "data": rows,
        "summary": _summarize_fee_components(rows),
    }


@router.post("/api/v1/utilities/calculator")
def calculate_living_cost(payload: LivingCostCalculatorRequest) -> dict[str, Any]:
    """Calculate total estimated monthly living cost (rent + utilities + campus commute + extras)."""
    db = get_database_client()
    try:
        raw_kost = _load_public_kost(db, payload.kost_id)
        rooms = (
            db.table("rooms")
            .select(ROOM_COLUMNS)
            .eq("kost_id", payload.kost_id)
            .execute()
            .data
            or []
        )
        fee_rows = (
            db.table("kost_fee_components")
            .select(FEE_COMPONENT_COLUMNS)
            .eq("kost_id", payload.kost_id)
            .eq("is_active", True)
            .order("id", desc=False)
            .execute()
            .data
            or []
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to compute living cost for kost %s: %s", payload.kost_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Kalkulator biaya hidup sementara tidak tersedia.",
        ) from exc

    kost_with_rooms = dict(raw_kost)
    kost_with_rooms["rooms"] = rooms
    enriched = _enrich_kost(kost_with_rooms)

    selected_room: dict[str, Any] | None = None
    if payload.room_id is not None:
        selected_room = next(
            (r for r in rooms if int(r.get("id") or 0) == payload.room_id),
            None,
        )
        if selected_room is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Kamar yang dipilih tidak ditemukan pada kost ini.",
            )

    if selected_room and float(selected_room.get("price") or 0) > 0:
        base_rent = float(selected_room["price"])
    else:
        base_rent = float(enriched.get("harga") or enriched.get("price_min") or 0.0)

    selected_opt_ids = set(payload.selected_optional_fee_ids)
    mandatory_fees_total = 0.0
    optional_fees_total = 0.0
    one_time_fees_total = 0.0
    breakdown: list[dict[str, Any]] = [
        {
            "key": "BASE_RENT",
            "label": (
                f"Sewa Kamar ({selected_room.get('name')})"
                if selected_room and selected_room.get("name")
                else "Sewa Kamar Bulanan"
            ),
            "category": "SEWA",
            "billing_type": "FIXED_MONTHLY",
            "amount": round(base_rent, 2),
        }
    ]

    for fee in fee_rows:
        btype = str(fee.get("billing_type") or "FIXED_MONTHLY").upper()
        amt = float(fee.get("amount") or 0.0)
        is_mandatory = bool(fee.get("is_mandatory", True))
        fee_id = int(fee.get("id") or 0)

        if btype == "INCLUDED":
            breakdown.append(
                {
                    "key": f"FEE_{fee_id}",
                    "label": str(fee.get("name") or "Utilitas"),
                    "category": str(fee.get("category") or "LAINNYA"),
                    "billing_type": "INCLUDED",
                    "amount": 0.0,
                    "note": "Sudah termasuk biaya sewa",
                }
            )
            continue

        if btype == "ONE_TIME":
            if is_mandatory or fee_id in selected_opt_ids:
                one_time_fees_total += amt
                breakdown.append(
                    {
                        "key": f"FEE_{fee_id}",
                        "label": str(fee.get("name") or "Biaya Awal"),
                        "category": str(fee.get("category") or "LAINNYA"),
                        "billing_type": "ONE_TIME",
                        "amount": round(amt, 2),
                        "note": "Dibayar sekali di bulan pertama",
                    }
                )
            continue

        if is_mandatory:
            mandatory_fees_total += amt
            breakdown.append(
                {
                    "key": f"FEE_{fee_id}",
                    "label": str(fee.get("name") or "Biaya Wajib"),
                    "category": str(fee.get("category") or "LAINNYA"),
                    "billing_type": btype,
                    "amount": round(amt, 2),
                }
            )
        elif fee_id in selected_opt_ids:
            optional_fees_total += amt
            breakdown.append(
                {
                    "key": f"FEE_{fee_id}",
                    "label": str(fee.get("name") or "Biaya Opsional"),
                    "category": str(fee.get("category") or "LAINNYA"),
                    "billing_type": btype,
                    "amount": round(amt, 2),
                }
            )

    campus_code_norm = payload.campus_code.strip().upper() if payload.campus_code else None
    campus_info = _CAMPUS_MAP.get(campus_code_norm) if campus_code_norm else None
    campus_distance_km: float | None = None

    if campus_info is not None:
        lat = raw_kost.get("latitude")
        lng = raw_kost.get("longitude")
        if lat is not None and lng is not None:
            try:
                lat_f, lng_f = float(lat), float(lng)
                if lat_f != 0.0 or lng_f != 0.0:
                    campus_distance_km = round(
                        _haversine_km(lat_f, lng_f, float(campus_info["lat"]), float(campus_info["lng"])),
                        2,
                    )
            except (TypeError, ValueError):
                campus_distance_km = None

    estimated_transport = _estimate_monthly_transport(
        campus_distance_km,
        payload.transport_mode,
        payload.commute_days_per_month,
    )
    if estimated_transport > 0:
        breakdown.append(
            {
                "key": "TRANSPORT",
                "label": (
                    f"Estimasi Transportasi ke {campus_info['name']}"
                    if campus_info
                    else "Estimasi Transportasi Harian"
                ),
                "category": "TRANSPORTASI",
                "billing_type": "USAGE_ESTIMATE",
                "amount": round(estimated_transport, 2),
                "note": f"{payload.transport_mode} · {payload.commute_days_per_month} hari PP/bulan",
            }
        )

    extra_budget = round(float(payload.extra_monthly_budget or 0.0), 2)
    if extra_budget > 0:
        breakdown.append(
            {
                "key": "EXTRA_LIVING",
                "label": "Anggaran Tambahan (Makan / Laundry / Harian)",
                "category": "LAINNYA",
                "billing_type": "USAGE_ESTIMATE",
                "amount": extra_budget,
            }
        )

    total_monthly = round(
        base_rent + mandatory_fees_total + optional_fees_total + estimated_transport + extra_budget,
        2,
    )
    first_month_total = round(total_monthly + one_time_fees_total, 2)

    return {
        "data": {
            "kost_id": payload.kost_id,
            "kost_name": enriched.get("name") or enriched.get("nama_kost"),
            "room_id": payload.room_id,
            "base_rent": round(base_rent, 2),
            "mandatory_fees_total": round(mandatory_fees_total, 2),
            "optional_fees_total": round(optional_fees_total, 2),
            "one_time_fees_total": round(one_time_fees_total, 2),
            "campus_code": campus_info["code"] if campus_info else None,
            "campus_name": campus_info["name"] if campus_info else None,
            "campus_distance_km": campus_distance_km,
            "transport_mode": payload.transport_mode,
            "commute_days_per_month": payload.commute_days_per_month,
            "estimated_transport_monthly": round(estimated_transport, 2),
            "extra_monthly_budget": extra_budget,
            "total_monthly_living_cost": total_monthly,
            "first_month_total_estimate": first_month_total,
            "breakdown": breakdown,
        }
    }


# --- Owner Fee Components CRUD ---


@router.get("/api/v1/owner/kosts/{kost_id}/fees")
def list_owner_kost_fees(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List all utility fee components (active & inactive) for an owner's kost."""
    _assert_kost_owner_or_admin(context, kost_id)
    try:
        rows = (
            context.database.table("kost_fee_components")
            .select(FEE_COMPONENT_COLUMNS)
            .eq("kost_id", kost_id)
            .order("is_active", desc=True)
            .order("id", desc=False)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.error("Failed to list owner fee components: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat komponen biaya kost.",
        ) from exc

    return {
        "kost_id": kost_id,
        "data": rows,
        "summary": _summarize_fee_components(rows),
    }


@router.post("/api/v1/owner/kosts/{kost_id}/fees", status_code=status.HTTP_201_CREATED)
def create_owner_kost_fee(
    kost_id: int = Path(ge=1),
    payload: FeeComponentCreate = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a new utility/additional fee component for an owner's kost."""
    _assert_kost_owner_or_admin(context, kost_id)
    now = _now_iso()
    amount = 0.0 if payload.billing_type == "INCLUDED" else round(float(payload.amount), 2)
    record = {
        "kost_id": kost_id,
        "name": payload.name.strip(),
        "category": payload.category,
        "billing_type": payload.billing_type,
        "amount": amount,
        "unit_label": payload.unit_label.strip() if payload.unit_label else None,
        "is_mandatory": payload.is_mandatory,
        "is_active": payload.is_active,
        "notes": payload.notes.strip() if payload.notes else None,
        "created_at": now,
        "updated_at": now,
    }

    try:
        res = context.database.table("kost_fee_components").insert(record).execute()
        created = res.data[0] if res.data else record
        return {"data": created, "message": "Komponen biaya berhasil ditambahkan."}
    except Exception as exc:
        logger.error("Failed to create fee component for kost %s: %s", kost_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menambahkan komponen biaya.",
        ) from exc


@router.patch("/api/v1/owner/kosts/{kost_id}/fees/{fee_id}")
def update_owner_kost_fee(
    kost_id: int = Path(ge=1),
    fee_id: int = Path(ge=1),
    payload: FeeComponentUpdate = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update an existing utility/additional fee component."""
    _assert_kost_owner_or_admin(context, kost_id)

    existing = (
        context.database.table("kost_fee_components")
        .select(FEE_COMPONENT_COLUMNS)
        .eq("id", fee_id)
        .eq("kost_id", kost_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Komponen biaya tidak ditemukan pada kost ini.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tidak ada perubahan yang dikirim.",
        )

    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    if "unit_label" in updates and updates["unit_label"] is not None:
        updates["unit_label"] = updates["unit_label"].strip() or None
    if "notes" in updates and updates["notes"] is not None:
        updates["notes"] = updates["notes"].strip() or None

    next_billing_type = updates.get("billing_type") or existing[0].get("billing_type")
    if next_billing_type == "INCLUDED":
        updates["amount"] = 0.0
    elif "amount" in updates and updates["amount"] is not None:
        updates["amount"] = round(float(updates["amount"]), 2)

    updates["updated_at"] = _now_iso()

    try:
        res = (
            context.database.table("kost_fee_components")
            .update(updates)
            .eq("id", fee_id)
            .eq("kost_id", kost_id)
            .execute()
        )
        updated = res.data[0] if res.data else {**existing[0], **updates}
        return {"data": updated, "message": "Komponen biaya berhasil diperbarui."}
    except Exception as exc:
        logger.error("Failed to update fee component %s: %s", fee_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui komponen biaya.",
        ) from exc


@router.delete("/api/v1/owner/kosts/{kost_id}/fees/{fee_id}")
def delete_owner_kost_fee(
    kost_id: int = Path(ge=1),
    fee_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Delete a utility/additional fee component belonging to an owner's kost."""
    _assert_kost_owner_or_admin(context, kost_id)

    existing = (
        context.database.table("kost_fee_components")
        .select("id,kost_id")
        .eq("id", fee_id)
        .eq("kost_id", kost_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Komponen biaya tidak ditemukan pada kost ini.",
        )

    try:
        context.database.table("kost_fee_components").delete().eq("id", fee_id).eq("kost_id", kost_id).execute()
        return {"deleted_id": fee_id, "message": "Komponen biaya berhasil dihapus."}
    except Exception as exc:
        logger.error("Failed to delete fee component %s: %s", fee_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menghapus komponen biaya.",
        ) from exc


# --- Invoice Line Items Endpoints (Additive & v1-Compatible) ---


def _fetch_invoice_for_participant(
    context: AuthenticatedContext,
    invoice_id: int,
    *,
    require_owner: bool = False,
) -> tuple[int, dict[str, Any]]:
    user_id = get_app_user_id(context)
    role = _resolve_db_role(context, user_id)
    is_admin = role in ADMIN_ROLES

    rows = (
        context.database.table("invoices")
        .select("id,kost_id,pencari_id,owner_id,invoice_number,amount,voucher_code,discount_amount,status,due_date")
        .eq("id", invoice_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Tagihan #{invoice_id} tidak ditemukan.",
        )

    inv = rows[0]
    is_owner = int(inv.get("owner_id") or 0) == int(user_id)
    is_seeker = int(inv.get("pencari_id") or 0) == int(user_id)

    if require_owner:
        if not (is_owner or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Hanya pemilik kost atau admin yang dapat mengubah rincian tagihan.",
            )
    else:
        if not (is_owner or is_seeker or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Anda tidak memiliki akses ke rincian tagihan ini.",
            )
    return user_id, inv


@router.get("/api/v1/invoices/{invoice_id}/line-items")
def get_invoice_line_items(
    invoice_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Read itemized utility/rent breakdown for an invoice; v1 invoices without line items stay valid."""
    _, inv = _fetch_invoice_for_participant(context, invoice_id, require_owner=False)
    try:
        items = (
            context.database.table("invoice_line_items")
            .select(INVOICE_LINE_ITEM_COLUMNS)
            .eq("invoice_id", invoice_id)
            .order("id", desc=False)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.error("Failed to fetch invoice line items for invoice %s: %s", invoice_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat rincian item tagihan.",
        ) from exc

    inv_amount = round(float(inv.get("amount") or 0.0), 2)
    discount_amount = round(float(inv.get("discount_amount") or 0.0), 2)
    is_legacy = len(items) == 0
    subtotal = (
        round(sum(float(i.get("amount") or 0.0) for i in items), 2)
        if items
        else round(inv_amount + discount_amount, 2)
    )

    return {
        "invoice_id": invoice_id,
        "invoice_number": inv.get("invoice_number"),
        "invoice_status": inv.get("status"),
        "is_legacy_invoice": is_legacy,
        "subtotal": subtotal,
        "voucher_code": inv.get("voucher_code"),
        "discount_amount": discount_amount,
        "invoice_amount": inv_amount,
        "data": items,
    }


@router.put("/api/v1/invoices/{invoice_id}/line-items")
def replace_invoice_line_items(
    invoice_id: int = Path(ge=1),
    payload: InvoiceLineItemsReplaceRequest = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Replace line items on an unpaid/rejected invoice and synchronize `public.invoices.amount`."""
    _, inv = _fetch_invoice_for_participant(context, invoice_id, require_owner=True)
    current_status = str(inv.get("status") or "").strip().upper()
    if current_status not in EDITABLE_INVOICE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Rincian tagihan hanya dapat diubah saat status BELUM_BAYAR atau DITOLAK.",
        )

    kost_id = int(inv.get("kost_id") or 0)
    referenced_fee_ids = {
        int(item.fee_component_id)
        for item in payload.items
        if item.fee_component_id is not None
    }
    if referenced_fee_ids:
        valid_fees = (
            context.database.table("kost_fee_components")
            .select("id,kost_id")
            .eq("kost_id", kost_id)
            .in_("id", sorted(referenced_fee_ids))
            .execute()
            .data
            or []
        )
        valid_ids = {int(f["id"]) for f in valid_fees}
        missing_ids = referenced_fee_ids - valid_ids
        if missing_ids:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Terdapat fee_component_id yang tidak valid untuk kost pada tagihan ini.",
            )

    now = _now_iso()
    rows_to_insert: list[dict[str, Any]] = []
    subtotal = 0.0
    for item in payload.items:
        qty = round(float(item.quantity), 2)
        unit_price = round(float(item.unit_price), 2)
        line_amount = round(qty * unit_price, 2)
        subtotal += line_amount
        rows_to_insert.append(
            {
                "invoice_id": invoice_id,
                "fee_component_id": item.fee_component_id,
                "item_type": item.item_type,
                "description": item.description.strip(),
                "quantity": qty,
                "unit_price": unit_price,
                "amount": line_amount,
                "notes": item.notes.strip() if item.notes else None,
                "created_at": now,
                "updated_at": now,
            }
        )

    subtotal = round(subtotal, 2)
    discount_amount = round(float(inv.get("discount_amount") or 0.0), 2)
    synced_amount = round(max(0.0, subtotal - discount_amount), 2)

    try:
        context.database.table("invoice_line_items").delete().eq("invoice_id", invoice_id).execute()
        res = context.database.table("invoice_line_items").insert(rows_to_insert).execute()
        inserted = res.data if isinstance(res.data, list) and res.data else rows_to_insert
        context.database.table("invoices").update(
            {"amount": synced_amount, "updated_at": now}
        ).eq("id", invoice_id).execute()
    except Exception as exc:
        logger.error("Failed to replace invoice line items for invoice %s: %s", invoice_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menyimpan rincian item tagihan.",
        ) from exc

    return {
        "invoice_id": invoice_id,
        "invoice_number": inv.get("invoice_number"),
        "invoice_status": current_status,
        "is_legacy_invoice": False,
        "subtotal": subtotal,
        "voucher_code": inv.get("voucher_code"),
        "discount_amount": discount_amount,
        "invoice_amount": synced_amount,
        "data": inserted,
        "message": "Rincian tagihan disimpan dan total invoice berhasil disinkronkan.",
    }
