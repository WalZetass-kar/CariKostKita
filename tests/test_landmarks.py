"""Unit tests for Feature J (Iqbal): Environment Indicators, Trans Metro Pekanbaru Stops & Nearby Landmarks."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

import app.landmarks as landmarks_mod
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
        self.seq = 700

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)


def _seed_db() -> _FakeDB:
    return _FakeDB(
        {
            "users": [
                {"id": 1, "name": "Admin", "role": "admin"},
                {"id": 10, "name": "Owner Kost Panam", "role": "owner"},
                {"id": 20, "name": "Other Owner", "role": "owner"},
                {"id": 30, "name": "Seeker", "role": "user"},
            ],
            "kosts": [
                {
                    "id": 101,
                    "owner_id": 10,
                    "name": "Kost Panam Dekat UNRI",
                    "district": "Binawidya",
                    "city": "Kota Pekanbaru",
                    "latitude": 0.4680,
                    "longitude": 101.3810,
                    "status": "TERSEDIA",
                    "verification_status": "APPROVED",
                },
                {
                    "id": 102,
                    "owner_id": 10,
                    "name": "Kost Tanpa Koordinat",
                    "district": "Sukajadi",
                    "city": "Kota Pekanbaru",
                    "latitude": None,
                    "longitude": None,
                    "status": "TERSEDIA",
                    "verification_status": "APPROVED",
                },
            ],
            "area_landmarks": [
                {
                    "id": 1,
                    "code": "TMP_UNRI_PANAM",
                    "name": "Halte TMP Kampus UNRI Panam",
                    "category": "HALTE_TMP",
                    "corridor_info": "Koridor 1 / Koridor 4A",
                    "address": "Jl. HR Soebrantas Km 12,5",
                    "district": "Binawidya",
                    "city": "Kota Pekanbaru",
                    "latitude": 0.4648,
                    "longitude": 101.3804,
                    "is_active": True,
                },
                {
                    "id": 2,
                    "code": "KAMPUS_UNRI",
                    "name": "Universitas Riau (UNRI) Bina Widya",
                    "category": "KAMPUS",
                    "corridor_info": None,
                    "address": "Kampus Bina Widya",
                    "district": "Binawidya",
                    "city": "Kota Pekanbaru",
                    "latitude": 0.4791,
                    "longitude": 101.3789,
                    "is_active": True,
                },
                {
                    "id": 3,
                    "code": "RS_AWAL_BROS_PANAM",
                    "name": "RS Awal Bros Panam",
                    "category": "KESEHATAN",
                    "corridor_info": None,
                    "address": "Jl. HR Soebrantas",
                    "district": "Binawidya",
                    "city": "Kota Pekanbaru",
                    "latitude": 0.4664,
                    "longitude": 101.3911,
                    "is_active": True,
                },
                {
                    "id": 4,
                    "code": "MINI_PANAM",
                    "name": "Sentra Minimarket Soebrantas",
                    "category": "MINIMARKET",
                    "corridor_info": None,
                    "address": "Jl. HR Soebrantas",
                    "district": "Binawidya",
                    "city": "Kota Pekanbaru",
                    "latitude": 0.4671,
                    "longitude": 101.3819,
                    "is_active": True,
                },
                {
                    "id": 5,
                    "code": "LAUNDRY_PANAM",
                    "name": "Laundry Mahasiswa Bina Widya",
                    "category": "LAUNDRY",
                    "corridor_info": None,
                    "address": "Jl. Bina Krida",
                    "district": "Binawidya",
                    "city": "Kota Pekanbaru",
                    "latitude": 0.4748,
                    "longitude": 101.3827,
                    "is_active": True,
                },
            ],
            "kost_landmark_distances": [],
        }
    )


def _ctx(db: _FakeDB, user_id: int) -> AuthenticatedContext:
    return AuthenticatedContext(
        access_token=f"tok-{user_id}",
        user={"id": f"uuid-{user_id}", "app_user_id": user_id},
        database=db,
        app_user_id=user_id,
    )


def test_public_landmarks_and_kost_environment_indicators(monkeypatch: pytest.MonkeyPatch) -> None:
    db = _seed_db()
    monkeypatch.setattr(landmarks_mod, "get_database_client", lambda: db)
    app = app_main.create_app()
    client = TestClient(app)

    # Filter public landmarks by category HALTE_TMP
    lm_res = client.get("/api/v1/landmarks?category=HALTE_TMP")
    assert lm_res.status_code == 200
    lm_body = lm_res.json()
    assert lm_body["total"] == 1
    assert lm_body["data"][0]["code"] == "TMP_UNRI_PANAM"

    # Kost 101 with valid coordinates -> live Haversine + badges + score
    env_res = client.get("/api/v1/kost/101/landmarks?radius_km=5")
    assert env_res.status_code == 200
    env = env_res.json()["data"]
    assert env["coordinates_available"] is True
    assert env["data_source"] == "live_haversine"
    assert env["environment_score"] >= 80
    assert env["environment_label"] == "Sangat Strategis"
    assert len(env["nearest_tmp_stops"]) == 1
    assert env["nearest_tmp_stops"][0]["distance_km"] < 1.0
    badge_keys = {b["key"] for b in env["badges"]}
    assert "DEKAT_HALTE_TMP" in badge_keys
    assert "DEKAT_KAMPUS" in badge_keys
    assert "DEKAT_KESEHATAN" in badge_keys
    assert "FASILITAS_HARIAN_LENGKAP" in badge_keys

    # Kost 102 with NULL coordinates -> fail-safe without crash
    no_coord_res = client.get("/api/v1/kost/102/landmarks")
    assert no_coord_res.status_code == 200
    no_coord = no_coord_res.json()["data"]
    assert no_coord["coordinates_available"] is False
    assert no_coord["nearby_landmarks"] == []
    assert no_coord["badges"] == []


def test_sync_distances_and_admin_landmark_curation(monkeypatch: pytest.MonkeyPatch) -> None:
    db = _seed_db()
    monkeypatch.setattr(landmarks_mod, "get_database_client", lambda: db)
    app = app_main.create_app()

    # Unauth sync -> 401
    assert TestClient(app).post("/api/v1/landmarks/sync/101").status_code == 401

    # Other owner sync -> 403
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 20)
    assert TestClient(app).post("/api/v1/landmarks/sync/101").status_code == 403

    # Owner sync kost without coordinates -> 400
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 10)
    assert TestClient(app).post("/api/v1/landmarks/sync/102").status_code == 400

    # Owner sync kost 101 -> persists to kost_landmark_distances
    sync_res = TestClient(app).post("/api/v1/landmarks/sync/101")
    assert sync_res.status_code == 200
    assert sync_res.json()["synced_count"] == 5

    # Subsequent public read uses cached_distances
    cached_res = TestClient(app).get("/api/v1/kost/101/landmarks")
    assert cached_res.status_code == 200
    assert cached_res.json()["data"]["data_source"] == "cached_distances"

    # Non-admin cannot create landmark -> 403
    non_admin_create = TestClient(app).post(
        "/api/v1/admin/landmarks",
        json={
            "code": "TMP_NEW",
            "name": "Halte Baru",
            "category": "HALTE_TMP",
            "latitude": 0.51,
            "longitude": 101.44,
        },
    )
    assert non_admin_create.status_code == 403

    # Admin can create & update landmark
    app.dependency_overrides[get_authenticated_context] = lambda: _ctx(db, 1)
    create_res = TestClient(app).post(
        "/api/v1/admin/landmarks",
        json={
            "code": "tmp_baru",
            "name": "Halte TMP Diponegoro",
            "category": "HALTE_TMP",
            "corridor_info": "Koridor 1",
            "district": "Sail",
            "latitude": 0.521,
            "longitude": 101.452,
        },
    )
    assert create_res.status_code == 201
    lm_id = create_res.json()["data"]["id"]
    assert create_res.json()["data"]["code"] == "TMP_BARU"

    patch_res = TestClient(app).patch(
        f"/api/v1/admin/landmarks/{lm_id}",
        json={"corridor_info": "Koridor 1 / Koridor 4A"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["data"]["corridor_info"] == "Koridor 1 / Koridor 4A"
