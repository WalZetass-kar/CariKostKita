"""Shared test doubles for the Supabase client used by the FastAPI app.

The doubles emulate only the small surface the application actually uses:
``rpc(...)`` for the durable platform-settings store and ``table(...)`` for
the legacy direct writes that were removed. Every fake keeps an explicit
record of what was attempted, so a test can assert that a removed fallback
is really not used any more.
"""

from __future__ import annotations


class FakeRpcResult:
    def __init__(self, data):
        self.data = data


class FakeRpcCall:
    """Mimics supabase-py's ``client.rpc(...).execute()`` chaining."""

    def __init__(self, data):
        self._data = data

    def execute(self):
        return FakeRpcResult(self._data)


class FakeTable:
    def __init__(self, database, name):
        self._database = database
        self._name = name

    def select(self, *args, **kwargs):
        return self

    def eq(self, *args, **kwargs):
        return self

    def order(self, *args, **kwargs):
        return self

    def limit(self, *args, **kwargs):
        return self

    def update(self, payload):
        self._database.table_updates.append((self._name, payload))
        return self

    def execute(self):
        return FakeRpcResult([])


class FakeSettingsStoreDatabase:
    """Simulates production AFTER ``supabase_landing_settings_persistence.sql``.

    ``set_platform_settings`` mints a globally monotonic revision from a
    sequence-like counter and stamps it into the stored document, exactly like
    the deployed SQL function does.
    """

    def __init__(self, start_revision: int = 100):
        self.stored: dict = {}
        self.next_revision = start_revision
        self.table_updates: list[tuple[str, dict]] = []
        self.writes: list[dict] = []

    def table(self, name):
        return FakeTable(self, name)

    def rpc(self, name, params=None):
        if name == "set_platform_settings":
            self.next_revision += 1
            payload = dict((params or {}).get("p_settings") or {})
            assert not any(k.startswith("_") for k in payload), (
                "clients must never mint _revision; the DB sequence owns it"
            )
            payload["_revision"] = self.next_revision
            payload["_updated_at"] = "2026-10-16T00:00:00+00:00"
            self.stored = payload
            self.writes.append(payload)
            return FakeRpcCall(
                {
                    "ok": True,
                    "revision": self.next_revision,
                    "updated_at": "2026-10-16T00:00:00+00:00",
                }
            )
        if name == "get_platform_settings":
            return FakeRpcCall(dict(self.stored))
        raise RuntimeError(f"unexpected RPC {name}")


class PayloadTooLargeSettingsStoreDatabase(FakeSettingsStoreDatabase):
    """A store that rejects the write with the database's 500 KB guard."""

    def rpc(self, name, params=None):
        if name == "set_platform_settings":
            raise RuntimeError("settings payload too large (SQLSTATE 22023)")
        return super().rpc(name, params)


class BrokenSettingsStoreDatabase:
    """A database where the durable settings store is not deployed.

    Any RPC raises, and every direct table write is recorded so a test can
    prove that the removed ``users.bio`` fallback is never used.
    """

    def __init__(self):
        self.table_updates: list[tuple[str, dict]] = []

    def table(self, name):
        return FakeTable(self, name)

    def rpc(self, name, params=None):
        raise RuntimeError(f"{name} RPC not deployed in test")
