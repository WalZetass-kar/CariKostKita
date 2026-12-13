"""Unit tests for Feature E (Iqbal): Utility Fee Components, Invoice Line Items & Living Cost Calculator."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

import app.utilities as utilities_mod
import main as app_main
from app.auth import AuthenticatedContext, get_authenticated_context


class _FakeTableQuery:
    def __init__(self, db: "_FakeDB", table_name: str) -> None:
        self._db = db
        self._table_name = table_name
        self._filters: list[tuple[str, str, Any]] = []
        self._orders: list[tuple[str, bool]] = []
        self._limit: int | None = None
        self._op: str = "select"
        self._payload: Any = None

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeTableQuery":
        self._op = "select"
        return self

    def insert(self, payload: Any) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "update"
        self._payload = dict(payload)
        return self

    def delete(self) -> "_FakeTableQuery":
        self._op = "delete"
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

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self._orders.append((col, desc))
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
        rows = self._db.tables.setdefault(self._table_name, [])
        if self._op == "insert":
            batch = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in batch:
                new_row = dict(item)
                if "id" not in new_row:
                    self._db.seq += 1
                    new_row["id"] = self._db.seq
                rows.append(new_row)
                inserted.append(dict(new_row))
            return SimpleNamespace(data=inserted)

        if self._op == "update":
            updated = []
            for row in rows:
                if self._matches(row):
                    row.update(self._payload)
                    updated.append(dict(row))
            return SimpleNamespace(data=updated)

        if self._op == "delete":
            self._db.tables[self._table_name] = [r for r in rows if not self._matches(r)]
            return SimpleNamespace(data=[])

        matched = [dict(r) for r in rows if self._matches(r)]
        for col, desc in reversed(self._orders):
            matched.sort(key=lambda r: (r.get(col) is None, r.get(col)), reverse=desc)
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _FakeDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.tables = tables
        self.seq = 500

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def _seed_db() -> _FakeDB:
    return _FakeDB(
        {
            "users": [
                {"id": 10, "name": "Pemilik Kost A", "role": "owner"},
                {"id": 20, "name": "Pemilik Kost Lain", "role": "owner"},
                {"id": 30, "name": "Pencari Kost", "role": "user"},
                {"id": 40, "name": "Pencari Lain", "role": "user"},
                {"id": 1, "name": "Admin Platform", "role": "admin"},
            ],
            "kosts": [
                {
                    "id": 100,
                    "owner_id": 10,
                    "name": "Kost Bina Widya Sejahtera",
                    "address": "Jl. HR Soebrantas, Panam",
                    "gender_type": "PUTRA",
                    "price_min": 800000,
                    "price_max": 1200000,
                    "latitude": 0.4700,
                    "longitude": 101.3800,
                    "status": "TERSEDIA",
                    "verification_status": "APPROVED",
                    "facilities": ["WiFi", "AC"],
                },
            ],
            "rooms": [
                {"id": 201, "kost_id": 100, "name": "Kamar Standar", "room_type": "Standar", "price": 800000, "status": "TERSEDIA"},
                {"id": 202, "kost_id": 100, "name": "Kamar VIP AC", "room_type": "VIP", "price": 1200000, "status": "TERSEDIA"},
            ],
            "kost_fee_components": [
                {
                    "id": 301,
                    "kost_id": 100,
                    "name": "Listrik Token Estimasi",
                    "category": "LISTRIK",
                    "billing_type": "USAGE_ESTIMATE",
                    "amount": 150000,
                    "unit_label": "per bulan",
                    "is_mandatory": True,
                    "is_active": True,
                },
                {
                    "id": 302,
                    "kost_id": 100,
                    "name": "Air & Kebersihan",
                    "category": "KEBERSIHAN",
                    "billing_type": "INCLUDED",
                    "amount": 0,
                    "unit_label": "termasuk sewa",
                    "is_mandatory": True,
                    "is_active": True,
                },
                {
                    "id": 303,
                    "kost_id": 100,
                    "name": "Parkir Motor Tambahan",
                    "category": "PARKIR",
                    "billing_type": "FIXED_MONTHLY",
                    "amount": 50000,
                    "unit_label": "per motor/bulan",
                    "is_mandatory": False,
                    "is_active": True,
                },
                {
                    "id": 304,
                    "kost_id": 100,
                    "name": "Biaya Kunci & Administrasi Awal",
                    "category": "LAINNYA",
                    "billing_type": "ONE_TIME",
                    "amount": 100000,
                    "unit_label": "sekali bayar",
                    "is_mandatory": True,
                    "is_active": True,
                },
            ],
            "invoices": [
                {
                    "id": 401,
                    "kost_id": 100,
                    "pencari_id": 30,
                    "owner_id": 10,
                    "invoice_number": "INV-2026-0001",
                    "amount": 800000,
                    "voucher_code": "MABA50",
                    "discount_amount": 50000,
                    "status": "BELUM_BAYAR",
                    "due_date": "2026-12-20",
                },
                {
                    "id": 402,
                    "kost_id": 100,
                    "pencari_id": 30,
                    "owner_id": 10,
                    "invoice_number": "INV-2026-0002",
                    "amount": 950000,
                    "voucher_code": None,
                    "discount_amount": 0,
                    "status": "LUNAS",
                    "due_date": "2026-11-20",
                },
            ],
            "invoice_line_items": [],
        }
    )


def _ctx(db: _FakeDB, user_id: int) -> AuthenticatedContext:
    return AuthenticatedContext(
        access_token=f"token-{user_id}",
        user={"id": f"uuid-{user_id}", "app_user_id": user_id},
        database=db,
        app_user_id=user_id,
    )


def test_public_fees_and_living_cost_calculator(monkeypatch: pytest.MonkeyPatch) -> None:
    db = _seed_db()
    monkeypatch.setattr(utilities_mod, "get_database_client", lambda: db)
    app = app_main.create_app()
    client = TestClient(app)

    # Public fees summary
    fees_res = client.get("/api/v1/kost/100/fees")
    assert fees_res.status_code == 200
    body = fees_res.json()
    assert len(body["data"]) == 4
    assert body["summary"]["included_count"] == 1
    assert body["summary"]["mandatory_monthly_total"] == 150000.0
    assert body["summary"]["optional_monthly_total"] == 50000.0
    assert body["summary"]["one_time_total"] == 100000.0

    # Calculator with VIP room, optional parking, UNRI campus, Trans Metro 20 days, + makan 600k
    calc_res = client.post(
        "/api/v1/utilities/calculator",
        json={
            "kost_id": 100,
            "room_id": 202,
            "campus_code": "UNRI",
            "transport_mode": "TRANS_METRO",
            "commute_days_per_month": 20,
            "selected_optional_fee_ids": [303],
            "extra_monthly_budget": 600000,
        },
    )
    assert calc_res.status_code == 200
    c = calc_res.json()["data"]
    assert c["base_rent"] == 1200000.0
    assert c["mandatory_fees_total"] == 150000.0
    assert c["optional_fees_total"] == 50000.0
    assert c["one_time_fees_total"] == 100000.0
    assert c["campus_code"] == "UNRI"
    assert c["campus_distance_km"] is not None and c["campus_distance_km"] < 2.0
    # Trans Metro: 4000 * 2 * 20 = 160000
    assert c["estimated_transport_monthly"] == 160000.0
    # Total monthly = 1,200,000 + 150,000 + 50,000 + 160,000 + 600,000 = 2,160,000
    assert c["total_monthly_living_cost"] == 2160000.0
    # First month includes 100,000 one-time fee
    assert c["first_month_total_estimate"] == 2260000.0


def test_owner_fee_components_rbac_and_crud() -> None:
    db = _seed_db()
    app = app_main.create_app()

    # Unauthenticated -> 401
    assert TestClient(app).get("/api/v1/owner/kosts/100/fees").status_code == 401

    # Regular user -> 403
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 30)
    assert TestClient(app).post("/api/v1/owner/kosts/100/fees", json={"name": "WiFi"}).status_code == 403

    # Other owner (ID 20 != owner_id 10) -> 403
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 20)
    assert TestClient(app).get("/api/v1/owner/kosts/100/fees").status_code == 403

    # Actual owner (ID 10) -> CRUD works
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 10)
    client = TestClient(app)

    create_res = client.post(
        "/api/v1/owner/kosts/100/fees",
        json={
            "name": "WiFi Fiber 100Mbps",
            "category": "WIFI",
            "billing_type": "INCLUDED",
            "amount": 99999,
            "is_mandatory": True,
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()["data"]
    assert created["amount"] == 0.0  # INCLUDED forces amount = 0

    patch_res = client.patch(
        f"/api/v1/owner/kosts/100/fees/{created['id']}",
        json={"billing_type": "FIXED_MONTHLY", "amount": 75000},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["amount"] == 75000.0

    del_res = client.delete(f"/api/v1/owner/kosts/100/fees/{created['id']}")
    assert del_res.status_code == 200
    assert del_res.json()["deleted_id"] == created["id"]


def test_invoice_line_items_legacy_compatibility_and_amount_sync() -> None:
    db = _seed_db()
    app = app_main.create_app()

    # Unauthenticated -> 401
    assert TestClient(app).get("/api/v1/invoices/401/line-items").status_code == 401

    # Unrelated user (ID 40) -> 403
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 40)
    assert TestClient(app).get("/api/v1/invoices/401/line-items").status_code == 403

    # Seeker (ID 30) reads legacy v1 invoice (no line items yet) -> 200 OK & safe fallback
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 30)
    legacy_res = TestClient(app).get("/api/v1/invoices/401/line-items")
    assert legacy_res.status_code == 200
    legacy_body = legacy_res.json()
    assert legacy_body["is_legacy_invoice"] is True
    assert legacy_body["data"] == []
    assert legacy_body["invoice_amount"] == 800000.0

    # Seeker cannot PUT line items -> 403
    seeker_put = TestClient(app).put(
        "/api/v1/invoices/401/line-items",
        json={"items": [{"item_type": "BASE_RENT", "description": "Sewa", "quantity": 1, "unit_price": 1000}]},
    )
    assert seeker_put.status_code == 403

    # Owner (ID 10) updates unpaid invoice 401 -> syncs invoices.amount respecting discount_amount (50,000)
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 10)
    put_res = TestClient(app).put(
        "/api/v1/invoices/401/line-items",
        json={
            "items": [
                {"item_type": "BASE_RENT", "description": "Sewa Kamar Standar", "quantity": 1, "unit_price": 800000},
                {"fee_component_id": 301, "item_type": "UTILITY", "description": "Listrik Bulanan", "quantity": 1, "unit_price": 150000},
                {"fee_component_id": 303, "item_type": "UTILITY", "description": "Parkir Motor", "quantity": 1, "unit_price": 50000},
            ]
        },
    )
    assert put_res.status_code == 200
    put_body = put_res.json()
    assert put_body["subtotal"] == 1000000.0
    assert put_body["discount_amount"] == 50000.0
    assert put_body["invoice_amount"] == 950000.0
    assert db.tables["invoices"][0]["amount"] == 950000.0

    # Owner cannot edit LUNAS invoice 402 -> 409 Conflict
    locked_res = TestClient(app).put(
        "/api/v1/invoices/402/line-items",
        json={"items": [{"item_type": "BASE_RENT", "description": "Sewa", "quantity": 1, "unit_price": 900000}]},
    )
    assert locked_res.status_code == 409
