import pytest
from fastapi.testclient import TestClient

from app.auth import AuthenticatedContext, get_authenticated_context
from main import app

client = TestClient(app)


def test_create_roommate_requires_auth():
    payload = {
        "name": "Budi Santoso",
        "campus": "UNRI Panam",
        "gender": "PUTRA",
        "budget": 450000,
        "target_area": "Jl. Bangkinang - Panam",
        "description": "Mencari teman sekamar untuk hemat sewa kost bulanan.",
        "contact_whatsapp": "081234567890",
    }
    res = client.post("/api/v1/roommates", json=payload)
    assert res.status_code == 401


def test_create_roommate_post():
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": "99", "email": "budi@example.com"},
        database=None,
        access_token="test-token",
        app_user_id=99,
    )
    try:
        payload = {
            "name": "Budi Santoso",
            "campus": "UNRI Panam",
            "faculty": "Fakultas Pertanian",
            "gender": "PUTRA",
            "budget": 450000,
            "target_area": "Jl. Bangkinang - Panam",
            "room_type": "Kamar Mandi Dalam",
            "description": "Mencari teman sekamar untuk hemat sewa kost bulanan.",
            "contact_whatsapp": "081234567890",
        }
        res = client.post("/api/v1/roommates", json=payload)
        assert res.status_code == 201
        created = res.json()["data"]
        assert created["name"] == "Budi Santoso"
        assert created["contact_whatsapp"] == "6281234567890"
        assert created["user_id"] == 99

        # Verify readable in list
        check = client.get(f"/api/v1/roommates/{created['id']}")
        assert check.status_code == 200
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_list_roommates_public():
    res = client.get("/api/v1/roommates")
    assert res.status_code == 200
    body = res.json()
    assert "data" in body
    assert len(body["data"]) > 0
    assert "pagination" in body


def test_list_roommates_filter_campus():
    res = client.get("/api/v1/roommates?campus=UNRI")
    assert res.status_code == 200
    body = res.json()
    assert all("UNRI" in item["campus"] for item in body["data"])


def test_list_roommates_filter_gender():
    res = client.get("/api/v1/roommates?gender=PUTRI")
    assert res.status_code == 200
    body = res.json()
    assert all(item["gender"] == "PUTRI" for item in body["data"])


def test_get_roommate_detail():
    res = client.get("/api/v1/roommates/rm-unri-01")
    assert res.status_code == 200
    body = res.json()
    assert body["data"]["name"] == "Rian Pratama"
    assert body["data"]["budget"] == 450000
