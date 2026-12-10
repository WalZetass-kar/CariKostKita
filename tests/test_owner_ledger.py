from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app.auth import AuthenticatedContext, get_authenticated_context


class _FakeTableQuery:
    def __init__(self, db: "_FakeDB", table_name: str) -> None:
        self._db = db
        self._table_name = table_name
        self._filters: list[tuple[str, str, Any]] = []
        self._order_col: str | None = None
        self._order_desc: bool = False
        self._limit: int | None = None
        self._op: str = "select"
        self._payload: Any = None

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeTableQuery":
        self._op = "select"
        return self

    def insert(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = dict(payload)
        return self

    def delete(self) -> "_FakeTableQuery":
        self._op = "delete"
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("eq", col, val))
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self._order_col = col
        self._order_desc = desc
        return self

    def limit(self, n: int) -> "_FakeTableQuery":
        self._limit = n
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        for op, col, val in self._filters:
            if op == "eq" and row.get(col) != val:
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

        if self._op == "delete":
            kept = [r for r in rows if not self._matches(r)]
            self._db.tables[self._table_name] = kept
            return SimpleNamespace(data=[])

        matched = [dict(r) for r in rows if self._matches(r)]
        if self._order_col:
            matched.sort(key=lambda r: str(r.get(self._order_col) or ""), reverse=self._order_desc)
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _FakeDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.tables = tables
        self.seq = 300

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def test_owner_ledger_auth_cashflow_and_export() -> None:
    db = _FakeDB(
        {
            "users": [
                {"id": 10, "name": "Ibu Handayani", "role": "owner"},
                {"id": 99, "name": "Pencari", "role": "user"},
            ],
            "kosts": [
                {"id": 1, "owner_id": 10, "name": "Kost Putra Handayani", "total_kamar": 10, "kamar_tersedia": 2, "status": "TERSEDIA"},
                {"id": 2, "owner_id": 77, "name": "Kost Pemilik Lain", "total_kamar": 5, "kamar_tersedia": 1, "status": "TERSEDIA"},
            ],
            "invoices": [
                {"id": 1, "kost_id": 1, "owner_id": 10, "invoice_number": "INV-1", "amount": 1500000, "status": "LUNAS", "paid_at": "2026-12-02T10:00:00Z"},
                {"id": 2, "kost_id": 1, "owner_id": 10, "invoice_number": "INV-2", "amount": 750000, "status": "BELUM_BAYAR", "due_date": "2026-12-15"},
                {"id": 3, "kost_id": 2, "owner_id": 77, "invoice_number": "INV-3", "amount": 900000, "status": "LUNAS", "paid_at": "2026-12-03T10:00:00Z"},
            ],
            "maintenance_tickets": [
                {"id": 12, "kost_id": 1, "title": "Keran bocor"},
            ],
            "kost_expenses": [],
        }
    )

    app = app_main.create_app()

    # Unauthenticated -> 401
    assert TestClient(app).get("/api/v1/owner/ledger/summary").status_code == 401

    # Regular user -> 403
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="u",
        user={"id": "uuid-99", "app_user_id": 99},
        database=db,
        app_user_id=99,
    )
    assert TestClient(app).get("/api/v1/owner/ledger/summary").status_code == 403

    # Owner -> scoped to owner 10 only
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="o",
        user={"id": "uuid-10", "app_user_id": 10},
        database=db,
        app_user_id=10,
    )
    owner_client = TestClient(app)

    # Cannot record expense on another owner's kost
    forbidden_exp = owner_client.post(
        "/api/v1/owner/ledger/expenses",
        json={"kost_id": 2, "category": "PERBAIKAN", "title": "Cat ulang", "amount": 200000},
    )
    assert forbidden_exp.status_code == 403

    # Record valid expense linked to maintenance ticket
    exp_res = owner_client.post(
        "/api/v1/owner/ledger/expenses",
        json={
            "kost_id": 1,
            "ticket_id": 12,
            "category": "PERBAIKAN",
            "title": "Ganti keran kamar 3",
            "amount": 150000,
            "expense_date": "2026-12-05",
            "notes": "Tukang ledeng",
        },
    )
    assert exp_res.status_code == 201
    exp_id = exp_res.json()["data"]["id"]

    sum_res = owner_client.get("/api/v1/owner/ledger/summary?year=2026&month=12")
    assert sum_res.status_code == 200
    s = sum_res.json()["data"]
    assert s["total_income"] == 1500000.0
    assert s["total_arrears"] == 750000.0
    assert s["total_expenses"] == 150000.0
    assert s["net_profit"] == 1350000.0
    assert s["occupancy_rate_pct"] == 80.0

    csv_res = owner_client.get("/api/v1/owner/ledger/export?year=2026&month=12")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    assert "Ganti keran kamar 3" in csv_res.text

    del_res = owner_client.delete(f"/api/v1/owner/ledger/expenses/{exp_id}")
    assert del_res.status_code == 200
    assert owner_client.get("/api/v1/owner/ledger/expenses").json()["total"] == 0
