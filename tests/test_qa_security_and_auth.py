"""QA regression & security tests covering BUG-001, BUG-003, BUG-004."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
import sys
from types import SimpleNamespace
from typing import Any

import bcrypt
from fastapi.testclient import TestClient
import pytest

import app.auth_routes as auth_routes
import app.upload as upload_routes
from app.auth import AuthenticatedContext, get_authenticated_context
from app.config import get_settings
from main import app


class _FakeResult:
    def __init__(self, data: list[dict[str, Any]], count: int | None = None):
        self.data = data
        self.count = count


class _InMemoryQuery:
    def __init__(self, tables: dict[str, list[dict[str, Any]]], name: str):
        self.tables = tables
        self.name = name
        self._filters: list[Any] = []
        self._insert_payload: dict[str, Any] | None = None
        self._update_payload: dict[str, Any] | None = None
        self._head = False
        self._want_count = False
        self._limit: int | None = None

    def select(self, _cols: str = "*", *, count: str | None = None, head: bool = False):
        self._want_count = count == "exact"
        self._head = head
        return self

    def insert(self, payload: dict[str, Any]):
        self._insert_payload = dict(payload)
        return self

    def update(self, payload: dict[str, Any]):
        self._update_payload = dict(payload)
        return self

    def eq(self, col: str, val: Any):
        self._filters.append(lambda row: row.get(col) == val)
        return self

    def neq(self, col: str, val: Any):
        self._filters.append(lambda row: row.get(col) != val)
        return self

    def ilike(self, col: str, val: Any):
        target = str(val).lower()
        self._filters.append(lambda row: str(row.get(col) or "").lower() == target)
        return self

    def in_(self, col: str, vals: list[Any]):
        allowed = set(vals)
        self._filters.append(lambda row: row.get(col) in allowed)
        return self

    def or_(self, expr: str):
        clauses = []
        for part in expr.split(","):
            field, op, raw = part.strip().split(".", 2)
            if op == "eq":
                clauses.append((field, raw))

        def _pred(row: dict[str, Any]) -> bool:
            for field, raw in clauses:
                val = row.get(field)
                if str(val) == raw:
                    return True
            return False

        self._filters.append(_pred)
        return self

    def order(self, *_args: Any, **_kwargs: Any):
        return self

    def range(self, start: int, end: int):
        self._limit = end - start + 1
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def execute(self) -> _FakeResult:
        rows = self.tables.setdefault(self.name, [])
        if self._insert_payload is not None:
            new_row = dict(self._insert_payload)
            new_row.setdefault("id", max((int(r["id"]) for r in rows), default=0) + 1)
            new_row.setdefault("created_at", "2026-12-03T00:00:00+00:00")
            rows.append(new_row)
            return _FakeResult([dict(new_row)])

        matched = [r for r in rows if all(fn(r) for fn in self._filters)]
        if self._update_payload is not None:
            updated = []
            for r in matched:
                r.update(self._update_payload)
                updated.append(dict(r))
            return _FakeResult(updated[: self._limit] if self._limit else updated)

        total = len(matched)
        sliced = matched[: self._limit] if self._limit else matched
        return _FakeResult([] if self._head else [dict(r) for r in sliced], count=total if self._want_count else None)


class _InMemoryDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]):
        self.tables = tables

    def table(self, name: str) -> _InMemoryQuery:
        return _InMemoryQuery(self.tables, name)


@pytest.fixture(autouse=True)
def _reset_limiters(monkeypatch: pytest.MonkeyPatch):
    auth_routes.reset_rate_limits()
    upload_routes.reset_upload_rate_limits()
    monkeypatch.setenv("JWT_SECRET_KEY", "qa-test-secret-key-for-unit-tests-only-123456")
    get_settings.cache_clear()
    yield
    auth_routes.reset_rate_limits()
    upload_routes.reset_upload_rate_limits()
    get_settings.cache_clear()


def _override_user(db: _InMemoryDB, user_id: int) -> None:
    ctx = AuthenticatedContext(
        user={"id": str(user_id), "email": f"user{user_id}@example.test"},
        database=db,
        app_user_id=user_id,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: ctx


def test_chat_idor_and_unread_scoping() -> None:
    db = _InMemoryDB(
        {
            "chats": [
                {"id": 10, "user_id": 101, "owner_id": 202, "kost_id": 5, "last_message_at": None, "created_at": "2026-12-03T00:00:00Z"}
            ],
            "messages": [
                {"id": 1, "chat_id": 10, "sender_id": 202, "message": "Secret room detail", "is_read": False, "created_at": "2026-12-03T00:01:00Z"}
            ],
            "users": [
                {"id": 101, "name": "Seeker1", "avatar_url": None},
                {"id": 202, "name": "Owner", "avatar_url": None},
                {"id": 999, "name": "Attacker", "avatar_url": None},
            ],
            "kosts": [{"id": 5, "name": "Kost Melati", "thumbnail_url": None}],
        }
    )

    client = TestClient(app)
    _override_user(db, 999)
    try:
        assert client.get("/api/v1/chats").json()["data"] == []
        assert client.get("/api/v1/chats/10").status_code == 404
        assert client.get("/api/v1/chats/10/messages").status_code == 404
        assert client.post("/api/v1/chats/10/messages", json={"message": "hello"}).status_code == 404
        assert client.patch("/api/v1/chats/10/read").status_code == 404
        unread = client.get("/api/v1/me/unread-messages")
        assert unread.status_code == 200
        assert unread.json() == {"data": {"unread_count": 0, "latest_message": None}}
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    _override_user(db, 101)
    try:
        assert len(client.get("/api/v1/chats").json()["data"]) == 1
        assert client.get("/api/v1/chats/10").status_code == 200
        assert len(client.get("/api/v1/chats/10/messages").json()["data"]) == 1
        assert client.get("/api/v1/me/unread-messages").json()["data"]["unread_count"] == 1
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_survey_idor_scoping() -> None:
    db = _InMemoryDB(
        {
            "survey_requests": [
                {"id": 7, "kost_id": 5, "pencari_id": 101, "owner_id": 202, "jadwal": "2026-12-05T10:00:00Z", "catatan": None, "alasan": None, "status": "MENUNGGU", "created_at": "2026-12-03T00:00:00Z", "updated_at": "2026-12-03T00:00:00Z"}
            ],
            "kosts": [{"id": 5, "name": "Kost Melati"}],
            "users": [],
        }
    )
    client = TestClient(app)
    _override_user(db, 999)
    try:
        assert client.get("/api/v1/surveys").json()["data"] == []
        assert client.patch("/api/v1/surveys/7", json={"status": "DIBATALKAN"}).status_code == 404
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_auth_email_validation_rate_limit_and_reset_token(monkeypatch: pytest.MonkeyPatch) -> None:
    pwd_hash = bcrypt.hashpw(b"OldPass123!", bcrypt.gensalt()).decode("utf-8")
    db = _InMemoryDB(
        {
            "users": [
                {
                    "id": 55,
                    "email": "qa.reset@example.test",
                    "name": "QA Reset",
                    "role": "user",
                    "password_hash": pwd_hash,
                    "is_active": True,
                    "verification_status": "NONE",
                    "auth_provider": "email",
                }
            ]
        }
    )
    monkeypatch.setattr("app.config.Settings.require_database_auth", lambda _s: ("https://fake.local", "fake-anon"))
    monkeypatch.setitem(sys.modules, "supabase", SimpleNamespace(create_client=lambda _u, _k: db))

    client = TestClient(app)
    bad_signup = client.post("/api/v1/auth/signup", json={"email": "notanemail_no_at", "password": "Password123!"})
    assert bad_signup.status_code == 422

    bad_recover = client.post("/api/v1/auth/recover", json={"email": "invalid_email"})
    assert bad_recover.status_code == 422

    good_recover = client.post("/api/v1/auth/recover", json={"email": "qa.reset@example.test"})
    assert good_recover.status_code == 200
    assert "token" not in good_recover.json()

    expired_token = auth_routes.create_password_reset_token(db.tables["users"][0], expires_minutes=-1)
    assert client.post("/api/v1/auth/reset-password", json={"token": expired_token, "password": "NewPass123!"}).status_code == 400

    valid_token = auth_routes.create_password_reset_token(db.tables["users"][0], expires_minutes=15)
    ok_reset = client.post("/api/v1/auth/reset-password", json={"token": valid_token, "password": "NewPass123!"})
    assert ok_reset.status_code == 200

    # Single-use: replaying the same token after password changed must fail
    replay = client.post("/api/v1/auth/reset-password", json={"token": valid_token, "password": "OtherPass123!"})
    assert replay.status_code == 400

    # New password works for login; excess rapid logins hit 429
    assert client.post("/api/v1/auth/login", json={"email": "qa.reset@example.test", "password": "NewPass123!"}).status_code == 200
    statuses = [
        client.post("/api/v1/auth/login", json={"email": "qa.reset@example.test", "password": "wrong"}).status_code
        for _ in range(11)
    ]
    assert 429 in statuses


def test_media_upload_requires_auth_and_keeps_android_upload_working(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(upload_routes, "MEDIA_DIRS", [tmp_path])
    png_bytes = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc`\x00\x00"
        b"\x00\x02\x00\x01\xe2!\xbc3\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    client = TestClient(app)

    unauth = client.post("/api/v1/media/upload", files={"file": ("test.png", png_bytes, "image/png")})
    assert unauth.status_code == 401

    _override_user(_InMemoryDB({}), 101)
    try:
        authed = client.post("/api/v1/media/upload", files={"file": ("test.png", png_bytes, "image/png")})
        assert authed.status_code == 201
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    spoof = client.post("/api/v1/upload-image", files={"file": ("spoof.jpg", b"not-an-image", "image/jpeg")})
    assert spoof.status_code == 415

    android_ok = client.post("/api/v1/upload-image", files={"file": ("android.png", png_bytes, "image/png")})
    assert android_ok.status_code == 201
