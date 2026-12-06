#!/usr/bin/env python3
"""Verifikasi rilis APK dari sumbernya, bukan dari output perintah.

Pemeriksaan:

1. ``versionName`` / ``versionCode`` di ``build.gradle``
2. Berkas APK lokal di ``Landing Page/public/releases``
3. GitHub Release: status publik, nama aset, ukuran, dan ``state=uploaded``
4. Hash aset GitHub sama dengan APK lokal
5. ``aapt2`` pada APK lokal (bila Android SDK tersedia)
6. Nilai di FastAPI ``/api/v1/public/settings``
7. Nilai di Landing ``/api/settings`` + tautan di HTML
8. Route ``/releases/<nama-aset>`` di Landing

Jalankan dari root repo:

    python scripts/verify_release.py

Keluar dengan kode 1 bila ada pemeriksaan yang gagal. Skrip ini sengaja tidak
memakai ``gh`` agar hasilnya tidak bergantung pada status autentikasi CLI.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parent.parent
GRADLE = ROOT / "CariKostKita mobile app" / "app" / "build.gradle"
RELEASES_DIR = ROOT / "Landing Page" / "public" / "releases"

GH_OWNER = "WalZetass-kar"
GH_REPO = "CariKostKita"
FASTAPI = "https://carikostkitafastapi.vercel.app"
LANDING = "https://www.carikostkita.my.id"
DEAD_TOKENS = ("g-423", "KosKita", "v1.0.0-beta", "6.9 MB", "v1.0.1")

passed: list[str] = []
failed: list[str] = []


def check(ok: bool, label: str, detail: str = "") -> bool:
    if ok:
        passed.append(label)
        print("[PASS] %s%s" % (label, (" - " + detail) if detail else ""))
    else:
        failed.append(label)
        print("[FAIL] %s%s" % (label, (" - " + detail) if detail else ""))
    return ok


def warn(label: str, detail: str = "") -> None:
    print("[SKIP] %s%s" % (label, (" - " + detail) if detail else ""))


def fetch(url: str, accept: str = "application/json") -> tuple[int, bytes, str]:
    headers = {"Accept": accept, "User-Agent": "carikostkita-release-check"}
    # CI passes the ephemeral, read-only GitHub token. Public releases do not
    # require it, but it keeps the GitHub API checks from hitting the anonymous
    # rate limit when the gate runs on every push.
    github_token = (os.environ.get("GITHUB_TOKEN") or "").strip()
    if github_token and url.startswith("https://api.github.com/"):
        headers["Authorization"] = f"Bearer {github_token}"
    request = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=240) as response:
            return response.status, response.read(), response.geturl()
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(), url


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def android_version() -> tuple[str, int]:
    source = GRADLE.read_text(encoding="utf-8")
    name = re.search(r'versionName\s+"([^"]+)"', source)
    code = re.search(r"versionCode\s+(\d+)", source)
    if not name or not code:
        raise SystemExit("build.gradle tidak menyimpan versionName/versionCode")
    return name.group(1), int(code.group(1))


def find_aapt2() -> str | None:
    candidates: list[Path] = []
    for env in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
        if os.environ.get(env):
            candidates.append(Path(os.environ[env]) / "build-tools")
    if os.environ.get("LOCALAPPDATA"):
        candidates.append(Path(os.environ["LOCALAPPDATA"]) / "Android" / "Sdk" / "build-tools")

    found: list[Path] = []
    for base in candidates:
        if base.is_dir():
            found.extend(sorted(base.glob("*/aapt2.exe"), reverse=True))
            found.extend(sorted(base.glob("*/aapt2"), reverse=True))
    return str(found[0]) if found else shutil.which("aapt2")


def main() -> int:
    version, code = android_version()
    asset_name = f"CariKostKita-v{version}-release.apk"
    expected_url = (
        f"https://github.com/{GH_OWNER}/{GH_REPO}/releases/download/"
        f"v{version}/{asset_name}"
    )

    check(bool(version) and code > 0, "build.gradle", f"v{version} / code {code}")

    apk = RELEASES_DIR / asset_name
    check(apk.is_file(), "APK lokal ada", str(apk.relative_to(ROOT)))
    if not apk.is_file():
        return finish()

    local_size = apk.stat().st_size
    local_sha = sha256_file(apk)
    check(local_size > 3_000_000, "ukuran APK wajar", f"{local_size:,} byte")

    # Hanya satu APK di folder rilis.
    extras = sorted(p.name for p in RELEASES_DIR.glob("*.apk") if p.name != asset_name)
    check(not extras, "tidak ada APK versi lain", ", ".join(extras) or "bersih")

    # GitHub Release
    api = f"https://api.github.com/repos/{GH_OWNER}/{GH_REPO}/releases/tags/v{version}"
    status, body, _ = fetch(api, accept="application/vnd.github+json")
    if status == 403:
        check(False, "GitHub API", "rate limit / butuh token")
    elif status != 200:
        check(False, "GitHub Release ada", f"HTTP {status}")
    else:
        release = json.loads(body.decode("utf-8"))
        check(not release.get("draft"), "GitHub Release publik", "draft=False")
        assets = {item.get("name"): item for item in release.get("assets") or []}
        asset = assets.get(asset_name)
        check(asset is not None, "aset rilis ada", asset_name)
        if asset:
            check(
                asset.get("state") == "uploaded",
                "aset berstatus uploaded",
                str(asset.get("state")),
            )
            check(
                int(asset.get("size") or 0) == local_size,
                "ukuran aset == lokal",
                f"{asset.get('size')} byte",
            )

    # Unduh aset resmi dan bandingkan hash.
    status, remote, final_url = fetch(expected_url, accept="application/octet-stream")
    check(status == 200, "aset GitHub dapat diunduh", f"HTTP {status}")
    if status == 200:
        check(
            sha256_bytes(remote) == local_sha,
            "hash aset GitHub == APK lokal",
            sha256_bytes(remote),
        )
        check(
            remote[:2] == b"PK",
            "aset berformat APK",
            final_url.split("?")[0],
        )

    # aapt2
    aapt2 = find_aapt2()
    if not aapt2:
        warn("aapt2 tidak ditemukan", "pemeriksaan versionName dilewati")
    else:
        result = subprocess.run(
            [aapt2, "dump", "badging", str(apk)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        package = next(
            (line for line in result.stdout.splitlines() if line.startswith("package:")),
            "",
        )
        name_match = re.search(r"versionName='([^']+)'", package)
        code_match = re.search(r"versionCode='(\d+)'", package)
        check(
            bool(name_match and name_match.group(1) == version),
            "aapt2 versionName",
            name_match.group(1) if name_match else "tidak terbaca",
        )
        check(
            bool(code_match and int(code_match.group(1)) == code),
            "aapt2 versionCode",
            code_match.group(1) if code_match else "tidak terbaca",
        )

    # FastAPI. The public URL may point at the GitHub release or at the
    # dashboard's object-storage upload; both are valid as long as the binary
    # downloaded below matches the locally verified APK.
    published_url = expected_url
    status, body, _ = fetch(FASTAPI + "/api/v1/public/settings")
    if status == 200:
        payload = json.loads(body.decode("utf-8"))
        data = payload.get("data") or payload
        check(data.get("version_name") == f"v{version}", "FastAPI version_name", str(data.get("version_name")))
        check(data.get("version_code") == code, "FastAPI version_code", str(data.get("version_code")))
        api_apk_url = str(data.get("apk_url") or "").strip()
        check(
            api_apk_url.startswith(("https://", "/")),
            "FastAPI apk_url dapat dipakai",
            api_apk_url or "(kosong)",
        )
        if api_apk_url:
            published_url = api_apk_url
    else:
        check(False, "FastAPI public settings", f"HTTP {status}")

    # Landing API
    status, body, _ = fetch(LANDING + "/api/settings")
    if status == 200:
        payload = json.loads(body.decode("utf-8"))
        data = payload.get("data") or payload
        check(data.get("versionName") == f"v{version}", "Landing versionName", str(data.get("versionName")))
        check(data.get("versionCode") == code, "Landing versionCode", str(data.get("versionCode")))
        check(data.get("apkUrl") == published_url, "Landing apkUrl", str(data.get("apkUrl")))
    else:
        check(False, "Landing /api/settings", f"HTTP {status}")

    # The published APK must be downloadable and byte-identical to the APK
    # checked locally, regardless of whether it lives on GitHub or Blob.
    download_url = urljoin(LANDING + "/", published_url)
    status, remote, final_url = fetch(download_url, accept="application/octet-stream")
    check(status == 200, "APK publik dapat diunduh", f"HTTP {status}")
    if status == 200:
        check(
            remote[:2] == b"PK",
            "APK publik berformat APK",
            final_url.split("?")[0],
        )
        check(
            len(remote) == local_size,
            "ukuran APK publik == lokal",
            f"{len(remote):,} byte",
        )
        check(
            sha256_bytes(remote) == local_sha,
            "hash APK publik == APK lokal",
            sha256_bytes(remote),
        )

    # Landing HTML
    status, body, _ = fetch(LANDING + "/", accept="text/html")
    if status == 200:
        html = body.decode("utf-8", "replace")
        check(published_url in html, "tautan APK resmi ada di HTML")
        found = [token for token in DEAD_TOKENS if token in html]
        check(not found, "tidak ada token rilis mati", ", ".join(found) or "bersih")
    else:
        check(False, "Landing HTML", f"HTTP {status}")

    # Route unduhan Landing
    status, body, final_url = fetch(
        f"{LANDING}/releases/{asset_name}", accept="application/octet-stream"
    )
    check(status == 200, "route /releases menjawab 200", f"HTTP {status}")
    if status == 200:
        check(
            sha256_bytes(body) == local_sha,
            "route /releases menyajikan biner yang sama",
            sha256_bytes(body),
        )

    return finish()


def finish() -> int:
    total = len(passed) + len(failed)
    print("\n%d/%d pemeriksaan lulus" % (len(passed), total))
    if failed:
        print("GAGAL: " + "; ".join(failed))
        return 1
    print("Rilis konsisten di semua lapisan.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
