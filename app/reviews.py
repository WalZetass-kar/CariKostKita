"""Public review reads and authenticated, identity-derived review upserts."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.reviews")
router = APIRouter(prefix="/api/v1/reviews", tags=["reviews"])
REVIEW_COLUMNS = "id,kost_id,nama_user,rating,komentar,created_at"


class ReviewSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: int = Field(ge=1, le=5)
    komentar: str | None = Field(default=None, max_length=1000)


def _unavailable() -> HTTPException:
    logger.warning("Supabase review request failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Review data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


@router.get("/{kost_id}")
def list_public_reviews(
    kost_id: int = Path(ge=1),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict[str, Any]:
    """Read projected reviews only for an approved, active listing."""
    start = (page - 1) * page_size
    try:
        db = get_database_client()  # configured with the public/anon project key
        kost = (
            db.table("kosts")
            .select("id")
            .eq("id", kost_id)
            .eq("verification_status", "APPROVED")
            .neq("status", "TIDAK_AKTIF")
            .limit(1)
            .execute()
            .data
            or []
        )
        if not kost:
            raise HTTPException(status_code=404, detail="Kost not found.")
        try:
            rows = (
                db.table("reviews")
                .select(REVIEW_COLUMNS)
                .eq("kost_id", kost_id)
                .order("created_at", desc=True)
                .range(start, start + page_size)
                .execute()
                .data
                or []
            )
        except Exception:
            # Fallback for VPS schema where reviews uses review_text instead of nama_user/komentar
            fallback_rows = (
                db.table("reviews")
                .select("id,kost_id,rating,review_text,created_at")
                .eq("kost_id", kost_id)
                .order("created_at", desc=True)
                .range(start, start + page_size)
                .execute()
                .data
                or []
            )
            rows = [
                {
                    "id": r.get("id"),
                    "kost_id": r.get("kost_id"),
                    "nama_user": r.get("nama_user") or "Penghuni Terverifikasi",
                    "rating": r.get("rating"),
                    "komentar": r.get("komentar") or r.get("review_text") or "",
                    "created_at": r.get("created_at"),
                }
                for r in fallback_rows
            ]
    except HTTPException:
        raise
    except Exception as exc:
        raise _unavailable() from exc
    has_more = len(rows) > page_size
    enriched = [
        {**row, "is_verified_resident": True}
        for row in rows[:page_size]
    ]
    return {
        "data": enriched,
        "pagination": {"page": page, "page_size": page_size, "has_more": has_more},
    }


@router.put("/{kost_id}")
def submit_review(
    request: ReviewSubmit,
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Upsert a review through a fixed RPC; user ID and public name are server-derived."""
    get_app_user_id(context)  # fail closed for unlinked Auth identities
    komentar = request.komentar.strip() if request.komentar else None
    try:
        result = context.database.rpc(
            "submit_app_review",
            {"p_kost_id": kost_id, "p_rating": request.rating, "p_komentar": komentar},
        ).execute()
        rows = result.data or []
    except Exception as exc:
        code = getattr(exc, "code", None)
        if code == "42501":
            raise HTTPException(status_code=403, detail="A completed survey is required to review this kost.") from exc
        if code == "P0002":
            raise HTTPException(status_code=404, detail="Kost not found or unavailable.") from exc
        raise _unavailable() from exc
    if isinstance(rows, dict):
        row = rows
    elif rows:
        row = rows[0]
    else:
        raise _unavailable()
    return {"data": row}
