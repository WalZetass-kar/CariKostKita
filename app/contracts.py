"""Fitur B (Ihwal): Digital Rental Contracts (E-Contract) and Lease Due Reminders."""

from __future__ import annotations

import asyncio
import calendar
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
import hashlib
import json
import logging
import re
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.mailer import send_contract_activated_email, send_lease_due_reminder_email
from app.owner_rooms import _sync_kost_counts

logger = logging.getLogger("carikostkita_api.contracts")
router = APIRouter(prefix="/api/v1/contracts", tags=["contracts"])

CONTRACT_COLUMNS = (
    "id,booking_id,tenant_id,kost_id,room_id,pencari_id,owner_id,"
    "contract_number,start_date,end_date,duration_months,monthly_price,deposit_amount,"
    "rules_snapshot,custom_terms,owner_signed_at,owner_signature_name,"
    "tenant_signed_at,tenant_signature_data,document_hash,status,"
    "reminder_h7_sent_at,reminder_h3_sent_at,created_at,updated_at"
)
RENEWAL_COLUMNS = (
    "id,contract_id,booking_id,requested_by,action_type,additional_months,"
    "requested_end_date,notes,status,owner_note,decided_by,decided_at,created_at,updated_at"
)
_DRAFTABLE_BOOKING_STATUSES = {"MENUNGGU_PEMBAYARAN", "MENUNGGU_VERIFIKASI", "LUNAS"}
_ADMIN_ROLES = {"admin", "staff", "developer", "super_admin"}
_PNG_SIG_RE = re.compile(r"^data:image/png;base64,[A-Za-z0-9+/=]+$")
_TEXT_SIG_RE = re.compile(r"^SIGNED:[^\r\n]{2,120}$")


class ContractCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    custom_terms: str | None = Field(default=None, max_length=2000)
    start_date: date | None = None
    duration_months: int | None = Field(default=None, ge=1, le=24)


class ContractSignRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    agree_terms: bool
    signature_data: str = Field(min_length=6, max_length=350_000)


class ContractRenewalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action_type: Literal["EXTEND", "CHECKOUT"]
    additional_months: int = Field(default=1, ge=0, le=24)
    notes: str | None = Field(default=None, max_length=1000)


class RenewalDecisionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["DISETUJUI", "DITOLAK"]
    owner_note: str | None = Field(default=None, max_length=1000)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _unavailable(detail: str = "Layanan kontrak sewa sedang tidak tersedia.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": detail, "code": "DATA_UNAVAILABLE"},
    )


def _add_months(start: date, months: int) -> date:
    total_months = (start.month - 1) + months
    year = start.year + total_months // 12
    month = (total_months % 12) + 1
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(start.day, last_day))


def _normalize_rules(raw: Any) -> list[str]:
    if isinstance(raw, list):
        return [str(item).strip() for item in raw if str(item).strip()]
    if isinstance(raw, str) and raw.strip():
        return [line.strip() for line in raw.splitlines() if line.strip()]
    return []


def _compute_contract_hash(contract: dict[str, Any], signature_data: str) -> str:
    sig_digest = hashlib.sha256(signature_data.encode("utf-8")).hexdigest()
    canonical = {
        "contract_number": contract.get("contract_number"),
        "booking_id": contract.get("booking_id"),
        "kost_id": contract.get("kost_id"),
        "pencari_id": contract.get("pencari_id"),
        "owner_id": contract.get("owner_id"),
        "start_date": str(contract.get("start_date")),
        "end_date": str(contract.get("end_date")),
        "duration_months": int(contract.get("duration_months") or 1),
        "monthly_price": float(contract.get("monthly_price") or 0),
        "rules_snapshot": contract.get("rules_snapshot") or [],
        "custom_terms": contract.get("custom_terms") or "",
        "tenant_signature_digest": sig_digest,
    }
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def _resolve_role(context: AuthenticatedContext, user_id: int) -> str:
    try:
        rows = context.database.table("users").select("role").eq("id", user_id).limit(1).execute().data or []
        if rows and rows[0].get("role"):
            return str(rows[0]["role"]).strip().lower()
    except Exception:
        pass
    meta = (context.user or {}).get("user_metadata") or {}
    return str(meta.get("role") or "user").strip().lower()


def _run_async_safely(coro: Any) -> None:
    """Dispatch async mailer safely from sync route handlers."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        try:
            asyncio.run(coro)
        except Exception as exc:
            logger.warning("Async dispatch failed safely: %s", exc)
        return
    with ThreadPoolExecutor(max_workers=1) as pool:
        pool.submit(asyncio.run, coro).result(timeout=15)


def _insert_notification(
    db: Any,
    *,
    user_id: int,
    title: str,
    message: str,
    data: dict[str, Any] | None = None,
) -> None:
    try:
        db.table("notifications").insert({
            "user_id": user_id,
            "title": title,
            "message": message,
            "type": "INFO",
            "is_read": False,
            "data": data or {},
        }).execute()
    except Exception as exc:
        logger.debug("Optional notification insert skipped: %s", exc)


def _enrich_contracts(
    db: Any,
    rows: list[dict[str, Any]],
    caller_id: int,
    *,
    include_renewals: bool = False,
) -> list[dict[str, Any]]:
    if not rows:
        return []

    kost_ids = sorted({int(r["kost_id"]) for r in rows if r.get("kost_id") is not None})
    room_ids = sorted({int(r["room_id"]) for r in rows if r.get("room_id") is not None})
    user_ids = sorted({
        int(uid)
        for r in rows
        for uid in (r.get("pencari_id"), r.get("owner_id"))
        if uid is not None
    })
    contract_ids = [int(r["id"]) for r in rows if r.get("id") is not None]

    kosts_map: dict[int, dict[str, Any]] = {}
    rooms_map: dict[int, dict[str, Any]] = {}
    users_map: dict[int, dict[str, Any]] = {}
    renewals_map: dict[int, list[dict[str, Any]]] = {}

    try:
        if kost_ids:
            k_rows = db.table("kosts").select("id,name,address").in_("id", kost_ids).execute().data or []
            kosts_map = {int(k["id"]): k for k in k_rows}
    except Exception:
        pass
    try:
        if room_ids:
            r_rows = db.table("rooms").select("id,name,room_type").in_("id", room_ids).execute().data or []
            rooms_map = {int(rm["id"]): rm for rm in r_rows}
    except Exception:
        pass
    try:
        if user_ids:
            u_rows = db.table("users").select("id,name,email,phone,whatsapp").in_("id", user_ids).execute().data or []
            users_map = {int(u["id"]): u for u in u_rows}
    except Exception:
        pass
    if include_renewals and contract_ids:
        try:
            rn_rows = (
                db.table("lease_renewals")
                .select(RENEWAL_COLUMNS)
                .in_("contract_id", contract_ids)
                .order("created_at", desc=True)
                .execute()
                .data
                or []
            )
            for rn in rn_rows:
                renewals_map.setdefault(int(rn["contract_id"]), []).append(rn)
        except Exception:
            pass

    today = date.today()
    enriched: list[dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        kost = kosts_map.get(int(row["kost_id"]), {})
        room = rooms_map.get(int(row["room_id"]), {}) if row.get("room_id") is not None else {}
        tenant = users_map.get(int(row["pencari_id"]), {})
        owner = users_map.get(int(row["owner_id"]), {})

        days_remaining: int | None = None
        due_stage: str | None = None
        try:
            end_dt = date.fromisoformat(str(row["end_date"])[:10])
            days_remaining = (end_dt - today).days
            if row.get("status") in {"AKTIF", "MENUNGGU_PERPANJANGAN"}:
                if days_remaining < 0:
                    due_stage = "LEWAT"
                elif days_remaining <= 3:
                    due_stage = "H-3"
                elif days_remaining <= 7:
                    due_stage = "H-7"
        except Exception:
            pass

        item["kost_name"] = kost.get("name") or f"Kost #{row['kost_id']}"
        item["kost_address"] = kost.get("address") or "-"
        item["room_name"] = room.get("name") or "Unit Sewa Standar"
        item["room_type"] = room.get("room_type") or "-"
        item["tenant_name"] = tenant.get("name") or f"Penghuni #{row['pencari_id']}"
        item["tenant_phone"] = tenant.get("whatsapp") or tenant.get("phone") or "-"
        item["owner_name"] = owner.get("name") or f"Pemilik #{row['owner_id']}"
        item["owner_phone"] = owner.get("whatsapp") or owner.get("phone") or "-"
        item["viewer_role"] = "owner" if int(row["owner_id"]) == caller_id else "seeker"
        item["days_remaining"] = days_remaining
        item["due_stage"] = due_stage
        if include_renewals:
            item["renewals"] = renewals_map.get(int(row["id"]), [])
        enriched.append(item)
    return enriched


@router.get("")
def list_contracts(
    context: AuthenticatedContext = Depends(get_authenticated_context),
    scope: Literal["seeker", "owner", "all"] = Query(default="all"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
) -> dict[str, Any]:
    """List E-Contracts scoped to the authenticated seeker or owner."""
    user_id = get_app_user_id(context)
    start = (page - 1) * page_size
    try:
        query = context.database.table("lease_contracts").select(CONTRACT_COLUMNS)
        if scope == "seeker":
            query = query.eq("pencari_id", user_id)
        elif scope == "owner":
            query = query.eq("owner_id", user_id)
        else:
            query = query.or_(f"pencari_id.eq.{user_id},owner_id.eq.{user_id}")
        rows = (
            query.order("created_at", desc=True)
            .range(start, start + page_size - 1)
            .execute()
            .data
            or []
        )
        return {
            "data": _enrich_contracts(context.database, rows, user_id, include_renewals=True),
            "page": page,
            "page_size": page_size,
        }
    except Exception as exc:
        logger.warning("Failed listing contracts: %s", exc)
        raise _unavailable("Gagal memuat daftar kontrak sewa.") from exc


@router.post("/from-booking/{booking_id}", status_code=status.HTTP_201_CREATED)
def create_or_update_contract_from_booking(
    booking_id: int = Path(ge=1),
    payload: ContractCreateRequest | None = None,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Owner issues a digital E-Contract draft from an approved or paid booking."""
    user_id = get_app_user_id(context)
    db = context.database
    req = payload or ContractCreateRequest()

    try:
        bookings = (
            db.table("bookings")
            .select("id,kost_id,room_id,pencari_id,owner_id,check_in_date,duration_months,monthly_price,deposit_amount,status")
            .eq("id", booking_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not bookings:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking tidak ditemukan.")
    booking = bookings[0]
    if int(booking["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya pemilik kost yang dapat menerbitkan kontrak.")
    if booking.get("status") not in _DRAFTABLE_BOOKING_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Kontrak hanya dapat diterbitkan setelah booking disetujui atau lunas.",
        )

    existing = (
        db.table("lease_contracts")
        .select(CONTRACT_COLUMNS)
        .eq("booking_id", booking_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if existing and existing[0].get("status") in {"AKTIF", "MENUNGGU_PERPANJANGAN", "BERAKHIR"}:
        return {
            "data": _enrich_contracts(db, existing, user_id, include_renewals=True)[0],
            "message": "Kontrak sewa sudah aktif untuk booking ini.",
        }

    kost_rows = db.table("kosts").select("id,name,rules").eq("id", booking["kost_id"]).limit(1).execute().data or []
    kost_info = kost_rows[0] if kost_rows else {}
    rules_snapshot = _normalize_rules(kost_info.get("rules"))

    owner_rows = db.table("users").select("id,name").eq("id", user_id).limit(1).execute().data or []
    owner_name = owner_rows[0].get("name") if owner_rows else f"Pemilik #{user_id}"

    tenant_id: int | None = None
    try:
        t_rows = (
            db.table("tenants")
            .select("id")
            .eq("kost_id", booking["kost_id"])
            .eq("user_id", booking["pencari_id"])
            .limit(1)
            .execute()
            .data
            or []
        )
        if t_rows:
            tenant_id = int(t_rows[0]["id"])
    except Exception:
        pass

    start_dt = req.start_date or date.fromisoformat(str(booking["check_in_date"])[:10])
    months = req.duration_months or int(booking.get("duration_months") or 1)
    end_dt = _add_months(start_dt, months)
    now_iso = _now_iso()
    custom_terms = req.custom_terms.strip() if req.custom_terms and req.custom_terms.strip() else None

    record = {
        "booking_id": booking_id,
        "tenant_id": tenant_id,
        "kost_id": int(booking["kost_id"]),
        "room_id": booking.get("room_id"),
        "pencari_id": int(booking["pencari_id"]),
        "owner_id": user_id,
        "contract_number": f"CKK-CTR-{booking_id:05d}",
        "start_date": start_dt.isoformat(),
        "end_date": end_dt.isoformat(),
        "duration_months": months,
        "monthly_price": float(booking.get("monthly_price") or 0),
        "deposit_amount": float(booking.get("deposit_amount") or 0),
        "rules_snapshot": rules_snapshot,
        "custom_terms": custom_terms,
        "owner_signed_at": now_iso,
        "owner_signature_name": owner_name,
        "status": "MENUNGGU_TTD_PENGHUNI",
        "updated_at": now_iso,
    }

    try:
        if existing:
            res = db.table("lease_contracts").update(record).eq("id", existing[0]["id"]).execute()
        else:
            record["created_at"] = now_iso
            res = db.table("lease_contracts").insert(record).execute()
        saved = res.data[0] if res.data else record
    except Exception as exc:
        logger.warning("Failed saving contract from booking %s: %s", booking_id, exc)
        raise _unavailable("Gagal menerbitkan draf E-Contract.") from exc

    kost_name = kost_info.get("name") or f"Kost #{booking['kost_id']}"
    _insert_notification(
        db,
        user_id=int(booking["pencari_id"]),
        title="E-Contract Siap Ditandatangani",
        message=f"Pemilik telah menerbitkan kontrak sewa digital untuk {kost_name}. Silakan tinjau dan tanda tangani.",
        data={"contract_id": saved.get("id"), "booking_id": booking_id},
    )

    return {
        "data": _enrich_contracts(db, [saved], user_id, include_renewals=True)[0],
        "message": "Draf E-Contract berhasil diterbitkan.",
    }


@router.get("/{contract_id}")
def get_contract_detail(
    contract_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return one E-Contract with full clauses and renewal history for participants."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("lease_contracts")
            .select(CONTRACT_COLUMNS)
            .eq("id", contract_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kontrak sewa tidak ditemukan.")
    contract = rows[0]
    if int(contract["pencari_id"]) != user_id and int(contract["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak untuk kontrak ini.")

    return {"data": _enrich_contracts(context.database, [contract], user_id, include_renewals=True)[0]}


@router.post("/{contract_id}/sign")
def sign_contract(
    contract_id: int = Path(ge=1),
    payload: ContractSignRequest = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Tenant signs the E-Contract digitally, freezing SHA-256 hash and activating lease."""
    user_id = get_app_user_id(context)
    db = context.database

    if not payload.agree_terms:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Anda harus menyetujui tata tertib dan pasal kontrak.")

    sig_clean = payload.signature_data.strip()
    if not (_PNG_SIG_RE.match(sig_clean) or _TEXT_SIG_RE.match(sig_clean)):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Format tanda tangan digital tidak valid.",
        )

    rows = db.table("lease_contracts").select(CONTRACT_COLUMNS).eq("id", contract_id).limit(1).execute().data or []
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kontrak sewa tidak ditemukan.")
    contract = rows[0]
    if int(contract["pencari_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya penghuni terkait yang dapat menandatangani kontrak ini.")
    if contract.get("status") not in {"MENUNGGU_TTD_PENGHUNI", "DRAFT"}:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Kontrak ini sudah ditandatangani atau tidak lagi menunggu TTD.")

    now_iso = _now_iso()
    doc_hash = _compute_contract_hash(contract, sig_clean)
    update_data = {
        "tenant_signed_at": now_iso,
        "tenant_signature_data": sig_clean,
        "document_hash": doc_hash,
        "status": "AKTIF",
        "updated_at": now_iso,
    }
    res = db.table("lease_contracts").update(update_data).eq("id", contract_id).execute()
    updated = res.data[0] if res.data else {**contract, **update_data}
    enriched = _enrich_contracts(db, [updated], user_id, include_renewals=True)[0]

    _insert_notification(
        db,
        user_id=int(contract["owner_id"]),
        title="E-Contract Ditandatangani Penghuni",
        message=f"Kontrak {enriched['contract_number']} ({enriched['kost_name']}) telah ditandatangani oleh {enriched['tenant_name']}.",
        data={"contract_id": contract_id, "document_hash": doc_hash},
    )

    try:
        users = (
            db.table("users")
            .select("id,name,email")
            .in_("id", [int(contract["pencari_id"]), int(contract["owner_id"])])
            .execute()
            .data
            or []
        )
        for u in users:
            email = (u.get("email") or "").strip()
            if email:
                _run_async_safely(
                    send_contract_activated_email(
                        to_email=email,
                        recipient_name=u.get("name") or "Pengguna",
                        contract_number=str(enriched["contract_number"]),
                        kost_name=str(enriched["kost_name"]),
                        start_date=str(enriched["start_date"]),
                        end_date=str(enriched["end_date"]),
                        document_hash=doc_hash,
                    )
                )
    except Exception as exc:
        logger.debug("Optional activation email skipped: %s", exc)

    return {"data": enriched, "message": "Kontrak sewa berhasil ditandatangani dan kini AKTIF."}


@router.post("/{contract_id}/renewal", status_code=status.HTTP_201_CREATED)
def request_contract_renewal(
    contract_id: int = Path(ge=1),
    payload: ContractRenewalRequest = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Tenant requests a lease extension (EXTEND) or end-of-stay checkout (CHECKOUT)."""
    user_id = get_app_user_id(context)
    db = context.database

    if payload.action_type == "EXTEND" and payload.additional_months < 1:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Durasi perpanjangan minimal 1 bulan.")

    rows = db.table("lease_contracts").select(CONTRACT_COLUMNS).eq("id", contract_id).limit(1).execute().data or []
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kontrak sewa tidak ditemukan.")
    contract = rows[0]
    if int(contract["pencari_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya penghuni terkait yang dapat mengajukan perpanjangan atau checkout.")
    if contract.get("status") != "AKTIF":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Pengajuan hanya tersedia untuk kontrak berstatus AKTIF.")

    pending = (
        db.table("lease_renewals")
        .select("id")
        .eq("contract_id", contract_id)
        .eq("status", "MENUNGGU_PEMILIK")
        .limit(1)
        .execute()
        .data
        or []
    )
    if pending:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Masih ada pengajuan perpanjangan/checkout yang menunggu persetujuan pemilik.")

    end_dt = date.fromisoformat(str(contract["end_date"])[:10])
    req_end = _add_months(end_dt, payload.additional_months) if payload.action_type == "EXTEND" else end_dt
    now_iso = _now_iso()

    renewal_record = {
        "contract_id": contract_id,
        "booking_id": int(contract["booking_id"]),
        "requested_by": user_id,
        "action_type": payload.action_type,
        "additional_months": payload.additional_months if payload.action_type == "EXTEND" else 0,
        "requested_end_date": req_end.isoformat(),
        "notes": payload.notes.strip() if payload.notes and payload.notes.strip() else None,
        "status": "MENUNGGU_PEMILIK",
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    res = db.table("lease_renewals").insert(renewal_record).execute()
    saved_renewal = res.data[0] if res.data else renewal_record

    db.table("lease_contracts").update(
        {"status": "MENUNGGU_PERPANJANGAN", "updated_at": now_iso}
    ).eq("id", contract_id).execute()

    action_label = f"perpanjangan {payload.additional_months} bulan" if payload.action_type == "EXTEND" else "checkout kamar"
    _insert_notification(
        db,
        user_id=int(contract["owner_id"]),
        title="Pengajuan Perpanjangan / Checkout Sewa",
        message=f"Penghuni mengajukan {action_label} untuk kontrak {contract['contract_number']}.",
        data={"contract_id": contract_id, "renewal_id": saved_renewal.get("id"), "action_type": payload.action_type},
    )

    return {"data": saved_renewal, "message": "Pengajuan berhasil dikirim ke pemilik kost."}


@router.patch("/renewals/{renewal_id}/decision")
def decide_contract_renewal(
    renewal_id: int = Path(ge=1),
    payload: RenewalDecisionRequest = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Owner approves or rejects a tenant EXTEND / CHECKOUT request."""
    user_id = get_app_user_id(context)
    db = context.database

    r_rows = db.table("lease_renewals").select(RENEWAL_COLUMNS).eq("id", renewal_id).limit(1).execute().data or []
    if not r_rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pengajuan perpanjangan tidak ditemukan.")
    renewal = r_rows[0]

    c_rows = (
        db.table("lease_contracts")
        .select(CONTRACT_COLUMNS)
        .eq("id", renewal["contract_id"])
        .limit(1)
        .execute()
        .data
        or []
    )
    if not c_rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kontrak sewa tidak ditemukan.")
    contract = c_rows[0]
    if int(contract["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya pemilik kost yang dapat memproses pengajuan ini.")
    if renewal.get("status") != "MENUNGGU_PEMILIK":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Pengajuan ini sudah diproses sebelumnya.")

    now_iso = _now_iso()
    owner_note = payload.owner_note.strip() if payload.owner_note and payload.owner_note.strip() else None

    res = (
        db.table("lease_renewals")
        .update({
            "status": payload.decision,
            "owner_note": owner_note,
            "decided_by": user_id,
            "decided_at": now_iso,
            "updated_at": now_iso,
        })
        .eq("id", renewal_id)
        .execute()
    )
    updated_renewal = res.data[0] if res.data else {**renewal, "status": payload.decision}

    if payload.decision == "DITOLAK":
        db.table("lease_contracts").update({"status": "AKTIF", "updated_at": now_iso}).eq("id", contract["id"]).execute()
        _insert_notification(
            db,
            user_id=int(contract["pencari_id"]),
            title="Pengajuan Kontrak Ditolak",
            message=f"Pengajuan untuk kontrak {contract['contract_number']} ditolak oleh pemilik.",
            data={"contract_id": contract["id"], "renewal_id": renewal_id},
        )
        return {"data": updated_renewal, "message": "Pengajuan telah ditolak."}

    # Approved
    if renewal.get("action_type") == "EXTEND":
        add_months = int(renewal.get("additional_months") or 1)
        old_end = date.fromisoformat(str(contract["end_date"])[:10])
        new_end = _add_months(old_end, add_months)
        new_duration = int(contract.get("duration_months") or 1) + add_months

        db.table("lease_contracts").update({
            "end_date": new_end.isoformat(),
            "duration_months": new_duration,
            "status": "AKTIF",
            "reminder_h7_sent_at": None,
            "reminder_h3_sent_at": None,
            "updated_at": now_iso,
        }).eq("id", contract["id"]).execute()

        try:
            db.table("bookings").update(
                {"duration_months": new_duration, "updated_at": now_iso}
            ).eq("id", contract["booking_id"]).execute()
        except Exception:
            pass

        inv_amount = float(contract.get("monthly_price") or 0) * add_months
        inv_number = f"INV-EXT-{contract['id']}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"
        try:
            db.table("invoices").insert({
                "booking_id": int(contract["booking_id"]),
                "tenant_id": contract.get("tenant_id"),
                "kost_id": int(contract["kost_id"]),
                "room_id": contract.get("room_id"),
                "pencari_id": int(contract["pencari_id"]),
                "owner_id": int(contract["owner_id"]),
                "invoice_number": inv_number,
                "amount": inv_amount,
                "due_date": old_end.isoformat(),
                "payment_method": "TRANSFER_MANUAL",
                "status": "BELUM_BAYAR",
                "created_at": now_iso,
                "updated_at": now_iso,
            }).execute()
        except Exception as exc:
            logger.warning("Optional extension invoice skipped for contract %s: %s", contract["id"], exc)

        _insert_notification(
            db,
            user_id=int(contract["pencari_id"]),
            title="Perpanjangan Sewa Disetujui",
            message=f"Kontrak {contract['contract_number']} diperpanjang hingga {new_end.isoformat()} dan tagihan telah diterbitkan.",
            data={"contract_id": contract["id"], "new_end_date": new_end.isoformat()},
        )
        return {"data": updated_renewal, "message": "Perpanjangan sewa disetujui & tagihan diterbitkan."}

    # CHECKOUT approved -> end contract and reopen room
    db.table("lease_contracts").update({"status": "BERAKHIR", "updated_at": now_iso}).eq("id", contract["id"]).execute()
    try:
        db.table("bookings").update({"status": "SELESAI", "updated_at": now_iso}).eq("id", contract["booking_id"]).execute()
    except Exception:
        pass
    if contract.get("tenant_id") is not None:
        try:
            db.table("tenants").update({"payment_status": "NONAKTIF", "updated_at": now_iso}).eq("id", contract["tenant_id"]).execute()
        except Exception:
            pass
    if contract.get("room_id") is not None:
        try:
            db.table("rooms").update({"status": "TERSEDIA"}).eq("id", contract["room_id"]).execute()
            _sync_kost_counts(int(contract["kost_id"]), context)
        except Exception as exc:
            logger.warning("Could not reopen room on checkout %s: %s", contract.get("room_id"), exc)

    _insert_notification(
        db,
        user_id=int(contract["pencari_id"]),
        title="Checkout Sewa Disetujui",
        message=f"Kontrak {contract['contract_number']} telah berakhir. Terima kasih telah menggunakan CariKostKita.",
        data={"contract_id": contract["id"]},
    )
    return {"data": updated_renewal, "message": "Checkout disetujui dan status kamar dibuka kembali."}


@router.post("/reminders/run")
def run_due_reminders(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, int]:
    """Dispatch idempotent H-7 and H-3 lease expiration notifications & emails."""
    user_id = get_app_user_id(context)
    db = context.database
    role = _resolve_role(context, user_id)
    is_admin = role in _ADMIN_ROLES

    try:
        query = (
            db.table("lease_contracts")
            .select(CONTRACT_COLUMNS)
            .in_("status", ["AKTIF", "MENUNGGU_PERPANJANGAN"])
        )
        if not is_admin:
            query = query.eq("owner_id", user_id)
        contracts = query.limit(200).execute().data or []
    except Exception as exc:
        raise _unavailable("Gagal memeriksa kontrak jatuh tempo.") from exc

    if not contracts:
        return {"checked": 0, "sent_h7": 0, "sent_h3": 0}

    kost_ids = sorted({int(c["kost_id"]) for c in contracts if c.get("kost_id") is not None})
    user_ids = sorted({int(c["pencari_id"]) for c in contracts if c.get("pencari_id") is not None})
    kosts_map: dict[int, str] = {}
    users_map: dict[int, dict[str, Any]] = {}
    try:
        if kost_ids:
            k_rows = db.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            kosts_map = {int(k["id"]): str(k.get("name") or f"Kost #{k['id']}") for k in k_rows}
        if user_ids:
            u_rows = db.table("users").select("id,name,email").in_("id", user_ids).execute().data or []
            users_map = {int(u["id"]): u for u in u_rows}
    except Exception:
        pass

    today = date.today()
    now_iso = _now_iso()
    sent_h7 = 0
    sent_h3 = 0

    for c in contracts:
        try:
            end_dt = date.fromisoformat(str(c["end_date"])[:10])
        except Exception:
            continue
        days_left = (end_dt - today).days
        stage: str | None = None
        update_field: str | None = None

        if 0 <= days_left <= 3 and not c.get("reminder_h3_sent_at"):
            stage = "H-3"
            update_field = "reminder_h3_sent_at"
        elif 3 < days_left <= 7 and not c.get("reminder_h7_sent_at"):
            stage = "H-7"
            update_field = "reminder_h7_sent_at"

        if not stage or not update_field:
            continue

        db.table("lease_contracts").update(
            {update_field: now_iso, "updated_at": now_iso}
        ).eq("id", c["id"]).execute()

        kost_name = kosts_map.get(int(c["kost_id"]), f"Kost #{c['kost_id']}")
        tenant = users_map.get(int(c["pencari_id"]), {})

        _insert_notification(
            db,
            user_id=int(c["pencari_id"]),
            title=f"Pengingat {stage} Jatuh Tempo Sewa",
            message=f"Masa sewa {kost_name} tersisa {days_left} hari (berakhir {c['end_date']}). Ajukan perpanjangan atau checkout di menu Kontrak Saya.",
            data={"contract_id": c["id"], "stage": stage, "days_remaining": days_left},
        )
        _insert_notification(
            db,
            user_id=int(c["owner_id"]),
            title=f"Sewa Penghuni Akan Berakhir ({stage})",
            message=f"Kontrak {c['contract_number']} di {kost_name} tersisa {days_left} hari ({c['end_date']}).",
            data={"contract_id": c["id"], "stage": stage, "days_remaining": days_left},
        )

        email = (tenant.get("email") or "").strip()
        if email:
            _run_async_safely(
                send_lease_due_reminder_email(
                    to_email=email,
                    recipient_name=str(tenant.get("name") or "Penghuni"),
                    contract_number=str(c["contract_number"]),
                    kost_name=kost_name,
                    end_date=str(c["end_date"]),
                    days_remaining=days_left,
                    stage=stage,
                )
            )

        if stage == "H-3":
            sent_h3 += 1
        else:
            sent_h7 += 1

    return {"checked": len(contracts), "sent_h7": sent_h7, "sent_h3": sent_h3}
