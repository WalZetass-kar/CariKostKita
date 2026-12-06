# Changelog — CariKostKita Unified Web Platform

## [1.0.0] — 2026-12-06

### Added — Backend FastAPI (`app/`, `main.py`)
- **Full Owner Property CRUD (`app/owner_kosts.py`):** Menambahkan `GET /api/v1/me/owner-kosts/{kost_id}`, `POST /api/v1/me/owner-kosts` (paksa `owner_id = caller`, `verification_status = "PENDING"`, auto-buat kamar awal, audit log), `PATCH /api/v1/me/owner-kosts/{kost_id}`, dan `DELETE /api/v1/me/owner-kosts/{kost_id}` (soft-archive) dengan menjaga kompatibilitas penuh endpoint Android.
- **Admin Moderation Oversight (`app/admin_moderation.py`):** Menambahkan `/api/v1/admin/reviews` (GET/DELETE), `/api/v1/admin/chats` & `/{chat_id}/messages` (GET), serta `/api/v1/admin/notifications` & `/broadcast` (GET/POST).
- **Owner Verification Status Read (`app/owner_verifications.py`):** Menambahkan `GET /api/v1/me/owner-verification`.
- **Optional Safe SQL Migration (`migration_unified_web_safe.sql`):** Indeks performa non-destruktif (`CREATE INDEX IF NOT EXISTS`).
- **Backend Automated Tests (`tests/test_unified_web_backend.py`):** Menguji alur owner create -> admin pending queue sync -> approve + notifikasi, proteksi lintas pemilik, RBAC moderasi admin, dan penolakan upload non-gambar.

### Fixed & Hardened — Backend FastAPI
- **Cache Stale & Sinkronisasi Verifikasi (`app/kosts.py`, `app/admin_overview.py`, `app/admin_kosts.py`, `app/owner_kosts.py`):** Menambahkan `invalidate_catalog_cache()` & `invalidate_overview_cache()` pada seluruh mutasi listing; memperkaya `/api/v1/admin/kosts` dengan pencarian multi-kolom (`name`/`address`/`city`/`district`) serta informasi identitas pemilik (`owner`); mengirim notifikasi otomatis ke pemilik saat status verifikasi berubah.
- **Upload Security (`app/upload.py`):** Menambahkan pemeriksaan *magic bytes* (JPEG/PNG/WebP/GIF) agar payload non-gambar ber-ekstensi palsu ditolak dengan HTTP `415`.

### Added — Unified Web Platform (`Landing Page/`, Next.js 15)
- **BFF Authentication & RBAC Layer:** Route handlers `/api/auth/{login,register,logout,me,forgot-password,ws-token}` & generic proxy `/api/bff/[...path]` dengan cookie `HttpOnly` (`ckk_access_token`, `ckk_refresh_token`), `middleware.ts`, dan validasi peran server-side di `lib/auth-server.ts`.
- **Upgraded Public Website & SEO:** Navbar & Hero Search Widget terintegrasi pada `/`, halaman baru `/cari`, `/kost/[slug]`, `/tentang`, `/cara-kerja`, `/kontak`, `/faq`, `/kebijakan-privasi`, `/syarat-ketentuan`, `sitemap.ts`, `robots.ts`, `SITE_URL` diperbaiki ke `https://carikostkita.my.id`, dan JSON-LD.
- **Interactive OpenStreetMap:** Komponen `<KostMap />` dan `<LocationPickerMap />` berbasis Leaflet/OSM (tanpa data koordinat palsu).
- **Authentication Portals:** `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`.
- **Web App Pencari Kost (`/app/*`):** Beranda, Cari, Favorit, Chat Real-time WebSocket + polling fallback, Notifikasi, Profil + Kost Saya + Tagihan + Survei + Pendaftaran Pemilik Kost, dan Pengaturan.
- **Dashboard Pemilik Kost (`/pemilik/*`):** Ringkasan, Properti Saya, Tambah/Edit Properti + upload multi-foto + map picker, Kelola Kamar, Pemesanan & Verifikasi Pembayaran & Survei, Pesan Masuk, Statistik Okupansi, Profil, & Pengaturan.
- **Unified Admin Dashboard (`/admin/*`):** 14 halaman penuh meliputi Overview, Antrean Verifikasi Terpadu (Kost & Pemilik), Semua Properti, Pemilik, Pengguna, Pemesanan, Ulasan, Chat Oversight, Iklan, Banner/CMS Landing, Notifikasi Broadcast, Laporan & Ekspor CSV, Pengaturan Platform, serta Sistem, Rilis APK, & Audit Log.
- **PWA Support:** `app/manifest.ts`, `public/sw.js` (hanya caching aset statis publik + `/offline`), `app/offline/page.tsx`, & prompt instalasi non-intrusif.

### Added — Documentation
- `PROJECT_AUDIT.md`, `CURRENT_ARCHITECTURE.md`, `API_INVENTORY.md`, `DATABASE_SCHEMA.md`, `IMPLEMENTATION_PLAN.md`, `WEB_APP_GUIDE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `TESTING_REPORT.md`, `CHANGELOG.md`, dan pembaruan `README.md`.

### Deployed — VPS Produksi (`194.62.248.20`, `/opt/carikostkita`)
- **Fixed (`Landing Page/lib/api-config.ts`):** Memastikan `getWsBaseUrl()` selalu menurunkan alamat WebSocket publik (`wss://api.carikostkita.my.id`) dari `NEXT_PUBLIC_CARIKOSTKITA_API_URL`, sementara `getApiBaseUrl()` mendukung jaringan internal Docker (`CARIKOSTKITA_API_URL=http://api:8000`).
- **Deployed Backend & Database:** Backup otomatis PostgreSQL + snapshot kode, eksekusi `migration_unified_web_safe.sql`, pembaruan 9 modul backend ke `carikostkita_api`.
- **Deployed Web Platform:** Pembaruan environment `landing` di `/opt/carikostkita/docker-compose.yml`, build & recreate image `carikostkita-landing:prod` pada `carikostkita_landing` tanpa mengubah `.env` maupun `public/releases/`.
- **Docs Updated:** Memperbarui `DEPLOYMENT.md`, `CURRENT_ARCHITECTURE.md`, `PROJECT_AUDIT.md`, `README.md`, dan `TESTING_REPORT.md` agar merefleksikan arsitektur VPS Docker produksi secara akurat.

### Added & Refined — UI Precision, Spacious Chat, & Google Sign-In
- **Spacious Full-Viewport Chat & PortalShell (`Landing Page/components/chat/ChatWorkspace.tsx`, `PortalShell.tsx`, `app/admin/chat/page.tsx`):** Ruang chat pencari (`/app/chat`), pemilik (`/pemilik/pesan`), dan admin (`/admin/chat`) diperluas mengisi viewport (`100dvh`), dengan pencarian thread, pengelompokan tanggal pesan, status centang baca, quick-reply, composer textarea multiline otomatis, master-detail responsif mobile (`< lg`), dan panel pengawasan admin split-pane read-only.
- **UI/UX Precision (`SearchWidget.tsx`, `PublicNavbar.tsx`, `landing-client.tsx`, `KostSearchWorkspace.tsx`, `KostCard.tsx`, `KostDetailView.tsx`, `Primitives.tsx`, `login/page.tsx`, `register/page.tsx`):** Hero SearchWidget 2 baris proporsional, tinggi tombol navbar konsisten `40px`, galeri adaptif & **Simulasi Biaya Sewa** pada detail kost, filter aktif chips + tampilan peta/daftar berdampingan pada `/cari`, serta perbaikan `next/font/google` variable mode di `app/layout.tsx`.
- **Google Sign-In (`app/api/auth/google/route.ts`, `components/auth/GoogleSignInButton.tsx`):** Integrasi Google Identity Services + cookie `HttpOnly` BFF ke endpoint backend `/api/v1/auth/google` pada `/login` dan `/register`.
