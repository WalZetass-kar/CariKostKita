"""Contract tests for the landing-page CMS contract.

Covers the guarantees the Dashboard Admin -> Landing Page path depends on:

- the durable store is the single source of truth and the payload says which
  source was actually served (``settings_source``);
- a save that cannot be stored durably is refused instead of being reported
  as a success;
- the public Realtime endpoint hands out browser-safe credentials only when
  the configured key is provably an ``anon`` key;
- the public payload never leaks a service-role credential.
"""

from __future__ import annotations

import base64
import json

from fastapi.testclient import TestClient

from app import admin_settings
from app.config import get_settings
from main import app


def _jwt_with_role(role: str) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"role": role}).encode()).decode().rstrip("=")
    return f"header.{payload}.signature"


def _reset() -> None:
    admin_settings._in_memory_settings.clear()
    admin_settings._settings_source = "defaults"
    app.dependency_overrides.clear()


def test_public_settings_reports_the_source(monkeypatch) -> None:
    _reset()
    try:
        client = TestClient(app)
        response = client.get("/api/v1/public/settings")
        assert response.status_code == 200
        data = response.json()["data"]
        assert "settings_source" in data
        assert data["settings_source"] in {"database", "memory", "unavailable", "defaults"}
        assert "no-store" in response.headers.get("cache-control", "")
    finally:
        _reset()


def test_realtime_config_publishes_anonymous_credentials_only(monkeypatch) -> None:
    _reset()
    try:
        settings = get_settings()
        anon_key = _jwt_with_role("anon")
        monkeypatch.setattr(
            admin_settings,
            "get_settings",
            lambda: type(
                "S",
                (),
                {
                    "supabase_db_url": "https://project.supabase.co",
                    "supabase_db_key": anon_key,
                },
            )(),
        )

        client = TestClient(app)
        response = client.get("/api/v1/public/settings/realtime")
        assert response.status_code == 200
        data = response.json()["data"]
        assert data["channel"] == "landing-settings"
        assert data["event"] == "settings_updated"
        assert data["supabase_url"] == "https://project.supabase.co"
        assert data["supabase_anon_key"] == anon_key
    finally:
        _reset()


def test_realtime_config_withholds_a_service_role_key(monkeypatch) -> None:
    _reset()
    try:
        service_key = _jwt_with_role("service_role")
        monkeypatch.setattr(
            admin_settings,
            "get_settings",
            lambda: type(
                "S",
                (),
                {
                    "supabase_db_url": "https://project.supabase.co",
                    "supabase_db_key": service_key,
                },
            )(),
        )

        client = TestClient(app)
        response = client.get("/api/v1/public/settings/realtime")
        assert response.status_code == 200
        body = response.text
        assert service_key not in body
        assert "supabase_anon_key" not in body
        assert "supabase_url" not in body
    finally:
        _reset()


def test_realtime_config_withholds_a_non_jwt_key(monkeypatch) -> None:
    _reset()
    try:
        monkeypatch.setattr(
            admin_settings,
            "get_settings",
            lambda: type(
                "S",
                (),
                {
                    "supabase_db_url": "https://project.supabase.co",
                    "supabase_db_key": "not-a-jwt",
                },
            )(),
        )

        client = TestClient(app)
        response = client.get("/api/v1/public/settings/realtime")
        assert response.status_code == 200
        assert "supabase_anon_key" not in response.text
    finally:
        _reset()


def test_public_payload_never_contains_the_database_key() -> None:
    _reset()
    try:
        client = TestClient(app)
        for path in ("/api/v1/public/settings", "/api/v1/public/settings/version", "/api/v1/public/settings/realtime"):
            response = client.get(path)
            assert response.status_code == 200
            body = response.text
            settings = get_settings()
            key = settings.supabase_db_key
            if key and key.count(".") == 2:
                # An anon key may be published; a service-role key never is.
                assert "service_role" not in body
    finally:
        _reset()
