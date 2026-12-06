"""Checksum kontras harus identik dengan versi JS (Admin-Gue/lib/color-contrast.js).

Kedua implementasi (Python di server, JavaScript di browser) menghitung
rasio WCAG yang sama. Bila salah satu berubah, checksum ini berbeda dan
test ini gagal — supaya warna yang lolos di Dashboard tapi ditolak server
(mcq sebaliknya) tidak pernah terjadi.
"""

from app.brand_color import SAFE_BRAND_PALETTE, evaluate_brand_color


def test_checksum_kontras_cocok_dengan_javascript():
    checksum = "|".join(
        ",".join(f"{c['ratio']:.2f}" for c in evaluate_brand_color(entry[0])["checks"])
        for entry in SAFE_BRAND_PALETTE
    )
    expected = (
        "12.44,11.92,10.63,10.43|"
        "11.11,10.65,9.50,9.34|"
        "17.16,16.45,14.67,14.24|"
        "9.11,8.74,7.79,7.80|"
        "11.48,11.01,9.82,9.80|"
        "12.16,11.66,10.39,10.37|"
        "12.89,12.36,11.02,10.94|"
        "9.37,8.98,8.01,8.03|"
        "12.36,11.85,10.57,10.54|"
        "9.48,9.08,8.10,8.16"
    )
    assert checksum == expected, checksum


def test_urutan_pemeriksaan_konsisten():
    """Urutan latar: white, bone, cream, lalu soft."""
    evaluation = evaluate_brand_color("#6D0808")
    assert [c["key"] for c in evaluation["checks"]] == ["white", "bone", "cream", "soft"]
