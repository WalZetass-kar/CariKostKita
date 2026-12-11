"""Room booking, invoice generation, manual transfer proof submission, and owner verification."""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.owner_rooms import _sync_kost_counts
from app.vouchers import evaluate_voucher, record_voucher_redemption

logger = logging.getLogger("carikostkita_api.bookings")
router = APIRouter(prefix="/api/v1", tags=["bookings"])

BOOKING_COLUMNS = (
    "id,kost_id,room_id,pencari_id,owner_id,check_in_date,duration_months,"
    "monthly_price,deposit_amount,total_amount,voucher_code,discount_amount,"
    "status,notes,owner_note,created_at,updated_at"
)
INVOICE_COLUMNS = (
    "id,booking_id,tenant_id,kost_id,room_id,pencari_id,owner_id,invoice_number,"
    "amount,voucher_code,discount_amount,due_date,payment_method,payment_proof_url,"
    "payment_note,status,paid_at,verified_by,verified_at,created_at,updated_at"
)


class BookingCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(gt=0)
    room_id: int | None = Field(default=None, gt=0)
    check_in_date: date
    duration_months: int = Field(default=1, ge=1, le=24)
    notes: str | None = Field(default=None, max_length=1500)
    voucher_code: str | None = Field(default=None, max_length=40)


class BookingDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["DISETUJUI", "DITOLAK"]
    owner_note: str | None = Field(default=None, max_length=1000)


class InvoiceProofSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    payment_proof_url: str = Field(min_length=5, max_length=1000)
    payment_method: Literal["TRANSFER_MANUAL", "MIDTRANS_QRIS", "MIDTRANS_VA"] = "TRANSFER_MANUAL"
    payment_note: str | None = Field(default=None, max_length=1000)


class InvoiceVerify(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approved: bool
    note: str | None = Field(default=None, max_length=1000)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _unavailable(detail: str = "Layanan booking/pembayaran sedang tidak tersedia.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": detail, "code": "DATA_UNAVAILABLE"},
    )


def _enrich_rows(
    db: Any,
    rows: list[dict[str, Any]],
    viewer_id: int,
    include_invoices: bool = False,
) -> list[dict[str, Any]]:
    if not rows:
        return rows
    kost_ids = sorted({int(r["kost_id"]) for r in rows if r.get("kost_id") is not None})
    room_ids = sorted({int(r["room_id"]) for r in rows if r.get("room_id") is not None})
    user_ids = sorted(
        {
            int(uid)
            for r in rows
            for uid in (r.get("pencari_id"), r.get("owner_id"))
            if uid is not None
        }
    )

    kost_map: dict[int, str] = {}
    room_map: dict[int, str] = {}
    user_map: dict[int, dict[str, Any]] = {}
    invoice_map: dict[int, dict[str, Any]] = {}

    if kost_ids:
        try:
            k_rows = db.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            kost_map = {int(k["id"]): k.get("name") or f"Kost #{k['id']}" for k in k_rows}
        except Exception:
            logger.debug("Optional kost name enrichment skipped")

    if room_ids:
        try:
            r_rows = db.table("rooms").select("id,name").in_("id", room_ids).execute().data or []
            room_map = {int(r["id"]): r.get("name") or f"Kamar #{r['id']}" for r in r_rows}
        except Exception:
            logger.debug("Optional room name enrichment skipped")

    if user_ids:
        try:
            u_rows = (
                db.table("users")
                .select("id,name,phone,whatsapp")
                .in_("id", user_ids)
                .execute()
                .data
                or []
            )
            user_map = {int(u["id"]): u for u in u_rows}
        except Exception:
            logger.debug("Optional user enrichment skipped")

    if include_invoices:
        booking_ids = [int(r["id"]) for r in rows if r.get("id") is not None]
        if booking_ids:
            try:
                inv_rows = (
                    db.table("invoices")
                    .select(INVOICE_COLUMNS)
                    .in_("booking_id", booking_ids)
                    .order("created_at", desc=True)
                    .execute()
                    .data
                    or []
                )
                for inv in inv_rows:
                    bid = inv.get("booking_id")
                    if bid is not None and int(bid) not in invoice_map:
                        invoice_map[int(bid)] = inv
            except Exception:
                logger.debug("Optional invoice enrichment skipped")

    for row in rows:
        kid = int(row["kost_id"]) if row.get("kost_id") is not None else None
        rid = int(row["room_id"]) if row.get("room_id") is not None else None
        pid = int(row["pencari_id"]) if row.get("pencari_id") is not None else None
        row["nama_kost"] = kost_map.get(kid) if kid is not None else None
        row["nama_kamar"] = room_map.get(rid) if rid is not None else None
        row["nama_pencari"] = user_map.get(pid, {}).get("name") if pid is not None else None
        row["telepon_pencari"] = (
            user_map.get(pid, {}).get("whatsapp") or user_map.get(pid, {}).get("phone")
            if pid is not None
            else None
        )
        row["viewer_role"] = "seeker" if pid == viewer_id else "owner"
        if include_invoices and row.get("id") is not None:
            row["invoice"] = invoice_map.get(int(row["id"]))
    return rows


@router.post("/bookings", status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a room/kost booking request for the authenticated seeker."""
    user_id = get_app_user_id(context)
    if payload.check_in_date < date.today():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tanggal masuk (check_in_date) tidak boleh di masa lalu.",
        )

    try:
        kost_rows = (
            context.database.table("kosts")
            .select("id,name,owner_id,price,deposit,status")
            .eq("id", payload.kost_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not kost_rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kost tidak ditemukan.")

    kost = kost_rows[0]
    if kost.get("status") == "TIDAK_AKTIF":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kost sedang tidak aktif untuk pemesanan.",
        )
    owner_id = int(kost["owner_id"])
    if owner_id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Pemilik tidak dapat memesan kost miliknya sendiri.",
        )

    monthly_price = float(kost.get("price") or 0)
    deposit_amount = float(kost.get("deposit") or 0)

    if payload.room_id is not None:
        try:
            room_rows = (
                context.database.table("rooms")
                .select("id,kost_id,name,price,status")
                .eq("id", payload.room_id)
                .execute()
                .data
                or []
            )
        except Exception as exc:
            raise _unavailable() from exc

        if not room_rows or int(room_rows[0]["kost_id"]) != payload.kost_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Unit kamar tidak ditemukan pada kost ini.",
            )
        room = room_rows[0]
        if str(room.get("status") or "").upper() != "TERSEDIA":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Kamar {room.get('name', '')} sedang tidak tersedia ({room.get('status')}).",
            )
        if room.get("price") is not None and float(room["price"]) > 0:
            monthly_price = float(room["price"])

    total_amount = monthly_price + deposit_amount
    applied_voucher: dict[str, Any] | None = None
    if payload.voucher_code and payload.voucher_code.strip():
        applied_voucher = evaluate_voucher(
            context.database,
            code=payload.voucher_code,
            kost_id=payload.kost_id,
            duration_months=payload.duration_months,
            base_amount=total_amount,
            user_id=user_id,
        )
        total_amount = float(applied_voucher["final_amount"])

    now_iso = _now_iso()
    record = {
        "kost_id": payload.kost_id,
        "room_id": payload.room_id,
        "pencari_id": user_id,
        "owner_id": owner_id,
        "check_in_date": payload.check_in_date.isoformat(),
        "duration_months": payload.duration_months,
        "monthly_price": monthly_price,
        "deposit_amount": deposit_amount,
        "total_amount": total_amount,
        "status": "MENUNGGU_KONFIRMASI",
        "notes": payload.notes.strip() if payload.notes else None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    if applied_voucher is not None:
        record["voucher_code"] = applied_voucher["code"]
        record["discount_amount"] = applied_voucher["discount_amount"]

    try:
        res = context.database.table("bookings").insert(record).execute()
        created = res.data[0] if res.data else record
        if applied_voucher is not None:
            record_voucher_redemption(
                context.database,
                voucher=applied_voucher["voucher"],
                user_id=user_id,
                booking_id=created.get("id"),
                discount_amount=float(applied_voucher["discount_amount"]),
            )
        enriched = _enrich_rows(context.database, [created], user_id, include_invoices=True)
        return {"data": enriched[0], "message": "Pengajuan booking berhasil dikirim ke pemilik."}
    except Exception as exc:
        logger.error("Failed to create booking: %s", exc)
        raise _unavailable("Gagal menyimpan pengajuan booking.") from exc


@router.get("/bookings")
def list_bookings(
    context: AuthenticatedContext = Depends(get_authenticated_context),
    scope: Literal["seeker", "owner", "all"] = Query(default="all"),
    kost_id: int | None = Query(default=None, ge=1),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> dict[str, Any]:
    """List bookings scoped to the authenticated seeker or owner."""
    user_id = get_app_user_id(context)
    start = (page - 1) * page_size
    try:
        query = context.database.table("bookings").select(BOOKING_COLUMNS)
        if scope == "seeker":
            query = query.eq("pencari_id", user_id)
        elif scope == "owner":
            query = query.eq("owner_id", user_id)
        else:
            query = query.or_(f"pencari_id.eq.{user_id},owner_id.eq.{user_id}")
        if kost_id is not None:
            query = query.eq("kost_id", kost_id)
        rows = (
            query.order("created_at", desc=True)
            .range(start, start + page_size - 1)
            .execute()
            .data
            or []
        )
        return {
            "data": _enrich_rows(context.database, rows, user_id, include_invoices=True),
            "page": page,
            "page_size": page_size,
        }
    except Exception as exc:
        logger.error("Failed to list bookings: %s", exc)
        raise _unavailable() from exc


@router.patch("/bookings/{booking_id}/decision")
def decide_booking(
    booking_id: int = Path(ge=1),
    payload: BookingDecision = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Owner approves or rejects a pending booking; approval generates an invoice."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("bookings")
            .select(BOOKING_COLUMNS)
            .eq("id", booking_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking tidak ditemukan.")
    booking = rows[0]
    if int(booking["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya pemilik kost yang dapat memproses booking ini.")
    if booking.get("status") != "MENUNGGU_KONFIRMASI":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Booking tidak dalam status MENUNGGU_KONFIRMASI (saat ini: {booking.get('status')}).",
        )

    now_iso = _now_iso()
    if payload.decision == "DITOLAK":
        update_data = {
            "status": "DITOLAK",
            "owner_note": payload.owner_note.strip() if payload.owner_note else None,
            "updated_at": now_iso,
        }
        res = context.database.table("bookings").update(update_data).eq("id", booking_id).execute()
        updated = res.data[0] if res.data else {**booking, **update_data}
        return {"data": _enrich_rows(context.database, [updated], user_id, include_invoices=True)[0]}

    # Approved -> reserve room (if room_id) and create invoice
    if booking.get("room_id") is not None:
        try:
            context.database.table("rooms").update({"status": "BOOKING"}).eq("id", booking["room_id"]).execute()
            _sync_kost_counts(int(booking["kost_id"]), context)
        except Exception as exc:
            logger.warning("Could not reserve room %s: %s", booking.get("room_id"), exc)

    update_data = {
        "status": "MENUNGGU_PEMBAYARAN",
        "owner_note": payload.owner_note.strip() if payload.owner_note else None,
        "updated_at": now_iso,
    }
    res = context.database.table("bookings").update(update_data).eq("id", booking_id).execute()
    updated_booking = res.data[0] if res.data else {**booking, **update_data}

    inv_number = f"INV-{booking_id}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"
    invoice_record = {
        "booking_id": booking_id,
        "kost_id": int(booking["kost_id"]),
        "room_id": booking.get("room_id"),
        "pencari_id": int(booking["pencari_id"]),
        "owner_id": user_id,
        "invoice_number": inv_number,
        "amount": float(booking.get("total_amount") or 0),
        "voucher_code": booking.get("voucher_code"),
        "discount_amount": float(booking.get("discount_amount") or 0),
        "due_date": str(booking["check_in_date"]),
        "payment_method": "TRANSFER_MANUAL",
        "status": "BELUM_BAYAR",
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    try:
        context.database.table("invoices").insert(invoice_record).execute()
    except Exception as exc:
        logger.error("Failed to generate invoice for booking %s: %s", booking_id, exc)
        raise _unavailable("Booking disetujui, tetapi gagal membuat tagihan.") from exc

    return {
        "data": _enrich_rows(context.database, [updated_booking], user_id, include_invoices=True)[0],
        "message": "Booking disetujui dan tagihan telah dibuat.",
    }


@router.patch("/bookings/{booking_id}/cancel")
def cancel_booking(
    booking_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Seeker cancels a pending/unpaid booking and releases any reserved room."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("bookings")
            .select(BOOKING_COLUMNS)
            .eq("id", booking_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking tidak ditemukan.")
    booking = rows[0]
    if int(booking["pencari_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya pemesan yang dapat membatalkan booking ini.")
    if booking.get("status") not in {"MENUNGGU_KONFIRMASI", "MENUNGGU_PEMBAYARAN"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Booking yang sudah dibayar atau diproses tidak dapat dibatalkan.",
        )

    now_iso = _now_iso()
    res = (
        context.database.table("bookings")
        .update({"status": "DIBATALKAN", "updated_at": now_iso})
        .eq("id", booking_id)
        .execute()
    )
    if booking.get("room_id") is not None:
        try:
            context.database.table("rooms").update({"status": "TERSEDIA"}).eq("id", booking["room_id"]).execute()
            _sync_kost_counts(int(booking["kost_id"]), context)
        except Exception:
            logger.debug("Optional room release skipped")

    try:
        context.database.table("invoices").update({"status": "KADALUARSA", "updated_at": now_iso}).eq("booking_id", booking_id).neq("status", "LUNAS").execute()
    except Exception:
        logger.debug("Optional invoice expiry skipped")

    updated = res.data[0] if res.data else {**booking, "status": "DIBATALKAN"}
    return {"data": _enrich_rows(context.database, [updated], user_id, include_invoices=True)[0]}


@router.get("/invoices")
def list_invoices(
    context: AuthenticatedContext = Depends(get_authenticated_context),
    scope: Literal["seeker", "owner", "all"] = Query(default="all"),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=100),
) -> dict[str, Any]:
    """List invoices visible to the authenticated seeker or owner."""
    user_id = get_app_user_id(context)
    start = (page - 1) * page_size
    try:
        query = context.database.table("invoices").select(INVOICE_COLUMNS)
        if scope == "seeker":
            query = query.eq("pencari_id", user_id)
        elif scope == "owner":
            query = query.eq("owner_id", user_id)
        else:
            query = query.or_(f"pencari_id.eq.{user_id},owner_id.eq.{user_id}")
        if status_filter:
            query = query.eq("status", status_filter)
        rows = (
            query.order("created_at", desc=True)
            .range(start, start + page_size - 1)
            .execute()
            .data
            or []
        )
        return {
            "data": _enrich_rows(context.database, rows, user_id, include_invoices=False),
            "page": page,
            "page_size": page_size,
        }
    except Exception as exc:
        logger.error("Failed to list invoices: %s", exc)
        raise _unavailable() from exc


@router.post("/invoices/{invoice_id}/submit-proof")
def submit_invoice_proof(
    invoice_id: int = Path(ge=1),
    payload: InvoiceProofSubmit = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Seeker uploads manual transfer proof URL for an unpaid/rejected invoice."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("invoices")
            .select(INVOICE_COLUMNS)
            .eq("id", invoice_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tagihan tidak ditemukan.")
    invoice = rows[0]
    if int(invoice["pencari_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak untuk tagihan ini.")
    if invoice.get("status") not in {"BELUM_BAYAR", "DITOLAK"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Tagihan tidak dapat diunggah bukti (status: {invoice.get('status')}).",
        )

    now_iso = _now_iso()
    update_data = {
        "payment_proof_url": payload.payment_proof_url.strip(),
        "payment_method": payload.payment_method,
        "payment_note": payload.payment_note.strip() if payload.payment_note else None,
        "status": "MENUNGGU_VERIFIKASI",
        "updated_at": now_iso,
    }
    res = context.database.table("invoices").update(update_data).eq("id", invoice_id).execute()
    updated = res.data[0] if res.data else {**invoice, **update_data}

    if invoice.get("booking_id") is not None:
        try:
            context.database.table("bookings").update(
                {"status": "MENUNGGU_VERIFIKASI", "updated_at": now_iso}
            ).eq("id", invoice["booking_id"]).execute()
        except Exception:
            logger.debug("Optional booking status sync skipped")

    return {
        "data": _enrich_rows(context.database, [updated], user_id)[0],
        "message": "Bukti pembayaran berhasil dikirim. Menunggu verifikasi pemilik.",
    }


@router.patch("/invoices/{invoice_id}/verify")
def verify_invoice(
    invoice_id: int = Path(ge=1),
    payload: InvoiceVerify = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Owner verifies payment proof; approval activates tenant & marks room TERISI."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("invoices")
            .select(INVOICE_COLUMNS)
            .eq("id", invoice_id)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tagihan tidak ditemukan.")
    invoice = rows[0]
    if int(invoice["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya pemilik kost yang dapat memverifikasi tagihan ini.")
    if invoice.get("status") != "MENUNGGU_VERIFIKASI":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Tagihan tidak menunggu verifikasi (status: {invoice.get('status')}).",
        )

    now_iso = _now_iso()
    if not payload.approved:
        update_data = {
            "status": "DITOLAK",
            "payment_note": payload.note.strip() if payload.note else invoice.get("payment_note"),
            "verified_by": user_id,
            "verified_at": now_iso,
            "updated_at": now_iso,
        }
        res = context.database.table("invoices").update(update_data).eq("id", invoice_id).execute()
        updated = res.data[0] if res.data else {**invoice, **update_data}
        if invoice.get("booking_id") is not None:
            try:
                context.database.table("bookings").update(
                    {"status": "MENUNGGU_PEMBAYARAN", "owner_note": payload.note, "updated_at": now_iso}
                ).eq("id", invoice["booking_id"]).execute()
            except Exception:
                logger.debug("Optional booking revert skipped")
        return {
            "data": _enrich_rows(context.database, [updated], user_id)[0],
            "message": "Bukti pembayaran ditolak. Penyewa dapat mengunggah ulang bukti.",
        }

    # Approved -> mark invoice LUNAS, booking LUNAS, room TERISI, create active tenant
    update_data = {
        "status": "LUNAS",
        "paid_at": now_iso,
        "verified_by": user_id,
        "verified_at": now_iso,
        "updated_at": now_iso,
    }
    res = context.database.table("invoices").update(update_data).eq("id", invoice_id).execute()
    updated = res.data[0] if res.data else {**invoice, **update_data}

    if invoice.get("booking_id") is not None:
        try:
            context.database.table("bookings").update(
                {"status": "LUNAS", "updated_at": now_iso}
            ).eq("id", invoice["booking_id"]).execute()
        except Exception:
            logger.debug("Optional booking LUNAS sync skipped")

    if invoice.get("room_id") is not None:
        try:
            context.database.table("rooms").update({"status": "TERISI"}).eq("id", invoice["room_id"]).execute()
            _sync_kost_counts(int(invoice["kost_id"]), context)
        except Exception:
            logger.warning("Could not mark room TERISI on invoice %s", invoice_id)

    # Create active tenant record in KMS
    try:
        u_rows = (
            context.database.table("users")
            .select("id,name,phone,whatsapp")
            .eq("id", invoice["pencari_id"])
            .execute()
            .data
            or []
        )
        seeker = u_rows[0] if u_rows else {}
        due_day = 1
        try:
            due_day = max(1, min(28, date.fromisoformat(str(invoice["due_date"])).day))
        except Exception:
            due_day = 1
        tenant_payload = {
            "kost_id": int(invoice["kost_id"]),
            "room_id": invoice.get("room_id"),
            "name": seeker.get("name") or f"Penghuni #{invoice['pencari_id']}",
            "phone": seeker.get("whatsapp") or seeker.get("phone") or "-",
            "due_date": due_day,
            "rent_price": float(invoice.get("amount") or 0),
            "payment_status": "LUNAS",
        }
        tenant_res = context.database.table("tenants").insert(tenant_payload).execute()
        if tenant_res.data and tenant_res.data[0].get("id") is not None:
            context.database.table("invoices").update(
                {"tenant_id": tenant_res.data[0]["id"]}
            ).eq("id", invoice_id).execute()
    except Exception as exc:
        logger.warning("Optional KMS tenant creation skipped on invoice %s: %s", invoice_id, exc)

    return {
        "data": _enrich_rows(context.database, [updated], user_id)[0],
        "message": "Pembayaran terverifikasi LUNAS dan penghuni resmi diaktifkan.",
    }


@router.get("/bookings/{booking_id}/contract")
def get_booking_contract(
    booking_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return digital rental agreement summary (E-Contract) for an active/completed booking."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        rows = db.table("bookings").select(BOOKING_COLUMNS).eq("id", booking_id).execute().data or []
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking tidak ditemukan.")
    booking = rows[0]
    if int(booking["pencari_id"]) != user_id and int(booking["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses ditolak untuk kontrak ini.")
    if booking.get("status") not in {"LUNAS", "SELESAI"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="E-Contract hanya tersedia setelah pembayaran terverifikasi LUNAS.",
        )

    kost_info: dict[str, Any] = {}
    room_info: dict[str, Any] = {}
    users_map: dict[int, dict[str, Any]] = {}
    try:
        k_rows = db.table("kosts").select("id,name,address,district,city,rules").eq("id", booking["kost_id"]).execute().data or []
        if k_rows:
            kost_info = k_rows[0]
    except Exception:
        pass
    if booking.get("room_id") is not None:
        try:
            r_rows = db.table("rooms").select("id,name,room_type,price").eq("id", booking["room_id"]).execute().data or []
            if r_rows:
                room_info = r_rows[0]
        except Exception:
            pass
    try:
        u_rows = (
            db.table("users")
            .select("id,name,phone,whatsapp")
            .in_("id", [int(booking["pencari_id"]), int(booking["owner_id"])])
            .execute()
            .data
            or []
        )
        users_map = {int(u["id"]): u for u in u_rows}
    except Exception:
        pass

    tenant = users_map.get(int(booking["pencari_id"]), {})
    owner = users_map.get(int(booking["owner_id"]), {})

    contract_payload: dict[str, Any] = {
        "contract_number": f"CKK-CTR-{booking_id:05d}",
        "booking_id": booking_id,
        "status": "AKTIF" if booking.get("status") == "LUNAS" else "SELESAI",
        "kost_name": kost_info.get("name") or f"Kost #{booking['kost_id']}",
        "kost_address": kost_info.get("address") or "-",
        "room_name": room_info.get("name") or "Unit Sewa Standar",
        "room_type": room_info.get("room_type") or "-",
        "tenant_name": tenant.get("name") or f"Penghuni #{booking['pencari_id']}",
        "tenant_phone": tenant.get("whatsapp") or tenant.get("phone") or "-",
        "owner_name": owner.get("name") or f"Pemilik #{booking['owner_id']}",
        "owner_phone": owner.get("whatsapp") or owner.get("phone") or "-",
        "check_in_date": str(booking["check_in_date"]),
        "duration_months": int(booking.get("duration_months") or 1),
        "monthly_price": float(booking.get("monthly_price") or 0),
        "deposit_amount": float(booking.get("deposit_amount") or 0),
        "rules": kost_info.get("rules") or [],
        "signed_at": booking.get("updated_at") or booking.get("created_at"),
    }

    try:
        lc_rows = (
            db.table("lease_contracts")
            .select("id,end_date,document_hash,tenant_signed_at,custom_terms,status")
            .eq("booking_id", booking_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if lc_rows:
            lc = lc_rows[0]
            contract_payload["contract_id"] = lc.get("id")
            contract_payload["end_date"] = lc.get("end_date")
            contract_payload["document_hash"] = lc.get("document_hash")
            contract_payload["tenant_signed_at"] = lc.get("tenant_signed_at")
            contract_payload["custom_terms"] = lc.get("custom_terms")
            contract_payload["status_v2"] = lc.get("status")
            if lc.get("end_date"):
                contract_payload["days_remaining"] = (
                    date.fromisoformat(str(lc["end_date"])[:10]) - date.today()
                ).days
    except Exception:
        pass

    return {"data": contract_payload}


@router.post("/bookings/{booking_id}/generate-next-invoice", status_code=status.HTTP_201_CREATED)
def generate_next_monthly_invoice(
    booking_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Owner issues the next monthly recurring invoice for an active LUNAS booking."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        rows = db.table("bookings").select(BOOKING_COLUMNS).eq("id", booking_id).execute().data or []
    except Exception as exc:
        raise _unavailable() from exc

    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking tidak ditemukan.")
    booking = rows[0]
    if int(booking["owner_id"]) != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Hanya pemilik kost yang dapat menerbitkan tagihan bulanan.")
    if booking.get("status") != "LUNAS":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Tagihan bulanan hanya dapat diterbitkan untuk booking aktif (LUNAS).")

    now_iso = _now_iso()
    due_dt = (date.today() + timedelta(days=30)).isoformat()
    inv_number = f"INV-{booking_id}-M-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"
    invoice_record = {
        "booking_id": booking_id,
        "kost_id": int(booking["kost_id"]),
        "room_id": booking.get("room_id"),
        "pencari_id": int(booking["pencari_id"]),
        "owner_id": user_id,
        "invoice_number": inv_number,
        "amount": float(booking.get("monthly_price") or booking.get("total_amount") or 0),
        "due_date": due_dt,
        "payment_method": "TRANSFER_MANUAL",
        "status": "BELUM_BAYAR",
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    try:
        res = db.table("invoices").insert(invoice_record).execute()
        created = res.data[0] if res.data else invoice_record
        return {
            "data": _enrich_rows(db, [created], user_id)[0],
            "message": "Tagihan bulan berikutnya berhasil diterbitkan.",
        }
    except Exception as exc:
        logger.error("Failed to generate next monthly invoice: %s", exc)
        raise _unavailable("Gagal menerbitkan tagihan bulan berikutnya.") from exc
