"""Realtime revision/version tests for landing settings synchronization.

Verifies:
- Public settings payload carries a monotonic `revision` + `updated_at`.
- PATCH bumps the revision only after committing, returns changed keys,
  persistence status, and a realtime event descriptor (no secrets).
- The lightweight version endpoint works for disconnected-client fallback
  checks and all public responses forbid caching.
"""

from fastapi.testclient import TestClient

from main import app
from app import admin_settings
from app.admin_auth import get_admin_context, get_admin_management_context
from app.auth import AuthenticatedContext
from support import (
    BrokenSettingsStoreDatabase,
    FakeSettingsStoreDatabase,
    PayloadTooLargeSettingsStoreDatabase,
)


def _super_admin_context():
    return AuthenticatedContext(
        access_token="test-superadmin-token",
        user={"id": "mock-admin-auth-id", "email": "admin@carikostkita.id"},
        database=BrokenSettingsStoreDatabase(),
    )


def _client():
    ctx = _super_admin_context()
    app.dependency_overrides[get_admin_context] = lambda: ctx
    app.dependency_overrides[get_admin_management_context] = lambda: ctx
    return TestClient(app)


def _client_with_rpc_database(database):
    ctx = AuthenticatedContext(
        access_token="test-superadmin-token",
        user={"id": "mock-admin-auth-id", "email": "admin@carikostkita.id"},
        database=database,
    )
    app.dependency_overrides[get_admin_context] = lambda: ctx
    app.dependency_overrides[get_admin_management_context] = lambda: ctx
    return TestClient(app)


def test_version_endpoint_starts_at_zero_and_forbids_cache():
    admin_settings._in_memory_settings.clear()
    try:
        client = _client()
        res = client.get("/api/v1/public/settings/version")
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        assert body["data"]["revision"] == 0
        assert "no-store" in res.headers.get("cache-control", "")
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_bumps_revision_and_returns_realtime_event():
    admin_settings._in_memory_settings.clear()
    try:
        client = _client_with_rpc_database(FakeSettingsStoreDatabase())

        first = client.patch("/api/v1/admin/settings", json={"appName": "CariKostKita Pro"})
        assert first.status_code == 200
        first_body = first.json()
        assert first_body["success"] is True
        # The revision is minted by the durable store, never by this instance.
        assert first_body["revision"] == 101
        assert first_body["data"]["revision"] == 101
        assert first_body["data"]["appName"] == "CariKostKita Pro"
        assert "app_name" in first_body["changed_keys"]
        assert first_body["persistence"]["rpc"] is True
        assert first_body["persistence"]["durable"] is True
        assert first_body["persistence"]["revision_durable"] is True
        assert first_body["realtime"]["channel"] == "landing-settings"
        assert first_body["realtime"]["event"] == "settings_updated"
        assert first_body["realtime"]["payload"]["revision"] == 101
        # Realtime payload must not leak content or secrets.
        assert set(first_body["realtime"]["payload"].keys()) == {
            "revision",
            "updated_at",
            "changed_keys",
        }

        second = client.patch(
            "/api/v1/admin/settings",
            json={"bannerActive": True, "bannerText": "Promo Baru", "popupActive": False},
        )
        assert second.status_code == 200
        assert second.json()["revision"] == 102
        assert second.json()["data"]["bannerActive"] is True

        # Public readers observe the committed revision immediately.
        public = client.get("/api/v1/public/settings")
        assert public.status_code == 200
        assert public.json()["data"]["revision"] == 102
        assert public.json()["data"]["bannerText"] == "Promo Baru"
        assert "no-store" in public.headers.get("cache-control", "")

        version = client.get("/api/v1/public/settings/version")
        assert version.json()["data"]["revision"] == 102
        assert version.json()["data"]["updated_at"]
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_fails_loudly_when_the_durable_store_is_unavailable():
    """A non-durable save must never be reported as a success.

    The removed `users.bio` fallback used to mask this: it wrote to the bio
    column of *every* developer row and still lost the edit on the next cold
    start. The store is the only write path now, and its absence is an error.
    """
    admin_settings._in_memory_settings.clear()
    try:
        database = BrokenSettingsStoreDatabase()
        client = _client_with_rpc_database(database)

        response = client.patch("/api/v1/admin/settings", json={"appName": "Tidak Tersimpan"})

        assert response.status_code == 503
        body = response.json()
        assert body["code"] == "SETTINGS_PERSISTENCE_UNAVAILABLE"
        assert "stack" not in response.text.lower()
        # The removed fallback must never run: no direct table write at all.
        assert database.table_updates == []
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_rejects_oversized_base64_payload_with_actionable_413():
    """A bloated CMS document must not be misreported as a missing migration."""
    admin_settings._in_memory_settings.clear()
    try:
        database = FakeSettingsStoreDatabase()
        client = _client_with_rpc_database(database)
        huge_data_url = "data:image/png;base64," + ("A" * 600_000)

        response = client.patch(
            "/api/v1/admin/settings", json={"heroImageUrl": huge_data_url}
        )

        assert response.status_code == 413
        body = response.json()
        assert body["code"] == "SETTINGS_PAYLOAD_TOO_LARGE"
        assert "heroImageUrl" in body["keys"]
        assert "Base64" in body["detail"]
        # Preflight rejection: the database must never receive the huge value.
        assert database.writes == []
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_maps_database_payload_guard_to_413():
    admin_settings._in_memory_settings.clear()
    try:
        client = _client_with_rpc_database(PayloadTooLargeSettingsStoreDatabase())

        response = client.patch(
            "/api/v1/admin/settings", json={"tagline": "Tagline baru"}
        )

        assert response.status_code == 413
        body = response.json()
        assert body["code"] == "SETTINGS_PAYLOAD_TOO_LARGE"
        assert "melebihi batas penyimpanan" in body["detail"]
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_admin_read_fails_loudly_when_the_durable_store_is_unavailable():
    """The dashboard must not render built-in defaults as if the CMS were empty."""
    admin_settings._in_memory_settings.clear()
    try:
        client = _client_with_rpc_database(BrokenSettingsStoreDatabase())

        response = client.get("/api/v1/admin/settings")

        assert response.status_code == 503
        assert response.json()["code"] == "SETTINGS_STORE_UNAVAILABLE"
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_collection_crud_reflects_in_public_payload():
    """INSERT/UPDATE/DELETE + active toggling + reorder on list collections."""
    admin_settings._in_memory_settings.clear()
    try:
        client = _client_with_rpc_database(FakeSettingsStoreDatabase())
        seed = client.patch(
            "/api/v1/admin/settings",
            json={
                "faqItems": [
                    {"id": "faq-1", "question": "Q1?", "answer": "A1", "order": 1, "is_active": True},
                ]
            },
        )
        assert seed.status_code == 200
        rev_before = seed.json()["revision"]

        # UPDATE + INSERT + reorder in one save.
        updated = client.patch(
            "/api/v1/admin/settings",
            json={
                "faqItems": [
                    {"id": "faq-2", "question": "Q2?", "answer": "A2", "order": 1, "is_active": True},
                    {"id": "faq-1", "question": "Q1 edited?", "answer": "A1", "order": 2, "is_active": False},
                ]
            },
        )
        assert updated.json()["revision"] == rev_before + 1
        public = client.get("/api/v1/public/settings").json()["data"]
        assert public["faqItems"][0]["id"] == "faq-2"
        assert public["faqItems"][1]["question"] == "Q1 edited?"

        # DELETE (empty list is applied because [] is not None).
        deleted = client.patch("/api/v1/admin/settings", json={"faqItems": []})
        assert deleted.json()["revision"] == rev_before + 2
        public_after = client.get("/api/v1/public/settings").json()["data"]
        assert public_after["faqItems"] == []
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_realtime_config_endpoint_exposes_no_secrets():
    admin_settings._in_memory_settings.clear()
    try:
        client = _client()
        res = client.get("/api/v1/public/settings/realtime")
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["channel"] == "landing-settings"
        assert data["event"] == "settings_updated"
        assert set(data["tables"]) == {
            "platform_settings",
            "advertisements",
            "application_releases",
        }
        blob = res.text.lower()
        assert "service" not in blob and "secret" not in blob
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_patch_adopts_database_minted_revision():
    """After the persistence migration, the DB sequence owns the revision."""
    admin_settings._in_memory_settings.clear()
    try:
        client = _client_with_rpc_database(FakeSettingsStoreDatabase())
        first = client.patch("/api/v1/admin/settings", json={"appName": "DB Rev"})
        assert first.status_code == 200
        assert first.json()["revision"] == 101
        assert first.json()["persistence"]["rpc"] is True

        second = client.patch("/api/v1/admin/settings", json={"tagline": "Halo"})
        assert second.json()["revision"] == 102

        public = client.get("/api/v1/public/settings").json()["data"]
        assert public["revision"] == 102
        assert public["appName"] == "DB Rev"
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()


def test_cold_instance_converges_to_stored_revision():
    """A fresh instance loading the stored row adopts its revision."""
    admin_settings._in_memory_settings.clear()
    try:
        database = FakeSettingsStoreDatabase()
        client = _client_with_rpc_database(database)
        saved = client.patch("/api/v1/admin/settings", json={"appName": "Persisted"})
        assert saved.json()["revision"] == 101

        # Simulate a cold Vercel instance: empty memory, same database.
        # (Exercised through an authenticated context so no real network
        # is touched; the public HTTP path funnels into the same loader.)
        admin_settings._in_memory_settings.clear()
        ctx = AuthenticatedContext(
            access_token="test-token",
            user={"id": "mock-admin-auth-id"},
            database=database,
        )
        loaded = admin_settings.load_settings_from_database(ctx)
        formatted = admin_settings._format_settings_response(loaded)
        assert formatted["revision"] == 101
        assert formatted["appName"] == "Persisted"
        assert formatted["settings_source"] == "database"
    finally:
        admin_settings._in_memory_settings.clear()
        app.dependency_overrides.clear()
