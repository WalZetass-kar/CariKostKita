"""Automated unit and integration test suite for CariKostKita Admin Bulk Import."""

from __future__ import annotations

import base64
import io
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.admin_bulk_import import (
    clean_phone_number,
    generate_template_csv,
    generate_template_xlsx,
    normalize_kecamatan,
    parse_csv_bytes,
    parse_photo_field,
    parse_xlsx_bytes,
    sanitize_formula_injection,
)
from app.auth import AuthenticatedContext
from app.config import get_settings
from main import app


def test_sanitize_formula_injection():
    assert sanitize_formula_injection("=1+1") == "'=1+1"
    assert sanitize_formula_injection("+cmd|' /C calc'!A0") == "'+cmd|' /C calc'!A0"
    assert sanitize_formula_injection("-2*5") == "'-2*5"
    assert sanitize_formula_injection("@SUM(1,2)") == "'@SUM(1,2)"
    assert sanitize_formula_injection("Kos Melati") == "Kos Melati"
    assert sanitize_formula_injection(123) == 123


def test_clean_phone_number():
    assert clean_phone_number("081234567890") == "081234567890"
    assert clean_phone_number("6281234567890") == "081234567890"
    assert clean_phone_number("+62 812-3456-7890") == "081234567890"
    assert clean_phone_number("81234567890") == "081234567890"
    assert clean_phone_number("") == ""


def test_normalize_kecamatan():
    assert normalize_kecamatan("Tampan") == "Tampan / Binawidya"
    assert normalize_kecamatan("Binawidya") == "Tampan / Binawidya"
    assert normalize_kecamatan("marpoyan damai") == "Marpoyan Damai"
    assert normalize_kecamatan("Tuah Madani") == "Tuah Madani"
    assert normalize_kecamatan("Unknown Area") == "Unknown Area"


def test_generate_template_csv():
    csv_content = generate_template_csv()
    assert "nama_kost" in csv_content
    assert "tipe_kost" in csv_content
    assert "harga_bulanan" in csv_content
    assert "alamat" in csv_content
    assert "[CONTOH]" in csv_content


def test_generate_template_xlsx():
    xlsx_bytes = generate_template_xlsx()
    assert len(xlsx_bytes) > 1000
    # Parse back the generated xlsx
    rows = parse_xlsx_bytes(xlsx_bytes)
    assert len(rows) >= 2


def test_parse_csv_bytes():
    raw_csv = (
        "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,kamar_tersedia\n"
        "Kos Cendana,PUTRI,Jl. Subrantas No. 10,Tampan,750000,10,3\n"
        "Kos Rajawali,PUTRA,Jl. Garuda No. 4,Marpoyan Damai,600000,8,2\n"
    ).encode("utf-8")
    rows = parse_csv_bytes(raw_csv)
    assert len(rows) == 2
    assert rows[0]["nama_kost"] == "Kos Cendana"
    assert rows[0]["tipe_kost"] == "PUTRI"
    assert rows[1]["nama_kost"] == "Kos Rajawali"
    assert rows[1]["total_kamar"] == "8"


def test_parse_csv_bytes_semicolon():
    raw_csv = (
        "nama_kost;tipe_kost;alamat;kecamatan;harga_bulanan;total_kamar;kamar_tersedia\n"
        "Kos Melati;PUTRI;Jl. Bina Krida No. 18, Panam;Tampan;850000;10;2\n"
    ).encode("utf-8")
    rows = parse_csv_bytes(raw_csv)
    assert len(rows) == 1
    assert rows[0]["nama_kost"] == "Kos Melati"
    assert rows[0]["tipe_kost"] == "PUTRI"
    assert rows[0]["alamat"] == "Jl. Bina Krida No. 18, Panam"


class MockQueryResult:
    def __init__(self, data=None):
        self.data = data or []

    def execute(self):
        return self


class MockTable:
    def __init__(self, name: str, state: dict[str, list[dict[str, Any]]]):
        self.name = name
        self.state = state
        self._select_cols = "*"
        self._filters = []
        self._limit = None
        self._update_payload = None

    def select(self, cols, count=None):
        self._select_cols = cols
        return self

    def eq(self, col, val):
        self._filters.append((col, "eq", val))
        return self

    def in_(self, col, vals):
        self._filters.append((col, "in", vals))
        return self

    def ilike(self, col, val):
        self._filters.append((col, "ilike", val))
        return self

    def limit(self, n):
        self._limit = n
        return self

    def insert(self, payload):
        if isinstance(payload, list):
            # PostgREST mengembalikan seluruh baris yang disisipkan.
            inserted = []
            for item in payload:
                item_copy = dict(item)
                item_copy["id"] = len(self.state.setdefault(self.name, [])) + 1
                self.state[self.name].append(item_copy)
                inserted.append(item_copy)
            return MockQueryResult(data=inserted)
        item_copy = dict(payload)
        item_copy["id"] = len(self.state.setdefault(self.name, [])) + 1
        self.state[self.name].append(item_copy)
        return MockQueryResult(data=[item_copy])

    def update(self, payload):
        self._update_payload = payload
        return self

    def execute(self):
        rows = list(self.state.get(self.name, []))
        for col, op, val in self._filters:
            if op == "eq":
                rows = [r for r in rows if str(r.get(col)) == str(val)]
            elif op == "in":
                rows = [r for r in rows if r.get(col) in val or str(r.get(col)) in [str(v) for v in val]]
            elif op == "ilike":
                rows = [r for r in rows if val.lower() in str(r.get(col, "")).lower()]
        if self._update_payload:
            for r in rows:
                r.update(self._update_payload)
            return MockQueryResult(data=[self._update_payload])
        if self._limit:
            rows = rows[:self._limit]
        return MockQueryResult(data=rows)


class MockDatabase:
    def __init__(self):
        self.state = {
            "users": [
                {"id": 101, "email": "admin@carikostkita.id", "name": "Super Admin", "role": "developer", "is_active": True},
                {"id": 102, "email": "pencari@gmail.com", "name": "Pencari Biasa", "role": "pencari", "is_active": True},
            ],
            "kosts": [
                {"id": 1, "name": "Kos Flamboyan", "address": "Jl. Tuah Karya No. 2", "district": "Tuah Madani", "owner_id": 101},
            ],
            "rooms": [],
            "activity_logs": [],
        }

    def table(self, name: str):
        return MockTable(name, self.state)


def test_bulk_import_flow_preview_and_commit():
    client = TestClient(app)
    mock_db = MockDatabase()

    admin_context = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )

    # Override authentication dependency
    from app.admin_auth import get_admin_management_context
    app.dependency_overrides[get_admin_management_context] = lambda: admin_context

    try:
        # 1. Download template CSV
        resp = client.get("/api/v1/admin/kosts/import/template?format=csv")
        assert resp.status_code == 200
        assert "text/csv" in resp.headers["content-type"]
        assert "nama_kost" in resp.text

        # 2. Download template XLSX
        resp_xlsx = client.get("/api/v1/admin/kosts/import/template?format=xlsx")
        assert resp_xlsx.status_code == 200
        assert len(resp_xlsx.content) > 1000

        # 3. Preview CSV upload with valid, duplicate, sample, and invalid rows
        csv_data = (
            "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,kamar_tersedia,fasilitas,no_whatsapp\n"
            "[CONTOH] Kos Contoh (Hapus baris ini),PUTRI,Jl. Contoh,Tampan,500000,5,1,AC,08123456789\n"
            "Kos Flamboyan,PUTRA,Jl. Tuah Karya No. 2,Tuah Madani,800000,10,2,AC,08123456789\n"
            "Kos Anggrek Indah,PUTRI,Jl. Manyar Sakti No. 15,Tampan,700000,12,4,WiFi Cepat,081298765432\n"
            "Kos Rusak,INVALID,Jl. Pendek,Rumbai,-50000,5,10,,08123456789\n"
        )
        b64_csv = base64.b64encode(csv_data.encode("utf-8")).decode("ascii")

        preview_resp = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "data_kos.csv", "file_base64": b64_csv},
        )
        assert preview_resp.status_code == 200
        pdata = preview_resp.json()
        assert pdata["summary"]["total_rows"] == 3  # [CONTOH] skipped
        assert pdata["summary"]["valid_rows"] == 1  # Kos Anggrek Indah
        assert pdata["summary"]["duplicate_rows"] == 1  # Kos Flamboyan matches mock_db
        assert pdata["summary"]["invalid_rows"] == 1  # Kos Rusak
        assert pdata["summary"]["has_photo_warning"] is True

        # 4. Commit validated rows
        commit_payload = {
            "batch_rows": pdata["batch_payload"],
            "duplicate_action": "skip",
            "file_name": "data_kos.csv",
        }
        commit_resp = client.post(
            "/api/v1/admin/kosts/import/commit",
            json=commit_payload,
        )
        assert commit_resp.status_code == 200
        cdata = commit_resp.json()
        assert cdata["success"] is True
        assert cdata["summary"]["inserted_count"] == 1
        assert cdata["summary"]["skipped_count"] == 2  # 1 duplicate + 1 invalid
        assert cdata["summary"]["photo_status"] == "Foto belum diunggah"
        assert "report_csv_base64" in cdata

        # Verify activity log was recorded
        assert len(mock_db.state["activity_logs"]) == 1
        assert mock_db.state["activity_logs"][0]["action_type"] == "BULK_IMPORT_KOST"

        # Verify photo quality policy: thumbnail_url is None, image_urls is empty
        newly_inserted = [k for k in mock_db.state["kosts"] if k.get("name") == "Kos Anggrek Indah"]
        assert len(newly_inserted) == 1
        assert newly_inserted[0]["thumbnail_url"] is None
        assert newly_inserted[0]["image_urls"] == []
        assert newly_inserted[0]["verification_status"] == "PENDING"

    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_bulk_import_rejects_non_admin():
    client = TestClient(app)
    mock_db = MockDatabase()

    seeker_context = AuthenticatedContext(
        user={"id": "uuid-seeker-102", "email": "pencari@gmail.com"},
        database=mock_db,
        access_token="seeker-token",
        app_user_id=102,
    )

    from app.admin_auth import get_admin_management_context

    def raise_forbidden():
        from fastapi import HTTPException
        raise HTTPException(status_code=403, detail="Administrator access is required.")

    app.dependency_overrides[get_admin_management_context] = raise_forbidden

    try:
        resp = client.get("/api/v1/admin/kosts/import/template")
        assert resp.status_code == 403

        resp_preview = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "test.csv", "file_base64": "bmFtYQo="},
        )
        assert resp_preview.status_code == 403

        resp_commit = client.post(
            "/api/v1/admin/kosts/import/commit",
            json={"batch_rows": [{"nama_kost": "Kos X"}], "duplicate_action": "skip", "file_name": "x.csv"},
        )
        assert resp_commit.status_code == 403
    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_preview_actual_template_files():
    import os
    client = TestClient(app)
    mock_db = MockDatabase()
    admin_context = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    from app.admin_auth import get_admin_management_context
    app.dependency_overrides[get_admin_management_context] = lambda: admin_context

    try:
        for fname in ["Template_Import_Kost_CariKostKita.xlsx", "Template_Import_Kost_CariKostKita.csv"]:
            fpath = os.path.join("Admin-Gue", "public", fname)
            if not os.path.exists(fpath):
                continue
            with open(fpath, "rb") as f:
                b64 = base64.b64encode(f.read()).decode("ascii")
            resp = client.post(
                "/api/v1/admin/kosts/import/preview",
                json={"file_name": fname, "file_base64": b64},
            )
            assert resp.status_code == 200
            data = resp.json()
            assert data["summary"]["total_rows"] >= 2
            assert data["summary"]["valid_rows"] >= 2
            assert data["summary"]["can_commit"] is True
            assert len(data["preview_data"]) >= 2
    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_bulk_verify_admin_kosts():
    client = TestClient(app)
    mock_db = MockDatabase()
    # Add pending test kosts
    mock_db.state["kosts"].append({"id": 10, "name": "Kost Pending 1", "verification_status": "PENDING", "owner_id": 101})
    mock_db.state["kosts"].append({"id": 11, "name": "Kost Pending 2", "verification_status": "PENDING", "owner_id": 101})

    admin_context = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    from app.admin_auth import get_admin_management_context
    app.dependency_overrides[get_admin_management_context] = lambda: admin_context

    try:
        # 1. Bulk verify all pending
        resp = client.post(
            "/api/v1/admin/kosts/bulk-verify",
            json={"verification_status": "APPROVED", "reason": "Verifikasi massal berhasil"},
        )
        assert resp.status_code == 200
        res = resp.json()
        assert res["updated"] is True
        assert res["count"] >= 2
        assert res["verification_status"] == "APPROVED"

        # Check state was updated
        updated_10 = next(k for k in mock_db.state["kosts"] if k["id"] == 10)
        assert updated_10["verification_status"] == "APPROVED"

        # 2. Bulk verify specific ids
        resp_specific = client.post(
            "/api/v1/admin/kosts/bulk-verify",
            json={"kost_ids": [10], "verification_status": "REJECTED"},
        )
        assert resp_specific.status_code == 200
        assert resp_specific.json()["count"] == 1
        assert updated_10["verification_status"] == "REJECTED"
    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_parse_photo_field():
    assert parse_photo_field("") == []
    assert parse_photo_field(None) == []
    
    # Comma separated
    p1 = parse_photo_field("https://images.unsplash.com/photo-1.jpg, https://images.unsplash.com/photo-2.jpg")
    assert len(p1) == 2
    assert p1[0] == "https://images.unsplash.com/photo-1.jpg"
    assert p1[1] == "https://images.unsplash.com/photo-2.jpg"

    # Semicolon and newline separated
    p2 = parse_photo_field("https://kost.id/a.png; /uploads/b.webp\nhttps://kost.id/c.jpg")
    assert len(p2) == 3
    assert p2[1] == "/uploads/b.webp"

    # Data URI
    p3 = parse_photo_field("data:image/jpeg;base64,/9j/4AAQSkZJRg==")
    assert len(p3) == 1
    assert p3[0].startswith("data:image/jpeg;base64,")


def test_bulk_import_with_photos():
    client = TestClient(app)
    mock_db = MockDatabase()

    admin_context = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    from app.admin_auth import get_admin_management_context
    app.dependency_overrides[get_admin_management_context] = lambda: admin_context

    try:
        csv_data = (
            "nama_kost,tipe_kost,alamat,kecamatan,harga_bulanan,total_kamar,kamar_tersedia,foto_kost\n"
            "Kos Surya Kencana,CAMPUR,Jl. Melati Panam No. 20,Tampan,900000,10,3,"
            "\"https://images.unsplash.com/photo-1522708323590.jpg, https://images.unsplash.com/photo-1598928506.jpg\"\n"
        )
        b64_csv = base64.b64encode(csv_data.encode("utf-8")).decode("ascii")

        # 1. Preview
        prev_res = client.post(
            "/api/v1/admin/kosts/import/preview",
            json={"file_name": "data_kos_foto.csv", "file_base64": b64_csv},
        )
        assert prev_res.status_code == 200
        pdata = prev_res.json()
        assert pdata["summary"]["photos_present_count"] == 1
        assert pdata["summary"]["has_photo_warning"] is False
        assert "Siap Impor" in pdata["summary"]["photo_policy_message"]

        preview_row = pdata["preview_data"][0]
        assert preview_row["has_photo"] is True
        assert preview_row["photo_count"] == 2
        assert preview_row["thumbnail_url"] == "https://images.unsplash.com/photo-1522708323590.jpg"
        assert len(preview_row["image_urls"]) == 2

        # 2. Commit
        commit_payload = {
            "batch_rows": pdata["batch_payload"],
            "duplicate_action": "skip",
            "file_name": "data_kos_foto.csv",
        }
        commit_res = client.post(
            "/api/v1/admin/kosts/import/commit",
            json=commit_payload,
        )
        assert commit_res.status_code == 200
        cdata = commit_res.json()
        assert cdata["success"] is True
        assert cdata["summary"]["photos_committed"] == 1

        # 3. Verify Database has thumbnail_url and image_urls
        inserted_kost = next(k for k in mock_db.state["kosts"] if k.get("name") == "Kos Surya Kencana")
        assert inserted_kost["thumbnail_url"] == "https://images.unsplash.com/photo-1522708323590.jpg"
        assert len(inserted_kost["image_urls"]) == 2
        assert inserted_kost["image_urls"][0] == "https://images.unsplash.com/photo-1522708323590.jpg"
        assert inserted_kost["image_urls"][1] == "https://images.unsplash.com/photo-1598928506.jpg"

    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)



