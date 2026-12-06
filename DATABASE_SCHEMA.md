# Database Schema — CariKostKita PostgreSQL Production

Sistem menggunakan **PostgreSQL 16 (self-hosted VPS via Docker + PostgREST)** dengan primary key bertipe `BIGINT` (`bigint`) dan pengawasan akses berbasis RLS (`auth_user_links` / native HS256 JWT `app_user_id` & RPC `current_app_user_id()`).  
Catatan: file `CariKostKita mobile app/database_schema.sql` merupakan skema MySQL referensi historis awal (menggunakan nama kolom `nama_kost`, `alamat`, `harga`); backend FastAPI saat ini memetakan kedua format secara aman lewat `_enrich_kost()` di `app/kosts.py`.

---

## 1. Tabel Inti Platform

### `public.users`
| Kolom Penting | Tipe | Keterangan |
|---|---|---|
| `id` | `bigint` PK | ID unik pengguna internal (`app_user_id`) |
| `email` | `text` unique | Email terverifikasi/terdaftar |
| `name` | `text` | Nama tampilan pengguna |
| `role` | `text` | `user`, `owner`, `moderator`, `admin`, `developer`, `super_admin` |
| `password_hash` | `text` | Hash `bcrypt` untuk login native VPS |
| `no_hp` / `phone` / `whatsapp` | `text` | Kontak telepon / WhatsApp |
| `avatar_url`, `bio` | `text` | Profil pengguna |
| `is_active` | `boolean` | Status aktif / suspensi akun |
| `verification_status` | `text` | `NONE`, `PENDING`, `APPROVED`, `REJECTED`, `REVISION_REQUIRED` |
| `status` | `text` | Status kompatibilitas (`active`, `pending_owner`, `approved_owner`, dll) |
| `catatan_revisi`, `ktp_path`, `pengajuan_at` | `text` / `timestamptz` | Dokumen & catatan pengajuan pemilik |
| `auth_provider`, `created_at` | `text` / `timestamptz` | Penyedia login (`email`/`google`) & timestamp |

### `public.kosts`
| Kolom Penting | Tipe | Keterangan |
|---|---|---|
| `id` | `bigint` PK | ID listing kost |
| `owner_id` | `bigint` FK -> `users.id` | Pemilik properti |
| `name` | `text` | Nama kost (alias respon API: `nama_kost`) |
| `address` | `text` | Alamat lengkap (alias: `alamat`) |
| `province`, `city`, `district`, `village` | `text` | Wilayah administratif (alias: `provinsi`, `kota`, `kecamatan`, `kelurahan`) |
| `description` | `text` | Deskripsi kost (alias: `deskripsi`) |
| `no_whatsapp` | `text` | Kontak WhatsApp properti |
| `gender_type` | `text` | `PUTRA`, `PUTRI`, `CAMPUR` (alias: `tipe_kost`) |
| `price_min`, `price_max` | `numeric` | Rentang harga sewa per bulan |
| `total_kamar`, `kamar_tersedia` | `integer` | Kuota kamar total & tersedia |
| `thumbnail_url`, `image_urls` | `text` / `jsonb`/`text[]` | Foto sampul & galeri foto |
| `facilities` | `jsonb`/`text[]` | Daftar fasilitas (alias: `fasilitas`) |
| `latitude`, `longitude` | `double precision` | Koordinat OpenStreetMap |
| `status` | `text` | `TERSEDIA`, `PENUH`, `TIDAK_AKTIF` |
| `verification_status` | `text` | `PENDING`, `APPROVED`, `REJECTED`, `REVISION_REQUIRED` |
| `rating_avg`, `rating_count` | `numeric` / `integer` | Agregat ulasan |
| `rules` | `jsonb`/`text[]` | Peraturan kost (opsional/kontrak sewa) |
| `created_at`, `updated_at` | `timestamptz` | Jejak waktu |

### `public.rooms`
- `id` (PK), `kost_id` (FK -> `kosts.id`), `name`, `room_type`, `price`, `status` (`TERSEDIA`, `TERISI`, `BOOKING`, `MAINTENANCE`), `created_at`.

### `public.favorites`
- `id` (PK), `user_id` (FK -> `users.id`), `kost_id` (FK -> `kosts.id`), `created_at`.

### `public.chats` & `public.messages`
- `chats`: `id` (PK), `kost_id` (FK -> `kosts.id`), `user_id` (FK -> `users.id`), `owner_id` (FK -> `users.id`), `last_message`, `last_message_at`, `created_at`.
- `messages`: `id` (PK), `chat_id` (FK -> `chats.id`), `sender_id` (FK -> `users.id`), `message`, `is_read`, `created_at`.

### `public.bookings` & `public.invoices`
- `bookings`: `id`, `kost_id`, `room_id`, `pencari_id`, `owner_id`, `check_in_date`, `duration_months`, `monthly_price`, `deposit_amount`, `total_amount`, `status` (`MENUNGGU_KONFIRMASI`, `MENUNGGU_PEMBAYARAN`, `MENUNGGU_VERIFIKASI`, `LUNAS`, `DITOLAK`, `DIBATALKAN`, `SELESAI`), `notes`, `owner_note`, `created_at`, `updated_at`.
- `invoices`: `id`, `booking_id`, `tenant_id`, `kost_id`, `room_id`, `pencari_id`, `owner_id`, `invoice_number`, `amount`, `due_date`, `payment_method`, `payment_proof_url`, `payment_note`, `status` (`BELUM_BAYAR`, `MENUNGGU_VERIFIKASI`, `LUNAS`, `DITOLAK`, `KADALUARSA`), `paid_at`, `verified_by`, `verified_at`, `created_at`, `updated_at`.

### Tabel Operasional Lainnya
- `reviews`: `id`, `kost_id`, `user_id`, `nama_user`, `rating` (1-5), `komentar`/`review_text`, `created_at`.
- `survey_requests`: `id`, `kost_id`, `pencari_id`, `owner_id`, `jadwal`, `catatan`, `status` (`MENUNGGU`, `DIKONFIRMASI`, `DITOLAK`, `DIBATALKAN`, `SELESAI`), `alasan`, `created_at`, `updated_at`.
- `owner_verification_applications`: `id`, `user_id`, `submission_note`, `status` (`PENDING`, `APPROVED`, `REJECTED`, `REVISION_REQUIRED`), `review_note`, `reviewed_by`, `reviewed_at`, `created_at`, `updated_at`.
- `notifications` & `fcm_tokens`: notifikasi in-app per `user_id` (`title`, `message`, `type`, `is_read`, `data`, `created_at`) dan token push perangkat.
- `tenants` & `maintenance_tickets`: modul KMS pemilik kost & penghuni aktif (`/my-kost`).
- `reports`, `user_reports`, `user_blocks`: pelaporan listing, laporan chat, & pemblokiran pengguna.
- `advertisements`, `platform_settings`, `activity_logs`, `app_events`, `crash_reports`, `roommate_posts`.

---

## 2. Diagram Relasi Ringkas

```mermaid
erDiagram
    users ||--o{ kosts : owns
    users ||--o{ favorites : saves
    users ||--o{ chats : participates
    users ||--o{ bookings : books
    users ||--o{ owner_verification_applications : applies
    users ||--o{ notifications : receives
    kosts ||--o{ rooms : contains
    kosts ||--o{ favorites : saved_in
    kosts ||--o{ reviews : reviewed_on
    kosts ||--o{ survey_requests : scheduled_for
    kosts ||--o{ bookings : reserved_in
    kosts ||--o{ reports : reported_in
    bookings ||--o{ invoices : bills
    chats ||--o{ messages : contains
```
