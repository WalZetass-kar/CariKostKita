"""Fitur Tambahan (Ihwal): Cerita Anak Kost (Feed Komunitas Pencari).

Menyediakan feed postingan bergaya sosial untuk pencari kost berbagi cerita
kegiatan sehari-hari di kost, info sekitar kampus, dan tips hunian.
"""

from __future__ import annotations

from collections import deque
from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path as FilePath
import re
from threading import Lock
import time
from typing import Any, Literal
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.admin_auth import get_admin_context
from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context

try:
    import fcntl
except ImportError:  # pragma: no cover - Windows fallback
    fcntl = None  # type: ignore[assignment]

logger = logging.getLogger("carikostkita_api.stories")
router = APIRouter(prefix="/api/v1/stories", tags=["stories"])
admin_router = APIRouter(prefix="/api/v1/admin/stories", tags=["admin-stories"])

STORY_COLUMNS = (
    "id,user_id,kost_id,category,area_tag,content,image_url,"
    "likes_count,comments_count,status,created_at,updated_at"
)
COMMENT_COLUMNS = "id,story_id,user_id,content,status,created_at"
REPORT_COLUMNS = "id,story_id,reporter_id,reason,status,created_at"

StoryCategory = Literal["SEHARI_HARI", "INFO_SEKITAR", "TIPS_KOST", "CURHAT"]
_ADMIN_ROLES = {"admin", "moderator", "staff", "developer", "super_admin"}

_STORY_RATE_LOCK = Lock()
_STORY_RATE_BUCKETS: dict[str, deque[float]] = {}
_STORY_RATE_LIMIT_PATH = FilePath(
    os.environ.get("CKK_STORY_RATE_LIMIT_FILE", "/tmp/carikostkita_story_ratelimit.json")
)
_POST_LIMIT = 10
_POST_WINDOW_SEC = 600
_COMMENT_LIMIT = 20
_COMMENT_WINDOW_SEC = 60

_HTML_TAG_RE = re.compile(r"<[^>]+>")


def reset_story_rate_limits() -> None:
    """Clear story/comment rate-limit buckets (used in automated tests)."""
    with _STORY_RATE_LOCK:
        _STORY_RATE_BUCKETS.clear()
        try:
            _STORY_RATE_LIMIT_PATH.unlink(missing_ok=True)
        except Exception:
            pass


def _enforce_rate_limit(scope: str, user_id: int, limit: int, window_sec: int, msg: str) -> None:
    now = time.time()
    key = f"{scope}:{user_id}"
    with _STORY_RATE_LOCK:
        if fcntl is not None:
            try:
                _STORY_RATE_LIMIT_PATH.parent.mkdir(parents=True, exist_ok=True)
                with open(_STORY_RATE_LIMIT_PATH, "a+", encoding="utf-8") as fh:
                    fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
                    try:
                        fh.seek(0)
                        raw = fh.read().strip()
                        state: dict[str, list[float]] = json.loads(raw) if raw else {}
                    except Exception:
                        state = {}
                    hits = [t for t in state.get(key, []) if now - t <= window_sec]
                    blocked = len(hits) >= limit
                    if not blocked:
                        hits.append(now)
                    if hits:
                        state[key] = hits
                    else:
                        state.pop(key, None)
                    fh.seek(0)
                    fh.truncate()
                    fh.write(json.dumps(state))
                    fh.flush()
                    fcntl.flock(fh.fileno(), fcntl.LOCK_UN)
                if blocked:
                    raise HTTPException(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        detail={"detail": msg, "code": "RATE_LIMITED"},
                        headers={"Retry-After": str(window_sec)},
                    )
                return
            except HTTPException:
                raise
            except Exception:
                pass

        bucket = _STORY_RATE_BUCKETS.setdefault(key, deque())
        while bucket and now - bucket[0] > window_sec:
            bucket.popleft()
        if len(bucket) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={"detail": msg, "code": "RATE_LIMITED"},
                headers={"Retry-After": str(window_sec)},
            )
        bucket.append(now)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={
            "detail": "Layanan Cerita Anak Kost sedang disiapkan. Coba beberapa saat lagi.",
            "code": "DATA_UNAVAILABLE",
        },
    )


def _clean_text(raw: str) -> str:
    cleaned = _HTML_TAG_RE.sub("", raw or "").strip()
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned


def _validate_image_url(raw: str | None) -> str | None:
    if raw is None:
        return None
    val = raw.strip()
    if not val:
        return None
    lower = val.lower()
    if lower.startswith(("javascript:", "data:", "vbscript:")):
        raise HTTPException(status_code=400, detail="URL gambar tidak valid.")
    if val.startswith(("/uploads/", "/storage/", "/media/")):
        return val
    parsed = urlparse(val)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Format URL gambar tidak didukung.")
    return val


def _is_staff_user(db: Any, user_id: int) -> bool:
    try:
        rows = db.table("users").select("role").eq("id", user_id).limit(1).execute().data or []
        role = str(rows[0].get("role") or "").strip().lower() if rows else ""
        return role in _ADMIN_ROLES
    except Exception:
        return False


def _enrich_stories(db: Any, rows: list[dict[str, Any]], viewer_id: int) -> list[dict[str, Any]]:
    if not rows:
        return []
    story_ids = [int(r["id"]) for r in rows if r.get("id") is not None]
    user_ids = sorted({int(r["user_id"]) for r in rows if r.get("user_id") is not None})
    kost_ids = sorted({int(r["kost_id"]) for r in rows if r.get("kost_id") is not None})

    user_map: dict[int, dict[str, Any]] = {}
    kost_map: dict[int, str] = {}
    like_counts: dict[int, int] = {}
    liked_by_me: set[int] = set()
    comment_counts: dict[int, int] = {}

    if user_ids:
        try:
            u_rows = (
                db.table("users")
                .select("id,name,avatar_url,role")
                .in_("id", user_ids)
                .execute()
                .data
                or []
            )
            for u in u_rows:
                uid = int(u["id"])
                user_map[uid] = {
                    "name": (u.get("name") or "").strip() or f"Penghuni #{uid}",
                    "avatar_url": u.get("avatar_url"),
                    "role": u.get("role") or "user",
                }
        except Exception:
            logger.debug("Optional story author enrichment failed")

    if kost_ids:
        try:
            k_rows = db.table("kosts").select("id,name").in_("id", kost_ids).execute().data or []
            for k in k_rows:
                kost_map[int(k["id"])] = k.get("name") or f"Kost #{k['id']}"
        except Exception:
            logger.debug("Optional story kost enrichment failed")

    if story_ids:
        try:
            l_rows = (
                db.table("community_story_likes")
                .select("story_id,user_id")
                .in_("story_id", story_ids)
                .execute()
                .data
                or []
            )
            for lk in l_rows:
                sid = int(lk["story_id"])
                like_counts[sid] = like_counts.get(sid, 0) + 1
                if int(lk["user_id"]) == viewer_id:
                    liked_by_me.add(sid)
        except Exception:
            logger.debug("Optional story like aggregation failed")

        try:
            c_rows = (
                db.table("community_story_comments")
                .select("story_id,status")
                .in_("story_id", story_ids)
                .execute()
                .data
                or []
            )
            for cm in c_rows:
                if str(cm.get("status") or "PUBLISHED") == "PUBLISHED":
                    sid = int(cm["story_id"])
                    comment_counts[sid] = comment_counts.get(sid, 0) + 1
        except Exception:
            logger.debug("Optional story comment aggregation failed")

    enriched: list[dict[str, Any]] = []
    for row in rows:
        sid = int(row["id"])
        uid = int(row["user_id"])
        author = user_map.get(uid, {"name": f"Penghuni #{uid}", "avatar_url": None, "role": "user"})
        kid = int(row["kost_id"]) if row.get("kost_id") is not None else None
        enriched.append(
            {
                **row,
                "author_name": author["name"],
                "author_avatar_url": author["avatar_url"],
                "author_role": author["role"],
                "kost_name": kost_map.get(kid) if kid is not None else None,
                "likes_count": like_counts[sid] if sid in like_counts else int(row.get("likes_count") or 0),
                "comments_count": (
                    comment_counts[sid] if sid in comment_counts else int(row.get("comments_count") or 0)
                ),
                "is_liked_by_me": sid in liked_by_me,
                "is_owner": uid == viewer_id,
            }
        )
    return enriched


class StoryCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    content: str = Field(min_length=3, max_length=1000)
    category: StoryCategory = "SEHARI_HARI"
    area_tag: str | None = Field(default=None, max_length=60)
    kost_id: int | None = Field(default=None, ge=1)
    image_url: str | None = Field(default=None, max_length=1000)


class StoryCommentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    content: str = Field(min_length=1, max_length=500)


class StoryReportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=3, max_length=300)


class StoryModerationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["PUBLISHED", "HIDDEN", "DELETED"]


@router.get("")
def list_stories(
    category: StoryCategory | None = Query(default=None),
    area_tag: str | None = Query(default=None, max_length=60),
    q: str | None = Query(default=None, max_length=100),
    sort: Literal["TERBARU", "POPULER"] = Query(default="TERBARU"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=15, ge=1, le=50),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List published community stories for logged-in users."""
    viewer_id = get_app_user_id(context)
    db = context.database
    start = (page - 1) * page_size
    try:
        query = db.table("community_stories").select(STORY_COLUMNS).eq("status", "PUBLISHED")
        if category:
            query = query.eq("category", category)
        if area_tag and area_tag.strip():
            query = query.ilike("area_tag", f"%{area_tag.strip()}%")
        if q and q.strip():
            clean_q = q.strip().replace("%", "")
            query = query.ilike("content", f"%{clean_q}%")
        if sort == "POPULER":
            query = query.order("likes_count", desc=True).order("created_at", desc=True)
        else:
            query = query.order("created_at", desc=True)

        rows = query.range(start, start + page_size).execute().data or []
    except Exception as exc:
        logger.warning("Failed to list community stories: %s", exc)
        raise _unavailable() from exc

    has_next = len(rows) > page_size
    sliced = rows[:page_size]
    return {
        "data": _enrich_stories(db, sliced, viewer_id),
        "pagination": {"page": page, "page_size": page_size, "has_next": has_next},
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_story(
    payload: StoryCreateRequest,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Publish a new daily story post as the authenticated user."""
    user_id = get_app_user_id(context)
    _enforce_rate_limit(
        "post",
        user_id,
        _POST_LIMIT,
        _POST_WINDOW_SEC,
        "Terlalu banyak postingan cerita dalam 10 menit. Tunggu sebentar ya.",
    )

    clean_content = _clean_text(payload.content)
    if len(clean_content) < 3:
        raise HTTPException(status_code=400, detail="Isi cerita minimal 3 karakter.")

    image_url = _validate_image_url(payload.image_url)
    area_clean = _clean_text(payload.area_tag)[:60] if payload.area_tag else None
    area_clean = area_clean or None

    db = context.database
    if payload.kost_id is not None:
        try:
            k_rows = db.table("kosts").select("id").eq("id", payload.kost_id).limit(1).execute().data or []
            if not k_rows:
                raise HTTPException(status_code=404, detail="Kost yang ditandai tidak ditemukan.")
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning("Failed to validate kost_id on story create: %s", exc)
            raise _unavailable() from exc

    now_iso = _now_iso()
    record = {
        "user_id": user_id,
        "kost_id": payload.kost_id,
        "category": payload.category,
        "area_tag": area_clean,
        "content": clean_content,
        "image_url": image_url,
        "likes_count": 0,
        "comments_count": 0,
        "status": "PUBLISHED",
        "created_at": now_iso,
        "updated_at": now_iso,
    }
    try:
        res = db.table("community_stories").insert(record).execute()
        created = res.data[0] if res.data else record
    except Exception as exc:
        logger.warning("Failed to insert community story: %s", exc)
        raise _unavailable() from exc

    return {"data": _enrich_stories(db, [created], user_id)[0], "message": "Cerita berhasil dibagikan."}


@router.delete("/{story_id}")
def delete_story(
    story_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Soft-delete a story post (allowed for author or platform admin)."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        rows = db.table("community_stories").select("id,user_id,status").eq("id", story_id).limit(1).execute().data or []
    except Exception as exc:
        raise _unavailable() from exc
    if not rows or rows[0].get("status") == "DELETED":
        raise HTTPException(status_code=404, detail="Cerita tidak ditemukan.")

    story = rows[0]
    if int(story["user_id"]) != user_id and not _is_staff_user(db, user_id):
        raise HTTPException(status_code=403, detail="Anda tidak berhak menghapus cerita ini.")

    try:
        db.table("community_stories").update(
            {"status": "DELETED", "updated_at": _now_iso()}
        ).eq("id", story_id).execute()
    except Exception as exc:
        raise _unavailable() from exc

    return {"deleted": True, "story_id": story_id, "message": "Cerita berhasil dihapus."}


@router.post("/{story_id}/like")
def toggle_story_like(
    story_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Toggle like state for the authenticated user on a published story."""
    user_id = get_app_user_id(context)
    db = context.database
    try:
        s_rows = (
            db.table("community_stories")
            .select("id,status,likes_count")
            .eq("id", story_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not s_rows or s_rows[0].get("status") != "PUBLISHED":
        raise HTTPException(status_code=404, detail="Cerita tidak ditemukan.")

    try:
        existing = (
            db.table("community_story_likes")
            .select("id")
            .eq("story_id", story_id)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            db.table("community_story_likes").delete().eq("id", existing[0]["id"]).execute()
            is_liked = False
        else:
            db.table("community_story_likes").insert(
                {"story_id": story_id, "user_id": user_id, "created_at": _now_iso()}
            ).execute()
            is_liked = True

        all_likes = (
            db.table("community_story_likes").select("id").eq("story_id", story_id).execute().data or []
        )
        new_count = len(all_likes)
        try:
            db.table("community_stories").update(
                {"likes_count": new_count, "updated_at": _now_iso()}
            ).eq("id", story_id).execute()
        except Exception:
            logger.debug("Non-blocking likes_count sync skipped")
    except Exception as exc:
        logger.warning("Failed to toggle story like: %s", exc)
        raise _unavailable() from exc

    return {"story_id": story_id, "is_liked_by_me": is_liked, "likes_count": new_count}


@router.get("/{story_id}/comments")
def list_story_comments(
    story_id: int = Path(ge=1),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=30, ge=1, le=100),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List published comments on a story."""
    viewer_id = get_app_user_id(context)
    db = context.database
    start = (page - 1) * page_size
    try:
        s_rows = (
            db.table("community_stories")
            .select("id,status")
            .eq("id", story_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not s_rows or s_rows[0].get("status") != "PUBLISHED":
            raise HTTPException(status_code=404, detail="Cerita tidak ditemukan.")

        rows = (
            db.table("community_story_comments")
            .select(COMMENT_COLUMNS)
            .eq("story_id", story_id)
            .eq("status", "PUBLISHED")
            .order("created_at", desc=False)
            .range(start, start + page_size)
            .execute()
            .data
            or []
        )
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to load story comments: %s", exc)
        raise _unavailable() from exc

    sliced = rows[:page_size]
    user_ids = sorted({int(r["user_id"]) for r in sliced if r.get("user_id") is not None})
    user_map: dict[int, dict[str, Any]] = {}
    if user_ids:
        try:
            u_rows = (
                db.table("users").select("id,name,avatar_url").in_("id", user_ids).execute().data or []
            )
            for u in u_rows:
                uid = int(u["id"])
                user_map[uid] = {
                    "name": (u.get("name") or "").strip() or f"Penghuni #{uid}",
                    "avatar_url": u.get("avatar_url"),
                }
        except Exception:
            pass

    data = []
    for row in sliced:
        uid = int(row["user_id"])
        uinfo = user_map.get(uid, {"name": f"Penghuni #{uid}", "avatar_url": None})
        data.append(
            {
                **row,
                "author_name": uinfo["name"],
                "author_avatar_url": uinfo["avatar_url"],
                "is_owner": uid == viewer_id,
            }
        )
    return {
        "data": data,
        "pagination": {"page": page, "page_size": page_size, "has_next": len(rows) > page_size},
    }


@router.post("/{story_id}/comments", status_code=status.HTTP_201_CREATED)
def create_story_comment(
    payload: StoryCommentRequest,
    story_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Post a comment on a published story."""
    user_id = get_app_user_id(context)
    _enforce_rate_limit(
        "comment",
        user_id,
        _COMMENT_LIMIT,
        _COMMENT_WINDOW_SEC,
        "Komentar terlalu cepat. Tunggu beberapa detik sebelum membalas lagi.",
    )

    clean_comment = _clean_text(payload.content)
    if not clean_comment:
        raise HTTPException(status_code=400, detail="Komentar tidak boleh kosong.")

    db = context.database
    try:
        s_rows = (
            db.table("community_stories")
            .select("id,user_id,status,comments_count")
            .eq("id", story_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc

    if not s_rows or s_rows[0].get("status") != "PUBLISHED":
        raise HTTPException(status_code=404, detail="Cerita tidak ditemukan.")

    story = s_rows[0]
    now_iso = _now_iso()
    record = {
        "story_id": story_id,
        "user_id": user_id,
        "content": clean_comment,
        "status": "PUBLISHED",
        "created_at": now_iso,
    }
    try:
        res = db.table("community_story_comments").insert(record).execute()
        created = res.data[0] if res.data else record
        all_comments = (
            db.table("community_story_comments")
            .select("id,status")
            .eq("story_id", story_id)
            .execute()
            .data
            or []
        )
        new_count = sum(1 for c in all_comments if str(c.get("status") or "PUBLISHED") == "PUBLISHED")
        try:
            db.table("community_stories").update(
                {"comments_count": new_count, "updated_at": now_iso}
            ).eq("id", story_id).execute()
        except Exception:
            logger.debug("Non-blocking comments_count sync skipped")
    except Exception as exc:
        logger.warning("Failed to insert story comment: %s", exc)
        raise _unavailable() from exc

    author_name = f"Penghuni #{user_id}"
    author_avatar = None
    try:
        u_rows = db.table("users").select("name,avatar_url").eq("id", user_id).limit(1).execute().data or []
        if u_rows:
            author_name = (u_rows[0].get("name") or "").strip() or author_name
            author_avatar = u_rows[0].get("avatar_url")
    except Exception:
        pass

    # Non-blocking notification to story owner
    story_owner_id = int(story["user_id"])
    if story_owner_id != user_id:
        try:
            db.table("notifications").insert(
                {
                    "user_id": story_owner_id,
                    "title": "Komentar Baru di Ceritamu",
                    "message": f"{author_name} mengomentari ceritamu: \"{clean_comment[:90]}\"",
                    "type": "STORY_COMMENT",
                    "is_read": False,
                    "data": {"story_id": story_id},
                    "created_at": now_iso,
                }
            ).execute()
        except Exception:
            logger.debug("Non-blocking story comment notification skipped")

    return {
        "data": {
            **created,
            "author_name": author_name,
            "author_avatar_url": author_avatar,
            "is_owner": True,
        },
        "comments_count": new_count,
        "message": "Komentar terkirim.",
    }


@router.post("/{story_id}/report", status_code=status.HTTP_201_CREATED)
def report_story(
    payload: StoryReportRequest,
    story_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Report an inappropriate story post for admin moderation."""
    user_id = get_app_user_id(context)
    reason = _clean_text(payload.reason)
    if len(reason) < 3:
        raise HTTPException(status_code=400, detail="Alasan laporan minimal 3 karakter.")

    db = context.database
    try:
        s_rows = (
            db.table("community_stories")
            .select("id,status")
            .eq("id", story_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if not s_rows or s_rows[0].get("status") != "PUBLISHED":
            raise HTTPException(status_code=404, detail="Cerita tidak ditemukan.")

        existing = (
            db.table("community_story_reports")
            .select("id")
            .eq("story_id", story_id)
            .eq("reporter_id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            return {"reported": True, "message": "Laporan Anda sebelumnya sudah tercatat."}

        db.table("community_story_reports").insert(
            {
                "story_id": story_id,
                "reporter_id": user_id,
                "reason": reason,
                "status": "BARU",
                "created_at": _now_iso(),
            }
        ).execute()
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to report story: %s", exc)
        raise _unavailable() from exc

    return {"reported": True, "message": "Laporan diterima dan akan ditinjau Admin."}


@admin_router.get("")
def admin_list_story_reports(
    report_status: Literal["BARU", "DITINJAU", "SELESAI", "DITOLAK"] | None = Query(default="BARU", alias="status"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """List reported community stories for admin moderation."""
    start = (page - 1) * page_size
    try:
        query = context.database.table("community_story_reports").select(REPORT_COLUMNS)
        if report_status:
            query = query.eq("status", report_status)
        rows = query.order("created_at", desc=True).range(start, start + page_size).execute().data or []
    except Exception as exc:
        raise _unavailable() from exc
    return {
        "data": rows[:page_size],
        "pagination": {"page": page, "page_size": page_size, "has_next": len(rows) > page_size},
    }


@admin_router.patch("/{story_id}")
def admin_moderate_story(
    payload: StoryModerationRequest,
    story_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """Hide, restore, or delete a story post as platform admin."""
    db = context.database
    try:
        rows = db.table("community_stories").select("id").eq("id", story_id).limit(1).execute().data or []
        if not rows:
            raise HTTPException(status_code=404, detail="Cerita tidak ditemukan.")
        db.table("community_stories").update(
            {"status": payload.status, "updated_at": _now_iso()}
        ).eq("id", story_id).execute()
        if payload.status in {"HIDDEN", "DELETED"}:
            try:
                db.table("community_story_reports").update({"status": "SELESAI"}).eq("story_id", story_id).execute()
            except Exception:
                pass
    except HTTPException:
        raise
    except Exception as exc:
        raise _unavailable() from exc
    return {"story_id": story_id, "status": payload.status, "message": "Status cerita diperbarui."}
