"""Verify production mode hides interactive API docs, OpenAPI schema, and dev portal."""

from fastapi.testclient import TestClient

from app.config import get_settings
from main import create_app


def test_production_locks_docs_openapi_and_root_portal(monkeypatch) -> None:
    monkeypatch.setenv("ENVIRONMENT", "production")
    get_settings.cache_clear()
    try:
        prod_app = create_app()
        client = TestClient(prod_app)

        assert client.get("/docs").status_code == 404
        assert client.get("/redoc").status_code == 404
        assert client.get("/openapi.json").status_code == 404

        root_res = client.get("/")
        assert root_res.status_code == 200
        assert root_res.json() == {"service": "carikostkita-api", "status": "ok"}

        health_res = client.get("/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "ok"
    finally:
        monkeypatch.delenv("ENVIRONMENT", raising=False)
        get_settings.cache_clear()
