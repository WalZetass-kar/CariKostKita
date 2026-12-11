"""Fitur C (Ezar): Weighted Scoring Recommendations, Compare Kosts, and Full-Room Waitlist."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from html import escape
import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.kosts import PUBLIC_KOST_COLUMNS, _enrich_kost, _haversine_km
from app.mailer import _render_email_frame, send_email
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.recommendations")

router = APIRouter(tags=["recommendations-waitlist"])

PEKANBARU_CAMPUSES: dict[str, dict[str, Any]] = {
    "UNRI": {"code": "UNRI", "name": "Universitas Riau (Panam)", "lat": 0.4791, "lng": 101.3789},
    "UIR": {"code": "UIR", "name": "Universitas Islam Riau (Marpoyan)", "lat": 0.4431, "lng": 101.4552},
    "UIN": {"code": "UIN", "name": "UIN Suska Riau (Panam)", "lat": 0.4578, "lng": 101.3655},
    "SUDIRMAN": {"code": "SUDIRMAN", "name": "Pusat Kota / Jl. Sudirman", "lat": 0.5255, "lng": 101.4475},
    "PCR": {"code": "PCR", "name": "Politeknik Caltex Riau (Rumbai)", "lat": 0.5705, "lng": 101.4259},
    "UMRI": {"code": "UMRI", "name": "Universitas Muhammadiyah Riau", "lat": 0.5008, "lng": 101.4184},
    "UNILAK": {"code": "UNILAK", "name": "Universitas Lancang Kuning (Rumbai)", "lat": 0.5698, "lng": 101.4342},
    "LP3I": {"code": "LP3I", "name": "Politeknik LP3I Pekanbaru", "lat": 0.5178, "lng": 101.4495},
}

PREFERENCE_COLUMNS = (
    "id,user_id,max_budget,preferred_campus,gender_type,required_facilities,"
    "weight_price,weight_distance,weight_facilities,weight_rating,updated_at"
)
WAITLIST_COLUMNS = "id,kost_id,user_id,status,note,notified_at,created_at,updated_at"


class WeightedRecommendationRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    max_budget: float | None = Field(default=None, ge=0, le=50_000_000)
    campus: str | None = Field(default=None, max_length=32)
    gender_type: Literal["PUTRA", "PUTRI", "CAMPUR", "SEMUA"] | None = None
    required_facilities: list[str] = Field(default_factory=list, max_length=20)
    weight_price: int = Field(default=35, ge=0, le=100)
    weight_distance: int = Field(default=30, ge=0, le=100)
    weight_facilities: int = Field(default=20, ge=0, le=100)
    weight_rating: int = Field(default=15, ge=0, le=100)
    custom_lat: float | None = Field(default=None, ge=-90, le=90)
    custom_lng: float | None = Field(default=None, ge=-180, le=180)
    include_full: bool = False
    limit: int = Field(default=12, ge=1, le=50)


class UserPreferenceUpdate(BaseModel):
    model_config = ConfigDict(extra="ignore")

    max_budget: float | None = Field(default=None, ge=0, le=50_000_000)
    preferred_campus: str | None = Field(default=None, max_length=32)
    gender_type: Literal["PUTRA", "PUTRI", "CAMPUR", "SEMUA"] | None = None
    required_facilities: list[str] = Field(default_factory=list, max_length=20)
    weight_price: int = Field(default=35, ge=0, le=100)
    weight_distance: int = Field(default=30, ge=0, le=100)
    weight_facilities: int = Field(default=20, ge=0, le=100)
    weight_rating: int = Field(default=15, ge=0, le=100)


class WaitlistCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kost_id: int = Field(ge=1)
    note: str | None = Field(default=None, max_length=300)


def _normalize_weights(wp: int, wd: int, wf: int, wr: int) -> tuple[float, float, float, float]:
    total = wp + wd + wf + wr
    if total <= 0:
        return 0.35, 0.30, 0.20, 0.15
    return wp / total, wd / total, wf / total, wr / total


def _resolve_target_coords(
    campus: str | None, custom_lat: float | None, custom_lng: float | None
) -> tuple[tuple[float, float] | None, str | None]:
    if custom_lat is not None and custom_lng is not None:
        return (custom_lat, custom_lng), "CUSTOM"
    if campus and campus.strip():
        key = campus.strip().upper()
        info = PEKANBARU_CAMPUSES.get(key)
        if info:
            return (float(info["lat"]), float(info["lng"])), key
    return None, None


def _compute_price_score(price: float, max_budget: float | None) -> tuple[float, str | None]:
    if max_budget is None or max_budget <= 0:
        return 75.0, None
    if price <= 0:
        return 50.0, None
    if price <= max_budget:
        ratio = price / max_budget
        # Cheaper within budget gets slightly higher score (85..100)
        score = 85.0 + (1.0 - ratio) * 15.0
        return round(min(100.0, score), 1), "Sesuai anggaran bulanan"
    if price <= max_budget * 1.25:
        over_ratio = (price - max_budget) / (max_budget * 0.25)
        score = 65.0 - over_ratio * 45.0
        return round(max(15.0, score), 1), "Sedikit di atas anggaran"
    return 10.0, None


def _compute_distance_score(
    item: dict[str, Any], target_coords: tuple[float, float] | None
) -> tuple[float, float | None, str | None]:
    if target_coords is None:
        return 70.0, None, None
    lat = item.get("latitude")
    lng = item.get("longitude")
    if lat is None or lng is None:
        return 45.0, None, None
    try:
        dist_km = _haversine_km(target_coords[0], target_coords[1], float(lat), float(lng))
    except (TypeError, ValueError):
        return 45.0, None, None

    dist_rounded = round(dist_km, 2)
    if dist_km <= 1.0:
        return 100.0, dist_rounded, f"Sangat dekat ({dist_rounded} km)"
    if dist_km <= 3.0:
        score = 95.0 - ((dist_km - 1.0) / 2.0) * 20.0
        return round(score, 1), dist_rounded, f"Dekat tujuan ({dist_rounded} km)"
    if dist_km <= 6.0:
        score = 75.0 - ((dist_km - 3.0) / 3.0) * 30.0
        return round(score, 1), dist_rounded, f"Jarak menengah ({dist_rounded} km)"
    if dist_km <= 12.0:
        score = 45.0 - ((dist_km - 6.0) / 6.0) * 30.0
        return round(score, 1), dist_rounded, None
    return 10.0, dist_rounded, None


def _compute_facility_score(
    item_facilities: Any, required_facilities: list[str]
) -> tuple[float, list[str], str | None]:
    raw_list = item_facilities if isinstance(item_facilities, list) else []
    normalized_item = [str(f).strip().lower() for f in raw_list if str(f).strip()]
    req_clean = [f.strip() for f in required_facilities if f and f.strip()]

    if not req_clean:
        # Reward richer facility set when user didn't specify mandatory ones
        score = min(100.0, 40.0 + len(normalized_item) * 10.0)
        reason = f"{len(normalized_item)} fasilitas tersedia" if normalized_item else None
        return round(score, 1), [], reason

    matched: list[str] = []
    for req in req_clean:
        req_low = req.lower()
        if any(req_low in fac or fac in req_low for fac in normalized_item):
            matched.append(req)

    ratio = len(matched) / len(req_clean)
    score = round(ratio * 100.0, 1)
    if len(matched) == len(req_clean):
        reason = f"Semua {len(req_clean)} fasilitas pilihan tersedia"
    elif matched:
        reason = f"{len(matched)}/{len(req_clean)} fasilitas cocok"
    else:
        reason = None
    return score, matched, reason


def _compute_rating_score(item: dict[str, Any]) -> tuple[float, str | None]:
    rating_avg = float(item.get("rating_avg") or 0.0)
    rating_count = int(item.get("rating_count") or 0)
    if rating_count <= 0 or rating_avg <= 0:
        return 60.0, None
    score = round(min(100.0, (rating_avg / 5.0) * 100.0), 1)
    reason = f"Rating bagus ({rating_avg:.1f}/5)" if rating_avg >= 4.0 else None
    return score, reason


def score_kost_list(
    rows: list[dict[str, Any]], payload: WeightedRecommendationRequest
) -> list[dict[str, Any]]:
    """Compute weighted match score (0-100) and breakdown for each kost row."""
    wp, wd, wf, wr = _normalize_weights(
        payload.weight_price,
        payload.weight_distance,
        payload.weight_facilities,
        payload.weight_rating,
    )
    target_coords, campus_key = _resolve_target_coords(
        payload.campus, payload.custom_lat, payload.custom_lng
    )
    gender_filter = (
        payload.gender_type.strip().upper()
        if payload.gender_type and payload.gender_type.strip().upper() != "SEMUA"
        else None
    )

    scored_items: list[dict[str, Any]] = []
    for raw in rows:
        item = _enrich_kost(raw)
        item_gender = str(item.get("gender_type") or "CAMPUR").upper()
        if gender_filter and item_gender != gender_filter:
            # Allow CAMPUR only if caller didn't explicitly demand PUTRA/PUTRI?
            # Filter strictly to requested gender_type unless CAMPUR matches CAMPUR.
            continue

        price = float(item.get("harga") or item.get("price_min") or 0)
        p_score, p_reason = _compute_price_score(price, payload.max_budget)
        d_score, dist_km, d_reason = _compute_distance_score(item, target_coords)
        f_score, matched_fac, f_reason = _compute_facility_score(
            item.get("facilities") or item.get("fasilitas"), payload.required_facilities
        )
        r_score, r_reason = _compute_rating_score(item)

        total_score = round(
            (p_score * wp) + (d_score * wd) + (f_score * wf) + (r_score * wr),
            1,
        )
        reasons = [r for r in (p_reason, d_reason, f_reason, r_reason) if r]
        if int(item.get("kamar_tersedia") or 0) > 0:
            reasons.append(f"{int(item.get('kamar_tersedia'))} kamar tersedia")

        if dist_km is not None:
            item["campus_distance_km"] = dist_km
        if campus_key:
            item["target_campus"] = campus_key

        item["match_score"] = total_score
        item["matched_facilities"] = matched_fac
        item["match_reasons"] = reasons
        item["score_breakdown"] = {
            "price_score": p_score,
            "distance_score": d_score,
            "facilities_score": f_score,
            "rating_score": r_score,
            "weights": {
                "price": round(wp * 100, 1),
                "distance": round(wd * 100, 1),
                "facilities": round(wf * 100, 1),
                "rating": round(wr * 100, 1),
            },
        }
        scored_items.append(item)

    scored_items.sort(key=lambda x: float(x.get("match_score") or 0), reverse=True)
    return scored_items[: payload.limit]


@router.get("/api/v1/recommendations/campuses")
def list_supported_campuses() -> dict[str, Any]:
    """Return supported Pekanbaru campus reference points for distance scoring."""
    return {"data": list(PEKANBARU_CAMPUSES.values())}


@router.post("/api/v1/recommendations/score")
def recommend_kosts_weighted(payload: WeightedRecommendationRequest) -> dict[str, Any]:
    """Rank approved kosts using multi-criteria weighted scoring (0-100%)."""
    try:
        query = (
            get_database_client()
            .table("kosts")
            .select(PUBLIC_KOST_COLUMNS)
            .eq("verification_status", "APPROVED")
        )
        if not payload.include_full:
            query = query.eq("status", "TERSEDIA")
        else:
            query = query.in_("status", ["TERSEDIA", "PENUH"])
        rows = query.limit(250).execute().data or []
    except Exception as exc:
        logger.warning("Failed to query kosts for weighted scoring: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menghitung rekomendasi kost.",
        ) from exc

    ranked = score_kost_list(rows, payload)
    return {
        "data": ranked,
        "total": len(ranked),
        "criteria": payload.model_dump(),
    }


@router.get("/api/v1/recommendations/compare")
def compare_kosts_side_by_side(
    ids: str = Query(..., description="Daftar 2 sampai 3 ID kost dipisahkan koma, contoh: 1,2,3"),
    campus: str | None = Query(default=None, max_length=32),
) -> dict[str, Any]:
    """Compare 2 to 3 approved kosts side-by-side with summary highlights."""
    parsed_ids: list[int] = []
    for part in ids.split(","):
        cleaned = part.strip()
        if not cleaned:
            continue
        try:
            val = int(cleaned)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="ID kost harus berupa angka.") from exc
        if val > 0 and val not in parsed_ids:
            parsed_ids.append(val)

    if len(parsed_ids) < 2 or len(parsed_ids) > 3:
        raise HTTPException(
            status_code=400,
            detail="Pilih minimal 2 dan maksimal 3 kost untuk dibandingkan.",
        )

    try:
        rows = (
            get_database_client()
            .table("kosts")
            .select(PUBLIC_KOST_COLUMNS)
            .in_("id", parsed_ids)
            .eq("verification_status", "APPROVED")
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to load kosts for compare: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat data perbandingan kost.",
        ) from exc

    by_id = {int(r["id"]): _enrich_kost(r) for r in rows if r.get("id") is not None}
    ordered = [by_id[kid] for kid in parsed_ids if kid in by_id]
    if len(ordered) < 2:
        raise HTTPException(
            status_code=404,
            detail="Minimal 2 kost yang dipilih harus tersedia dan terverifikasi.",
        )

    target_coords, campus_key = _resolve_target_coords(campus, None, None)
    for item in ordered:
        _, dist_km, _ = _compute_distance_score(item, target_coords)
        if dist_km is not None:
            item["campus_distance_km"] = dist_km

    cheapest = min(ordered, key=lambda x: float(x.get("harga") or 0))
    highest_rated = max(ordered, key=lambda x: float(x.get("rating_avg") or 0))
    most_facilities = max(
        ordered,
        key=lambda x: len(x.get("facilities") or x.get("fasilitas") or []),
    )
    closest = (
        min(
            (x for x in ordered if x.get("campus_distance_km") is not None),
            key=lambda x: float(x["campus_distance_km"]),
            default=None,
        )
        if target_coords
        else None
    )

    return {
        "data": ordered,
        "summary": {
            "campus": campus_key,
            "cheapest_id": cheapest.get("id"),
            "highest_rated_id": highest_rated.get("id"),
            "most_facilities_id": most_facilities.get("id"),
            "closest_id": closest.get("id") if closest else None,
        },
    }


@router.get("/api/v1/recommendations/preferences")
def get_my_search_preferences(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Return authenticated user's saved weighted search preferences."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("user_search_preferences")
            .select(PREFERENCE_COLUMNS)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to fetch user search preferences: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat preferensi pencarian.",
        ) from exc

    if not rows:
        return {
            "data": {
                "user_id": user_id,
                "max_budget": None,
                "preferred_campus": None,
                "gender_type": "SEMUA",
                "required_facilities": [],
                "weight_price": 35,
                "weight_distance": 30,
                "weight_facilities": 20,
                "weight_rating": 15,
            }
        }
    return {"data": rows[0]}


@router.put("/api/v1/recommendations/preferences")
def upsert_my_search_preferences(
    payload: UserPreferenceUpdate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Save authenticated user's weighted search preferences."""
    user_id = get_app_user_id(context)
    record = {
        "user_id": user_id,
        "max_budget": payload.max_budget,
        "preferred_campus": payload.preferred_campus.strip().upper()
        if payload.preferred_campus
        else None,
        "gender_type": payload.gender_type,
        "required_facilities": [f.strip() for f in payload.required_facilities if f.strip()],
        "weight_price": payload.weight_price,
        "weight_distance": payload.weight_distance,
        "weight_facilities": payload.weight_facilities,
        "weight_rating": payload.weight_rating,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        existing = (
            context.database.table("user_search_preferences")
            .select("id")
            .eq("user_id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            res = (
                context.database.table("user_search_preferences")
                .update(record)
                .eq("user_id", user_id)
                .execute()
            )
        else:
            res = context.database.table("user_search_preferences").insert(record).execute()
        saved = res.data[0] if res.data else record
        return {"data": saved, "message": "Preferensi pencarian berhasil disimpan."}
    except Exception as exc:
        logger.warning("Failed to save user search preferences: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menyimpan preferensi pencarian.",
        ) from exc


@router.post("/api/v1/waitlists", status_code=status.HTTP_201_CREATED)
def join_kost_waitlist(
    payload: WaitlistCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Register authenticated user to a full kost waitlist."""
    user_id = get_app_user_id(context)
    try:
        kost_rows = (
            context.database.table("kosts")
            .select("id,name,status,kamar_tersedia,verification_status")
            .eq("id", payload.kost_id)
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to lookup kost %s for waitlist: %s", payload.kost_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memeriksa data kost.",
        ) from exc

    if not kost_rows:
        raise HTTPException(status_code=404, detail="Kost tidak ditemukan.")

    kost = kost_rows[0]
    if str(kost.get("verification_status") or "").upper() != "APPROVED":
        raise HTTPException(status_code=400, detail="Kost belum terverifikasi.")

    try:
        existing = (
            context.database.table("kost_waitlists")
            .select(WAITLIST_COLUMNS)
            .eq("kost_id", payload.kost_id)
            .eq("user_id", user_id)
            .eq("status", "ACTIVE")
            .limit(1)
            .execute()
            .data
            or []
        )
        if existing:
            return {
                "data": existing[0],
                "already_joined": True,
                "message": "Anda sudah terdaftar di daftar tunggu kost ini.",
            }

        insert_data = {
            "kost_id": payload.kost_id,
            "user_id": user_id,
            "status": "ACTIVE",
            "note": payload.note.strip() if payload.note else None,
        }
        res = context.database.table("kost_waitlists").insert(insert_data).execute()
        created = res.data[0] if res.data else insert_data
        return {
            "data": created,
            "already_joined": False,
            "message": f"Berhasil masuk daftar tunggu {kost.get('name')}. Kami akan mengabari Anda jika kamar tersedia.",
        }
    except Exception as exc:
        logger.error("Failed to create waitlist entry: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal mendaftar daftar tunggu.",
        ) from exc


@router.get("/api/v1/waitlists/my")
def list_my_waitlists(
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """List current user's waitlist entries enriched with kost summary."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("kost_waitlists")
            .select(WAITLIST_COLUMNS)
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(50)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to list user waitlists: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memuat daftar tunggu Anda.",
        ) from exc

    kost_ids = list({int(r["kost_id"]) for r in rows if r.get("kost_id") is not None})
    kost_map: dict[int, dict[str, Any]] = {}
    if kost_ids:
        try:
            k_rows = (
                context.database.table("kosts")
                .select(PUBLIC_KOST_COLUMNS)
                .in_("id", kost_ids)
                .execute()
                .data
                or []
            )
            kost_map = {int(k["id"]): _enrich_kost(k) for k in k_rows if k.get("id") is not None}
        except Exception as exc:
            logger.warning("Failed to enrich waitlist kosts: %s", exc)

    enriched = []
    for row in rows:
        kid = int(row["kost_id"]) if row.get("kost_id") is not None else None
        enriched.append({**row, "kost": kost_map.get(kid) if kid else None})
    return {"data": enriched, "total": len(enriched)}


@router.get("/api/v1/waitlists/status/{kost_id}")
def get_my_waitlist_status(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Check whether caller has an ACTIVE waitlist entry for a kost."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("kost_waitlists")
            .select(WAITLIST_COLUMNS)
            .eq("kost_id", kost_id)
            .eq("user_id", user_id)
            .eq("status", "ACTIVE")
            .limit(1)
            .execute()
            .data
            or []
        )
        return {"is_waiting": bool(rows), "data": rows[0] if rows else None}
    except Exception as exc:
        logger.warning("Failed to check waitlist status: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memeriksa status daftar tunggu.",
        ) from exc


@router.delete("/api/v1/waitlists/{kost_id}")
def cancel_my_waitlist(
    kost_id: int = Path(ge=1),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Cancel caller's ACTIVE waitlist entry for a kost."""
    user_id = get_app_user_id(context)
    try:
        rows = (
            context.database.table("kost_waitlists")
            .select("id")
            .eq("kost_id", kost_id)
            .eq("user_id", user_id)
            .eq("status", "ACTIVE")
            .execute()
            .data
            or []
        )
        if not rows:
            raise HTTPException(status_code=404, detail="Anda tidak terdaftar di waitlist kost ini.")

        context.database.table("kost_waitlists").update(
            {"status": "CANCELLED", "updated_at": datetime.now(timezone.utc).isoformat()}
        ).eq("kost_id", kost_id).eq("user_id", user_id).eq("status", "ACTIVE").execute()
        return {"cancelled": True, "kost_id": kost_id}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to cancel waitlist: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal membatalkan daftar tunggu.",
        ) from exc


def _send_email_non_blocking(to_email: str, subject: str, html_body: str, text_body: str) -> None:
    """Safely dispatch async send_email from sync FastAPI route without raising."""
    try:
        try:
            loop = asyncio.get_running_loop()
            loop.create_task(
                send_email(
                    to=to_email,
                    subject=subject,
                    html_body=html_body,
                    text_body=text_body,
                )
            )
        except RuntimeError:
            asyncio.run(
                send_email(
                    to=to_email,
                    subject=subject,
                    html_body=html_body,
                    text_body=text_body,
                )
            )
    except Exception as exc:
        logger.warning("Waitlist email dispatch failed for %s: %s", to_email, exc)


def notify_waitlist_if_available(
    database: Any,
    kost_id: int,
    *,
    kost_name: str | None = None,
) -> int:
    """Non-blocking hook: notify ACTIVE waitlist users via in-app notification and email."""
    try:
        active_rows = (
            database.table("kost_waitlists")
            .select("id,user_id")
            .eq("kost_id", kost_id)
            .eq("status", "ACTIVE")
            .execute()
            .data
            or []
        )
        if not active_rows:
            return 0

        resolved_name = kost_name
        if not resolved_name:
            k_rows = (
                database.table("kosts")
                .select("name")
                .eq("id", kost_id)
                .limit(1)
                .execute()
                .data
                or []
            )
            resolved_name = str(k_rows[0].get("name")) if k_rows and k_rows[0].get("name") else f"Kost #{kost_id}"

        user_ids = list({int(r["user_id"]) for r in active_rows if r.get("user_id") is not None})
        users_map: dict[int, dict[str, Any]] = {}
        if user_ids:
            u_rows = (
                database.table("users")
                .select("id,email,name")
                .in_("id", user_ids)
                .execute()
                .data
                or []
            )
            users_map = {int(u["id"]): u for u in u_rows if u.get("id") is not None}

        now_iso = datetime.now(timezone.utc).isoformat()
        notified_count = 0

        for uid in user_ids:
            title = f"Kamar Tersedia: {resolved_name}"
            message = f"Kabar baik! {resolved_name} kini memiliki kamar yang tersedia. Segera cek atau ajukan survei sebelum penuh kembali."
            try:
                database.table("notifications").insert(
                    {
                        "user_id": uid,
                        "title": title,
                        "message": message,
                        "type": "WAITLIST_AVAILABLE",
                        "is_read": False,
                        "data": {"kost_id": kost_id, "kost_name": resolved_name},
                    }
                ).execute()
            except Exception as notif_exc:
                logger.warning("Failed to insert waitlist notification for user %s: %s", uid, notif_exc)

            user_info = users_map.get(uid)
            email = (user_info or {}).get("email")
            if email:
                recipient_name = escape(str((user_info or {}).get("name") or "Pencari Kost"))
                safe_kost = escape(resolved_name)
                html_body = _render_email_frame(
                    preheader=f"Kamar di {resolved_name} kini tersedia!",
                    title="Kamar Kost Kembali Tersedia",
                    body_html=(
                        f"<p style='margin:0 0 12px'>Halo <strong>{recipient_name}</strong>,</p>"
                        f"<p style='margin:0 0 12px'>Kost yang Anda tunggu, <strong>{safe_kost}</strong>, "
                        f"kini kembali memiliki kamar yang <strong>TERSEDIA</strong>.</p>"
                        "<p style='margin:0'>Silakan buka aplikasi atau portal CariKostKita untuk mengajukan survei atau booking kamar sebelum terisi kembali.</p>"
                    ),
                    footer_note="Email otomatis dari fitur Waitlist CariKostKita.",
                )
                try:
                    _send_email_non_blocking(
                        to_email=str(email),
                        subject=f"[CariKostKita] Kamar Tersedia di {resolved_name}",
                        html_body=html_body,
                        text_body=message,
                    )
                except Exception as mail_exc:
                    logger.warning("Waitlist email failed for user %s: %s", uid, mail_exc)

            notified_count += 1

        database.table("kost_waitlists").update(
            {"status": "NOTIFIED", "notified_at": now_iso, "updated_at": now_iso}
        ).eq("kost_id", kost_id).eq("status", "ACTIVE").execute()

        return notified_count
    except Exception as exc:
        logger.warning("Waitlist notification hook failed safely for kost %s: %s", kost_id, exc)
        return 0
