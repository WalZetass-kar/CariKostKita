"""Roommate Matchmaker (Cari Teman Sekamar) endpoints for campus students.

Allows Pekanbaru students (UNRI, UIR, UIN Suska, PCR, etc.) to find and connect
with suitable roommates to split kost costs safely and transparently.
"""

from __future__ import annotations

import datetime
import json
import logging
import pathlib
import uuid
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.roommates")
router = APIRouter(prefix="/api/v1/roommates", tags=["roommates"])

# Seed data for campus students in Pekanbaru
DEFAULT_ROOMMATE_POSTS: list[dict[str, Any]] = [
    {
        "id": "rm-unri-01",
        "name": "Rian Pratama",
        "campus": "UNRI Panam",
        "faculty": "Teknik Informatika - Semester 3",
        "gender": "PUTRA",
        "budget": 450000,
        "target_area": "Jl. Binawidya / HR Soebrantas dekat Gerbang Kampus UNRI",
        "room_type": "Kamar Mandi Dalam & Wi-Fi",
        "description": "Cari 1 teman sekamar yang asyik, saling jaga kebersihan dan jam istirahat belajar. Tidak merokok di dalam kamar. Sudah ada incaran kost Rp 900rb/bln bagi dua.",
        "contact_whatsapp": "6281270008899",
        "is_available": True,
        "created_at": "2026-11-01T10:00:00Z",
    },
    {
        "id": "rm-unri-02",
        "name": "Sarah Aulia",
        "campus": "UNRI Panam",
        "faculty": "FKIP Bahasa Inggris - Semester 5",
        "gender": "PUTRI",
        "budget": 500000,
        "target_area": "Jl. Manyar Sakti / Garuda Sakti Panam",
        "room_type": "AC & Lemari Pakaian Lengkap",
        "description": "Halo! Butuh teman sekamar putri yang rapi, tertib, dan menghargai privasi. Dekat fakultas, akses warung makan mudah dan aman berpagar.",
        "contact_whatsapp": "6281270008899",
        "is_available": True,
        "created_at": "2026-11-01T14:30:00Z",
    },
    {
        "id": "rm-uin-01",
        "name": "Hafizh Al-Farisi",
        "campus": "UIN Suska",
        "faculty": "Sains & Teknologi (Teknik Industri)",
        "gender": "PUTRA",
        "budget": 400000,
        "target_area": "Jl. HR Soebrantas KM 15 (Dekat Kampus UIN Suska)",
        "room_type": "Parkir Motor Luas & Air Bersih",
        "description": "Cari teman sekamar muslim, ramah, rajin salat, dan tidak gaduh saat malam. Hemat biaya sewa kamar tahunan.",
        "contact_whatsapp": "6281270008899",
        "is_available": True,
        "created_at": "2026-11-02T08:15:00Z",
    },
    {
        "id": "rm-uir-01",
        "name": "Dinda Safitri",
        "campus": "UIR Marpoyan",
        "faculty": "Ekonomi & Bisnis - Manajemen",
        "gender": "PUTRI",
        "budget": 550000,
        "target_area": "Jl. Kaharuddin Nasution (Depan Gerbang Utama UIR)",
        "room_type": "Kamar Mandi Dalam, Kasur Springbed",
        "description": "Mencari teman sekamar yang santai dan rajin jaga kebersihan. Lokasi kost strategis tinggal jalan kaki 3 menit ke kampus UIR.",
        "contact_whatsapp": "6281270008899",
        "is_available": True,
        "created_at": "2026-11-02T16:00:00Z",
    },
    {
        "id": "rm-pcr-01",
        "name": "Arya Wibowo",
        "campus": "Politeknik Caltex Riau (PCR)",
        "faculty": "Teknik Elektronika Telekomunikasi",
        "gender": "PUTRA",
        "budget": 600000,
        "target_area": "Jl. Umban Sari Rumbai dekat PCR",
        "room_type": "AC, Meja Belajar, Wi-Fi Cepat",
        "description": "Butuh teman sekamar sesama mahasiswa atau pekerja muda. Diutamakan yang suka suasana tenang untuk fokus coding/tugas akhir.",
        "contact_whatsapp": "6281270008899",
        "is_available": True,
        "created_at": "2026-11-03T02:00:00Z",
    },
]

# Thread-safe in-memory store for newly posted roommate requests
_memory_roommate_posts: list[dict[str, Any]] = list(DEFAULT_ROOMMATE_POSTS)


class RoommatePostCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=100)
    campus: str = Field(min_length=2, max_length=100)
    faculty: str | None = Field(default=None, max_length=120)
    gender: Literal["PUTRA", "PUTRI"] = Field(...)
    budget: int = Field(ge=100000, le=10000000)
    target_area: str = Field(min_length=3, max_length=150)
    room_type: str | None = Field(default=None, max_length=100)
    description: str = Field(min_length=10, max_length=1000)
    contact_whatsapp: str = Field(min_length=8, max_length=20)
    sleep_schedule: Literal["EARLY", "FLEXIBLE", "NIGHT"] | None = None
    cleanliness_level: int | None = Field(default=None, ge=1, le=5)
    smoking_preference: Literal["NO_SMOKING", "OUTDOOR_ONLY", "FLEXIBLE"] | None = None
    guest_preference: Literal["RARELY", "WITH_NOTICE", "FLEXIBLE"] | None = None


class RoommateGroupCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=100)
    target_area: str | None = Field(default=None, max_length=150)
    monthly_rent_estimate: int = Field(ge=0, le=100000000)
    max_members: int = Field(default=2, ge=2, le=6)
    kost_id: int | None = Field(default=None, ge=1)


class RoommateGroupJoin(BaseModel):
    model_config = ConfigDict(extra="forbid")
    invite_code: str = Field(min_length=6, max_length=32)


def _compatibility_score(my_post: dict[str, Any], candidate: dict[str, Any]) -> dict[str, Any]:
    """Return an explainable score using only values both people supplied."""
    factors: list[dict[str, Any]] = []

    def add_factor(label: str, left: Any, right: Any, weight: int, *, numeric: bool = False) -> None:
        if left in (None, "") or right in (None, ""):
            return
        if numeric:
            matched = abs(int(left) - int(right)) <= 1
        else:
            matched = str(left).strip().lower() == str(right).strip().lower()
        factors.append({"factor": label, "matched": matched, "weight": weight})

    add_factor("Preferensi gender", my_post.get("gender"), candidate.get("gender"), 25)
    add_factor("Kampus", my_post.get("campus"), candidate.get("campus"), 20)
    my_budget, candidate_budget = my_post.get("budget"), candidate.get("budget")
    if my_budget and candidate_budget:
        difference = abs(int(my_budget) - int(candidate_budget)) / max(int(my_budget), int(candidate_budget))
        factors.append({"factor": "Kisaran budget", "matched": difference <= 0.20, "weight": 20})
    add_factor("Jam istirahat", my_post.get("sleep_schedule"), candidate.get("sleep_schedule"), 15)
    add_factor("Kebersihan", my_post.get("cleanliness_level"), candidate.get("cleanliness_level"), 10, numeric=True)
    add_factor("Merokok", my_post.get("smoking_preference"), candidate.get("smoking_preference"), 5)
    add_factor("Tamu", my_post.get("guest_preference"), candidate.get("guest_preference"), 5)
    total_weight = sum(item["weight"] for item in factors)
    score = round(sum(item["weight"] for item in factors if item["matched"]) * 100 / total_weight) if total_weight else None
    return {"score": score, "compared_factors": factors, "message": "Lengkapi preferensi gaya hidup pada kedua profil untuk skor yang lebih akurat." if total_weight < 100 else None}


def _group_view(group: dict[str, Any], member_count: int) -> dict[str, Any]:
    result = dict(group)
    result["member_count"] = member_count
    rent = float(group.get("monthly_rent_estimate") or 0)
    result["estimated_share_per_member"] = round(rent / member_count, 2) if member_count else rent
    return result


def _member_counts(db: Any, group_ids: list[int]) -> dict[int, int]:
    if not group_ids:
        return {}
    rows = db.table("roommate_group_members").select("group_id").in_("group_id", group_ids).execute().data or []
    counts: dict[int, int] = {}
    for row in rows:
        group_id = int(row["group_id"])
        counts[group_id] = counts.get(group_id, 0) + 1
    return counts


@router.get("")
def list_roommates(
    campus: str | None = Query(default=None, max_length=100),
    gender: Literal["PUTRA", "PUTRI"] | None = Query(default=None),
    max_budget: int | None = Query(default=None, ge=100000),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """List public roommate search posts with student criteria filters."""
    # Attempt to query Supabase table if available
    posts: list[dict[str, Any]] = []
    try:
        db = get_database_client()
        query = db.table("roommate_posts").select("*").eq("is_available", True)
        if campus and campus.strip():
            query = query.ilike("campus", f"%{campus.strip()}%")
        if gender:
            query = query.eq("gender", gender)
        if max_budget:
            query = query.lte("budget", max_budget)
        query = query.order("created_at", desc=True)
        res = query.execute()
        if res.data:
            posts = list(res.data)
    except Exception:
        # Fallback cleanly to in-memory list
        posts = []

    if not posts:
        # Filter in-memory posts
        filtered = [p for p in _memory_roommate_posts if p.get("is_available", True)]
        if campus and campus.strip() and campus != "Semua":
            camp_lower = campus.strip().lower()
            filtered = [p for p in filtered if camp_lower in p.get("campus", "").lower()]
        if gender:
            filtered = [p for p in filtered if p.get("gender") == gender]
        if max_budget:
            filtered = [p for p in filtered if p.get("budget", 0) <= max_budget]
        if q and q.strip():
            q_lower = q.strip().lower()
            filtered = [
                p
                for p in filtered
                if q_lower in p.get("name", "").lower()
                or q_lower in p.get("campus", "").lower()
                or q_lower in p.get("faculty", "").lower()
                or q_lower in p.get("target_area", "").lower()
                or q_lower in p.get("description", "").lower()
            ]
        posts = filtered

    total = len(posts)
    start = (page - 1) * page_size
    paged = posts[start : start + page_size]
    has_more = (start + page_size) < total

    return {
        "data": paged,
        "total": total,
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.get("/matches/{post_id}")
def get_compatibility(
    post_id: str,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Compare a candidate with the caller's latest roommate profile."""
    user_id = get_app_user_id(context)
    try:
        db = context.database
        mine = db.table("roommate_posts").select("*").eq("user_id", user_id).eq("is_available", True).order("created_at", desc=True).limit(1).execute().data or []
        candidate = db.table("roommate_posts").select("*").eq("id", post_id).eq("is_available", True).limit(1).execute().data or []
    except Exception as exc:
        logger.warning("roommate compatibility lookup failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Skor kecocokan sementara tidak tersedia.") from exc
    if not mine:
        mine = [p for p in _memory_roommate_posts if p.get("user_id") == user_id and p.get("is_available", True)][:1]
    if not candidate:
        candidate = [p for p in _memory_roommate_posts if str(p.get("id")) == str(post_id) and p.get("is_available", True)][:1]
    if not mine:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Buat iklan roommate Anda terlebih dahulu untuk melihat kecocokan.")
    if not candidate:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Roommate post not found.")
    return {"data": {"post_id": post_id, **_compatibility_score(mine[0], candidate[0])}}


@router.get("/groups/mine")
def list_my_groups(context: AuthenticatedContext = Depends(get_authenticated_context)) -> dict[str, Any]:
    user_id = get_app_user_id(context)
    try:
        db = context.database
        memberships = db.table("roommate_group_members").select("group_id,role").eq("user_id", user_id).execute().data or []
        group_ids = [int(row["group_id"]) for row in memberships]
        if not group_ids:
            return {"data": []}
        groups = db.table("roommate_groups").select("*").in_("id", group_ids).order("created_at", desc=True).execute().data or []
        counts = _member_counts(db, group_ids)
        roles = {int(row["group_id"]): row["role"] for row in memberships}
        return {"data": [{**_group_view(group, counts.get(int(group["id"]), 0)), "my_role": roles.get(int(group["id"]))} for group in groups]}
    except Exception as exc:
        logger.warning("roommate group lookup failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Grup patungan sementara tidak tersedia.") from exc


@router.post("/groups", status_code=status.HTTP_201_CREATED)
def create_group(
    group: RoommateGroupCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    get_app_user_id(context)  # validates identity; RPC derives it again in PostgreSQL.
    try:
        result = context.database.rpc("create_roommate_group", {
            "p_name": group.name.strip(), "p_target_area": (group.target_area or "").strip(),
            "p_monthly_rent_estimate": group.monthly_rent_estimate, "p_max_members": group.max_members,
            "p_kost_id": group.kost_id,
        }).execute().data
        created = result[0] if isinstance(result, list) else result
        return {"message": "Grup patungan berhasil dibuat.", "data": _group_view(created, 1)}
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("roommate group creation failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Grup tidak dapat dibuat. Periksa data dan coba lagi.") from exc


@router.post("/groups/join")
def join_group(
    payload: RoommateGroupJoin,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    get_app_user_id(context)
    try:
        result = context.database.rpc("join_roommate_group", {"p_invite_code": payload.invite_code.strip()}).execute().data
        group = result[0] if isinstance(result, list) else result
        counts = _member_counts(context.database, [int(group["id"])])
        return {"message": "Anda sudah bergabung ke grup patungan.", "data": _group_view(group, counts.get(int(group["id"]), 0))}
    except HTTPException:
        raise
    except Exception as exc:
        logger.info("roommate group join failed: %s", exc)
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Kode undangan tidak valid atau grup sudah penuh.") from exc


@router.get("/{post_id}")
def get_roommate(post_id: str) -> dict[str, Any]:
    """Get detail of a single roommate post."""
    for p in _memory_roommate_posts:
        if p.get("id") == post_id:
            return {"data": p}
    try:
        db = get_database_client()
        res = db.table("roommate_posts").select("*").eq("id", post_id).limit(1).execute()
        if res.data:
            return {"data": res.data[0]}
    except Exception:
        pass
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Roommate post not found.")


@router.post("", status_code=status.HTTP_201_CREATED)
def create_roommate(
    post: RoommatePostCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a new roommate search post (authenticated)."""
    user_id = get_app_user_id(context)
    clean_wa = post.contact_whatsapp.strip().replace(" ", "").replace("-", "").replace("+", "")
    if clean_wa.startswith("08"):
        clean_wa = "628" + clean_wa[2:]

    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    new_post: dict[str, Any] = {
        "id": f"rm-{uuid.uuid4().hex[:8]}",
        "user_id": user_id,
        "name": post.name.strip(),
        "campus": post.campus.strip(),
        "faculty": (post.faculty or "").strip(),
        "gender": post.gender,
        "budget": post.budget,
        "target_area": post.target_area.strip(),
        "room_type": (post.room_type or "").strip(),
        "description": post.description.strip(),
        "contact_whatsapp": clean_wa,
        "sleep_schedule": post.sleep_schedule,
        "cleanliness_level": post.cleanliness_level,
        "smoking_preference": post.smoking_preference,
        "guest_preference": post.guest_preference,
        "is_available": True,
        "created_at": now,
    }

    # Attempt to write to Supabase / PostgreSQL first
    persisted_db = False
    try:
        db = get_database_client()
        db.table("roommate_posts").insert(new_post).execute()
        persisted_db = True
    except Exception as exc:
        logger.info("roommate_posts DB write fallback (%s)", exc)

    # Store in memory & local JSON fallback so posts survive restarts if DB table is absent
    _memory_roommate_posts.insert(0, new_post)
    if not persisted_db:
        try:
            cache_path = pathlib.Path(__file__).resolve().parent.parent / "logs" / "roommate_posts.json"
            cache_path.parent.mkdir(parents=True, exist_ok=True)
            cache_path.write_text(json.dumps(_memory_roommate_posts, ensure_ascii=False), encoding="utf-8")
        except Exception as exc:
            logger.debug("roommate_posts local persistence skipped: %s", exc)

    return {"message": "Roommate post created successfully.", "data": new_post}
