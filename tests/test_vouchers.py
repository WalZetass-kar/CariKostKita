from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app import vouchers as vouchers_mod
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
            if op == "in" and row.get(col) not in val:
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
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _FakeDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.tables = tables
        self.seq = 200

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def test_voucher_crud_rbac_and_validation(monkeypatch) -> None:
    db = _FakeDB(
        {
            "users": [
                {"id": 10, "name": "Owner", "role": "owner"},
                {"id": 20, "name": "Pencari", "role": "user"},
            ],
            "kosts": [{"id": 5, "owner_id": 10, "name": "Kost Mawar", "price": 1000000, "deposit": 0, "status": "TERSEDIA"}],
            "vouchers": [],
            "voucher_redemptions": [],
        }
    )
    monkeypatch.setattr(vouchers_mod, "get_database_client", lambda: db)

    app = app_main.create_app()

    # Unauthenticated cannot manage
    unauth_client = TestClient(app)
    assert unauth_client.get("/api/v1/vouchers/manage").status_code == 401

    # Regular user forbidden from creating voucher
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="u",
        user={"id": "uuid-20", "app_user_id": 20},
        database=db,
        app_user_id=20,
    )
    seeker_client = TestClient(app)
    forbidden = seeker_client.post(
        "/api/v1/vouchers",
        json={
            "code": "MABA2026",
            "title": "Promo Masuk Kuliah",
            "discount_type": "PERCENTAGE",
            "discount_value": 20,
            "kost_id": 5,
        },
    )
    assert forbidden.status_code == 403

    # Owner creates voucher for own kost
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="o",
        user={"id": "uuid-10", "app_user_id": 10},
        database=db,
        app_user_id=10,
    )
    owner_client = TestClient(app)
    create_res = owner_client.post(
        "/api/v1/vouchers",
        json={
            "code": "TAHUNAN20",
            "title": "Diskon Sewa Tahunan",
            "discount_type": "PERCENTAGE",
            "discount_value": 20,
            "max_discount_amount": 150000,
            "min_duration_months": 12,
            "quota": 10,
            "kost_id": 5,
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        },
    )
    assert create_res.status_code == 201
    assert create_res.json()["data"]["code"] == "TAHUNAN20"

    # Public validate fails if duration < 12
    bad_dur = owner_client.post(
        "/api/v1/vouchers/validate",
        json={"code": "TAHUNAN20", "kost_id": 5, "duration_months": 3, "base_amount": 1000000},
    )
    assert bad_dur.status_code == 400

    # Valid with 12 months -> capped at max_discount_amount 150000
    ok_val = owner_client.post(
        "/api/v1/vouchers/validate",
        json={"code": "TAHUNAN20", "kost_id": 5, "duration_months": 12, "base_amount": 1000000},
    )
    assert ok_val.status_code == 200
    assert ok_val.json()["discount_amount"] == 150000
    assert ok_val.json()["final_amount"] == 850000


def test_booking_applies_voucher_and_records_redemption() -> None:
    db = _FakeDB(
        {
            "users": [
                {"id": 10, "name": "Owner", "role": "owner"},
                {"id": 20, "name": "Pencari", "role": "user"},
            ],
            "kosts": [
                {
                    "id": 5,
                    "owner_id": 10,
                    "name": "Kost Mawar",
                    "price": 1000000,
                    "deposit": 200000,
                    "status": "TERSEDIA",
                }
            ],
            "vouchers": [
                {
                    "id": 1,
                    "owner_id": 10,
                    "kost_id": 5,
                    "code": "MABA100K",
                    "title": "Potongan Masuk Kuliah",
                    "discount_type": "FIXED",
                    "discount_value": 100000,
                    "max_discount_amount": None,
                    "min_duration_months": 1,
                    "quota": 5,
                    "used_count": 0,
                    "is_active": True,
                    "starts_at": None,
                    "expires_at": None,
                }
            ],
            "voucher_redemptions": [],
            "bookings": [],
            "invoices": [],
        }
    )

    app = app_main.create_app()
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="u",
        user={"id": "uuid-20", "app_user_id": 20},
        database=db,
        app_user_id=20,
    )
    client = TestClient(app)
    res = client.post(
        "/api/v1/bookings",
        json={
            "kost_id": 5,
            "check_in_date": (date.today() + timedelta(days=2)).isoformat(),
            "duration_months": 1,
            "voucher_code": "MABA100K",
        },
    )
    assert res.status_code == 201
    booking = res.json()["data"]
    assert booking["total_amount"] == 1100000.0
    assert booking["discount_amount"] == 100000.0
    assert booking["voucher_code"] == "MABA100K"
    assert db.tables["vouchers"][0]["used_count"] == 1
    assert len(db.tables["voucher_redemptions"]) == 1

    # Second booking by same user with same voucher is rejected
    dup = client.post(
        "/api/v1/bookings",
        json={
            "kost_id": 5,
            "check_in_date": (date.today() + timedelta(days=5)).isoformat(),
            "duration_months": 1,
            "voucher_code": "MABA100K",
        },
    )
    assert dup.status_code == 400
