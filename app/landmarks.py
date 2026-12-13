"""Feature J (CariKostKita v2.0 - Iqbal): Environment Indicators, Trans Metro Pekanbaru Stops & Nearby Landmarks.

Additive, non-breaking module:
- Keeps `GET /api/v1/kost` untouched to preserve v1 contract & SSR performance.
- Uses existing `_haversine_km` from `app.kosts`.
- Gracefully handles missing kost coordinates and unseeded distance caches.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import AuthenticatedContext, get_app_user_id, get_authenticated_context
from app.kosts import _haversine_km
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.landmarks")
router = APIRouter(tags=["landmarks"])

LANDMARK_COLUMNS = (
    "id,code,name,category,corridor_info,address,district,city,"
    "latitude,longitude,is_active,created_at,updated_at"
)
DISTANCE_COLUMNS = "id,kost_id,landmark_id,distance_km,walking_minutes,driving_minutes,calculated_at"

LandmarkCategory = Literal[
    "HALTE_TMP",
    "KAMPUS",
    "KESEHATAN",
    "MINIMARKET",
    "IBADAH",
    "LAUNDRY",
    "KULINER",
    "FASILITAS_UMUM",
]

ADMIN_ROLES = {"admin", "super_admin", "developer"}
OWNER_ROLES = {"owner", "pemilik", "admin", "super_admin", "developer"}

# Fallback read-only Pekanbaru landmarks if DB migration seed has not been run yet.
FALLBACK_PEKANBARU_LANDMARKS: list[dict[str, Any]] = [
    {
        "id": 9001,
        "code": "TMP_UNRI_PANAM",
        "name": "Halte TMP Kampus UNRI Panam",
        "category": "HALTE_TMP",
        "corridor_info": "Koridor 1 (Pelita Pantai - Pandau) / Koridor 4A (Panam - Pasar Pusat)",
        "address": "Jl. HR Soebrantas Km 12,5",
        "district": "Binawidya",
        "city": "Kota Pekanbaru",
        "latitude": 0.4648,
        "longitude": 101.3804,
        "is_active": True,
    },
    {
        "id": 9002,
        "code": "TMP_UIN_SUSKA",
        "name": "Halte TMP UIN Suska Riau",
        "category": "HALTE_TMP",
        "corridor_info": "Koridor 4A (Panam - Pasar Pusat) / Feeder Panam",
        "address": "Jl. HR Soebrantas Km 15",
        "district": "Tuah Madani",
        "city": "Kota Pekanbaru",
        "latitude": 0.4601,
        "longitude": 101.3662,
        "is_active": True,
    },
    {
        "id": 9003,
        "code": "TMP_UIR_MARPOYAN",
        "name": "Halte TMP Kampus UIR Marpoyan",
        "category": "HALTE_TMP",
        "corridor_info": "Koridor 1 (Pelita Pantai - Pandau) / Koridor 3 (Bandara - UIR)",
        "address": "Jl. Kaharuddin Nasution",
        "district": "Marpoyan Damai",
        "city": "Kota Pekanbaru",
        "latitude": 0.4452,
        "longitude": 101.4543,
        "is_active": True,
    },
    {
        "id": 9004,
        "code": "TMP_SUDIRMAN_MPP",
        "name": "Halte TMP MPP / Sudirman Pusat",
        "category": "HALTE_TMP",
        "corridor_info": "Koridor 1 / Koridor 2 / Koridor 4A (Transit Utama)",
        "address": "Jl. Jenderal Sudirman",
        "district": "Sukajadi",
        "city": "Kota Pekanbaru",
        "latitude": 0.5252,
        "longitude": 101.4474,
        "is_active": True,
    },
    {
        "id": 9005,
        "code": "TMP_RUMBAI_PCR",
        "name": "Halte TMP Rumbai / Akses PCR",
        "category": "HALTE_TMP",
        "corridor_info": "Koridor 2 (Terminal BRPS - Rumbai)",
        "address": "Jl. Yos Sudarso, Rumbai",
        "district": "Rumbai",
        "city": "Kota Pekanbaru",
        "latitude": 0.5665,
        "longitude": 101.4302,
        "is_active": True,
    },
    {
        "id": 9006,
        "code": "KAMPUS_UNRI",
        "name": "Universitas Riau (UNRI) Bina Widya",
        "category": "KAMPUS",
        "corridor_info": None,
        "address": "Kampus Bina Widya Km 12,5",
        "district": "Binawidya",
        "city": "Kota Pekanbaru",
        "latitude": 0.4791,
        "longitude": 101.3789,
        "is_active": True,
    },
    {
        "id": 9007,
        "code": "KAMPUS_UIN",
        "name": "UIN Suska Riau",
        "category": "KAMPUS",
        "corridor_info": None,
        "address": "Jl. HR Soebrantas Km 15",
        "district": "Tuah Madani",
        "city": "Kota Pekanbaru",
        "latitude": 0.4578,
        "longitude": 101.3655,
        "is_active": True,
    },
    {
        "id": 9008,
        "code": "KAMPUS_UIR",
        "name": "Universitas Islam Riau (UIR)",
        "category": "KAMPUS",
        "corridor_info": None,
        "address": "Jl. Kaharuddin Nasution No. 113",
        "district": "Marpoyan Damai",
        "city": "Kota Pekanbaru",
        "latitude": 0.4431,
        "longitude": 101.4552,
        "is_active": True,
    },
    {
        "id": 9009,
        "code": "RS_AWAL_BROS_PANAM",
        "name": "RS Awal Bros Panam",
        "category": "KESEHATAN",
        "corridor_info": None,
        "address": "Jl. HR Soebrantas No. 88",
        "district": "Binawidya",
        "city": "Kota Pekanbaru",
        "latitude": 0.4664,
        "longitude": 101.3911,
        "is_active": True,
    },
    {
        "id": 9010,
        "code": "IBADAH_MASJID_UNRI",
        "name": "Masjid Arfaunnass Kampus UNRI",
        "category": "IBADAH",
        "corridor_info": None,
        "address": "Kawasan Kampus Bina Widya UNRI",
        "district": "Binawidya",
        "city": "Kota Pekanbaru",
        "latitude": 0.4765,
        "longitude": 101.3802,
        "is_active": True,
    },
    {
        "id": 9011,
        "code": "MINI_PANAM_SOEBRANTAS",
        "name": "Sentra Minimarket & ATM Soebrantas Panam",
        "category": "MINIMARKET",
        "corridor_info": None,
        "address": "Jl. HR Soebrantas, Simpang Baru",
        "district": "Binawidya",
        "city": "Kota Pekanbaru",
        "latitude": 0.4671,
        "longitude": 101.3819,
        "is_active": True,
    },
    {
        "id": 9012,
        "code": "LAUNDRY_PANAM_BINA",
        "name": "Sentra Laundry Mahasiswa Bina Widya",
        "category": "LAUNDRY",
        "corridor_info": None,
        "address": "Jl. Bina Krida, Simpang Baru",
        "district": "Binawidya",
        "city": "Kota Pekanbaru",
        "latitude": 0.4748,
        "longitude": 101.3827,
        "is_active": True,
    },
]


class AreaLandmarkCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    code: str = Field(min_length=2, max_length=64)
    name: str = Field(min_length=2, max_length=160)
    category: LandmarkCategory
    corridor_info: str | None = Field(default=None, max_length=255)
    address: str | None = Field(default=None, max_length=255)
    district: str | None = Field(default=None, max_length=100)
    city: str = Field(default="Kota Pekanbaru", min_length=2, max_length=100)
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    is_active: bool = True


class AreaLandmarkUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=160)
    category: LandmarkCategory | None = None
    corridor_info: str | None = Field(default=None, max_length=255)
    address: str | None = Field(default=None, max_length=255)
    district: str | None = Field(default=None, max_length=100)
    city: str | None = Field(default=None, min_length=2, max_length=100)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    is_active: bool | None = None


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _resolve_db_role(context: AuthenticatedContext, user_id: int) -> str:
    try:
        rows = (
            context.database.table("users")
            .select("role")
            .eq("id", user_id)
            .limit(1)
            .execute()
            .data
            or []
        )
        if rows:
            return str(rows[0].get("role") or "user").strip().lower()
    except Exception as exc:
        logger.warning("Failed to resolve DB role for user %s: %s", user_id, exc)
    return "user"


def _has_valid_coords(lat: Any, lng: Any) -> tuple[bool, float, float]:
    if lat is None or lng is None:
        return False, 0.0, 0.0
    try:
        lat_f = float(lat)
        lng_f = float(lng)
    except (TypeError, ValueError):
        return False, 0.0, 0.0
    if not (-90.0 <= lat_f <= 90.0 and -180.0 <= lng_f <= 180.0):
        return False, 0.0, 0.0
    if lat_f == 0.0 and lng_f == 0.0:
        return False, 0.0, 0.0
    return True, lat_f, lng_f


def _estimate_travel_minutes(distance_km: float) -> tuple[int, int]:
    walking = max(1, int(round((distance_km / 4.5) * 60.0)))
    driving = max(1, int(round((distance_km / 28.0) * 60.0)))
    return walking, driving


def _format_nearby_item(landmark: dict[str, Any], distance_km: float, walking_min: int, driving_min: int) -> dict[str, Any]:
    return {
        "landmark_id": int(landmark["id"]),
        "code": landmark.get("code"),
        "name": landmark.get("name"),
        "category": str(landmark.get("category") or "FASILITAS_UMUM").upper(),
        "corridor_info": landmark.get("corridor_info"),
        "address": landmark.get("address"),
        "district": landmark.get("district"),
        "city": landmark.get("city") or "Kota Pekanbaru",
        "latitude": float(landmark["latitude"]),
        "longitude": float(landmark["longitude"]),
        "distance_km": round(float(distance_km), 2),
        "walking_minutes": int(walking_min),
        "driving_minutes": int(driving_min),
    }


def build_environment_indicators(
    items: list[dict[str, Any]],
) -> tuple[int, str, list[dict[str, Any]]]:
    """Build deterministic, grounded environment badges and 0-100 score from nearby landmarks."""
    score = 0
    badges: list[dict[str, Any]] = []

    by_cat: dict[str, list[dict[str, Any]]] = {}
    for item in items:
        cat = str(item.get("category") or "").upper()
        by_cat.setdefault(cat, []).append(item)

    tmp_list = by_cat.get("HALTE_TMP", [])
    if tmp_list:
        nearest_tmp = tmp_list[0]
        d_tmp = float(nearest_tmp["distance_km"])
        if d_tmp <= 1.0:
            score += 30
            badges.append(
                {
                    "key": "DEKAT_HALTE_TMP",
                    "label": "Dekat Halte Trans Metro Pekanbaru",
                    "tone": "emerald",
                    "detail": f"{nearest_tmp['name']} ({d_tmp:.2f} km · ~{nearest_tmp['walking_minutes']} mnt jalan kaki)",
                }
            )
        elif d_tmp <= 2.0:
            score += 20
            badges.append(
                {
                    "key": "AKSES_TMP_MUDAH",
                    "label": "Akses Trans Metro Mudah",
                    "tone": "emerald",
                    "detail": f"{nearest_tmp['name']} ({d_tmp:.2f} km · ~{nearest_tmp['driving_minutes']} mnt motor)",
                }
            )
        elif d_tmp <= 3.5:
            score += 10

    campus_list = by_cat.get("KAMPUS", [])
    if campus_list:
        nearest_campus = campus_list[0]
        d_campus = float(nearest_campus["distance_km"])
        if d_campus <= 2.0:
            score += 25
            badges.append(
                {
                    "key": "DEKAT_KAMPUS",
                    "label": f"Dekat {nearest_campus['name']}",
                    "tone": "maroon",
                    "detail": f"Jarak {d_campus:.2f} km (~{nearest_campus['driving_minutes']} mnt berkendara)",
                }
            )
        elif d_campus <= 4.0:
            score += 15
            badges.append(
                {
                    "key": "AKSES_KAMPUS",
                    "label": "Terjangkau ke Area Kampus",
                    "tone": "amber",
                    "detail": f"{nearest_campus['name']} ({d_campus:.2f} km)",
                }
            )

    health_list = by_cat.get("KESEHATAN", [])
    if health_list:
        nearest_health = health_list[0]
        d_health = float(nearest_health["distance_km"])
        if d_health <= 2.5:
            score += 15
            badges.append(
                {
                    "key": "DEKAT_KESEHATAN",
                    "label": "Dekat Layanan Kesehatan",
                    "tone": "blue",
                    "detail": f"{nearest_health['name']} ({d_health:.2f} km)",
                }
            )
        elif d_health <= 5.0:
            score += 8

    daily_cats = ("MINIMARKET", "LAUNDRY", "IBADAH")
    nearby_daily_count = 0
    for cat in daily_cats:
        cat_items = by_cat.get(cat, [])
        if cat_items and float(cat_items[0]["distance_km"]) <= 2.0:
            score += 10
            nearby_daily_count += 1

    if nearby_daily_count >= 2:
        badges.append(
            {
                "key": "FASILITAS_HARIAN_LENGKAP",
                "label": "Fasilitas Harian Lengkap",
                "tone": "gold",
                "detail": "Tersedia akses minimarket, laundry, atau tempat ibadah dalam radius 2 km",
            }
        )
    elif by_cat.get("IBADAH") and float(by_cat["IBADAH"][0]["distance_km"]) <= 1.5:
        nearest_ibadah = by_cat["IBADAH"][0]
        badges.append(
            {
                "key": "DEKAT_IBADAH",
                "label": "Dekat Tempat Ibadah",
                "tone": "gold",
                "detail": f"{nearest_ibadah['name']} ({nearest_ibadah['distance_km']:.2f} km)",
            }
        )

    score = min(100, score)
    if score >= 80:
        label = "Sangat Strategis"
    elif score >= 60:
        label = "Strategis"
    elif score >= 40:
        label = "Cukup Terjangkau"
    else:
        label = "Area Tenang"

    return score, label, badges


def _load_active_landmarks(db: Any) -> tuple[list[dict[str, Any]], bool]:
    """Load active landmarks from PostgreSQL; fallback to curated Pekanbaru set if table empty."""
    try:
        rows = (
            db.table("area_landmarks")
            .select(LANDMARK_COLUMNS)
            .eq("is_active", True)
            .order("category", desc=False)
            .order("name", desc=False)
            .execute()
            .data
            or []
        )
        if rows:
            return rows, False
    except Exception as exc:
        logger.warning("Falling back to built-in Pekanbaru landmarks (DB read failed): %s", exc)
    return list(FALLBACK_PEKANBARU_LANDMARKS), True


# --- Public Landmark & Kost Environment Endpoints ---


@router.get("/api/v1/landmarks")
def list_public_landmarks(
    category: LandmarkCategory | None = Query(default=None),
    district: str | None = Query(default=None, max_length=100),
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=100, ge=1, le=200),
) -> dict[str, Any]:
    """List curated Pekanbaru landmarks (Trans Metro stops, campuses, clinics, daily amenities)."""
    db = get_database_client()
    rows, used_fallback = _load_active_landmarks(db)

    filtered = rows
    if category:
        cat_upper = category.upper()
        filtered = [r for r in filtered if str(r.get("category") or "").upper() == cat_upper]
    if district and district.strip():
        d_key = district.strip().lower()
        filtered = [r for r in filtered if d_key in str(r.get("district") or "").lower()]
    if q and q.strip():
        q_key = q.strip().lower()
        filtered = [
            r
            for r in filtered
            if q_key in str(r.get("name") or "").lower()
            or q_key in str(r.get("corridor_info") or "").lower()
            or q_key in str(r.get("address") or "").lower()
            or q_key in str(r.get("district") or "").lower()
        ]

    final_rows = filtered[:limit]
    return {
        "data": final_rows,
        "total": len(final_rows),
        "source": "fallback_seed" if used_fallback else "database",
    }


@router.get("/api/v1/kost/{kost_id}/landmarks")
def get_kost_landmarks(
    kost_id: int = Path(ge=1),
    radius_km: float = Query(default=5.0, ge=0.5, le=25.0),
    category: LandmarkCategory | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
) -> dict[str, Any]:
    """Return nearby Pekanbaru landmarks, Trans Metro stops, and curated environment indicators for a kost."""
    db = get_database_client()
    try:
        kost_rows = (
            db.table("kosts")
            .select("id,name,latitude,longitude,district,city,status,verification_status")
            .eq("id", kost_id)
            .eq("verification_status", "APPROVED")
            .neq("status", "TIDAK_AKTIF")
            .limit(1)
            .execute()
            .data
            or []
        )
    except Exception as exc:
        logger.warning("Failed to fetch kost %s for landmarks: %s", kost_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Data lokasi kost sementara tidak tersedia.",
        ) from exc

    if not kost_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kost tidak ditemukan atau belum dipublikasikan.",
        )

    kost = kost_rows[0]
    coords_ok, kost_lat, kost_lng = _has_valid_coords(kost.get("latitude"), kost.get("longitude"))
    if not coords_ok:
        return {
            "data": {
                "kost_id": kost_id,
                "kost_name": kost.get("name"),
                "coordinates_available": False,
                "radius_km": radius_km,
                "environment_score": 0,
                "environment_label": "Koordinat Belum Tersedia",
                "badges": [],
                "nearest_tmp_stops": [],
                "nearby_landmarks": [],
                "summary_by_category": {},
                "data_source": "no_coordinates",
            }
        }

    landmarks, used_fallback = _load_active_landmarks(db)
    landmark_by_id = {int(lm["id"]): lm for lm in landmarks if lm.get("id") is not None}

    cached_rows: list[dict[str, Any]] = []
    if not used_fallback:
        try:
            cached_rows = (
                db.table("kost_landmark_distances")
                .select(DISTANCE_COLUMNS)
                .eq("kost_id", kost_id)
                .order("distance_km", desc=False)
                .execute()
                .data
                or []
            )
        except Exception:
            cached_rows = []

    computed_items: list[dict[str, Any]] = []
    data_source = "cached_distances"

    if cached_rows:
        for row in cached_rows:
            lm = landmark_by_id.get(int(row.get("landmark_id") or 0))
            if not lm:
                continue
            dist = float(row.get("distance_km") or 0.0)
            w_min = int(row.get("walking_minutes") or 0)
            d_min = int(row.get("driving_minutes") or 0)
            if w_min <= 0 or d_min <= 0:
                w_min, d_min = _estimate_travel_minutes(dist)
            computed_items.append(_format_nearby_item(lm, dist, w_min, d_min))
    else:
        data_source = "fallback_seed_haversine" if used_fallback else "live_haversine"
        for lm in landmarks:
            lm_ok, lm_lat, lm_lng = _has_valid_coords(lm.get("latitude"), lm.get("longitude"))
            if not lm_ok:
                continue
            dist = round(_haversine_km(kost_lat, kost_lng, lm_lat, lm_lng), 2)
            w_min, d_min = _estimate_travel_minutes(dist)
            computed_items.append(_format_nearby_item(lm, dist, w_min, d_min))

    computed_items.sort(key=lambda x: float(x["distance_km"]))

    # Always derive indicators & nearest TMP stops across full radius before category filter
    in_radius_all = [item for item in computed_items if float(item["distance_km"]) <= radius_km]
    env_score, env_label, badges = build_environment_indicators(in_radius_all)

    nearest_tmp_stops = [
        item for item in in_radius_all if item["category"] == "HALTE_TMP"
    ][:3]

    summary_by_category: dict[str, dict[str, Any]] = {}
    for item in in_radius_all:
        cat = item["category"]
        if cat not in summary_by_category:
            summary_by_category[cat] = {
                "count": 1,
                "nearest_name": item["name"],
                "nearest_distance_km": item["distance_km"],
            }
        else:
            summary_by_category[cat]["count"] += 1

    visible_items = in_radius_all
    if category:
        cat_upper = category.upper()
        visible_items = [item for item in visible_items if item["category"] == cat_upper]

    return {
        "data": {
            "kost_id": kost_id,
            "kost_name": kost.get("name"),
            "coordinates_available": True,
            "radius_km": radius_km,
            "environment_score": env_score,
            "environment_label": env_label,
            "badges": badges,
            "nearest_tmp_stops": nearest_tmp_stops,
            "nearby_landmarks": visible_items[:limit],
            "summary_by_category": summary_by_category,
            "data_source": data_source,
        }
    }


# --- Owner / Admin Distance Cache Sync & Admin Landmark Curation ---


@router.post("/api/v1/landmarks/sync/{kost_id}")
def sync_kost_landmark_distances(
    kost_id: int = Path(ge=1),
    max_radius_km: float = Query(default=15.0, ge=1.0, le=50.0),
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Recalculate and persist Haversine distances for a kost into `public.kost_landmark_distances`."""
    user_id = get_app_user_id(context)
    role = _resolve_db_role(context, user_id)
    if role not in OWNER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya pemilik kost atau admin yang dapat menyinkronkan jarak landmark.",
        )

    kost_rows = (
        context.database.table("kosts")
        .select("id,owner_id,name,latitude,longitude")
        .eq("id", kost_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not kost_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Kost #{kost_id} tidak ditemukan.",
        )

    kost = kost_rows[0]
    if role not in ADMIN_ROLES and int(kost.get("owner_id") or 0) != int(user_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Anda tidak memiliki akses untuk menyinkronkan kost ini.",
        )

    coords_ok, kost_lat, kost_lng = _has_valid_coords(kost.get("latitude"), kost.get("longitude"))
    if not coords_ok:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kost belum memiliki koordinat latitude/longitude yang valid.",
        )

    landmarks = (
        context.database.table("area_landmarks")
        .select(LANDMARK_COLUMNS)
        .eq("is_active", True)
        .execute()
        .data
        or []
    )

    now = _now_iso()
    rows_to_store: list[dict[str, Any]] = []
    for lm in landmarks:
        lm_ok, lm_lat, lm_lng = _has_valid_coords(lm.get("latitude"), lm.get("longitude"))
        if not lm_ok:
            continue
        dist = round(_haversine_km(kost_lat, kost_lng, lm_lat, lm_lng), 2)
        if dist <= max_radius_km:
            w_min, d_min = _estimate_travel_minutes(dist)
            rows_to_store.append(
                {
                    "kost_id": kost_id,
                    "landmark_id": int(lm["id"]),
                    "distance_km": dist,
                    "walking_minutes": w_min,
                    "driving_minutes": d_min,
                    "calculated_at": now,
                }
            )

    try:
        context.database.table("kost_landmark_distances").delete().eq("kost_id", kost_id).execute()
        if rows_to_store:
            context.database.table("kost_landmark_distances").insert(rows_to_store).execute()
    except Exception as exc:
        logger.error("Failed to sync kost_landmark_distances for kost %s: %s", kost_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menyimpan sinkronisasi jarak landmark.",
        ) from exc

    return {
        "kost_id": kost_id,
        "synced_count": len(rows_to_store),
        "max_radius_km": max_radius_km,
        "message": f"Berhasil menyinkronkan {len(rows_to_store)} titik fasilitas sekitar.",
    }


def _assert_admin(context: AuthenticatedContext) -> int:
    user_id = get_app_user_id(context)
    role = _resolve_db_role(context, user_id)
    if role not in ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hanya admin/developer yang dapat mengelola master landmark.",
        )
    return user_id


@router.post("/api/v1/admin/landmarks", status_code=status.HTTP_201_CREATED)
def create_admin_landmark(
    payload: AreaLandmarkCreate,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Create a curated landmark entry in `public.area_landmarks` (admin only)."""
    _assert_admin(context)
    now = _now_iso()
    record = {
        "code": payload.code.strip().upper(),
        "name": payload.name.strip(),
        "category": payload.category,
        "corridor_info": payload.corridor_info.strip() if payload.corridor_info else None,
        "address": payload.address.strip() if payload.address else None,
        "district": payload.district.strip() if payload.district else None,
        "city": payload.city.strip(),
        "latitude": float(payload.latitude),
        "longitude": float(payload.longitude),
        "is_active": payload.is_active,
        "created_at": now,
        "updated_at": now,
    }
    try:
        res = context.database.table("area_landmarks").insert(record).execute()
        created = res.data[0] if res.data else record
        return {"data": created, "message": "Landmark berhasil ditambahkan."}
    except Exception as exc:
        logger.error("Failed to create admin landmark: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal menambahkan landmark.",
        ) from exc


@router.patch("/api/v1/admin/landmarks/{landmark_id}")
def update_admin_landmark(
    landmark_id: int = Path(ge=1),
    payload: AreaLandmarkUpdate = ...,
    context: AuthenticatedContext = Depends(get_authenticated_context),
) -> dict[str, Any]:
    """Update an existing landmark entry in `public.area_landmarks` (admin only)."""
    _assert_admin(context)
    existing = (
        context.database.table("area_landmarks")
        .select(LANDMARK_COLUMNS)
        .eq("id", landmark_id)
        .limit(1)
        .execute()
        .data
        or []
    )
    if not existing:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Landmark tidak ditemukan.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tidak ada perubahan yang dikirim.",
        )
    for text_field in ("name", "corridor_info", "address", "district", "city"):
        if text_field in updates and updates[text_field] is not None:
            updates[text_field] = updates[text_field].strip() or None
    updates["updated_at"] = _now_iso()

    try:
        res = (
            context.database.table("area_landmarks")
            .update(updates)
            .eq("id", landmark_id)
            .execute()
        )
        updated = res.data[0] if res.data else {**existing[0], **updates}
        return {"data": updated, "message": "Landmark berhasil diperbarui."}
    except Exception as exc:
        logger.error("Failed to update admin landmark %s: %s", landmark_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Gagal memperbarui landmark.",
        ) from exc
