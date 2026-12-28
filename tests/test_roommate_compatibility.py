from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi.testclient import TestClient

import main as app_main
from app.auth import AuthenticatedContext, get_authenticated_context
from app.roommates import _compatibility_score, _group_view


@dataclass
class _Res:
    data: Any


class _FakeQuery:
    def __init__(self, rows: list[dict[str, Any]]) -> None:
        self._rows = list(rows)

    def select(self, *_args: Any, **_kwargs: Any) -> "_FakeQuery":
        return self

    def eq(self, key: str, value: Any) -> "_FakeQuery":
        self._rows = [r for r in self._rows if str(r.get(key)) == str(value)]
        return self

    def in_(self, key: str, values: list[Any]) -> "_FakeQuery":
        allowed = {str(v) for v in values}
        self._rows = [r for r in self._rows if str(r.get(key)) in allowed]
        return self

    def order(self, *_args: Any, **_kwargs: Any) -> "_FakeQuery":
        return self

    def limit(self, n: int) -> "_FakeQuery":
        self._rows = self._rows[:n]
        return self

    def execute(self) -> _Res:
        return _Res(list(self._rows))


class _FakeDB:
    def __init__(self, tables: dict[str, list[dict[str, Any]]]) -> None:
        self.tables = tables

    def table(self, name: str) -> _FakeQuery:
        return _FakeQuery(self.tables.get(name, []))

    def rpc(self, fn_name: str, params: dict[str, Any] | None = None) -> "_FakeRpc":
        return _FakeRpc(self, fn_name, params or {})


class _FakeRpc:
    def __init__(self, db: _FakeDB, fn_name: str, params: dict[str, Any]) -> None:
        self.db = db
        self.fn_name = fn_name
        self.params = params

    def execute(self) -> _Res:
        if self.fn_name == "create_roommate_group":
            row = {
                "id": 101,
                "creator_id": 20,
                "name": self.params["p_name"],
                "invite_code": "PATUNG2026",
                "target_area": self.params.get("p_target_area") or None,
                "monthly_rent_estimate": self.params["p_monthly_rent_estimate"],
                "max_members": self.params["p_max_members"],
                "status": "OPEN",
            }
            self.db.tables["roommate_groups"].append(row)
            self.db.tables["roommate_group_members"].append({"group_id": 101, "user_id": 20, "role": "CAPTAIN"})
            return _Res([row])
        if self.fn_name == "join_roommate_group":
            code = self.params["p_invite_code"].upper()
            for grp in self.db.tables["roommate_groups"]:
                if grp["invite_code"] == code:
                    self.db.tables["roommate_group_members"].append({"group_id": grp["id"], "user_id": 21, "role": "MEMBER"})
                    return _Res([grp])
            raise RuntimeError("Invitation code not found")
        raise RuntimeError(f"Unknown rpc {self.fn_name}")


def test_compatibility_only_scores_preferences_present_on_both_profiles() -> None:
    mine = {
        "gender": "PUTRI",
        "campus": "UNRI",
        "budget": 500_000,
        "sleep_schedule": "FLEXIBLE",
        "cleanliness_level": 4,
    }
    candidate = {
        "gender": "PUTRI",
        "campus": "UNRI",
        "budget": 550_000,
        "sleep_schedule": "FLEXIBLE",
        "cleanliness_level": 5,
    }

    result = _compatibility_score(mine, candidate)

    assert result["score"] == 100
    assert {item["factor"] for item in result["compared_factors"]} == {
        "Preferensi gender",
        "Kampus",
        "Kisaran budget",
        "Jam istirahat",
        "Kebersihan",
    }


def test_compatibility_does_not_assume_missing_lifestyle_data_matches() -> None:
    result = _compatibility_score({"gender": "PUTRA"}, {"gender": "PUTRA"})

    assert result["score"] == 100
    assert len(result["compared_factors"]) == 1


def test_group_view_splits_monthly_rent_by_member_count() -> None:
    view = _group_view({"id": 1, "name": "Tim Panam", "monthly_rent_estimate": 1_500_000}, 3)
    assert view["member_count"] == 3
    assert view["estimated_share_per_member"] == 500_000.0


def test_roommate_group_and_match_endpoints_require_auth() -> None:
    app = app_main.create_app()
    client = TestClient(app)

    assert client.get("/api/v1/roommates/groups/mine").status_code == 401
    assert client.post("/api/v1/roommates/groups", json={"name": "Grup A", "monthly_rent_estimate": 1000000, "max_members": 2}).status_code == 401
    assert client.post("/api/v1/roommates/groups/join", json={"invite_code": "ABCDEF"}).status_code == 401
    assert client.get("/api/v1/roommates/matches/rm-unri-01").status_code == 401


def test_roommate_group_create_join_and_match_flow() -> None:
    db = _FakeDB(
        {
            "roommate_posts": [
                {
                    "id": "rm-mine",
                    "user_id": 20,
                    "gender": "PUTRA",
                    "campus": "UNRI Panam",
                    "budget": 500_000,
                    "sleep_schedule": "EARLY",
                    "cleanliness_level": 4,
                    "is_available": True,
                },
                {
                    "id": "rm-other",
                    "user_id": 21,
                    "gender": "PUTRA",
                    "campus": "UNRI Panam",
                    "budget": 520_000,
                    "sleep_schedule": "EARLY",
                    "cleanliness_level": 5,
                    "is_available": True,
                },
            ],
            "roommate_groups": [],
            "roommate_group_members": [],
        }
    )

    app = app_main.create_app()
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="tok",
        user={"id": "uuid-20", "app_user_id": 20},
        database=db,
        app_user_id=20,
    )
    client = TestClient(app)

    # Compatibility match
    match_res = client.get("/api/v1/roommates/matches/rm-other")
    assert match_res.status_code == 200
    assert match_res.json()["data"]["score"] == 100

    # Create group
    create_res = client.post(
        "/api/v1/roommates/groups",
        json={"name": "Patungan Panam", "target_area": "UNRI", "monthly_rent_estimate": 1_200_000, "max_members": 3},
    )
    assert create_res.status_code == 201
    assert create_res.json()["data"]["invite_code"] == "PATUNG2026"
    assert create_res.json()["data"]["estimated_share_per_member"] == 1_200_000.0

    # Reject invalid capacity (> 6)
    bad_cap = client.post(
        "/api/v1/roommates/groups",
        json={"name": "Terlalu Besar", "monthly_rent_estimate": 1_000_000, "max_members": 8},
    )
    assert bad_cap.status_code == 422

    # Second member joins
    app.dependency_overrides[get_authenticated_context] = lambda: AuthenticatedContext(
        access_token="tok2",
        user={"id": "uuid-21", "app_user_id": 21},
        database=db,
        app_user_id=21,
    )
    join_res = client.post("/api/v1/roommates/groups/join", json={"invite_code": "PATUNG2026"})
    assert join_res.status_code == 200
    assert join_res.json()["data"]["member_count"] == 2
    assert join_res.json()["data"]["estimated_share_per_member"] == 600_000.0

    # List my groups
    mine_res = client.get("/api/v1/roommates/groups/mine")
    assert mine_res.status_code == 200
    assert len(mine_res.json()["data"]) == 1
    assert mine_res.json()["data"][0]["my_role"] == "MEMBER"
