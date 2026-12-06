"""Validasi warna brand (WCAG) di sisi server.

Kontrak:
- format hex salah -> INVALID_BRAND_COLOR
- kontras < 4.5:1 terhadap salah satu latar wajib -> BRAND_COLOR_CONTRAST_FAILED
- warna aman -> ok
"""

from __future__ import annotations

import pytest

from app.brand_color import (
    LANDING_BACKGROUNDS,
    SAFE_BRAND_PALETTE,
    contrast_ratio,
    evaluate_brand_color,
    nearest_safe_color,
    normalize_hex,
    relative_luminance,
    validate_brand_color,
)


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("#6D0808", "#6D0808"),
        ("6d0808", "#6D0808"),
        ("#fff", "#FFFFFF"),
        ("#6D0808AA", "#6D0808"),
        ("merah", "#FF0000"),
        ("biru", "#0000FF"),
    ],
)
def test_normalize_hex_menerima_format_valid(raw, expected):
    assert normalize_hex(raw) == expected


@pytest.mark.parametrize("raw", ["", "   ", "zzz", "#12345", "#GGGGGG", None, 123, "#"])
def test_normalize_hex_menolak_format_tidak_valid(raw):
    assert normalize_hex(raw) is None


def test_rasio_kontras_bukan_ordinal_terbalik():
    """Warna gelap di atas terang = rasio besar (bukan 1 - rasio)."""
    assert contrast_ratio("#000000", "#FFFFFF") == pytest.approx(21.0, abs=0.01)
    assert contrast_ratio("#FFFFFF", "#FFFFFF") == pytest.approx(1.0, abs=0.01)


def test_luminance_terbesar_adalah_putih():
    assert relative_luminance("#FFFFFF") > relative_luminance("#6D0808")
    assert relative_luminance("#6D0808") > relative_luminance("#000000")


def test_semua_warna_palet_aman_lolos_aa():
    for hex_value, name in SAFE_BRAND_PALETTE:
        evaluation = evaluate_brand_color(hex_value)
        assert evaluation["all_pass"], (hex_value, name, evaluation["checks"])


def test_warna_terang_gagal_diterima():
    evaluation = evaluate_brand_color("#FFFF00")
    assert evaluation["all_pass"] is False
    assert evaluation["worst"]["ratio"] < 4.5


def test_validate_merusak_format_hex():
    result = validate_brand_color("bukan-warna")
    assert result["ok"] is False
    assert result["code"] == "INVALID_BRAND_COLOR"


def test_validate_menolak_warna_kontras_rendah():
    result = validate_brand_color("#FFFF00")
    assert result["ok"] is False
    assert result["code"] == "BRAND_COLOR_CONTRAST_FAILED"
    assert "4.5:1" in result["message"]
    # Saran warna aman harus ikut dikembalikan.
    assert result["suggestion"]["hex"] in {h for h, _ in SAFE_BRAND_PALETTE}


def test_validate_menerima_warna_aman():
    result = validate_brand_color("#6D0808")
    assert result["ok"] is True
    assert result["hex"] == "#6D0808"
    assert result["message"] is None


def test_nearest_safe_color():
    nearest = nearest_safe_color("#123456")
    assert nearest is not None
    assert nearest["hex"] in {h for h, _ in SAFE_BRAND_PALETTE}
    # Warna yang sudah ada di palet harus menghasilkan dirinya sendiri.
    assert nearest_safe_color("#6D0808")["hex"] == "#6D0808"


def test_setiap_latar_wajib_diperiksa():
    evaluation = evaluate_brand_color("#6D0808")
    # Tiga latar tetap + satu latar aksen lembut yang diturunkan dari brand.
    assert len(evaluation["checks"]) == len(LANDING_BACKGROUNDS) + 1
    keys = {c["key"] for c in evaluation["checks"]}
    assert keys == {"white", "bone", "cream", "soft"}
    for check in evaluation["checks"]:
        assert check["passes"], check


def test_latar_aksen_lembut_mengikuti_warna_brand():
    """Tint 9% dari brand harus ikut berubah saat brand diganti."""
    a = evaluate_brand_color("#6D0808")["checks"][-1]
    b = evaluate_brand_color("#1F3A5F")["checks"][-1]
    assert a["key"] == b["key"] == "soft"
    assert a["background"] != b["background"]
