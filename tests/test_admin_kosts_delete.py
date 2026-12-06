"""Automated test suite for CariKostKita Admin Kost Delete and Bulk Delete."""

from __future__ import annotations

from typing import Any
import pytest
from fastapi.testclient import TestClient

from app.admin_auth import get_admin_management_context
from app.auth import AuthenticatedContext
from main import app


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
        self._filters: list[tuple[str, str, Any]] = []
        self._limit = None
        self._action = "select"
        self._update_payload = None

    def select(self, cols, count=None):
        # PostgREST: a delete with `Prefer: return=representation` keeps the
        # delete action and only adds the returned columns.
        if self._action != "delete":
            self._action = "select"
        self._select_cols = cols
        return self

    def eq(self, col, val):
        self._filters.append((col, "eq", val))
        return self

    def in_(self, col, vals):
        self._filters.append((col, "in", vals))
        return self

    def limit(self, n):
        self._limit = n
        return self

    def insert(self, payload):
        self._action = "insert"
        if isinstance(payload, list):
            for item in payload:
                item_copy = dict(item)
                item_copy["id"] = len(self.state.setdefault(self.name, [])) + 1
                self.state[self.name].append(item_copy)
        else:
            item_copy = dict(payload)
            item_copy["id"] = len(self.state.setdefault(self.name, [])) + 1
            self.state[self.name].append(item_copy)
        return MockQueryResult(data=[item_copy])

    def delete(self):
        self._action = "delete"
        return self

    def update(self, payload):
        self._action = "update"
        self._update_payload = payload
        return self

    def execute(self):
        rows = list(self.state.get(self.name, []))
        # Filter matching rows
        matched_indices = []
        for idx, r in enumerate(rows):
            match = True
            for col, op, val in self._filters:
                r_val = r.get(col)
                if op == "eq":
                    if str(r_val) != str(val):
                        match = False
                        break
                elif op == "in":
                    str_vals = [str(v) for v in val]
                    if str(r_val) not in str_vals:
                        match = False
                        break
            if match:
                matched_indices.append(idx)

        if self._action == "delete":
            deleted_rows = [rows[i] for i in matched_indices]
            # Remove matched rows in reverse index order
            for i in reversed(matched_indices):
                del self.state[self.name][i]
            return MockQueryResult(data=deleted_rows)

        filtered_rows = [rows[i] for i in matched_indices] if self._filters else rows
        if self._action == "update" and self._update_payload:
            for r in filtered_rows:
                r.update(self._update_payload)
            return MockQueryResult(data=[self._update_payload])

        if self._limit is not None:
            filtered_rows = filtered_rows[:self._limit]
        return MockQueryResult(data=filtered_rows)


class MockDatabase:
    def __init__(self):
        self.state = {
            "users": [
                {"id": 101, "email": "admin@carikostkita.id", "name": "Super Admin", "role": "developer", "is_active": True},
                {"id": 102, "email": "pencari@gmail.com", "name": "Pencari Biasa", "role": "pencari", "is_active": True},
            ],
            "kosts": [
                {"id": 1, "name": "Kost Melati", "verification_status": "APPROVED", "owner_id": 10},
                {"id": 2, "name": "Kost Mawar", "verification_status": "PENDING", "owner_id": 11},
                {"id": 3, "name": "Kost Anggrek", "verification_status": "APPROVED", "owner_id": 12},
            ],
            "rooms": [
                {"id": 1, "kost_id": 1, "room_type": "Standard"},
                {"id": 2, "kost_id": 2, "room_type": "VIP"},
            ],
            "favorites": [
                {"id": 1, "kost_id": 1, "user_id": 102},
            ],
            "reviews": [
                {"id": 1, "kost_id": 1, "rating": 5},
            ],
            "activity_logs": [],
            "chats": [
                {"id": 1, "kost_id": 1},
                {"id": 2, "kost_id": 2},
            ],
            "messages": [
                {"id": 1, "chat_id": 1},
                {"id": 2, "chat_id": 1},
                {"id": 3, "chat_id": 2},
            ],
            "kost_images": [
                {"id": 1, "kost_id": 1},
                {"id": 2, "kost_id": 2},
            ],
        }

    def table(self, name: str):
        self.state.setdefault(name, [])
        return MockTable(name, self.state)


def test_bulk_delete_selected_kosts():
    client = TestClient(app)
    mock_db = MockDatabase()
    admin_ctx = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    app.dependency_overrides[get_admin_management_context] = lambda: admin_ctx

    try:
        resp = client.post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"kost_ids": [1, 2], "delete_all": False, "reason": "Pembersihan kos uji coba"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["deleted"] is True
        assert data["count"] == 2
        assert set(data["target_ids"]) == {1, 2}

        # Check kosts left
        remaining_kosts = mock_db.state["kosts"]
        assert len(remaining_kosts) == 1
        assert remaining_kosts[0]["id"] == 3

        # Check child tables were cleaned up for IDs 1 and 2
        assert len(mock_db.state["rooms"]) == 0
        assert len(mock_db.state["favorites"]) == 0
        assert len(mock_db.state["reviews"]) == 0
        # The chat of a deleted kost must go, and so must its messages.
        # Deleting the chat while the messages still exist fails on a
        # foreign key violation, which is what broke the bulk delete.
        assert len(mock_db.state["chats"]) == 0
        assert len(mock_db.state["messages"]) == 0
        # kost_images references the kost directly and used to be forgotten.
        assert len(mock_db.state["kost_images"]) == 0

        # Verify audit log. The row must use the production schema columns:
        # user_id / actor_name / action_type / description / target_type /
        # target_id. Any other name is rejected by PostgREST and would leave
        # the moderation action without an audit trail.
        logs = mock_db.state["activity_logs"]
        assert len(logs) == 1
        assert logs[0]["action_type"] == "BULK_DELETE_KOSTS"
        assert "Pembersihan kos uji coba" in logs[0]["description"]
        assert logs[0]["user_id"] == 101
        assert logs[0]["target_type"] == "kost"
        assert logs[0]["target_id"] == "1,2"
        assert set(logs[0].keys()) >= {
            "user_id",
            "action_type",
            "description",
            "target_type",
            "target_id",
        }
        assert "details" not in logs[0]
        assert "actor_id" not in logs[0]

    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_bulk_delete_reports_the_real_deleted_count():
    """A delete that removed nothing must not report a success."""
    client = TestClient(app)
    mock_db = MockDatabase()
    admin_ctx = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    app.dependency_overrides[get_admin_management_context] = lambda: admin_ctx

    try:
        resp = client.post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"kost_ids": [999999], "delete_all": False},
        )
        # The mock has no admin_delete_kosts RPC, so the request falls back to
        # the manual path and cannot prove a deletion. The response must say
        # so instead of reporting a success.
        assert resp.status_code == 409
        assert resp.json()["code"] == "KOST_DELETE_MIGRATION_REQUIRED"
        # Nothing was deleted, so nothing was reported as deleted.
        assert len(mock_db.state["kosts"]) == 3
        assert mock_db.state["activity_logs"] == []
    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_bulk_delete_all_kosts():
    client = TestClient(app)
    mock_db = MockDatabase()
    admin_ctx = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    app.dependency_overrides[get_admin_management_context] = lambda: admin_ctx

    try:
        # Removing every listing is irreversible: it needs an explicit
        # confirmation, otherwise the request is refused.
        refused = client.post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"delete_all": True, "reason": "Hapus semua katalog"},
        )
        assert refused.status_code == 422
        assert len(mock_db.state["kosts"]) == 3

        resp = client.post(
            "/api/v1/admin/kosts/bulk-delete",
            json={"delete_all": True, "confirm": True, "reason": "Hapus semua katalog"},
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["deleted"] is True
        assert data["count"] == 3

        # All kosts deleted
        assert len(mock_db.state["kosts"]) == 0

        # Activity log check
        logs = mock_db.state["activity_logs"]
        assert len(logs) == 1
        assert logs[0]["action_type"] == "BULK_DELETE_KOSTS"
        assert "Hapus semua katalog" in logs[0]["description"]

    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_single_delete_kost():
    client = TestClient(app)
    mock_db = MockDatabase()
    admin_ctx = AuthenticatedContext(
        user={"id": "uuid-admin-101", "email": "admin@carikostkita.id"},
        database=mock_db,
        access_token="admin-token",
        app_user_id=101,
    )
    app.dependency_overrides[get_admin_management_context] = lambda: admin_ctx

    try:
        resp = client.delete("/api/v1/admin/kosts/2")
        assert resp.status_code == 200
        data = resp.json()
        assert data["deleted"] is True
        assert data["kost_id"] == 2

        # Check kosts left: 1 and 3
        remaining_ids = [k["id"] for k in mock_db.state["kosts"]]
        assert remaining_ids == [1, 3]

        # Activity log check
        logs = mock_db.state["activity_logs"]
        assert len(logs) == 1
        assert logs[0]["action_type"] == "DELETE_KOST"
        assert logs[0]["target_id"] == "2"

    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)


def test_bulk_delete_rejects_non_admin():
    from fastapi import HTTPException

    client = TestClient(app)

    def raise_forbidden():
        raise HTTPException(status_code=403, detail="Administrator access is required.")

    app.dependency_overrides[get_admin_management_context] = raise_forbidden

    try:
        resp = client.post("/api/v1/admin/kosts/bulk-delete", json={"delete_all": True})
        assert resp.status_code == 403

        resp_del = client.delete("/api/v1/admin/kosts/1")
        assert resp_del.status_code == 403
    finally:
        app.dependency_overrides.pop(get_admin_management_context, None)
