"""Admin platform settings and public release configuration."""

from __future__ import annotations

import base64
import json
import logging
from datetime import datetime, timezone
from typing import Any
from pydantic import BaseModel, ConfigDict, Field
from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.admin_auth import get_admin_context, get_admin_management_context
from app.auth import AuthenticatedContext
from app.brand_color import validate_brand_color
from app.config import get_settings

logger = logging.getLogger("carikostkita_api.admin_settings")
router = APIRouter(prefix="/api/v1/admin/settings", tags=["admin-settings"])
public_settings_router = APIRouter(prefix="/api/v1/public/settings", tags=["public"])


class PlatformSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="allow")

    app_name: str | None = Field(default=None, max_length=120)
    appName: str | None = Field(default=None, max_length=120)
    tagline: str | None = Field(default=None, max_length=255)
    contact_whatsapp: str | None = Field(default=None, max_length=40)
    whatsapp: str | None = Field(default=None, max_length=40)
    apk_url: str | None = Field(default=None, max_length=1024)
    apkUrl: str | None = Field(default=None, max_length=1024)
    version_name: str | None = Field(default=None, max_length=50)
    versionName: str | None = Field(default=None, max_length=50)
    version_code: int | None = Field(default=None, ge=1)
    release_notes: str | None = Field(default=None, max_length=2000)
    releaseNotes: str | None = Field(default=None, max_length=2000)
    support_email: str | None = Field(default=None, max_length=120)
    supportEmail: str | None = Field(default=None, max_length=120)
    contact_phone: str | None = Field(default=None, max_length=40)
    contactPhone: str | None = Field(default=None, max_length=40)
    office_address: str | None = Field(default=None, max_length=255)
    address: str | None = Field(default=None, max_length=255)
    instagram: str | None = Field(default=None, max_length=255)
    facebook: str | None = Field(default=None, max_length=255)
    tiktok: str | None = Field(default=None, max_length=255)
    youtube: str | None = Field(default=None, max_length=255)
    linkedin: str | None = Field(default=None, max_length=255)
    site_title: str | None = Field(default=None, max_length=150)
    siteTitle: str | None = Field(default=None, max_length=150)
    site_description: str | None = Field(default=None, max_length=500)
    siteDescription: str | None = Field(default=None, max_length=500)
    meta_keywords: str | None = Field(default=None, max_length=500)
    metaKeywords: str | None = Field(default=None, max_length=500)
    target_city: str | None = Field(default=None, max_length=120)
    targetCity: str | None = Field(default=None, max_length=120)
    apk_size: str | None = Field(default=None, max_length=50)
    apkSize: str | None = Field(default=None, max_length=50)
    min_android: str | None = Field(default=None, max_length=50)
    minAndroid: str | None = Field(default=None, max_length=50)
    hero_badge_1: str | None = Field(default=None, max_length=120)
    heroBadge1: str | None = Field(default=None, max_length=120)
    hero_badge_2: str | None = Field(default=None, max_length=120)
    heroBadge2: str | None = Field(default=None, max_length=120)
    banner_active: bool | None = None
    bannerActive: bool | None = None
    banner_text: str | None = Field(default=None, max_length=500)
    bannerText: str | None = Field(default=None, max_length=500)
    banner_link: str | None = Field(default=None, max_length=500)
    bannerLink: str | None = Field(default=None, max_length=500)
    banner_type: str | None = Field(default=None, max_length=50)
    bannerType: str | None = Field(default=None, max_length=50)
    hero_image_url: str | None = None
    heroImageUrl: str | None = None
    logo_url: str | None = None
    logoUrl: str | None = None
    footer_logo_url: str | None = None
    footerLogoUrl: str | None = None
    app_icon_url: str | None = None
    appIconUrl: str | None = None
    favicon_url: str | None = None
    faviconUrl: str | None = None
    og_image_url: str | None = None
    ogImageUrl: str | None = None
    github_url: str | None = Field(default=None, max_length=500)
    githubUrl: str | None = Field(default=None, max_length=500)
    brand_color: str | None = Field(default=None, max_length=30)
    brandColor: str | None = Field(default=None, max_length=30)

    # Popup Dialog Configuration
    popup_active: bool | None = None
    popupActive: bool | None = None
    popup_title: str | None = None
    popupTitle: str | None = None
    popup_content: str | None = None
    popupContent: str | None = None
    popup_image_url: str | None = None
    popupImageUrl: str | None = None
    popup_button_label: str | None = None
    popupButtonLabel: str | None = None
    popup_button_url: str | None = None
    popupButtonUrl: str | None = None

    # Structured collections & sections
    nav_links: list[dict[str, Any]] | None = None
    navLinks: list[dict[str, Any]] | None = None
    trust_items: list[dict[str, Any]] | None = None
    trustItems: list[dict[str, Any]] | None = None
    feature_items: list[dict[str, Any]] | None = None
    featureItems: list[dict[str, Any]] | None = None
    install_steps: list[dict[str, Any]] | None = None
    installSteps: list[dict[str, Any]] | None = None
    owner_steps: list[dict[str, Any]] | None = None
    ownerSteps: list[dict[str, Any]] | None = None
    faq_items: list[dict[str, Any]] | None = None
    faqItems: list[dict[str, Any]] | None = None

    # Granular section texts
    hero_headline: str | None = None
    heroHeadline: str | None = None
    hero_subheadline: str | None = None
    heroSubheadline: str | None = None
    hero_cta_primary_label: str | None = None
    heroCtaPrimaryLabel: str | None = None
    hero_cta_secondary_label: str | None = None
    heroCtaSecondaryLabel: str | None = None
    hero_cta_secondary_link: str | None = None
    heroCtaSecondaryLink: str | None = None
    hero_ad_free_text: str | None = None
    heroAdFreeText: str | None = None
    hero_trust_badge_1: str | None = None
    heroTrustBadge1: str | None = None
    hero_trust_badge_2: str | None = None
    heroTrustBadge2: str | None = None
    hero_trust_badge_3: str | None = None
    heroTrustBadge3: str | None = None

    owner_title: str | None = None
    ownerTitle: str | None = None
    owner_intro: str | None = None
    ownerIntro: str | None = None
    owner_wa_label: str | None = None
    ownerWaLabel: str | None = None

    about_title: str | None = None
    aboutTitle: str | None = None
    about_story: str | None = None
    aboutStory: str | None = None

    feedback_active: bool | None = None
    feedbackActive: bool | None = None
    feedback_title: str | None = None
    feedbackTitle: str | None = None
    feedback_desc: str | None = None
    feedbackDesc: str | None = None
    feedback_button_label: str | None = None
    feedbackButtonLabel: str | None = None

    final_cta_eyebrow: str | None = None
    finalCtaEyebrow: str | None = None
    final_cta_title: str | None = None
    finalCtaTitle: str | None = None
    final_cta_desc: str | None = None
    finalCtaDesc: str | None = None
    final_cta_button_label: str | None = None
    finalCtaButtonLabel: str | None = None

    footer_tagline: str | None = None
    footerTagline: str | None = None
    footer_copyright: str | None = None
    footerCopyright: str | None = None

    security_modal_active: bool | None = None
    securityModalActive: bool | None = None
    security_modal_title: str | None = None
    securityModalTitle: str | None = None
    security_modal_desc: str | None = None
    securityModalDesc: str | None = None
    security_modal_note: str | None = None
    securityModalNote: str | None = None

    legal_privacy: str | None = None
    legalPrivacy: str | None = None
    legal_terms: str | None = None
    legalTerms: str | None = None


_in_memory_settings: dict[str, Any] = {}

#: Where the currently served settings came from.
#:
#: "database"   -> read from the durable store (``get_platform_settings`` RPC).
#: "memory"     -> this instance committed a change but could not confirm a
#:                 durable revision (never advertised as authoritative).
#: "defaults"   -> neither the durable store nor a local commit was available.
#:
#: The public payload exposes this as ``settings_source`` so the dashboard and
#: the landing page can tell "the CMS is empty" apart from "the CMS is not
#: connected", instead of silently rendering built-in defaults.
_settings_source: str = "defaults"

#: Realtime channel/event names consumed by the Landing Page.
#: The payload intentionally carries only revision metadata + changed key names
#: (public information). Full content is always re-fetched from FastAPI so the
#: database-confirmed state is the source of truth.
REALTIME_CHANNEL = "landing-settings"
REALTIME_EVENT = "settings_updated"

_NO_STORE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
    "Pragma": "no-cache",
    "Expires": "0",
}

#: The database RPC rejects documents larger than 500 KB. Leave a small
#: serialization margin and reject before the round-trip so the dashboard gets
#: an actionable 413 instead of a misleading "apply the migration" 503.
MAX_SETTINGS_PAYLOAD_BYTES = 480_000
_SETTINGS_PAYLOAD_DATA_URL_THRESHOLD = 32_768
_SETTINGS_MIGRATION_FILE = "supabase_landing_settings_persistence.sql"


def _measure_settings_payload(payload: dict[str, Any]) -> tuple[int, list[str]]:
    """Return the serialized UTF-8 size and any large embedded data-URL keys.

    Images and APKs must live in object storage. Base64 data URLs are still
    detected explicitly so the error can name the offending fields instead of
    only reporting a generic size limit.
    """

    serialized = json.dumps(
        payload, ensure_ascii=False, separators=(",", ":"), default=str
    )
    size = len(serialized.encode("utf-8"))
    embedded: list[str] = []

    def walk(value: Any, path: str) -> None:
        if isinstance(value, str):
            if (
                value.startswith("data:")
                and len(value.encode("utf-8")) > _SETTINGS_PAYLOAD_DATA_URL_THRESHOLD
            ):
                embedded.append(path or "<root>")
        elif isinstance(value, dict):
            for child_key, child_value in value.items():
                child_path = f"{path}.{child_key}" if path else str(child_key)
                walk(child_value, child_path)
        elif isinstance(value, list):
            for index, child_value in enumerate(value):
                walk(child_value, f"{path}[{index}]")

    walk(payload, "")
    return size, embedded


def _settings_payload_too_large_error(
    payload_bytes: int, embedded_keys: list[str]
) -> HTTPException:
    detail = (
        "Pengaturan terlalu besar untuk disimpan "
        f"({payload_bytes / 1000:.0f} KB; batas aman {MAX_SETTINGS_PAYLOAD_BYTES // 1000} KB). "
        "Jangan menyimpan gambar atau berkas sebagai Base64; unggah melalui tombol "
        "Upload di Dashboard agar yang disimpan hanya URL penyimpanan objek."
    )
    if embedded_keys:
        detail += " Nilai Base64 ditemukan pada: " + ", ".join(sorted(set(embedded_keys))) + "."
    return HTTPException(
        status_code=status.HTTP_413_CONTENT_TOO_LARGE,
        detail={
            "detail": detail,
            "code": "SETTINGS_PAYLOAD_TOO_LARGE",
            "keys": sorted(set(embedded_keys)),
        },
    )


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _anon_key_claims() -> dict[str, Any] | None:
    """Decode the claims of the configured database key, if it is a JWT.

    The key is never logged or returned verbatim; only its claims are used to
    prove the key is browser-safe before it is published to a public endpoint.
    """
    key = (get_settings().supabase_db_key or "").strip()
    if not key:
        return None
    parts = key.split(".")
    if len(parts) != 3:
        return None
    try:
        padded = parts[1] + "=" * (-len(parts[1]) % 4)
        claims = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
    except Exception:
        return None
    return claims if isinstance(claims, dict) else None


def public_realtime_credentials() -> dict[str, str]:
    """Return the browser-safe Supabase credentials for Realtime, if provable.

    Only a key whose JWT role is exactly ``anon`` may be published. A
    service-role key (or any key that cannot be proven to be ``anon``) is
    never returned, so a misconfigured backend can not leak admin credentials
    to every browser that loads the landing page.
    """
    cfg = get_settings()
    url = (cfg.supabase_db_url or "").strip()
    key = (cfg.supabase_db_key or "").strip()
    if not url or not key:
        return {}
    # Internal Docker networks (e.g. http://carikostkita_nginx) cannot be reached by public browsers over WebSockets
    if "carikostkita_nginx" in url or "localhost" in url or not url.startswith("https://"):
        return {}
    claims = _anon_key_claims()
    if not claims:
        return {}
    if str(claims.get("role", "")).strip().lower() != "anon":
        logger.warning("Configured database key is not an anon key; realtime credentials withheld.")
        return {}
    return {"supabase_url": url, "supabase_anon_key": key}


def get_settings_revision() -> dict[str, Any]:
    """Return the current settings revision metadata.

    The revision is only ever adopted from the durable store. A per-instance
    counter is never published, because two Vercel instances could mint the
    same number and landing clients would then wrongly discard the newer
    content.
    """
    return {
        "revision": int(_in_memory_settings.get("_revision") or 0),
        "updated_at": _in_memory_settings.get("_updated_at") or "",
        "source": _settings_source,
    }


def _bump_settings_revision(
    changed_keys: list[str],
    base_revision: int | None = None,
    base_updated_at: str | None = None,
) -> dict[str, Any]:
    """Publish the revision AFTER the new settings were committed.

    ``base_revision`` is the revision minted by the durable store (database
    sequence, globally monotonic across all API instances) and is adopted
    verbatim. When the store did not mint one, the previously known revision
    is kept instead of inventing a local counter: an invented number could
    collide with another instance and make landing clients ignore a newer
    revision. ``revision_durable`` reports which of the two happened.

    Must only be called after the new settings have been stored in
    ``_in_memory_settings`` so public readers never observe a revision that
    points at stale content.
    """
    revision_durable = isinstance(base_revision, int) and base_revision > 0
    if revision_durable:
        revision = int(base_revision)
        _in_memory_settings["_revision"] = revision
    else:
        # Either the store did not mint a revision or the stored document
        # predates the revision stamp (revision 0). Keep the known revision
        # instead of inventing a local counter, and report it as not durable
        # so the dashboard can tell the operator to re-apply the migration.
        revision = int(_in_memory_settings.get("_revision") or 0)
    updated_at = base_updated_at or _in_memory_settings.get("_updated_at") or _now_iso()
    _in_memory_settings["_updated_at"] = updated_at
    return {
        "revision": revision,
        "updated_at": updated_at,
        "changed_keys": sorted(set(changed_keys)),
        "revision_durable": revision_durable,
    }


def build_settings_updated_event(changed_keys: list[str] | None = None) -> dict[str, Any]:
    """Build the Supabase Realtime broadcast payload for a settings change.

    The payload contains no secrets and no full content, only pointers that
    tell subscribers to re-fetch the confirmed state from FastAPI.
    """
    meta = get_settings_revision()
    return {
        "channel": REALTIME_CHANNEL,
        "event": REALTIME_EVENT,
        "payload": {
            "revision": meta["revision"],
            "updated_at": meta["updated_at"],
            "changed_keys": sorted(set(changed_keys or [])),
        },
    }


def _get_base_defaults() -> dict[str, Any]:
    cfg = get_settings()
    return {
        "app_name": "CariKostKita",
        "tagline": "Temukan kost impianmu dengan mudah di Pekanbaru",
        "contact_whatsapp": cfg.public_contact_whatsapp,
        "apk_url": cfg.public_apk_url,
        "version_name": "v1.0",
        "version_code": 1,
        "release_notes": (
            "Rilis perdana CariKostKita v1.0: Pencarian & peta interaktif kost Pekanbaru, "
            "bandingkan kost favorit, chat real-time dengan pemilik, booking & E-Contract, serta manajemen pemilik & admin."
        ),
        "support_email": "support@carikostkita.my.id",
        "contact_phone": "0761-555-0123",
        "office_address": "Pekanbaru, Riau, Indonesia",
        "instagram": "https://instagram.com/carikostkita",
        "facebook": "https://facebook.com/carikostkita",
        "tiktok": "https://tiktok.com/@carikostkita",
        "youtube": "",
        "linkedin": "",
        "site_title": "CariKostKita - Cari Kost Terpercaya di Pekanbaru",
        "site_description": "Platform pencarian kost terverifikasi dengan info harga, lokasi, dan fasilitas akurat.",
        "meta_keywords": "cari kost pekanbaru, kost UIR, kost UNRI, kost Bukit Raya, APK CariKostKita",
        "target_city": "Pekanbaru",
        "apk_size": "8.3 MB",
        "min_android": "Android 8.0+",
        "hero_badge_1": "Lokasi dekat kampus & area strategis",
        "hero_badge_2": "Detail kost & foto kamar lengkap",
        "banner_active": False,
        "banner_text": "Promo Rilis Resmi: Listing Kost Gratis untuk Pemilik Kost di Pekanbaru!",
        "banner_link": "#pemilik",
        "banner_type": "promo",
        "hero_image_url": "",
        "logo_url": "",
        "footer_logo_url": "",
        "app_icon_url": "",
        "favicon_url": "",
        "og_image_url": "",
        "popup_active": False,
        "popup_title": "",
        "popup_content": "",
        "popup_image_url": "",
        "popup_button_label": "",
        "popup_button_url": "",
        "github_url": "https://github.com/WalZetass-kar/CariKostKita",
        "brand_color": "#6D0808",
        # Default Collections
        "nav_links": [
            {"id": "nav-1", "label": "Beranda", "href": "#beranda", "order": 1, "is_active": True},
            {"id": "nav-2", "label": "Fitur", "href": "#fitur", "order": 2, "is_active": True},
            {"id": "nav-3", "label": "Cara Install", "href": "#install", "order": 3, "is_active": True},
            {"id": "nav-4", "label": "Untuk Pemilik Kost", "href": "#pemilik", "order": 4, "is_active": True},
            {"id": "nav-5", "label": "FAQ", "href": "#faq", "order": 5, "is_active": True},
        ],
        "trust_items": [
            {"id": "trust-1", "icon": "shield", "title": "Berkas resmi & terverifikasi", "desc": "Dirilis dari repositori resmi proyek tanpa adware atau pihak ketiga.", "order": 1, "is_active": True},
            {"id": "trust-2", "icon": "bolt", "title": "Ringan & hemat kuota", "desc": "Ukuran berkas sangat ringkas agar cepat diunduh tanpa membebani memori ponsel.", "order": 2, "is_active": True},
            {"id": "trust-3", "icon": "lock", "title": "Izin yang masuk akal", "desc": "Hanya izin lokasi untuk peta navigasi kost dan galeri foto bagi pemilik kost.", "order": 3, "is_active": True},
        ],
        "feature_items": [
            {"id": "feat-1", "icon": "search", "title": "Pencarian Mudah", "desc": "Temukan kost sesuai lokasi kampus, rentang harga, dan fasilitas yang kamu butuhkan.", "order": 1, "is_active": True},
            {"id": "feat-2", "icon": "file-lines", "title": "Informasi Lengkap", "desc": "Lihat detail kamar, foto asli terverifikasi, fasilitas lengkap, serta kontak langsung pemilik tanpa perantara.", "order": 2, "is_active": True},
            {"id": "feat-3", "icon": "location-dot", "title": "Lokasi Strategis", "desc": "Pilihan kost terverifikasi di area strategis yang dekat dengan kampus dan pusat aktivitas.", "order": 3, "is_active": True},
            {"id": "feat-4", "icon": "sliders", "title": "Tampilan Sederhana", "desc": "Desain antarmuka bersih, ringan, dan sangat mudah digunakan oleh siapa saja.", "order": 4, "is_active": True},
        ],
        "install_steps": [
            {"id": "step-1", "step_number": "1", "title": "Download APK", "desc": "Klik tombol unduh untuk mendapatkan berkas aplikasi resmi.", "order": 1, "is_active": True},
            {"id": "step-2", "step_number": "2", "title": "Konfirmasi Dialog", "desc": "Pilih \"Tetap Download\" jika muncul peringatan browser.", "order": 2, "is_active": True},
            {"id": "step-3", "step_number": "3", "title": "Izinkan Sumber", "desc": "Buka berkas unduhan dan aktifkan izin instalasi dari sumber ini.", "order": 3, "is_active": True},
            {"id": "step-4", "step_number": "4", "title": "Selesai!", "desc": "Buka aplikasi dan mulai mencari kost idamanmu.", "order": 4, "is_active": True},
        ],
        "owner_steps": [
            {"id": "ostep-1", "title": "Unduh dan pasang aplikasi CariKostKita.", "order": 1, "is_active": True},
            {"id": "ostep-2", "title": "Buka Profil, lalu pilih \"Daftar sebagai Pemilik Kost\".", "order": 2, "is_active": True},
            {"id": "ostep-3", "title": "Isi identitas, alamat kost, fasilitas, dan foto kamar dengan lengkap.", "order": 3, "is_active": True},
            {"id": "ostep-4", "title": "Tim verifikasi meninjau pengajuan Anda dalam kurun waktu 1x24 jam.", "order": 4, "is_active": True},
            {"id": "ostep-5", "title": "Setelah disetujui, listing kost Anda langsung tayang dan dashboard pemilik dapat digunakan.", "order": 5, "is_active": True},
        ],
        "faq_items": [
            {"id": "faq-1", "question": "Mengapa aplikasi belum ada di Google Play Store?", "answer": "Aplikasi dirilis resmi lewat GitHub, sehingga kamu bisa mengunduh berkas APK langsung dan terverifikasi tanpa menunggu proses peninjauan Play Store.", "order": 1, "is_active": True},
            {"id": "faq-2", "question": "Apakah aman menginstal file APK ini?", "answer": "Sangat aman. Berkas APK dikompilasi langsung dari repositori resmi proyek tanpa injeksi kode pihak ketiga. Android akan menampilkan dialog standar yang aman untuk disetujui.", "order": 2, "is_active": True},
            {"id": "faq-3", "question": "Versi Android apa yang didukung?", "answer": "Mendukung Android 8.0+ hingga versi Android yang lebih baru dengan ukuran hemat kuota.", "order": 3, "is_active": True},
            {"id": "faq-4", "question": "Apakah mencari kost dikenakan biaya?", "answer": "Tidak. Layanan pencarian kost 100% gratis untuk para pencari kost tanpa biaya langganan, biaya admin, maupun komisi perantara.", "order": 4, "is_active": True},
            {"id": "faq-5", "question": "Bagaimana jika data kost tidak sesuai?", "answer": "Gunakan fitur lapor di aplikasi atau hubungi kami langsung via WhatsApp atau email bantuan. Tim verifikasi kami akan segera menindaklanjuti.", "order": 5, "is_active": True},
            {"id": "faq-6", "question": "Apakah pemilik kost bisa langsung mengunggah?", "answer": "Bisa! Setiap pengajuan kost akan ditinjau oleh tim kurasi kami dalam 1x24 jam untuk mencegah penipuan dan memastikan listing valid.", "order": 6, "is_active": True},
        ],
        # Section texts
        "hero_headline": "Temukan Tempat Tinggal yang Terasa Seperti Rumah.",
        "hero_subheadline": "Jelajahi berbagai pilihan kost di Pekanbaru dengan informasi lengkap, lokasi jelas, dan kemudahan menemukan tempat tinggal yang tepat.",
        "hero_cta_primary_label": "Download Aplikasi APK",
        "hero_cta_secondary_label": "Jelajahi Kost",
        "hero_cta_secondary_link": "#akomodasi",
        "hero_ad_free_text": "Bebas Iklan",
        "hero_trust_badge_1": "Mudah Digunakan",
        "hero_trust_badge_2": "Data Terpercaya",
        "hero_trust_badge_3": "Update Rutin",
        "owner_title": "Anda punya kost di Pekanbaru?",
        "owner_intro": "Daftarkan kost Anda di CariKostKita agar lebih mudah ditemukan calon penyewa mahasiswa dan pekerja tanpa komisi perantara.",
        "owner_wa_label": "Daftar via WhatsApp",
        "about_title": "Dibangun untuk Kebutuhan Pencari Kost",
        "about_story": "CariKostKita adalah aplikasi yang dikembangkan untuk membantu masyarakat, terutama anak rantau dan mahasiswa, dalam mencari kost dengan lebih mudah, cepat, dan terpercaya.",
        "feedback_active": True,
        "feedback_title": "Bantu kami menyempurnakan CariKostKita",
        "feedback_desc": "Menemukan bug atau punya usulan fitur untuk CariKostKita? Sampaikan masukan Anda langsung ke admin WhatsApp kami.",
        "feedback_button_label": "Kirim Masukan via WhatsApp",
        "final_cta_eyebrow": "JANGAN TUNGGU LAGI!",
        "final_cta_title": "Yuk, Temukan Kost Terbaikmu Sekarang!",
        "final_cta_desc": "Download CariKostKita sekarang dan mulai pencarian kost impianmu.",
        "final_cta_button_label": "Download APK Sekarang",
        "footer_tagline": "Kost terbaik, untuk masa depanmu.",
        "footer_copyright": "© 2026 CariKostKita. All rights reserved.",
        "security_modal_active": True,
        "security_modal_title": "Panduan Dialog Download Android",
        "security_modal_desc": "Saat mengunduh berkas APK di luar Google Play Store, peramban (Chrome) akan menampilkan pesan standar keamanan:",
        "security_modal_note": "Berkas APK CariKostKita 100% aman dan diverifikasi langsung dari repositori resmi proyek.",
        "legal_privacy": "Kebijakan Privasi CariKostKita: Kami menghargai privasi Anda dan hanya menggunakan data untuk keperluan operasional layanan pencarian kost.",
        "legal_terms": "Syarat & Ketentuan CariKostKita: Layanan ini disediakan secara gratis untuk mempermudah pencarian kost di Pekanbaru.",
    }



def _read_platform_settings_document(client: Any) -> dict[str, Any] | None:
    """Read the durable CMS document.

    Returns ``None`` when the store cannot be reached at all, and a (possibly
    empty) dictionary when the store answered. An empty document is a healthy
    but unused CMS and must not be confused with an unreachable store.

    ``get_platform_settings`` is the only supported read path. The former
    ``users.bio`` fallback is gone on purpose: it overwrote the ``bio`` column
    of *every* ``developer`` row and it could never carry a durable revision,
    so it silently destroyed other administrators' profile data.
    """
    if client is None or not hasattr(client, "rpc"):
        return None
    try:
        rpc_res = client.rpc("get_platform_settings").execute()
    except Exception as exc:
        logger.warning("RPC get_platform_settings failed: %s", exc)
        return None
    data = getattr(rpc_res, "data", None)
    if isinstance(data, list):
        data = data[0] if data else None
    if data is None:
        return {}
    if isinstance(data, dict):
        return data
    return {}


def _ensure_durable_revision(client: Any) -> int | None:
    """Ask the store to backfill a sequence-minted revision when it is missing.

    Documents written before the revision stamp existed carry no `_revision`,
    which silently disabled the landing page's revision guard. The repair is
    a no-op when the document already has a revision.
    """
    if client is None or not hasattr(client, "rpc"):
        return None
    try:
        rpc_res = client.rpc("ensure_platform_settings_revision").execute()
    except Exception as exc:
        logger.info("Platform settings revision repair is not available: %s", exc)
        return None
    data = getattr(rpc_res, "data", None)
    if isinstance(data, dict) and isinstance(data.get("revision"), int):
        return int(data["revision"])
    return None


def load_settings_from_database(context: AuthenticatedContext | None = None) -> dict[str, Any]:
    """Load the platform settings from the durable Supabase store."""
    global _in_memory_settings, _settings_source
    defaults = _get_base_defaults()

    client = None
    if context is not None:
        client = context.database
    else:
        try:
            from supabase import create_client
            cfg = get_settings()
            if (
                cfg.supabase_db_url
                and cfg.supabase_db_key
                and not cfg.supabase_db_url.endswith(".test")
            ):
                client = create_client(cfg.supabase_db_url, cfg.supabase_db_key)
        except Exception as exc:
            logger.debug("Failed creating anon client for system settings: %s", exc)

    document = _read_platform_settings_document(client)
    if document is not None:
        # The database is the revision authority: a cold instance adopts the
        # stored revision so it converges instead of re-minting revision 1 over
        # newer content. Local memory wins only when the stored document
        # carries no revision.
        prev_revision = int(_in_memory_settings.get("_revision") or 0)
        prev_updated_at = _in_memory_settings.get("_updated_at") or ""
        _in_memory_settings = {**defaults, **document}
        loaded_revision = int(_in_memory_settings.get("_revision") or 0)
        if loaded_revision > 0:
            _in_memory_settings["_revision"] = max(prev_revision, loaded_revision)
            if not _in_memory_settings.get("_updated_at"):
                _in_memory_settings["_updated_at"] = prev_updated_at
        elif prev_revision:
            _in_memory_settings["_revision"] = prev_revision
            _in_memory_settings["_updated_at"] = prev_updated_at
        _settings_source = "database"
        return {**defaults, **_in_memory_settings}

    # The durable store is unreachable. Keep serving whatever this instance
    # already knows, but flag the source so callers can tell the difference
    # between "CMS is empty" and "CMS is not connected".
    _settings_source = "memory" if _in_memory_settings else "unavailable"
    return {**defaults, **_in_memory_settings}


def get_current_settings(context: AuthenticatedContext | None = None) -> dict[str, Any]:
    """Ambil pengaturan platform dari store durable.

    Cache per-instance TIDAK boleh dipakai di sini. Vercel menjalankan
    banyak instance; instance yang sudah warm dapat menyajikan isi lama
    selama berjam-jam walau instance lain sudah menyimpan nilai baru.
    Pembacaan selalu querying baris durable; isi dalam memori hanya
    dipakai sebagai cadangan saat store sedang tidak terjangkau.
    """
    return load_settings_from_database(context)


def get_public_settings_payload() -> dict[str, Any]:
    """Get dynamic public settings overrides.

    Durable store is the single source of truth, so the value is read
    fresh on every call. The in-memory copy is only a fallback when the
    store is unreachable, which keeps the landing page rendering instead
    of silently switching to built-in defaults.
    """
    global _in_memory_settings
    return load_settings_from_database(None)


def get_latest_release_payload() -> dict[str, Any]:
    """Get dynamic latest release overrides."""
    global _in_memory_settings
    return load_settings_from_database(None)


def _format_settings_response(settings: dict[str, Any]) -> dict[str, Any]:
    """Helper to return consistent camelCase and snake_case properties for all clients."""
    res = {k: v for k, v in dict(settings).items() if not k.startswith("_")}
    # Realtime revision metadata: never part of the editable content, always
    # present so subscribers can dedupe/out-of-order-guard events.
    res["revision"] = int(settings.get("_revision") or 0)
    res["updated_at"] = settings.get("_updated_at") or ""
    # Where the served content came from, so a client can tell "the CMS is
    # empty" apart from "the CMS store is not connected".
    res["settings_source"] = _settings_source
    alias_map = [
        ("appName", "app_name"),
        ("whatsapp", "contact_whatsapp"),
        ("apkUrl", "apk_url"),
        ("versionName", "version_name"),
        ("releaseNotes", "release_notes"),
        ("supportEmail", "support_email"),
        ("contactPhone", "contact_phone"),
        ("address", "office_address"),
        ("siteTitle", "site_title"),
        ("siteDescription", "site_description"),
        ("metaKeywords", "meta_keywords"),
        ("targetCity", "target_city"),
        ("apkSize", "apk_size"),
        ("minAndroid", "min_android"),
        ("heroBadge1", "hero_badge_1"),
        ("heroBadge2", "hero_badge_2"),
        ("bannerActive", "banner_active"),
        ("bannerText", "banner_text"),
        ("bannerLink", "banner_link"),
        ("bannerType", "banner_type"),
        ("heroImageUrl", "hero_image_url"),
        ("logoUrl", "logo_url"),
        ("footerLogoUrl", "footer_logo_url"),
        ("appIconUrl", "app_icon_url"),
        ("faviconUrl", "favicon_url"),
        ("ogImageUrl", "og_image_url"),
        ("popupActive", "popup_active"),
        ("popupTitle", "popup_title"),
        ("popupContent", "popup_content"),
        ("popupImageUrl", "popup_image_url"),
        ("popupButtonLabel", "popup_button_label"),
        ("popupButtonUrl", "popup_button_url"),
        ("githubUrl", "github_url"),
        ("brandColor", "brand_color"),
        ("navLinks", "nav_links"),
        ("trustItems", "trust_items"),
        ("featureItems", "feature_items"),
        ("installSteps", "install_steps"),
        ("ownerSteps", "owner_steps"),
        ("faqItems", "faq_items"),
        ("heroHeadline", "hero_headline"),
        ("heroSubheadline", "hero_subheadline"),
        ("heroCtaPrimaryLabel", "hero_cta_primary_label"),
        ("heroCtaSecondaryLabel", "hero_cta_secondary_label"),
        ("heroCtaSecondaryLink", "hero_cta_secondary_link"),
        ("heroAdFreeText", "hero_ad_free_text"),
        ("heroTrustBadge1", "hero_trust_badge_1"),
        ("heroTrustBadge2", "hero_trust_badge_2"),
        ("heroTrustBadge3", "hero_trust_badge_3"),
        ("ownerTitle", "owner_title"),
        ("ownerIntro", "owner_intro"),
        ("ownerWaLabel", "owner_wa_label"),
        ("aboutTitle", "about_title"),
        ("aboutStory", "about_story"),
        ("feedbackActive", "feedback_active"),
        ("feedbackTitle", "feedback_title"),
        ("feedbackDesc", "feedback_desc"),
        ("feedbackButtonLabel", "feedback_button_label"),
        ("finalCtaEyebrow", "final_cta_eyebrow"),
        ("finalCtaTitle", "final_cta_title"),
        ("finalCtaDesc", "final_cta_desc"),
        ("finalCtaButtonLabel", "final_cta_button_label"),
        ("footerTagline", "footer_tagline"),
        ("footerCopyright", "footer_copyright"),
        ("securityModalActive", "security_modal_active"),
        ("securityModalTitle", "security_modal_title"),
        ("securityModalDesc", "security_modal_desc"),
        ("securityModalNote", "security_modal_note"),
        ("legalPrivacy", "legal_privacy"),
        ("legalTerms", "legal_terms"),
    ]
    for camel, snake in alias_map:
        val = res.get(snake) if snake in res else res.get(camel)
        res[camel] = val
        res[snake] = val
    res["bannerActive"] = bool(res.get("banner_active"))
    res["banner_active"] = bool(res.get("banner_active"))
    res["popupActive"] = bool(res.get("popup_active"))
    res["popup_active"] = bool(res.get("popup_active"))
    res["securityModalActive"] = bool(res.get("security_modal_active", True))
    res["security_modal_active"] = bool(res.get("security_modal_active", True))
    res["feedbackActive"] = bool(res.get("feedback_active", True))
    res["feedback_active"] = bool(res.get("feedback_active", True))
    return res


@public_settings_router.get("")
def read_full_public_settings(response: Response) -> dict[str, Any]:
    """Public platform configuration consumed dynamically by the landing page."""
    settings = get_current_settings(None)
    for key, value in _NO_STORE_HEADERS.items():
        response.headers[key] = value
    response.headers["ETag"] = f'W/"landing-settings-{int(settings.get("_revision") or 0)}"'
    return {
        "success": True,
        "data": _format_settings_response(settings),
    }


@public_settings_router.get("/version")
def read_public_settings_version(response: Response) -> dict[str, Any]:
    """Lightweight revision pointer for realtime fallback version checks.

    Clients with a live Supabase Realtime subscription never need to call this;
    it exists only so disconnected clients can detect a change with a tiny
    payload instead of refetching the full settings document.
    """
    settings = get_current_settings(None)
    for key, value in _NO_STORE_HEADERS.items():
        response.headers[key] = value
    return {"success": True, "data": get_settings_revision()}


@public_settings_router.get("/realtime")
def read_public_realtime_config(response: Response) -> dict[str, Any]:
    """Public Realtime wiring info (no secrets).

    Returns the channel/event names landing clients must subscribe to, the
    current revision, and - when it can be proven to be browser-safe - the
    ``anon`` Supabase credentials. Publishing the ``anon`` key here means the
    landing page and the admin dashboard do not depend on build-time
    ``NEXT_PUBLIC_SUPABASE_*`` variables being present, which is the single
    reason the realtime push path was previously dormant.

    A service-role key can never be returned: the role claim must be exactly
    ``anon``.
    """
    for key, value in _NO_STORE_HEADERS.items():
        response.headers[key] = value
    return {
        "success": True,
        "data": {
            **get_settings_revision(),
            "channel": REALTIME_CHANNEL,
            "event": REALTIME_EVENT,
            "tables": ["platform_settings", "advertisements", "application_releases"],
            **public_realtime_credentials(),
        },
    }


@public_settings_router.get("/ads")
def read_public_ads(response: Response) -> dict[str, Any]:
    """Public advertisements / banners for website promotion."""
    for key, value in _NO_STORE_HEADERS.items():
        response.headers[key] = value
    try:
        from supabase import create_client
        cfg = get_settings()
        if cfg.supabase_db_url and cfg.supabase_db_key and not cfg.supabase_db_url.endswith(".test"):
            client = create_client(cfg.supabase_db_url, cfg.supabase_db_key)
            res = (
                client.table("advertisements")
                .select("id,title,description,image_url,target_url,ad_type,position,platform,start_date,end_date")
                .eq("is_active", True)
                .limit(5)
                .execute()
            )
            if res.data:
                return {"success": True, "data": res.data}
    except Exception as exc:
        logger.debug("Public ads fetch from Supabase failed: %s", exc)
    return {"success": True, "data": []}


@router.get("")
def read_system_settings(
    context: AuthenticatedContext = Depends(get_admin_context),
) -> dict[str, Any]:
    """Read platform configuration and release details.

    The durable store is re-read on every call so the dashboard always shows
    the database-confirmed state. When the store cannot be reached the request
    fails loudly instead of returning built-in defaults that would look like
    an empty CMS.
    """
    settings = load_settings_from_database(context)
    if _settings_source != "database":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": (
                    "Platform settings store is not reachable. Apply "
                    "supabase_landing_settings_persistence.sql to the database project."
                ),
                "code": "SETTINGS_STORE_UNAVAILABLE",
            },
        )
    if int(settings.get("_revision") or 0) <= 0:
        # A document stored before the revision stamp existed: backfill one so
        # the landing page's revision guard works again.
        if _ensure_durable_revision(context.database):
            settings = load_settings_from_database(context)
    return {
        "data": _format_settings_response(settings),
    }


@router.patch("")
def update_system_settings(
    update: PlatformSettingsUpdate,
    context: AuthenticatedContext = Depends(get_admin_management_context),
    response: Response = None,  # noqa: B008 - FastAPI injects the response
) -> dict[str, Any]:
    """Update platform configuration and latest release (Super Admin only)."""
    global _in_memory_settings, _settings_source
    current = get_current_settings(context)

    # Dump update dict excluding None
    raw_data = update.model_dump(exclude_none=True)
    if update.model_extra:
        raw_data.update(update.model_extra)

    new_settings = dict(current)

    field_mappings = [
        ("app_name", ["app_name", "appName"]),
        ("tagline", ["tagline"]),
        ("contact_whatsapp", ["contact_whatsapp", "whatsapp"]),
        ("apk_url", ["apk_url", "apkUrl"]),
        ("version_name", ["version_name", "versionName"]),
        ("version_code", ["version_code"]),
        ("release_notes", ["release_notes", "releaseNotes"]),
        ("support_email", ["support_email", "supportEmail"]),
        ("contact_phone", ["contact_phone", "contactPhone"]),
        ("office_address", ["office_address", "address"]),
        ("instagram", ["instagram"]),
        ("facebook", ["facebook"]),
        ("tiktok", ["tiktok"]),
        ("youtube", ["youtube"]),
        ("linkedin", ["linkedin"]),
        ("site_title", ["site_title", "siteTitle"]),
        ("site_description", ["site_description", "siteDescription"]),
        ("meta_keywords", ["meta_keywords", "metaKeywords"]),
        ("target_city", ["target_city", "targetCity"]),
        ("apk_size", ["apk_size", "apkSize"]),
        ("min_android", ["min_android", "minAndroid"]),
        ("hero_badge_1", ["hero_badge_1", "heroBadge1"]),
        ("hero_badge_2", ["hero_badge_2", "heroBadge2"]),
        ("banner_active", ["banner_active", "bannerActive"]),
        ("banner_text", ["banner_text", "bannerText"]),
        ("banner_link", ["banner_link", "bannerLink"]),
        ("banner_type", ["banner_type", "bannerType"]),
        ("hero_image_url", ["hero_image_url", "heroImageUrl"]),
        ("logo_url", ["logo_url", "logoUrl"]),
        ("footer_logo_url", ["footer_logo_url", "footerLogoUrl"]),
        ("app_icon_url", ["app_icon_url", "appIconUrl"]),
        ("favicon_url", ["favicon_url", "faviconUrl"]),
        ("og_image_url", ["og_image_url", "ogImageUrl"]),
        ("popup_active", ["popup_active", "popupActive"]),
        ("popup_title", ["popup_title", "popupTitle"]),
        ("popup_content", ["popup_content", "popupContent"]),
        ("popup_image_url", ["popup_image_url", "popupImageUrl"]),
        ("popup_button_label", ["popup_button_label", "popupButtonLabel"]),
        ("popup_button_url", ["popup_button_url", "popupButtonUrl"]),
        ("github_url", ["github_url", "githubUrl"]),
        ("brand_color", ["brand_color", "brandColor"]),
        ("nav_links", ["nav_links", "navLinks"]),
        ("trust_items", ["trust_items", "trustItems"]),
        ("feature_items", ["feature_items", "featureItems"]),
        ("install_steps", ["install_steps", "installSteps"]),
        ("owner_steps", ["owner_steps", "ownerSteps"]),
        ("faq_items", ["faq_items", "faqItems"]),
        ("hero_headline", ["hero_headline", "heroHeadline"]),
        ("hero_subheadline", ["hero_subheadline", "heroSubheadline"]),
        ("hero_cta_primary_label", ["hero_cta_primary_label", "heroCtaPrimaryLabel"]),
        ("hero_cta_secondary_label", ["hero_cta_secondary_label", "heroCtaSecondaryLabel"]),
        ("hero_cta_secondary_link", ["hero_cta_secondary_link", "heroCtaSecondaryLink"]),
        ("hero_ad_free_text", ["hero_ad_free_text", "heroAdFreeText"]),
        ("hero_trust_badge_1", ["hero_trust_badge_1", "heroTrustBadge1"]),
        ("hero_trust_badge_2", ["hero_trust_badge_2", "heroTrustBadge2"]),
        ("hero_trust_badge_3", ["hero_trust_badge_3", "heroTrustBadge3"]),
        ("owner_title", ["owner_title", "ownerTitle"]),
        ("owner_intro", ["owner_intro", "ownerIntro"]),
        ("owner_wa_label", ["owner_wa_label", "ownerWaLabel"]),
        ("about_title", ["about_title", "aboutTitle"]),
        ("about_story", ["about_story", "aboutStory"]),
        ("feedback_active", ["feedback_active", "feedbackActive"]),
        ("feedback_title", ["feedback_title", "feedbackTitle"]),
        ("feedback_desc", ["feedback_desc", "feedbackDesc"]),
        ("feedback_button_label", ["feedback_button_label", "feedbackButtonLabel"]),
        ("final_cta_eyebrow", ["final_cta_eyebrow", "finalCtaEyebrow"]),
        ("final_cta_title", ["final_cta_title", "finalCtaTitle"]),
        ("final_cta_desc", ["final_cta_desc", "finalCtaDesc"]),
        ("final_cta_button_label", ["final_cta_button_label", "finalCtaButtonLabel"]),
        ("footer_tagline", ["footer_tagline", "footerTagline"]),
        ("footer_copyright", ["footer_copyright", "footerCopyright"]),
        ("security_modal_active", ["security_modal_active", "securityModalActive"]),
        ("security_modal_title", ["security_modal_title", "securityModalTitle"]),
        ("security_modal_desc", ["security_modal_desc", "securityModalDesc"]),
        ("security_modal_note", ["security_modal_note", "securityModalNote"]),
        ("legal_privacy", ["legal_privacy", "legalPrivacy"]),
        ("legal_terms", ["legal_terms", "legalTerms"]),
    ]

    for primary_key, source_keys in field_mappings:
        for k in source_keys:
            if k in raw_data:
                new_settings[primary_key] = raw_data[k]
                break

    # Warna brand dipakai sebagai latar tombol (teks putih) sekaligus warna
    # teks aksen. Validasi kontrasnya di server supaya warna yang tidak
    # aman tidak bisa disimpan lewat request di luar Dashboard Admin.
    for brand_key in ("brand_color", "brandColor"):
        if brand_key not in raw_data:
            continue
        brand_check = validate_brand_color(raw_data[brand_key])
        if not brand_check["ok"]:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail={
                    "detail": brand_check["message"],
                    "code": brand_check["code"],
                },
            )
        new_settings["brand_color"] = brand_check["hex"]
        break

    # Pass through any additional custom fields
    for k, v in raw_data.items():
        if k not in new_settings:
            new_settings[k] = v

    # Persist via the durable RPC BEFORE this instance advertises the new
    # content. There is deliberately no `users.bio` fallback any more: it
    # overwrote the bio column of every `developer` row and could never carry
    # a durable revision, so it silently destroyed other administrators'
    # profile data and lost the edit on the next cold start.
    # Internal `_revision`/`_updated_at` keys are stripped from the payload:
    # only the database may mint revisions (global sequence), never clients.
    persist_payload = {k: v for k, v in new_settings.items() if not k.startswith("_")}
    payload_bytes, embedded_data_keys = _measure_settings_payload(persist_payload)
    if payload_bytes > MAX_SETTINGS_PAYLOAD_BYTES:
        logger.warning(
            "Rejected oversized platform settings payload: %s bytes; embedded=%s",
            payload_bytes,
            embedded_data_keys,
        )
        raise _settings_payload_too_large_error(payload_bytes, embedded_data_keys)

    rpc_revision: int | None = None
    rpc_updated_at: str | None = None
    try:
        rpc_res = context.database.rpc(
            "set_platform_settings", {"p_settings": persist_payload}
        ).execute()
        rpc_data = getattr(rpc_res, "data", None)
        if isinstance(rpc_data, dict):
            if isinstance(rpc_data.get("revision"), int):
                rpc_revision = rpc_data["revision"]
            if isinstance(rpc_data.get("updated_at"), str):
                rpc_updated_at = rpc_data["updated_at"]
    except Exception as exc:
        logger.warning("Could not persist platform settings via RPC: %s", exc)
        # The edit is NOT durable. Refuse it instead of reporting a success
        # that would vanish on the next cold start. Classify the failure so a
        # 500 KB payload is not reported as a missing migration again.
        error_code = str(getattr(exc, "code", "") or "")
        error_text = f"{error_code} {exc}".lower()
        if error_code == "22023" or "payload too large" in error_text:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail={
                    "detail": (
                        "Pengaturan ditolak karena melebihi batas penyimpanan. "
                        "Hapus gambar/berkas Base64 dan unggah ulang melalui tombol "
                        "Upload agar hanya URL yang disimpan."
                    ),
                    "code": "SETTINGS_PAYLOAD_TOO_LARGE",
                },
            ) from exc
        if (
            error_code == "42501"
            or "admin role required" in error_text
            or "authentication required" in error_text
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "detail": (
                        "Akun ini tidak memiliki izin untuk menyimpan pengaturan. "
                        "Gunakan akun Administrator yang aktif."
                    ),
                    "code": "SETTINGS_WRITE_FORBIDDEN",
                },
            ) from exc

        migration_detail = (
            "Platform settings could not be stored durably, so the change was "
            f"not saved. Apply {_SETTINGS_MIGRATION_FILE} and retry."
        )
        if (
            error_code == "PGRST202"
            or "could not find the function" in error_text
            or "schema cache" in error_text
        ):
            detail = migration_detail
        else:
            detail = (
                "Penyimpanan pengaturan sedang tidak tersedia, sehingga perubahan "
                "tidak disimpan. Coba lagi beberapa saat lagi."
            )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "detail": detail,
                "code": "SETTINGS_PERSISTENCE_UNAVAILABLE",
            },
        ) from exc

    # Adopt the authoritative revision. If the deployed RPC did not report one,
    # read it back from the stored document so the revision stays global and
    # monotonic instead of falling back to a per-instance counter.
    if rpc_revision is None:
        stored = _read_platform_settings_document(context.database)
        if stored is not None:
            try:
                rpc_revision = int(stored.get("_revision") or 0)
            except (TypeError, ValueError):
                rpc_revision = None
            if isinstance(stored.get("_updated_at"), str):
                rpc_updated_at = stored["_updated_at"]

    # The change is durable now: this instance may serve it.
    _in_memory_settings = new_settings
    _settings_source = "database"

    # The set of keys whose effective value actually changed; drives the
    # realtime `changed_keys` hint so subscribers can update selectively.
    changed_keys: list[str] = []
    for primary_key in dict.fromkeys(k for k, _ in field_mappings):
        if new_settings.get(primary_key) != current.get(primary_key):
            changed_keys.append(primary_key)
    for k, v in raw_data.items():
        if k not in ("revision", "updated_at") and new_settings.get(k) != current.get(k):
            if k not in changed_keys:
                changed_keys.append(k)

    revision_meta = _bump_settings_revision(
        changed_keys, base_revision=rpc_revision, base_updated_at=rpc_updated_at
    )
    realtime_event = build_settings_updated_event(changed_keys)

    if response is not None:
        for key, value in _NO_STORE_HEADERS.items():
            response.headers[key] = value

    formatted = _format_settings_response(new_settings)
    return {
        "success": True,
        "data": formatted,
        "revision": revision_meta["revision"],
        "updated_at": revision_meta["updated_at"],
        "changed_keys": revision_meta["changed_keys"],
        "persistence": {
            "rpc": True,
            "durable": True,
            "revision_durable": revision_meta["revision_durable"],
            "source": _settings_source,
        },
        "realtime": realtime_event,
    }

