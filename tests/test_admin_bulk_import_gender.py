"""Tipe kost kosong tidak lagi memblokir impor bulk kost.

Tujuan: volume data yang masuk lebih penting daripada memaksa admin
mengisi kolom gender. Baris dengan tipe kosong atau tidak dikenal diisi
CAMPUR (menerima penghuni putra maupun putri) dan tetap diimpor; hanya
ditandai sebagai peringatan.
"""

from __future__ import annotations

import base64

from fastapi.testclient import TestClient

from app.auth import AuthenticatedContext
from main import app
from test_admin_bulk_import import MockDatabase


def _client_with_admin():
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


def _preview(client, csv_data: str):
    b64 = base64.b64encode(csv_data.encode("utf-8")).decode("ascii")
    resp = client.post(
        "/api/v1/admin/kosts/import/preview",
        json={"file_name": "data_kos.csv", "file_base64": b64},
    )
    assert resp.status_code == 200
    return resp.json()


def test_missing_tipe_kost_is_defaulted_to_campur_and_still_imported():
    client, _db = _client_with_admin()
    try:
        csv_data = (
            "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,kamar_tersedia,fasilitas,no_whatsapp\n"
            "Kos Tanpa Tipe,,Jl. Tanpa Tipe No. 1,Tampan,750000,8,2,AC,08123456789\n"
        )
        data = _preview(client, csv_data)
        summary = data["summary"]
        assert summary["total_rows"] == 1
        assert summary["invalid_rows"] == 0, data["errors"]
        assert summary["valid_rows"] == 1
        assert data.get("defaulted_tipe_count") == 1
        assert data.get("warnings"), "peringatan harus dilaporkan"
        assert "CAMPUR" in data["warnings"][0]["message"]

        row = data["batch_payload"][0]
        assert row["tipe_kost"] == "CAMPUR"
        assert row.get("tipe_kost_defaulted") is True
    finally:
        app.dependency_overrides.clear()


def test_unknown_tipe_kost_is_defaulted_to_campur_and_still_imported():
    client, _db = _client_with_admin()
    try:
        csv_data = (
            "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,kamar_tersedia,fasilitas,no_whatsapp\n"
            "Kos Tipe Aneh,XYZ,Jl. Aneh No. 2,Tampan,750000,8,2,AC,08123456789\n"
        )
        data = _preview(client, csv_data)
        assert data["summary"]["invalid_rows"] == 0, data["errors"]
        assert data["summary"]["valid_rows"] == 1
        assert data["batch_payload"][0]["tipe_kost"] == "CAMPUR"
        assert data["batch_payload"][0].get("tipe_kost_asal") == "XYZ"
    finally:
        app.dependency_overrides.clear()


def test_explicit_tipe_kost_is_kept_as_is():
    client, _db = _client_with_admin()
    try:
        csv_data = (
            "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,kamar_tersedia,fasilitas,no_whatsapp\n"
            "Kos Putri,Jl. Putri No. 3,Tampan,750000,8,2,AC,08123456789\n"
        )
        # kolom tipe kosong pada baris ini sengaja dikosongkan di column B
        csv_data = csv_data.replace(
            "Kos Putri,Jl. Putri No. 3", "Kos Putri,PUTRI,Jl. Putri No. 3"
        )
        data = _preview(client, csv_data)
        assert data["summary"]["valid_rows"] == 1
        assert data["batch_payload"][0]["tipe_kost"] == "PUTRI"
        assert not data["batch_payload"][0].get("tipe_kost_defaulted")
        assert data.get("defaulted_tipe_count") == 0
    finally:
        app.dependency_overrides.clear()
