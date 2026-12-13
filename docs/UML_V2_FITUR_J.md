# Rancangan UML v2.0 — Fitur J (Iqbal)
**Modul:** Indikator Lingkungan, Rute Halte Trans Metro Pekanbaru & Fasilitas Sekitar  
**Penanggung Jawab:** M. Iqbal Maulana  
**Target Sistem:** Backend FastAPI (`app/landmarks.py`), PostgreSQL 16 (`database/migrations/20261213_v2_feature_j_landmarks_environment.sql`), Web Portal (`Landing Page/`), dan Android Java (`CariKostKita mobile app/`).

---

## Ringkasan Peningkatan v2.0 & Kompatibilitas v1.0

| Aspek | Kondisi v1.0 | Peningkatan v2.0 (Fitur J) | Guardrail Kompatibilitas v1.0 |
|---|---|---|---|
| **Data Titik Penting Pekanbaru** | Hanya 4–8 koordinat kampus hardcode di kode (`_CAMPUS_COORDS` / `PEKANBARU_CAMPUSES`) | Tabel terkurasi `public.area_landmarks` (Halte Trans Metro Pekanbaru + info koridor, kampus, RS/klinik, minimarket, masjid/tempat ibadah, laundry) lengkap dengan seed SQL idempotent | Tidak mengubah kolom `public.kosts` atau `GET /api/v1/kost` (menjaga `tests/test_kost_filters.py` & performa SSR `/cari`) |
| **Jarak & Akses Sekitar Kost** | Hanya menampilkan pin tunggal kost di peta detail | Tabel `public.kost_landmark_distances` (FK `BIGINT` ke `kosts.id` & `area_landmarks.id`) dengan jarak Haversine (`km`), estimasi jalan kaki, & estimasi berkendara | Fail-safe bila `latitude`/`longitude` kost kosong (`coordinates_available: false`); fallback kalkulasi Haversine on-the-fly bila cache jarak belum disinkronkan |
| **Indikator Lingkungan & Peta** | Tidak ada badge lingkungan atau overlay Halte TMP | Badge indikator lingkungan terkurasi (*Dekat Halte Trans Metro*, *Dekat Kampus*, *Fasilitas Harian Lengkap*, *Dekat Layanan Kesehatan*, skor lingkungan 0–100) + layer marker opsional di Web Leaflet & Android OSMDroid | Dimuat asinkron di klien (default tersembunyi bila gagal/kosong) tanpa merusak filter peta v1.0 |

---

## 1. Use Case Diagram v2.0 (Fitur J)

```mermaid
flowchart LR
    Pencari["Pencari Kost (Guest / User)"]
    Pemilik["Pemilik Kost (Owner)"]
    Admin["Admin / Kurator Data"]
    GeoEngine["Mesin Haversine & Indikator Lingkungan"]

    subgraph Fitur_J["CariKostKita v2.0 - Modul Indikator Lingkungan, Halte TMP & Fasilitas Sekitar"]
        UC1(["Lihat Daftar Halte Trans Metro Pekanbaru & Fasilitas Umum di Peta"])
        UC2(["Lihat Fasilitas Terdekat & Badge Indikator Lingkungan pada Detail Kost"])
        UC3(["Filter Kategori Fasilitas Sekitar (Halte TMP, Kampus, RS, Ibadah, dll)"])
        UC4(["Sinkronkan Cache Jarak Landmark untuk Properti Kost"])
        UC5(["Kelola Data Titik Penting Pekanbaru (Area Landmarks)"])
        UC6(["Hitung Jarak Haversine, Estimasi Waktu Tempuh & Skor Lingkungan"])
    end

    Pencari --> UC1
    Pencari --> UC2
    Pencari --> UC3
    Pemilik --> UC4
    Admin --> UC4
    Admin --> UC5
    UC2 -.->|"include / fallback on-the-fly"| UC6
    UC4 -.->|"include"| UC6
    GeoEngine --> UC6
```

---

## 2. Activity Diagram v2.0 — Pembacaan Indikator Lingkungan & Sinkronisasi Jarak

```mermaid
flowchart TD
    A(["Mulai"]) --> B["Pencari membuka Detail Kost atau mengaktifkan layer Halte TMP di Peta"]
    B --> C{"Permintaan untuk satu kost tertentu?"}
    C -- "Tidak (Peta /cari atau MapSearch)" --> D["Panggil GET /api/v1/landmarks?category=HALTE_TMP"]
    D --> E["Render marker Halte Trans Metro & koridor di Leaflet / OSMDroid"]
    E --> Z(["Selesai"])

    C -- "Ya (Detail Kost)" --> F["Panggil GET /api/v1/kost/{kost_id}/landmarks"]
    F --> G["Ambil koordinat latitude & longitude kost APPROVED dari PostgreSQL"]
    G --> H{"Koordinat kost valid (bukan NULL / 0,0)?"}
    H -- "Tidak" --> I["Kembalikan coordinates_available = false & daftar kosong secara aman"]
    I --> Z
    H -- "Ya" --> J["Cek cache jarak di public.kost_landmark_distances"]
    J --> K{"Cache jarak tersedia?"}
    K -- "Ya" --> L["Gabungkan jarak tersimpan dengan metadata public.area_landmarks"]
    K -- "Tidak" --> M["Hitung jarak Haversine on-the-fly dari public.area_landmarks aktif"]
    L --> N["Filter dalam radius_km, urutkan terdekat, hitung menit jalan kaki & motor"]
    M --> N
    N --> O["Bangun Badge Indikator Lingkungan & Environment Score (0-100)"]
    O --> P["Tampilkan kartu Indikator Lingkungan, Halte TMP terdekat & marker peta"]
    P --> Z
```

---

## 3. Sequence Diagram v2.0 — Detail Fasilitas Sekitar & Sinkronisasi Cache Jarak

```mermaid
sequenceDiagram
    actor Pencari
    actor PemilikAdmin as Pemilik / Admin
    participant Client as Web BFF / Android Retrofit
    participant API as FastAPI (app/landmarks.py)
    participant Geo as app/kosts.py (_haversine_km)
    participant DB as PostgreSQL 16

    Note over Pencari,DB: Alur 1 - Pencari Melihat Indikator Lingkungan & Halte TMP di Detail Kost
    Pencari->>Client: Buka halaman Detail Kost
    Client->>API: GET /api/v1/kost/{kost_id}/landmarks?radius_km=5
    API->>DB: SELECT id, name, latitude, longitude, district FROM public.kosts
    DB-->>API: Data koordinat kost
    API->>DB: SELECT public.kost_landmark_distances + public.area_landmarks
    DB-->>API: Baris jarak tersimpan (atau kosong jika belum disinkronkan)
    alt Cache jarak belum tersedia
        API->>DB: SELECT * FROM public.area_landmarks WHERE is_active = true
        DB-->>API: Daftar landmark aktif Pekanbaru
        API->>Geo: _haversine_km(kost_lat, kost_lng, lm_lat, lm_lng)
        Geo-->>API: Jarak km per landmark
    end
    API->>API: Bangun nearest_tmp_stops, grouped_landmarks, badges & environment_score
    API-->>Client: 200 OK (JSON terstruktur)

    Note over Pencari,DB: Alur 2 - Layer Peta Halte Trans Metro Pekanbaru (/cari & MapSearch)
    Pencari->>Client: Aktifkan toggle "Halte Trans Metro"
    Client->>API: GET /api/v1/landmarks?category=HALTE_TMP
    API->>DB: SELECT * FROM public.area_landmarks WHERE category='HALTE_TMP' AND is_active=true
    DB-->>API: Daftar halte + koridor + koordinat
    API-->>Client: 200 OK (render marker pada Leaflet / OSMDroid)

    Note over PemilikAdmin,DB: Alur 3 - Sinkronisasi Cache Jarak & Kurasi Landmark (JWT)
    PemilikAdmin->>Client: Klik "Sinkronkan Jarak Sekitar" / tambah landmark
    Client->>API: POST /api/v1/landmarks/sync/{kost_id} (JWT)
    API->>DB: Verifikasi kepemilikan kost atau role admin dari token
    API->>DB: SELECT public.area_landmarks WHERE is_active = true
    API->>Geo: Hitung Haversine km, walking_minutes, driving_minutes
    API->>DB: UPSERT public.kost_landmark_distances (kost_id, landmark_id)
    DB-->>API: Jumlah baris tersinkron
    API-->>Client: 200 OK
```

---

## 4. Class Diagram v2.0 — Backend Service & Model (`app/landmarks.py`)

```mermaid
classDiagram
    class AreaLandmarkIn {
        +string code
        +string name
        +string category
        +string corridor_info
        +string address
        +string district
        +string city
        +float latitude
        +float longitude
        +bool is_active
    }

    class AreaLandmarkOut {
        +int id
        +string code
        +string name
        +string category
        +string corridor_info
        +string address
        +string district
        +string city
        +float latitude
        +float longitude
        +bool is_active
    }

    class NearbyLandmarkItem {
        +int landmark_id
        +string code
        +string name
        +string category
        +string corridor_info
        +string address
        +string district
        +float latitude
        +float longitude
        +float distance_km
        +int walking_minutes
        +int driving_minutes
    }

    class EnvironmentBadge {
        +string key
        +string label
        +string tone
        +string detail
    }

    class KostEnvironmentResponse {
        +int kost_id
        +bool coordinates_available
        +int environment_score
        +string environment_label
        +list~EnvironmentBadge~ badges
        +list~NearbyLandmarkItem~ nearest_tmp_stops
        +list~NearbyLandmarkItem~ nearby_landmarks
        +dict summary_by_category
        +string data_source
    }

    class LandmarksService {
        +list_public_landmarks(category, district, q, limit) dict
        +get_kost_landmarks_and_indicators(kost_id, radius_km) KostEnvironmentResponse
        +sync_kost_landmark_distances(context, kost_id) dict
        +create_admin_landmark(context, payload) AreaLandmarkOut
        +update_admin_landmark(context, landmark_id, payload) AreaLandmarkOut
        +build_environment_indicators(items) tuple
    }

    LandmarksService --> AreaLandmarkIn
    LandmarksService --> AreaLandmarkOut
    LandmarksService --> NearbyLandmarkItem
    LandmarksService --> EnvironmentBadge
    LandmarksService --> KostEnvironmentResponse
```

---

## 5. Entity Relationship Diagram (ERD) v2.0 — Tambahan Tabel Fitur J

```mermaid
erDiagram
    kosts ||--o{ kost_landmark_distances : "memiliki jarak ke"
    area_landmarks ||--o{ kost_landmark_distances : "diukur dari"

    kosts {
        bigint id PK
        bigint owner_id FK
        text name
        text district
        text city
        double latitude
        double longitude
        text verification_status
    }

    area_landmarks {
        bigint id PK
        text code UK
        text name
        text category
        text corridor_info
        text address
        text district
        text city
        double latitude
        double longitude
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    kost_landmark_distances {
        bigint id PK
        bigint kost_id FK
        bigint landmark_id FK
        numeric distance_km
        integer walking_minutes
        integer driving_minutes
        timestamptz calculated_at
    }
```

---

## 6. Kontrak Endpoint & Keamanan Ringkas

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| `GET` | `/api/v1/landmarks` | Publik | Daftar titik penting Pekanbaru (`HALTE_TMP`, `KAMPUS`, `KESEHATAN`, `MINIMARKET`, `IBADAH`, `LAUNDRY`) |
| `GET` | `/api/v1/kost/{kost_id}/landmarks` | Publik | Daftar fasilitas terdekat, Halte Trans Metro Pekanbaru terdekat, badge indikator lingkungan & skor lingkungan |
| `POST` | `/api/v1/landmarks/sync/{kost_id}` | Pemilik Kost / Admin (`JWT`) | Hitung & simpan/perbarui cache jarak pada `public.kost_landmark_distances` |
| `POST` | `/api/v1/admin/landmarks` | Admin / Developer (`JWT`) | Tambah titik landmark baru ke `public.area_landmarks` |
| `PATCH` | `/api/v1/admin/landmarks/{landmark_id}` | Admin / Developer (`JWT`) | Perbarui metadata / status aktif landmark |

**Catatan BFF (`Landing Page/app/api/bff/[...path]/route.ts`):**
- `GET /api/v1/landmarks` dan `GET /api/v1/kost/{kost_id}/landmarks` terbuka publik.
- Mutasi `api/v1/landmarks` (selain `GET`, termasuk `POST /api/v1/landmarks/sync/{kost_id}`) wajib ditandai privat pada `isPrivateRequest()` di `route.ts`, sementara `api/v1/admin` sudah ada di `PRIVATE_PREFIXES`.

**Titik Akses UI Web & Android:**
- **Pencari (Web):** Panel indikator lingkungan & rute Halte TMP + pin peta Leaflet pada `/kost/[slug]` & `/app/kost/[slug]`, serta toggle *"Tampilkan Halte Trans Metro"* dan filter cepat *"Dekat Halte TMP (<= 1,5 km)"* pada peta `/cari`.
- **Pencari (Android):** Kartu indikator lingkungan + pin Halte TMP pada mini map OSMDroid + tombol *"Buka Rute ke Halte Trans Metro Terdekat"* di `DetailKostActivity`, serta chip *"Halte TMP"* di `MapSearchActivity`.
- **Pemilik (Web & Android):** Tombol 1-klik *"Sinkronkan Jarak Halte TMP"* di `/pemilik/properti/[id]` dan `OwnerUtilityFeesActivity`.
