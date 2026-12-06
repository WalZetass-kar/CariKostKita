"""Endpoint PATCH settings menolak warna brand yang tidak lolos WCAG.

Perlindungan ada di server supaya request dari luar Dashboard Admin
(tema klien, script, atau request langsung) tidak bisa memasang warna
yang membuat teks Landing Page tak terbaca.
"""

import pytest
from fastapi.testclient import TestClient

from app.auth import AuthenticatedContext
from main import app
from support import FakeSettingsStoreDatabase


@pytest.fixture
def super_admin_context():
    return AuthenticatedContext(
        access_token="test-superadmin-token",
        user={"id": "mock-admin-auth-id", "email": "admin@carikostkita.id"},
        database=FakeSettingsStoreDatabase(),
    )


def _client(context):
    from app.admin_auth import get_admin_context, get_admin_management_context

    app.dependency_overrides[get_admin_context] = lambda: context
    app.dependency_overrides[get_admin_management_context] = lambda: context
    return TestClient(app)


def test_patch_menolak_warna_brand_kontras_rendah(super_admin_context):
    client = _client(super_admin_context)
    try:
        res = client.patch(
            "/api/v1/admin/settings", json={"brandColor": "#FFFF00"}
        )
        assert res.status_code == 422, res.text[:300]
        body = res.json()
        assert body["code"] == "BRAND_COLOR_CONTRAST_FAILED"
        assert "4.5:1" in body["detail"]
        # Warna tidak boleh tersimpan.
        stored = client.get("/api/v1/admin/settings").json()["data"]
        assert stored.get("brand_color", "#6D0808") != "#FFFF00"
    finally:
        from app import admin_settings

        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_menolak_format_warna_salah(super_admin_context):
    client = _client(super_admin_context)
    try:
        res = client.patch(
            "/api/v1/admin/settings", json={"brandColor": "bukan-warna"}
        )
        assert res.status_code == 422, res.text[:300]
        assert res.json()["code"] == "INVALID_BRAND_COLOR"
    finally:
        from app import admin_settings

        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_menerima_warna_brand_aman(super_admin_context):
    client = _client(super_admin_context)
    try:
        res = client.patch(
            "/api/v1/admin/settings", json={"brandColor": "#1F3A5F"}
        )
        assert res.status_code == 200, res.text[:300]
        assert res.json()["data"]["brand_color"] == "#1F3A5F"
    finally:
        from app import admin_settings

        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_tanpa_perubahan_warna_tetap_berjalan(super_admin_context):
    """Field lain tetap bisa disimpan walau warna brand tidak ikut dikirim."""
    client = _client(super_admin_context)
    try:
        res = client.patch("/api/v1/admin/settings", json={"targetCity": "Pekanbaru"})
        assert res.status_code == 200, res.text[:300]
        assert res.json()["data"]["target_city"] == "Pekanbaru"
    finally:
        from app import admin_settings

        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()
