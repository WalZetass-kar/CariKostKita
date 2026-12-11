from __future__ import annotations

from datetime import date, timedelta
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import app.contracts as contracts_mod
import main as app_main
from app.auth import AuthenticatedContext, get_authenticated_context


_REAL_SCHEMA: dict[str, set[str]] = {
    "users": {"id", "email", "password_hash", "name", "role", "no_hp", "phone", "avatar_url", "bio", "is_active", "verification_status", "status", "pengajuan_at", "ktp_path", "catatan_revisi", "auth_provider", "created_at", "updated_at"},
    "kosts": {"id", "owner_id", "name", "address", "description", "no_whatsapp", "latitude", "longitude", "status", "verification_status", "province", "city", "district", "village", "total_kamar", "kamar_tersedia", "thumbnail_url", "image_urls", "facilities", "gender_type", "price_min", "price_max", "rating_avg", "rating_count", "created_at", "updated_at", "catatan_revisi", "patokan", "ukuran_kamar", "deposit", "minimal_sewa_bulan", "biaya_tambahan", "aturan"},
    "rooms": {"id", "kost_id", "name", "room_type", "price", "status", "created_at"},
    "bookings": {"id", "kost_id", "room_id", "pencari_id", "owner_id", "check_in_date", "duration_months", "monthly_price", "deposit_amount", "total_amount", "status", "notes", "owner_note", "created_at", "updated_at", "voucher_code", "discount_amount"},
    "tenants": {"id", "kost_id", "room_id", "user_id", "name", "phone", "start_date", "due_date", "rent_price", "payment_status", "notes", "created_at", "updated_at"},
    "invoices": {"id", "booking_id", "tenant_id", "kost_id", "room_id", "pencari_id", "owner_id", "invoice_number", "amount", "due_date", "payment_method", "payment_proof_url", "payment_note", "status", "paid_at", "verified_by", "verified_at", "created_at", "updated_at", "voucher_code", "discount_amount"},
    "notifications": {"id", "user_id", "title", "message", "type", "is_read", "data", "created_at"},
    "lease_contracts": {"id", "booking_id", "tenant_id", "kost_id", "room_id", "pencari_id", "owner_id", "contract_number", "start_date", "end_date", "duration_months", "monthly_price", "deposit_amount", "rules_snapshot", "custom_terms", "owner_signed_at", "owner_signature_name", "tenant_signed_at", "tenant_signature_data", "document_hash", "status", "reminder_h7_sent_at", "reminder_h3_sent_at", "created_at", "updated_at"},
    "lease_renewals": {"id", "contract_id", "booking_id", "requested_by", "action_type", "additional_months", "requested_end_date", "notes", "status", "owner_note", "decided_by", "decided_at", "created_at", "updated_at"},
}


class _FakeTableQuery:
    def __init__(self, db: "_FakeDB", table_name: str) -> None:
        self._db = db
        self._table_name = table_name
        self._filters: list[tuple[str, str, Any]] = []
        self._or_expr: str | None = None
        self._order_col: str | None = None
        self._order_desc: bool = False
        self._limit: int | None = None
        self._range: tuple[int, int] | None = None
        self._op: str = "select"
        self._payload: Any = None

    def select(self, cols: str = "*", **_kwargs: Any) -> "_FakeTableQuery":
        self._op = "select"
        if cols != "*" and self._table_name in _REAL_SCHEMA:
            requested = {c.strip() for c in cols.split(",") if c.strip()}
            unknown = requested - _REAL_SCHEMA[self._table_name]
            if unknown:
                raise AssertionError(f"Unknown column(s) {unknown} on table {self._table_name}")
        return self

    def insert(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = dict(payload)
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "update"
        self._payload = dict(payload)
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("eq", col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeTableQuery":
        self._filters.append(("in", col, set(vals)))
        return self

    def or_(self, expr: str) -> "_FakeTableQuery":
        self._or_expr = expr
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int) -> "_FakeTableQuery":
        self._limit = n
        return self

    def range(self, start: int, end: int) -> "_FakeTableQuery":
        self._range = (start, end)
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        for op, col, val in self._filters:
            if op == "eq" and row.get(col) != val:
                return False
            if op == "in" and row.get(col) not in val:
                return False
        if self._or_expr:
            parts = [p.strip() for p in self._or_expr.split(",")]
            ok = False
            for p in parts:
                if ".eq." in p:
                    c, v = p.split(".eq.", 1)
                    if str(row.get(c)) == v:
                        ok = True
                        break
            if not ok:
                return False
        return True

    def execute(self) -> SimpleNamespace:
        rows = self._db.tables.setdefault(self._table_name, [])
        if self._op == "insert":
            new_row = dict(self._payload)
            if "id" not in new_row:
                self._db.seq += 1
                new_row["id"] = self._db.seq
            rows.append(new_row)
            return SimpleNamespace(data=[dict(new_row)])

        if self._op == "update":
            updated: list[dict[str, Any]] = []
            for row in rows:
                if self._matches(row):
                    row.update(self._payload)
                    updated.append(dict(row))
            return SimpleNamespace(data=updated)

        matched = [dict(r) for r in rows if self._matches(r)]
        if self._order_col:
            matched.sort(key=lambda r: str(r.get(self._order_col) or ""), reverse=self._order_desc)
        if self._range is not None:
            matched = matched[self._range[0] : self._range[1] + 1]
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _FakeDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.tables = tables
        self.seq = 100

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def _seed_db() -> _FakeDB:
    today = date.today()
    return _FakeDB({
        "users": [
            {"id": 10, "name": "Ibu Sari", "email": "owner@kost.id", "role": "owner", "no_hp": "0811111"},
            {"id": 20, "name": "Budi Santoso", "email": "budi@mail.id", "role": "user", "no_hp": "0822222"},
            {"id": 30, "name": "Orang Lain", "email": "other@mail.id", "role": "user", "no_hp": "0833333"},
        ],
        "kosts": [
            {
                "id": 500,
                "owner_id": 10,
                "name": "Kost Mawar Pekanbaru",
                "address": "Jl. Merpati No. 5",
                "aturan": ["Dilarang merokok di kamar", "Jam malam 23.00 WIB"],
                "total_kamar": 1,
                "kamar_tersedia": 0,
            }
        ],
        "rooms": [
            {"id": 600, "kost_id": 500, "name": "Kamar A1", "room_type": "AC", "price": 900_000, "status": "TERISI"}
        ],
        "bookings": [
            {
                "id": 700,
                "kost_id": 500,
                "room_id": 600,
                "pencari_id": 20,
                "owner_id": 10,
                "check_in_date": today.isoformat(),
                "duration_months": 3,
                "monthly_price": 900_000,
                "deposit_amount": 250_000,
                "total_amount": 1_150_000,
                "status": "LUNAS",
                "created_at": "2026-12-01T10:00:00Z",
                "updated_at": "2026-12-01T10:00:00Z",
            }
        ],
        "tenants": [
            {"id": 800, "kost_id": 500, "room_id": 600, "user_id": 20, "name": "Budi Santoso", "payment_status": "LUNAS"}
        ],
        "invoices": [],
        "lease_contracts": [],
        "lease_renewals": [],
        "notifications": [],
    })


def _as_user(db: _FakeDB, user_id: int) -> AuthenticatedContext:
    return AuthenticatedContext(
        user={"id": f"uid-{user_id}", "email": f"u{user_id}@mail.id"},
        database=db,
        access_token=f"tok-{user_id}",
        app_user_id=user_id,
    )


def test_contracts_require_authentication_and_participant_authorization() -> None:
    app = app_main.create_app()
    client = TestClient(app)

    assert client.get("/api/v1/contracts").status_code == 401
    assert client.post("/api/v1/contracts/from-booking/700").status_code == 401
    assert client.post("/api/v1/contracts/1/sign", json={"agree_terms": True, "signature_data": "SIGNED:Test User"}).status_code == 401
    assert client.post("/api/v1/contracts/reminders/run").status_code == 401

    db = _seed_db()
    # Non-owner cannot issue contract
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 20)
    try:
        assert client.post("/api/v1/contracts/from-booking/700").status_code == 403
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_full_contract_lifecycle_extend_checkout_and_v1_compat(monkeypatch) -> None:
    db = _seed_db()
    sent_emails: list[dict[str, Any]] = []

    async def fake_activated_email(**kwargs: Any) -> dict[str, str]:
        sent_emails.append({"kind": "activated", **kwargs})
        return {"id": "email-1"}

    monkeypatch.setattr(contracts_mod, "send_contract_activated_email", fake_activated_email)

    app = app_main.create_app()
    client = TestClient(app)

    # 1. Owner issues draft
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 10)
    try:
        res = client.post("/api/v1/contracts/from-booking/700", json={"custom_terms": "Bayar listrik patungan."})
        assert res.status_code == 201
        contract = res.json()["data"]
        cid = contract["id"]
        assert contract["status"] == "MENUNGGU_TTD_PENGHUNI"
        assert contract["rules_snapshot"] == ["Dilarang merokok di kamar", "Jam malam 23.00 WIB"]
        assert len(db.tables["notifications"]) == 1
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # 2. Unrelated user 30 blocked
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 30)
    try:
        assert client.get(f"/api/v1/contracts/{cid}").status_code == 403
        assert client.post(
            f"/api/v1/contracts/{cid}/sign",
            json={"agree_terms": True, "signature_data": "SIGNED:Spoof"},
        ).status_code == 403
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # 3. Seeker 20 signs contract -> AKTIF + SHA-256 + email + v1 compat
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 20)
    try:
        bad = client.post(f"/api/v1/contracts/{cid}/sign", json={"agree_terms": False, "signature_data": "SIGNED:Budi"})
        assert bad.status_code == 422

        sign_res = client.post(
            f"/api/v1/contracts/{cid}/sign",
            json={"agree_terms": True, "signature_data": "data:image/png;base64,iVBORw0KGgo="},
        )
        assert sign_res.status_code == 200
        signed = sign_res.json()["data"]
        assert signed["status"] == "AKTIF"
        assert len(signed["document_hash"]) == 64
        assert len(sent_emails) == 2

        v1_res = client.get("/api/v1/bookings/700/contract")
        assert v1_res.status_code == 200
        v1_data = v1_res.json()["data"]
        assert v1_data["contract_number"] == "CKK-CTR-00700"
        assert v1_data["contract_id"] == cid
        assert v1_data["document_hash"] == signed["document_hash"]

        # Request EXTEND 2 months
        ext_res = client.post(
            f"/api/v1/contracts/{cid}/renewal",
            json={"action_type": "EXTEND", "additional_months": 2, "notes": "Lanjut semester depan"},
        )
        assert ext_res.status_code == 201
        ext_id = ext_res.json()["data"]["id"]
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # 4. Owner approves EXTEND -> end_date extends + invoice generated
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 10)
    try:
        dec_res = client.patch(f"/api/v1/contracts/renewals/{ext_id}/decision", json={"decision": "DISETUJUI"})
        assert dec_res.status_code == 200
        assert db.tables["lease_contracts"][0]["duration_months"] == 5
        assert len(db.tables["invoices"]) == 1
        assert db.tables["invoices"][0]["amount"] == 1_800_000
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # 5. Seeker requests CHECKOUT -> Owner approves -> room TERSEDIA
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 20)
    try:
        chk_res = client.post(
            f"/api/v1/contracts/{cid}/renewal",
            json={"action_type": "CHECKOUT", "additional_months": 0, "notes": "Pindah kota"},
        )
        assert chk_res.status_code == 201
        chk_id = chk_res.json()["data"]["id"]
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 10)
    try:
        dec_chk = client.patch(f"/api/v1/contracts/renewals/{chk_id}/decision", json={"decision": "DISETUJUI"})
        assert dec_chk.status_code == 200
        assert db.tables["lease_contracts"][0]["status"] == "BERAKHIR"
        assert db.tables["rooms"][0]["status"] == "TERSEDIA"
        assert db.tables["kosts"][0]["kamar_tersedia"] == 1
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_due_reminders_are_idempotent_for_h7_and_h3(monkeypatch) -> None:
    db = _seed_db()
    today = date.today()
    db.tables["lease_contracts"] = [
        {
            "id": 1,
            "booking_id": 700,
            "kost_id": 500,
            "pencari_id": 20,
            "owner_id": 10,
            "contract_number": "CKK-CTR-00700",
            "start_date": (today - timedelta(days=25)).isoformat(),
            "end_date": (today + timedelta(days=5)).isoformat(),
            "status": "AKTIF",
            "reminder_h7_sent_at": None,
            "reminder_h3_sent_at": None,
        },
        {
            "id": 2,
            "booking_id": 701,
            "kost_id": 500,
            "pencari_id": 20,
            "owner_id": 10,
            "contract_number": "CKK-CTR-00701",
            "start_date": (today - timedelta(days=28)).isoformat(),
            "end_date": (today + timedelta(days=2)).isoformat(),
            "status": "AKTIF",
            "reminder_h7_sent_at": "2026-12-01T00:00:00Z",
            "reminder_h3_sent_at": None,
        },
    ]

    dispatched: list[str] = []

    async def fake_due_email(**kwargs: Any) -> dict[str, str]:
        dispatched.append(str(kwargs["stage"]))
        return {"id": "due-mail"}

    monkeypatch.setattr(contracts_mod, "send_lease_due_reminder_email", fake_due_email)

    app = app_main.create_app()
    client = TestClient(app)
    app.dependency_overrides[get_authenticated_context] = lambda: _as_user(db, 10)
    try:
        first = client.post("/api/v1/contracts/reminders/run")
        assert first.status_code == 200
        assert first.json() == {"checked": 2, "sent_h7": 1, "sent_h3": 1}
        assert sorted(dispatched) == ["H-3", "H-7"]

        second = client.post("/api/v1/contracts/reminders/run")
        assert second.status_code == 200
        assert second.json() == {"checked": 2, "sent_h7": 0, "sent_h3": 0}
        assert len(dispatched) == 2
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)
