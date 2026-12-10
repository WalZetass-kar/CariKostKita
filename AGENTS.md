# AGENTS.md — Aturan Wajib Kolaborator & AI Coding Assistant (CariKostKita)

Dokumen ini adalah **aturan resmi tunggal** untuk seluruh *AI coding assistant* (Antigravity, Codex, Cursor, Copilot, Claude/Gemini CLI, dll.) dan developer kolaborator yang bekerja di repository **CariKostKita**.  
**Tujuan:** menjaga ekosistem **v1.0** yang sudah live (`carikostkita.my.id`, `api.carikostkita.my.id`, `admin.carikostkita.my.id`, dan aplikasi Android `CariKostKita mobile app/`) tetap stabil selama pengembangan **v2.0** secara paralel.

---

## 1. Peta Ekosistem Nyata (Baca Dulu Sebelum Mengubah Kode)

| Komponen | Lokasi | Teknologi & Peran |
|---|---|---|
| **Backend API** | `main.py`, `app/` | FastAPI (`create_app()`), modular routers di `app/` |
| **Database & Schema** | `DATABASE_SCHEMA.md`, `database/migrations/` | PostgreSQL 16 + PostgREST (PK/FK wajib `BIGINT`) |
| **Web Portal & Landing** | `Landing Page/` | Next.js 15 App Router, TypeScript, Tailwind CSS (BFF proxy) |
| **Admin Dashboard** | `Admin-Gue/` | Portal manajemen admin (`admin.carikostkita.my.id`) |
| **Android App** | `CariKostKita mobile app/` | Java MVVM + Retrofit/OkHttp (memakai API produksi yang sama) |
| **Pembagian Tugas v2.0** | `PEMBAGIAN_TUGAS_V2.md` | Peta fitur **A–K**, penanggung jawab (Ihwal, Iqbal, Ezar, Galang), & panduan UML |

**Aturan Riset Wajib:**
- Selalu baca file terkait (`app/*.py`, `DATABASE_SCHEMA.md`, `API_SPEC.md`, komponen `Landing Page/`, dan modul Android terkait) sebelum menulis atau mengedit kode.
- **Dilarang mengarang** nama kolom database, nama endpoint, simbol fungsi, atau file yang tidak benar-benar ada di repo.

---

## 2. Aturan Anti-Breaking Changes (Kompatibilitas v1.0)

1. **Jangan merusak API v1.0:** dilarang menghapus, mengganti path, mengganti HTTP method, atau mengubah struktur wajib respons JSON endpoint v1 yang dipakai Web & Android.
2. **Lindungi `_enrich_kost()` (`app/kosts.py`):** jangan menghapus atau mengganti nama alias lama (`nama_kost`, `alamat`, `harga`, `tipe_kost`, `fasilitas`, dll.) maupun kolom standar (`name`, `address`, `price_min`, `gender_type`, `facilities`).
3. **Semua field baru bersifat opsional / *additive*:** atribut baru di JSON respons maupun tabel database harus boleh `NULL` atau memiliki nilai `DEFAULT` yang aman untuk klien v1.0.
4. **Routing modular:** untuk fitur baru v2.0, buat file router baru di `app/` (mis. `app/payments.py`, `app/contracts.py`) lalu daftarkan 1 baris di `create_app()` pada `main.py` — hindari menumpuk logika besar ke file router v1 milik anggota lain.

---

## 3. Aturan Database & Migrasi (`database/migrations/`)

1. Semua perubahan skema wajib ditulis sebagai file SQL baru di `database/migrations/` dengan penamaan berurutan (`YYYYMMDD_v2_feature_<kode>_<nama>.sql`).
2. Wajib bersifat **additive & idempotent**: gunakan `CREATE TABLE IF NOT EXISTS` dan `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ... DEFAULT ...`.
3. Seluruh Primary Key & Foreign Key yang terhubung ke tabel inti (`users`, `kosts`, `rooms`, `bookings`, `invoices`, `tenants`, `reviews`) wajib bertipe **`BIGINT`**.
4. **DILARANG KERAS** menjalankan `DROP TABLE`, `TRUNCATE`, menghapus/merename kolom v1, menghapus data seed, atau memasang `ON DELETE CASCADE` yang berisiko menghilangkan data pemilik/kost aktif.

---

## 4. Aturan Keamanan, Auth, Web BFF, & Fitur AI

1. **Autentikasi & Otorisasi Server (`app/auth.py`):**
   - Semua endpoint privat (`pencari`, `pemilik`, `admin`) wajib menggunakan dependency `Depends(get_current_user)` atau `AuthenticatedContext`.
   - **Dilarang keras** mengambil atau mempercayai `user_id`, `owner_id`, atau `role` dari JSON body/query parameter yang dikirim klien.
2. **Arsitektur Web BFF (`Landing Page/`):**
   - Seluruh request terautentikasi dari browser wajib lewat proxy BFF `/api/bff/[...path]` (menggunakan cookie `HttpOnly` `ckk_access_token`).
   - Setiap prefix endpoint privat baru di backend **wajib ditambahkan** ke `PRIVATE_PREFIXES` di `Landing Page/app/api/bff/[...path]/route.ts`.
   - **Dilarang** memanggil PostgREST `/rest/v1/` langsung dari browser dan **dilarang** menyimpan JWT sensitif di `localStorage` / `sessionStorage`.
3. **Production Lock (`main.py`):**
   - Jangan membuka `/docs`, `/redoc`, atau `/openapi.json` ketika `ENVIRONMENT=production` (dijaga oleh `tests/test_production_lock.py`).
4. **Aturan Khusus Modul AI (`app/assistant.py` & turunannya):**
   - AI **tidak boleh mengarang** nama kost, harga, alamat, ketersediaan kamar, atau ulasan palsu — wajib grounded dari data PostgreSQL nyata (`list_public_kost`, `public.reviews`). Jika suatu daerah/kriteria hasilnya kosong, AI wajib jujur menyatakan belum tersedia.
   - Wajib sanitasi input prompt (`sanitize_user_prompt`), validasi output model dengan *allowlist*, dan wajib rate limiting lintas-worker (`fcntl.flock`).
5. **Larangan Secret Leak:**
   - **DILARANG KERAS** menulis API key, `JWT_SECRET_KEY`, password database, atau kredensial SMTP di source code, markdown, atau commit. Gunakan `app/config.py` (`Settings`) + `.env` (`.env` wajib tetap di-ignore Git).

---

## 5. Konsistensi UI Web, Error Page & Sinkronisasi Android

1. **Identitas Visual Web (`Landing Page/`):**
   - Pertahankan palet CariKostKita: **Maroon `#790F13`**, **Putih Tulang `#FCFAF5`**, **Aksen Emas `#E8C589`**, dan teks gelap `#261B19`.
   - Gunakan komponen tata letak bersama (`PublicNavbar.tsx`, `PortalShell.tsx`, `AuthPageShell.tsx`, `not-found.tsx`). Halaman ruang chat penuh (`/app/chat`, `/app/asisten`) memakai mode `isWorkspaceRoute` (`100dvh`, scroll hanya di container pesan).
   - Pastikan **anti-mojibake**: jangan ada karakter rusak/non-ASCII nyasar (cek dengan `npm run verify:encoding`).
2. **Sinkronisasi Android (`CariKostKita mobile app/`):**
   - Fitur v2 yang ditujukan ke Pencari/Pemilik wajib disiapkan model DTO (additive/nullable) dan integrasi UI Java MVVM-nya di `CariKostKita mobile app/` tanpa merusak layar v1.0.

---

## 6. Pembagian Zona Fitur v2.0 (Anti-Konflik Tim)

Merujuk `PEMBAGIAN_TUGAS_V2.md`, kerjakan **hanya** modul yang menjadi bagian masing-masing dan buat rancangan **UML v2.0** (Use Case, Activity, Sequence, Class, ERD) terlebih dahulu sebelum coding:
- **Ihwal:** **A** (Pembayaran Digital & Kuitansi), **B** (E-Contract & Jatuh Tempo), **K** (Asisten AI Pencarian & Ringkasan Ulasan — sudah berjalan di `app/assistant.py` & `/app/asisten`).
- **Iqbal:** **E** (Rincian Utilitas & Kalkulator Biaya Hidup), **J** (Indikator Lingkungan & Halte Trans Metro Pekanbaru).
- **Ezar:** **C** (Weighted Scoring, Bandingkan Kost & Waitlist), **H** (Promo & Voucher), **I** (Pembukuan Keuangan Pemilik & Ekspor).
- **Galang:** **D** (Verified Stay Review & Skor Kepercayaan), **F** (Slot Survei Anti-Bentrok & QR Check-In), **G** (Grup Patungan Kontrakan & Kecocokan Roommate).

Jika perlu menyentuh file bersama (`main.py`, `app/kosts.py`, `Landing Page/components/layout/PortalShell.tsx`, `Landing Page/app/api/bff/[...path]/route.ts`), lakukan perubahan seminimal mungkin tanpa mengubah perilaku fitur anggota lain.

---

## 7. Gerbang Verifikasi Wajib Sebelum Commit / PR

Setiap AI & kolaborator **wajib** memastikan pemeriksaan di bawah ini lulus sebelum commit atau mengajukan PR:
1. **Scan Secret:** pastikan tidak ada `.env`, `.env.local`, atau API key hardcoded pada `git diff`.
2. **Backend Tests:**
   ```bash
   python3 -m pytest -q
   ```
   *(Minimal memastikan `tests/test_production_lock.py`, `tests/test_assistant.py`, dan unit test fitur baru lulus seluruhnya.)*
3. **Frontend Checks (`Landing Page/`):**
   ```bash
   cd "Landing Page" && npm run verify:encoding && npx tsc --noEmit && npm run build
   ```
4. **Android Check (jika mengubah `CariKostKita mobile app/`):**
   ```bash
   cd "CariKostKita mobile app" && ./gradlew assembleDebug
   ```
5. **Larangan Produksi:** jangan force-push ke `main` dan jangan mengubah server VPS / database produksi secara langsung tanpa persetujuan pemilik repo.
