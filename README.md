# CariKostKita — Unified Platform (Backend API + Unified Web App + Android)

Platform pencarian, pemesanan, dan pengelolaan kost terpadu yang menghubungkan **Aplikasi Android**, **Unified Web Platform (Public + Web App Pencari + Dashboard Pemilik + Admin Dashboard)**, serta **Backend API FastAPI & PostgreSQL** dalam satu sumber data yang tersinkronisasi penuh.

---

## Arsitektur Komponen Utama

| Komponen | Direktori | URL Produksi / Stack |
|---|---|---|
| **Backend API** | `main.py`, `app/` | `https://api.carikostkita.my.id` · FastAPI, Pydantic, PostgreSQL 16 + PostgREST, Nginx |
| **Unified Web Platform** | `Landing Page/` | `https://carikostkita.my.id` · Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 3, Leaflet/OSM, HttpOnly BFF |
| **Admin Panel Legacy** | `Admin-Gue/` | Panel admin terpisah (dipertahankan tanpa perubahan pemecah kompatibilitas) |
| **Aplikasi Android** | `CariKostKita mobile app/` | Java Native MVVM v1.0 (terhubung ke endpoint FastAPI yang sama) |

---

## Menjalankan Secara Lokal

### 1. Backend FastAPI
```bash
pip install -r requirements.txt
pytest tests/test_unified_web_backend.py -v
uvicorn main:app --reload --port 8000
```
OpenAPI interaktif tersedia di `http://127.0.0.1:8000/docs` dan status liveness di `http://127.0.0.1:8000/health`.

### 2. Unified Web Platform (`Landing Page/`)
```bash
cd "Landing Page"
npm install
npm run verify:encoding
npx tsc --noEmit
npm run lint
npm run build
npm run dev
```
Pastikan environment `CARIKOSTKITA_API_URL` (mis. `https://api.carikostkita.my.id` atau `http://127.0.0.1:8000`) terpasang di `.env.local` bila ingin mengarahkan BFF ke instance tertentu.

---

## Daftar Dokumentasi Teknis Lengkap

- `PROJECT_AUDIT.md` — Hasil audit lengkap repository, temuan bug lama, dan pemetaan fitur.
- `CURRENT_ARCHITECTURE.md` — Diagram arsitektur sistem, aliran cookie HttpOnly BFF, & matriks RBAC.
- `API_INVENTORY.md` — Inventaris seluruh endpoint FastAPI (`public`, `pencari`, `pemilik`, `admin`).
- `DATABASE_SCHEMA.md` — Skema PostgreSQL produksi & relasi antar tabel inti.
- `IMPLEMENTATION_PLAN.md` — Rencana teknis & peta rute platform terpadu.
- `WEB_APP_GUIDE.md` — Panduan penggunaan situs publik, `/app`, `/pemilik`, `/admin`, & instalasi PWA.
- `SECURITY.md` — Kontrol keamanan autentikasi, RBAC, BFF, magic-byte upload, dan checklist produksi.
- `TESTING_REPORT.md` — Hasil pengujian backend `pytest`, TypeScript/ESLint/Next.js build, dan uji runtime HTTP & browser.
- `DEPLOYMENT.md` — Panduan backup, rollback, & deploy Backend serta Unified Web Platform ke VPS Docker (`194.62.248.20`).
- `CHANGELOG.md` — Riwayat perubahan rilis terstruktur.
