from types import SimpleNamespace
from fastapi.testclient import TestClient

from app.auth import AuthenticatedContext, get_authenticated_context
from main import app

client = TestClient(app)


class _FakeQuery:
    def __init__(self, table_name: str, tables: dict):
        self.table_name = table_name
        self.tables = tables
        self._filters: dict[str, object] = {}
        self._op = "select"
        self._payload = None

    def select(self, *_args):
        self._op = "select"
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def delete(self):
        self._op = "delete"
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def eq(self, key, value):
        self._filters[key] = value
        return self

    def limit(self, *_args):
        return self

    def execute(self):
        rows = self.tables.get(self.table_name, [])
        matched = [
            r for r in rows
            if all(str(r.get(k)) == str(v) for k, v in self._filters.items())
        ]
        if self._op == "select":
            return SimpleNamespace(data=matched)
        if self._op == "update":
            for r in matched:
                r.update(self._payload)
            return SimpleNamespace(data=matched)
        if self._op == "delete":
            self.tables[self.table_name] = [r for r in rows if r not in matched]
            return SimpleNamespace(data=matched)
        if self._op == "insert":
            rows.append(self._payload)
            return SimpleNamespace(data=[self._payload])
        return SimpleNamespace(data=[])


class _FakeDB:
    def __init__(self, tables: dict):
        self.tables = tables

    def table(self, name: str):
        return _FakeQuery(name, self.tables)


def _override_owner(user_id: int, tables: dict):
    db = _FakeDB(tables)
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": str(user_id), "email": f"owner{user_id}@test.id"},
        database=db,
        access_token="tok",
        app_user_id=user_id,
    )


def test_update_and_delete_tenant_blocks_other_owner():
    tables = {
        "users": [{"id": 200, "role": "owner"}],
        "kosts": [{"id": 10, "owner_id": 100}],
        "tenants": [{"id": 55, "kost_id": 10, "room_id": None, "name": "Andi"}],
    }
    _override_owner(200, tables)
    try:
        r_patch = client.patch("/api/v1/owner/tenants/55", json={"payment_status": "LUNAS"})
        assert r_patch.status_code == 403

        r_del = client.delete("/api/v1/owner/tenants/55")
        assert r_del.status_code == 403
        assert len(tables["tenants"]) == 1
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_update_ticket_blocks_other_owner():
    tables = {
        "users": [{"id": 200, "role": "owner"}],
        "kosts": [{"id": 10, "owner_id": 100}],
        "maintenance_tickets": [{"id": 77, "kost_id": 10, "status": "BARU"}],
    }
    _override_owner(200, tables)
    try:
        res = client.patch("/api/v1/owner/maintenance-tickets/77", json={"status": "SELESAI"})
        assert res.status_code == 403
        assert tables["maintenance_tickets"][0]["status"] == "BARU"
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)


def test_create_tenant_rejects_mismatched_room_kost():
    tables = {
        "users": [{"id": 100, "role": "owner"}],
        "kosts": [{"id": 10, "owner_id": 100}, {"id": 20, "owner_id": 100}],
        "rooms": [{"id": 5, "kost_id": 20, "status": "TERSEDIA"}],
        "tenants": [],
    }
    _override_owner(100, tables)
    try:
        res = client.post(
            "/api/v1/owner/tenants",
            json={"kost_id": 10, "room_id": 5, "name": "Rudi", "rent_price": 750000},
        )
        assert res.status_code == 400
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)
