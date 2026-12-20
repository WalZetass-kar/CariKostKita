from __future__ import annotations

from types import SimpleNamespace
from fastapi.testclient import TestClient

from app.admin_auth import get_admin_context
from app.auth import AuthenticatedContext, get_authenticated_context
from app.stories import reset_story_rate_limits
from main import app

client = TestClient(app)


class _FakeQuery:
    def __init__(self, tables: dict[str, list[dict]], name: str):
        self._tables = tables
        self._name = name
        self._op = "select"
        self._payload = None
        self._filters: list[tuple[str, str, object]] = []
        self._orders: list[tuple[str, bool]] = []
        self._range: tuple[int, int] | None = None
        self._limit: int | None = None

    def select(self, *_args, **_kwargs):
        self._op = "select"
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def delete(self):
        self._op = "delete"
        return self

    def eq(self, col: str, val: object):
        self._filters.append(("eq", col, val))
        return self

    def in_(self, col: str, vals: list[object]):
        self._filters.append(("in", col, list(vals)))
        return self

    def ilike(self, col: str, pattern: str):
        self._filters.append(("ilike", col, pattern))
        return self

    def order(self, col: str, desc: bool = False):
        self._orders.append((col, desc))
        return self

    def range(self, start: int, end: int):
        self._range = (start, end)
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def _matches(self, row: dict) -> bool:
        for kind, col, val in self._filters:
            rv = row.get(col)
            if kind == "eq" and rv != val:
                return False
            if kind == "in" and rv not in val:  # type: ignore[operator]
                return False
            if kind == "ilike":
                needle = str(val).strip("%").lower()
                if needle and needle not in str(rv or "").lower():
                    return False
        return True

    def execute(self):
        rows = self._tables.setdefault(self._name, [])
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else [self._payload]
            inserted = []
            for item in items:
                copy = dict(item)
                if "id" not in copy:
                    next_id = max([int(r.get("id") or 0) for r in rows] + [0]) + 1
                    copy["id"] = next_id
                rows.append(copy)
                inserted.append(dict(copy))
            return SimpleNamespace(data=inserted)

        if self._op == "update":
            updated = []
            for r in rows:
                if self._matches(r):
                    r.update(dict(self._payload))
                    updated.append(dict(r))
            return SimpleNamespace(data=updated)

        if self._op == "delete":
            kept = []
            removed = []
            for r in rows:
                if self._matches(r):
                    removed.append(dict(r))
                else:
                    kept.append(r)
            self._tables[self._name] = kept
            return SimpleNamespace(data=removed)

        matched = [dict(r) for r in rows if self._matches(r)]
        for col, desc in reversed(self._orders):
            matched.sort(key=lambda r: str(r.get(col) or ""), reverse=desc)
        if self._range is not None:
            start, end = self._range
            matched = matched[start : end + 1]
        if self._limit is not None:
            matched = matched[: self._limit]
        return SimpleNamespace(data=matched)


class _FakeDatabase:
    def __init__(self, tables: dict[str, list[dict]]):
        self.tables = tables

    def table(self, name: str):
        return _FakeQuery(self.tables, name)


def _seed_db():
    return _FakeDatabase(
        {
            "users": [
                {"id": 10, "name": "Budi Pencari", "avatar_url": None, "role": "user"},
                {"id": 20, "name": "Siti Anak Kost", "avatar_url": None, "role": "user"},
                {"id": 1, "name": "Admin", "avatar_url": None, "role": "admin"},
            ],
            "kosts": [{"id": 5, "name": "Kost Melati Panam"}],
            "community_stories": [],
            "community_story_likes": [],
            "community_story_comments": [],
            "community_story_reports": [],
            "notifications": [],
        }
    )


def test_stories_require_auth():
    assert client.get("/api/v1/stories").status_code == 401
    assert client.post("/api/v1/stories", json={"content": "Halo kost!"}).status_code == 401


def test_story_crud_like_comment_report_and_moderation():
    reset_story_rate_limits()
    db = _seed_db()

    # Author = 10 creates story
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": "10", "email": "budi@example.com"},
        database=db,
        access_token="tok-10",
        app_user_id=10,
    )
    try:
        bad = client.post(
            "/api/v1/stories",
            json={"content": "Cerita test", "image_url": "javascript:alert(1)"},
        )
        assert bad.status_code == 400

        res = client.post(
            "/api/v1/stories",
            json={
                "content": "<b>Pagi</b> di kost Panam suasana tenang banget!",
                "category": "SEHARI_HARI",
                "area_tag": "Panam",
                "kost_id": 5,
            },
        )
        assert res.status_code == 201
        story = res.json()["data"]
        assert story["user_id"] == 10
        assert story["author_name"] == "Budi Pencari"
        assert story["kost_name"] == "Kost Melati Panam"
        assert "<b>" not in story["content"]
        story_id = story["id"]

        # Switch to user 20 -> like, comment, report, and fail delete
        app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
            user={"id": "20", "email": "siti@example.com"},
            database=db,
            access_token="tok-20",
            app_user_id=20,
        )

        like_res = client.post(f"/api/v1/stories/{story_id}/like")
        assert like_res.status_code == 200
        assert like_res.json()["is_liked_by_me"] is True
        assert like_res.json()["likes_count"] == 1

        cmt_res = client.post(
            f"/api/v1/stories/{story_id}/comments",
            json={"content": "Setuju kak, dekat warung sarapan juga!"},
        )
        assert cmt_res.status_code == 201
        assert cmt_res.json()["comments_count"] == 1
        assert len(db.tables["notifications"]) == 1
        assert db.tables["notifications"][0]["user_id"] == 10

        list_res = client.get("/api/v1/stories?area_tag=Panam")
        assert list_res.status_code == 200
        items = list_res.json()["data"]
        assert len(items) == 1
        assert items[0]["is_liked_by_me"] is True
        assert items[0]["is_owner"] is False

        # Non-author cannot delete
        forbidden = client.delete(f"/api/v1/stories/{story_id}")
        assert forbidden.status_code == 403

        # User 20 reports story
        rep_res = client.post(f"/api/v1/stories/{story_id}/report", json={"reason": "Spam iklan"})
        assert rep_res.status_code == 201

        # Toggle unlike works
        unlike_res = client.post(f"/api/v1/stories/{story_id}/like")
        assert unlike_res.status_code == 200
        assert unlike_res.json()["is_liked_by_me"] is False
        assert unlike_res.json()["likes_count"] == 0

        # Admin moderates
        app.dependency_overrides[get_admin_context] = lambda: AuthenticatedContext(
            user={"id": "1", "email": "admin@example.com"},
            database=db,
            access_token="tok-1",
            app_user_id=1,
        )
        adm_list = client.get("/api/v1/admin/stories?status=BARU")
        assert adm_list.status_code == 200
        assert len(adm_list.json()["data"]) == 1

        mod_res = client.patch(f"/api/v1/admin/stories/{story_id}", json={"status": "HIDDEN"})
        assert mod_res.status_code == 200
        assert db.tables["community_stories"][0]["status"] == "HIDDEN"
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)
        app.dependency_overrides.pop(get_admin_context, None)
        reset_story_rate_limits()


def test_story_post_rate_limit():
    reset_story_rate_limits()
    db = _seed_db()
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        user={"id": "10", "email": "budi@example.com"},
        database=db,
        access_token="tok-10",
        app_user_id=10,
    )
    try:
        for i in range(10):
            r = client.post("/api/v1/stories", json={"content": f"Cerita harian ke-{i + 1}"})
            assert r.status_code == 201
        blocked = client.post("/api/v1/stories", json={"content": "Cerita spam ke-11"})
        assert blocked.status_code == 429
    finally:
        app.dependency_overrides.pop(get_authenticated_context, None)
        reset_story_rate_limits()
