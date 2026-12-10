# Spesifikasi REST API Awal

**Catatan:** rancangan ini bukan klaim bahwa semua tabel/fitur sudah
ada. Cocokkan dengan schema Supabase produksi dan perilaku aplikasi aktual
sebelum implementasi.

## Status implementasi saat ini

**Batas produksi penting:** pemeriksaan PostgREST tanpa membaca record
menunjukkan ID domain di `users`, `kosts`, `favorites`, `chats`, dan `messages`
berperilaku sebagai integer signed 64-bit, sementara Supabase Auth memberi UUID.
Migration `20261007_auth_identity_bridge.sql` menyiapkan mapping eksplisit dan
policy RLS berbasis bigint; migration ini masih lokal dan belum diterapkan ke
Supabase. Endpoint privat kini meminta ID dari RPC bridge dan gagal-tertutup
(`409 IDENTITY_LINK_REQUIRED` atau `503 IDENTITY_BRIDGE_UNAVAILABLE`) sampai
mapping tersedia. Tes fixture bukan bukti migration production telah diterapkan.
`GET /api/v1/me` tetap mengembalikan identitas Auth tanpa membaca tabel domain.

Kontrak yang benar-benar aktif dan terlihat di `/docs`:

- `GET /health` — publik, liveness layanan.
- `GET /settings` — publik, nomor WhatsApp landing page.
- `GET /latest-release` — publik, URL APK aktif.
- `GET /api/v1/me` — memerlukan `Authorization: Bearer <Supabase access token>`;
  memverifikasi identitas melalui Supabase Auth.
- Auth adapter: `POST /api/v1/auth/login|signup|refresh|google|recover`,
  `GET /api/v1/auth/authorize|user`, `PUT /api/v1/auth/password`, and
  `POST /api/v1/auth/logout`. Credentials are forwarded only to fixed Supabase
  Auth operations; provider errors are sanitized and OAuth/recovery redirects
  are allowlisted.
- `GET /api/v1/kost` dan `GET /api/v1/kost/{kost_id}` — hanya listing aktif
  berstatus `APPROVED`; paginasi dibatasi maksimal 100 baris.
- `POST /api/v1/analytics/events` menerima salah satu event produk yang
  di-allowlist dan `kost_id` opsional. Bearer token (bila dikirim) diverifikasi;
  `user_id` diturunkan dari identity bridge bigint dan tidak dapat ditentukan
  oleh klien. Akun Auth yang belum tertaut ditolak; UUID Auth tidak ditulis ke
  kolom domain numeric. Guest event memakai anon client dan tetap tunduk pada
  RLS Supabase. Policy least-privilege memerlukan migration lokal
  `20261020_analytics_events_fastapi.sql` setelah identity bridge; fixture SQL
  guest/authenticated/admin/moderator lulus pada PGlite terisolasi, tetapi belum
  diterapkan atau diuji pada Supabase production. Belum ada
  fallback server bila API merespons selain `404`.
- `GET /api/v1/favorites`, `POST /api/v1/favorites/{kost_id}`, dan
  `DELETE /api/v1/favorites/{kost_id}` — terikat ke identitas JWT dan memakai
  client Supabase terpisah per request agar token pengguna tidak tercampur.
- `POST /api/v1/admin/auth/login`, `GET /api/v1/admin/auth/user`, dan
  `POST /api/v1/admin/auth/logout` — akses hanya untuk role tepercaya
  `developer`/`admin`/`moderator`; `developer` dipetakan ke `super_admin`.
  Role `marketing` sengaja ditolak karena belum ada di schema/migrasi tepercaya.
  `POST /api/v1/admin/auth/password` memverifikasi password lama lewat Auth
  password grant, memperbarui kredensial pengguna yang sedang login, lalu
  mencabut hanya sesi verifikasi lokal sementara; endpoint ini tidak memakai `db.json`.
  Logout normal menggunakan scope `local`; `POST
  /api/v1/admin/auth/sessions/revoke-others` menggunakan scope `others` dan
  mempertahankan sesi perangkat aktif. API tidak menampilkan atau mencabut
  sesi individual. Pencabutan refresh token tidak membatalkan JWT access token
  yang sudah diterbitkan; token tersebut tetap berlaku sampai waktu `exp`.

`GET|PUT|PATCH /api/v1/me/profile` membaca/mengubah profil melalui ID bigint
yang dikembalikan bridge dan RLS. `PUT` memanggil `provision_app_user`: akun
baru dengan email terverifikasi dibuat dengan role awal `user`; akun legacy
yang sudah memiliki email di tabel `users` wajib ditautkan manual, tidak pernah
dicocokkan otomatis berdasarkan email. Response memetakan kolom database `name` menjadi
`nama` untuk kompatibilitas klien. Field yang dapat diubah hanya `nama`,
`no_hp`, `bio`, dan `avatar_url`; role, status akun, dan verifikasi tidak bisa
diubah melalui endpoint ini. Respons profil juga memproyeksikan `catatan_revisi`
agar klien dapat menampilkan instruksi verifikasi tanpa query profil langsung.
Admin-Gue memakai operasi profil sendiri melalui BFF; email login tetap
read-only. BFF membedakan route FastAPI yang belum tersedia dari
`PROFILE_NOT_FOUND`; fallback lokal hanya berlaku pada route 404 yang memang
belum terpasang, bukan saat identity bridge, RLS, atau database menolak request.

`POST /api/v1/me/owner-verification` menerima `submission_note` saja. RPC
menurunkan pengguna dari `current_app_user_id()`, menyimpan permohonan ke tabel
terpisah yang dibatasi RLS, dan menetapkan status `PENDING` hanya untuk akun
aktif yang memenuhi syarat. ID pengguna, role, dan status tidak diterima dari
klien. Perlu migration `20261015_owner_verification_fastapi.sql` setelah
identity bridge; migration ini sudah lolos uji PGlite lokal dan belum diterapkan
di production.

Antrean moderasi pemilik tersedia pada `GET /api/v1/admin/owner-verifications`
(filter `status`, pagination) dan `PATCH /api/v1/admin/owner-verifications/{application_id}`
dengan status `APPROVED`, `REJECTED`, atau `REVISION_REQUIRED`. Jalur ini hanya
untuk staf tepercaya, menyimpan keputusan lewat RPC transaksional, dan tidak
menerima ID pemohon/role dari payload. UI Admin-Gue kini memiliki menu antrean
FastAPI tersendiri; halaman pemilik legacy tetap memakai fallback lamanya.
Migration owner-verification telah lolos fixture PGlite lokal, tetapi belum
diterapkan ke Supabase production, sehingga antrean ini belum siap digunakan
sebelum migration diterapkan dan diuji dengan akun staf production.

`GET /api/v1/me/contacts/{user_id}` mengembalikan nama, role, avatar, dan waktu
bergabung dari tabel `users` memakai JWT pemanggil; policy RLS membatasi hasil
ke identitas sendiri, staf, atau peserta chat. `GET /api/v1/public/owners/{owner_id}`
memakai RPC security-definer yang hanya memproyeksikan field tampilan pemilik
aktif dengan kost approved; email dan nomor telepon tidak pernah dikembalikan.

`GET /api/v1/favorites/{kost_id}` juga tersedia untuk mengecek satu favorit
pengguna aktif; identitas berasal dari bearer token, bukan `user_id` klien.

`GET /api/v1/me/owner-kosts?page=1&page_size=100` mengembalikan proyeksi status
listing milik pemanggil saja (`id`, `name`, `status`, `verification_status`,
`created_at`). `owner_id` berasal dari identity bridge, tidak menerima ID
pemilik dari query/body, paginasi dibatasi 100 baris, dan RLS tetap berlaku.
Android memakai direct PostgREST hanya jika FastAPI membuktikan route ini belum
tersedia (404 generik); fallback juga meminta ID bigint via RPC bridge.

`POST /api/v1/me/owner-kosts/{kost_id}/resubmit` mengajukan ulang listing
`REJECTED` atau `REVISION_REQUIRED` milik owner aktif. ID kost divalidasi sebagai
bigint; actor/owner diturunkan oleh RPC identity bridge dan role `owner` wajib.
Migration `20261022_owner_kost_resubmit_fastapi.sql` diperlukan sebelum route
ini dapat digunakan; migration/assertion lulus PGlite bersama identity bridge
tetapi belum dijalankan pada production. Android mencoba RPC UUID lama hanya
jika route belum ada (404), bukan saat auth, ownership, atau database gagal.

`PATCH /api/v1/me/owner-kosts/{kost_id}/status` hanya menerima `TERSEDIA` atau
`PENUH` dan hanya dapat mengubah listing milik owner aktif. Identity, ownership,
dan pembaruan atomik ditegakkan oleh RPC; Android memakai write langsung hanya
untuk kompatibilitas deployment yang belum memiliki route (404). Migration
`20261023_owner_kost_status_fastapi.sql` harus diterapkan terlebih dahulu;
migration/assertion sudah lulus PGlite bersama identity bridge, belum diuji
pada Supabase production.

`GET /api/v1/me/owner-stats/favorites` mengembalikan jumlah favorite pada kost
milik owner aktif. Endpoint tidak menerima owner ID; RPC memperoleh ID bigint
dari identity bridge dan menolak role selain `owner`. Migration
`20261021_owner_favorite_count_fastapi.sql` menambahkan RPC bridge-safe dan
wrapper nama lama. Migration/assertion owner/non-owner lulus PGlite terisolasi;
belum diterapkan atau diuji pada Supabase production.

Endpoint privat berikut telah diimplementasikan memakai mapping bigint dan
JWT pengguna, tetapi jangan dipakai pada production sebelum migration bridge/RLS
diterapkan dan diuji dengan akun terautentikasi.

Admin read-only awal didefinisikan pada `GET /api/v1/admin/kosts` dan
`GET /api/v1/admin/kosts/{kost_id}`. Keduanya memerlukan role aktif
`developer`/`admin`/`moderator`, lalu query database tetap memakai JWT pengguna
dan mengikuti RLS. Respons memakai kolom schema `kosts` aktual; endpoint ini
belum menggantikan seluruh kontrak BFF Admin-Gue. Validasi role mengambil ID
bigint dari identity bridge dan memerlukan akun admin yang ditautkan.

`PATCH /api/v1/admin/kosts/{kost_id}/status` khusus developer/admin aktif dan
hanya menerima `TERSEDIA` atau `PENUH`, sesuai aksi yang tersedia pada panel
Admin Android. RPC mengambil actor dari identity bridge, mengunci listing,
mengubah status, dan mencatat status sebelum/sesudah secara atomik. Migration
`20261024_admin_kost_status_fastapi.sql` beserta assertion role dan audit lulus
PGlite pada fixture bigint; belum diterapkan atau diverifikasi pada production.
Android hanya kembali ke write Supabase lama bila route tidak tersedia (404).

Direktori moderasi pengguna didefinisikan pada `GET /api/v1/admin/users` dan
`GET /api/v1/admin/users/{user_id}`. Field response dibatasi ke identitas,
kontak dasar, bio, catatan revisi, role, status aktif/verifikasi, dan waktu pembuatan; filter role
dan status hanya menerima nilai yang didukung; akses admin menunggu identity
bridge diterapkan dan role tepercaya tertaut. Route baca mewajibkan
admin/developer aktif; moderator ditolak sebelum query direktori. PATCH tetap
menggunakan gate staf karena Android moderator dapat menangguhkan akun; RPC
tetap memutuskan kewenangan tiap aksi.

`PATCH /api/v1/admin/users/{user_id}` menerima tepat satu perubahan: `role`
(`user` atau `moderator`, hanya super admin) atau `is_active` (staff aktif
untuk target non-staff), serta `reason` opsional. Actor selalu berasal dari
identity bridge/token, bukan body. RPC `admin_moderate_user` mengunci target,
membatasi self/staff moderation, dan menulis riwayat secara atomik ke tabel
privat `app_private.admin_user_actions`. Android hanya memakai write legacy
sebagai kompatibilitas bila route FastAPI belum tersedia (404); kegagalan auth,
network, atau database tidak diturunkan menjadi write fallback. Migration
`20261017_admin_user_moderation.sql` belum dijalankan pada production.

`GET /api/v1/admin/overview` menyediakan agregat head-count untuk users, kosts,
dan reports. Query hanya menerima admin/developer aktif dari profil tepercaya,
memakai JWT terverifikasi serta RLS, tidak
mengambil record atau mengubah data. Respons memberi scope
`visible_to_authenticated_staff_under_rls`; angka bukan total global bila
policy membatasi baris. Admin-Gue menyediakan menu Ringkasan · FastAPI terpisah;
dashboard legacy dan statistik periodiknya tidak diganti.

`GET /api/v1/admin/analytics/crashes?days=7` mengembalikan jumlah crash saja
untuk rentang 1–365 hari, memakai JWT admin/developer aktif dan RLS (moderator
ditolak). Endpoint tidak memilih,
mengirim, atau mengungkap isi pesan maupun stack trace.

Android mengirim crash melalui `POST /api/v1/me/crash-reports` dengan sesi
terautentikasi. Body hanya menerima `app_version`, `platform=android`,
`error_message`, `stack_trace` (maksimum 20.000 karakter), dan `device_info`;
`device_info` adalah objek JSONB terbatas pada manufacturer, model, dan
os_version. Actor numerik diperoleh dari identity bridge, bukan body. Insert tidak
mengembalikan stack trace. Route bergantung pada migration RLS
`20261019_crash_reports_fastapi.sql`; identity bridge + migration + assertion
lulus pada fixture PGlite terisolasi, tetapi belum diterapkan atau diuji di
production.

`GET /api/v1/admin/analytics/funnel?days=30` menghitung event allowlist
`search`, `view_detail`, `chat_start`, `survey_request`, dan `favorite_add`
dengan JWT admin/developer aktif + RLS, tanpa RPC berprivilege atau data per pengguna.
Admin-Gue kini memiliki menu Analitik · FastAPI terpisah yang menggabungkan
agregat event dan jumlah crash; event dihitung sebagai kejadian, bukan konversi
unik. Statistik lama tetap ada karena metrik pertumbuhan, wilayah, dan iklan
belum memiliki kontrak FastAPI setara.

`GET /api/v1/admin/ads` menyediakan inventaris iklan read-only dengan filter
judul/status aktif dan pagination terbatas. Endpoint hanya memilih kolom dasar
yang sudah tercatat pada audit schema, memakai JWT staf serta RLS. Mutasi belum
dibuka karena role `marketing`, platform/posisi iklan, dan policy tabel belum
terverifikasi; Admin-Gue menampilkan layar FastAPI terpisah tanpa mengganti
pengelolaan iklan legacy.

Antrian laporan admin tersedia di `GET /api/v1/admin/reports` dengan filter
status, kost, pelapor, dan pagination. `PATCH /api/v1/admin/reports/{report_id}`
menerima keputusan `DITINJAU`, `SELESAI`, atau `DITOLAK` dan `admin_action`.
RPC menurunkan moderator dari JWT, mengunci laporan, memperbarui status serta
menulis riwayat tindakan secara atomik; klien tidak dapat mengubah actor atau
menulis riwayat langsung. Queue memproyeksikan nama kost/pelapor yang aman dan
catatan moderasi terbaru untuk staf melalui RPC terpisah. Migration
`20261016_admin_report_moderation.sql` lulus fixture lokal. Admin-Gue menyediakan menu Laporan · FastAPI terpisah
untuk menggunakan queue/review baru; halaman laporan legacy dan fallback-nya
tetap dipertahankan selama validasi. Migration belum diterapkan di production.

Rute chat tersedia pada `GET|POST /api/v1/chats`,
`GET /api/v1/chats/{chat_id}`, `GET|POST /api/v1/chats/{chat_id}/messages`,
dan `PATCH /api/v1/chats/{chat_id}/read`. Semua memerlukan bearer token dan
identity bridge. `GET /api/v1/chats` menerima filter opsional `kost_id` dengan
pagination. Partisipan/pengirim diturunkan dari identitas server dan relasi
kost, bukan dari ID yang dikirim klien. Pembacaan/penulisan tetap memakai JWT
pengguna dan bergantung pada RLS. Rute ini belum aman dipakai di production
sampai migration bridge/RLS diterapkan dan diuji dengan akun terautentikasi.
`GET /api/v1/me/unread-messages` menghitung `messages.is_read=false` untuk
pengirim selain pengguna aktif dan mengembalikan satu preview terbaru; query
count dan preview sama-sama dibatasi oleh JWT/RLS peserta. Schema produksi tidak
memiliki unread counters; Android memakai endpoint ringkasan ini untuk
notifikasi polling. Realtime belum tersedia.

`POST /api/v1/reports` menerima `{kost_id, reason, description}`. `reporter_id`
selalu berasal dari identity bridge, dan `kost_id` harus merujuk listing yang
bisa dibaca oleh JWT pengguna. Route menggunakan kolom `reports.reason` dan
`reports.description` yang sudah diverifikasi pada schema produksi. Endpoint
ini hanya menggantikan pengiriman laporan dari Android; daftar/moderasi laporan
Admin masih belum memiliki adapter FastAPI.

`GET|POST|DELETE /api/v1/me/blocks/{other_user_id}` membaca dua arah relasi,
membuat blokir, atau menghapus blokir milik pemanggil. `blocker_id` diturunkan
dari identity bridge; self-block ditolak; policy RLS mengizinkan penghapusan
hanya oleh pihak yang membuat blokir. Klien Android sudah diarahkan ke endpoint
ini secara lokal, menunggu migration/RLS dan build terverifikasi.

Inventaris lengkap pemanggilan API pada Admin-Gue, Landing Page, dan aplikasi
Android tersedia di [`docs/CLIENT_API_AUDIT.md`](docs/CLIENT_API_AUDIT.md).

## Landing settings (CMS)

Konten Landing Page disimpan di satu tabel `platform_settings` dengan baris
`key = 'landing_settings'`. Satu-satunya jalur tulis dan baca adalah fungsi
`SECURITY DEFINER` `set_platform_settings(jsonb)` / `get_platform_settings()`;
`users.bio` tidak lagi dipakai sebagai fallback.

- `GET /api/v1/admin/settings` — konfigurasi platform untuk dashboard.
 butuh bearer token dengan role tepercaya. Gagal `503
  SETTINGS_STORE_UNAVAILABLE` bila store durable tidak terjangkau, supaya
  dashboard tidak menampilkan default seolah-olah CMS kosong.
- `PATCH /api/v1/admin/settings` — upsert konten. Butuh role `admin`/
  `super_admin`. Bila penyimpanan durable gagal, respons `503
  SETTINGS_PERSISTENCE_UNAVAILABLE` dan perubahan **tidak** dianggap
  tersimpan. Berhasil: `{success, data, revision, updated_at, changed_keys,
  persistence, realtime}`.
  `persistence.revision_durable` menandai apakah revisi dipatok sequence
  database.
- `GET /api/v1/public/settings` — konfigurasi publik untuk Landing Page.
  Wajib `Cache-Control: no-store` dan `ETag: W/"landing-settings-<revision>"`.
  Payload memuat `revision`, `updated_at`, dan `settings_source`
  (`database` | `memory` | `unavailable` | `defaults`).
- `GET /api/v1/public/settings/version` — pointer revisi ringan untuk
  fallback polling.
- `GET /api/v1/public/settings/realtime` — wiring Realtime untuk browser:
  nama channel/event, tabel yang dipublish, revisi, dan — hanya bila key
  database terbukti ber-role JWT `anon` — `supabase_url` +
  `supabase_anon_key`. Key `service_role` tidak pernah dilayani.
- `GET /api/v1/public/settings/ads` — iklan aktif (read-only).

Revisi hanya boleh berasal dari sequence database
(`landing_settings_rev_seq`). API tidak pernah membuat counter per-instance:
dua instance Vercel dapat memiliki angka yang sama dan membuat landing
salah mengabaikan konten yang lebih baru.

## Aturan

-   Base URL production: `https://carikostkitafastapi.vercel.app`.
-   Endpoint privat memakai `Authorization: Bearer <access_token>`.
-   Jangan menaruh token dalam query string.
-   Jangan mengembalikan record database mentah jika ada kolom internal.
-   Semua tabel/kolom harus diverifikasi terlebih dahulu.

## Health

  ------------------------------------------------------------------------------
  Method            Path                     Akses             Tujuan
  ----------------- ------------------------ ----------------- -----------------
  GET               `/health`                Publik            Status API tanpa
                                                               detail internal

  GET               `/health/dependencies`   Internal atau     Tes dependency
                                             tidak             tanpa membocorkan
                                             dipublikasikan    host/key
  ------------------------------------------------------------------------------

## Profil

  Method   Path           Akses   Tujuan
  -------- -------------- ------- ----------------------------------
  GET      `/api/v1/me`          Login   Identitas auth terverifikasi
  GET      `/api/v1/me/profile`  Login   Profil pengguna aktif sendiri
  PUT      `/api/v1/me/profile`  Login   Provision profil sendiri
  PATCH    `/api/v1/me/profile` Login   Ubah field profil yang diizinkan

## Kost

  --------------------------------------------------------------------------------------
  Method            Path                             Akses             Tujuan
  ----------------- -------------------------------- ----------------- -----------------
  GET               `/api/v1/kost`                   Publik sesuai     Listing publik
                                                     policy            dengan pagination

  GET               `/api/v1/kost/{kost_id}`         Publik sesuai     Detail listing
                                                     policy            

  POST              `/api/v1/owner/kost`             Pemilik           Buat listing

  PATCH             `/api/v1/owner/kost/{kost_id}`   Pemilik +         Ubah listing
                                                     ownership         sendiri

  GET               `/api/v1/owner/kost`             Pemilik           Listing milik
                                                                       sendiri
  --------------------------------------------------------------------------------------

Filter dan status publikasi mengikuti kolom aktual. Jangan tampilkan
listing pending jika aturan produk mensyaratkan approval.

## Favorit

-   `GET /api/v1/favorites`
-   `GET /api/v1/favorites/availability`
-   `GET /api/v1/me/owner-stats/favorites`
-   `POST /api/v1/favorites/{kost_id}`
-   `DELETE /api/v1/favorites/{kost_id}`

Semua data favorit harus terikat pada identitas terverifikasi.
`GET /api/v1/favorites/availability` hanya memeriksa kost yang difavoritkan
oleh pengguna aktif dan terlihat di bawah JWT/RLS; `is_available` hanya true
untuk listing `APPROVED` dengan `status=TERSEDIA`. Kolom `kamar_tersedia` tidak
digunakan karena tidak ada pada schema production yang diverifikasi.
Statistik favorit pemilik diturunkan dari identity bridge dan memerlukan
migration `20261021_owner_favorite_count_fastapi.sql`.

## Laporan pengguna

- `POST /api/v1/me/user-reports/{chat_id}` menerima `reported_user_id`, `reason`, dan `details` opsional.
- `reporter_id` selalu diturunkan dari identitas yang terhubung ke bearer token; field tersebut tidak diterima dari klien.
- Server memastikan `chat_id` memang percakapan antara pelapor dan pengguna yang dilaporkan. Produksi `user_reports` tidak memiliki kolom `chat_id`, jadi ID percakapan hanya dipakai untuk validasi dan tidak disimpan.
- Migrasi `20261012_user_reports_fastapi.sql` membatasi insert langsung melalui RLS ke pasangan yang memiliki percakapan. Baca/perubahan laporan tetap menjadi akses admin yang terpisah.

## Survei

- `GET /api/v1/surveys?scope=seeker|owner|all&kost_id=...` — hanya data yang RLS izinkan untuk identitas terverifikasi.
- `POST /api/v1/surveys` — menerima `kost_id`, `jadwal` (ISO-8601 dengan zona waktu), dan `catatan` opsional. API menurunkan ID pencari/pemilik dan hanya menerima kost aktif yang disetujui.
- `PATCH /api/v1/surveys/{survey_id}` — menerima transisi status; aturan participant dan transisi ditegakkan ulang oleh RLS/trigger.
- `GET /api/v1/surveys/eligibility/{kost_id}` — cek kelayakan ulasan dari survei selesai tanpa mengekspos ID akun klien.

### Feature F - slot and QR check-in

- `GET /api/v1/surveys/slots?kost_id=...` — daftar slot aktif di masa depan untuk kost yang dapat diakses pemanggil.
- `POST /api/v1/surveys/slots` — pemilik membuat slot dengan `kost_id`, `starts_at`, dan `ends_at`; kepemilikan kost diturunkan dari JWT.
- `PATCH /api/v1/surveys/slots/{slot_id}` — pemilik mengaktifkan/menonaktifkan slotnya sendiri dengan `is_active`.
- `POST /api/v1/surveys` juga menerima `slot_id` opsional. Saat diberikan, server mengambil jadwal dari slot; klien v1 tetap dapat mengirim `jadwal` tanpa slot.
- `POST /api/v1/surveys/check-in` menerima `qr_token`. Hanya pemilik survei terkonfirmasi yang dapat memakai token sekali untuk menyetel `checked_in_at`.

QR token dibuat server-side saat pemilik mengonfirmasi survei berbasis slot. `slot_id`, `qr_token`, `qr_issued_at`, dan `checked_in_at` bersifat additive/nullable sehingga respons dan data v1 tetap kompatibel.

Migration `20261013_surveys_fastapi.sql` menambah kolom jadwal/catatan/alasan yang hilang pada schema produksi dan mengatur grants, pasangan peserta, blokir, serta transisi status. Pastikan semua klien pembaca survei telah memakai API sebelum migration diterapkan; migration identity bridge menutup akses tabel di antara tahap migration.

## Ulasan

- `GET /api/v1/reviews/{kost_id}` — menampilkan rating dan komentar saja untuk kost yang approved/aktif.
- `PUT /api/v1/reviews/{kost_id}` — upsert rating 1–5 dan komentar opsional; perlu bearer token dan survei selesai. ID pengguna serta nama tampilan diambil server-side.

### Feature D - verified stay review

- `GET /api/v1/reviews/{kost_id}/eligibility` mengecek booking `LUNAS` milik caller; ID pengguna selalu berasal dari token.
- `PUT /api/v1/reviews/{kost_id}` menerima sub-rating opsional `cleanliness_rating`, `safety_rating`, `accuracy_rating`, dan `owner_response_rating` (1-5). Server menentukan `tenant_id` dan `is_verified_stay`, bukan klien.
- Respons publik dapat memuat badge verified stay dan agregat `owner_trust_score` tanpa mengekspos booking, invoice, tenant, atau `user_id`.

Mutation dilakukan melalui RPC `submit_app_review`; tabel tidak memberi klien akses langsung untuk INSERT/UPDATE, dan output tidak mengandung `user_id`. Migration `20261014_reviews_fastapi.sql` menambahkan kolom display yang belum ada dan trigger agregat rating.

## Storage

- `POST /api/v1/me/avatar` — unggah JPEG maksimal 5 MB ke bucket publik
  `kost-images`. Path objek dibuat server di bawah folder Auth UUID pemilik;
  permintaan diteruskan memakai JWT pengguna agar policy Storage tetap berlaku.
  Route ini tidak memakai service-role. Jika proyek Storage berbeda dari proyek
  Auth/database, endpoint menolak dengan `503 STORAGE_AUTH_PROJECT_MISMATCH`;
  JWT pengguna tidak diteruskan lintas proyek. Probe terbaru juga belum menemukan
  bucket `kost-images` pada proyek yang dikonfigurasi, jadi upload belum siap
  production. Aplikasi Android hanya memakai upload langsung lama jika
  deployment FastAPI belum memiliki route (404).

-   `POST /api/v1/storage/upload-url` --- hanya jika signed-upload flow
    dipilih.
-   `GET /api/v1/storage/read-url` --- hanya bila signed read URL
    diperlukan.

Bucket, MIME type, ukuran, path, dan masa berlaku ditentukan setelah
audit project Storage B.

## Admin

- `GET /api/v1/admin/activity-logs?page=1&page_size=100` — log terbaru yang
  terlihat staff melalui RLS; maksimal 500 baris per halaman dan mengembalikan
  jumlah total jika PostgREST menyediakan exact count.
- `GET /api/v1/admin/search?q=...` — pencarian global terbatas pada kost,
  pengguna/pemilik, dan laporan yang terlihat oleh staff melalui JWT + RLS.
  Hasil mengarahkan panel ke direktori FastAPI yang sesuai. Tidak memakai
  service-role key dan mengembalikan `503 DATA_UNAVAILABLE` jika sumber data
  tidak dapat diverifikasi.

### Hapus listing kost

`DELETE /api/v1/admin/kosts/{kost_id}` dan
`POST /api/v1/admin/kosts/bulk-delete` menghapus listing beserta seluruh
baris turunannya (pesan percakapan, percakapan, kamar, foto, favorit,
ulasan, laporan, survei).

Butuh role `admin`/`super_admin`. `bulk-delete` menerima `kost_ids`,
`delete_all` (wajib `confirm: true`) dan `reason`; maksimum 500 listing per
permintaan. Respons berisi `count` — jumlah yang **benar-benar** terhapus,
bukan jumlah yang diminta.

Penghapusan memakai RPC `admin_delete_kosts(bigint[], text)`
(`SECURITY DEFINER`), karena RLS menolak admin menghapus baris milik
pengguna lain (pesan percakapan, percakapan, laporan). Tanpa migration itu
API mengembalikan `409 KOST_DELETE_MIGRATION_REQUIRED`.

**Tindakan operator** (Supabase Dashboard → SQL Editor, Project A):

1. Jalankan `supabase_admin_kost_delete.sql` (idem: `CREATE OR REPLACE`).
   File yang sama juga tersedia sebagai bagian
   `20261025_admin_kost_delete.sql` di `supabase_all_migrations_fastapi.sql`.
2. Verifikasi:
   `SELECT to_regprocedure('public.admin_delete_kosts(bigint[], text)') IS NOT NULL;`
   → `true`.
3. Uji dari Dashboard Admin: hapus satu listing → `count` > 0 dan
   `mode: "rpc"`.

## Activity logs

- `POST /api/v1/me/activity-logs` — mencatat aktivitas milik pengguna aktif.
  `user_id` dipetakan server dari access token melalui identity bridge ke
  `users.id bigint`; field identitas itu tidak diterima dari request.
  `actor_name` hanya label tampilan dan tidak digunakan untuk otorisasi. Insert
  tetap melewati RLS Supabase. Schema dan policy memerlukan migration lokal
  `20261018_activity_logs_fastapi.sql`; migration dan assertion SQL lulus di
  PGlite terisolasi, tetapi belum diterapkan atau diuji dengan sesi production.
  Admin-Gue menyediakan menu Audit Log · FastAPI khusus super admin melalui BFF
  terpaginasikan; menu tidak fallback ke `db.json` bila route/migration gagal.
  Audit Log legacy tetap terpisah selama verifikasi production.

Contoh kandidat jika didukung schema:
`GET /api/v1/admin/owners/pending`,
`POST /api/v1/admin/owners/{id}/approve`,
`GET /api/v1/admin/kost/pending`, dan endpoint approval listing. Semua
endpoint wajib memeriksa role admin dan mencatat aksi sensitif.

## Error format

``` json
{
  "detail": "Unable to retrieve data.",
  "code": "DATA_UNAVAILABLE"
}
```

Jangan mengembalikan stack trace, SQL, host, password, token, atau
detail internal.

## Kontrak API publik

`GET /api/v1/contract` (publik, tanpa auth) melaporkan kontrak yang sedang
terdeploy:

```json
{
  "success": true,
  "data": {
    "contract": "carikostkita.public",
    "version": 1,
    "label": "carikostkita.public v1",
    "api_version": "0.3.0",
    "app_url": "https://carikostkitafastapi.vercel.app",
    "public_endpoints": [{ "method": "GET", "path": "/health" }],
    "public_endpoint_count": 12,
    "changelog": [{ "version": "1", "summary": "..." }]
  }
}
```

Setiap respons API juga membawa header:

- `X-Contract-Version` — versi kontrak yang terdeploy;
- `X-Contract-Name` — nama kontrak.

Dashboard Admin menampilkan badge **Kontrak v\<versi\>** di header (desktop dan
mobile). Membukanya menampilkan versi kontrak, versi API, jumlah endpoint
publik, daftar endpoint, dan riwayat perubahan, serta tombol **Periksa
Kontrak** yang membandingkan versi backend dengan versi yang diharapkan
dashboard (`EXPECTED_CONTRACT_VERSION` di `Admin-Gue/components/ContractBadge.jsx`).

### Aturan menaikkan versi kontrak

Naikkan `CONTRACT_VERSION` di `app/contract.py` **satu kali** untuk setiap:

1. endpoint publik ditambah atau dihapus;
2. nama field pada response berubah, dihapus, atau maknanya berubah;
3. status code / error code yang diandalkan klien berubah.

Mengubah kontrak juga berarti:

- tambahkan entri di `CONTRACT_CHANGELOG`;
- catat perubahannya di dokumen ini;
- naikkan `EXPECTED_CONTRACT_VERSION` di `Admin-Gue/components/ContractBadge.jsx`
  supaya dashboard memeriksa deployment yang benar.

Versi API (`API_VERSION`) naik untuk perubahan internal yang tidak menyentuh
kontrak publik.
