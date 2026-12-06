from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app import kosts as kosts_mod
from app.auth import AuthenticatedContext, get_authenticated_context


class _CountingQuery:
    def __init__(self, rows: list[dict[str, Any]], counter: dict[str, int]):
        self._rows = rows
        self._counter = counter
        self._filters: list[tuple[str, Any]] = []

    def select(self, *_args: Any, **_kwargs: Any) -> "_CountingQuery":
        return self

    def eq(self, col: str, val: Any) -> "_CountingQuery":
        self._filters.append((col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_CountingQuery":
        self._filters.append((col, set(vals)))
        return self

    def order(self, *_args: Any, **_kwargs: Any) -> "_CountingQuery":
        return self

    def range(self, _a: int, _b: int) -> "_CountingQuery":
        return self

    def limit(self, _n: int) -> "_CountingQuery":
        return self

    def execute(self) -> SimpleNamespace:
        self._counter["calls"] += 1
        out = []
        for r in self._rows:
            ok = True
            for col, val in self._filters:
                if isinstance(val, set):
                    if r.get(col) not in val:
                        ok = False
                elif r.get(col) != val:
                    ok = False
            if ok:
                out.append(dict(r))
        return SimpleNamespace(data=out, count=len(out))


def test_public_catalog_cache_and_smart_match(monkeypatch) -> None:
    kosts_mod._CATALOG_CACHE.clear()
    counter = {"calls": 0}
    sample_kosts = [
        {
            "id": 1,
            "owner_id": 20,
            "name": "Kost Dekat UNRI Putra",
            "status": "TERSEDIA",
            "verification_status": "APPROVED",
            "gender_type": "PUTRA",
            "price_min": 800000,
            "price_max": 850000,
            "kamar_tersedia": 3,
            "rating_avg": 4.8,
            "latitude": 0.4800,
            "longitude": 101.3790,
        },
        {
            "id": 2,
            "owner_id": 20,
            "name": "Kost Mahal Jauh",
            "status": "TERSEDIA",
            "verification_status": "APPROVED",
            "gender_type": "PUTRI",
            "price_min": 1800000,
            "price_max": 1800000,
            "kamar_tersedia": 0,
            "rating_avg": 3.5,
            "latitude": 0.5500,
            "longitude": 101.4800,
        },
    ]

    monkeypatch.setattr(kosts_mod, "_public_query", lambda **_kw: _CountingQuery(sample_kosts, counter))
    client = TestClient(app_main.app)

    r1 = client.get("/api/v1/kost?page=1&page_size=10")
    r2 = client.get("/api/v1/kost?page=1&page_size=10")
    assert r1.status_code == 200 and r2.status_code == 200
    assert counter["calls"] == 1  # second call served from TTL cache

    sm = client.get("/api/v1/kost/smart-match?max_budget=900000&campus=UNRI&category=PUTRA")
    assert sm.status_code == 200, sm.text
    ranked = sm.json()["data"]
    assert ranked[0]["id"] == 1
    assert ranked[0]["match_score"] > ranked[1]["match_score"]


def test_owner_performance_metrics() -> None:
    tables = {
        "kosts": [{"id": 100, "owner_id": 20, "total_kamar": 5, "kamar_tersedia": 2}],
        "favorites": [{"id": 1, "kost_id": 100}, {"id": 2, "kost_id": 100}],
        "bookings": [{"id": 1, "owner_id": 20, "status": "MENUNGGU_KONFIRMASI"}, {"id": 2, "owner_id": 20, "status": "LUNAS"}],
        "invoices": [{"id": 1, "owner_id": 20, "status": "LUNAS", "amount": 950000}],
    }

    class _FakeOwnerDB:
        def table(self, name: str) -> _CountingQuery:
            return _CountingQuery(tables.get(name, []), {"calls": 0})

    app_main.app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": "auth-20", "email": "owner@test.id"},
        database=_FakeOwnerDB(),
        access_token="tok",
        app_user_id=20,
    )
    client = TestClient(app_main.app)
    try:
        res = client.get("/api/v1/me/owner-stats/performance")
        assert res.status_code == 200, res.text
        d = res.json()["data"]
        assert d["total_rooms"] == 5
        assert d["occupied_rooms"] == 3
        assert d["favorite_count"] == 2
        assert d["pending_bookings"] == 1
        assert d["active_bookings"] == 1
        assert d["total_verified_revenue"] == 950000.0
    finally:
        app_main.app.dependency_overrides.clear()
