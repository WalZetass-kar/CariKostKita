"""Batas 1000 baris per file & insert per batch.

Dua hal yang dijaga:
- file dengan lebih dari 1000 baris ditolak;
- 1000 baris tetap diproses dengan beberapa permintaan insert, bukan
  1000 permintaan (yang akan melewati batas durasi Vercel).
"""

from __future__ import annotations

import base64

from fastapi.testclient import TestClient

from app.admin_bulk_import import MAX_IMPORT_ROWS, MAX_INSERT_BATCH
from app.auth import AuthenticatedContext
from main import app
from test_admin_bulk_import import MockDatabase

HEADER = (
    "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,"
    "kamar_tersedia,fasilitas,no_whatsapp\n"
)


def _client():
    from app.admin_auth import get_admin_management_context

    mock_db = MockDatabase()
    admin_context = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    app.dependency_overrides[get_admin_management_context] = lambda: admin_context
    return TestClient(app), mock_db


def _csv(rows: int) -> str:
    body = HEADER
    for i in range(rows):
        body += "Kos Batch {:04d},PUTRI,Jl. Batch No. {:04d},Tampan,750000,6,2,AC,08123456789\n".format(
            i, i
        )
    return body


def test_batas_1000_baris_diterima():
    assert MAX_IMPORT_ROWS == 1000
    client, _db = _client()
    try:
        b64 = base64.b64encode(_csv(1000).encode()).decode()
        resp = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "data_kos.csv", "file_base64": b64},
        )
        assert resp.status_code == 200, resp.text[:300]
        data = resp.json()
        assert data["summary"]["total_rows"] == 1000
        assert data["summary"]["invalid_rows"] == 0
        assert len(data["batch_payload"]) == 1000
    finally:
        app.dependency_overrides.clear()


def test_lebih_dari_1000_baris_ditolak():
    client, _db = _client()
    try:
        b64 = base64.b64encode(_csv(1001).encode()).decode()
        resp = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "data_kos.csv", "file_base64": b64},
        )
        assert resp.status_code == 400
        assert "1000" in resp.text
    finally:
        app.dependency_overrides.clear()


def test_commit_1000_baris_memakai_insert_per_batch():
    """1000 baris harus jadi beberapa permintaan, bukan 1000."""
    client, mock_db = _client()
    try:
        b64 = base64.b64encode(_csv(1000).encode()).decode()
        preview = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "data_kos.csv", "file_base64": b64},
        ).json()

        # Hitung permintaan insert yang benar-benar dikirim.
        calls = {"kosts": 0, "rooms": 0}

        original_table = mock_db.table

        def counting_table(name):
            table = original_table(name)
            original_insert = table.insert

            def insert(payload):
                calls[name] = calls.get(name, 0) + 1
                return original_insert(payload)

            table.insert = insert
            return table

        mock_db.table = counting_table

        resp = client.post(
            "/api/v1/admin/kosts/import/commit",
            json={
                "batch_rows": preview["batch_payload"],
                "duplicate_action": "skip",
                "file_name": "data_kos.csv",
            },
        )
        assert resp.status_code == 200, resp.text[:300]
        body = resp.json()
        assert body["summary"]["inserted_count"] == 1000
        assert body["summary"]["failed_count"] == 0
        # 1000 baris / 200 per batch = 5 permintaan insert kost
        assert calls["kosts"] == 5, calls
        # kamar disisipkan per batch juga
        assert calls["rooms"] <= 6, calls
        # +1 baris seed bawaan mock
        assert len(mock_db.state["kosts"]) == 1001
        assert len(mock_db.state["rooms"]) == 1000
    finally:
        app.dependency_overrides.clear()


def test_batas_batch_konstan_200():
    assert MAX_INSERT_BATCH == 200


def test_update_duplikat_melaporkan_meta_baris_yang_benar():
    """Setiap baris update harus melaporkan nama & nomor barisnya sendiri."""
    client, mock_db = _client()
    try:
        # Dua baris duplikat dari data yang sudah ada di mock (Kos Flamboyan).
        body = HEADER + (
            "Kos Flamboyan,PUTRI,Jl. Tuah Karya No. 2,Tuah Madani,900000,4,1,AC,08123456789\n"
            "Kos Flamboyan,PUTRA,Jl. Tuah Karya No. 2,Tuah Madani,950000,5,2,AC,08123456789\n"
        )
        b64 = base64.b64encode(body.encode()).decode()
        preview = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "duplikat.csv", "file_base64": b64},
        ).json()
        assert preview["summary"]["duplicate_rows"] == 2, preview["summary"]

        resp = client.post(
            "/api/v1/admin/kosts/import/commit",
            json={
                "batch_rows": preview["batch_payload"],
                "duplicate_action": "update",
                "file_name": "duplikat.csv",
            },
        )
        assert resp.status_code == 200, resp.text[:300]
        body = resp.json()
        assert body["summary"]["updated_count"] == 2, body["summary"]
        updated = [r for r in body["items"] if r["status"] == "UPDATED"]
        assert len(updated) == 2
        # nama & nomor baris harus berbeda sesuai baris masing-masing
        assert {r["row_num"] for r in updated} == {2, 3}, updated
    finally:
        app.dependency_overrides.clear()


def test_kamar_mengikuti_tipe_kost_per_baris():
    """room_type tiap kamar harus mengikuti tipe kost baris tsb (bukan hardcode)."""
    client, mock_db = _client()
    try:
        body = HEADER + (
            "Kos Putri A,PUTRI,Jl. Putri No. 1,Tampan,700000,3,1,AC,08123456789\n"
            "Kos Putra B,PUTRA,Jl. Putra No. 2,Tampan,800000,3,1,AC,08123456789\n"
        )
        b64 = base64.b64encode(body.encode()).decode()
        preview = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "tipe.csv", "file_base64": b64},
        ).json()
        resp = client.post(
            "/api/v1/admin/kosts/import/commit",
            json={
                "batch_rows": preview["batch_payload"],
                "duplicate_action": "skip",
                "file_name": "tipe.csv",
            },
        )
        assert resp.status_code == 200, resp.text[:300]
        rooms = mock_db.state["rooms"]
        assert len(rooms) == 2, rooms
        by_kost = {r["kost_id"]: r for r in rooms}
        kost_types = {
            k["id"]: k["gender_type"] for k in mock_db.state["kosts"] if k["id"] in by_kost
        }
        for kost_id, room in by_kost.items():
            assert room["room_type"] == kost_types[kost_id], (room, kost_types[kost_id])
        assert {r["room_type"] for r in rooms} == {"PUTRI", "PUTRA"}
    finally:
        app.dependency_overrides.clear()
