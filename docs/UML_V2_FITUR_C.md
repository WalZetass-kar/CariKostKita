# Rancangan UML v2.0 — Fitur C (Ezar)
**Modul:** Rekomendasi Kost Cerdas (*Weighted Scoring*), Bandingkan Kost & Waitlist Kamar Penuh  
**Penanggung Jawab:** Ezar Muhammad Akbar Firdaus (`202522001`)  
**Target Sistem:** Backend FastAPI (`app/recommendations.py`), PostgreSQL 16 (`database/migrations/`), Web Portal (`Landing Page/`), dan Android Java MVVM (`CariKostKita mobile app/`).

---

## 1. Use Case Diagram v2.0 (Fitur C)

```mermaid
flowchart LR
    Pencari["Pencari Kost (User)"]
    Pemilik["Pemilik Kost (Owner)"]
    System["Sistem Notifikasi & Mailer"]

    subgraph Fitur_C["CariKostKita v2.0 — Modul Rekomendasi, Komparasi & Waitlist"]
        UC1(["Simpan / Baca Preferensi Pencarian"])
        UC2(["Hitung Rekomendasi Kost Cerdas (Weighted Scoring)"])
        UC3(["Bandingkan 2-3 Kost Berdampingan"])
        UC4(["Daftar Waitlist Kamar Penuh ('Kabari Jika Tersedia')"])
        UC5(["Lihat & Batalkan Daftar Waitlist Saya"])
        UC6(["Ubah Status Kost / Kamar Menjadi TERSEDIA"])
        UC7(["Kirim Notifikasi In-App & Email Waitlist"])
    end

    Pencari --> UC1
    Pencari --> UC2
    Pencari --> UC3
    Pencari --> UC4
    Pencari --> UC5
    Pemilik --> UC6
    UC6 -.->|"include / trigger non-blocking"| UC7
    System --> UC7
```

---

## 2. Activity Diagram v2.0 — Weighted Scoring & Waitlist Kamar Penuh

```mermaid
flowchart TD
    A([Mulai]) --> B[Pencari memilih kriteria: budget, kampus, gender, fasilitas, bobot]
    B --> C{User sudah login?}
    C -- Ya --> D[Opsional: simpan ke user_search_preferences]
    C -- Tidak --> E[Gunakan kriteria request langsung]
    D --> F[Ambil daftar kost APPROVED dari PostgreSQL]
    E --> F
    F --> G[Hitung Weighted Score 0-100%: Harga, Jarak Haversine, Fasilitas, Rating]
    G --> H[Sertakan rincian faktor skor & jarak kampus]
    H --> I[Tampilkan peringkat kost + opsi Bandingkan 2-3 Kost]
    I --> J{Status kost yang dipilih PENUH?}
    J -- Tidak --> K[Lanjut lihat detail / survei / booking]
    J -- Ya --> L[Pencari klik 'Kabari Jika Tersedia']
    L --> M[Simpan entri status ACTIVE ke kost_waitlists]
    M --> N[Pemilik mengubah status kost/kamar menjadi TERSEDIA]
    N --> O[Hook non-blocking cek pendaftar waitlist ACTIVE]
    O --> P[Insert public.notifications + kirim email via app/mailer.py]
    P --> Q[Update status waitlist menjadi NOTIFIED]
    Q --> R([Selesai])
```

---

## 3. Sequence Diagram v2.0 — Rekomendasi Cerdas & Trigger Waitlist

```mermaid
sequenceDiagram
    actor Pencari
    actor Pemilik
    participant Client as Web BFF / Android Retrofit
    participant API as FastAPI (app/recommendations.py)
    participant OwnerAPI as app/owner_kosts.py & owner_rooms.py
    participant DB as PostgreSQL 16
    participant Mailer as app/mailer.py

    Note over Pencari,DB: Alur 1: Rekomendasi Weighted Scoring
    Pencari->>Client: Pilih kampus, budget, fasilitas, & bobot
    Client->>API: POST /api/v1/recommendations/score
    API->>DB: SELECT kosts WHERE verification_status='APPROVED'
    DB-->>API: Daftar kost
    API-->>Client: Kost terurut + match_score (%) + score_breakdown

    Note over Pencari,DB: Alur 2: Pendaftaran Waitlist Kamar Penuh
    Pencari->>Client: Klik "Kabari Jika Tersedia"
    Client->>API: POST /api/v1/waitlists (JWT)
    API->>DB: Cek kost_id ada & belum terdaftar ACTIVE
    API->>DB: INSERT INTO public.kost_waitlists (status='ACTIVE')
    DB-->>API: Waitlist record
    API-->>Client: 201 Created

    Note over Pemilik,Mailer: Alur 3: Hook Non-Blocking Saat Kamar Tersedia
    Pemilik->>OwnerAPI: PATCH /status TERSEDIA atau tambah/update kamar TERSEDIA
    OwnerAPI->>DB: UPDATE kosts / rooms
    OwnerAPI->>API: notify_waitlist_if_available(kost_id) [try/except]
    API->>DB: SELECT kost_waitlists WHERE kost_id & status='ACTIVE'
    API->>DB: INSERT public.notifications (untuk tiap pendaftar)
    API->>Mailer: Kirim email pemberitahuan kamar tersedia
    API->>DB: UPDATE kost_waitlists SET status='NOTIFIED', notified_at=NOW()
```

---

## 4. Class Diagram v2.0 — Backend Service & Model

```mermaid
classDiagram
    class RecommendationPreferencesIn {
        +float max_budget
        +string preferred_campus
        +string gender_type
        +list~string~ required_facilities
        +float weight_price
        +float weight_distance
        +float weight_facilities
        +float weight_rating
        +float custom_lat
        +float custom_lng
    }

    class ScoredKostItem {
        +int id
        +string name
        +float match_score
        +float campus_distance_km
        +dict score_breakdown
        +list~string~ match_reasons
    }

    class RecommendationsService {
        +calculate_weighted_score(kost, prefs) ScoredKostItem
        +compare_kosts(kost_ids, campus) list~dict~
        +save_user_preferences(user_id, prefs) dict
        +register_waitlist(user_id, kost_id, note) dict
        +notify_waitlist_if_available(db, kost_id) int
    }

    class KostWaitlist {
        +int id
        +int kost_id
        +int user_id
        +string status
        +string note
        +datetime notified_at
        +datetime created_at
    }

    RecommendationsService --> RecommendationPreferencesIn
    RecommendationsService --> ScoredKostItem
    RecommendationsService --> KostWaitlist
```

---

## 5. Entity Relationship Diagram (ERD) v2.0 — Tambahan Tabel Fitur C

```mermaid
erDiagram
    users ||--o| user_search_preferences : "memiliki preferensi"
    users ||--o{ kost_waitlists : "mendaftar waitlist"
    kosts ||--o{ kost_waitlists : "memiliki antrean"

    users {
        bigint id PK
        text email
        text name
        text role
    }

    kosts {
        bigint id PK
        bigint owner_id FK
        text name
        text status
        int kamar_tersedia
        numeric price_min
        text[] facilities
        numeric rating_avg
    }

    user_search_preferences {
        bigint id PK
        bigint user_id FK
        numeric max_budget
        text preferred_campus
        text gender_type
        text[] required_facilities
        int weight_price
        int weight_distance
        int weight_facilities
        int weight_rating
        timestamptz updated_at
    }

    kost_waitlists {
        bigint id PK
        bigint kost_id FK
        bigint user_id FK
        text status
        text note
        timestamptz notified_at
        timestamptz created_at
    }
```
