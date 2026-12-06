"""Unit tests for public kost search and filtering endpoints."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app import kosts as kost_routes
from main import app


class MockQuery:
    def __init__(self, data=None):
        self.calls = []
        self._data = data if data is not None else []

    def __getattr__(self, method):
        def record(*args, **kwargs):
            self.calls.append((method, args, kwargs))
            return self
        return record

    def execute(self):
        return type("Result", (), {"data": list(self._data)})()


def test_public_kost_price_and_facilities_filtering(monkeypatch):
    test_rows = [
        {
            "id": "k1",
            "name": "Kost Flamboyan Indah",
            "district": "Bukit Raya",
            "gender_type": "PUTRI",
            "facilities": ["AC", "WiFi", "Kamar Mandi Dalam"],
            "rooms": [{"price": 800000, "room_type": "Standard", "status": "TERSEDIA"}],
            "rating_avg": 4.5,
        },
        {
            "id": "k2",
            "name": "Kost Mawar Mewah",
            "district": "Marpoyan Damai",
            "gender_type": "PUTRI",
            "facilities": ["AC", "WiFi"],
            "rooms": [{"price": 1500000, "room_type": "VIP", "status": "TERSEDIA"}],
            "rating_avg": 4.9,
        },
        {
            "id": "k3",
            "name": "Kost Melati Murah",
            "district": "Sukajadi",
            "gender_type": "PUTRA",
            "facilities": ["Kipas Angin"],
            "rooms": [{"price": 400000, "room_type": "Ekonomi", "status": "TERSEDIA"}],
            "rating_avg": 3.8,
        },
    ]

    mock_q = MockQuery(data=test_rows)
    class Client:
        def table(self, name):
            assert name == "kosts"
            return mock_q

    monkeypatch.setattr(kost_routes, "get_database_client", lambda: Client())

    # 1. Test Price filter: min 500k, max 1jt
    client = TestClient(app)
    res = client.get("/api/v1/kost?harga_min=500000&harga_max=1000000")
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data) == 1
    assert data[0]["id"] == "k1"
    assert data[0]["harga"] == 800000
    assert data[0]["price"] == 800000

    # 2. Test Facilities filter: "Kamar Mandi Dalam"
    res = client.get("/api/v1/kost?fasilitas=Kamar Mandi Dalam")
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data) == 1
    assert data[0]["id"] == "k1"

    # 3. Test Sorting: TERMURAH
    res = client.get("/api/v1/kost?sort=TERMURAH")
    assert res.status_code == 200
    data = res.json()["data"]
    prices = [item["harga"] for item in data]
    assert prices == [400000, 800000, 1500000]

    # 4. Test Sorting: TERMAHAL
    res = client.get("/api/v1/kost?sort=TERMAHAL")
    assert res.status_code == 200
    data = res.json()["data"]
    prices = [item["harga"] for item in data]
    assert prices == [1500000, 800000, 400000]

    # 5. Test Multi-field keyword query calls .or_
    res = client.get("/api/v1/kost?q=Bukit")
    assert res.status_code == 200
    assert any(call[0] == "or_" for call in mock_q.calls)

    # 6. Test top_facilities extraction and prioritization
    res = client.get("/api/v1/kost?harga_min=500000&harga_max=1000000")
    assert res.status_code == 200
    item = res.json()["data"][0]
    assert "top_facilities" in item
    assert len(item["top_facilities"]) <= 3
    # "Kamar Mandi Dalam" has priority over "AC", "WiFi"
    assert "Kamar Mandi Dalam" in item["top_facilities"]
    assert "AC" in item["top_facilities"]

