from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app.admin_auth import get_admin_management_context
from app.auth import AuthenticatedContext


class _FakeAdminTxQuery:
    def __init__(self, rows: list[dict[str, Any]]):
        self._rows = rows
        self._filters: list[tuple[str, Any]] = []

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeAdminTxQuery":
        return self

    def eq(self, col: str, val: Any) -> "_FakeAdminTxQuery":
        self._filters.append((col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeAdminTxQuery":
        self._filters.append((col, set(vals)))
        return self

    def order(self, *_args: Any, **_kwargs: Any) -> "_FakeAdminTxQuery":
        return self

    def limit(self, _n: int) -> "_FakeAdminTxQuery":
        return self

    def execute(self) -> SimpleNamespace:
        out = []
        for r in self._rows:
            ok = True
            for c, v in self._filters:
                if isinstance(v, set) and r.get(c) not in v:
                    ok = False
                elif not isinstance(v, set) and r.get(c) != v:
                    ok = False
            if ok:
                out.append(dict(r))
        return SimpleNamespace(data=out)


def test_admin_transactions_overview() -> None:
    tables = {
        "kosts": [{"id": 100, "name": "Kost Melati"}],
        "rooms": [{"id": 200, "name": "Kamar A1"}],
        "users": [{"id": 10, "name": "Budi", "phone": "0812", "whatsapp": "0812"}],
        "bookings": [
            {"id": 1, "kost_id": 100, "room_id": 200, "pencari_id": 10, "owner_id": 20, "status": "LUNAS", "total_amount": 900000, "check_in_date": "2026-12-01", "duration_months": 1}
        ],
        "invoices": [
            {"id": 1, "booking_id": 1, "kost_id": 100, "room_id": 200, "pencari_id": 10, "owner_id": 20, "invoice_number": "INV-1", "amount": 900000, "status": "LUNAS", "due_date": "2026-12-01"}
        ],
    }

    class _DB:
        def table(self, name: str) -> _FakeAdminTxQuery:
            return _FakeAdminTxQuery(tables.get(name, []))

    app_main.app.dependency_overrides[get_admin_management_context] = lambda: AuthenticatedContext(
        user={"id": "admin-1", "email": "admin@carikostkita.id"},
        database=_DB(),
        access_token="tok",
        app_user_id=1,
    )
    client = TestClient(app_main.app)
    try:
        res = client.get("/api/v1/admin/transactions/overview")
        assert res.status_code == 200, res.text
        data = res.json()["data"]
        assert data["summary"]["lunas_bookings"] == 1
        assert data["summary"]["total_verified_revenue"] == 900000.0
        assert data["bookings"][0]["nama_kost"] == "Kost Melati"
    finally:
        app_main.app.dependency_overrides.clear()
