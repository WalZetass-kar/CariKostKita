"""Validasi warna aksen brand (WCAG 2.1).

Warna brand Landing Page dipakai dua cara sekaligus:

- sebagai **latar** tombol CTA dengan teks putih;
- sebagai **warna teks** aksen di halaman (latar ``--bone``) dan di seksi
  cream (latar ``--cream``).

Karena satu warna dipakai di dua konteks, warna itu harus punya kontras
minimal 4.5:1 (WCAG AA untuk teks normal) terhadap ketiga latar tersebut.
Modul ini dipakai server-side agar warna yang tidak aman tidak bisa
disimpan, walaupun request datang di luar Dashboard Admin.

Logikanya dijaga identik dengan ``Admin-Gue/lib/color-contrast.js``.
"""

from __future__ import annotations

import re
from typing import Any

#: Rasio kontras minimum (WCAG AA, teks normal).
WCAG_AA_TEXT = 4.5

#: Rasio kontras minimum untuk teks besar / komponen UI.
WCAG_AA_LARGE_TEXT = 3.0

#: Latar wajib yang dipakai Landing Page.
LANDING_BACKGROUNDS: tuple[tuple[str, str, str], ...] = (
    ("white", "#FFFFFF", "Teks putih di tombol CTA"),
    ("bone", "#FCFAF5", "Teks brand di halaman"),
    ("cream", "#F2EDDF", "Teks brand di seksi cream"),
)

#: Warna brand yang sudah dipastikan aman (semuanya >= 7:1 / AAA).
SAFE_BRAND_PALETTE: tuple[tuple[str, str], ...] = (
    ("#6D0808", "Maroon Brand"),
    ("#790F13", "Maroon Landing"),
    ("#3A090B", "Maroon Deep"),
    ("#8C1C22", "Merah bata tua"),
    ("#1F3A5F", "Biru navy"),
    ("#0F3D2E", "Hijau hutan"),
    ("#4A1D5E", "Ungu plum"),
    ("#7C2D12", "Terakota tua"),
    ("#1D3557", "Biru indigo"),
    ("#134E4A", "Teal tua"),
)

_HEX_RE = re.compile(r"^[0-9a-fA-F]+$")

_NAMED_COLORS = {
    "hitam": "#000000",
    "black": "#000000",
    "putih": "#FFFFFF",
    "white": "#FFFFFF",
    "merah": "#FF0000",
    "red": "#FF0000",
    "hijau": "#008000",
    "green": "#008000",
    "biru": "#0000FF",
    "blue": "#0000FF",
    "kuning": "#FFFF00",
    "yellow": "#FFFF00",
    "abu": "#808080",
    "gray": "#808080",
    "grey": "#808080",
    "oranye": "#FFA500",
    "orange": "#FFA500",
    "ungu": "#800080",
    "purple": "#800080",
    "coklat": "#A52A2A",
    "maroon": "#800000",
    "navy": "#000080",
    "teal": "#008080",
    "olive": "#808000",
}


def normalize_hex(value: Any) -> str | None:
    """Menormalkan input warna menjadi ``#RRGGBB``; None bila tidak valid."""
    if not isinstance(value, str):
        return None
    raw = value.strip().lower()
    if not raw:
        return None
    if raw in _NAMED_COLORS:
        return _NAMED_COLORS[raw]
    hex_part = raw[1:] if raw.startswith("#") else raw
    if not _HEX_RE.match(hex_part):
        return None
    if len(hex_part) in (3, 4):
        return ("#" + "".join(ch * 2 for ch in hex_part[:3])).upper()
    if len(hex_part) in (6, 8):
        return ("#" + hex_part[:6]).upper()
    return None


def hex_to_rgb(hex_value: str) -> tuple[int, int, int] | None:
    norm = normalize_hex(hex_value)
    if not norm:
        return None
    return (
        int(norm[1:3], 16),
        int(norm[3:5], 16),
        int(norm[5:7], 16),
    )


def relative_luminance(hex_value: str) -> float | None:
    """Luminansi relatif according to WCAG 2.1."""
    rgb = hex_to_rgb(hex_value)
    if rgb is None:
        return None

    def channel(value: int) -> float:
        c = value / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (channel(v) for v in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(color_a: str, color_b: str) -> float | None:
    """Rasio kontras 1..21 sesuai WCAG 2.1."""
    la = relative_luminance(color_a)
    lb = relative_luminance(color_b)
    if la is None or lb is None:
        return None
    light, dark = max(la, lb), min(la, lb)
    return (light + 0.05) / (dark + 0.05)


def mix_hex(color_a: str, color_b: str, amount: float) -> str | None:
    """Campur dua warna; amount 0 = warna a, amount 1 = warna b."""
    ca = hex_to_rgb(color_a)
    cb = hex_to_rgb(color_b)
    if ca is None or cb is None:
        return None
    t = max(0.0, min(1.0, amount))
    mixed = tuple(round(ca[i] * t + cb[i] * (1 - t)) for i in range(3))
    return "#{:02X}{:02X}{:02X}".format(*mixed)


def color_distance(color_a: str, color_b: str) -> float:
    """Jarak warna Euclidean terbobot (perceptual approximation)."""
    ca = hex_to_rgb(color_a)
    cb = hex_to_rgb(color_b)
    if ca is None or cb is None:
        return float("inf")
    dr, dg, db = (ca[i] - cb[i] for i in range(3))
    return (2 * dr * dr + 4 * dg * dg + 3 * db * db) ** 0.5


def nearest_safe_color(hex_value: str) -> dict[str, Any] | None:
    """Warna dari palet aman yang paling dekat dengan warna pilihan."""
    norm = normalize_hex(hex_value)
    if not norm:
        return None
    best: dict[str, Any] | None = None
    for safe_hex, name in SAFE_BRAND_PALETTE:
        distance = color_distance(norm, safe_hex)
        if best is None or distance < best["distance"]:
            best = {"hex": safe_hex, "name": name, "distance": distance}
    return best


def evaluate_brand_color(
    hex_value: Any,
    backgrounds: tuple[tuple[str, str, str], ...] = LANDING_BACKGROUNDS,
) -> dict[str, Any]:
    """Periksa satu warna terhadap seluruh latar wajib.

    Mengembalikan ``valid``, ``hex``, ``checks`` (rasio per latar),
    ``all_pass``, dan ``worst``.
    """
    norm = normalize_hex(hex_value)
    if not norm:
        return {"valid": False, "hex": None, "checks": [], "all_pass": False, "worst": None}

    checks = []
    for key, bg_color, label in backgrounds:
        ratio = contrast_ratio(norm, bg_color)
        checks.append(
            {
                "key": key,
                "background": bg_color,
                "label": label,
                "ratio": round(ratio, 2) if ratio is not None else None,
                "passes": bool(ratio is not None and ratio >= WCAG_AA_TEXT),
            }
        )

    # Landing Page memakai tint 9% dari warna brand sebagai latar aksen
    # lembut (--maroon-soft) dengan teks brand di atasnya. Latar ini ikut
    # diperiksa karena warnanya ikut berubah saat warna brand diganti.
    soft = mix_hex(norm, "#FFFFFF", 0.09)
    if soft:
        ratio = contrast_ratio(norm, soft)
        checks.append(
            {
                "key": "soft",
                "background": soft,
                "label": "Teks brand di latar aksen lembut",
                "ratio": round(ratio, 2) if ratio is not None else None,
                "passes": bool(ratio is not None and ratio >= WCAG_AA_TEXT),
            }
        )

    worst = min(
        (c for c in checks if c["ratio"] is not None),
        key=lambda c: c["ratio"],
        default=None,
    )
    return {
        "valid": True,
        "hex": norm,
        "checks": checks,
        "all_pass": all(c["passes"] for c in checks),
        "worst": worst,
    }


def validate_brand_color(hex_value: Any) -> dict[str, Any]:
    """Validasi warna brand untuk penyimpanan.

    Mengembalikan dict berisi ``ok`` dan, bila gagal, ``code`` serta
    ``message`` yang bisa langsung ditampilkan ke admin.
    """
    norm = normalize_hex(hex_value)
    if not norm:
        return {
            "ok": False,
            "code": "INVALID_BRAND_COLOR",
            "message": (
                "Warna aksen brand harus berupa hex 3 atau 6 digit, "
                "contoh #6D0808."
            ),
            "hex": None,
        }

    evaluation = evaluate_brand_color(norm)
    if evaluation["all_pass"]:
        return {"ok": True, "code": None, "message": None, "hex": norm}

    worst = evaluation["worst"] or {}
    suggestion = nearest_safe_color(norm)
    return {
        "ok": False,
        "code": "BRAND_COLOR_CONTRAST_FAILED",
        "message": (
            "Warna aksen brand {hex} hanya punya kontras {ratio}:1 terhadap "
            "\"{label}\". Minimal {required}:1 (WCAG AA) agar teks aksen dan "
            "tombol CTA tetap terbaca.{suggestion}"
        ).format(
            hex=norm,
            ratio=worst.get("ratio"),
            label=worst.get("label"),
            required=WCAG_AA_TEXT,
            suggestion=(
                " Warna aman terdekat: {hex} ({name}).".format(
                    hex=suggestion["hex"], name=suggestion["name"]
                )
                if suggestion
                else ""
            ),
        ),
        "hex": norm,
        "checks": evaluation["checks"],
        "suggestion": suggestion,
    }
