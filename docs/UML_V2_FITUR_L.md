# Rancangan UML v2.0 — Fitur L (Ihwal)
**Modul:** Cerita Anak Kost (*Community Stories Feed*) di Beranda Pencari  
**Penanggung Jawab:** Ihwal Maulana  
**Target Sistem:** Backend FastAPI (`app/stories.py`), PostgreSQL 16 (`database/migrations/20261220_v2_feature_l_community_stories.sql`), Web Portal (`Landing Page/app/app/page.tsx`, `Landing Page/app/app/cerita/page.tsx`, `Landing Page/components/stories/StoryFeedSection.tsx`), dan Android Java MVVM (`HomeFragment.java`, `StoryFeedActivity.java`, `StoryFeedAdapter.java`, `StoryComposerBottomSheet.java`, `StoryCommentsBottomSheet.java`).

---

## 1. Use Case Diagram v2.0 (Fitur L)

```mermaid
flowchart LR
    Pencari["Pencari / Penghuni Kost"]
    Admin["Admin Moderasi"]

    subgraph Fitur_L["CariKostKita v2.0 — Modul Cerita Anak Kost"]
        UC1(["Lihat Feed Cerita di Bawah Carousel 10 Kost Terdekat"])
        UC2(["Buat Postingan Cerita + Kategori + Lampiran Foto"])
        UC3(["Sukai / Batal Sukai Cerita"])
        UC4(["Tulis & Baca Komentar Cerita"])
        UC5(["Hapus Cerita atau Komentar Milik Sendiri"])
        UC6(["Laporkan Cerita Melanggar Aturan"])
        UC7(["Moderasi & Tindak Lanjut Laporan Cerita"])
    end

    Pencari --> UC1
    Pencari --> UC2
    Pencari --> UC3
    Pencari --> UC4
    Pencari --> UC5
    Pencari --> UC6
    Admin --> UC7
```

---

## 2. Activity Diagram v2.0 — Alur Posting & Interaksi Cerita Anak Kost

```mermaid
flowchart TD
    A([Mulai]) --> B[Pencari membuka Beranda Pencari Web / Android]
    B --> C[Tampilkan form cari + carousel horizontal 10 Kost Terdekat]
    C --> D[Tampilkan feed Cerita Anak Kost tepat di bawah carousel]
    D --> E{Aksi pengguna}
    E -- Buat Cerita --> F[Buka Composer, pilih kategori, tulis cerita & opsional unggah foto]
    F --> G[Upload media via app/upload.py jika ada foto]
    G --> H[POST /api/v1/stories dengan identitas user dari JWT]
    H --> I[Postingan tampil langsung di puncak feed]
    E -- Suka --> J[POST /api/v1/stories/{id}/like toggle + animasi]
    E -- Komentar --> K[POST /api/v1/stories/{id}/comments + kirim notifikasi penulis]
    E -- Lapor --> L[POST /api/v1/stories/{id}/report masuk antrean moderasi admin]
    I --> M([Selesai])
    J --> M
    K --> M
    L --> M
```

---

## 3. Sequence Diagram v2.0 — Buat Cerita, Suka, Komentar & Laporan

```mermaid
sequenceDiagram
    actor Pencari
    participant Client as Web BFF / Android Retrofit
    participant Upload as app/upload.py
    participant API as FastAPI (app/stories.py)
    participant DB as PostgreSQL 16

    Note over Pencari,DB: Alur 1: Publikasi Cerita dengan Foto
    Pencari->>Client: Tulis cerita + pilih foto
    Client->>Upload: POST /api/v1/upload-image (JWT)
    Upload-->>Client: image_url publik tervalidasi
    Client->>API: POST /api/v1/stories (JWT, content, category, image_url)
    API->>DB: INSERT INTO public.community_stories (user_id dari JWT)
    DB-->>API: Story record baru
    API-->>Client: 201 Created

    Note over Pencari,DB: Alur 2: Interaksi Suka & Komentar
    Pencari->>Client: Ketuk tombol Suka
    Client->>API: POST /api/v1/stories/{story_id}/like (JWT)
    API->>DB: Toggle baris di public.community_story_likes
    API-->>Client: 200 OK (liked, likes_count)

    Pencari->>Client: Kirim komentar baru
    Client->>API: POST /api/v1/stories/{story_id}/comments (JWT)
    API->>DB: INSERT INTO public.community_story_comments
    API->>DB: INSERT INTO public.notifications (ke penulis cerita)
    API-->>Client: 201 Created

    Note over Pencari,DB: Alur 3: Laporan Moderasi
    Pencari->>Client: Laporkan postingan
    Client->>API: POST /api/v1/stories/{story_id}/report (JWT, reason)
    API->>DB: INSERT INTO public.community_story_reports
    API-->>Client: 201 Created
```

---

## 4. Class Diagram v2.0

```mermaid
classDiagram
    class StoryCreateRequest {
        +string content
        +Literal category
        +string area_label
        +string image_url
    }

    class StoryCommentCreate {
        +string content
    }

    class StoryReportCreate {
        +string reason
    }

    class CommunityStory {
        +bigint id
        +bigint user_id
        +string content
        +string category
        +string area_label
        +string image_url
        +string status
        +int likes_count
        +int comments_count
        +bool is_liked_by_me
        +bool is_owner
        +timestamptz created_at
    }

    class CommunityStoryComment {
        +bigint id
        +bigint story_id
        +bigint user_id
        +string content
        +timestamptz created_at
    }

    CommunityStory "1" --> "0..*" CommunityStoryComment : has
```

---

## 5. ERD v2.0 (Additive PostgreSQL 16)

```mermaid
erDiagram
    USERS ||--o{ COMMUNITY_STORIES : authors
    USERS ||--o{ COMMUNITY_STORY_LIKES : likes
    USERS ||--o{ COMMUNITY_STORY_COMMENTS : comments
    USERS ||--o{ COMMUNITY_STORY_REPORTS : reports
    COMMUNITY_STORIES ||--o{ COMMUNITY_STORY_LIKES : receives
    COMMUNITY_STORIES ||--o{ COMMUNITY_STORY_COMMENTS : contains
    COMMUNITY_STORIES ||--o{ COMMUNITY_STORY_REPORTS : flagged_by
```

---

## 6. Perbedaan Nyata v1.0 vs v2.0
- **v1.0:** Beranda pencari hanya menampilkan daftar vertikal katalog kost tanpa fitur komunitas berbagi pengalaman harian anak kost.
- **v2.0:** Menata ulang beranda menjadi **carousel horizontal 10 Kost Terdekat** diikuti langsung oleh **Cerita Anak Kost** (`app/stories.py`) bergaya feed media sosial modern (Threads/FB) lengkap dengan foto lightbox, animasi suka, komentar bernotifikasi, hapus milik sendiri, dan laporan moderasi admin di Web maupun Android.
