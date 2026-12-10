"""Hybrid AI Assistant (Gemini API + deterministic Rule-Based NLP fallback) with auth, rate limit, and prompt-injection guard."""

from __future__ import annotations

import json
import logging
import math
import os
import re
import threading
import time
from collections import deque
from pathlib import Path
from typing import Any

try:
    import fcntl
except ImportError:  # pragma: no cover - non-POSIX fallback
    fcntl = None  # type: ignore[assignment]

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, ConfigDict, Field

from app.auth import get_current_user
from app.auth_routes import _make_rate_limiter, reset_rate_limits as _reset_ip_rate_limits
from app.config import get_settings
from app.kosts import list_public_kost
from app.supabase_client import get_database_client

logger = logging.getLogger("carikostkita_api.assistant")

router = APIRouter(prefix="/api/v1", tags=["assistant"])

_USER_RATE_LOCK = threading.Lock()
_USER_RATE_BUCKETS: dict[int, deque[float]] = {}
_USER_RATE_LIMIT = 12
_USER_RATE_WINDOW_SEC = 60
_USER_RATE_LIMIT_PATH = Path(
    os.environ.get("CKK_ASSISTANT_RATE_LIMIT_FILE", "/tmp/carikostkita_assistant_ratelimit.json")
)

_INJECTION_PATTERNS = re.compile(
    r"(?:ignore\s+(?:all\s+)?(?:previous|above)\s+instructions?|you\s+are\s+now\s+|system\s*:|developer\s*:|assistant\s*:|<script[^>]*>|</?[a-z][^>]*>|```)",
    re.IGNORECASE,
)

CAMPUS_COORDS: dict[str, dict[str, Any]] = {
    "UNRI": {
        "name": "Universitas Riau (UNRI)",
        "short": "UNRI",
        "lat": 0.4791,
        "lng": 101.3789,
        "aliases": ["unri", "universitas riau", "panam", "binawidya", "bina widya"],
    },
    "UIN": {
        "name": "UIN Suska Riau",
        "short": "UIN Suska",
        "lat": 0.4578,
        "lng": 101.3655,
        "aliases": ["uin", "uin suska", "suska", "soebrantas"],
    },
    "UIR": {
        "name": "Universitas Islam Riau (UIR)",
        "short": "UIR",
        "lat": 0.4431,
        "lng": 101.4552,
        "aliases": ["uir", "islam riau", "marpoyan", "kaharuddin"],
    },
    "PCR": {
        "name": "Politeknik Caltex Riau (PCR)",
        "short": "PCR",
        "lat": 0.5705,
        "lng": 101.4256,
        "aliases": ["pcr", "caltex", "umban sari", "rumbai"],
    },
    "UMRI": {
        "name": "Univ. Muhammadiyah Riau (UMRI)",
        "short": "UMRI",
        "lat": 0.4979,
        "lng": 101.4044,
        "aliases": ["umri", "muhammadiyah riau", "tuanku tambusai", "nangka"],
    },
    "UNILAK": {
        "name": "Univ. Lancang Kuning (Unilak)",
        "short": "Unilak",
        "lat": 0.5762,
        "lng": 101.4342,
        "aliases": ["unilak", "lancang kuning", "yos sudarso"],
    },
    "LP3I": {
        "name": "Politeknik LP3I Pekanbaru",
        "short": "LP3I Pekanbaru",
        "lat": 0.4910,
        "lng": 101.4562,
        "aliases": ["lp3i", "politeknik lp3i", "taman sari", "tengkerang", "tangkerang", "bukit raya"],
    },
}

FACILITY_KEYWORDS: list[tuple[str, list[str]]] = [
    ("WiFi", ["wifi", "wi-fi", "internet"]),
    ("AC", ["ac", "air conditioner", "pendingin"]),
    ("Kamar Mandi Dalam", ["kamar mandi dalam", "km dalam", "wc dalam", "toilet dalam"]),
    ("Parkir Motor", ["parkir motor", "parkiran motor", "parkir"]),
    ("Parkir Mobil", ["parkir mobil", "garasi mobil"]),
    ("Kasur", ["kasur", "springbed", "tempat tidur"]),
    ("Dapur", ["dapur", "masak"]),
    ("Lemari", ["lemari"]),
]

PEKANBARU_DISTRICTS = [
    "Panam",
    "Marpoyan",
    "Bukit Raya",
    "Rumbai",
    "Sukajadi",
    "Tampan",
    "Tuah Madani",
    "Tenayan Raya",
    "Senapelan",
    "Payung Sekaki",
]


class ChatHistoryTurn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: str = Field(pattern="^(user|assistant)$")
    text: str = Field(min_length=1, max_length=1000)


class AssistantSearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=2, max_length=400)
    history: list[ChatHistoryTurn] = Field(default_factory=list, max_length=6)


def reset_assistant_rate_limits() -> None:
    """Clear per-user & IP assistant rate-limit state (used in unit tests)."""
    with _USER_RATE_LOCK:
        _USER_RATE_BUCKETS.clear()
        try:
            _USER_RATE_LIMIT_PATH.unlink(missing_ok=True)
        except Exception:
            pass
    _reset_ip_rate_limits()


def _enforce_user_rate_limit(user_id: int) -> None:
    now = time.time()
    key = str(user_id)
    with _USER_RATE_LOCK:
        if fcntl is not None:
            try:
                _USER_RATE_LIMIT_PATH.parent.mkdir(parents=True, exist_ok=True)
                with open(_USER_RATE_LIMIT_PATH, "a+", encoding="utf-8") as fh:
                    fcntl.flock(fh.fileno(), fcntl.LOCK_EX)
                    try:
                        fh.seek(0)
                        raw = fh.read().strip()
                        state: dict[str, list[float]] = json.loads(raw) if raw else {}
                    except Exception:
                        state = {}
                    hits = [t for t in state.get(key, []) if now - t <= _USER_RATE_WINDOW_SEC]
                    blocked = len(hits) >= _USER_RATE_LIMIT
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
                        detail={
                            "detail": "Batas permintaan Asisten AI tercapai (maks. 12/menit). Tunggu sebentar lalu coba lagi.",
                            "code": "RATE_LIMITED",
                        },
                        headers={"Retry-After": str(_USER_RATE_WINDOW_SEC)},
                    )
                return
            except HTTPException:
                raise
            except Exception:
                pass

        hits_deque = _USER_RATE_BUCKETS.setdefault(user_id, deque())
        while hits_deque and now - hits_deque[0] > _USER_RATE_WINDOW_SEC:
            hits_deque.popleft()
        if len(hits_deque) >= _USER_RATE_LIMIT:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "detail": "Batas permintaan Asisten AI tercapai (maks. 12/menit). Tunggu sebentar lalu coba lagi.",
                    "code": "RATE_LIMITED",
                },
                headers={"Retry-After": str(_USER_RATE_WINDOW_SEC)},
            )
        hits_deque.append(now)


def sanitize_user_prompt(raw: str, max_len: int = 400) -> str:
    """Strip control characters, HTML tags, and common prompt-injection wrappers."""
    cleaned = re.sub(r"[\x00-\x1f\x7f]", " ", raw or "")
    cleaned = _INJECTION_PATTERNS.sub(" ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:max_len]


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _parse_rupiah_token(num_str: str, unit: str) -> int:
    clean = num_str.replace(".", "").replace(",", ".")
    val = float(clean)
    u = unit.lower()
    if u in {"jt", "juta"}:
        return int(round(val * 1_000_000))
    if u in {"rb", "ribu", "k"}:
        return int(round(val * 1_000))
    return int(round(val))


_LOCATION_STOPWORDS = {
    "yang", "yg", "ada", "tidak", "gak", "ga", "nggak", "enggak", "kah", "apa",
    "murah", "mahal", "bagus", "nyaman", "bersih", "aman", "strategis", "dekat",
    "dibawah", "bawah", "atas", "maksimal", "maks", "budget", "harga", "kisaran",
    "sekitar", "ya", "dong", "sih", "bro", "kak", "min", "dong", "nih", "tuh",
    "itu", "ini", "sini", "situ", "sana", "mana", "berapa", "bisa", "dong",
}

_DISTRICT_ALIASES: dict[str, list[str]] = {
    "panam": ["panam", "tuah madani", "tampan", "binawidya", "bina widya", "soebrantas", "unri", "uin"],
    "marpoyan": ["marpoyan", "marpoyan damai"],
    "duri": ["duri", "bengkalis", "mandau"],
    "lampung": ["lampung", "bandar lampung"],
    "aceh": ["aceh", "banda aceh", "aceh besar"],
    "belitung": ["belitung", "tanjung pandan", "sijuk", "membalong"],
}

_KNOWN_CITY_REGION_KEYWORDS = (
    "pekanbaru", "duri", "bengkalis", "riau", "batam", "tanjungpinang", "bintan",
    "medan", "binjai", "pematangsiantar", "siantar", "padang", "palembang",
    "prabumulih", "lubuklinggau", "jambi", "bengkulu", "lampung", "bandar lampung",
    "aceh", "banda aceh", "lhokseumawe", "jakarta", "bandung", "surabaya",
    "yogyakarta", "jogja", "semarang", "malang", "bali", "denpasar", "makassar",
    "bekasi", "depok", "bogor", "tangerang", "solo", "palu", "pontianak",
    "banjarmasin", "samarinda", "balikpapan", "manado", "lombok", "papua",
)

_CITIES_CACHE: tuple[float, list[str]] = (0.0, [])


def _get_available_cities_summary() -> list[str]:
    """Read distinct active cities from catalog with a 5-minute in-process cache."""
    global _CITIES_CACHE
    now_m = time.monotonic()
    if _CITIES_CACHE[1] and (now_m - _CITIES_CACHE[0]) < 300.0:
        return _CITIES_CACHE[1]
    try:
        res = list_public_kost(
            q=None, provinsi=None, kota=None, kecamatan=None, tipe_kost=None,
            harga_min=None, harga_max=None, fasilitas=None, hanya_tersedia=None,
            sort="TERBARU", page=1, page_size=200,
        )
        rows = res.get("data") or []
        counts: dict[str, int] = {}
        for row in rows:
            city = str(row.get("city") or row.get("kota") or "").strip()
            if city:
                counts[city] = counts.get(city, 0) + 1
        cities = [c for c, _ in sorted(counts.items(), key=lambda kv: -kv[1])[:12]]
        if cities:
            _CITIES_CACHE = (now_m, cities)
            return cities
    except Exception:
        pass
    return _CITIES_CACHE[1] or [
        "Kota Pekanbaru", "Kota Palembang", "Kota Bengkulu", "Kota Medan",
        "Kota Padang", "Kota Jambi", "Kota Batam", "Kota Prabumulih", "Kota Banda Aceh",
    ]


def _extract_explicit_location(low: str) -> str | None:
    for dist in PEKANBARU_DISTRICTS:
        if dist.lower() in low:
            return dist
    for city_kw in _KNOWN_CITY_REGION_KEYWORDS:
        if re.search(rf"\b{re.escape(city_kw)}\b", low):
            return city_kw.title()
    loc_m = re.search(
        r"\b(?:di|daerah|area|wilayah|kota|kecamatan|provinsi|sekitar)\s+([a-z0-9][a-z0-9\s-]{1,36})",
        low,
    )
    if loc_m:
        tokens: list[str] = []
        for tok in loc_m.group(1).strip().split():
            if tok in _LOCATION_STOPWORDS or re.match(r"^\d+(?:rb|ribu|jt|juta|k)$", tok):
                break
            tokens.append(tok)
            if len(tokens) >= 3:
                break
        if tokens:
            candidate = " ".join(tokens).strip()
            if len(candidate) >= 3 and candidate not in {"cari", "kost", "kos", "sini", "atas", "bawah"}:
                return candidate.title()
    return None


def _matches_location_query(item: dict[str, Any], loc: str) -> bool:
    needle = loc.strip().lower()
    if not needle:
        return True
    hay = " ".join(
        str(item.get(k) or "")
        for k in ("province", "provinsi", "city", "kota", "district", "kecamatan", "village", "kelurahan", "address", "alamat", "name", "nama_kost")
    ).lower()
    terms = _DISTRICT_ALIASES.get(needle, [needle])
    return any(t in hay for t in terms)


def parse_natural_query_local(message: str) -> dict[str, Any]:
    """Extract structured kost search intent and filters deterministically from sanitized Indonesian text."""
    text = sanitize_user_prompt(message)
    low = text.lower()

    tipe_kost: str | None = None
    if any(k in low for k in ("putri", "cewek", "wanita", "perempuan", "mahasiswi")):
        tipe_kost = "PUTRI"
    elif any(k in low for k in ("putra", "cowok", "pria", "laki-laki", "laki")):
        tipe_kost = "PUTRA"
    elif any(k in low for k in ("campur", "bebas", "kontrakan", "keluarga")):
        tipe_kost = "CAMPUR"

    harga_min: int | None = None
    harga_max: int | None = None

    range_m = re.search(
        r"(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?\s*(?:-|s/d|sampai|hingga)\s*(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)",
        low,
    )
    if range_m:
        u2 = range_m.group(4)
        u1 = range_m.group(2) or u2
        v1 = _parse_rupiah_token(range_m.group(1), u1)
        v2 = _parse_rupiah_token(range_m.group(3), u2)
        harga_min, harga_max = min(v1, v2), max(v1, v2)
    else:
        max_m = re.search(
            r"(?:di\s*bawah|dibawah|maks(?:imal)?|max|kurang\s*dari|budget|sekitar|<=|<)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)\b",
            low,
        )
        if max_m:
            harga_max = _parse_rupiah_token(max_m.group(1), max_m.group(2))
        else:
            any_price = re.search(r"\b(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)\b", low)
            if any_price:
                harga_max = _parse_rupiah_token(any_price.group(1), any_price.group(2))

    if harga_min is not None:
        harga_min = max(0, min(harga_min, 50_000_000))
    if harga_max is not None:
        harga_max = max(0, min(harga_max, 50_000_000))

    campus_id: str | None = None
    for cid, meta in CAMPUS_COORDS.items():
        if any(re.search(rf"\b{re.escape(alias)}\b", low) for alias in meta["aliases"]):
            campus_id = cid
            break

    kecamatan: str | None = None
    for dist in PEKANBARU_DISTRICTS:
        if dist.lower() in low:
            kecamatan = dist
            break

    location_query = None if campus_id else _extract_explicit_location(low)

    fasilitas: list[str] = []
    for canonical, aliases in FACILITY_KEYWORDS:
        if any(a in low for a in aliases):
            fasilitas.append(canonical)

    hanya_tersedia = any(k in low for k in ("tersedia", "kosong", "masih ada", "siap huni"))
    q_kw = "kontrakan" if "kontrakan" in low else None
    sort_mode = "TERMURAH" if any(k in low for k in ("termurah", "paling murah", "murah meriah")) else "TERBARU"

    has_search_signal = bool(
        campus_id
        or kecamatan
        or location_query
        or tipe_kost
        or harga_max is not None
        or harga_min is not None
        or fasilitas
        or q_kw
        or any(k in low for k in ("cari ", "carikan", "rekomendasi", "kost di", "kos di", "daerah mana", "wilayah mana"))
    )
    is_followup_chat = bool(
        re.search(r"\b(tadi|tersebut|di atas|nomor\s*\d+|no\s*\d+|pilih|banding|maksudnya|fitur)\b", low)
        and not location_query
        and not campus_id
    )
    intent = "search" if (has_search_signal and not is_followup_chat) else "chat"

    return {
        "intent": intent,
        "tipe_kost": tipe_kost,
        "harga_min": harga_min,
        "harga_max": harga_max,
        "campus_id": campus_id,
        "kecamatan": kecamatan,
        "location_query": location_query,
        "fasilitas": fasilitas,
        "hanya_tersedia": hanya_tersedia,
        "sort": sort_mode,
        "q": q_kw,
    }


def _apply_validated_gemini_fields(target: dict[str, Any], gem: dict[str, Any]) -> None:
    """Merge Gemini JSON strictly via allowlists so model output can never inject arbitrary SQL/HTML."""
    raw_intent = str(gem.get("intent") or "").strip().lower()
    if raw_intent in {"search", "chat"}:
        target["intent"] = raw_intent

    raw_tipe = str(gem.get("tipe_kost") or "").strip().upper()
    if raw_tipe in {"PUTRA", "PUTRI", "CAMPUR"}:
        target["tipe_kost"] = raw_tipe

    raw_campus = str(gem.get("campus_id") or "").strip().upper()
    if raw_campus in CAMPUS_COORDS:
        target["campus_id"] = raw_campus

    for price_key in ("harga_min", "harga_max"):
        val = gem.get(price_key)
        if isinstance(val, (int, float)) and 0 <= val <= 50_000_000:
            target[price_key] = int(val)

    for loc_key in ("kecamatan", "location_query"):
        if isinstance(gem.get(loc_key), str):
            clean_loc = re.sub(r"[^A-Za-z0-9\s-]", "", gem[loc_key]).strip()[:40]
            if clean_loc and clean_loc.lower() != "null":
                target[loc_key] = clean_loc

    if isinstance(gem.get("q"), str):
        clean_q = re.sub(r"[^A-Za-z0-9\s-]", "", gem["q"]).strip()[:40]
        if clean_q and clean_q.lower() != "null":
            target["q"] = clean_q

    if isinstance(gem.get("fasilitas"), list):
        safe_facs = [
            re.sub(r"[^A-Za-z0-9\s/-]", "", str(x)).strip()[:32]
            for x in gem["fasilitas"][:5]
        ]
        safe_facs = [f for f in safe_facs if f]
        if safe_facs:
            target["fasilitas"] = safe_facs

    if isinstance(gem.get("hanya_tersedia"), bool):
        target["hanya_tersedia"] = gem["hanya_tersedia"]

    raw_sort = str(gem.get("sort") or "").strip().upper()
    if raw_sort in {"TERBARU", "TERMURAH", "TERMAHAL", "RATING"}:
        target["sort"] = raw_sort


async def _call_gemini(
    contents: list[dict[str, Any]],
    api_key: str,
    model: str,
    *,
    expect_json: bool = False,
) -> Any:
    """Call Gemini generateContent across configured + fallback lite models."""
    candidate_models = [model] + [
        m for m in ("gemini-3.5-flash-lite", "gemini-flash-lite-latest") if m != model
    ]
    gen_cfg: dict[str, Any] = {
        "temperature": 0.1 if expect_json else 0.45,
        "maxOutputTokens": 450,
    }
    if expect_json:
        gen_cfg["responseMimeType"] = "application/json"

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            for candidate in candidate_models:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent"
                resp = await client.post(
                    url,
                    headers={"x-goog-api-key": api_key},
                    json={"contents": contents, "generationConfig": gen_cfg},
                )
                if resp.status_code != 200:
                    logger.info("Gemini model %s returned HTTP %s", candidate, resp.status_code)
                    continue
                payload = resp.json()
                parts = payload["candidates"][0]["content"].get("parts") or []
                raw_text = "".join(
                    str(p.get("text") or "")
                    for p in parts
                    if isinstance(p, dict) and not p.get("thought")
                ).strip()
                if expect_json:
                    parsed = json.loads(raw_text)
                    if isinstance(parsed, dict):
                        return parsed
                    continue
                cleaned = re.sub(r"\*{1,2}|[<>`]", "", raw_text).strip()
                if len(cleaned) >= 12:
                    return cleaned[:1000]
            return None
    except Exception as exc:
        logger.info("Gemini call fallback: %s", type(exc).__name__)
        return None


def _build_history_contents(history: list[ChatHistoryTurn]) -> list[dict[str, Any]]:
    contents: list[dict[str, Any]] = []
    for turn in history[-6:]:
        safe_turn = sanitize_user_prompt(turn.text, max_len=950)
        if safe_turn:
            contents.append({"role": "user" if turn.role == "user" else "model", "parts": [{"text": safe_turn}]})
    return contents


async def _extract_with_gemini(
    message: str,
    history: list[ChatHistoryTurn],
    api_key: str,
    model: str,
) -> dict[str, Any] | None:
    """Pass 1: Extract conversational intent and location/kost search filters."""
    system_prompt = (
        "Kamu adalah router niat dan ekstraktor filter untuk Asisten AI CariKostKita. "
        "Analisis pesan user dengan memperhatikan riwayat percakapan, lalu balas JSON valid TANPA markdown:\n"
        '{"intent":"search|chat","tipe_kost":"PUTRA|PUTRI|CAMPUR|null","harga_min":number|null,'
        '"harga_max":number|null,"campus_id":"UNRI|UIN|UIR|PCR|UMRI|UNILAK|LP3I|null",'
        '"location_query":string|null,"fasilitas":string[],"hanya_tersedia":boolean,'
        '"sort":"TERBARU|TERMURAH|RATING","q":string|null}.\n'
        "Aturan:\n"
        "- Set intent='chat' jika user menyapa, berterima kasih, ngobrol santai, bertanya cara pakai web/booking, "
        "atau menanyakan detail/perbandingan kost yang SUDAH dibahas di riwayat chat sebelumnya.\n"
        "- Set intent='search' jika user mencari kost atau menanyakan ketersediaan kost di suatu daerah/kota/kampus "
        "(termasuk daerah luar Sumatera seperti Jakarta, Bandung, Surabaya, Bali, dll — isi di location_query).\n"
        "- Jika user menyebut nama daerah atau kota selain 7 kampus di atas, wajib isi location_query."
    )
    contents = _build_history_contents(history)
    contents.append({"role": "user", "parts": [{"text": f"{system_prompt}\n\nPesan user: {message}"}]})
    res = await _call_gemini(contents, api_key, model, expect_json=True)
    return res if isinstance(res, dict) else None


async def _generate_grounded_reply(
    *,
    message: str,
    history: list[ChatHistoryTurn],
    intent: str,
    requested_location: str | None,
    items: list[dict[str, Any]],
    available_cities: list[str],
    api_key: str,
    model: str,
) -> str | None:
    """Pass 2: Produce a natural, conversational Indonesian reply strictly grounded in DB results."""
    compact_items = [
        {
            "nama": it.get("name") or it.get("nama_kost"),
            "kota": it.get("city") or it.get("kota"),
            "kecamatan": it.get("district") or it.get("kecamatan"),
            "alamat": it.get("address") or it.get("alamat"),
            "tipe": it.get("gender_type") or it.get("tipe_kost"),
            "harga_per_bulan": it.get("price_min") or it.get("harga"),
            "kamar_tersedia": it.get("kamar_tersedia"),
            "jarak_km": it.get("distance_km"),
            "fasilitas": it.get("fasilitas") or it.get("facilities"),
        }
        for it in items[:8]
    ]
    ground_truth = {
        "intent": intent,
        "requested_location": requested_location,
        "total_found": len(items),
        "database_items": compact_items,
        "available_cities_in_platform": available_cities,
    }
    system_prompt = (
        "Kamu adalah Asisten AI CariKostKita yang ramah, nyambung, dan luwes saat diajak berbincang.\n"
        "Jawablah pesan user secara natural dalam Bahasa Indonesia (1-4 kalimat ringkas, tanpa markdown code block).\n"
        "ATURAN KETAT FAKTA DATA:\n"
        "1. Kamu WAJIB berpegang teguh pada JSON FAKTA DATABASE di bawah.\n"
        "2. Jika intent='search' dan total_found==0 (terutama jika requested_location seperti Jakarta, Bandung, Rumbai, dll "
        "tidak ada datanya di platform), katakan dengan jujur bahwa kost di daerah/kriteria tersebut BELUM TERSEDIA "
        "di CariKostKita saat ini, lalu tawarkan pilihan kota yang tersedia dari available_cities_in_platform.\n"
        "3. Jika total_found > 0, rujuk HANYA kost, harga, alamat, dan fasilitas yang benar-benar ada pada database_items.\n"
        "4. Jika intent='chat', balas nyambung mengikuti riwayat chat (sapaan, obrolan, penjelasan platform CariKostKita, "
        "atau follow-up kost yang pernah dibahas sebelumnya). Jangan pernah mengarang nama atau harga kost fiktif.\n"
        "5. GAYA BAHASA: Jangan menyebut kata teknis seperti 'database', 'JSON', atau 'sistem internal' ke user; "
        "jawablah secara alami seperti asisten CariKostKita."
    )
    contents = _build_history_contents(history)
    contents.append(
        {
            "role": "user",
            "parts": [
                {
                    "text": (
                        f"{system_prompt}\n\n"
                        f"FAKTA DATABASE:\n{json.dumps(ground_truth, ensure_ascii=False)}\n\n"
                        f"Pesan user sekarang: {message}"
                    )
                }
            ],
        }
    )
    reply = await _call_gemini(contents, api_key, model, expect_json=False)
    return str(reply) if isinstance(reply, str) and reply.strip() else None


@router.post(
    "/assistant/search",
    dependencies=[Depends(_make_rate_limiter("assistant_search_ip", limit=20, window_seconds=60))],
)
async def assistant_search_kost(
    body: AssistantSearchRequest,
    request: Request,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    """Authenticated Hybrid AI natural-language kost search backed by real PostgreSQL data."""
    uid = int(current_user["id"])
    _enforce_user_rate_limit(uid)

    clean_message = sanitize_user_prompt(body.message)
    if len(clean_message) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Pesan pencarian harus berisi kata kunci yang jelas.",
        )

    cfg = get_settings()
    local_filters = parse_natural_query_local(clean_message)
    gemini_key = (cfg.gemini_api_key or "").strip()
    engine = "rule_based"

    if gemini_key:
        gem = await _extract_with_gemini(
            clean_message,
            body.history,
            gemini_key,
            cfg.gemini_model,
        )
        if gem:
            engine = "gemini"
            _apply_validated_gemini_fields(local_filters, gem)

    intent = str(local_filters.get("intent") or "search")
    campus_id = local_filters.get("campus_id")
    campus_meta = CAMPUS_COORDS.get(str(campus_id)) if campus_id else None
    loc_query = str(local_filters.get("location_query") or local_filters.get("kecamatan") or "").strip() or None
    requested_location = campus_meta["short"] if campus_meta else loc_query

    items: list[dict[str, Any]] = []
    if intent == "search":
        catalog = list_public_kost(
            q=local_filters.get("q"),
            provinsi=None,
            kota=None,
            kecamatan=None,
            tipe_kost=local_filters.get("tipe_kost"),
            harga_min=local_filters.get("harga_min"),
            harga_max=local_filters.get("harga_max"),
            fasilitas=",".join(local_filters.get("fasilitas") or []) or None,
            hanya_tersedia=bool(local_filters.get("hanya_tersedia")),
            sort=str(local_filters.get("sort") or "TERBARU"),
            page=1,
            page_size=200 if (campus_meta or loc_query) else 12,
        )
        items = list(catalog.get("data") or [])

        if campus_meta:
            c_lat, c_lng = float(campus_meta["lat"]), float(campus_meta["lng"])
            in_range: list[dict[str, Any]] = []
            for item in items:
                lat, lng = item.get("latitude"), item.get("longitude")
                if lat is not None and lng is not None:
                    dist = round(_haversine_km(c_lat, c_lng, float(lat), float(lng)), 2)
                    item["distance_km"] = dist
                    if dist <= 35.0:
                        in_range.append(item)
                else:
                    item["distance_km"] = None
                    city_low = str(item.get("city") or item.get("kota") or "").lower()
                    if not city_low or "pekanbaru" in city_low:
                        in_range.append(item)
            items = sorted(in_range, key=lambda r: (r["distance_km"] is None, r["distance_km"] or 9999.0))[:8]
        elif loc_query:
            items = [it for it in items if _matches_location_query(it, loc_query)][:8]
        else:
            items = items[:8]

    available_cities = _get_available_cities_summary()
    reply_intro: str | None = None
    if gemini_key:
        reply_intro = await _generate_grounded_reply(
            message=clean_message,
            history=body.history,
            intent=intent,
            requested_location=requested_location,
            items=items,
            available_cities=available_cities,
            api_key=gemini_key,
            model=cfg.gemini_model,
        )
        if reply_intro:
            engine = "gemini"

    if not reply_intro:
        if intent == "chat":
            reply_intro = (
                "Halo! Saya Asisten AI CariKostKita. Anda bisa tanya-tanya seputar kost, "
                "membandingkan pilihan sebelumnya, atau langsung minta carikan kost di area tertentu (mis. Panam, Marpoyan, Medan, Palembang)."
            )
        else:
            parts = []
            if local_filters.get("tipe_kost"):
                parts.append(f"tipe {str(local_filters['tipe_kost']).title()}")
            if campus_meta:
                parts.append(f"dekat {campus_meta['short']}")
            elif loc_query:
                parts.append(f"wilayah {loc_query}")
            if local_filters.get("harga_max"):
                parts.append(f"maksimal Rp {int(local_filters['harga_max']):,}".replace(",", "."))
            criteria_str = ", ".join(parts) if parts else "kriteria Anda"
            if items:
                reply_intro = f"Menampilkan {len(items)} pilihan kost untuk {criteria_str}."
            else:
                sample_cities = ", ".join(available_cities[:5])
                reply_intro = (
                    f"Maaf, saat ini belum tersedia kost untuk {criteria_str} di CariKostKita. "
                    f"Wilayah yang tersedia antara lain: {sample_cities}."
                )

    # Non-blocking search log linked to verified JWT user_id
    try:
        client = get_database_client()
        client.table("assistant_search_logs").insert(
            {
                "user_id": uid,
                "raw_query": clean_message,
                "parsed_filters": local_filters,
                "engine": engine,
                "result_count": len(items),
            }
        ).execute()
    except Exception:
        pass

    return {
        "engine": engine,
        "intent": intent,
        "summary_text": reply_intro,
        "parsed_filters": local_filters,
        "campus": campus_meta["short"] if campus_meta else None,
        "total_found": len(items),
        "items": items,
    }


@router.get(
    "/kost/{kost_id}/reviews/summary",
    dependencies=[Depends(_make_rate_limiter("assistant_review_summary", limit=30, window_seconds=60))],
)
async def summarize_kost_reviews(kost_id: int) -> dict[str, Any]:
    """Summarize real pros and cons from public.reviews without fabricating feedback."""
    try:
        client = get_database_client()
        try:
            res = (
                client.table("reviews")
                .select("rating,komentar,review_text,created_at")
                .eq("kost_id", kost_id)
                .order("created_at", desc=True)
                .limit(50)
                .execute()
            )
        except Exception:
            try:
                res = (
                    client.table("reviews")
                    .select("rating,komentar,created_at")
                    .eq("kost_id", kost_id)
                    .order("created_at", desc=True)
                    .limit(50)
                    .execute()
                )
            except Exception:
                res = (
                    client.table("reviews")
                    .select("rating,review_text,created_at")
                    .eq("kost_id", kost_id)
                    .order("created_at", desc=True)
                    .limit(50)
                    .execute()
                )
        rows = res.data or []
    except Exception as exc:
        logger.warning("Failed to load reviews for summary kost_id=%s: %s", kost_id, exc)
        raise HTTPException(status_code=503, detail="Gagal memuat ringkasan ulasan.") from exc

    if not rows:
        return {
            "kost_id": kost_id,
            "total_reviews": 0,
            "average_rating": 0.0,
            "engine": "none",
            "pros": [],
            "cons": [],
            "summary_text": "Belum ada ulasan penghuni untuk diringkas pada kost ini.",
        }

    ratings = [float(r.get("rating") or 0) for r in rows if r.get("rating") is not None]
    avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else 0.0

    pros: list[str] = []
    cons: list[str] = []
    review_samples: list[dict[str, Any]] = []
    for row in rows:
        txt = str(row.get("komentar") or row.get("review_text") or "").strip()
        if not txt:
            continue
        rating = float(row.get("rating") or 0)
        snippet = txt[:140] + ("..." if len(txt) > 140 else "")
        review_samples.append({"rating": rating, "teks": txt[:240]})
        if rating >= 4 and len(pros) < 4:
            pros.append(snippet)
        elif rating <= 3 and len(cons) < 4:
            cons.append(snippet)

    engine = "rule_based"
    summary_text = (
        f"Dari {len(rows)} ulasan penghuni (rata-rata {avg_rating}/5), "
        f"tercatat {len(pros)} poin keunggulan dan {len(cons)} catatan masukan penghuni."
    )

    cfg = get_settings()
    gemini_key = (cfg.gemini_api_key or "").strip()
    if gemini_key and review_samples:
        prompt = (
            "Kamu meringkas ulasan penghuni kost di CariKostKita. "
            "HANYA gunakan poin dari daftar ulasan nyata di bawah ini, JANGAN mengarang kelebihan atau kekurangan baru.\n"
            'Balas JSON valid TANPA markdown: {"pros": string[], "cons": string[], "summary_text": string}.\n'
            "- pros: maksimal 4 poin singkat kelebihan yang benar-benar disebut penghuni (kosong [] jika tidak ada).\n"
            "- cons: maksimal 4 poin singkat kekurangan/masukan yang benar-benar disebut penghuni (kosong [] jika tidak ada).\n"
            "- summary_text: 1-2 kalimat ringkas bahasa Indonesia.\n\n"
            f"DATA ULASAN ({len(rows)} total, rata-rata {avg_rating}/5):\n"
            f"{json.dumps(review_samples[:20], ensure_ascii=False)}"
        )
        gem = await _call_gemini(
            [{"role": "user", "parts": [{"text": prompt}]}],
            gemini_key,
            cfg.gemini_model,
            expect_json=True,
        )
        if isinstance(gem, dict):
            gem_pros = [
                re.sub(r"[<>`]", "", str(x)).strip()[:140]
                for x in (gem.get("pros") or [])[:4]
                if str(x).strip()
            ]
            gem_cons = [
                re.sub(r"[<>`]", "", str(x)).strip()[:140]
                for x in (gem.get("cons") or [])[:4]
                if str(x).strip()
            ]
            gem_summary = re.sub(r"[<>`]", "", str(gem.get("summary_text") or "")).strip()[:280]
            if gem_pros or gem_cons or gem_summary:
                engine = "gemini"
                pros = gem_pros
                cons = gem_cons
                if gem_summary:
                    summary_text = gem_summary

    return {
        "kost_id": kost_id,
        "total_reviews": len(rows),
        "average_rating": avg_rating,
        "engine": engine,
        "pros": pros,
        "cons": cons,
        "summary_text": summary_text,
    }
