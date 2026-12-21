from fastapi.testclient import TestClient
import pytest
from pydantic import ValidationError

import app.kosts as kost_routes
import app.auth_routes as auth_routes
import app.admin_auth as admin_auth_routes
import app.admin_settings as admin_settings
import app.analytics as analytics_routes
import app.crash_reports as crash_report_routes
import app.admin_analytics as admin_analytics_routes
import app.admin_kosts as admin_kost_routes
import app.admin_users as admin_user_routes
import app.admin_overview as admin_overview_routes
import app.admin_ads as admin_ads_routes
import app.admin_reports as admin_report_routes
import app.admin_search as admin_search_routes
import app.activity_logs as activity_log_routes
import app.storage as storage_routes
import app.profiles as profile_routes
import app.reports as report_routes
import app.blocks as block_routes
import app.contacts as contact_routes
import app.user_reports as user_report_routes
import app.surveys as survey_routes
import app.reviews as review_routes
import app.owner_verifications as owner_verification_routes
import app.admin_owner_verifications as admin_owner_verification_routes
import app.owner_kosts as owner_kost_routes
import app.owner_stats as owner_stats_routes
import app.unread_messages as unread_message_routes
import app.favorites as favorite_routes
from app.auth import AuthenticatedContext, get_authenticated_context
import main as main_module
from main import app


def test_health_is_public_and_safe() -> None:
    response = TestClient(app).get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "carikostkita-api"}


def test_ready_endpoint_distinguishes_db_status(monkeypatch: pytest.MonkeyPatch) -> None:
    client = TestClient(app)

    class DummyTable:
        def select(self, *args, **kwargs):
            return self
        def limit(self, *args, **kwargs):
            return self
        def execute(self):
            return {"data": []}

    class DummyClient:
        def table(self, name):
            return DummyTable()

    # Success case
    monkeypatch.setattr("app.supabase_client.get_database_client", lambda: DummyClient())
    response = client.get("/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ready", "database": "connected"}

    # Failure case
    def fail_client():
        raise RuntimeError("DB unreachable")

    monkeypatch.setattr("app.supabase_client.get_database_client", fail_client)
    fail_res = client.get("/ready")
    assert fail_res.status_code == 503
    assert fail_res.json()["detail"]["status"] == "unavailable"


def test_landing_page_public_configuration_contract() -> None:
    client = TestClient(app)

    settings = client.get("/settings")
    release = client.get("/latest-release")

    assert settings.status_code == 200
    assert settings.json()["success"] is True
    assert set(settings.json()["data"]) == {"contact_whatsapp"}
    assert settings.json()["data"]["contact_whatsapp"].startswith("62")
    assert release.status_code == 200
    assert release.json()["success"] is True
    assert set(release.json()["data"]) == {"apk_url"}
    assert release.json()["data"]["apk_url"].startswith("https://")
    assert settings.headers["access-control-allow-origin"] == "*"
    assert release.headers["access-control-allow-origin"] == "*"


def test_landing_public_configuration_uses_server_settings_without_leaking_other_fields(monkeypatch) -> None:
    class PublicSettings:
        public_contact_whatsapp = "6281234567890"
        public_apk_url = "https://downloads.example.test/app.apk"
        supabase_db_url = "https://private-project.example.test"
        supabase_db_key = "must-not-be-returned"

    monkeypatch.setattr(main_module, "get_settings", lambda: PublicSettings())
    # Pembacaan isi landing diambil dari modul settings, jadi mock dipasang di kedua modul agar keduanya memakai konfigurasi yang sama.
    # kedua modul agar keduanya memakai konfigurasi yang sama.
    monkeypatch.setattr(admin_settings, "get_settings", lambda: PublicSettings())
    client = TestClient(app)

    settings = client.get("/settings")
    release = client.get("/latest-release")

    assert settings.json() == {
        "success": True,
        "data": {"contact_whatsapp": "6281234567890"},
    }
    assert release.json() == {
        "success": True,
        "data": {"apk_url": "https://downloads.example.test/app.apk"},
    }
    assert "must-not-be-returned" not in settings.text + release.text


def test_public_config_preflight_does_not_apply_to_authenticated_api() -> None:
    client = TestClient(app)

    allowed = client.options(
        "/settings", headers={"Origin": "https://example.test", "Access-Control-Request-Method": "GET"}
    )
    not_allowed = client.options(
        "/api/v1/me", headers={"Origin": "https://example.test", "Access-Control-Request-Method": "GET"}
    )

    assert allowed.status_code == 204
    assert allowed.headers["access-control-allow-origin"] == "*"
    assert "access-control-allow-origin" not in not_allowed.headers


def test_public_kost_catalog_filters_and_bounds_results(monkeypatch) -> None:
    class Query:
        def __init__(self):
            self.calls = []

        def __getattr__(self, method):
            def record(*args, **kwargs):
                self.calls.append((method, args, kwargs))
                return self
            return record

        def execute(self):
            return type("Result", (), {"data": [{"id": "one"}, {"id": "two"}]})()

    query = Query()
    class Client:
        def table(self, name):
            assert name == "kosts"
            return query

    monkeypatch.setattr(kost_routes, "get_database_client", lambda: Client())
    response = TestClient(app).get("/api/v1/kost?q=Melati&kota=Pekanbaru&page_size=1")

    assert response.status_code == 200
    assert response.json() == {
        "data": [{"id": "one"}],
        "pagination": {"page": 1, "page_size": 1, "has_more": True},
    }
    assert ("eq", ("verification_status", "APPROVED"), {}) in query.calls
    assert ("neq", ("status", "TIDAK_AKTIF"), {}) in query.calls
    assert ("range", (0, 1), {}) in query.calls


def test_public_kost_detail_does_not_expose_unapproved_listing(monkeypatch) -> None:
    class Query:
        def __getattr__(self, _method):
            return lambda *_args, **_kwargs: self

        def execute(self):
            return type("Result", (), {"data": []})()

    class Client:
        def table(self, _name):
            return Query()

    monkeypatch.setattr(kost_routes, "get_database_client", lambda: Client())
    response = TestClient(app).get("/api/v1/kost/pending-id")

    assert response.status_code == 404
    assert response.json()["detail"] == "Kost not found."


def test_public_kost_database_failure_is_sanitized(monkeypatch) -> None:
    class Query:
        def __getattr__(self, _method):
            return lambda *_args, **_kwargs: self

        def execute(self):
            raise RuntimeError("private database connection details")

    class Client:
        def table(self, _name):
            return Query()

    monkeypatch.setattr(kost_routes, "get_database_client", lambda: Client())
    response = TestClient(app).get("/api/v1/kost")

    assert response.status_code == 503
    assert response.json() == {
        "detail": "Kost data is temporarily unavailable.",
        "code": "DATA_UNAVAILABLE",
    }
    assert "private database connection details" not in response.text


def test_favorites_are_always_scoped_to_verified_user() -> None:
    calls = []

    class Query:
        def __init__(self, table):
            self.table = table
            self.inserted = None

        def __getattr__(self, method):
            def record(*args, **kwargs):
                calls.append((self.table, method, args, kwargs))
                if method == "insert":
                    self.inserted = args[0]
                return self
            return record

        def execute(self):
            rows = [{"id": "fav-1", "user_id": "verified-user", "kost_id": "kost-1"}]
            return type("Result", (), {"data": rows})()

    class Database:
        def table(self, name):
            return Query(name)

    context = AuthenticatedContext(
        user={"id": "verified-user", "email": "person@example.test", "email_confirmed_at": None},
        database=Database(), app_user_id=101,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/favorites")
        detail_response = TestClient(app).get("/api/v1/favorites/kost-1")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert detail_response.status_code == 200
    assert response.json()["data"][0]["user_id"] == "verified-user"
    assert ("favorites", "eq", ("user_id", 101), {}) in calls
    assert ("favorites", "eq", ("kost_id", "kost-1"), {}) in calls


def test_adding_favorite_uses_verified_user_not_request_body() -> None:
    inserted = []

    class Query:
        def __init__(self, table):
            self.table = table
            self.payload = None
            self.filters = {}
        def __getattr__(self, method):
            def apply(*args, **_kwargs):
                if method == "insert": self.payload = args[0]
                if method == "eq": self.filters[args[0]] = args[1]
                return self
            return apply
        def execute(self):
            if self.table == "kosts":
                return type("Result", (), {"data": [{"id": "kost-1"}]})()
            if self.payload is not None:
                inserted.append(self.payload)
                return type("Result", (), {"data": [{
                    **self.payload, "id": "fav-1", "created_at": "now",
                }]})()
            if self.filters.get("kost_id"):
                return type("Result", (), {"data": []})()
            return type("Result", (), {"data": []})()

    context = AuthenticatedContext(
        user={"id": "verified-user"},
        database=type("Database", (), {"table": lambda _self, table: Query(table)})(),
        app_user_id=101,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).post(
            "/api/v1/favorites/kost-1", json={"user_id": "attacker"}
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 201
    assert inserted == [{"user_id": 101, "kost_id": "kost-1"}]


def test_favorite_availability_is_user_scoped_and_requires_approved_available_kost() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table
        def select(self, columns):
            calls.append((self.table, "select", columns))
            return self
        def eq(self, column, value):
            calls.append((self.table, "eq", column, value))
            return self
        def in_(self, column, values):
            calls.append((self.table, "in", column, values))
            return self
        def execute(self):
            if self.table == "favorites":
                return type("Result", (), {"data": [
                    {"kost_id": 301}, {"kost_id": 302}, {"kost_id": 303},
                ]})()
            return type("Result", (), {"data": [
                {"id": 301, "name": "Kost A", "status": "TERSEDIA", "verification_status": "APPROVED"},
                {"id": 302, "name": "Kost B", "status": "PENUH", "verification_status": "APPROVED"},
                {"id": 303, "name": "Kost C", "status": "TERSEDIA", "verification_status": "PENDING"},
            ]})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, table: Query(table)})(),
        app_user_id=101,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/favorites/availability")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json() == {"data": [
        {"kost_id": 301, "name": "Kost A", "is_available": True},
        {"kost_id": 302, "name": "Kost B", "is_available": False},
        {"kost_id": 303, "name": "Kost C", "is_available": False},
    ]}
    assert ("favorites", "eq", "user_id", 101) in calls
    assert ("kosts", "in", "id", [301, 302, 303]) in calls
    assert TestClient(app).get("/api/v1/favorites/availability").status_code == 401


def test_auth_login_uses_explicit_fastapi_route(monkeypatch) -> None:
    calls = []

    async def provider_request(method, path, **kwargs):
        calls.append((method, path, kwargs))
        from fastapi.responses import JSONResponse
        return JSONResponse({"access_token": "test-token", "refresh_token": "test-refresh"})

    monkeypatch.setattr(auth_routes, "_provider_request", provider_request)
    response = TestClient(app).post(
        "/api/v1/auth/login", json={"email": "user@example.test", "password": "password123"}
    )

    assert response.status_code == 200
    assert response.json()["access_token"] == "test-token"
    assert calls[0][0:2] == ("POST", "token")
    assert calls[0][2]["params"] == {"grant_type": "password"}


def test_signup_never_forwards_client_role_metadata(monkeypatch) -> None:
    calls = []

    async def provider_request(method, path, **kwargs):
        calls.append(kwargs["body"])
        from fastapi.responses import JSONResponse
        return JSONResponse({"user": {"id": "new-user"}})

    monkeypatch.setattr(auth_routes, "_provider_request", provider_request)
    response = TestClient(app).post(
        "/api/v1/auth/signup",
        json={
            "email": "user@example.test",
            "password": "password123",
            "data": {"nama": "Pengguna", "role": "admin", "is_active": "true"},
        },
    )

    assert response.status_code == 200
    assert calls[0]["data"] == {"nama": "Pengguna"}


def test_recovery_redirect_is_allowlisted(monkeypatch) -> None:
    async def provider_request(*_args, **_kwargs):
        raise AssertionError("untrusted redirect must not reach the provider")

    monkeypatch.setattr(auth_routes, "_provider_request", provider_request)
    response = TestClient(app).post(
        "/api/v1/auth/recover?redirect_to=https%3A%2F%2Fevil.example",
        json={"email": "user@example.test"},
    )

    assert response.status_code == 422


def test_google_authorization_redirect_uses_mobile_google_portal(monkeypatch) -> None:
    from app.config import Settings

    monkeypatch.setattr(
        auth_routes,
        "get_settings",
        lambda: Settings(
            public_site_url="https://carikostkita.my.id",
            supabase_db_url="https://example.supabase.co",
            supabase_db_key="anon-test-key",
        ),
    )
    response = TestClient(app).get("/api/v1/auth/authorize", follow_redirects=False)

    assert response.status_code == 307
    assert response.headers["location"].startswith("https://carikostkita.my.id/auth/mobile-google?")
    assert "redirect_to=carikostkita%3A%2F%2Flogin-callback" in response.headers["location"]


def test_google_authorization_rejects_untrusted_redirect() -> None:
    response = TestClient(app).get(
        "/api/v1/auth/authorize?redirect_to=https%3A%2F%2Fevil.example",
        follow_redirects=False,
    )
    assert response.status_code == 422


def test_admin_role_mapping_uses_only_trusted_database_role() -> None:
    class Query:
        def select(self, *_args):
            return self

        def eq(self, *_args):
            return self

        def limit(self, *_args):
            return self

        def execute(self):
            return type("Result", (), {"data": [{
                "id": "admin-1", "email": "admin@example.test", "name": "Admin",
                "role": "developer", "is_active": True,
            }]})()

    context = AuthenticatedContext(
        user={"id": "admin-1", "email": "admin@example.test"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(), app_user_id=1,
    )

    assert admin_auth_routes._admin_profile(context)["role"] == "super_admin"


def test_admin_marketing_role_is_rejected_and_session_revoked(monkeypatch) -> None:
    calls = []
    class Query:
        def select(self, *_args): return self
        def eq(self, *_args): return self
        def limit(self, *_args): return self
        def execute(self):
            return type("Result", (), {"data": [{
                "id": "marketing-1", "email": "m@example.test", "name": "M",
                "role": "marketing", "is_active": True,
            }]})()
    context = AuthenticatedContext(
        user={"id": "marketing-1", "email": "m@example.test"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(), app_user_id=1,
        access_token="test-session",
    )

    async def provider_request(method, path, **kwargs):
        calls.append((method, path, kwargs.get("access_token")))
        from fastapi.responses import JSONResponse
        return JSONResponse({"access_token": "test-session", "refresh_token": "refresh"})

    monkeypatch.setattr(admin_auth_routes, "_provider_request", provider_request)
    monkeypatch.setattr(admin_auth_routes, "verify_access_token", lambda _token: context)
    response = TestClient(app).post(
        "/api/v1/admin/auth/login",
        json={"email": "m@example.test", "password": "password123"},
    )

    assert response.status_code == 403
    assert response.json()["code"] == "ADMIN_FORBIDDEN"
    assert calls[-1] == ("POST", "logout", "test-session")


def test_admin_password_change_verifies_current_password_updates_supabase_and_revokes_temp_session(monkeypatch) -> None:
    from fastapi.responses import JSONResponse, Response

    context = AuthenticatedContext(
        user={"id": "admin-1", "email": "admin@example.test"},
        database=object(), app_user_id=1, access_token="original-admin-token",
    )
    app.dependency_overrides[admin_auth_routes.get_admin_context] = lambda: context
    calls = []

    async def provider_request(method, path, **kwargs):
        calls.append((method, path, kwargs))
        if path == "token":
            return JSONResponse({"access_token": "temporary-verification-token"})
        if method == "PUT":
            return Response(status_code=204)
        return Response(status_code=204)

    monkeypatch.setattr(admin_auth_routes, "_provider_request", provider_request)
    response = TestClient(app).post(
        "/api/v1/admin/auth/password",
        headers={"Authorization": "Bearer original-admin-token"},
        json={"currentPassword": "old-password", "newPassword": "new-password-123", "confirmPassword": "new-password-123"},
    )
    app.dependency_overrides.pop(admin_auth_routes.get_admin_context, None)

    assert response.status_code == 204
    assert calls[0][0:2] == ("POST", "token")
    assert calls[0][2]["body"] == {"email": "admin@example.test", "password": "old-password"}
    assert calls[1][0:2] == ("PUT", "user")
    assert calls[1][2]["access_token"] == "original-admin-token"
    assert calls[1][2]["body"] == {"password": "new-password-123"}
    assert calls[2][0:2] == ("POST", "logout")
    assert calls[2][2]["params"] == {"scope": "local"}
    assert calls[2][2]["access_token"] == "temporary-verification-token"


def test_admin_password_change_rejects_bad_current_password_without_update(monkeypatch) -> None:
    from fastapi.responses import JSONResponse

    context = AuthenticatedContext(
        user={"id": "admin-1", "email": "admin@example.test"},
        database=object(), app_user_id=1, access_token="original-admin-token",
    )
    app.dependency_overrides[admin_auth_routes.get_admin_context] = lambda: context
    calls = []

    async def provider_request(method, path, **kwargs):
        calls.append((method, path))
        return JSONResponse(status_code=400, content={"code": "AUTH_REJECTED"})

    monkeypatch.setattr(admin_auth_routes, "_provider_request", provider_request)
    response = TestClient(app).post(
        "/api/v1/admin/auth/password",
        headers={"Authorization": "Bearer original-admin-token"},
        json={"currentPassword": "wrong", "newPassword": "new-password-123", "confirmPassword": "new-password-123"},
    )
    app.dependency_overrides.pop(admin_auth_routes.get_admin_context, None)

    assert response.status_code == 400
    assert response.json()["code"] == "CURRENT_PASSWORD_INVALID"
    assert calls == [("POST", "token")]


def test_logout_scopes_are_local_and_admin_can_revoke_other_sessions(monkeypatch) -> None:
    import asyncio
    from fastapi.responses import Response

    context = AuthenticatedContext(
        user={"id": "admin-1", "email": "admin@example.test"},
        database=object(), app_user_id=1, access_token="verified-token",
    )
    calls = []

    async def provider_request(method, path, **kwargs):
        calls.append((method, path, kwargs.get("params"), kwargs.get("access_token")))
        return Response(status_code=204)

    monkeypatch.setattr(auth_routes, "_provider_request", provider_request)
    monkeypatch.setattr(admin_auth_routes, "_provider_request", provider_request)
    asyncio.run(auth_routes.logout(context))
    asyncio.run(admin_auth_routes.admin_logout(context))
    asyncio.run(admin_auth_routes.revoke_other_admin_sessions(context))

    assert calls == [
        ("POST", "logout", {"scope": "local"}, "verified-token"),
        ("POST", "logout", {"scope": "local"}, "verified-token"),
        ("POST", "logout", {"scope": "others"}, "verified-token"),
    ]


def test_product_analytics_derives_authenticated_user_and_rejects_client_identity(monkeypatch) -> None:
    inserts = []

    class Query:
        def insert(self, payload):
            inserts.append(payload)
            return self
        def execute(self):
            return type("Result", (), {"data": []})()

    class Database:
        def table(self, name):
            assert name == "app_events"
            return Query()

    context = AuthenticatedContext(
        user={"id": "verified-auth-uuid"}, database=Database(), access_token="verified-token",
        app_user_id=37,
    )
    result = analytics_routes.record_product_event(
        analytics_routes.ProductEvent(event="view_detail", kost_id="kost-123"), context
    )

    assert result == {"accepted": True}
    assert inserts == [{"event": "view_detail", "kost_id": "kost-123", "user_id": 37}]
    with pytest.raises(ValidationError):
        analytics_routes.ProductEvent.model_validate({
            "event": "view_detail", "user_id": "another-user", "kost_id": "kost-123",
        })


def test_product_analytics_fails_closed_when_identity_bridge_is_missing() -> None:
    from fastapi import HTTPException

    inserts = []

    class Rpc:
        def execute(self): return type("Result", (), {"data": None})()

    class Database:
        def rpc(self, name):
            assert name == "current_app_user_id"
            return Rpc()
        def table(self, _name):
            return type("Query", (), {"insert": lambda _self, payload: inserts.append(payload)})()

    context = AuthenticatedContext(
        user={"id": "verified-auth-uuid"}, database=Database(), app_user_id=None
    )
    with pytest.raises(HTTPException) as error:
        analytics_routes.record_product_event(
            analytics_routes.ProductEvent(event="view_detail"), context
        )

    assert error.value.status_code == 409
    assert error.value.detail["code"] == "IDENTITY_LINK_REQUIRED"
    assert inserts == []


def test_product_analytics_allows_guest_without_user_id(monkeypatch) -> None:
    inserts = []

    class Query:
        def insert(self, payload):
            inserts.append(payload)
            return self
        def execute(self):
            return type("Result", (), {"data": []})()

    monkeypatch.setattr(
        analytics_routes, "get_database_client",
        lambda: type("Database", (), {"table": lambda _self, _name: Query()})(),
    )
    response = TestClient(app).post("/api/v1/analytics/events", json={"event": "search"})
    assert response.status_code == 202
    assert response.json() == {"accepted": True}
    assert inserts == [{"event": "search"}]


def test_product_analytics_does_not_downgrade_invalid_bearer_to_guest(monkeypatch) -> None:
    from fastapi import HTTPException

    def reject_token(_token):
        raise HTTPException(status_code=401, detail="Invalid or expired access token.")

    monkeypatch.setattr(analytics_routes, "verify_access_token", reject_token)
    response = TestClient(app).post(
        "/api/v1/analytics/events",
        headers={"Authorization": "Bearer invalid-token"},
        json={"event": "search"},
    )
    assert response.status_code == 401


def test_admin_crash_analytics_returns_only_rls_scoped_count() -> None:
    calls = []

    class Query:
        def select(self, columns, **kwargs):
            calls.append(("select", columns, kwargs))
            return self
        def gte(self, column, value):
            calls.append(("gte", column, value))
            return self
        def execute(self):
            return type("Result", (), {"count": 4})()

    context = AuthenticatedContext(
        user={"id": "admin-auth"},
        database=type("Database", (), {"table": lambda _self, name: Query() if name == "crash_reports" else None})(),
        app_user_id=900,
    )
    result = admin_analytics_routes.read_recent_crash_count(days=7, context=context)

    assert result["data"] == {"count": 4, "days": 7}
    assert result["scope"] == "visible_to_authorized_admin_under_rls"
    assert calls[0] == ("select", "id", {"count": "exact", "head": True})
    assert calls[1][0:2] == ("gte", "created_at")
    assert TestClient(app).get("/api/v1/admin/analytics/crashes").status_code == 401


def test_crash_report_ingestion_derives_actor_and_maps_runtime_schema() -> None:
    inserted = []

    class Query:
        def insert(self, payload):
            inserted.append(payload)
            return self
        def execute(self):
            return type("Result", (), {"data": []})()

    class Database:
        def table(self, name):
            assert name == "crash_reports"
            return Query()

    context = AuthenticatedContext(
        user={"id": "auth-uuid-not-domain-id"},
        database=Database(), app_user_id=321, access_token="verified-token",
    )
    app.dependency_overrides[crash_report_routes.get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).post(
            "/api/v1/me/crash-reports",
            json={
                "app_version": "1.2.3 (42)",
                "platform": "android",
                "error_message": "IllegalStateException",
                "stack_trace": "stacktrace sample",
                "device_info": {"manufacturer": "Example", "model": "Device"},
            },
        )
    finally:
        app.dependency_overrides.pop(crash_report_routes.get_authenticated_context, None)

    assert response.status_code == 202
    assert response.json() == {"success": True}
    assert inserted == [{
        "user_id": 321,
        "app_version": "1.2.3 (42)",
        "platform": "android",
        "error_message": "IllegalStateException",
        "stack_trace": "stacktrace sample",
        "device_info": {"manufacturer": "Example", "model": "Device"},
    }]


def test_crash_report_ingestion_rejects_client_identity_and_requires_bearer() -> None:
    app.dependency_overrides[crash_report_routes.get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": "auth-user"}, database=object(), app_user_id=321,
    )
    try:
        spoofed = TestClient(app).post(
            "/api/v1/me/crash-reports",
            json={
                "app_version": "1.2.3",
                "platform": "android",
                "error_message": "error",
                "stack_trace": "trace",
                "user_id": 999,
            },
        )
    finally:
        app.dependency_overrides.pop(crash_report_routes.get_authenticated_context, None)

    assert spoofed.status_code == 422

    app.dependency_overrides[crash_report_routes.get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": "auth-user"}, database=object(), app_user_id=321,
    )
    try:
        bad_device_info = TestClient(app).post(
            "/api/v1/me/crash-reports",
            json={
                "app_version": "1.2.3",
                "platform": "android",
                "error_message": "error",
                "stack_trace": "trace",
                "device_info": {"serial_number": "must-not-be-accepted"},
            },
        )
    finally:
        app.dependency_overrides.pop(crash_report_routes.get_authenticated_context, None)
    assert bad_device_info.status_code == 422

    assert TestClient(app).post(
        "/api/v1/me/crash-reports",
        json={
            "app_version": "1.2.3",
            "platform": "android",
            "error_message": "error",
            "stack_trace": "trace",
        },
    ).status_code == 401


def test_admin_funnel_uses_allowlisted_events_and_rls_scoped_counts() -> None:
    calls = []
    counts = {"search": 10, "view_detail": 8, "chat_start": 5, "survey_request": 3, "favorite_add": 4}
    class Query:
        def __init__(self): self.event = None
        def select(self, columns, **kwargs):
            calls.append(("select", columns, kwargs))
            return self
        def eq(self, column, value):
            assert column == "event"
            self.event = value
            return self
        def gte(self, column, value):
            calls.append(("gte", column, value))
            return self
        def execute(self):
            return type("Result", (), {"count": counts[self.event]})()

    context = AuthenticatedContext(
        user={"id": "admin-auth"},
        database=type("Database", (), {"table": lambda _self, name: Query() if name == "app_events" else None})(),
        app_user_id=900,
    )
    result = admin_analytics_routes.read_admin_funnel(days=30, context=context)

    assert result["data"] == [
        {"event": event, "total": counts[event]}
        for event in admin_analytics_routes.FUNNEL_EVENTS
    ]
    assert result["scope"] == "visible_to_authorized_admin_under_rls"
    assert len(calls) == 10
    assert all(call[0] == "select" and call[1] == "id" and call[2] == {"count": "exact", "head": True} for call in calls[::2])
    assert TestClient(app).get("/api/v1/admin/analytics/funnel").status_code == 401


def test_admin_analytics_rejects_moderator_role_before_reading_metrics() -> None:
    calls = []

    class Query:
        def select(self, columns): calls.append(("select", columns)); return self
        def eq(self, column, value): calls.append(("eq", column, value)); return self
        def limit(self, value): calls.append(("limit", value)); return self
        def execute(self):
            return type("Result", (), {"data": [{
                "id": 55, "email": "moderator@example.test", "name": "Moderator",
                "role": "moderator", "is_active": True,
            }]})()

    class Database:
        def table(self, name):
            calls.append(("table", name))
            return Query()

    context = AuthenticatedContext(
        user={"id": "auth-moderator"},
        database=Database(),
        app_user_id=55,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/analytics/funnel")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 403
    assert response.json()["detail"] == "Administrator access is required."
    assert ("table", "users") in calls
    assert ("table", "app_events") not in calls


def test_admin_kost_listing_requires_admin_role_and_keeps_rls_context() -> None:
    calls = []

    class Query:
        def __init__(self, table):
            self.table = table
            self.filters = []
        def select(self, _columns): return self
        def eq(self, column, value):
            self.filters.append((column, value))
            calls.append((self.table, "eq", column, value))
            return self
        def ilike(self, column, value):
            self.filters.append((column, value))
            calls.append((self.table, "ilike", column, value))
            return self
        def order(self, *_args, **_kwargs): return self
        def range(self, *_args): return self
        def limit(self, *_args): return self
        def execute(self):
            if self.table == "users":
                return type("Result", (), {"data": [{
                    "id": "admin-1", "email": "a@example.test", "name": "A",
                    "role": "admin", "is_active": True,
                }]})()
            return type("Result", (), {"data": [{"id": "kost-1"}, {"id": "kost-2"}]})()

    context = AuthenticatedContext(
        user={"id": "admin-1"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(), app_user_id=1,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get(
            "/api/v1/admin/kosts?verification_status=PENDING&q=Melati&page_size=1"
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json()["pagination"]["has_more"] is True
    assert ("users", "eq", "id", 1) in calls
    assert ("kosts", "eq", "verification_status", "PENDING") in calls
    assert any(call[0:3] == ("kosts", "ilike", "name") for call in calls)


def test_admin_kost_listing_rejects_non_admin_role() -> None:
    class Query:
        def select(self, *_args): return self
        def eq(self, *_args): return self
        def limit(self, *_args): return self
        def execute(self):
            return type("Result", (), {"data": [{
                "id": "user-1", "email": "u@example.test", "name": "U",
                "role": "user", "is_active": True,
            }]})()

    context = AuthenticatedContext(
        user={"id": "user-1"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(), app_user_id=1,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/kosts")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 403


def test_admin_user_listing_uses_staff_identity_and_allowlisted_filters() -> None:
    calls = []

    class Query:
        def __init__(self, columns):
            self.columns = columns
        def select(self, columns):
            self.columns = columns
            return self
        def eq(self, column, value):
            calls.append((self.columns, column, value))
            return self
        def ilike(self, column, value):
            calls.append((self.columns, column, value))
            return self
        def order(self, *_args, **_kwargs): return self
        def range(self, *_args): return self
        def limit(self, *_args): return self
        def execute(self):
            if self.columns == "id,email,name,role,is_active":
                return type("Result", (), {"data": [{
                    "id": "admin-1", "email": "a@example.test", "name": "A",
                    "role": "admin", "is_active": True,
                }]})()
            return type("Result", (), {"data": [{
                "id": "owner-1", "email": "o@example.test", "name": "Owner",
                "role": "owner", "no_hp": "0812", "avatar_url": None,
                "is_active": True, "verification_status": "PENDING", "created_at": None,
            }]})()

    context = AuthenticatedContext(
        user={"id": "admin-1"},
        database=type("Database", (), {"table": lambda _self, _name: Query("")})(), app_user_id=1,
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get(
            "/api/v1/admin/users?role=owner&verification_status=PENDING&q=Own"
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json()["data"][0]["id"] == "owner-1"
    assert ("id,email,name,role,is_active", "id", 1) in calls
    assert (admin_user_routes.ADMIN_USER_COLUMNS, "role", "owner") in calls
    assert (admin_user_routes.ADMIN_USER_COLUMNS, "verification_status", "PENDING") in calls


def test_admin_global_search_is_role_gated_and_uses_visible_tables() -> None:
    calls = []

    class Query:
        def __init__(self, table):
            self.table_name = table
            self.field = None

        def select(self, _columns): return self
        def ilike(self, field, value):
            calls.append((self.table_name, field, value))
            self.field = field
            return self
        def limit(self, _limit): return self
        def eq(self, field, value):
            calls.append((self.table_name, field, value))
            self.field = field
            return self
        def execute(self):
            rows = {
                ("kosts", "name"): [{"id": "k-1", "name": "Kost Melati", "city": "Bandung", "district": "Dago", "status": "AKTIF", "verification_status": "APPROVED"}],
                ("users", "name"): [{"id": 8, "name": "Melati Owner", "email": "owner@example.test", "role": "owner", "is_active": True, "verification_status": "APPROVED"}],
                ("reports", "reason"): [{"id": 11, "kost_id": 1, "reason": "Melati bermasalah", "description": "", "status": "BARU"}],
                ("reports", "description"): [{"id": 11, "kost_id": 1, "reason": "Melati bermasalah", "description": "", "status": "BARU"}],
            }
            return type("Result", (), {"data": rows.get((self.table_name, self.field), [])})()

    database = type("Database", (), {"table": lambda _self, table: Query(table)})()
    context = AuthenticatedContext(user={"id": "staff"}, database=database, app_user_id=1)
    app.dependency_overrides[admin_search_routes.get_admin_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/search?q=Melati")
    finally:
        app.dependency_overrides.pop(admin_search_routes.get_admin_context, None)

    assert response.status_code == 200
    results = response.json()["results"]
    assert [item["category"] for item in results] == ["Kost", "Pemilik", "Laporan"]
    assert results[0]["targetView"] == "fastapi_kosts"
    assert results[1]["targetView"] == "fastapi_owners"
    assert results[2]["targetView"] == "fastapi_reports"
    assert all(call[2] == "%Melati%" for call in calls)


def test_admin_global_search_requires_verified_admin() -> None:
    assert TestClient(app).get("/api/v1/admin/search?q=kost").status_code == 401


def test_activity_log_write_derives_user_id_from_verified_token() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table_name = table
        def insert(self, row):
            calls.append((self.table_name, row))
            return self
        def execute(self): return type("Result", (), {"data": []})()

    database = type("Database", (), {"table": lambda _self, table: Query(table)})()
    context = AuthenticatedContext(
        user={"id": "auth-uuid-from-token"}, database=database, app_user_id=101
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        client = TestClient(app)
        response = client.post("/api/v1/me/activity-logs", json={
            "action_type": "FAVORITE_ADDED", "description": "Menambahkan favorit",
            "target_type": "KOST", "target_id": "17", "actor_name": "Nama tampilan",
        })
        forged = client.post("/api/v1/me/activity-logs", json={
            "user_id": "victim", "action_type": "X", "description": "Y",
        })
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 201
    assert calls[0][1]["user_id"] == 101
    assert "user_id" not in response.request.content.decode()
    assert forged.status_code == 422


def test_admin_activity_log_listing_is_bounded_and_reports_count() -> None:
    calls = []

    class Query:
        def select(self, columns, **kwargs):
            calls.append((columns, kwargs))
            return self
        def order(self, column, **kwargs):
            calls.append((column, kwargs))
            return self
        def range(self, start, end):
            calls.append((start, end))
            return self
        def execute(self):
            return type("Result", (), {"data": [
                {"id": 9, "user_id": "staff", "action_type": "REVIEW"},
                {"id": 8, "user_id": "staff", "action_type": "REVIEW"},
            ], "count": 4})()

    database = type("Database", (), {"table": lambda _self, _table: Query()})()
    context = AuthenticatedContext(user={"id": "staff"}, database=database, app_user_id=4)
    app.dependency_overrides[activity_log_routes.get_admin_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/activity-logs?page=2&page_size=2")
    finally:
        app.dependency_overrides.pop(activity_log_routes.get_admin_context, None)

    assert response.status_code == 200
    assert response.json()["pagination"] == {"page": 2, "page_size": 2, "count": 4, "has_more": False}
    assert calls[-1] == (2, 3)


def test_avatar_upload_generates_user_owned_path_and_public_url(monkeypatch) -> None:
    calls = []

    class Settings:
        @staticmethod
        def require_database_auth():
            return "https://supabase.example.test", "test-anon-key"

    class FakeAsyncClient:
        def __init__(self, **_kwargs): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *_args): return None
        async def post(self, url, *, content, headers):
            calls.append((url, content, headers))
            import httpx
            return httpx.Response(200)

    monkeypatch.setattr(storage_routes, "get_settings", lambda: Settings())
    monkeypatch.setattr(storage_routes.httpx, "AsyncClient", FakeAsyncClient)
    context = AuthenticatedContext(
        user={"id": "auth-user-uuid"}, database=object(), access_token="verified-token"
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).post(
            "/api/v1/me/avatar", content=b"\xff\xd8\xffjpeg-body", headers={"Content-Type": "image/jpeg"}
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 201
    assert calls[0][0].startswith(
        "https://supabase.example.test/storage/v1/object/kost-images/auth-user-uuid/avatar_"
    )
    assert calls[0][1] == b"\xff\xd8\xffjpeg-body"
    assert calls[0][2]["Authorization"] == "Bearer verified-token"
    assert calls[0][2]["apikey"] == "test-anon-key"
    assert response.json()["data"]["public_url"].startswith(
        "https://supabase.example.test/storage/v1/object/public/kost-images/auth-user-uuid/"
    )


def test_avatar_upload_fails_closed_when_storage_and_auth_projects_differ(monkeypatch) -> None:
    class Settings:
        supabase_storage_url = "https://storage-project.supabase.co"
        supabase_storage_key = "public-storage-key"
        @staticmethod
        def require_database_auth():
            return "https://auth-project.supabase.co", "public-auth-key"

    captured_urls = []

    class DummyClient:
        def __init__(self, **_kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, exc_type, exc_val, exc_tb):
            pass
        async def post(self, url, **_kwargs):
            captured_urls.append(url)
            import httpx
            return httpx.Response(201, json={"Key": "avatar.jpg"})

    monkeypatch.setattr(storage_routes, "get_settings", lambda: Settings())
    monkeypatch.setattr(storage_routes.httpx, "AsyncClient", DummyClient)
    context = AuthenticatedContext(
        user={"id": "auth-user-uuid"}, database=object(), access_token="verified-token"
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).post(
            "/api/v1/me/avatar", content=b"\xff\xd8\xffjpeg-body", headers={"Content-Type": "image/jpeg"}
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 201
    assert any("https://auth-project.supabase.co" in u for u in captured_urls)


def test_avatar_storage_refuses_service_role_key_even_for_same_project(monkeypatch) -> None:
    import base64
    from fastapi import HTTPException

    payload = base64.urlsafe_b64encode(b'{"role":"service_role"}').decode().rstrip("=")
    service_key = f"header.{payload}.signature"

    class Settings:
        supabase_storage_url = "https://same-project.supabase.co"
        supabase_storage_key = service_key
        @staticmethod
        def require_database_auth():
            return "https://same-project.supabase.co", "public-auth-key"

    monkeypatch.setattr(storage_routes, "get_settings", lambda: Settings())
    with pytest.raises(HTTPException) as error:
        storage_routes._storage_project()
    assert error.value.status_code == 503
    assert error.value.detail["code"] == "STORAGE_CONFIG_INVALID"


def test_avatar_upload_rejects_invalid_media_and_requires_auth() -> None:
    client = TestClient(app)
    assert client.post("/api/v1/me/avatar", content=b"not jpeg", headers={"Content-Type": "image/png"}).status_code == 401

    context = AuthenticatedContext(
        user={"id": "auth-user-uuid"}, database=object(), access_token="verified-token"
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = client.post(
            "/api/v1/me/avatar", content=b"not jpeg", headers={"Content-Type": "image/jpeg"}
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)
    assert response.status_code == 415


def test_admin_user_moderation_uses_audited_rpc_and_route_identity() -> None:
    calls = []

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return type("Rpc", (), {"execute": lambda _self: None})()

    context = AuthenticatedContext(
        user={"id": "staff-auth-uuid"}, database=Database(), app_user_id=7,
    )
    app.dependency_overrides[admin_user_routes.get_admin_context] = lambda: context
    try:
        response = TestClient(app).patch(
            "/api/v1/admin/users/42",
            json={"is_active": False, "reason": "Laporan terverifikasi"},
        )
    finally:
        app.dependency_overrides.pop(admin_user_routes.get_admin_context, None)

    assert response.status_code == 200
    assert response.json() == {"updated": True}
    assert calls == [("admin_moderate_user", {
        "p_target_user_id": 42,
        "p_role": None,
        "p_is_active": False,
        "p_reason": "Laporan terverifikasi",
    })]


def test_admin_user_moderation_rejects_ambiguous_payload_before_rpc() -> None:
    class Database:
        def rpc(self, *_args):
            raise AssertionError("invalid request must not reach database")

    context = AuthenticatedContext(user={"id": "staff"}, database=Database(), app_user_id=7)
    app.dependency_overrides[admin_user_routes.get_admin_context] = lambda: context
    try:
        response = TestClient(app).patch(
            "/api/v1/admin/users/42", json={"role": "moderator", "is_active": True}
        )
        extra_field = TestClient(app).patch(
            "/api/v1/admin/users/42", json={"is_active": True, "actor_id": 1}
        )
    finally:
        app.dependency_overrides.pop(admin_user_routes.get_admin_context, None)

    assert response.status_code == 422
    assert extra_field.status_code == 422


def test_admin_user_moderation_preserves_distinct_not_found_code() -> None:
    class MissingUser(Exception):
        code = "P0002"

    class Rpc:
        def execute(self):
            raise MissingUser()

    class Database:
        def rpc(self, *_args): return Rpc()

    context = AuthenticatedContext(user={"id": "staff"}, database=Database(), app_user_id=7)
    app.dependency_overrides[admin_user_routes.get_admin_context] = lambda: context
    try:
        response = TestClient(app).patch(
            "/api/v1/admin/users/42", json={"is_active": False}
        )
    finally:
        app.dependency_overrides.pop(admin_user_routes.get_admin_context, None)

    assert response.status_code == 404
    assert response.json() == {"detail": "User not found.", "code": "USER_NOT_FOUND"}


def test_owner_kost_status_list_uses_identity_bridge_and_bounded_projection() -> None:
    calls = []

    class Query:
        def __init__(self):
            self.start = 0
            self.end = None
        def select(self, columns):
            calls.append(("select", columns))
            return self
        def eq(self, column, value):
            calls.append(("eq", column, value))
            return self
        def order(self, column, **kwargs):
            calls.append(("order", column, kwargs))
            return self
        def range(self, start, end):
            calls.append(("range", start, end))
            self.start = start
            self.end = end
            return self
        def execute(self):
            rows = [
                {"id": 31, "name": "Kost C", "verification_status": "PENDING"},
                {"id": 30, "name": "Kost B", "verification_status": "APPROVED"},
                {"id": 29, "name": "Kost A", "verification_status": "REVISION_REQUIRED"},
                {"id": 28, "name": "Kost Sebelumnya", "verification_status": "REJECTED"},
                {"id": 27, "name": "Kost Lebih Lama", "verification_status": "PENDING"},
            ]
            return type("Result", (), {"data": rows[self.start:self.end + 1]})()

    class Database:
        def table(self, name):
            assert name == "kosts"
            return Query()

    context = AuthenticatedContext(
        user={"id": "owner-auth-uuid"}, database=Database(), app_user_id=102
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/me/owner-kosts?page=2&page_size=2")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json() == {
        "data": [
            {"id": 29, "name": "Kost A", "verification_status": "REVISION_REQUIRED"},
            {"id": 28, "name": "Kost Sebelumnya", "verification_status": "REJECTED"},
        ],
        "pagination": {"page": 2, "page_size": 2, "has_more": True},
    }
    assert ("select", owner_kost_routes.OWNER_KOST_COLUMNS) in calls
    assert ("eq", "owner_id", 102) in calls
    assert ("range", 2, 4) in calls
    assert TestClient(app).get("/api/v1/me/owner-kosts").status_code == 401


def test_owner_favorite_count_uses_identity_bound_rpc() -> None:
    calls = []

    class Rpc:
        def execute(self):
            return type("Result", (), {"data": 7})()

    class Database:
        def rpc(self, name, *args):
            calls.append((name, args))
            return Rpc()

    context = AuthenticatedContext(
        user={"id": "owner-auth-uuid"}, database=Database(), app_user_id=102
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/me/owner-stats/favorites")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json() == {"data": {"favorite_count": 7}}
    assert calls == [("owner_favorite_count_for_current_app_user", ())]
    assert TestClient(app).get("/api/v1/me/owner-stats/favorites").status_code == 401


def test_owner_kost_resubmission_uses_fixed_rpc_and_owner_id_from_identity() -> None:
    calls = []

    class Rpc:
        def execute(self): return type("Result", (), {"data": None})()

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(
        user={"id": "owner-auth-uuid"}, database=Database(), app_user_id=102
    )
    result = owner_kost_routes.resubmit_my_kost(301, context)
    assert result == {"resubmitted": True}
    assert calls == [("resubmit_kost_for_current_app_user", {"p_kost_id": 301})]
    assert TestClient(app).post("/api/v1/me/owner-kosts/301/resubmit").status_code == 401


def test_owner_kost_status_update_uses_allowlisted_rpc_and_identity() -> None:
    calls = []

    class Rpc:
        def execute(self): return type("Result", (), {"data": None})()

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(
        user={"id": "owner-auth-uuid"}, database=Database(), app_user_id=102
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).patch(
            "/api/v1/me/owner-kosts/301/status", json={"status": "PENUH"}
        )
        invalid = TestClient(app).patch(
            "/api/v1/me/owner-kosts/301/status", json={"status": "TIDAK_AKTIF"}
        )
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json() == {"updated": True}
    assert calls == [(
        "update_my_kost_status_for_current_app_user",
        {"p_kost_id": 301, "p_status": "PENUH"},
    )]
    assert invalid.status_code == 422
    assert TestClient(app).patch(
        "/api/v1/me/owner-kosts/301/status", json={"status": "PENUH"}
    ).status_code == 401


def test_admin_kost_status_update_uses_staff_audit_rpc() -> None:
    calls = []

    class Rpc:
        def execute(self): return type("Result", (), {"data": None})()

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(
        user={"id": "developer-auth-uuid"}, database=Database(), app_user_id=110
    )
    result = admin_kost_routes.update_admin_kost_status(
        301, admin_kost_routes.AdminKostStatusUpdate(status="PENUH"), context
    )
    assert result == {"updated": True}
    assert calls == [("admin_update_kost_status", {"p_kost_id": 301, "p_status": "PENUH"})]
    with pytest.raises(ValidationError):
        admin_kost_routes.AdminKostStatusUpdate.model_validate({
            "status": "TIDAK_AKTIF", "actor_id": 110,
        })
    assert TestClient(app).patch(
        "/api/v1/admin/kosts/301/status", json={"status": "PENUH"}
    ).status_code == 401


def test_unread_message_summary_is_actor_scoped_and_returns_only_latest_preview() -> None:
    calls = []

    class Query:
        def __init__(self, count_query=False): self.count_query = count_query
        def select(self, columns, **kwargs):
            calls.append(("select", columns, kwargs))
            self.count_query = kwargs.get("head", False)
            return self
        def eq(self, column, value):
            calls.append(("eq", column, value))
            return self
        def neq(self, column, value):
            calls.append(("neq", column, value))
            return self
        def order(self, column, **kwargs):
            calls.append(("order", column, kwargs))
            return self
        def limit(self, value):
            calls.append(("limit", value))
            return self
        def execute(self):
            if self.count_query:
                return type("Result", (), {"count": 3})()
            return type("Result", (), {"data": [{
                "id": 803, "chat_id": 401, "message": "Halo, masih tersedia?", "created_at": "2026-10-12T10:00:00Z"
            }]})()

    class Database:
        def table(self, name):
            assert name == "messages"
            return Query()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"}, database=Database(), app_user_id=101
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/me/unread-messages")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 200
    assert response.json() == {"data": {
        "unread_count": 3,
        "latest_message": {
            "id": 803, "chat_id": 401, "message": "Halo, masih tersedia?", "created_at": "2026-10-12T10:00:00Z"
        },
    }}
    assert calls.count(("eq", "is_read", False)) == 2
    assert calls.count(("neq", "sender_id", 101)) == 2
    assert ("limit", 1) in calls
    assert TestClient(app).get("/api/v1/me/unread-messages").status_code == 401


def test_admin_overview_returns_only_rls_scoped_aggregate_counts() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.filters = []
        def select(self, columns, **kwargs):
            calls.append(("select", self.table, columns, kwargs))
            return self
        def eq(self, column, value):
            self.filters.append((column, value))
            return self
        def execute(self):
            calls.append(("count", self.table, tuple(self.filters)))
            return type("Result", (), {"count": {
                ("users", ()): 14,
                ("users", (("is_active", True),)): 12,
                ("users", (("role", "owner"), ("verification_status", "PENDING"))): 2,
                ("kosts", ()): 30,
                ("kosts", (("verification_status", "APPROVED"),)): 18,
                ("kosts", (("verification_status", "PENDING"),)): 4,
                ("reports", ()): 7,
                ("reports", (("status", "BARU"),)): 3,
            }[(self.table, tuple(self.filters))]})()

    class Database:
        def table(self, name): return Query(name)

    context = AuthenticatedContext(user={"id": "staff"}, database=Database(), app_user_id=9)
    app.dependency_overrides[admin_overview_routes.get_admin_management_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/overview")
    finally:
        app.dependency_overrides.pop(admin_overview_routes.get_admin_management_context, None)

    assert response.status_code == 200
    assert response.json() == {
        "data": {
            "users": {"total": 14, "active": 12, "owner_verification_pending": 2},
            "kosts": {"total": 30, "approved": 18, "pending": 4},
            "reports": {"total": 7, "new": 3},
        },
        "scope": "visible_to_authorized_admin_under_rls",
    }
    assert len([call for call in calls if call[0] == "count"]) == 8
    assert all(call[1] in {"users", "kosts", "reports"} for call in calls if call[0] == "count")
    assert all(call[3] == {"count": "exact", "head": True} for call in calls if call[0] == "select")
    assert TestClient(app).get("/api/v1/admin/overview").status_code == 401


def test_admin_overview_rejects_moderator_before_aggregate_queries() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.columns = None
        def select(self, columns, **kwargs):
            self.columns = columns
            calls.append(("select", self.table, columns, kwargs))
            return self
        def eq(self, column, value): calls.append(("eq", self.table, column, value)); return self
        def limit(self, value): calls.append(("limit", self.table, value)); return self
        def execute(self):
            calls.append(("execute", self.table, self.columns))
            rows = [{"id": 77, "email": "mod@example.test", "name": "Mod", "role": "moderator", "is_active": True}]
            return type("Result", (), {"data": rows})()

    class Database:
        def table(self, name):
            calls.append(("table", name))
            return Query(name)

    context = AuthenticatedContext(user={"id": "auth-mod"}, database=Database(), app_user_id=77)
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/overview")
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 403
    assert response.json()["detail"] == "Administrator access is required."
    assert calls.count(("table", "users")) == 1
    assert not any(call[0] == "table" and call[1] in {"kosts", "reports"} for call in calls)


def test_admin_ads_listing_uses_verified_projection_and_bounded_filters() -> None:
    calls = []

    class Query:
        def select(self, columns): calls.append(("select", columns)); return self
        def eq(self, column, value): calls.append(("eq", column, value)); return self
        def ilike(self, column, value): calls.append(("ilike", column, value)); return self
        def order(self, column, **kwargs): calls.append(("order", column, kwargs)); return self
        def range(self, start, end): calls.append(("range", start, end)); return self
        def execute(self):
            return type("Result", (), {"data": [
                {"id": 1, "title": "Promo"}, {"id": 2, "title": "Promo 2"},
            ]})()

    class Database:
        def table(self, table):
            assert table == "advertisements"
            return Query()

    context = AuthenticatedContext(user={"id": "admin"}, database=Database(), app_user_id=9)
    app.dependency_overrides[admin_ads_routes.get_admin_management_context] = lambda: context
    try:
        response = TestClient(app).get(
            "/api/v1/admin/ads?q=Promo&is_active=true&page=2&page_size=1"
        )
    finally:
        app.dependency_overrides.pop(admin_ads_routes.get_admin_management_context, None)

    assert response.status_code == 200
    assert response.json() == {
        "data": [{"id": 1, "title": "Promo"}],
        "pagination": {"page": 2, "page_size": 1, "has_more": True},
    }
    assert ("select", admin_ads_routes.ADMIN_AD_COLUMNS) in calls
    assert ("eq", "is_active", True) in calls
    assert ("ilike", "title", "%Promo%") in calls
    assert ("range", 1, 2) in calls
    assert TestClient(app).get("/api/v1/admin/ads").status_code == 401


@pytest.mark.parametrize("path", ["/api/v1/admin/users", "/api/v1/admin/ads"])
def test_admin_directories_reject_moderators_before_resource_query(path: str) -> None:
    table_calls = []

    class Query:
        def __init__(self, table):
            self.table = table

        def select(self, _columns):
            return self

        def eq(self, _column, _value):
            return self

        def limit(self, _limit):
            return self

        def execute(self):
            return type("Result", (), {"data": [{
                "id": 77, "email": "mod@example.test", "name": "Mod",
                "role": "moderator", "is_active": True,
            }]})()

    class Database:
        def table(self, table):
            table_calls.append(table)
            return Query(table)

    context = AuthenticatedContext(
        user={"id": "auth-mod"}, database=Database(), app_user_id=77
    )
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        response = TestClient(app).get(path)
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert response.status_code == 403
    assert response.json()["detail"] == "Administrator access is required."
    # Role resolution reads the trusted users profile; the protected directory
    # (users listing or advertisements) is never queried for a moderator.
    assert table_calls == ["users"]


def test_self_profile_uses_verified_identity_and_maps_real_schema_columns() -> None:
    calls = []

    class Query:
        def __init__(self):
            self.filters = []

        def select(self, columns):
            calls.append(("select", columns))
            return self

        def eq(self, column, value):
            self.filters.append((column, value))
            return self

        def limit(self, _value):
            return self

        def execute(self):
            calls.append(("filters", self.filters))
            return type("Result", (), {"data": [{
                "id": "user-1", "email": "u@example.test", "name": "U",
                "role": "user", "no_hp": "0812", "phone": None,
                "avatar_url": None, "bio": None, "is_active": True,
                "verification_status": None, "catatan_revisi": "Perlu foto lebih jelas",
                "auth_provider": "EMAIL", "created_at": None,
            }]})()

    context = AuthenticatedContext(
        user={"id": "user-1", "email": "u@example.test"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(), app_user_id=1,
    )

    result = profile_routes.read_my_profile(context)

    assert result["data"]["nama"] == "U"
    assert result["data"]["no_hp"] == "0812"
    assert result["data"]["catatan_revisi"] == "Perlu foto lebih jelas"
    assert ("select", profile_routes.PROFILE_COLUMNS) in calls
    assert ("filters", [("id", 1)]) in calls


def test_self_profile_update_allowlist_cannot_change_role() -> None:
    calls = []

    class Query:
        def update(self, payload):
            calls.append(payload)
            return self
        def eq(self, column, value):
            calls.append((column, value))
            return self
        def select(self, _columns): return self
        def limit(self, _value): return self
        def execute(self):
            return type("Result", (), {"data": [{
                "id": "user-1", "email": "u@example.test", "name": "New",
                "role": "user", "no_hp": None, "phone": None,
            }]})()

    context = AuthenticatedContext(
        user={"id": "user-1"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(), app_user_id=1,
    )
    result = profile_routes.update_my_profile(profile_routes.ProfileUpdate(nama="New"), context)

    assert calls == [{"name": "New"}, ("id", 1)]
    assert result["data"]["role"] == "user"


def test_missing_self_profile_has_distinct_code_for_safe_legacy_fallback() -> None:
    from fastapi import HTTPException

    class Query:
        def select(self, _columns): return self
        def eq(self, _column, _value): return self
        def limit(self, _value): return self
        def execute(self): return type("Result", (), {"data": []})()

    context = AuthenticatedContext(
        user={"id": "orphaned-auth-user"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(),
        app_user_id=7,
    )
    with pytest.raises(HTTPException) as error:
        profile_routes.read_my_profile(context)
    assert error.value.status_code == 404
    assert error.value.detail["code"] == "PROFILE_NOT_FOUND"


def test_profile_provision_uses_auth_identity_and_least_privilege() -> None:
    calls = []

    class Query:
        def __init__(self):
            self.payload = None
        def select(self, _columns): return self
        def eq(self, column, value):
            calls.append(("filter", column, value))
            return self
        def limit(self, _value): return self
        def insert(self, payload):
            self.payload = payload
            calls.append(("insert", payload))
            return self
        def update(self, payload):
            self.payload = payload
            calls.append(("update", payload))
            return self
        def execute(self):
            data = [{
                "id": 7, "email": "person@example.test", "name": self.payload.get("name", "Person"), "role": "user",
                "no_hp": None, "phone": None, "avatar_url": None, "bio": None,
                "is_active": True, "verification_status": None, "auth_provider": None,
                "created_at": None,
            }]
            return type("Result", (), {"data": data})()

    query = Query()
    class Rpc:
        def execute(self): return type("Result", (), {"data": 7})()
    context = AuthenticatedContext(
        user={"id": "auth-user-7", "email": "person@example.test", "app_metadata": {"provider": "google"}},
        database=type("Database", (), {
            "table": lambda _self, _name: query,
            "rpc": lambda _self, _name, _params: Rpc(),
        })(),
    )

    result = profile_routes.provision_my_profile(profile_routes.ProfileUpdate(nama="Person"), context)

    assert result["data"]["id"] == "7"
    assert result["data"]["role"] == "user"
    assert calls == [("update", {"name": "Person"}), ("filter", "id", 7)]
    assert result["data"]["nama"] == "Person"


def test_profile_payload_rejects_role_and_identity_claims() -> None:
    with pytest.raises(ValidationError):
        profile_routes.ProfileUpdate.model_validate({
            "nama": "Person", "id": "someone-else", "role": "admin", "is_active": True,
        })


def test_unknown_route_does_not_return_a_stack_trace() -> None:
    response = TestClient(app).get("/not-a-route")

    assert response.status_code == 404
    assert "traceback" not in response.text.lower()


def test_me_rejects_missing_access_token() -> None:
    response = TestClient(app).get("/api/v1/me")

    assert response.status_code == 401
    assert response.json()["detail"] == "Authentication required."


def test_self_profile_requires_bearer_for_read_provision_and_update() -> None:
    client = TestClient(app)

    assert client.get("/api/v1/me/profile").status_code == 401
    assert client.put("/api/v1/me/profile", json={"nama": "A"}).status_code == 401
    assert client.patch("/api/v1/me/profile", json={"nama": "A"}).status_code == 401


def test_owner_verification_submission_uses_identity_rpc_and_rejects_claims() -> None:
    calls = []

    class Rpc:
        def execute(self):
            return type("Result", (), {"data": 771})()

    class Database:
        def rpc(self, name, params=None):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"}, database=Database(), app_user_id=101
    )
    result = owner_verification_routes.submit_owner_verification(
        owner_verification_routes.OwnerVerificationSubmission(
            submission_note=" Nama kost dan alamat "
        ),
        context,
    )

    assert result == {"submitted": True}
    assert calls == [(
        "submit_owner_verification_application",
        {"p_submission_note": "Nama kost dan alamat"},
    )]
    with pytest.raises(ValidationError):
        owner_verification_routes.OwnerVerificationSubmission.model_validate({
            "submission_note": "Valid", "user_id": 999, "role": "admin",
        })
    assert TestClient(app).post(
        "/api/v1/me/owner-verification", json={"submission_note": "valid"}
    ).status_code == 401


def test_owner_verification_submission_maps_duplicate_to_conflict() -> None:
    class DuplicateError(Exception):
        code = "23505"

    class Rpc:
        def execute(self):
            raise DuplicateError()

    class Database:
        def rpc(self, _name, _params=None):
            return Rpc()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"}, database=Database(), app_user_id=101
    )
    with pytest.raises(Exception) as error:
        owner_verification_routes.submit_owner_verification(
            owner_verification_routes.OwnerVerificationSubmission(
                submission_note="Valid"
            ),
            context,
        )
    assert getattr(error.value, "status_code", None) == 409


def test_admin_owner_verification_queue_uses_rls_and_safe_user_projection() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table
        def select(self, columns): calls.append((self.table, "select", columns)); return self
        def eq(self, column, value): calls.append((self.table, "eq", column, value)); return self
        def order(self, column, **kwargs): calls.append((self.table, "order", column, kwargs)); return self
        def range(self, start, end): calls.append((self.table, "range", start, end)); return self
        def in_(self, column, values): calls.append((self.table, "in", column, values)); return self
        def execute(self):
            rows = ([{
                "id": 771, "user_id": 101, "submission_note": "Kost and contact",
                "status": "PENDING", "created_at": "now",
            }] if self.table == "owner_verification_applications" else [{
                "id": 101, "email": "owner@example.test", "name": "Owner",
                "role": "user", "is_active": True,
            }])
            return type("Result", (), {"data": rows})()

    class Database:
        def table(self, name): return Query(name)

    context = AuthenticatedContext(user={"id": "admin-auth"}, database=Database(), app_user_id=900)
    result = admin_owner_verification_routes.list_owner_verifications(
        context, "PENDING", 1, 20
    )
    assert result["data"][0]["owner"]["email"] == "owner@example.test"
    assert result["data"][0]["submission_note"] == "Kost and contact"
    assert ("users", "in", "id", [101]) in calls
    assert TestClient(app).get("/api/v1/admin/owner-verifications").status_code == 401


def test_admin_owner_verification_review_calls_fixed_rpc_without_target_user_claim() -> None:
    calls = []

    class Rpc:
        def execute(self): return type("Result", (), {"data": None})()

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(user={"id": "admin-auth"}, database=Database(), app_user_id=900)
    result = admin_owner_verification_routes.review_owner_verification(
        admin_owner_verification_routes.OwnerVerificationReview(
            status="APPROVED", review_note="Checked"
        ),
        771,
        context,
    )
    assert result == {"reviewed": True}
    assert calls == [(
        "review_owner_verification_application",
        {"p_application_id": 771, "p_status": "APPROVED", "p_review_note": "Checked"},
    )]
    with pytest.raises(ValidationError):
        admin_owner_verification_routes.OwnerVerificationReview.model_validate({
            "status": "APPROVED", "user_id": 101, "role": "developer",
        })
    assert TestClient(app).patch(
        "/api/v1/admin/owner-verifications/771", json={"status": "APPROVED"}
    ).status_code == 401


def test_favorite_detail_requires_bearer() -> None:
    assert TestClient(app).get("/api/v1/favorites/kost-1").status_code == 401


def test_chat_reads_require_bearer() -> None:
    client = TestClient(app)
    assert client.get("/api/v1/chats").status_code == 401
    assert client.get("/api/v1/chats/123/messages").status_code == 401


def test_chat_reads_fail_closed_when_auth_to_numeric_user_mapping_is_missing() -> None:
    calls = []

    class Database:
        def table(self, name):
            calls.append(name)
            raise AssertionError("chat query must not run without an identity mapping")

    context = AuthenticatedContext(user={"id": "auth-uuid"}, database=Database())
    app.dependency_overrides[get_authenticated_context] = lambda: context
    try:
        client = TestClient(app)
        responses = [
            client.get("/api/v1/chats"),
            client.get("/api/v1/chats/123"),
            client.get("/api/v1/chats/123/messages"),
        ]
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)

    assert all(response.status_code == 503 for response in responses)
    assert all(response.json()["code"] == "IDENTITY_BRIDGE_UNAVAILABLE" for response in responses)
    assert calls == []


def test_chat_reads_use_bigint_bridge_and_verified_production_columns() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table
        def select(self, columns): calls.append((self.table, "select", columns)); return self
        def eq(self, column, value): calls.append((self.table, "eq", column, value)); return self
        def order(self, column, **kwargs): calls.append((self.table, "order", column, kwargs)); return self
        def range(self, start, end): calls.append((self.table, "range", start, end)); return self
        def limit(self, count): calls.append((self.table, "limit", count)); return self
        def execute(self):
            row = {"id": 401, "chat_id": 401, "kost_id": 301, "user_id": 101,
                   "owner_id": 102, "sender_id": 101, "message": "hello",
                   "is_read": False, "created_at": "now", "last_message": "hello",
                   "last_message_at": "now"}
            return type("Result", (), {"data": [row]})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    from app import chats as chat_routes

    assert chat_routes.list_chats(context, None, 1, 20)["data"][0]["user_id"] == 101
    assert chat_routes.list_chats(context, 301, 1, 20)["data"][0]["user_id"] == 101
    assert chat_routes.read_chat(401, context)["data"]["id"] == 401
    assert chat_routes.list_chat_messages(401, context, 1, 50)["data"][0]["sender_id"] == 101
    assert ("messages", "eq", "chat_id", 401) in calls
    assert ("chats", "eq", "kost_id", 301) in calls
    assert ("chats", "select", "id,kost_id,user_id,owner_id,last_message,last_message_at,created_at") in calls


def test_chat_writes_derive_participants_and_sender_from_verified_identity() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.payload = None; self.filters = []
        def select(self, columns): calls.append((self.table, "select", columns)); return self
        def eq(self, column, value): self.filters.append((column, value)); calls.append((self.table, "eq", column, value)); return self
        def neq(self, column, value): calls.append((self.table, "neq", column, value)); return self
        def insert(self, payload): self.payload = payload; calls.append((self.table, "insert", payload)); return self
        def update(self, payload): self.payload = payload; calls.append((self.table, "update", payload)); return self
        def limit(self, _value): return self
        def execute(self):
            if self.table == "kosts":
                return type("Result", (), {"data": [{"id": 301, "owner_id": 102, "status": "TERSEDIA", "verification_status": "APPROVED"}]})()
            if self.table == "chats" and self.payload is None:
                return type("Result", (), {"data": [] if not self.filters or self.filters[0][0] == "kost_id" else [{"id": 401}]})()
            if self.table == "chats":
                return type("Result", (), {"data": [{"id": 401, **self.payload}]})()
            if self.table == "messages" and self.payload is not None:
                return type("Result", (), {"data": [{"id": 501, **self.payload, "is_read": False, "created_at": "now"}]})()
            return type("Result", (), {"data": []})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    from app import chats as chat_routes

    created = chat_routes.create_chat(chat_routes.CreateChatRequest(kost_id=301), context)
    assert created["data"]["user_id"] == 101
    assert created["data"]["owner_id"] == 102
    assert ("chats", "insert", {"kost_id": 301, "user_id": 101, "owner_id": 102}) in calls

    sent = chat_routes.send_chat_message(chat_routes.SendMessageRequest(message="Hai"), 401, context)
    assert sent["data"]["sender_id"] == 101
    assert ("messages", "insert", {"chat_id": 401, "sender_id": 101, "message": "Hai"}) in calls

    assert chat_routes.mark_chat_read(401, context) == {"success": True}
    assert ("messages", "update", {"is_read": True}) in calls
    assert ("messages", "neq", "sender_id", 101) in calls


def test_report_submission_derives_reporter_and_uses_verified_columns() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.payload = None
        def select(self, columns): calls.append((self.table, "select", columns)); return self
        def eq(self, column, value): calls.append((self.table, "eq", column, value)); return self
        def limit(self, _value): return self
        def insert(self, payload): self.payload = payload; calls.append((self.table, "insert", payload)); return self
        def execute(self):
            if self.table == "kosts":
                return type("Result", (), {"data": [{"id": 301}]})()
            return type("Result", (), {"data": [{"id": 601, **self.payload, "status": "BARU"}]})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    result = report_routes.create_report(
        report_routes.ReportCreate(kost_id=301, reason="Informasi tidak akurat", description="Alamat berbeda."),
        context,
    )

    assert result["data"]["reporter_id"] == 101
    assert ("reports", "insert", {
        "kost_id": 301, "reporter_id": 101,
        "reason": "Informasi tidak akurat", "description": "Alamat berbeda.",
    }) in calls


def test_report_submission_rejects_client_identity_and_requires_bearer() -> None:
    with pytest.raises(ValidationError):
        report_routes.ReportCreate.model_validate({
            "kost_id": 301, "reporter_id": 999, "reason": "spam", "description": "x",
        })
    response = TestClient(app).post(
        "/api/v1/reports", json={"kost_id": 301, "reason": "spam", "description": "x"}
    )
    assert response.status_code == 401


def test_user_report_derives_reporter_and_requires_chat_participant_pair() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.filters = []; self.payload = None
        def select(self, columns): calls.append((self.table, "select", columns)); return self
        def eq(self, column, value): self.filters.append((column, value)); return self
        def limit(self, _count): return self
        def insert(self, payload): self.payload = payload; calls.append((self.table, "insert", payload)); return self
        def execute(self):
            if self.table == "chats":
                return type("Result", (), {"data": [{"id": 401, "user_id": 101, "owner_id": 102}]})()
            return type("Result", (), {"data": []})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    result = user_report_routes.submit_user_report(
        401,
        user_report_routes.UserReportCreate(
            reported_user_id=102, reason="Spam", details="  Repeated messages  "
        ),
        context,
    )
    assert result == {"submitted": True}
    assert ("user_reports", "insert", {
        "reporter_id": 101, "reported_user_id": 102,
        "reason": "Spam", "details": "Repeated messages",
    }) in calls

    with pytest.raises(Exception) as error:
        user_report_routes.submit_user_report(
            401,
            user_report_routes.UserReportCreate(reported_user_id=103, reason="Spam"),
            context,
        )
    assert getattr(error.value, "status_code", None) == 403


def test_user_report_rejects_spoofed_identity_and_requires_bearer() -> None:
    with pytest.raises(ValidationError):
        user_report_routes.UserReportCreate.model_validate({
            "reported_user_id": 102, "reporter_id": 999, "reason": "Spam",
        })
    response = TestClient(app).post(
        "/api/v1/me/user-reports/401",
        json={"reported_user_id": 102, "reason": "Spam"},
    )
    assert response.status_code == 401


def test_survey_creation_derives_participants_and_uses_mapped_fields() -> None:
    calls = []
    from datetime import datetime, timedelta, timezone

    class Query:
        def __init__(self, table): self.table = table; self.payload = None
        def __getattr__(self, method):
            def record(*args, **kwargs):
                calls.append((self.table, method, args, kwargs))
                if method == "insert": self.payload = args[0]
                return self
            return record
        def execute(self):
            if self.table == "kosts":
                return type("Result", (), {"data": [{
                    "id": 301, "owner_id": 102, "verification_status": "APPROVED", "status": "TERSEDIA",
                }]})()
            if self.table == "survey_requests" and self.payload:
                return type("Result", (), {"data": [{"id": 701, **self.payload}]})()
            return type("Result", (), {"data": []})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    schedule = datetime.now(timezone.utc) + timedelta(days=2)
    result = survey_routes.create_survey(
        survey_routes.SurveyCreate(kost_id=301, jadwal=schedule, catatan="  Datang sore  "),
        context,
    )
    assert result["data"]["pencari_id"] == 101
    assert result["data"]["owner_id"] == 102
    insert = next(call[2][0] for call in calls if call[0] == "survey_requests" and call[1] == "insert")
    assert insert["pencari_id"] == 101
    assert insert["owner_id"] == 102
    assert insert["status"] == "MENUNGGU"
    assert insert["catatan"] == "Datang sore"
    assert insert["jadwal"].endswith("+00:00")
    with pytest.raises(ValidationError):
        survey_routes.SurveyCreate.model_validate({
            "kost_id": 301, "jadwal": schedule.isoformat(), "owner_id": 999,
        })


def test_survey_review_eligibility_and_status_update_are_identity_scoped() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.payload = None
        def __getattr__(self, method):
            def record(*args, **kwargs):
                calls.append((self.table, method, args))
                if method == "update": self.payload = args[0]
                return self
            return record
        def execute(self):
            if self.table == "survey_requests" and self.payload:
                return type("Result", (), {"data": [{"id": 701, "kost_id": 301, "pencari_id": 101, "owner_id": 102, **self.payload}]})()
            return type("Result", (), {"data": [{"id": 701}]})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    assert survey_routes.survey_review_eligibility(301, context) == {"eligible": True}
    updated = survey_routes.update_survey_status(
        survey_routes.SurveyStatusUpdate(status="DIBATALKAN"), 701, context
    )
    assert updated["data"]["status"] == "DIBATALKAN"
    assert ("survey_requests", "eq", ("pencari_id", 101)) in calls
    assert ("survey_requests", "update", ({"status": "DIBATALKAN"},)) in calls
    with pytest.raises(ValidationError):
        survey_routes.SurveyStatusUpdate.model_validate({"status": "BARU"})


def test_survey_list_scope_uses_server_identity_and_enriches_safe_kost_name() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table
        def __getattr__(self, method):
            def record(*args, **kwargs):
                calls.append((self.table, method, args))
                return self
            return record
        def execute(self):
            rows = ([{"id": 701, "kost_id": 301, "pencari_id": 101, "owner_id": 102}]
                    if self.table == "survey_requests" else [{"id": 301, "name": "Kost Aman"}])
            return type("Result", (), {"data": rows})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=102,
    )
    result = survey_routes.list_surveys(context, scope="owner", page=1, page_size=50)
    assert result["data"][0]["viewer_role"] == "owner"
    assert result["data"][0]["nama_kost"] == "Kost Aman"
    assert ("survey_requests", "eq", ("owner_id", 102)) in calls
    assert not any("auth-uuid" in str(call) for call in calls)


def test_all_survey_endpoints_require_a_bearer_token() -> None:
    client = TestClient(app)
    responses = [
        client.get("/api/v1/surveys"),
        client.get("/api/v1/surveys/slots", params={"kost_id": 301}),
        client.post("/api/v1/surveys/slots", json={"kost_id": 301, "starts_at": "2030-01-01T10:00:00Z", "ends_at": "2030-01-01T11:00:00Z"}),
        client.post("/api/v1/surveys", json={"kost_id": 301, "jadwal": "2030-01-01T10:00:00Z"}),
        client.get("/api/v1/surveys/eligibility/301"),
        client.patch("/api/v1/surveys/701", json={"status": "DIBATALKAN"}),
        client.post("/api/v1/surveys/check-in", json={"qr_token": "x" * 32}),
    ]
    assert [response.status_code for response in responses] == [401, 401, 401, 401, 401, 401, 401]


def test_review_submission_derives_identity_and_uses_privileged_fixed_rpc() -> None:
    calls = []

    class Rpc:
        def execute(self):
            return type("Result", (), {"data": [{
                "id": 801, "kost_id": 301, "nama_user": "Pencari", "rating": 5,
                "komentar": "Nyaman", "created_at": "now",
            }]})()

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(user={"id": "auth-uuid"}, database=Database(), app_user_id=101)
    result = review_routes.submit_review(
        review_routes.ReviewSubmit(rating=5, komentar="  Nyaman  "), 301, context,
    )
    assert result["data"]["rating"] == 5
    assert calls == [("submit_verified_stay_review", {
        "p_kost_id": 301, "p_rating": 5, "p_komentar": "Nyaman",
        "p_cleanliness_rating": None, "p_safety_rating": None,
        "p_accuracy_rating": None, "p_owner_response_rating": None,
    })]
    with pytest.raises(ValidationError):
        review_routes.ReviewSubmit.model_validate({"rating": 5, "user_id": 999, "nama_user": "spoof"})


def test_public_review_endpoint_projects_safe_fields_and_requires_approved_kost(monkeypatch) -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table
        def __getattr__(self, method):
            def record(*args, **kwargs):
                calls.append((self.table, method, args))
                return self
            return record
        def execute(self):
            rows = ([{"id": 301}] if self.table == "kosts" else [{
                "id": 801, "kost_id": 301, "rating": 5, "nama_user": "Pencari",
                "komentar": "Nyaman", "created_at": "now",
            }])
            return type("Result", (), {"data": rows})()

    database = type("Database", (), {"table": lambda _self, name: Query(name)})()
    monkeypatch.setattr(review_routes, "get_database_client", lambda: database)
    result = review_routes.list_public_reviews(301, page=1, page_size=20)
    assert result["data"][0]["rating"] == 5
    assert not any("user_id" in call[2] for call in calls if call[0] == "reviews")
    assert TestClient(app).put("/api/v1/reviews/301", json={"rating": 5}).status_code == 401


def test_survey_slots_hide_inactive_for_non_owners_and_verified_stay_eligibility() -> None:
    calls = []

    class Query:
        def __init__(self, table):
            self.table = table

        def __getattr__(self, method):
            def record(*args, **kwargs):
                calls.append((self.table, method, args))
                return self
            return record

        def execute(self):
            if self.table == "kosts":
                return type("Result", (), {"data": []})()
            if self.table == "bookings":
                return type("Result", (), {"data": [{"id": 901}]})()
            return type("Result", (), {"data": [{"id": 1, "kost_id": 301, "is_active": True}]})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    res = survey_routes.list_survey_slots(kost_id=301, include_inactive=False, context=context)
    assert res["data"][0]["is_active"] is True
    assert ("owner_survey_slots", "eq", ("is_active", True)) in calls

    with pytest.raises(Exception) as exc_info:
        survey_routes.list_survey_slots(kost_id=301, include_inactive=True, context=context)
    assert getattr(exc_info.value, "status_code", None) == 404

    elig = review_routes.verified_stay_review_eligibility(kost_id=301, context=context)
    assert elig == {"eligible": True}
    assert ("bookings", "in_", ("status", ["LUNAS", "SELESAI"])) in calls


def test_user_block_operations_derive_blocker_and_prevent_self_block() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table; self.filters = []; self.payload = None
        def select(self, columns): calls.append(("select", columns)); return self
        def eq(self, column, value): self.filters.append((column, value)); calls.append(("eq", column, value)); return self
        def limit(self, _value): return self
        def insert(self, payload): self.payload = payload; calls.append(("insert", payload)); return self
        def delete(self): calls.append(("delete",)); return self
        def execute(self):
            if self.table == "users":
                return type("Result", (), {"data": [{"id": 102}]})()
            if self.payload is not None:
                return type("Result", (), {"data": [{"id": 1, **self.payload}]})()
            return type("Result", (), {"data": []})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query(name)})(),
        app_user_id=101,
    )
    result = block_routes.block_user(102, context)
    assert result == {"blocked": True, "created": True}
    assert ("insert", {"blocker_id": 101, "blocked_id": 102}) in calls

    status_result = block_routes.read_block_status(102, context)
    assert status_result == {"blocked_by_me": False, "blocked_me": False}
    assert block_routes.unblock_user(102, context) == {"blocked": False}
    assert ("eq", "blocker_id", 101) in calls
    assert ("eq", "blocked_id", 102) in calls

    with pytest.raises(Exception) as error:
        block_routes.block_user(101, context)
    assert getattr(error.value, "status_code", None) == 422
    assert TestClient(app).get("/api/v1/me/blocks/102").status_code == 401


def test_public_owner_lookup_returns_only_limited_card_fields(monkeypatch) -> None:
    class Rpc:
        def execute(self):
            return type("Result", (), {"data": [{
                "id": 102, "name": "Owner", "role": "owner",
                "avatar_url": "https://example.test/avatar.jpg", "created_at": "now",
            }]})()
    class Database:
        def rpc(self, name, params):
            assert name == "get_public_kost_owner"
            assert params == {"p_owner_id": 102}
            return Rpc()
    monkeypatch.setattr(contact_routes, "get_database_client", lambda: Database())

    result = contact_routes.read_public_owner(102)

    assert result["data"] == {
        "id": "102", "nama": "Owner", "role": "owner",
        "avatar_url": "https://example.test/avatar.jpg", "created_at": "now",
        "is_active": True,
    }
    assert "email" not in result["data"]
    assert "no_hp" not in result["data"]


def test_chat_contact_lookup_is_bearer_protected_and_rls_scoped() -> None:
    class Query:
        def select(self, columns):
            assert columns == "id,name,role,avatar_url,created_at,is_active"
            return self
        def eq(self, column, value):
            assert (column, value) == ("id", 102)
            return self
        def limit(self, _count): return self
        def execute(self):
            return type("Result", (), {"data": [{"id": 102, "name": "Owner", "role": "owner", "is_active": True}]})()

    context = AuthenticatedContext(
        user={"id": "auth-uuid"},
        database=type("Database", (), {"table": lambda _self, name: Query() if name == "users" else None})(),
        app_user_id=101,
    )
    result = contact_routes.read_chat_contact(102, context)
    assert result["data"]["id"] == "102"
    assert "email" not in result["data"]
    assert TestClient(app).get("/api/v1/me/contacts/102").status_code == 401


def test_admin_report_queue_uses_verified_fields_and_bounded_pagination() -> None:
    calls = []

    class Query:
        def __init__(self, table): self.table = table
        def select(self, columns): calls.append(("select", columns)); return self
        def eq(self, column, value): calls.append(("eq", column, value)); return self
        def in_(self, column, values): calls.append(("in", self.table, column, values)); return self
        def order(self, column, **kwargs): calls.append(("order", column, kwargs)); return self
        def range(self, start, end): calls.append(("range", start, end)); return self
        def execute(self):
            if self.table == "reports":
                return type("Result", (), {"data": [
                    {"id": 601, "kost_id": 301, "reporter_id": 101},
                    {"id": 602, "kost_id": 302, "reporter_id": 102},
                ]})()
            if self.table == "kosts":
                return type("Result", (), {"data": [{"id": 301, "name": "Kost Uji"}]})()
            return type("Result", (), {"data": [{"id": 101, "name": "Pelapor Uji"}]})()

    class Database:
        def table(self, name):
            calls.append(("table", name))
            return Query(name)
        def rpc(self, name, params):
            calls.append(("rpc", name, params))
            return type("Rpc", (), {"execute": lambda _self: type("Result", (), {
                "data": [{"report_id": 601, "action_note": "Catatan admin"}]
            })()})()

    context = AuthenticatedContext(
        user={"id": "admin-auth-uuid"},
        database=Database(),
        app_user_id=900,
    )
    result = admin_report_routes.list_admin_reports(context, "BARU", None, None, 2, 1)

    assert result["data"] == [{
        "id": 601, "kost_id": 301, "reporter_id": 101,
        "kost_name": "Kost Uji", "reporter_name": "Pelapor Uji", "admin_action": "Catatan admin",
    }]
    assert result["pagination"]["has_more"] is True
    assert ("select", "id,kost_id,reporter_id,reason,description,status,created_at,updated_at") in calls
    assert ("eq", "status", "BARU") in calls
    assert ("range", 1, 2) in calls
    assert ("select", "id,name") in calls
    assert any(call[:3] == ("in", "kosts", "id") and set(call[3]) == {301} for call in calls)
    assert ("rpc", "list_report_moderation_actions", {"p_report_ids": [601]}) in calls
    assert TestClient(app).get("/api/v1/admin/reports").status_code == 401


def test_admin_pending_report_count_uses_exact_rls_counts() -> None:
    calls = []

    class Query:
        def __init__(self): self.report_status = None
        def select(self, columns, **kwargs):
            calls.append(("select", columns, kwargs))
            return self
        def eq(self, column, value):
            calls.append(("eq", column, value))
            self.report_status = value
            return self
        def execute(self):
            return type("Result", (), {"count": {"BARU": 4, "DITINJAU": 3}[self.report_status]})()

    context = AuthenticatedContext(
        user={"id": "admin-auth"},
        database=type("Database", (), {"table": lambda _self, _name: Query()})(),
        app_user_id=900,
    )
    app.dependency_overrides[admin_report_routes.get_admin_context] = lambda: context
    try:
        response = TestClient(app).get("/api/v1/admin/reports/pending-count")
    finally:
        app.dependency_overrides.pop(admin_report_routes.get_admin_context, None)

    assert response.status_code == 200
    assert response.json() == {
        "pending_count": 7,
        "counts_by_status": {"BARU": 4, "DITINJAU": 3},
        "scope": "visible_to_authenticated_staff_under_rls",
    }
    assert calls == [
        ("select", "id", {"count": "exact", "head": True}),
        ("eq", "status", "BARU"),
        ("select", "id", {"count": "exact", "head": True}),
        ("eq", "status", "DITINJAU"),
    ]
    assert TestClient(app).get("/api/v1/admin/reports/pending-count").status_code == 401


def test_admin_report_review_uses_fixed_rpc_without_client_actor() -> None:
    calls = []

    class Rpc:
        def execute(self): return type("Result", (), {"data": None})()

    class Database:
        def rpc(self, name, params):
            calls.append((name, params))
            return Rpc()

    context = AuthenticatedContext(user={"id": "admin-auth"}, database=Database(), app_user_id=900)
    result = admin_report_routes.review_admin_report(
        admin_report_routes.ReportReview(status="SELESAI", admin_action="Alamat dikoreksi"),
        501,
        context,
    )
    assert result == {"reviewed": True}
    assert calls == [(
        "review_kost_report",
        {"p_report_id": 501, "p_status": "SELESAI", "p_action_note": "Alamat dikoreksi"},
    )]
    with pytest.raises(ValidationError):
        admin_report_routes.ReportReview.model_validate({
            "status": "SELESAI", "reporter_id": 101, "moderator_id": 102,
        })
    assert TestClient(app).patch(
        "/api/v1/admin/reports/501", json={"status": "SELESAI"}
    ).status_code == 401


def test_developer_portal_shows_live_routes_and_migration_scope() -> None:
    response = TestClient(app).get("/")

    assert response.status_code == 200
    assert "DEVELOPER PORTAL" in response.text
    assert "/api/v1/me" in response.text
    assert "Cakupan tiga aplikasi" in response.text
    assert "API PARSIAL" in response.text
    assert "Rute moderasi baca memakai ID hasil identity bridge" in response.text
    assert "migration/RLS perlu diterapkan dan diuji di production" in response.text
    assert "Rute cek favorit belum siap sampai identity bridge tersedia" not in response.text
    assert "/api/v1/me/unread-messages" in response.text
    assert "/api/v1/favorites/availability" in response.text
    assert "/api/v1/me/owner-stats/favorites" in response.text
    assert "/api/v1/me/owner-kosts/{kost_id}/resubmit" in response.text
    assert "/api/v1/me/owner-kosts/{kost_id}/status" in response.text
    assert "/api/v1/admin/kosts/{kost_id}/status" in response.text
    assert "/api/v1/admin/reports/pending-count" in response.text
    assert "Kontrak aktif: 74 operasi" in response.text


def test_openapi_exposes_explicit_admin_auth_routes_only() -> None:
    paths = TestClient(app).get("/openapi.json").json()["paths"]

    assert paths["/api/v1/admin/auth/login"].keys() == {"post"}
    assert paths["/api/v1/admin/auth/user"].keys() == {"get"}
    assert paths["/api/v1/admin/auth/logout"].keys() == {"post"}
    assert paths["/api/v1/admin/auth/password"].keys() == {"post"}
    assert paths["/api/v1/admin/auth/sessions/revoke-others"].keys() == {"post"}
    assert paths["/api/v1/analytics/events"].keys() == {"post"}
    assert paths["/api/v1/admin/analytics/crashes"].keys() == {"get"}
    assert paths["/api/v1/me/crash-reports"].keys() == {"post"}
    assert paths["/api/v1/admin/analytics/funnel"].keys() == {"get"}
    assert paths["/api/v1/me/profile"].keys() == {"get", "put", "patch"}
    assert paths["/api/v1/me/owner-verification"].keys() == {"get", "post"}
    assert paths["/api/v1/me/owner-kosts"].keys() == {"get", "post"}
    assert paths["/api/v1/me/owner-kosts/{kost_id}/resubmit"].keys() == {"post"}
    assert paths["/api/v1/me/owner-kosts/{kost_id}/status"].keys() == {"patch"}
    assert paths["/api/v1/admin/kosts/{kost_id}/status"].keys() == {"patch"}
    assert paths["/api/v1/me/owner-stats/favorites"].keys() == {"get"}
    assert paths["/api/v1/me/unread-messages"].keys() == {"get"}
    assert paths["/api/v1/admin/owner-verifications"].keys() == {"get"}
    assert paths["/api/v1/admin/owner-verifications/{application_id}"].keys() == {"patch"}
    assert paths["/api/v1/favorites/{kost_id}"].keys() == {"get", "post", "delete"}
    assert paths["/api/v1/favorites/availability"].keys() == {"get"}
    assert paths["/api/v1/admin/kosts"].keys() == {"get", "post"}
    assert paths["/api/v1/admin/kosts/{kost_id}"].keys() == {"get", "patch", "delete"}
    assert paths["/api/v1/admin/users"].keys() == {"get"}
    assert paths["/api/v1/admin/users/{user_id}"].keys() == {"get", "patch", "delete"}
    assert paths["/api/v1/admin/overview"].keys() == {"get"}
    assert paths["/api/v1/admin/ads"].keys() == {"get", "post"}
    assert paths["/api/v1/admin/ads/{ad_id}"].keys() == {"patch", "delete"}
    assert paths["/api/v1/chats"].keys() == {"get", "post"}
    assert paths["/api/v1/chats/{chat_id}"].keys() == {"get"}
    assert paths["/api/v1/chats/{chat_id}/messages"].keys() == {"get", "post"}
    assert paths["/api/v1/chats/{chat_id}/read"].keys() == {"patch"}
    assert paths["/api/v1/reports"].keys() == {"post"}
    assert paths["/api/v1/me/user-reports/{chat_id}"].keys() == {"post"}
    assert paths["/api/v1/admin/reports"].keys() == {"get"}
    assert paths["/api/v1/admin/reports/pending-count"].keys() == {"get"}
    assert paths["/api/v1/admin/reports/{report_id}"].keys() == {"patch"}
    assert paths["/api/v1/admin/search"].keys() == {"get"}
    assert paths["/api/v1/me/activity-logs"].keys() == {"post"}
    assert paths["/api/v1/admin/activity-logs"].keys() == {"get"}
    assert paths["/api/v1/me/avatar"].keys() == {"post"}
    assert paths["/api/v1/me/blocks/{other_user_id}"].keys() == {"get", "post", "delete"}
    assert paths["/api/v1/public/owners/{owner_id}"].keys() == {"get"}
    assert paths["/api/v1/me/contacts/{user_id}"].keys() == {"get"}
    assert paths["/api/v1/surveys"].keys() == {"get", "post"}
    assert paths["/api/v1/surveys/slots"].keys() == {"get", "post"}
    assert paths["/api/v1/surveys/slots/{slot_id}"].keys() == {"patch"}
    assert paths["/api/v1/surveys/eligibility/{kost_id}"].keys() == {"get"}
    assert paths["/api/v1/surveys/{survey_id}"].keys() == {"patch"}
    assert paths["/api/v1/surveys/check-in"].keys() == {"post"}
    assert paths["/api/v1/reviews/{kost_id}"].keys() == {"get", "put"}
    assert paths["/api/v1/reviews/{kost_id}/eligibility"].keys() == {"get"}


def test_owner_verification_unverified_default_persists_and_syncs_to_admin_and_profile() -> None:
    class DuplicateError(Exception):
        code = "23505"

    class NotFoundError(Exception):
        code = "P0002"

    user_row = {
        "id": 101,
        "email": "pemilik.baru@example.test",
        "name": "Pemilik Baru",
        "role": "user",
        "no_hp": "+6281234567890",
        "phone": None,
        "avatar_url": None,
        "bio": None,
        "is_active": True,
        "verification_status": "unverified",
        "catatan_revisi": None,
        "status": "active",
        "pengajuan_at": None,
        "ktp_path": None,
        "auth_provider": "EMAIL",
        "created_at": "2026-11-04T00:00:00Z",
    }

    class Query:
        def __init__(self, table):
            self.table = table
            self.filters = {}
            self.pending_update = None

        def select(self, _columns):
            return self

        def eq(self, column, value):
            self.filters[column] = value
            return self

        def in_(self, column, values):
            self.filters[column] = list(values)
            return self

        def order(self, *_args, **_kwargs):
            return self

        def range(self, *_args):
            return self

        def limit(self, *_args):
            return self

        def update(self, payload):
            self.pending_update = payload
            return self

        def execute(self):
            if self.table == "owner_verification_applications":
                return type("Result", (), {"data": []})()
            if self.pending_update is not None:
                user_row.update(self.pending_update)
                return type("Result", (), {"data": [dict(user_row)]})()
            if "verification_status" in self.filters and user_row["verification_status"] != self.filters["verification_status"]:
                return type("Result", (), {"data": []})()
            if "status" in self.filters and user_row["status"] != self.filters["status"]:
                return type("Result", (), {"data": []})()
            return type("Result", (), {"data": [dict(user_row)]})()

    class Database:
        def rpc(self, name, _params=None):
            if name == "submit_owner_verification_application":
                return type("Rpc", (), {"execute": lambda _self: (_ for _ in ()).throw(DuplicateError())})()
            if name == "review_owner_verification_application":
                return type("Rpc", (), {"execute": lambda _self: (_ for _ in ()).throw(NotFoundError())})()
            raise AssertionError(f"unexpected rpc {name}")

        def table(self, name):
            return Query(name)

    applicant_ctx = AuthenticatedContext(user={"id": "auth-101"}, database=Database(), app_user_id=101)
    admin_ctx = AuthenticatedContext(user={"id": "auth-admin"}, database=Database(), app_user_id=900)

    note = "[verifikasi-properti] Kode: CKK-9999 | Nama Kost: Kost Harmoni | Alamat: Jl. Merdeka No. 1 | WA: +6281234567890"
    submit_res = owner_verification_routes.submit_owner_verification(
        owner_verification_routes.OwnerVerificationSubmission(submission_note=note),
        applicant_ctx,
    )
    assert submit_res == {"submitted": True}
    assert user_row["status"] == "pending_owner"
    assert user_row["ktp_path"] == note

    profile_res = profile_routes.read_my_profile(applicant_ctx)
    assert profile_res["data"]["verification_status"] == "PENDING"

    queue_res = admin_owner_verification_routes.list_owner_verifications(admin_ctx, "PENDING", 1, 20)
    assert len(queue_res["data"]) == 1
    assert queue_res["data"][0]["id"] == 101
    assert queue_res["data"][0]["submission_note"] == note
    assert queue_res["data"][0]["owner"]["verification_status"] == "PENDING"

    reject_res = admin_owner_verification_routes.review_owner_verification(
        admin_owner_verification_routes.OwnerVerificationReview(
            status="REJECTED", review_note="Foto kode verifikasi belum terlihat jelas"
        ),
        101,
        admin_ctx,
    )
    assert reject_res == {"reviewed": True}
    assert user_row["verification_status"] == "REJECTED"
    assert user_row["role"] == "user"
    assert user_row["catatan_revisi"] == "Foto kode verifikasi belum terlihat jelas"

    profile_after_reject = profile_routes.read_my_profile(applicant_ctx)
    assert profile_after_reject["data"]["verification_status"] == "REJECTED"
    assert profile_after_reject["data"]["role"] == "user"
    assert profile_after_reject["data"]["catatan_revisi"] == "Foto kode verifikasi belum terlihat jelas"
