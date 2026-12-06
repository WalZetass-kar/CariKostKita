"""Kontrak API publik: identitas, versi, dan daftar endpoint.

Kontrak ini adalah antarmuka yang dipakai ketiga klien (Android, Landing
Page, Dashboard Admin). Selama kontraknya sama, semua klien boleh aman
terhadap perubahan internal di backend.

Aturan menaikkan versi:

- endpoint publik ditambah atau dihapus;
- nama field pada response berubah, dihapus, atau maknanya berubah;
- status code / error code yang relied upon oleh klien berubah.

Naikkan ``CONTRACT_VERSION`` satu kali untuk setiap perubahan kontrak
tersebut dan catat perubahannya di ``API_SPEC.md``. Klien dapat memverifikasi
versi yang sedang terdeploy lewat ``GET /api/v1/contract`` dan header
``X-Contract-Version`` pada setiap respons.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from app.config import get_settings

router = APIRouter(prefix="/api/v1/contract", tags=["contract"])

#: Nama kontrak. Mengubah nama berarti kontrak baru (versi_major++).
CONTRACT_NAME = "carikostkita.public"

#: Versi kontrak. Naikkan satu kali untuk setiap perubahan kontrak.
CONTRACT_VERSION = 1

#: Versi aplikasi API (bukan versi kontrak). Naikkan untuk perubahan internal.
API_VERSION = "1.0.0"

#: Endpoint publik yang menjadi bagian dari kontrak. Endpoint bertanda
#: "auth" memerlukan bearer token dan tidak boleh berubah bentuknya tanpa
#: menaikkan versi kontrak.
PUBLIC_ENDPOINTS: tuple[tuple[str, str], ...] = (
    ("GET", "/health"),
    ("GET", "/api/v1/contract"),
    ("GET", "/settings"),
    ("GET", "/latest-release"),
    ("GET", "/api/v1/public/settings"),
    ("GET", "/api/v1/public/settings/version"),
    ("GET", "/api/v1/public/settings/realtime"),
    ("GET", "/api/v1/public/settings/ads"),
    ("GET", "/api/v1/public/owners/{owner_id}"),
    ("GET", "/api/v1/kost"),
    ("GET", "/api/v1/kost/{kost_id}"),
    ("GET", "/api/v1/kost/{kost_id}/rooms"),
)

#: Riwayat singkat perubahan kontrak.
CONTRACT_CHANGELOG: tuple[dict[str, str], ...] = (
    {
        "version": "1",
        "summary": "Kontrak pertama: landing settings, katalog kost, dan endpoint publik dasar.",
    },
)


def contract_info() -> dict[str, Any]:
    """Ringkasan kontrak yang sedang terdeploy."""
    return {
        "success": True,
        "data": {
            "contract": CONTRACT_NAME,
            "version": CONTRACT_VERSION,
            "label": f"{CONTRACT_NAME} v{CONTRACT_VERSION}",
            "api_version": API_VERSION,
            "app_url": get_settings().app_url,
            "public_endpoints": [
                {"method": method, "path": path} for method, path in PUBLIC_ENDPOINTS
            ],
            "public_endpoint_count": len(PUBLIC_ENDPOINTS),
            "changelog": [dict(entry) for entry in CONTRACT_CHANGELOG],
        },
    }


@router.get("")
def read_contract() -> dict[str, Any]:
    """Kontrak API publik beserta versinya saat ini."""
    return contract_info()
