# Pembagian Tugas & Panduan Pengembangan CariKostKita v2.0

Dokumen ini menjadi panduan resmi tim untuk pengembangan **CariKostKita Versi 2.0** berdasarkan ketentuan *Tugas Lanjutan – Pengembangan Aplikasi Versi 2.0* agar setiap anggota dapat mengerjakan modulnya secara paralel, memenuhi syarat **UML v2.0 sebelum implementasi**, dan **tidak merusak ekosistem v1.0 yang sudah berjalan di produksi** (`carikostkita.my.id`, `api.carikostkita.my.id`, serta sinkronisasi Android v1.0).

---

## 1. Pembagian Tugas Anggota Tim

| Anggota | Jumlah | Kode & Judul Fitur v2.0 | Fokus Domain |
|---|---:|---|---|
| **Ihwal** | 4 | **A.** Pembayaran Tagihan Digital, Upload Bukti / Payment Sandbox & Kuitansi Otomatis<br>**B.** Kontrak Sewa Digital (*E-Contract*) & Pengingat Jatuh Tempo Sewa<br>**K.** Asisten Pencarian Kost Bahasa Natural & Ringkasan Pro-Kontra Ulasan<br>**L.** Cerita Anak Kost (*Community Stories Feed*) di Beranda Pencari | Transaksi Inti, Siklus Sewa, Asisten Pencarian & Komunitas Pencari |
| **Iqbal** | 2 | **E.** Rincian Tagihan Utilitas & Kalkulator Biaya Hidup Kost<br>**J.** Indikator Lingkungan, Rute Halte Trans Metro Pekanbaru & Fasilitas Sekitar | Transparansi Biaya & Kecerdasan Lokasi |
| **Ezar** | 3 | **C.** Rekomendasi Kost Cerdas (*Weighted Scoring*), Bandingkan Kost & Waitlist Kamar Penuh<br>**H.** Mesin Promo, Voucher Masuk Kuliah & Diskon Sewa Tahunan<br>**I.** Pembukuan Keuangan Pemilik, Catatan Pengeluaran Perbaikan & Ekspor Laporan | Algoritma Pencocokan, Promo & Analitik Keuangan Pemilik |
| **Galang** | 3 | **D.** Ulasan Penghuni Terverifikasi (*Verified Stay Review*) & Skor Kepercayaan Pemilik<br>**F.** Slot Jadwal Survei Anti-Bentrok & Tiket QR Check-In Lokasi<br>**G.** Grup Patungan Kontrakan & Skor Kecocokan Roommate | Kepercayaan (*Trust*), Survei Lokasi & Komunitas Roommate |

---

## 2. Rincian Lingkup Teknis & Pemodelan per Anggota

> **Wajib Sebelum Coding:** Setiap fitur harus lebih dulu dimodelkan pada dokumentasi **UML v2.0** (*Use Case Diagram, Activity Diagram, Sequence Diagram, Class Diagram,* dan *ERD v2.0*) agar terlihat peningkatan fungsional serta perubahan struktur database dibanding v1.0.

### A. Bagian Ihwal (Fitur A, B, K, L)
1. **Fitur A — Pembayaran Tagihan Digital, Upload Bukti / Payment Sandbox & Kuitansi Otomatis**
   - **Integrasi v1:** Memperluas alur `app/bookings.py`, `app/my_kost.py`, `app/mailer.py`, dan tabel `public.bookings` serta `public.invoices` (yang saat ini sudah memiliki `payment_method`, `payment_proof_url`, `payment_note`, `paid_at`, `verified_by`, `verified_at`).
   - **Penambahan v2.0:** Pencatatan transaksi pembayaran terstruktur (tabel `public.payments`), pilihan metode transfer / simulasi sandbox VA/QRIS, verifikasi pemilik / callback sandbox → otomatis memperbarui `invoices.status`, mengurangi `kosts.kamar_tersedia`, mengaktifkan `tenants`, dan mengirim kuitansi digital + ringkasan tagihan ke email pengguna melalui `app/mailer.py`.
2. **Fitur B — Kontrak Sewa Digital (*E-Contract*) & Pengingat Jatuh Tempo Sewa**
   - **Integrasi v1:** Terhubung langsung saat `bookings` disetujui hingga status `tenants` aktif di `/app` (`/app/kost/[slug]`, `/app` Portal Penyewa) dan `/pemilik`.
   - **Penambahan v2.0:** Pembuatan kontrak digital (tabel `public.lease_contracts`, `public.lease_renewals`), persetujuan tata tertib & tanda tangan digital calon penghuni, perhitungan otomatis tanggal berakhir sewa, pengingat jatuh tempo H-7 / H-3 via notifikasi in-app (`public.notifications`) & email, serta pengajuan perpanjangan / checkout kamar.
3. **Fitur K — Asisten Pencarian Kost Bahasa Natural & Ringkasan Pro-Kontra Ulasan**
   - **Integrasi v1:** Terhubung ke logika filter `app/kosts.py` (`list_public_kost`) dan halaman `/cari` di `Landing Page/`.
   - **Penambahan v2.0:** Endpoint parser kueri bahasa natural menjadi parameter pencarian terstruktur ke PostgreSQL nyata (harga, tipe putra/putri/campur, area kampus Pekanbaru, fasilitas), pengelompokan poin kelebihan/kekurangan dari `public.reviews` nyata, serta tabel opsional `public.assistant_search_logs`.
4. **Fitur L — Cerita Anak Kost (*Community Stories Feed*) di Beranda Pencari**
   - **Integrasi v1/v2:** Tampil tepat di bawah carousel horizontal **10 Kost Terdekat** pada Beranda Pencari Web (`/app`) & Android (`HomeFragment`), serta halaman penuh `/app/cerita` dan `StoryFeedActivity`.
   - **Penambahan v2.0:** Modul `app/stories.py` + tabel additive `public.community_stories`, `public.community_story_likes`, `public.community_story_comments`, dan `public.community_story_reports` (postingan keseharian/info sekitar/tips kost, lampiran foto via `app/upload.py`, suka, komentar + notifikasi, hapus pemilik, dan laporan moderasi admin).

### B. Bagian Iqbal (Fitur E, J)
1. **Fitur E — Rincian Tagihan Utilitas & Kalkulator Biaya Hidup Kost**
   - **Integrasi v1:** Berintegrasi dengan `public.kosts`, `public.invoices`, `app/owner_kms.py`, dan halaman detail kost publik (`/kost/[slug]`, `/app/kost/[slug]`).
   - **Penambahan v2.0:** Pemilik bisa mendefinisikan komponen biaya tambahan (listrik, air, kebersihan, parkir) pada tabel `public.kost_fee_components`, menyisipkan rincian item tagihan ke `public.invoice_line_items` (harus selaras dengan total `invoices.amount`), dan kalkulator interaktif total biaya hidup bulanan (sewa + utilitas + estimasi ongkos ke kampus pilihan) di halaman detail kost.
2. **Fitur J — Indikator Lingkungan, Rute Halte Trans Metro Pekanbaru & Fasilitas Sekitar**
   - **Integrasi v1:** Memperkaya data koordinat OpenStreetMap (`latitude`, `longitude`) pada `public.kosts`, peta Leaflet di `/cari`, dan kartu detail kost.
   - **Penambahan v2.0:** Data titik penting Pekanbaru (tabel `public.area_landmarks` untuk Halte Trans Metro Pekanbaru, kampus, RS/klinik, minimarket, tempat ibadah, laundry) dan jarak per properti (`public.kost_landmark_distances`), serta badge indikator lingkungan yang terkurasi.

### C. Bagian Ezar (Fitur C, H, I)
1. **Fitur C — Rekomendasi Kost Cerdas (*Weighted Scoring*), Bandingkan Kost & Waitlist Kamar Penuh**
   - **Integrasi v1:** Memanfaatkan data `public.kosts`, jarak Haversine, `app/kosts.py`, `app/owner_rooms.py`, dan `app/mailer.py` + `public.notifications`.
   - **Penambahan v2.0:**
     - Preferensi pencari (`public.user_search_preferences`) & algoritma pembobotan multi-kriteria (harga, jarak ke kampus target, kelengkapan fasilitas, rating) yang mengembalikan skor kecocokan (%) dan alasan rekomendasi.
     - Halaman/panel **Bandingkan 2–3 Kost** secara berdampingan.
     - Fitur **Waiting List Kamar Penuh** (`public.kost_waitlists`): saat pemilik mengubah kamar/status kost dari `PENUH` menjadi `TERSEDIA`, pendaftar waitlist otomatis menerima notifikasi & email.
2. **Fitur H — Mesin Promo, Voucher Masuk Kuliah & Diskon Sewa Tahunan**
   - **Integrasi v1:** Berintegrasi pada proses kalkulasi potongan harga di `app/bookings.py` / `public.bookings` dan `public.invoices`, serta manajemen oleh Pemilik/Admin.
   - **Penambahan v2.0:** Manajemen promo/voucher (`public.vouchers`, `public.voucher_redemptions`) dengan validasi kuota, masa berlaku, minimal durasi sewa, dan pencatatan nilai diskon tanpa merusak booking yang tidak memakai voucher.
3. **Fitur I — Pembukuan Keuangan Pemilik, Catatan Pengeluaran Perbaikan & Ekspor Laporan**
   - **Integrasi v1:** Mengolah data `public.invoices`, `public.rooms`, `public.tenants`, dan `public.maintenance_tickets` di modul `/pemilik` (`app/owner_stats.py`, `app/owner_kms.py`).
   - **Penambahan v2.0:** Tabel pengeluaran operasional/perbaikan (`public.kost_expenses`), dashboard arus kas pemasukan vs pengeluaran vs tunggakan per properti, tingkat okupansi kamar, dan ekspor laporan CSV/PDF.

### D. Bagian Galang (Fitur D, F, G)
1. **Fitur D — Ulasan Penghuni Terverifikasi (*Verified Stay Review*) & Skor Kepercayaan Pemilik**
   - **Integrasi v1:** Memperkuat `app/reviews.py` (`public.reviews`), relasi ke `public.tenants`/`public.bookings`, serta tampilan rating di detail kost & kartu kost.
   - **Penambahan v2.0:** Penanda otomatis `is_verified_stay` apabila pengulas pernah berstatus penghuni/booking sah, sub-rating terpisah (kebersihan, keamanan, kesesuaian foto, respons pemilik), serta perhitungan skor kepercayaan pemilik.
2. **Fitur F — Slot Jadwal Survei Anti-Bentrok & Tiket QR Check-In Lokasi**
   - **Integrasi v1:** Memperbarui alur `app/surveys.py` (`public.survey_requests`) untuk Pencari (`/app`) dan Pemilik (`/pemilik`).
   - **Penambahan v2.0:** Jadwal ketersediaan slot survei pemilik (`public.owner_survey_slots`) agar tidak bentrok, pembuatan token QR check-in unik saat survei dikonfirmasi, serta endpoint verifikasi kedatangan (`checked_in_at`) oleh pemilik.
3. **Fitur G — Grup Patungan Kontrakan & Skor Kecocokan Roommate**
   - **Integrasi v1:** Mengembangkan `app/roommates.py` (`public.roommate_posts`) dan halaman `/app/roommate` di `Landing Page/`.
   - **Penambahan v2.0:** Profil preferensi gaya hidup roommate untuk menghitung skor kecocokan (%), serta modul grup patungan kontrakan (`public.roommate_groups`, `public.roommate_group_members`) untuk membuat grup ber-2 s.d. ber-6, membagi estimasi biaya sewa per orang, dan mengajukan survei/minat sebagai grup.

---

## 3. Peta Koordinasi & Pencegahan Konflik Tim

Agar 4 orang bisa mengembangkan fitur bersamaan tanpa saling menimpa:

| Tabel / Modul Inti v1 yang Disentuh | Anggota Terkait | Aturan Koordinasi Wajib |
|---|---|---|
| `public.kosts` & `app/kosts.py` | Ihwal (K), Iqbal (E, J), Ezar (C), Galang (D) | **Dilarang** menghapus atau mengganti nama field output `_enrich_kost()`. Field baru v2 (mis. `trust_badge`, `match_score`, `fee_summary`) hanya ditambahkan sebagai atribut opsional tambahan. |
| `public.bookings` & `public.invoices` | Ihwal (A, B), Iqbal (E), Ezar (H, I) | Ihwal mengelola alur pembayaran (`payments`) & `lease_contracts`; Iqbal menambahkan rincian item (`invoice_line_items`); Ezar hanya membaca agregat (`I`) dan menerapkan kolom/tabel diskon voucher (`H`). Gunakan helper/service terpisah agar logika total tagihan konsisten. |
| `public.reviews` & `app/reviews.py` | Galang (D), Ihwal (K) | Galang menambahkan kolom sub-rating & `is_verified_stay` secara *additive*; Ihwal (K) hanya membaca isi ulasan untuk diringkas (read-only). |
| `public.survey_requests` & `app/surveys.py` | Galang (F) | Pastikan request survei lama v1 tanpa `slot_id` tetap diterima (`nullable`) agar aplikasi Android v1.0 tidak error. |
| `public.roommate_posts` & `app/roommates.py` | Galang (G) | Kolom preferensi tambahan wajib punya nilai `NULL` / `DEFAULT` yang aman bagi data v1. |
| `main.py` & Migrasi SQL | Semua Anggota | Setiap fitur dibuat dalam **file router baru** di `app/` (contoh: `app/payments.py`, `app/contracts.py`, `app/waitlists.py`, dst.) dan cukup didaftarkan 1 baris di `create_app()` pada `main.py`. Setiap anggota menulis file migrasi SQL terpisah di `database/migrations/` dengan nomor urut yang jelas. |

---

## 4. Aturan Wajib Menjaga Ekosistem v1 (*Ecosystem Guardrails*)

Semua developer dan AI coding assistant **wajib mematuhi 7 aturan ini** saat menyentuh kode CariKostKita:

1. **Kompatibilitas Penuh dengan Aplikasi Android v1.0, Web v1, & Admin-Gue**
   - Endpoint, path, HTTP method, dan format JSON respons v1 tidak boleh dipecah (*breaking change*).
   - Fungsi `_enrich_kost()` di `app/kosts.py` harus tetap mengembalikan alias lama maupun standar agar Android Java MVVM v1.0 tetap berjalan normal.
2. **Perubahan Database Wajib Additive & Non-Destructive**
   - Gunakan `CREATE TABLE IF NOT EXISTS ...` dan `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ... DEFAULT ...`.
   - Primary key dan foreign key ke tabel inti wajib bertipe `BIGINT` mengikuti `DATABASE_SCHEMA.md`.
   - **Dilarang** memakai `DROP TABLE`, `TRUNCATE`, atau menghapus user/data seed, serta berhati-hati dengan `ON DELETE CASCADE` pada data pemilik properti.
3. **Autentikasi & Otorisasi Berbasis Server (`app/auth.py`)**
   - Semua endpoint privat (`pencari`, `pemilik`, `admin`) wajib memakai dependency `get_current_user` / `AuthenticatedContext` (`app/auth.py`).
   - **Dilarang keras** memercayai `user_id`, `owner_id`, atau `role` yang dikirim klien dari body/query untuk menentukan hak akses.
4. **Arsitektur Web BFF & Keamanan Produksi Tetap Terjaga**
   - Frontend `Landing Page/` wajib mengakses backend melalui cookie HttpOnly & proxy `/api/bff/[...path]` atau route internal server (`/api/kost`, dll.), **tidak boleh** memanggil endpoint privat backend langsung memakai token di `localStorage` dan **tidak boleh** memanggil `/rest/v1/` PostgREST dari browser.
   - Jangan mengubah kunci produksi pada `main.py` (`ENVIRONMENT=production` yang menonaktifkan `/docs`, `/redoc`, `/openapi.json` dan menjaga `/` hanya mengembalikan status JSON ringkas) maupun aturan blokir `/rest/v1/` di Nginx.
5. **Gunakan Layanan Bersama yang Sudah Ada (Hindari Duplikasi)**
   - Gunakan helper database/PostgREST di `app/supabase_client.py`, kirim email lewat `app/mailer.py`, unggah media aman lewat `app/upload.py`, dan tampilkan UI web sesuai komponen bersama `Landing Page/components/layout/PublicNavbar.tsx`, `Landing Page/components/layout/PortalShell.tsx`, dan `Landing Page/components/auth/AuthPageShell.tsx`.
   - Pertahankan identitas visual web: **Maroon `#790F13`**, **Putih Tulang `#FCFAF5`**, dan aksen **Emas `#E8C589`** (hindari warna acak yang bertabrakan dengan tema).
6. **Wajib UML v2.0 Sebelum Implementasi**
   - Setiap fitur harus menyertakan rancangan **Use Case, Activity, Sequence, Class Diagram, dan ERD v2.0** yang menunjukkan perbedaan nyata v2.0 dibanding v1.0 sebelum kode fitur digabung.
7. **Gerbang Verifikasi Sebelum Selesai / Merge**
   - Backend: jalankan `pytest` untuk modul baru & modul v1 terkait (memastikan mode production lock & kontrak v1 tetap lolos).
   - Frontend (`Landing Page/`): jalankan `npm run verify:encoding`, `npx tsc --noEmit`, dan `npm run build` tanpa error sebelum commit/deploy.

---

## 5. Prompt Siap Pakai (Tinggal Salin ke AI Agent)

### A. Master Prompt Ekosistem *(Wajib disertakan bersama prompt per anggota)*

```text
Kamu sedang membantu mengembangkan fitur CariKostKita Versi 2.0 di repository CariKostKita_FastAPI_Docs.
WAJIB PATUHI ATURAN EKOSISTEM BERIKUT TANPA PENGECUALIAN:

1. DOKUMENTASI & DESAIN DULU:
   Sebelum menulis atau mengubah kode fitur, susun/verifikasi rancangan UML v2.0 untuk fitur ini (Use Case, Activity, Sequence, Class Diagram, dan perubahan ERD SQL).

2. JAGA KOMPATIBILITAS v1.0 (NO BREAKING CHANGES):
   - Arsitektur: Backend FastAPI (main.py -> create_app(), router di app/), Database PostgreSQL 16 + PostgREST (PK/FK bertipe BIGINT), Web Next.js 15 App Router + TypeScript + Tailwind (Landing Page/), dan Android v1.0 (CariKostKita mobile app/) yang memakai API yang sama.
   - JANGAN mengubah, menghapus, atau memecah kontrak API v1 yang sudah ada, termasuk field/alias pada _enrich_kost() di app/kosts.py, status booking/invoice/survey lama, dan format respons JSON yang dipakai aplikasi Android.
   - Setiap field baru pada payload API atau tabel lama harus bersifat opsional/additive (nullable atau punya default aman).

3. ATURAN DATABASE & MIGRASI:
   - Semua perubahan schema ditulis sebagai file SQL terpisah di database/migrations/ menggunakan CREATE TABLE IF NOT EXISTS dan ALTER TABLE ... ADD COLUMN IF NOT EXISTS.
   - Dilarang DROP/TRUNCATE tabel existing atau membuat ON DELETE CASCADE yang berisiko menghapus data kosts/users produksi.

4. ATURAN KEAMANAN & ARSITEKTUR:
   - Identitas pengguna pada endpoint privat WAJIB diambil dari token tervalidasi via app/auth.py (get_current_user / AuthenticatedContext), dilarang menerima user_id/owner_id dari body/query klien.
   - Di Next.js (Landing Page/), seluruh call API terautentikasi wajib melewati BFF /api/bff/[...path] dengan cookie HttpOnly. Jangan panggil /rest/v1/ dari browser dan jangan simpan token sensitif di localStorage.
   - Jangan buka kembali /docs, /redoc, atau /openapi.json saat ENVIRONMENT=production di main.py.

5. MODULARITAS, KONSISTENSI UI WEB & SINKRONISASI ANDROID:
   - Buat file router backend baru di app/ lalu daftarkan secara rapi di create_app() (main.py). Manfaatkan app/supabase_client.py dan app/mailer.py yang sudah ada.
   - Pertahankan tema UI Next.js CariKostKita: Maroon (#790F13), Putih Tulang (#FCFAF5), Emas (#E8C589), serta gunakan ulang layout/shell yang ada (PublicNavbar.tsx, PortalShell.tsx, AuthPageShell.tsx).
   - Untuk aplikasi Android (CariKostKita mobile app/, Java MVVM + Retrofit/OkHttp): setiap fitur v2.0 wajib dibuatkan integrasi endpoint API, model/DTO baru (additive), serta UI Activity/Fragment/Adapter yang sesuai tanpa merusak layar & alur Android v1.0.

6. VERIFIKASI WAJIB:
   - Buat unit test pytest untuk modul baru (termasuk uji auth 401/403 & edge case).
   - Jalankan pytest backend, lalu di "Landing Page/" wajib jalankan:
     npm run verify:encoding && npx tsc --noEmit && npm run build
   - Di "CariKostKita mobile app/" wajib jalankan kompilasi Gradle (./gradlew assembleDebug atau test) untuk memastikan aplikasi Android tetap bebas error build.
   - Jangan deploy/push ke produksi atau menimpa database live tanpa instruksi eksplisit.
```

---

### B. Prompt Khusus — **Ihwal** (Fitur A, B, K)

```text
Gunakan Master Prompt Ekosistem CariKostKita v2.0 sebagai aturan dasar wajib.
Tugas saya (Ihwal) adalah merancang & mengimplementasikan 3 modul CariKostKita v2.0:

1. [Fitur A] Pembayaran Tagihan Digital, Upload Bukti / Payment Sandbox & Kuitansi Otomatis:
   - Periksa app/bookings.py, app/my_kost.py, app/mailer.py, dan skema tabel public.bookings serta public.invoices di DATABASE_SCHEMA.md terlebih dahulu.
   - Buat tabel additive public.payments (BIGINT PK, FK ke invoices.id & bookings.id) + endpoint pembayaran (create payment / upload bukti bayar / simulasi sandbox webhook & verifikasi oleh pemilik).
   - Pastikan saat pembayaran terverifikasi LUNAS: status invoice & booking ikut sinkron aman, kamar_tersedia pada kosts tidak menjadi minus, record tenant aktif tercatat aman, dan kuitansi pembayaran otomatis dikirim lewat app/mailer.py.
   - Tambahkan UI pembayaran & lihat/cetak kuitansi di portal Pencari (/app), konfirmasi pembayaran di portal Pemilik (/pemilik), serta layar unggah bukti bayar / status sandbox & lihat kuitansi di CariKostKita mobile app/.

2. [Fitur B] Kontrak Sewa Digital (E-Contract) & Pengingat Jatuh Tempo Sewa:
   - Buat modul app/contracts.py dan tabel additive public.lease_contracts + public.lease_renewals yang terhubung ke bookings, tenants, dan rooms.
   - Sediakan alur pembuatan ringkasan kontrak/tata tertib oleh pemilik, persetujuan & tanda tangan digital calon penghuni sebelum check-in, perhitungan end_date, pengajuan perpanjangan/checkout, serta job/endpoint trigger pengingat H-7 & H-3 jatuh tempo ke public.notifications dan email (app/mailer.py).
   - Sinkronkan di CariKostKita mobile app/ dengan canvas tanda tangan E-Contract, status masa berlaku kontrak, serta notifikasi pengingat jatuh tempo.

3. [Fitur K] Asisten Pencarian Kost Bahasa Natural & Ringkasan Pro-Kontra Ulasan:
   - Buat modul app/assistant.py yang menerjemahkan kalimat pencarian mahasiswa Pekanbaru menjadi query terstruktur ke tabel kosts nyata (menggunakan logika filter kompatibel dengan app/kosts.py, BUKAN jawaban karangan) serta merangkum poin pro/kontra dari data public.reviews yang sebenarnya ada.
   - Integrasikan antarmuka asisten secara non-intrusif di halaman /cari (Landing Page/) dan layar pencarian CariKostKita mobile app/ tanpa merusak filter pencarian v1.

Batasan Tim:
- Jangan ubah perilaku kolom dasar invoices/bookings yang dipakai laporan keuangan Ezar atau rincian biaya Iqbal; koordinasikan kontrak item tagihan melalui field/tabel tambahan yang bersih.
- Pastikan seluruh test v1 + unit test fitur A, B, K lolos dan Next.js build berhasil.
```

---

### C. Prompt Khusus — **Iqbal** (Fitur E, J)

```text
Gunakan Master Prompt Ekosistem CariKostKita v2.0 sebagai aturan dasar wajib.
Tugas saya (Iqbal) adalah merancang & mengimplementasikan 2 modul CariKostKita v2.0:

1. [Fitur E] Rincian Tagihan Utilitas & Kalkulator Biaya Hidup Kost:
   - Periksa skema public.kosts, public.invoices, dan modul app/owner_kms.py serta app/my_kost.py terlebih dahulu.
   - Buat tabel additive public.kost_fee_components (komponen biaya tetap/utilitas per kost seperti listrik, air, sampah, parkir) dan public.invoice_line_items (rincian item tagihan terhubung ke invoices.id).
   - Pastikan invoice lama v1 yang tidak memiliki baris di invoice_line_items tetap tampil normal tanpa error di web maupun Android.
   - Di frontend (Landing Page/) dan CariKostKita mobile app/, tambahkan pengelolaan komponen biaya di /pemilik (serta mode Pemilik APK) dan widget Kalkulator Total Biaya Bulanan (harga sewa + utilitas + estimasi ongkos ke kampus tujuan) di halaman detail kost.

2. [Fitur J] Indikator Lingkungan, Rute Halte Trans Metro Pekanbaru & Fasilitas Sekitar:
   - Buat modul backend app/landmarks.py serta tabel additive public.area_landmarks (kampus Pekanbaru, halte Trans Metro Pekanbaru, klinik/RS, minimarket, masjid, laundry beserta lat/lng) dan public.kost_landmark_distances.
   - Sediakan API publik untuk membaca daftar fasilitas terdekat & indikator lingkungan terkurasi pada suatu kost (manfaatkan perhitungan jarak Haversine yang sudah ada di repo), serta integrasikan tampilannya di peta/detail kost pada Landing Page/ dan peta CariKostKita mobile app/ tanpa memperlambat SSR beranda atau /cari.

Batasan Tim:
- Dilarang mengubah/menghapus field standar output _enrich_kost() di app/kosts.py atau kolom inti tabel invoices yang digunakan modul pembayaran Ihwal dan laporan Ezar.
- Pastikan seluruh test v1 + unit test fitur E, J lolos dan Next.js build berhasil.
```

---

### D. Prompt Khusus — **Ezar** (Fitur C, H, I)

```text
Gunakan Master Prompt Ekosistem CariKostKita v2.0 sebagai aturan dasar wajib.
Tugas saya (Ezar) adalah merancang & mengimplementasikan 3 modul CariKostKita v2.0:

1. [Fitur C] Rekomendasi Kost Cerdas (Weighted Scoring), Bandingkan Kost & Waitlist Kamar Penuh:
   - Buat modul app/recommendations.py dan tabel additive public.user_search_preferences serta public.kost_waitlists.
   - Implementasikan endpoint penghitung Skor Kecocokan (%) berbasis pembobotan multi-kriteria (jarak kampus tujuan di Pekanbaru, kesesuaian harga, fasilitas, rating) lengkap dengan penjelasan faktor skor.
   - Di frontend (Landing Page/) dan CariKostKita mobile app/, tambahkan mode Rekomendasi Cerdas (skor kecocokan %), fitur Bandingkan 2–3 Kost berdampingan (/cari atau /bandingkan), dan tombol "Kabari Jika Tersedia" saat status kost PENUH.
   - Kaitkan hook non-blocking yang aman pada perubahan status/kamar kost (app/owner_kosts.py / app/owner_rooms.py) untuk mengirim notifikasi in-app + email (app/mailer.py) ke pendaftar waitlist saat kamar kembali tersedia.

2. [Fitur H] Mesin Promo, Voucher Masuk Kuliah & Diskon Sewa Tahunan:
   - Buat modul app/vouchers.py dan tabel additive public.vouchers serta public.voucher_redemptions.
   - Sediakan endpoint CRUD voucher untuk Pemilik/Admin (dengan validasi RBAC ketat via app/auth.py) dan endpoint validasi/penerapan voucher saat pengajuan booking atau invoice di web maupun CariKostKita mobile app/, lengkap dengan batas kuota, masa aktif, dan minimal bulan sewa.

3. [Fitur I] Pembukuan Keuangan Pemilik, Catatan Pengeluaran Perbaikan & Ekspor Laporan:
   - Buat modul app/owner_ledger.py dan tabel additive public.kost_expenses (dapat ditautkan opsional ke kosts.id dan maintenance_tickets.id).
   - Hitung rekapitulasi arus kas (pemasukan dari invoices lunas, tunggakan, pengeluaran operasional/perbaikan, laba bersih, tingkat okupansi) hanya untuk properti milik pemilik yang login (ID owner selalu dari token), serta sediakan ekspor laporan CSV/PDF, halaman pembukuan di /pemilik, dan ringkasan keuangan di mode Pemilik CariKostKita mobile app/.

Batasan Tim:
- Pastikan hook waitlist tidak memblokir atau menggagalkan update kamar bila pengiriman email gagal (tangani secara aman dengan try/except + logging).
- Dilarang mengubah struktur dasar bookings/invoices/kosts milik v1.
- Pastikan seluruh test v1 + unit test fitur C, H, I lolos dan Next.js build berhasil.
```

---

### E. Prompt Khusus — **Galang** (Fitur D, F, G)

```text
Gunakan Master Prompt Ekosistem CariKostKita v2.0 sebagai aturan dasar wajib.
Tugas saya (Galang) adalah merancang & mengimplementasikan 3 modul CariKostKita v2.0:

1. [Fitur D] Ulasan Penghuni Terverifikasi (Verified Stay Review) & Skor Kepercayaan Pemilik:
   - Periksa app/reviews.py dan tabel public.reviews, public.tenants, serta public.bookings di DATABASE_SCHEMA.md terlebih dahulu.
   - Tambahkan kolom additive pada reviews (mis. is_verified_stay, tenant_id nullable, sub-rating kebersihan/keamanan/kesesuaian/respons) melalui file migrasi SQL.
   - Pastikan saat ulasan dibuat, server yang mengecek status tenants/bookings untuk menentukan flag is_verified_stay (bukan dari input klien), dan tampilkan badge "Penghuni Terverifikasi" serta skor kepercayaan pemilik di detail kost web maupun CariKostKita mobile app/ tanpa merusak ulasan v1 yang sudah ada.

2. [Fitur F] Slot Jadwal Survei Anti-Bentrok & Tiket QR Check-In Lokasi:
   - Periksa app/surveys.py dan tabel public.survey_requests terlebih dahulu.
   - Buat tabel additive public.owner_survey_slots dan tambahkan kolom nullable pada survey_requests (slot_id, qr_token, checked_in_at) agar pengajuan survei dari Android v1.0 yang tanpa slot_id tetap kompatibel.
   - Cegah pemesanan ganda pada slot yang sama, terbitkan token/QR survei saat dikonfirmasi pemilik, dan sediakan endpoint verifikasi QR Check-In di portal Pemilik (/pemilik), tampilan tiket QR di portal Pencari (/app), serta pemilih slot & pemindai/tampilan QR di CariKostKita mobile app/.

3. [Fitur G] Grup Patungan Kontrakan & Skor Kecocokan Roommate:
   - Periksa app/roommates.py, tabel public.roommate_posts, dan halaman Landing Page/app/app/roommate/ terlebih dahulu.
   - Tambahkan atribut preferensi gaya hidup roommate (secara additive/nullable) untuk menghitung skor kecocokan (%), lalu buat modul grup patungan kontrakan (tabel public.roommate_groups dan public.roommate_group_members) lengkap dengan kode undangan grup, kalkulator patungan biaya per anggota, integrasi UI di /app/roommate, dan fitur grup patungan di CariKostKita mobile app/.

Batasan Tim:
- Dilarang mengubah kolom existing reviews, survey_requests, atau roommate_posts dengan cara yang memecah kompatibilitas Android v1.0.
- Pastikan seluruh test v1 + unit test fitur D, F, G lolos dan Next.js build berhasil.
```
