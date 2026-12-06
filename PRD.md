# PRD --- CariKostKita API

**Versi:** 1.0 \| **Status:** Draft implementasi

## Ringkasan

API bersama untuk aplikasi Android Java, landing page Next.js, dan
dashboard admin. Backend menggunakan FastAPI di Vercel; Supabase A untuk
database utama dan Supabase B untuk file Storage.

## Tujuan

1.  Mengurangi ketergantungan pada Laravel di shared hosting.
2.  Menyediakan REST API HTTPS konsisten.
3.  Mempertahankan data dan aturan bisnis yang ada.
4.  Menerapkan authentication, authorization, validasi, dan RLS.
5.  Menghindari dummy data pada produksi.

## Aktor

-   **Pencari:** mencari kost, melihat detail, mengelola profil/favorit,
    menggunakan chat jika tersedia.
-   **Pemilik:** mengelola listing miliknya dan gambar, mengikuti alur
    verifikasi yang sudah ada.
-   **Admin:** moderasi pemilik/listing dan fitur pengaturan yang sudah
    disepakati.
-   **Developer/internal:** akses internal jika memang diperlukan, bukan
    role publik dengan akses universal.

Role di atas harus dicocokkan dengan implementasi aktual. Jangan percaya
role dari request body.

## Ruang lingkup

### P0 --- fondasi

-   Health endpoint.
-   Environment configuration.
-   Error handling aman dan logging tanpa secret.
-   Pydantic request/response models.
-   OpenAPI docs dan tes dasar.

### P1 --- inti

-   Verifikasi token sesuai sistem autentikasi aktual.
-   Profil pengguna.
-   Daftar/detail kost dengan pagination.
-   Pembuatan/perubahan listing oleh pemilik dengan ownership check.
-   Integrasi Storage melalui flow yang aman.

### P2 --- fitur lanjutan

-   Favorit, chat, notifikasi, approval admin, banner/iklan, dan
    pengaturan aplikasi---hanya jika schema serta kebutuhan aktual
    mengonfirmasi fitur tersebut.

## Non-fungsional

-   HTTPS.
-   RLS tetap aktif.
-   Secret hanya di environment backend.
-   Respons error tidak membocorkan stack trace, SQL, host, atau
    kredensial.
-   Pagination dan batas maksimum hasil.
-   Perhatikan batas runtime, payload, dan eksekusi Vercel Functions.

## Migrasi

1.  Audit schema Supabase dan endpoint Laravel.
2.  Petakan endpoint lama ke endpoint baru.
3.  Implementasikan satu kelompok endpoint pada satu waktu.
4.  Uji endpoint baru tanpa menghapus Laravel.
5.  Alihkan klien satu per satu.
6.  Siapkan rollback dan hentikan Laravel hanya setelah semua klien
    terverifikasi.

## Kriteria sukses

-   Deploy Vercel berhasil.
-   Data API membaca project database yang benar.
-   Storage memakai project yang benar.
-   Role dan RLS diuji.
-   Android, landing page, dan admin menggunakan base URL yang
    disepakati.
-   Tidak ada secret di repo atau bundle klien.
