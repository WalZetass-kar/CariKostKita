"""Guard agar tautan rilis APK tidak lagi menyeleweng antar-repo.

Rilis pernah rusak di produksi karena empat lapis default menyimpan
alamat repo lama (g-423/KosKita, v1.0.0-beta) yang sudah 404:

* ``app/config.py``        -> ``public_apk_url``
* ``app/admin_settings.py``-> ``_get_base_defaults()``
* ``Landing Page/app/api/settings/route.ts``
* ``Landing Page/lib/landing-config.ts``

Sementara itu ``lib/landing-config.ts`` justru sudah benar, tetapi
nilai dari route CMS menimpanya sehingga semua tombol Download di
landing page produksi mengarah ke berkas yang tidak ada.

Test ini memaksa keempat sumber tersebut -- beserta versi di aplikasi
Android -- untuk selalu menyebut repo dan versi yang sama.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from app.admin_settings import _get_base_defaults
from app.config import Settings

REPO_ROOT = Path(__file__).resolve().parent.parent
ANDROID_GRADLE = REPO_ROOT / "CariKostKita mobile app" / "app" / "build.gradle"
LANDING_CONFIG = REPO_ROOT / "Landing Page" / "lib" / "landing-config.ts"
LANDING_SETTINGS_ROUTE = REPO_ROOT / "Landing Page" / "app" / "api" / "settings" / "route.ts"
LANDING_RELEASES_ROUTE = (
    REPO_ROOT / "Landing Page" / "app" / "releases" / "[filename]" / "route.ts"
)
ADMIN_GUE_SEED = REPO_ROOT / "Admin-Gue" / "lib" / "db.js"

OFFICIAL_OWNER = "WalZetass-kar"
OFFICIAL_REPO = "CariKostKita"
OFFICIAL_BASE = f"https://github.com/{OFFICIAL_OWNER}/{OFFICIAL_REPO}"
OFFICIAL_RELEASES_PREFIXES = (
    "https://carikostkita.my.id/releases/",
    "https://api.carikostkita.my.id/media/",
    f"{OFFICIAL_BASE}/releases/download/",
)

# Token yang pernah membuat tautan mati. Sengaja disebut eksplisit agar
# penulisan ulang repo lama langsung gagal di CI.
DEAD_TOKENS = ("g-423", "KosKita", "v1.0.0-beta")


def _read(path: Path) -> str:
    assert path.is_file(), f"berkas tidak ditemukan: {path}"
    return path.read_text(encoding="utf-8")


def _api_apk_url() -> str:
    """Baca default kode, bukan nilai ``.env`` lokal yang bisa berbeda."""

    return Settings(_env_file=None).public_apk_url


def _android_version() -> tuple[str, int]:
    source = _read(ANDROID_GRADLE)
    name = re.search(r'versionName\s+"([^"]+)"', source)
    code = re.search(r"versionCode\s+(\d+)", source)
    assert name and code, "build.gradle tidak menyimpan versionName/versionCode"
    return name.group(1), int(code.group(1))


@pytest.mark.parametrize(
    "path",
    [
        LANDING_CONFIG,
        LANDING_SETTINGS_ROUTE,
        LANDING_RELEASES_ROUTE,
        ADMIN_GUE_SEED,
        REPO_ROOT / "app" / "config.py",
        REPO_ROOT / "app" / "admin_settings.py",
    ],
)
def test_tidak_ada_rujukan_repo_mati(path: Path) -> None:
    """Berkas sumber rilis tidak boleh menyebut repo/rilis lama."""

    source = _read(path)
    for token in DEAD_TOKENS:
        assert token not in source, f"{path.name} masih menyebut {token!r}"


def test_default_api_menunjuk_rilis_resmi() -> None:
    apk_url = _api_apk_url()
    assert apk_url.startswith(OFFICIAL_RELEASES_PREFIXES), (
        f"public_apk_url tidak menunjuk rilis resmi: {apk_url}"
    )
    assert apk_url.endswith(".apk")


def test_default_settings_sinkron_dengan_versi_android() -> None:
    """Nilai default admin harus sama dengan versi yang benar-benar dirilis."""

    android_name, android_code = _android_version()
    defaults = _get_base_defaults()

    assert defaults["version_name"] == f"v{android_name}"
    assert defaults["version_code"] == android_code
    assert defaults["github_url"] == OFFICIAL_BASE
    assert defaults["apk_url"] == _api_apk_url()
    assert defaults["apk_size"].endswith("MB")


def test_landing_config_sinkron_dengan_api() -> None:
    """Konfigurasi klien landing harus sama dengan default API."""

    source = _read(LANDING_CONFIG)
    api_url = _api_apk_url()

    apk = re.search(r"apk:\s*'([^']+)'", source)
    version = re.search(r"versionName:\s*'([^']+)'", source)

    assert apk and apk.group(1) == api_url, "landing-config apk != public_apk_url"
    assert version, "landing-config tidak menyimpan versionName"

    # Tautan repositori dipakai sebagai jangkar ikon GitHub di footer.
    client = _read(REPO_ROOT / "Landing Page" / "app" / "landing-client.tsx")
    assert OFFICIAL_BASE in client, "konstanta/tautan repo landing tidak resmi"

    android_name, _ = _android_version()
    assert version.group(1) == f"v{android_name}", "versionName landing != Android"


def test_route_settings_default_konsisten() -> None:
    """Route CMS menyimpan versi dan tautan yang sama dengan sumber lain."""

    source = _read(LANDING_SETTINGS_ROUTE)
    android_name, _ = _android_version()

    assert re.search(
        rf"versionName:\s*'v{re.escape(android_name)}'", source
    ), "default route settings tidak menyebut versi Android terkini"
    assert re.search(
        r"apkUrl:\s*'" + re.escape(_api_apk_url()) + r"'", source
    ), "default apkUrl route settings tidak menunjuk rilis resmi"
    assert "6.9 MB" not in source, "default apkSize route settings masih basi"


def test_seed_admin_gue_sinkron_dengan_rilis() -> None:
    """Seed dashboard tidak boleh menghidupkan lagi nilai rilis yang basi.

    ``createSeed()`` dipakai saat ``data/db.json`` belum ada -- misalnya pada
    cold start di Vercel yang menulis ke /tmp. Nilai seed yang basi akan
    tampil sebagai "Pengaturan Landing Page" sebelum backend dihubungi, dan
    itulah yang dulu membuat versi rilis terlihat mundur.
    """

    source = _read(ADMIN_GUE_SEED)
    android_name, android_code = _android_version()
    defaults = _get_base_defaults()

    apk = re.search(r'apkUrl:\s*\n?\s*"([^"]+)"', source)
    version = re.search(r'versionName:\s*"([^"]+)"', source)
    code = re.search(r"versionCode:\s*(\d+)", source)
    size = re.search(r'apkSize:\s*"([^"]+)"', source)

    assert apk and apk.group(1) == defaults["apk_url"], (
        "seed apkUrl tidak sama dengan default API"
    )
    assert version and version.group(1) == f"v{android_name}", (
        "seed versionName tidak sama dengan versi Android"
    )
    assert code and int(code.group(1)) == android_code, (
        "seed versionCode tidak sama dengan build.gradle"
    )
    assert size and size.group(1) == defaults["apk_size"], (
        "seed apkSize tidak sama dengan default API"
    )


def test_ui_admin_gue_bebas_default_rilis_basi() -> None:
    """Seluruh default di dashboard harus mengikuti rilis terkini.

    Nilai lama sempat tersisa di dua tempat (``LandingPageManagerView`` dan
    ``SettingsView``) sehingga dashboard menampilkan angka versi yang tidak
    pernah dirilis. Kalau nilai seperti ``6.9 MB`` atau ``v1.0.1`` kembali
    masuk, test ini gagal sebelum sampai ke produksi.
    """

    stale = ("6.9 MB", "v1.0.1", "CariKostKita-v1.0.1.apk", "pra-rilis")
    offenders: list[str] = []

    for folder in ("lib", "components", "app"):
        root = REPO_ROOT / "Admin-Gue" / folder
        if not root.is_dir():
            continue
        for path in root.rglob("*"):
            if path.suffix not in {".js", ".jsx", ".ts", ".tsx"}:
                continue
            if any(part in {"node_modules", ".next"} for part in path.parts):
                continue
            source = path.read_text(encoding="utf-8", errors="ignore").lower()
            for token in stale:
                if token in source:
                    offenders.append(f"{path.relative_to(REPO_ROOT)} -> {token!r}")

    assert not offenders, "default rilis basi di Admin-Gue:\n" + "\n".join(offenders)


def test_tidak_ada_penyimpanan_pengaturan_kedua() -> None:
    """Hanya ``platform_settings`` yang boleh menjadi penyimpanan pengaturan.

    PostgREST memastikan tabel ``app_settings`` tidak ada (PGRST205), dan
    seluruh kode runtime hanya memakai ``platform_settings``. Test ini
    mencegah nama tabel kedua muncul kembali di kode, karena dulu nilai dari
    dua sumber sempat saling menimpa dan membuat tombol unduh menunjuk rilis
    yang sudah dihapus.
    """

    roots = [
        REPO_ROOT / "app",
        REPO_ROOT / "Landing Page" / "app",
        REPO_ROOT / "Landing Page" / "lib",
        REPO_ROOT / "Admin-Gue" / "app",
        REPO_ROOT / "Admin-Gue" / "lib",
        REPO_ROOT / "Admin-Gue" / "components",
    ]
    offenders: list[str] = []

    for root in roots:
        if not root.is_dir():
            continue
        for path in root.rglob("*"):
            if path.suffix not in {".py", ".js", ".jsx", ".ts", ".tsx"}:
                continue
            if any(part in {"node_modules", ".next"} for part in path.parts):
                continue
            source = path.read_text(encoding="utf-8", errors="ignore")
            if "app_settings" in source:
                offenders.append(str(path.relative_to(REPO_ROOT)))

    assert not offenders, (
        "kode runtime masih merujuk tabel usang app_settings: " + ", ".join(offenders)
    )


def test_route_unduhan_tidak_memakai_alias_apk() -> None:
    """Route tidak boleh mengganti nama berkas yang diminta.

    Sebelum diperbaiki, ``/releases/CariKostKita-v1.1.2-release.apk`` dilayani
    dari ``CariKostKita.apk`` yang masih v1.1.1 -- unduhan berlabel v1.1.2
    berisi biner lama. Route sekarang hanya melayani nama yang persis ada,
    lalu redirect ke rilis resmi.
    """

    source = _read(LANDING_RELEASES_ROUTE)
    assert "public/releases/CariKostKita.apk" not in source
    assert "public/releases/app-release.apk" not in source
    assert "Content-Disposition" in source
    assert "${safeFilename}" in source
    assert _api_apk_url() in source, "fallback route != default public_apk_url"


def test_aset_apk_lokal_hanya_versi_terkini() -> None:
    """Folder rilis hanya boleh berisi satu APK, yaitu versi Android terkini."""

    releases = REPO_ROOT / "Landing Page" / "public" / "releases"
    android_name, _ = _android_version()
    expected = f"CariKostKita-v{android_name}-release.apk"

    apks = sorted(path.name for path in releases.glob("*.apk"))
    assert apks == [expected], f"aset APK harus {expected!r}, ditemukan: {apks}"

    binary = releases / expected
    assert binary.stat().st_size > 3_000_000, "APK terlihat terpotong"
