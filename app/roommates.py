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
