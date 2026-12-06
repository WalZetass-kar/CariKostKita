"""Guard beranda Android: 10 kost terdekat + tombol lihat selengkapnya.

Beranda tidak boleh memuat seluruh katalog atau menambah baris otomatis saat
menggulir. Pengguna melihat cuplikan 10 kost terdekat dari lokasi yang
terdeteksi, lalu membuka daftar lengkap lewat tab Cari.
"""

from __future__ import annotations

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
MOBILE = REPO_ROOT / "CariKostKita mobile app"
HOME_FRAGMENT = (
    MOBILE
    / "app"
    / "src"
    / "main"
    / "java"
    / "com"
    / "carikostkita"
    / "ui"
    / "main"
    / "home"
    / "HomeFragment.java"
)
HOME_LAYOUT = MOBILE / "app" / "src" / "main" / "res" / "layout" / "fragment_home.xml"


def _read(path: Path) -> str:
    assert path.is_file(), f"berkas tidak ditemukan: {path}"
    return path.read_text(encoding="utf-8")


def test_beranda_membatasi_10_kost_dan_tidak_auto_load() -> None:
    source = _read(HOME_FRAGMENT)

    assert "HOME_PREVIEW_LIMIT = 10" in source
    assert "Math.min(HOME_PREVIEW_LIMIT, sortedKostList.size())" in source
    assert "GeoUtil.distanceKm" in source
    assert "btn_home_see_all" in source
    assert "btnHomeSeeAll.setOnClickListener" in source
    assert "openSearchTab(null)" in source
    assert "updateSeeAllButton" in source

    # Cuplikan beranda tidak boleh memanjang sendiri saat digulir.
    assert "setupInfiniteScroll" not in source
    assert "revealNextPage" not in source
    assert "displayedCount" not in source
    assert "HOME_PAGE_SIZE" not in source


def test_layout_tombol_lihat_selengkapnya_ada_di_bawah_daftar() -> None:
    source = _read(HOME_LAYOUT)

    assert 'android:id="@+id/btn_home_see_all"' in source
    assert 'android:text="Lihat selengkapnya"' in source
    assert 'android:visibility="gone"' in source

    list_pos = source.index('android:id="@+id/rv_home_kost"')
    button_pos = source.index('android:id="@+id/btn_home_see_all"')
    assert list_pos < button_pos
