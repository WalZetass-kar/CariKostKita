"""Automated tests for CariKostKita Unified Web Platform backend additions & fixes."""

from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app.admin_overview import _overview_cache
from app.auth import AuthenticatedContext, get_authenticated_context
from app.kosts import _CATALOG_CACHE
from main import app

client = TestClient(app)


class _InMemoryQuery:
    def __init__(self, table_name: str, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.table_name = table_name
        self.tables = tables
        self._op = "select"
        self._payload: Any = None
        self._eq_filters: list[tuple[str, Any]] = []
        self._in_filters: list[tuple[str, set[Any]]] = []
        self._ilike_filters: list[tuple[str, str]] = []
        self._limit: int | None = None
        self._range: tuple[int, int] | None = None
        self._next_id_start = 100

    def select(self, *_args: Any, **_kwargs: Any) -> "_InMemoryQuery":
        if self._op == "select":
            self._op = "select"
        return self

    def insert(self, payload: Any) -> "_InMemoryQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict[str, Any]) -> "_InMemoryQuery":
        self._op = "update"
        self._payload = payload
        return self

    def delete(self) -> "_InMemoryQuery":
        self._op = "delete"
        return self

    def eq(self, key: str, value: Any) -> "_InMemoryQuery":
        self._eq_filters.append((key, value))
        return self

    def neq(self, key: str, value: Any) -> "_InMemoryQuery":
        return self

    def in_(self, key: str, values: list[Any]) -> "_InMemoryQuery":
        self._in_filters.append((key, set(values)))
        return self

    def ilike(self, key: str, pattern: str) -> "_InMemoryQuery":
        self._ilike_filters.append((key, pattern.replace("%", "").replace("\\", "").lower()))
        return self

    def or_(self, _expr: str) -> "_InMemoryQuery":
        return self

    def order(self, *_args: Any, **_kwargs: Any) -> "_InMemoryQuery":
        return self

    def limit(self, n: int) -> "_InMemoryQuery":
        self._limit = n
        return self

    def range(self, start: int, end: int) -> "_InMemoryQuery":
        self._range = (start, end)
        return self

    def _matches(self, row: dict[str, Any]) -> bool:
        for k, v in self._eq_filters:
            if str(row.get(k)) != str(v):
                return False
        for k, vals in self._in_filters:
            if row.get(k) not in vals and str(row.get(k)) not in {str(x) for x in vals}:
                return False
        for k, kw in self._ilike_filters:
            if kw and kw not in str(row.get(k) or "").lower():
                return False
        return True

    def execute(self) -> SimpleNamespace:
        rows = self.tables.setdefault(self.table_name, [])
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                rec = dict(item)
                if "id" not in rec or rec["id"] is None:
                    rec["id"] = len(rows) + 101
                rows.append(rec)
                inserted.append(rec)
            return SimpleNamespace(data=inserted, count=len(inserted))

        matched = [r for r in rows if self._matches(r)]
        if self._op == "update":
            for r in matched:
                r.update(self._payload)
            return SimpleNamespace(data=matched, count=len(matched))
        if self._op == "delete":
            self.tables[self.table_name] = [r for r in rows if r not in matched]
            return SimpleNamespace(data=matched, count=len(matched))

        result_rows = list(matched)
        if self._range is not None:
            start, end = self._range
            result_rows = result_rows[start : end + 1]
        if self._limit is not None:
            result_rows = result_rows[: self._limit]
        return SimpleNamespace(data=result_rows, count=len(matched))


class _InMemoryDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.tables = tables

    def table(self, name: str) -> _InMemoryQuery:
        return _InMemoryQuery(name, self.tables)

    def rpc(self, name: str, params: dict[str, Any] | None = None) -> Any:
        raise RuntimeError(f"RPC {name} disabled in unit double")


def _override_user(user_id: int, role: str, tables: dict[str, list[dict[str, Any]]]) -> None:
    db = _InMemoryDB(tables)
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        user={
            "id": str(user_id),
            "email": f"u{user_id}@carikostkita.my.id",
            "user_metadata": {"role": role, "name": f"User {user_id}"},
        },
        database=db,
        access_token="unit-test-token",
        app_user_id=user_id,
    )


def test_owner_create_and_admin_moderation_sync_flow() -> None:
    tables: dict[str, list[dict[str, Any]]] = {
        "users": [
            {"id": 10, "email": "owner@ckk.id", "name": "Budi Pemilik", "role": "owner", "is_active": True, "no_hp": "0812"},
            {"id": 1, "email": "admin@ckk.id", "name": "Admin", "role": "admin", "is_active": True},
            {"id": 99, "email": "user@ckk.id", "name": "Rina", "role": "user", "is_active": True},
        ],
        "kosts": [],
        "rooms": [],
        "notifications": [],
        "activity_logs": [],
    }

    # Regular user cannot create owner kost directly
    _override_user(99, "user", tables)
    try:
        forbidden_res = client.post(
            "/api/v1/me/owner-kosts",
            json={
                "name": "Kost User Biasa",
                "address": "Jl. Sudirman No. 1, Pekanbaru",
                "gender_type": "PUTRA",
                "price_min": 800000,
                "total_kamar": 5,
            },
        )
        assert forbidden_res.status_code == 403
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # Verified owner creates kost -> must enter PENDING and invalidate catalog/overview caches
    _CATALOG_CACHE[("stale",)] = (9999999999.0, {"data": []})
    _overview_cache["overview_1"] = (9999999999.0, {"kosts": {"pending": 0}})
    _override_user(10, "owner", tables)
    try:
        create_res = client.post(
            "/api/v1/me/owner-kosts",
            json={
                "name": "Kost Melati Panam",
                "address": "Jl. HR Soebrantas No. 88, Tampan, Pekanbaru",
                "description": "Dekat kampus UNRI Panam",
                "gender_type": "PUTRI",
                "price_min": 950000,
                "price_max": 1200000,
                "total_kamar": 8,
                "kamar_tersedia": 6,
                "facilities": ["WiFi", "AC", "Kamar Mandi Dalam"],
                "image_urls": ["https://api.carikostkita.my.id/media/uploads/sample.jpg"],
                "district": "Tampan",
                "city": "Kota Pekanbaru",
                "province": "Riau",
                "latitude": 0.4671,
                "longitude": 101.3842,
            },
        )
        assert create_res.status_code == 201
        created_data = create_res.json()["data"]
        kost_id = int(created_data["id"])
        assert created_data["verification_status"] == "PENDING"
        assert int(created_data["owner_id"]) == 10
        assert len(_CATALOG_CACHE) == 0
        assert len(_overview_cache) == 0
        assert len(tables["rooms"]) == 1
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # Admin sees newly submitted PENDING kost in verification queue with owner details
    _override_user(1, "admin", tables)
    try:
        list_res = client.get("/api/v1/admin/kosts?verification_status=PENDING")
        assert list_res.status_code == 200
        pending_items = list_res.json()["data"]
        assert len(pending_items) == 1
        assert int(pending_items[0]["id"]) == kost_id
        assert pending_items[0]["owner"]["name"] == "Budi Pemilik"

        approve_res = client.patch(
            f"/api/v1/admin/kosts/{kost_id}/status",
            json={"verification_status": "APPROVED", "reason": "Data lengkap dan valid"},
        )
        assert approve_res.status_code == 200
        assert tables["kosts"][0]["verification_status"] == "APPROVED"
        # Notification dispatched to owner
        assert len(tables["notifications"]) == 1
        assert int(tables["notifications"][0]["user_id"]) == 10
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_owner_cannot_edit_or_archive_other_owners_kost() -> None:
    tables: dict[str, list[dict[str, Any]]] = {
        "users": [{"id": 20, "role": "owner", "is_active": True}],
        "kosts": [{"id": 50, "owner_id": 10, "name": "Kost Pemilik Lain", "status": "TERSEDIA", "verification_status": "APPROVED"}],
        "activity_logs": [],
    }
    _override_user(20, "owner", tables)
    try:
        patch_res = client.patch("/api/v1/me/owner-kosts/50", json={"name": "Coba Bajak"})
        assert patch_res.status_code == 403
        del_res = client.delete("/api/v1/me/owner-kosts/50")
        assert del_res.status_code == 403
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_admin_moderation_endpoints_rbac_and_functionality() -> None:
    tables: dict[str, list[dict[str, Any]]] = {
        "users": [
            {"id": 1, "name": "Admin Utama", "email": "admin@ckk.id", "role": "admin", "is_active": True},
            {"id": 20, "name": "Pemilik Satu", "email": "owner@ckk.id", "role": "owner", "is_active": True},
            {"id": 30, "name": "Pencari Satu", "email": "user@ckk.id", "role": "user", "is_active": True},
        ],
        "kosts": [{"id": 7, "name": "Kost Anggrek", "owner_id": 20}],
        "reviews": [{"id": 5, "kost_id": 7, "user_id": 30, "nama_user": "Pencari Satu", "rating": 2, "komentar": "Spam link", "created_at": "2026-12-01"}],
        "chats": [{"id": 9, "kost_id": 7, "user_id": 30, "owner_id": 20, "last_message": "Halo", "last_message_at": "2026-12-01", "created_at": "2026-12-01"}],
        "messages": [{"id": 11, "chat_id": 9, "sender_id": 30, "message": "Apakah masih ada kamar?", "is_read": False, "created_at": "2026-12-01"}],
        "notifications": [],
        "activity_logs": [],
    }

    # Regular owner blocked from admin endpoints
    _override_user(20, "owner", tables)
    try:
        assert client.get("/api/v1/admin/reviews").status_code == 403
        assert client.get("/api/v1/admin/chats").status_code == 403
        assert (
            client.post(
                "/api/v1/admin/notifications/broadcast",
                json={"title": "Test", "message": "Halo", "target_scope": "all"},
            ).status_code
            == 403
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    # Admin can inspect reviews/chats, broadcast notifications, and delete review
    _override_user(1, "admin", tables)
    try:
        rev_res = client.get("/api/v1/admin/reviews")
        assert rev_res.status_code == 200
        assert rev_res.json()["data"][0]["kost_name"] == "Kost Anggrek"

        chat_res = client.get("/api/v1/admin/chats")
        assert chat_res.status_code == 200
        assert chat_res.json()["data"][0]["pencari_name"] == "Pencari Satu"

        msg_res = client.get("/api/v1/admin/chats/9/messages")
        assert msg_res.status_code == 200
        assert len(msg_res.json()["data"]) == 1

        bcast_res = client.post(
            "/api/v1/admin/notifications/broadcast",
            json={"title": "Pembaruan Sistem", "message": "Selamat datang di versi web!", "target_scope": "users"},
        )
        assert bcast_res.status_code == 201
        assert bcast_res.json()["sent"] == 1
        assert len(tables["notifications"]) == 1

        del_rev = client.delete("/api/v1/admin/reviews/5")
        assert del_rev.status_code == 200
        assert len(tables["reviews"]) == 0
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_upload_rejects_disguised_non_image_and_accepts_png(tmp_path: Any, monkeypatch: Any) -> None:
    import app.upload as upload_mod

    monkeypatch.setattr(upload_mod, "MEDIA_DIRS", [tmp_path])

    bad_res = client.post(
        "/api/v1/upload-image",
        files={"file": ("malware.png", b"<html><script>alert(1)</script></html>", "image/png")},
    )
    assert bad_res.status_code == 415

    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
    ok_res = client.post(
        "/api/v1/upload-image",
        files={"file": ("valid.png", png_bytes, "image/png")},
    )
    assert ok_res.status_code == 201
    assert ok_res.json()["content_type"] == "image/png"
