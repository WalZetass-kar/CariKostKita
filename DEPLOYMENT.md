# Deployment Guide — CariKostKita Unified Platform

Panduan ini mencakup arsitektur dan prosedur deployment produksi **Backend FastAPI + PostgreSQL/PostgREST + Unified Web Platform Next.js 15 (`carikostkita_landing`) + Admin-Gue (`carikostkita_admin`) + Nginx** yang seluruhnya berjalan di **VPS (`194.62.248.20`, direktori `/opt/carikostkita`)**.

---

## 0. Topologi Kontainer Produksi di VPS (`/opt/carikostkita/docker-compose.yml`)

| Service | Container Name | Port Internal | Domain Publik (Nginx) | Catatan |
|---|---|---|---|---|
| `postgres` | `carikostkita_postgres` | `5432` | — | PostgreSQL 16 Alpine (`carikostkita_postgres_data`) |
| `postgrest` | `carikostkita_postgrest` | `3000` | — | REST gateway internal untuk `supabase-py` |
| `api` | `carikostkita_api` | `8000` | `https://api.carikostkita.my.id` (`00-carikostkita.conf`) | Bind-mount `./app:/app/app` dan `./main.py:/app/main.py` |
| `landing` | `carikostkita_landing` | `3000` | `https://carikostkita.my.id` (`landing.conf`) | Image `carikostkita-landing:prod` (Next.js 15 standalone) |
| `admin` | `carikostkita_admin` | `3000` | `https://admin.carikostkita.my.id` (`admin.conf`) | Admin-Gue legacy panel (dipertahankan terpisah) |
| `nginx` | `carikostkita_nginx` | `80`, `443` | Semua vhost + `/media/` | Reverse proxy TLS + Let's Encrypt |

---

## 1. Backup Pra-Deploy (Wajib)

Selalu jalankan backup database dan snapshot rollback di VPS sebelum melakukan pembaruan:

```bash
ssh deploy@194.62.248.20 '
  /opt/carikostkita/scripts/backup_postgres.sh &&
  TS=$(date +%Y%m%d_%H%M%S) &&
  cp -a /opt/carikostkita/app "/opt/carikostkita/app.bak_${TS}" &&
  cp -a /opt/carikostkita/main.py "/opt/carikostkita/main.py.bak_${TS}" &&
  cp -a /opt/carikostkita/docker-compose.yml "/opt/carikostkita/docker-compose.yml.bak_${TS}" &&
  docker tag carikostkita-landing:prod "carikostkita-landing:rollback-${TS}"
'
```

---

## 2. Backend FastAPI & Database (`api.carikostkita.my.id`)

### A. Menjalankan Migration Indeks Non-Destruktif (`migration_unified_web_safe.sql`)
Jalankan ke PostgreSQL produksi (aman diulang karena memakai `CREATE INDEX IF NOT EXISTS`):

```bash
rsync -av migration_unified_web_safe.sql deploy@194.62.248.20:/opt/carikostkita/database/migration_unified_web_safe.sql
ssh deploy@194.62.248.20 'docker exec -i carikostkita_postgres psql -v ON_ERROR_STOP=1 -U carikost_user -d carikostkita < /opt/carikostkita/database/migration_unified_web_safe.sql'
```

### B. Memperbarui Service FastAPI di VPS
Pastikan file `.env` di `/opt/carikostkita/backend/.env` tidak pernah ditimpa atau di-commit ke git. Karena `docker-compose.yml` di VPS me-mount `./app` dan `./main.py` langsung ke `carikostkita_api` (tanpa `.dockerignore` root), perbarui file kode lalu restart `api` tanpa mem-build ulang root context:

```bash
rsync -av --chmod=F644 main.py deploy@194.62.248.20:/opt/carikostkita/main.py
rsync -av --chmod=F644 app/*.py deploy@194.62.248.20:/opt/carikostkita/app/
ssh deploy@194.62.248.20 'cd /opt/carikostkita && docker compose restart api'
```
*(Bila ada penambahan dependensi baru di `requirements.txt`, salin terlebih dahulu ke `/opt/carikostkita/backend/requirements.txt` dan bangun ulang hanya dengan build context terisolasi).*

Verifikasi setelah restart:
```bash
curl -fsS https://api.carikostkita.my.id/health
curl -fsS https://api.carikostkita.my.id/ready
curl -fsS https://api.carikostkita.my.id/api/v1/public/owners/1
```

---

## 3. Unified Web Platform Next.js 15 (`Landing Page/` -> `carikostkita.my.id`)

### A. Environment Variables (`services.landing.environment` di `/opt/carikostkita/docker-compose.yml`)
- `NODE_ENV=production`
- `PORT=3000`
- `CARIKOSTKITA_API_URL=http://api:8000` *(komunikasi SSR & BFF cepat antar-container pada `carikostkita_network`)*
- `NEXT_PUBLIC_CARIKOSTKITA_API_URL=https://api.carikostkita.my.id` *(dipakai browser & `getWsBaseUrl()` -> `wss://api.carikostkita.my.id`)*
- `NEXT_PUBLIC_SITE_URL=https://carikostkita.my.id`
- `ADMIN_GUE_API_URL=https://admin.carikostkita.my.id`

### B. Nginx (`landing.conf`)
`/opt/carikostkita/nginx/conf.d/landing.conf` mengarahkan seluruh traffic HTTPS `carikostkita.my.id` ke `http://landing:3000` (dengan `client_max_body_size 20M` dan `proxy_read_timeout 60s`), serta `/media/` ke volume media VPS (`/var/www/media/`).

### C. Build Lokal, Sinkronisasi ke VPS, & Build Container Docker
`Landing Page/Dockerfile` menyalin artefak hasil build (`public/`, `.next/standalone/`, `.next/static/`) ke image `node:20-alpine`. Pertahankan `/opt/carikostkita/landing/public/releases/` serta `.env` / `.env.local` pada VPS:

```bash
cd "Landing Page"
npm run verify:encoding
npx tsc --noEmit
rm -rf .next
NEXT_PUBLIC_CARIKOSTKITA_API_URL=https://api.carikostkita.my.id \
NEXT_PUBLIC_SITE_URL=https://carikostkita.my.id \
npm run build

DEST="deploy@194.62.248.20:/opt/carikostkita/landing"
for dir in app components lib scripts; do rsync -az --delete "${dir}/" "${DEST}/${dir}/"; done
rsync -az middleware.ts next.config.ts package.json package-lock.json tsconfig.json tailwind.config.ts postcss.config.mjs Dockerfile .dockerignore "${DEST}/"
rsync -az --exclude 'releases/' public/ "${DEST}/public/"
rsync -az --delete --exclude '.env' --exclude '.env.*' --exclude 'public/releases' .next/standalone/ "${DEST}/.next/standalone/"
rsync -az --delete .next/static/ "${DEST}/.next/static/"

ssh deploy@194.62.248.20 '
  cd /opt/carikostkita/landing &&
  docker build -t carikostkita-landing:prod . &&
  cd /opt/carikostkita &&
  docker compose up -d --no-deps --force-recreate landing
'
```

---

## 4. Verifikasi Pasca-Deploy

1. Cek status kesehatan container di VPS (`docker ps --filter "name=carikostkita_"` -> `carikostkita_api`, `carikostkita_landing`, `carikostkita_admin`, `carikostkita_postgres` seluruhnya `healthy`).
2. Buka `https://carikostkita.my.id/` -> pastikan Hero Search, katalog kost riil, dan banner CMS tampil normal.
3. Buka `https://carikostkita.my.id/cari` & `https://carikostkita.my.id/kost/<slug>` -> uji pencarian, peta OSM, dan halaman detail.
4. Uji gerbang keamanan tanpa sesi: `/app`, `/pemilik`, `/admin` -> `307 Redirect` ke `/login?next=...`; `/api/bff/api/v1/me/profile` -> `401 Unauthorized`.
5. Pastikan `https://admin.carikostkita.my.id/login` dan aplikasi Android v1.0 tetap berjalan normal membaca `https://api.carikostkita.my.id`.

---

## 5. Rencana Rollback

- **Web Frontend (`carikostkita_landing`):**
  ```bash
  ssh deploy@194.62.248.20 '
    docker tag carikostkita-landing:rollback-<TS> carikostkita-landing:prod &&
    cd /opt/carikostkita &&
    cp -a docker-compose.yml.bak_<TS> docker-compose.yml &&
    docker compose up -d --no-deps --force-recreate landing
  '
  ```
- **Backend FastAPI (`carikostkita_api`):**
  ```bash
  ssh deploy@194.62.248.20 '
    cd /opt/carikostkita &&
    rm -rf app && cp -a app.bak_<TS> app &&
    cp -a main.py.bak_<TS> main.py &&
    docker compose restart api
  '
  ```
- **Database PostgreSQL:** Seluruh perubahan indeks (`migration_unified_web_safe.sql`) bersifat aditif dan non-destruktif; jika tetap perlu pemulihan penuh, gunakan `/opt/carikostkita/scripts/restore_postgres.sh` dengan file hasil backup `carikostkita_<TS>.sql.gz`.
