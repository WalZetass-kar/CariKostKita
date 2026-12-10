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
REVIEW_COLUMNS = (
    "id,kost_id,nama_user,rating,komentar,created_at,is_verified_stay,"
    "cleanliness_rating,safety_rating,accuracy_rating,owner_response_rating"
)


class ReviewSubmit(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rating: int = Field(ge=1, le=5)
    komentar: str | None = Field(default=None, max_length=1000)
    cleanliness_rating: int | None = Field(default=None, ge=1, le=5)
    safety_rating: int | None = Field(default=None, ge=1, le=5)
    accuracy_rating: int | None = Field(default=None, ge=1, le=5)
    owner_response_rating: int | None = Field(default=None, ge=1, le=5)


def _unavailable() -> HTTPException:
    logger.warning("Supabase review request failed")
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail={"detail": "Review data is temporarily unavailable.", "code": "DATA_UNAVAILABLE"},
    )


def _owner_trust(db: Any, kost_id: int) -> dict[str, int | str | None]:
    """Return a public aggregate; no tenant/booking identity leaves the server."""
    try:
        kost_rows = db.table("kosts").select("owner_id").eq("id", kost_id).limit(1).execute().data or []
        if not kost_rows or kost_rows[0].get("owner_id") is None:
            return {"owner_trust_score": None, "owner_verified_review_count": 0, "owner_trust_label": None}
        owner_id = kost_rows[0]["owner_id"]
        owner_kosts = db.table("kosts").select("id").eq("owner_id", owner_id).execute().data or []
        owner_kost_ids = [row.get("id") for row in owner_kosts if row.get("id") is not None]
        if not owner_kost_ids:
            return {"owner_trust_score": None, "owner_verified_review_count": 0, "owner_trust_label": None}
        reviews = (
            db.table("reviews")
            .select("rating,cleanliness_rating,safety_rating,accuracy_rating,owner_response_rating")
            .in_("kost_id", owner_kost_ids)
            .eq("is_verified_stay", True)
            .execute()
            .data
            or []
        )
        if not reviews:
            return {"owner_trust_score": None, "owner_verified_review_count": 0, "owner_trust_label": None}
        overall = sum(float(row.get("rating") or 0) for row in reviews) / len(reviews)
        subs = [
            float(row[key])
            for row in reviews
            for key in ("cleanliness_rating", "safety_rating", "accuracy_rating", "owner_response_rating")
            if row.get(key) is not None
        ]
        sub_average = sum(subs) / len(subs) if subs else overall
        score = round(((overall * 0.7) + (sub_average * 0.3)) * 20)
        label = "Sangat Tepercaya" if score >= 85 else "Tepercaya" if score >= 70 else "Perlu Ditinjau"
        return {"owner_trust_score": score, "owner_verified_review_count": len(reviews), "owner_trust_label": label}
    except Exception:
        return {"owner_trust_score": None, "owner_verified_review_count": 0, "owner_trust_label": None}


@router.get("/{kost_id}/eligibility")
def verified_stay_review_eligibility(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, bool]:
    """Whether the caller has a paid stay, evaluated from trusted booking data."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("bookings")
            .select("id")
            .eq("kost_id", kost_id)
            .eq("pencari_id", user_id)
            .in_("status", ["LUNAS", "SELESAI"])
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        raise _unavailable() from exc
    return {"eligible": bool(rows)}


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
    trust = _owner_trust(db, kost_id)
    enriched = [
        {
            **row,
            "nama_user": row.get("nama_user") or "Penghuni Terverifikasi",
            "is_verified_stay": bool(row.get("is_verified_stay")),
            "is_verified_resident": bool(row.get("is_verified_stay")),
            **trust,
        }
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
            "submit_verified_stay_review",
            {
                "p_kost_id": kost_id, "p_rating": request.rating, "p_komentar": komentar,
                "p_cleanliness_rating": request.cleanliness_rating,
                "p_safety_rating": request.safety_rating,
                "p_accuracy_rating": request.accuracy_rating,
                "p_owner_response_rating": request.owner_response_rating,
            },
        ).execute()
        rows = result.data or []
    except Exception as exc:
        code = getattr(exc, "code", None)
        if code == "42501":
            raise HTTPException(status_code=403, detail="A paid verified stay is required to review this kost.") from exc
        if code == "P0002":
            raise HTTPException(status_code=404, detail="Kost not found or unavailable.") from exc
        raise _unavailable() from exc
    if isinstance(rows, dict):
        row = rows
    elif rows:
        row = rows[0]
    else:
        raise _unavailable()
    return {"data": {**row, **_owner_trust(context.database, kost_id)}}
