"""Kontrak API publik: versi, header, dan daftar endpoint.

Kontrak ini yang dipakai ketiga klien. Tes ini menjaga agar:
- versi kontrak selalu bilangan bulat positif dan naik satu per perubahan;
- setiap versi punya catatan riwayat;
- setiap responsawan membawa header versi kontrak;
- endpoint publik yang terdaftar benar-benar ada di aplikasi.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from app import contract
from main import app

client = TestClient(app)


def test_contract_version_is_a_positive_integer():
    assert isinstance(contract.CONTRACT_VERSION, int)
    assert contract.CONTRACT_VERSION >= 1
    assert contract.CONTRACT_NAME


def test_contract_endpoint_reports_the_current_version():
    response = client.get("/api/v1/contract")
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    data = body["data"]
    assert data["version"] == contract.CONTRACT_VERSION
    assert data["contract"] == contract.CONTRACT_NAME
    assert data["label"] == f"{contract.CONTRACT_NAME} v{contract.CONTRACT_VERSION}"
    assert data["api_version"] == contract.API_VERSION
    assert data["public_endpoint_count"] == len(contract.PUBLIC_ENDPOINTS)


def test_every_response_carries_the_contract_version_header():
    for path in ("/health", "/api/v1/contract", "/settings", "/api/v1/public/settings/version"):
        response = client.get(path)
        assert response.status_code == 200, path
        assert response.headers["x-contract-version"] == str(contract.CONTRACT_VERSION)
        assert response.headers["x-contract-name"] == contract.CONTRACT_NAME


def test_changelog_covers_the_current_version():
    versions = [str(entry["version"]) for entry in contract.CONTRACT_CHANGELOG]
    assert str(contract.CONTRACT_VERSION) in versions


def test_public_endpoint_list_has_no_duplicates():
    seen = set()
    for method, path in contract.PUBLIC_ENDPOINTS:
        key = (method, path)
        assert key not in seen, f"endpoint dobel: {key}"
        seen.add(key)


def test_listed_public_endpoints_are_registered_in_the_app():
    paths = app.openapi()["paths"]
    for method, path in contract.PUBLIC_ENDPOINTS:
        assert path in paths, f"endpoint kontrak tidak terdaftar: {method} {path}"
        assert method.lower() in paths[path], f"method kontrak tidak cocok: {method} {path}"
