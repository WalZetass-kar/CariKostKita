import pytest
from fastapi.testclient import TestClient

from main import app
from app.auth import AuthenticatedContext
from support import FakeSettingsStoreDatabase


@pytest.fixture
def super_admin_context():
    return AuthenticatedContext(
        access_token="test-superadmin-token",
        user={"id": "mock-admin-auth-id", "email": "admin@carikostkita.id"},
        database=FakeSettingsStoreDatabase(),
    )


def test_admin_settings_get_and_patch(super_admin_context):
    from app.admin_auth import get_admin_context, get_admin_management_context

    app.dependency_overrides[get_admin_context] = lambda: super_admin_context
    app.dependency_overrides[get_admin_management_context] = lambda: super_admin_context

    client = TestClient(app)

    try:
        # 1. Read the durable settings
        res = client.get("/api/v1/admin/settings")
        assert res.status_code == 200
        assert "data" in res.json()
        assert "whatsapp" in res.json()["data"]
        assert res.json()["data"]["settings_source"] == "database"

        # 2. Update settings (change WhatsApp and APK URL and landing content)
        new_payload = {
            "whatsapp": "6289988776655",
            "apkUrl": "https://releases.example.com/CariKostKita-v2.0.0.apk",
            "versionName": "v2.0.0",
            "releaseNotes": "Fitur baru rilis 2.0",
            "appName": "CariKostKita Pro",
            "targetCity": "Pekanbaru Kota",
            "apkSize": "8.5 MB",
            "minAndroid": "Android 9.0+",
            "heroBadge1": "Dekat Kampus Favorit",
            "heroBadge2": "Foto & Fasilitas Real",
            "bannerActive": True,
            "bannerText": "Promo Diskon Mahasiswa Baru!",
            "bannerLink": "#fitur",
            "heroImageUrl": "https://images.example.com/mockup-pro.png",
        }
        patch_res = client.patch("/api/v1/admin/settings", json=new_payload)
        assert patch_res.status_code == 200
        assert patch_res.json()["data"]["whatsapp"] == "6289988776655"
        assert patch_res.json()["data"]["apkUrl"] == "https://releases.example.com/CariKostKita-v2.0.0.apk"
        assert patch_res.json()["data"]["targetCity"] == "Pekanbaru Kota"
        assert patch_res.json()["data"]["apkSize"] == "8.5 MB"
        assert patch_res.json()["data"]["minAndroid"] == "Android 9.0+"
        assert patch_res.json()["data"]["heroBadge1"] == "Dekat Kampus Favorit"
        assert patch_res.json()["data"]["heroBadge2"] == "Foto & Fasilitas Real"
        assert patch_res.json()["data"]["bannerActive"] is True
        assert patch_res.json()["data"]["bannerText"] == "Promo Diskon Mahasiswa Baru!"
        assert patch_res.json()["data"]["heroImageUrl"] == "https://images.example.com/mockup-pro.png"

        # 3. Verify public endpoints reflect the updated settings immediately
        pub_settings = client.get("/settings")
        assert pub_settings.status_code == 200
        assert pub_settings.json()["data"]["contact_whatsapp"] == "6289988776655"

        pub_release = client.get("/latest-release")
        assert pub_release.status_code == 200
        assert pub_release.json()["data"]["apk_url"] == "https://releases.example.com/CariKostKita-v2.0.0.apk"

        # 4. Verify full public settings endpoint
        full_pub = client.get("/api/v1/public/settings")
        assert full_pub.status_code == 200
        assert full_pub.json()["data"]["appName"] == "CariKostKita Pro"
        assert full_pub.json()["data"]["versionName"] == "v2.0.0"
        assert full_pub.json()["data"]["apkUrl"] == "https://releases.example.com/CariKostKita-v2.0.0.apk"
        assert full_pub.json()["data"]["targetCity"] == "Pekanbaru Kota"
        assert full_pub.json()["data"]["apkSize"] == "8.5 MB"
        assert full_pub.json()["data"]["minAndroid"] == "Android 9.0+"
        assert full_pub.json()["data"]["heroBadge1"] == "Dekat Kampus Favorit"
        assert full_pub.json()["data"]["heroBadge2"] == "Foto & Fasilitas Real"
        assert full_pub.json()["data"]["bannerActive"] is True
        assert full_pub.json()["data"]["bannerText"] == "Promo Diskon Mahasiswa Baru!"
        assert full_pub.json()["data"]["bannerLink"] == "#fitur"
        assert full_pub.json()["data"]["heroImageUrl"] == "https://images.example.com/mockup-pro.png"
    finally:
        from app import admin_settings
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()
