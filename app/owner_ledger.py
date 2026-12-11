"""Fitur I (Ezar): Owner Financial Ledger, Maintenance Expenses, and Report Export."""

from __future__ import annotations

import csv
from datetime import date, datetime, timezone
import io
import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

logger = logging.getLogger("carikostkita_api.owner_ledger")
router = APIRouter(prefix="/api/v1/owner/ledger", tags=["owner-ledger"])

EXPENSE_COLUMNS = (
    "id,owner_id,kost_id,ticket_id,category,title,amount,expense_date,notes,created_at,updated_at"
)
_OWNER_ROLES = {"owner", "pemilik", "admin", "staff", "developer", "super_admin"}
_ARREARS_STATUSES = {"BELUM_BAYAR", "MENUNGGU_VERIFIKASI", "JATUH_TEMPO"}


class ExpenseCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(ge=1)
    ticket_id: int | None = Field(default=None, ge=1)
    category: Literal[
        "PERBAIKAN", "LISTRIK", "AIR", "KEBERSIHAN", "INTERNET", "PAJAK", "LAINNYA"
    ] = "PERBAIKAN"
    title: str = Field(min_length=2, max_length=150)
    amount: float = Field(gt=0, le=1_000_000_000)
    expense_date: date = Field(default_factory=date.today)
    notes: str | None = Field(default=None, max_length=1000)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _csv_cell(value: Any) -> Any:
    """Neutralize CSV formula prefixes when exporting user-supplied text."""
    if not isinstance(value, str):
        return value
    stripped = value.lstrip()
    if stripped and stripped[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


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


def _require_owner(context: AuthenticatedContext) -> int:
    user_id = get_app_user_id(context)
    role = _resolve_role(context, user_id)
    if role not in _OWNER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya Pemilik Kost yang dapat mengakses pembukuan keuangan.",
        )
    return user_id


def _matches_period(date_str: Any, year: int | None, month: int | None) -> bool:
    if year is None and month is None:
        return True
    if not date_str:
        return False
    raw = str(date_str)[:10]
    try:
        parsed = date.fromisoformat(raw)
    except ValueError:
        return False
    if year is not None and parsed.year != year:
        return False
    if month is not None and parsed.month != month:
        return False
    return True


def _compute_ledger(
    context: AuthenticatedContext,
    owner_id: int,
    *,
    kost_id: int | None = None,
    year: int | None = None,
    month: int | None = None,
) -> dict[str, Any]:
    db = context.database
    kost_query = (
        db.table("kosts")
        .select("id,name,total_kamar,kamar_tersedia,status")
        .eq("owner_id", owner_id)
    )
    if kost_id is not None:
        kost_query = kost_query.eq("id", kost_id)
    kosts = kost_query.execute().data or []

    if kost_id is not None and not kosts:
        raise HTTPException(status_code=404, detail="Properti kost milik Anda tidak ditemukan.")

    kost_map = {int(k["id"]): k for k in kosts if k.get("id") is not None}

    inv_query = (
        db.table("invoices")
        .select("id,kost_id,invoice_number,amount,status,paid_at,due_date,created_at")
        .eq("owner_id", owner_id)
    )
    if kost_id is not None:
        inv_query = inv_query.eq("kost_id", kost_id)
    invoices = inv_query.execute().data or []

    exp_query = (
        db.table("kost_expenses")
        .select(EXPENSE_COLUMNS)
        .eq("owner_id", owner_id)
    )
    if kost_id is not None:
        exp_query = exp_query.eq("kost_id", kost_id)
    expenses = exp_query.order("expense_date", desc=True).execute().data or []

    per_kost: dict[int, dict[str, Any]] = {
        kid: {
            "kost_id": kid,
            "kost_name": k.get("name") or f"Kost #{kid}",
            "total_rooms": int(k.get("total_kamar") or 0),
            "occupied_rooms": max(0, int(k.get("total_kamar") or 0) - int(k.get("kamar_tersedia") or 0)),
            "income": 0.0,
            "arrears": 0.0,
            "expenses": 0.0,
            "net_profit": 0.0,
        }
        for kid, k in kost_map.items()
    }

    total_income = 0.0
    total_arrears = 0.0
    filtered_paid_invoices: list[dict[str, Any]] = []

    for inv in invoices:
        st = str(inv.get("status") or "").upper()
        ref_date = inv.get("paid_at") or inv.get("due_date") or inv.get("created_at")
        if not _matches_period(ref_date, year, month):
            continue
        amt = float(inv.get("amount") or 0)
        kid = int(inv["kost_id"]) if inv.get("kost_id") is not None else None
        if st == "LUNAS":
            total_income += amt
            filtered_paid_invoices.append(inv)
            if kid in per_kost:
                per_kost[kid]["income"] += amt
        elif st in _ARREARS_STATUSES:
            total_arrears += amt
            if kid in per_kost:
                per_kost[kid]["arrears"] += amt

    total_expenses = 0.0
    filtered_expenses: list[dict[str, Any]] = []
    for exp in expenses:
        if not _matches_period(exp.get("expense_date") or exp.get("created_at"), year, month):
            continue
        amt = float(exp.get("amount") or 0)
        total_expenses += amt
        kid = int(exp["kost_id"]) if exp.get("kost_id") is not None else None
        exp_enriched = {
            **exp,
            "kost_name": kost_map.get(kid, {}).get("name") if kid in kost_map else None,
        }
        filtered_expenses.append(exp_enriched)
        if kid in per_kost:
            per_kost[kid]["expenses"] += amt

    for item in per_kost.values():
        item["income"] = round(item["income"], 2)
        item["arrears"] = round(item["arrears"], 2)
        item["expenses"] = round(item["expenses"], 2)
        item["net_profit"] = round(item["income"] - item["expenses"], 2)

    total_rooms = sum(int(k.get("total_kamar") or 0) for k in kosts)
    available_rooms = sum(int(k.get("kamar_tersedia") or 0) for k in kosts)
    occupied_rooms = max(0, total_rooms - available_rooms)
    occupancy_pct = round((occupied_rooms / total_rooms) * 100.0, 1) if total_rooms > 0 else 0.0

    return {
        "total_income": round(total_income, 2),
        "total_arrears": round(total_arrears, 2),
        "total_expenses": round(total_expenses, 2),
        "net_profit": round(total_income - total_expenses, 2),
        "total_rooms": total_rooms,
        "occupied_rooms": occupied_rooms,
        "available_rooms": available_rooms,
        "occupancy_rate_pct": occupancy_pct,
        "per_kost_breakdown": list(per_kost.values()),
        "expenses": filtered_expenses,
        "paid_invoices": filtered_paid_invoices,
    }


@router.get("/summary")
def get_owner_ledger_summary(
    kost_id: int | None = Query(default=None, ge=1),
    year: int | None = Query(default=None, ge=2020, le=2100),
    month: int | None = Query(default=None, ge=1, le=12),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return owner-scoped cashflow, arrears, expenses, net profit, and occupancy."""
    owner_id = _require_owner(context)
    try:
        ledger = _compute_ledger(context, owner_id, kost_id=kost_id, year=year, month=month)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to compute owner ledger summary: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menghitung ringkasan pembukuan.",
        ) from exc

    return {
        "data": {
            "total_income": ledger["total_income"],
            "total_arrears": ledger["total_arrears"],
            "total_expenses": ledger["total_expenses"],
            "net_profit": ledger["net_profit"],
            "total_rooms": ledger["total_rooms"],
            "occupied_rooms": ledger["occupied_rooms"],
            "available_rooms": ledger["available_rooms"],
            "occupancy_rate_pct": ledger["occupancy_rate_pct"],
            "per_kost_breakdown": ledger["per_kost_breakdown"],
        }
    }


@router.get("/expenses")
def list_owner_expenses(
    kost_id: int | None = Query(default=None, ge=1),
    year: int | None = Query(default=None, ge=2020, le=2100),
    month: int | None = Query(default=None, ge=1, le=12),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List operational/maintenance expenses owned by authenticated owner."""
    owner_id = _require_owner(context)
    try:
        ledger = _compute_ledger(context, owner_id, kost_id=kost_id, year=year, month=month)
        return {"data": ledger["expenses"], "total": len(ledger["expenses"])}
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to list owner expenses: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat catatan pengeluaran.",
        ) from exc


@router.post("/expenses", status_code=status.HTTP_201_CREATED)
def create_owner_expense(
    payload: ExpenseCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Record a new operational or maintenance expense for owner's kost."""
    owner_id = _require_owner(context)

    kost_rows = (
        context.database.table("kosts")
        .select("id,owner_id,name")
        .eq("id", payload.kost_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not kost_rows:
        raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")
    if int(kost_rows[0]["owner_id"]) != owner_id:
        raise HTTPException(status_code=403, detail="Anda bukan pemilik kost ini.")

    if payload.ticket_id is not None:
        t_rows = (
            context.database.table("maintenance_tickets")
            .select("id,kost_id")
            .eq("id", payload.ticket_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not t_rows or int(t_rows[0]["kost_id"]) != payload.kost_id:
            raise HTTPException(
                status_code=400,
                detail="Tiket perbaikan tidak ditemukan pada kost tersebut.",
            )

    now_iso = _now_iso()
    insert_data = {
        "owner_id": owner_id,
        "kost_id": payload.kost_id,
        "ticket_id": payload.ticket_id,
        "category": payload.category,
        "title": payload.title.strip(),
        "amount": round(payload.amount, 2),
        "expense_date": payload.expense_date.isoformat(),
        "notes": payload.notes.strip() if payload.notes else None,
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    try:
        res = context.database.table("kost_expenses").insert(insert_data).execute()
        created = res.data[0] if res.data else insert_data
        return {"data": created, "message": "Catatan pengeluaran berhasil disimpan."}
    except Exception as exc:
        logger.error("Failed to create owner expense: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menyimpan catatan pengeluaran.",
        ) from exc


@router.delete("/expenses/{expense_id}")
def delete_owner_expense(
    expense_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Delete an expense record belonging to the authenticated owner."""
    owner_id = _require_owner(context)
    rows = (
        context.database.table("kost_expenses")
        .select("id,owner_id")
        .eq("id", expense_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not rows:
        raise HTTPException(status_code=404, detail="Catatan pengeluaran tidak ditemukan.")
    if int(rows[0]["owner_id"]) != owner_id:
        raise HTTPException(status_code=403, detail="Anda tidak berhak menghapus catatan ini.")

    context.database.table("kost_expenses").delete().eq("id", expense_id).eq("owner_id", owner_id).execute()
    return {"deleted": True, "id": expense_id}


@router.get("/export")
def export_owner_ledger_csv(
    kost_id: int | None = Query(default=None, ge=1),
    year: int | None = Query(default=None, ge=2020, le=2100),
    month: int | None = Query(default=None, ge=1, le=12),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> Response:
    """Export owner ledger summary, paid invoices, and expenses as CSV."""
    owner_id = _require_owner(context)
    ledger = _compute_ledger(context, owner_id, kost_id=kost_id, year=year, month=month)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["LAPORAN PEMBUKUAN KEUANGAN PEMILIK CARIKOSTKITA"])
    writer.writerow(["Pemasukan Lunas (Rp)", ledger["total_income"]])
    writer.writerow(["Tunggakan Aktif (Rp)", ledger["total_arrears"]])
    writer.writerow(["Total Pengeluaran (Rp)", ledger["total_expenses"]])
    writer.writerow(["Laba Bersih (Rp)", ledger["net_profit"]])
    writer.writerow(["Tingkat Okupansi (%)", ledger["occupancy_rate_pct"]])
    writer.writerow([])
    writer.writerow(["RINGKASAN PER PROPERTI"])
    writer.writerow(["Kost", "Kamar Terisi", "Total Kamar", "Pemasukan", "Tunggakan", "Pengeluaran", "Laba Bersih"])
    for row in ledger["per_kost_breakdown"]:
        writer.writerow([
            _csv_cell(row["kost_name"]),
            row["occupied_rooms"],
            row["total_rooms"],
            row["income"],
            row["arrears"],
            row["expenses"],
            row["net_profit"],
        ])
    writer.writerow([])
    writer.writerow(["CATATAN PENGELUARAN"])
    writer.writerow(["Tanggal", "Kost", "Kategori", "Judul", "Nominal (Rp)", "Tiket ID", "Catatan"])
    for exp in ledger["expenses"]:
        writer.writerow([
            exp.get("expense_date"),
            _csv_cell(exp.get("kost_name") or exp.get("kost_id")),
            _csv_cell(exp.get("category")),
            _csv_cell(exp.get("title")),
            exp.get("amount"),
            exp.get("ticket_id") or "",
            _csv_cell(exp.get("notes") or ""),
        ])

    csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="pembukuan-carikostkita.csv"'},
    )
