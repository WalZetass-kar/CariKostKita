from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app import recommendations as rec_mod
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
        self.seq = 100

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def _sample_kosts() -> list[dict[str, Any]]:
    return [
        {
            "id": 1,
            "owner_id": 10,
            "name": "Kost Dekat UNRI",
            "address": "Jl. HR Soebrantas Panam",
            "status": "TERSEDIA",
            "verification_status": "APPROVED",
            "gender_type": "PUTRA",
            "price_min": 750000,
            "price_max": 850000,
            "kamar_tersedia": 3,
            "total_kamar": 10,
            "rating_avg": 4.8,
            "rating_count": 12,
            "facilities": ["WiFi", "AC", "Kamar Mandi Dalam", "Parkir"],
            "latitude": 0.4800,
            "longitude": 101.3792,
        },
        {
            "id": 2,
            "owner_id": 11,
            "name": "Kost Jauh Mahal",
            "address": "Jl. Sudirman Ujung",
            "status": "TERSEDIA",
            "verification_status": "APPROVED",
            "gender_type": "PUTRA",
            "price_min": 1800000,
            "price_max": 2000000,
            "kamar_tersedia": 2,
            "total_kamar": 8,
            "rating_avg": 3.5,
            "rating_count": 4,
            "facilities": ["WiFi"],
            "latitude": 0.5400,
            "longitude": 101.4600,
        },
        {
            "id": 3,
            "owner_id": 12,
            "name": "Kost Penuh Favorit",
            "address": "Jl. Bina Widya Panam",
            "status": "PENUH",
            "verification_status": "APPROVED",
            "gender_type": "PUTRA",
            "price_min": 650000,
            "price_max": 700000,
            "kamar_tersedia": 0,
            "total_kamar": 12,
            "rating_avg": 4.9,
            "rating_count": 20,
            "facilities": ["WiFi", "AC", "Parkir"],
            "latitude": 0.4795,
            "longitude": 101.3795,
        },
    ]


def test_weighted_scoring_ranks_best_match_first(monkeypatch) -> None:
    db = _FakeDB({"kosts": _sample_kosts()})
    monkeypatch.setattr(rec_mod, "get_database_client", lambda: db)

    client = TestClient(app_main.create_app())
    res = client.post(
        "/api/v1/recommendations/score",
        json={
            "max_budget": 900000,
            "campus": "UNRI",
            "gender_type": "PUTRA",
            "required_facilities": ["WiFi", "AC"],
            "weight_price": 40,
            "weight_distance": 30,
            "weight_facilities": 20,
            "weight_rating": 10,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["data"]) == 2
    top = body["data"][0]
    assert top["id"] == 1
    assert top["nama_kost"] == "Kost Dekat UNRI"
    assert top["match_score"] > body["data"][1]["match_score"]
    assert "score_breakdown" in top
    assert len(top["match_reasons"]) >= 1


def test_compare_kosts_validation_and_summary(monkeypatch) -> None:
    db = _FakeDB({"kosts": _sample_kosts()})
    monkeypatch.setattr(rec_mod, "get_database_client", lambda: db)

    client = TestClient(app_main.create_app())
    bad = client.get("/api/v1/recommendations/compare?ids=1")
    assert bad.status_code == 400

    res = client.get("/api/v1/recommendations/compare?ids=1,2,3&campus=UNRI")
    assert res.status_code == 200
    body = res.json()
    assert len(body["data"]) == 3
    assert body["summary"]["cheapest_id"] == 3
    assert body["summary"]["highest_rated_id"] == 3
    assert body["summary"]["most_facilities_id"] == 1


def test_private_endpoints_require_auth() -> None:
    client = TestClient(app_main.create_app())
    assert client.get("/api/v1/recommendations/preferences").status_code == 401
    assert client.post("/api/v1/waitlists", json={"kost_id": 3}).status_code == 401
    assert client.get("/api/v1/waitlists/my").status_code == 401


def test_waitlist_lifecycle_and_non_blocking_hook(monkeypatch) -> None:
    db = _FakeDB(
        {
            "kosts": _sample_kosts(),
            "kost_waitlists": [],
            "notifications": [],
            "users": [{"id": 55, "email": "ezar@example.com", "name": "Ezar"}],
            "user_search_preferences": [],
        }
    )
    app = app_main.create_app()
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="tok",
        user={"id": "uuid-55", "app_user_id": 55},
        database=db,
        app_user_id=55,
    )

    client = TestClient(app)

    # Save preferences
    pref_res = client.put(
        "/api/v1/recommendations/preferences",
        json={"max_budget": 1000000, "preferred_campus": "UNRI", "required_facilities": ["WiFi"]},
    )
    assert pref_res.status_code == 200
    assert client.get("/api/v1/recommendations/preferences").json()["data"]["preferred_campus"] == "UNRI"

    # Join waitlist
    join_res = client.post("/api/v1/waitlists", json={"kost_id": 3, "note": "Kabari kalau kosong"})
    assert join_res.status_code == 201
    assert join_res.json()["already_joined"] is False

    # Duplicate join is idempotent
    dup_res = client.post("/api/v1/waitlists", json={"kost_id": 3})
    assert dup_res.status_code == 201
    assert dup_res.json()["already_joined"] is True

    status_res = client.get("/api/v1/waitlists/status/3")
    assert status_res.status_code == 200
    assert status_res.json()["is_waiting"] is True

    # Simulate email failure inside hook -> must not raise!
    def _boom(*_args: Any, **_kwargs: Any) -> None:
        raise RuntimeError("SMTP down")

    monkeypatch.setattr(rec_mod, "_send_email_non_blocking", _boom)
    notified = rec_mod.notify_waitlist_if_available(db, 3, kost_name="Kost Penuh Favorit")
    assert notified == 1
    assert len(db.tables["notifications"]) == 1
    assert db.tables["notifications"][0]["type"] == "WAITLIST_AVAILABLE"
    assert db.tables["kost_waitlists"][0]["status"] == "NOTIFIED"
