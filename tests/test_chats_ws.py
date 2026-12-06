from __future__ import annotations

from types import SimpleNamespace
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app import chats as chats_mod
from app.auth import AuthenticatedContext, get_authenticated_context


class _FakeChatQuery:
    def __init__(self, db: "_FakeChatDB", table: str):
        self.db = db
        self.table = table
        self._op = "select"
        self._payload: Any = None
        self._filters: list[tuple[str, Any]] = []

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeChatQuery":
        if self._op == "select":
            self._op = "select"
        return self

    def insert(self, payload: dict[str, Any]) -> "_FakeChatQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def eq(self, col: str, val: Any) -> "_FakeChatQuery":
        self._filters.append((col, val))
        return self

    def limit(self, _n: int) -> "_FakeChatQuery":
        return self

    def execute(self) -> SimpleNamespace:
        rows = self.db.tables.setdefault(self.table, [])
        if self._op == "insert":
            rec = dict(self._payload)
            rec["id"] = len(rows) + 1
            rec["is_read"] = False
            rec["created_at"] = "2026-11-15T12:00:00Z"
            rows.append(rec)
            return SimpleNamespace(data=[dict(rec)])
        matched = [
            dict(r) for r in rows
            if all(r.get(c) == v for c, v in self._filters)
        ]
        return SimpleNamespace(data=matched)


class _FakeChatDB:
    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "chats": [{"id": 5, "kost_id": 100, "user_id": 10, "owner_id": 20}],
            "messages": [],
        }

    def table(self, name: str) -> _FakeChatQuery:
        return _FakeChatQuery(self, name)


def test_websocket_chat_receives_realtime_message(monkeypatch) -> None:
    db = _FakeChatDB()
    ctx = AuthenticatedContext(
        user={"id": "auth-10", "email": "u10@test.id"},
        database=db,
        access_token="tok",
        app_user_id=10,
    )
    monkeypatch.setattr(chats_mod, "get_authenticated_context", lambda _cred: ctx)
    app_main.app.dependency_overrides[get_authenticated_context] = lambda: ctx
    client = TestClient(app_main.app)

    try:
        with client.websocket_connect("/api/v1/chats/ws/5?token=tok") as ws:
            hello = ws.receive_json()
            assert hello == {"type": "connected", "chat_id": 5}

            res = client.post("/api/v1/chats/5/messages", json={"message": "Halo, masih ada kamar?"})
            assert res.status_code == 201, res.text

            pushed = ws.receive_json()
            assert pushed["type"] == "new_message"
            assert pushed["data"]["message"] == "Halo, masih ada kamar?"
    finally:
        app_main.app.dependency_overrides.clear()
