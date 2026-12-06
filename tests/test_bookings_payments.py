from __future__ import annotations

from datetime import date, timedelta
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app.auth import AuthenticatedContext, get_authenticated_context


class _FakeTableQuery:
    def __init__(self, db: "_FakeDB", table: str):
        self.db = db
        self.table = table
        self._filters: list[tuple[str, str, Any]] = []
        self._op = "select"
        self._payload: Any = None
        self._limit: int | None = None

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeTableQuery":
        self._op = "select"
        return self

    def insert(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "update"
        self._payload = payload
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("eq", col, val))
        return self

    def neq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("neq", col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeTableQuery":
        self._filters.append(("in", col, list(vals)))
        return self

    def or_(self, _expr: str) -> "_FakeTableQuery":
        return self

    def order(self, *_args: Any, **_kwargs: Any) -> "_FakeTableQuery":
        return self

    def range(self, _start: int, _end: int) -> "_FakeTableQuery":
        return self

    def limit(self, n: int) -> "_FakeTableQuery":
        self._limit = n
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        for op, col, val in self._filters:
            rv = row.get(col)
            if op == "eq" and rv != val:
                return False
            if op == "neq" and rv == val:
                return False
            if op == "in" and rv not in val:
                return False
        return True

    def execute(self) -> SimpleNamespace:
        rows = self.db.tables.setdefault(self.table, [])
        if self._op == "select":
            matched = [dict(r) for r in rows if self._matches(r)]
            if self._limit is not None:
                matched = matched[: self._limit]
            return SimpleNamespace(data=matched)
        if self._op == "insert":
            rec = dict(self._payload)
            if "id" not in rec:
                self.db.seq[self.table] = self.db.seq.get(self.table, 0) + 1
                rec["id"] = self.db.seq[self.table]
            rows.append(rec)
            return SimpleNamespace(data=[dict(rec)])
        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(self._payload)
                    updated.append(dict(r))
            return SimpleNamespace(data=updated)
        return SimpleNamespace(data=[])


class _FakeDB:
    def __init__(self) -> None:
        self.seq: dict[str, int] = {"bookings": 0, "invoices": 0, "tenants": 0, "maintenance_tickets": 0}
        self.tables: dict[str, list[dict[str, Any]]] = {
            "users": [
                {"id": 10, "name": "Budi Pencari", "phone": "0812345", "whatsapp": "0812345", "role": "PENCARI"},
                {"id": 20, "name": "Ibu Sari Pemilik", "phone": "0899999", "whatsapp": "0899999", "role": "PEMILIK"},
                {"id": 30, "name": "Orang Lain", "phone": "0877777", "whatsapp": "0877777", "role": "PENCARI"},
            ],
            "kosts": [
                {
                    "id": 100,
                    "name": "Kost Melati Pekanbaru",
                    "owner_id": 20,
                    "price": 850000,
                    "deposit": 200000,
                    "status": "TERSEDIA",
                    "address": "Jl. HR Soebrantas",
                    "district": "Tampan",
                    "city": "Pekanbaru",
                    "total_rooms": 1,
                    "available_rooms": 1,
                }
            ],
            "rooms": [
                {"id": 200, "kost_id": 100, "name": "Kamar A1", "room_type": "AC", "price": 900000, "status": "TERSEDIA"}
            ],
            "bookings": [],
            "invoices": [],
            "tenants": [],
            "maintenance_tickets": [],
        }

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def _auth_override(db: _FakeDB, app_user_id: int, role: str):
    def _dep() -> AuthenticatedContext:
        return AuthenticatedContext(
            user={"id": f"auth-{app_user_id}", "email": f"u{app_user_id}@test.id", "user_metadata": {"role": role}},
            access_token="test-token",
            database=db,
            app_user_id=app_user_id,
        )
    return _dep


def test_end_to_end_booking_invoice_verify_and_my_kost() -> None:
    db = _FakeDB()
    client = TestClient(app_main.app)
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    try:
        # 1. Seeker creates booking
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 10, "PENCARI")
        res = client.post(
            "/api/v1/bookings",
            json={"kost_id": 100, "room_id": 200, "check_in_date": tomorrow, "duration_months": 1, "notes": "Siap masuk"},
        )
        assert res.status_code == 201, res.text
        booking = res.json()["data"]
        assert booking["status"] == "MENUNGGU_KONFIRMASI"
        assert booking["total_amount"] == 1100000.0  # 900k room + 200k deposit

        # 2. Outsider cannot approve booking
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 30, "PENCARI")
        res_forbid = client.patch(f"/api/v1/bookings/{booking['id']}/decision", json={"decision": "DISETUJUI"})
        assert res_forbid.status_code == 403

        # 3. Owner approves booking -> generates invoice & reserves room
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 20, "PEMILIK")
        res_approve = client.patch(
            f"/api/v1/bookings/{booking['id']}/decision",
            json={"decision": "DISETUJUI", "owner_note": "Silakan transfer ke BCA 123456"},
        )
        assert res_approve.status_code == 200, res_approve.text
        approved = res_approve.json()["data"]
        assert approved["status"] == "MENUNGGU_PEMBAYARAN"
        assert approved["invoice"]["status"] == "BELUM_BAYAR"
        assert db.tables["rooms"][0]["status"] == "BOOKING"
        invoice_id = approved["invoice"]["id"]

        # 4. Seeker submits manual transfer proof
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 10, "PENCARI")
        res_proof = client.post(
            f"/api/v1/invoices/{invoice_id}/submit-proof",
            json={"payment_proof_url": "https://cdn.example.com/bukti.jpg", "payment_note": "Transfer BCA a.n. Budi"},
        )
        assert res_proof.status_code == 200, res_proof.text
        assert res_proof.json()["data"]["status"] == "MENUNGGU_VERIFIKASI"

        # 5. Owner verifies payment -> LUNAS, room TERISI, tenant created
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 20, "PEMILIK")
        res_verify = client.patch(f"/api/v1/invoices/{invoice_id}/verify", json={"approved": True})
        assert res_verify.status_code == 200, res_verify.text
        assert res_verify.json()["data"]["status"] == "LUNAS"
        assert db.tables["rooms"][0]["status"] == "TERISI"
        assert len(db.tables["tenants"]) == 1

        # 6. Seeker checks My Kost & submits maintenance ticket
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 10, "PENCARI")
        res_mk = client.get("/api/v1/my-kost")
        assert res_mk.status_code == 200, res_mk.text
        mk_data = res_mk.json()["data"]
        assert mk_data["has_active_kost"] is True
        assert mk_data["kost"]["name"] == "Kost Melati Pekanbaru"

        res_ticket = client.post(
            "/api/v1/my-kost/tickets",
            json={"category": "AC", "title": "AC kurang dingin", "description": "Mohon dicek teknisi"},
        )
        assert res_ticket.status_code == 201, res_ticket.text
        assert len(db.tables["maintenance_tickets"]) == 1

        # 7. Seeker reads E-Contract
        res_ctr = client.get(f"/api/v1/bookings/{booking['id']}/contract")
        assert res_ctr.status_code == 200, res_ctr.text
        ctr = res_ctr.json()["data"]
        assert ctr["contract_number"].startswith("CKK-CTR-")
        assert ctr["kost_name"] == "Kost Melati Pekanbaru"

        # 8. Owner generates next monthly recurring invoice
        app_main.app.dependency_overrides[get_authenticated_context] = _auth_override(db, 20, "PEMILIK")
        res_next_inv = client.post(f"/api/v1/bookings/{booking['id']}/generate-next-invoice")
        assert res_next_inv.status_code == 201, res_next_inv.text
        assert res_next_inv.json()["data"]["status"] == "BELUM_BAYAR"
        assert res_next_inv.json()["data"]["amount"] == 900000.0
    finally:
        app_main.app.dependency_overrides.clear()
