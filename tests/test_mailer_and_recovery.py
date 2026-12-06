"""Tests for transactional Resend mailer, recovery links, and public contact email delivery."""

from __future__ import annotations

import sys
from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

from app import auth_routes, mailer
from main import app


class _UsersTableQuery:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = rows
        self._target_email: str | None = None

    def select(self, *_args: Any, **_kwargs: Any) -> "_UsersTableQuery":
        return self

    def ilike(self, _col: str, val: str) -> "_UsersTableQuery":
        self._target_email = val.lower()
        return self

    def limit(self, _n: int) -> "_UsersTableQuery":
        return self

    def execute(self) -> SimpleNamespace:
        matched = [
            r for r in self._rows if self._target_email and str(r.get("email", "")).lower() == self._target_email
        ]
        return SimpleNamespace(data=matched)


class _DummyDb:
    def __init__(self, users: list[dict[str, Any]]) -> None:
        self._users = users

    def table(self, name: str) -> _UsersTableQuery:
        assert name == "users"
        return _UsersTableQuery(self._users)


def test_recover_dispatches_signed_reset_email_and_blocks_evil_redirect(monkeypatch) -> None:
    auth_routes.reset_rate_limits()
    sent_calls: list[dict[str, Any]] = []

    async def fake_send_reset(*, to_email: str, name: str, reset_url: str, expires_minutes: int = 15):
        sent_calls.append(
            {
                "to_email": to_email,
                "name": name,
                "reset_url": reset_url,
                "expires_minutes": expires_minutes,
            }
        )
        return {"id": "email_test_123"}

    db = _DummyDb(
        [
            {
                "id": 77,
                "email": "siti@carikostkita.my.id",
                "name": "Siti Mahasiswa",
                "password_hash": "hash_abc",
                "is_active": True,
            }
        ]
    )
    monkeypatch.setattr("app.config.Settings.require_database_auth", lambda _s: ("https://fake.local", "anon"))
    monkeypatch.setitem(sys.modules, "supabase", SimpleNamespace(create_client=lambda _u, _k: db))
    monkeypatch.setattr(auth_routes, "send_password_reset_email", fake_send_reset)

    client = TestClient(app)

    # 1. Untrusted external redirect must be rejected with 422
    evil = client.post(
        "/api/v1/auth/recover?redirect_to=https%3A%2F%2Fevil.example%2Fphish",
        json={"email": "siti@carikostkita.my.id"},
    )
    assert evil.status_code == 422
    assert sent_calls == []

    # 2. Known active user triggers signed password-reset email
    ok = client.post(
        "/api/v1/auth/recover?redirect_to=https%3A%2F%2Fcarikostkita.my.id%2Freset-password",
        json={"email": "siti@carikostkita.my.id"},
    )
    assert ok.status_code == 200
    assert "token" not in ok.json()
    assert len(sent_calls) == 1
    assert sent_calls[0]["to_email"] == "siti@carikostkita.my.id"
    assert sent_calls[0]["reset_url"].startswith("https://carikostkita.my.id/reset-password?token=")

    # 3. Unknown email returns same 200 response without sending mail
    missing = client.post("/api/v1/auth/recover", json={"email": "unknown@carikostkita.my.id"})
    assert missing.status_code == 200
    assert len(sent_calls) == 1


def test_mailer_escapes_html_and_posts_to_resend(monkeypatch) -> None:
    captured: list[dict[str, Any]] = []

    class _FakeResp:
        status_code = 200

        def json(self) -> dict[str, Any]:
            return {"id": "msg_001"}

    class _FakeAsyncClient:
        def __init__(self, **_kwargs: Any) -> None:
            pass

        async def __aenter__(self) -> "_FakeAsyncClient":
            return self

        async def __aexit__(self, *_args: Any) -> None:
            return None

        async def post(self, url: str, headers: dict[str, str], json: dict[str, Any]) -> _FakeResp:
            captured.append({"url": url, "headers": headers, "json": json})
            return _FakeResp()

    from app.config import Settings

    monkeypatch.setattr(
        mailer,
        "get_settings",
        lambda: Settings(
            resend_api_key="re_dummy_key",
            email_from="CariKostKita <noreply@carikostkita.my.id>",
            email_reply_to="support@carikostkita.my.id",
            public_site_url="https://carikostkita.my.id",
        ),
    )
    monkeypatch.setattr(mailer.httpx, "AsyncClient", _FakeAsyncClient)

    import asyncio

    result = asyncio.run(
        mailer.send_password_reset_email(
            to_email="user@example.com",
            name="<script>alert(1)</script>",
            reset_url="https://carikostkita.my.id/reset-password?token=abc",
        )
    )
    assert result == {"id": "msg_001"}
    assert len(captured) == 1
    body = captured[0]["json"]
    assert body["from"] == "CariKostKita <noreply@carikostkita.my.id>"
    assert body["reply_to"] == "support@carikostkita.my.id"
    assert body["to"] == ["user@example.com"]
    assert "<script>" not in body["html"]
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in body["html"]


def test_public_contact_submits_to_mailer(monkeypatch) -> None:
    from app import contacts

    auth_routes.reset_rate_limits()
    captured: list[dict[str, Any]] = []

    async def fake_contact(**kwargs: Any) -> dict[str, Any]:
        captured.append(kwargs)
        return {"id": "contact_01"}

    monkeypatch.setattr(contacts, "send_contact_support_email", fake_contact)
    res = TestClient(app).post(
        "/api/v1/public/contact",
        json={
            "name": "Budi Pemilik",
            "email": "budi@example.com",
            "topic": "Pendaftaran Pemilik Kost",
            "message": "Halo admin, saya ingin mendaftarkan 2 properti kost di Panam.",
        },
    )
    assert res.status_code == 200
    assert len(captured) == 1
    assert captured[0]["sender_email"] == "budi@example.com"
    assert captured[0]["topic"] == "Pendaftaran Pemilik Kost"


def test_login_queues_confirmation_email_when_resend_configured(monkeypatch) -> None:
    import bcrypt
    from app.config import Settings

    auth_routes.reset_rate_limits()
    pwd_hash = bcrypt.hashpw(b"Secret123!", bcrypt.gensalt()).decode("utf-8")
    db = _DummyDb(
        [
            {
                "id": 99,
                "email": "user@carikostkita.my.id",
                "name": "Pengguna Web",
                "role": "user",
                "password_hash": pwd_hash,
                "is_active": True,
                "verification_status": "NONE",
                "auth_provider": "email",
            }
        ]
    )
    sent_logins: list[dict[str, Any]] = []

    async def fake_login_mail(**kwargs: Any) -> dict[str, Any]:
        sent_logins.append(kwargs)
        return {"id": "login_mail_01"}

    monkeypatch.setattr(
        auth_routes,
        "get_settings",
        lambda: Settings(
            supabase_db_url="https://fake.local",
            supabase_db_key="anon",
            jwt_secret_key="test-secret-for-login-mailer",
            resend_api_key="re_active_key",
            email_reply_to="support@carikostkita.my.id",
        ),
    )
    monkeypatch.setitem(sys.modules, "supabase", SimpleNamespace(create_client=lambda _u, _k: db))
    monkeypatch.setattr(auth_routes, "send_login_notification_email", fake_login_mail)

    res = TestClient(app).post(
        "/api/v1/auth/login",
        headers={"User-Agent": "TestBrowser/1.0"},
        json={"email": "user@carikostkita.my.id", "password": "Secret123!"},
    )
    assert res.status_code == 200
    assert len(sent_logins) == 1
    assert sent_logins[0]["to_email"] == "user@carikostkita.my.id"
    assert sent_logins[0]["method"] == "Email & Kata Sandi"
    assert sent_logins[0]["user_agent"] == "TestBrowser/1.0"

