"""Perilaku jalur RPC penghapusan kost: retry, laporan alasan, mode.

Fungsi ``admin_delete_kosts`` adalah satu-satunya jalur yang bisa menghapus
baris milik pengguna lain (pesan percakapan, chat, laporan). Kalau RPC
dipakai, penghapusan berjalan atomik; kalau tidak, FastAPI turun ke jalur
manual yang selalu gagal untuk listing berchat.

Karena itu, kegagalan RPC tidak boleh diam-diam: alasannya harus keluar di
respons API.
"""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.admin_auth import get_admin_management_context
from app.auth import AuthenticatedContext
from main import app
from test_admin_kosts_delete import MockDatabase


class RpcMock(MockDatabase):
    """Mock yang bisa yells/berhasil untuk RPC ``admin_delete_kosts``."""

    def __init__(self, behaviour: str = "ok", ids: list[int] | None = None):
        super().__init__()
        self.behaviour = behaviour
        self.rpc_ids = ids or []
        self.rpc_calls: list[dict[str, Any]] = []

    def rpc(self, name: str, params: dict[str, Any] | None = None):
        self.rpc_calls.append({"name": name, "params": params})
        if name != "admin_delete_kosts":
            raise AttributeError("mock tidak mendukung rpc " + name)

        if self.behaviour == "error":
            raise RuntimeError("P0003: query returned more than one row")
        if self.behaviour == "malformed":
            raise RuntimeError("malformed array literal: \"1\"")
        if self.behaviour == "bad_shape":
            return _Result(["bukan", "dict"])

        return _Result({"ok": True, "count": len(self.rpc_ids), "ids": self.rpc_ids})


class _Result:
    def __init__(self, data: Any):
        self.data = data

    def execute(self) -> "_Result":
        return self


def _ctx(mock_db):
    return AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )


def test_rpc_berhasil_dipakai_dan_mode_rpc():
    mock_db = RpcMock(behaviour="ok", ids=[1, 2])
    app.dependency_overrides[get_admin_management_context] = lambda: _ctx(mock_db)
    try:
        resp = TestClient(app).post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"kost_ids": [1, 2], "delete_all": False, "reason": "uji"},
        )
        assert resp.status_code == 200, resp.text[:300]
        body = resp.json()
        assert body["mode"] == "rpc"
        assert body["count"] == 2
        assert body["fallback_reason"] is None
        # RPC hanya dipanggil sekali bila langsung berhasil.
        assert len(mock_db.rpc_calls) == 1
    finally:
        app.dependency_overrides.clear()


def test_rpc_gagal_dicoba_ulang_satu_kali_lalu_jatuh_ke_fallback():
    mock_db = RpcMock(behaviour="error")
    app.dependency_overrides[get_admin_management_context] = lambda: _ctx(mock_db)
    try:
        resp = TestClient(app).post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"kost_ids": [1, 2], "delete_all": False, "reason": "uji"},
        )
        assert resp.status_code == 200, resp.text[:300]
        body = resp.json()
        assert body["mode"] == "fallback"
        # Alasan wajib dilaporkan, tidak boleh disembunyikan.
        assert body["fallback_reason"]
        assert "P0003" in body["fallback_reason"]
        # Dua percobaan: retry sekali sebelum menyerah.
        assert len(mock_db.rpc_calls) == 2
    finally:
        app.dependency_overrides.clear()


def test_alasan_plan_basi_menyebut_perbaikan():
    """Galat 'malformed array literal' harus dijelaskan, bukan dibiarkan mentah."""
    mock_db = RpcMock(behaviour="malformed")
    app.dependency_overrides[get_admin_management_context] = lambda: _ctx(mock_db)
    try:
        resp = TestClient(app).post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"kost_ids": [1], "delete_all": False, "reason": "uji"},
        )
        body = resp.json()
        assert body["mode"] == "fallback"
        assert "reload schema" in body["fallback_reason"]
    finally:
        app.dependency_overrides.clear()


def test_jawaban_rpc_dengan_bentuk_aneh_dianggap_gagal():
    mock_db = RpcMock(behaviour="bad_shape")
    app.dependency_overrides[get_admin_management_context] = lambda: _ctx(mock_db)
    try:
        resp = TestClient(app).post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"kost_ids": [1], "delete_all": False, "reason": "uji"},
        )
        body = resp.json()
        assert body["mode"] == "fallback"
        assert body["fallback_reason"]
    finally:
        app.dependency_overrides.clear()


def test_hapus_satuan_juga_melaporkan_alasan():
    mock_db = RpcMock(behaviour="error")
    app.dependency_overrides[get_admin_management_context] = lambda: _ctx(mock_db)
    try:
        resp = TestClient(app).delete("/api/v1/admin/kosts/1")
        assert resp.status_code == 200, resp.text[:300]
        body = resp.json()
        assert body["mode"] == "fallback"
        assert body["fallback_reason"]
    finally:
        app.dependency_overrides.clear()
