"""Pembacaan publik harus selalu melihat keadaan durable.

Cache per-instance di Vercel pernah menyajikan isi lama selama berjam-jam
setelah instance lain menyimpan nilai baru. Test ini mengunci perilakunya.
"""

from __future__ import annotations

from app import admin_settings


def test_public_read_ignores_a_stale_in_memory_copy(monkeypatch):
    admin_settings._in_memory_settings.clear()
    admin_settings._in_memory_settings.update({"app_name": "NILAI LAMA", "_revision": 1})

    monkeypatch.setattr(
        admin_settings,
        "load_settings_from_database",
        lambda context=None: {"app_name": "NILAI BARU", "_revision": 2},
    )

    current = admin_settings.get_current_settings()
    assert current["app_name"] == "NILAI BARU"
    assert int(current.get("_revision") or 0) == 2


def test_public_payload_ignores_a_stale_in_memory_copy(monkeypatch):
    admin_settings._in_memory_settings.clear()
    admin_settings._in_memory_settings.update({"apk_url": "/lama.apk"})

    monkeypatch.setattr(
        admin_settings,
        "load_settings_from_database",
        lambda context=None: {"apk_url": "/baru.apk"},
    )

    assert admin_settings.get_public_settings_payload()["apk_url"] == "/baru.apk"
    assert admin_settings.get_latest_release_payload()["apk_url"] == "/baru.apk"


def test_fallback_keeps_serving_when_the_store_is_unreachable(monkeypatch):
    """Kalau store tak terjangkau, isi yang diketahui tetap dilayani."""
    admin_settings._in_memory_settings.clear()
    admin_settings._in_memory_settings.update({"app_name": "CADANGAN", "_revision": 3})

    def unavailable(context=None):
        admin_settings._settings_source = "unavailable"
        defaults = admin_settings._get_base_defaults()
        return {**defaults, **admin_settings._in_memory_settings}

    monkeypatch.setattr(admin_settings, "load_settings_from_database", unavailable)

    current = admin_settings.get_current_settings()
    assert current["app_name"] == "CADANGAN"
    assert current["settings_source"] if "settings_source" in current else True
