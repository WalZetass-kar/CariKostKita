"""Guard kebijakan verifikasi pemilik berbasis properti.

Sejak Oktober 2026 pendaftaran pemilik tidak boleh meminta KTP, NIK, selfie
identitas, atau surat kuasa pribadi. Yang diminta adalah bukti properti:
foto tampak depan, foto kode verifikasi di lokasi, dan foto kamar.

Test ini menjaga empat lapis yang mudah kembali ke kebijakan lama:

* layout dialog pengajuan pemilik;
* alur unggah di ``ProfileFragment``;
* label dan alasan moderasi di aplikasi admin Android;
* pendaftaran pemilik di dashboard ``Admin-Gue``.

Nama kolom database lama (``ktp_path``, ``selfie_path``, ``kepemilikan_path``)
sengaja dipertahankan agar tidak perlu migrasi; test memastikan pemetaannya
tetap terdokumentasi dan tidak dipakai sebagai label identitas.
"""

from __future__ import annotations

from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
MOBILE = REPO_ROOT / "CariKostKita mobile app"
ADMIN_GUE = REPO_ROOT / "Admin-Gue"


def _read(path: Path) -> str:
    assert path.is_file(), f"berkas tidak ditemukan: {path}"
    return path.read_text(encoding="utf-8")


def test_layout_pengajuan_pemilik_memakai_bukti_properti() -> None:
    source = _read(
        MOBILE
        / "app"
        / "src"
        / "main"
        / "res"
        / "layout"
        / "dialog_pengajuan_pemilik.xml"
    )

    assert 'android:id="@+id/doc_properti"' in source
    assert 'android:id="@+id/doc_kode"' in source
    assert 'android:id="@+id/doc_kamar"' in source
    assert 'android:id="@+id/tv_kode_verifikasi"' in source
    assert "Tanpa KTP" in source

    # Tidak boleh ada lagi baris dokumen identitas.
    assert "doc_ktp" not in source
    assert "doc_selfie" not in source
    assert "doc_kepemilikan" not in source
    assert "Foto KTP" not in source
    assert "Selfie" not in source


def test_alur_pemilik_memakai_kode_dan_bukti_properti() -> None:
    source = _read(
        MOBILE
        / "app"
        / "src"
        / "main"
        / "java"
        / "com"
        / "carikostkita"
        / "ui"
        / "main"
        / "profile"
        / "ProfileFragment.java"
    )

    assert "VerificationRepository.DOC_FACADE" in source
    assert "VerificationRepository.DOC_CODE" in source
    assert "VerificationRepository.DOC_ROOM" in source
    assert "[verifikasi-properti]" in source
    assert "generateVerificationCode" in source
    assert "verificationCode" in source
    assert "Kami tidak meminta KTP atau surat pribadi" in source

    assert "DOC_KTP" not in source
    assert "DOC_SELFIE" not in source
    assert "DOC_KEPEMILIKAN" not in source


def test_repository_mempertahankan_kolom_lama_dengan_makna_baru() -> None:
    source = _read(
        MOBILE
        / "app"
        / "src"
        / "main"
        / "java"
        / "com"
        / "carikostkita"
        / "data"
        / "repository"
        / "VerificationRepository.java"
    )

    assert 'DOC_FACADE = "ktp"' in source
    assert 'DOC_CODE = "selfie"' in source
    assert 'DOC_ROOM = "kepemilikan"' in source
    assert '"ktp_path,selfie_path,kepemilikan_path"' in source
    assert "Tidak ada KTP/selfie identitas" in source
    assert "storagePrefix" in source
    assert 'return "properti"' in source

    # Konstanta lama tidak boleh hidup lagi sebagai nama API.
    assert "DOC_KTP" not in source
    assert "DOC_SELFIE" not in source
    assert "DOC_KEPEMILIKAN" not in source


def test_admin_android_memakai_label_properti() -> None:
    activity = _read(
        MOBILE
        / "app"
        / "src"
        / "main"
        / "java"
        / "com"
        / "carikostkita"
        / "ui"
        / "admin"
        / "AdminMainActivity.java"
    )
    reasons = _read(
        MOBILE
        / "app"
        / "src"
        / "main"
        / "java"
        / "com"
        / "carikostkita"
        / "util"
        / "ModerationReasons.java"
    )

    assert "Foto properti" in activity
    assert "Foto kode verifikasi" in activity
    assert "Foto kamar" in activity
    assert "[verifikasi-properti]" in activity
    assert "propertyFlow" in activity

    assert "KTP" not in reasons
    assert "selfie" not in reasons
    assert "Foto properti" in reasons
    assert "kode verifikasi" in reasons

    adapter = _read(
        MOBILE
        / "app"
        / "src"
        / "main"
        / "java"
        / "com"
        / "carikostkita"
        / "ui"
        / "adapter"
        / "VerificationAdapter.java"
    )
    assert "replaceFirst" in adapter
    assert "verifikasi-properti" in adapter


def test_dashboard_tidak_mewajibkan_nik_atau_foto_identitas() -> None:
    service = _read(ADMIN_GUE / "lib" / "service.js")
    owners = _read(ADMIN_GUE / "components" / "views" / "OwnersView.jsx")
    queue = _read(
        ADMIN_GUE / "components" / "views" / "OwnerVerificationQueueView.jsx"
    )

    assert "Nomor identitas (NIK)" not in service
    assert "body.idNumber" not in service
    assert "imageField(body.idPhoto" not in service
    assert "propertyName" in service
    assert "verificationCode" in service
    assert "propertyPhoto" in service
    assert "CKK-" in service

    assert "Tipe ID" not in owners
    assert "Nomor Identitas (NIK)" not in owners
    assert "Dokumen Identitas (KTP/SIM)" not in owners
    assert "Bukti Properti" in owners
    assert "propertyName" in owners

    assert "verifikasi properti" in queue
    assert "Tidak ada KTP" in queue


def test_dokumen_legal_tidak_lagi_mencatat_ktp() -> None:
    privacy = _read(MOBILE / "docs" / "legal" / "kebijakan-privasi.md")
    data_safety = _read(
        MOBILE / "docs" / "legal" / "data-safety-play-console.md"
    )

    assert "Foto KTP" not in privacy
    assert "selfie dengan KTP" not in privacy
    assert "Foto tampak depan properti" in privacy
    assert "tidak meminta KTP" in privacy

    assert "KTP/selfie" not in data_safety
    assert "bukti properti pemilik" in data_safety
