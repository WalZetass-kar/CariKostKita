# Security Architecture & Checklist — CariKostKita

Dokumen ini merangkum arsitektur keamanan untuk **Backend FastAPI (`app/`)**, **Unified Web Platform (`Landing Page/`)**, **Admin-Gue**, dan **Aplikasi Android**.

---

## 1. Autentikasi Web App Tanpa Eksposur Token di `localStorage`

1. **HttpOnly Cookie BFF (`Landing Page/app/api/auth/*` & `app/api/bff/[...path]/route.ts`):**
   - Token akses (`ckk_access_token`) dan refresh token (`ckk_refresh_token`) disimpan eksklusif dalam cookie dengan atribut:
     - `HttpOnly: true` (tidak dapat dibaca skrip JavaScript / terlindung dari XSS)
     - `SameSite: lax` (perlindungan CSRF standar navigasi web)
     - `Secure: true` saat `NODE_ENV === 'production'`
   - Klien browser tidak pernah menerima atau menyimpan JWT mentah di `localStorage` ataupun `sessionStorage`.
   - Untuk WebSocket chat real-time, browser meminta token sementara dari `GET /api/auth/ws-token` yang hanya membalas jika cookie sesi valid (`Cache-Control: no-store`).

---

## 2. Otorisasi Berlapis (RBAC Server-Side + Backend)

| Lapisan | Mekanisme Penegakan |
|---|---|
| **Next.js Middleware** (`Landing Page/middleware.ts`) | Memblokir akses anonim ke `/app/*`, `/pemilik/*`, `/admin/*` dan mengarahkan ke `/login?next=...` |
| **Next.js Server Layouts** (`app/{app,pemilik,admin}/layout.tsx`) | Memanggil `getServerSession()` -> `GET /api/v1/me/profile` ke FastAPI untuk memverifikasi role asli dari DB sebelum mengirim HTML ke klien |
| **Next.js Generic BFF Proxy** (`app/api/bff/[...path]/route.ts`) | Daftar putih prefix aman, blokir path traversal (`..`), blokir URL scheme injection (`://`), memaksa kehadiran cookie untuk seluruh rute privat |
| **FastAPI Backend & Database RLS** (`app/*.py`) | Memverifikasi tanda tangan HS256 JWT (`aud: "authenticated"`), membaca `app_user_id` dan `public.users.role`, mengunci `owner_id = caller_id` saat membuat properti, serta memaksa `verification_status = "PENDING"` agar pemilik tidak dapat menyetujui listing sendiri |

---

## 3. Perlindungan Upload Media & Header HTTP

- **Validasi Magic Bytes (`app/upload.py`):** Setiap file yang diunggah ke `/api/v1/upload-image` & `/api/v1/media/upload` diperiksa tidak hanya berdasarkan ekstensi, melainkan juga **magic bytes** biner asli (`JPEG`, `PNG`, `WebP`, `GIF`) serta batas ukuran maksimum **10 MB**. Payload berbahaya berkedok ekstensi gambar ditolak dengan HTTP `415 Unsupported Media Type`.
- **HTTP Security Headers (`Landing Page/next.config.ts`):**
  - `X-Frame-Options: SAMEORIGIN`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(self)`

---

## 4. Checklist Operasional & Secret

- Jangan pernah menyimpan atau men-commit `.env`, service-role key, maupun JWT secret ke Git, frontend, atau dokumentasi.
- Jangan menonaktifkan RLS pada tabel PostgreSQL maupun mempercayai field `role` / `user_id` dari payload body klien.
- Seluruh aksi moderasi admin (verifikasi kost, verifikasi pemilik, moderasi laporan, hapus ulasan, siaran notifikasi) dicatat ke `activity_logs` melalui `record_activity()`.
- Rate limiting & TLS 1.2/1.3 tetap ditegakkan di layer Nginx VPS (`deploy/nginx/conf.d/`).
