"""Two-session end-to-end simulation: admin saves -> landing observes.

Simulates the browser-level contract without a browser:
- Session A (admin) performs PATCH saves across every manageable content
  category, exactly as Dashboard Admin does.
- Session B (landing) holds an `applied_revision` cursor like the Landing
  Page's appliedRevisionRef and re-fetches public state on each invalidation
  event. A change counts as synced ONLY if it is visible on session B with
  no manual reload semantics (plain GET of the public contract).

Also covers: INSERT/UPDATE/DELETE, active toggling, reorder, media swap,
popup disable (must hide), out-of-order/duplicate event delivery, and the
non-admin read path (no auth required for public endpoints).
"""

from fastapi.testclient import TestClient

from main import app
from app import admin_settings
from app.admin_auth import get_admin_context, get_admin_management_context
from app.auth import AuthenticatedContext
from support import FakeSettingsStoreDatabase


def _setup():
    ctx = AuthenticatedContext(
        access_token="test-token",
        user={"id": "mock-admin", "email": "admin@carikostkita.id"},
        # The durable store is deployed in this simulation: the revision is
        # minted by the database sequence, exactly like production.
        database=FakeSettingsStoreDatabase(start_revision=0),
    )
    app.dependency_overrides[get_admin_context] = lambda: ctx
    app.dependency_overrides[get_admin_management_context] = lambda: ctx
    admin_settings._in_memory_settings.clear()
    return TestClient(app)


def _teardown():
    admin_settings._in_memory_settings.clear()
    app.dependency_overrides.clear()


class LandingSession:
    """Mirrors the Landing Page runtime: revision cursor + gated refetch."""

    def __init__(self, client):
        self.client = client
        self.applied_revision = 0
        self.state = {}
        self.refetches = 0

    def on_invalidation(self, revision):
        # Same guard as page.tsx: ignore stale/duplicate deliveries.
        if revision and revision <= self.applied_revision:
            return False
        res = self.client.get("/api/v1/public/settings")
        assert res.status_code == 200
        data = res.json()["data"]
        incoming = int(data.get("revision") or 0)
        if incoming and incoming <= self.applied_revision:
            return False
        self.state = data
        if incoming:
            self.applied_revision = incoming
        self.refetches += 1
        return True


def test_two_session_sync_across_all_categories():
    client = _setup()
    try:
        landing = LandingSession(client)
        # Initial page open.
        assert landing.on_invalidation(0) is True

        scenarios = [
            # (label, patch_body, landing_assertion)
            ("brand text", {"appName": "KostKita Pro", "tagline": "Slogan baru"},
             lambda s: (s["appName"], s["tagline"]) == ("KostKita Pro", "Slogan baru")),
            ("navbar+footer logo", {"logoUrl": "https://cdn.example.com/logo-v2.png",
                                    "footerLogoUrl": "https://cdn.example.com/footer-v2.png"},
             lambda s: s["logoUrl"] == "https://cdn.example.com/logo-v2.png"
                       and s["footerLogoUrl"] == "https://cdn.example.com/footer-v2.png"),
            ("favicon", {"faviconUrl": "https://cdn.example.com/fav-v2.ico"},
             lambda s: s["faviconUrl"] == "https://cdn.example.com/fav-v2.ico"),
            ("banner enable", {"bannerActive": True, "bannerText": "Promo Beta!", "bannerLink": "#pemilik"},
             lambda s: s["bannerActive"] is True and s["bannerText"] == "Promo Beta!"),
            ("popup enable", {"popupActive": True, "popupTitle": "Halo!", "popupContent": "Isi promo",
                              "popupButtonLabel": "Lihat", "popupButtonUrl": "#fitur"},
             lambda s: s["popupActive"] is True and s["popupTitle"] == "Halo!"),
            ("popup disable hides instantly", {"popupActive": False},
             lambda s: s["popupActive"] is False),
            ("contacts", {"whatsapp": "6289900011122", "supportEmail": "halo@contoh.id",
                          "contactPhone": "0761-000-0000", "address": "Jl. Baru No. 9"},
             lambda s: (s["whatsapp"], s["supportEmail"]) == ("6289900011122", "halo@contoh.id")),
            ("socials + CTA + URL", {"instagram": "https://instagram.com/baru",
                                     "heroCtaPrimaryLabel": "Unduh Sekarang",
                                     "heroCtaSecondaryLink": "#tentang"},
             lambda s: s["instagram"] == "https://instagram.com/baru"
                       and s["heroCtaPrimaryLabel"] == "Unduh Sekarang"),
            ("nav reorder+toggle", {"navLinks": [
                {"id": "nav-2", "label": "Fitur", "href": "#fitur", "order": 1, "is_active": False},
                {"id": "nav-1", "label": "Beranda", "href": "#beranda", "order": 2, "is_active": True}]},
             lambda s: [n["id"] for n in s["navLinks"]] == ["nav-2", "nav-1"]
                       and s["navLinks"][0]["is_active"] is False),
            ("faq INSERT", {"faqItems": [
                {"id": "faq-9", "question": "Baru?", "answer": "Ya.", "order": 1, "is_active": True}]},
             lambda s: any(f["id"] == "faq-9" for f in s["faqItems"])),
            ("faq DELETE (empty list syncs)", {"faqItems": []},
             lambda s: s["faqItems"] == []),
            ("brand color + version info", {"brandColor": "#123456", "versionName": "v9.9.9",
                                            "apkUrl": "https://r.example.com/app.apk"},
             lambda s: s["brandColor"] == "#123456" and s["versionName"] == "v9.9.9"),
            ("section visibility off", {"feedbackActive": False, "securityModalActive": False},
             lambda s: s["feedbackActive"] is False and s["securityModalActive"] is False),
            ("seo metadata", {"siteTitle": "Judul Baru", "siteDescription": "Deskripsi baru",
                              "metaKeywords": "a, b, c"},
             lambda s: s["siteTitle"] == "Judul Baru" and s["metaKeywords"] == "a, b, c"),
            ("clear media restores default", {"logoUrl": "", "heroImageUrl": ""},
             lambda s: s["logoUrl"] == "" and s["heroImageUrl"] == ""),
        ]

        for label, body, check in scenarios:
            res = client.patch("/api/v1/admin/settings", json=body)
            assert res.status_code == 200, label
            payload = res.json()
            assert payload["success"] is True, label
            revision = payload["revision"]
            assert revision == landing.applied_revision + 1, label
            # Landing receives the invalidation and refetches (no reload).
            assert landing.on_invalidation(revision) is True, label
            assert check(landing.state), f"landing did not reflect: {label}"

        # Duplicate + out-of-order deliveries must not regress state.
        last_rev = landing.applied_revision
        assert landing.on_invalidation(last_rev) is False
        assert landing.on_invalidation(last_rev - 3) is False
        assert landing.state["siteTitle"] == "Judul Baru"

        # Version endpoint agrees with the cursor (fallback path).
        version = client.get("/api/v1/public/settings/version").json()["data"]
        assert version["revision"] == last_rev == landing.applied_revision

        # Non-admin/public path needs no auth and is not cached.
        pub = client.get("/api/v1/public/settings")
        assert pub.status_code == 200
        assert "no-store" in pub.headers.get("cache-control", "")
        assert pub.json()["data"]["revision"] == last_rev

        # 16 scenarios + initial load = 17 refetches, zero reloads.
        assert landing.refetches == len(scenarios) + 1
    finally:
        _teardown()
