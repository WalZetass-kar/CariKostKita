# Rancangan UML v2.0 — Fitur K (Ihwal)
**Modul:** Asisten Pencarian Kost Bahasa Natural (AI) & Ringkasan Pro-Kontra Ulasan  
**Penanggung Jawab:** Ihwal Maulana  
**Target Sistem:** Backend FastAPI (`app/assistant.py`), PostgreSQL 16 (`database/migrations/20261210_v2_feature_k_assistant.sql`), Web Portal (`Landing Page/app/app/asisten/`, `Landing Page/app/asisten/`), dan Android Java MVVM (`AssistantAiActivity.java`, `FastApiAssistantService.java`).

---

## 1. Use Case Diagram v2.0 (Fitur K)

```mermaid
flowchart LR
    Pencari["Pencari Kost (User)"]
    DB[("PostgreSQL 16 (kosts & reviews nyata)")]
    LLM["Model Bahasa (Opsional Tervalidasi)"]

    subgraph Fitur_K["CariKostKita v2.0 — Modul Asisten AI & Ringkasan Ulasan"]
        UC1(["Ajukan Kueri Pencarian Bahasa Natural"])
        UC2(["Sanitasi Prompt & Cek Rate Limit Lintas-Worker"])
        UC3(["Ekstrak Parameter Filter & Ambil Kost Nyata dari DB"])
        UC4(["Tampilkan Kartu Rekomendasi Kost Ter-grounding"])
        UC5(["Minta Ringkasan Pro-Kontra Ulasan Kost"])
        UC6(["Catat Log Pencarian Asisten (Opsional)"])
    end

    Pencari --> UC1
    Pencari --> UC5
    UC1 -.->|"include"| UC2
    UC1 -.->|"include"| UC3
    UC3 --> DB
    UC3 -.->|"opsional framing jawaban"| LLM
    UC3 --> UC4
    UC5 --> DB
    UC1 -.->|"extend"| UC6
```

---

## 2. Activity Diagram v2.0 — Pencarian Bahasa Natural Ter-grounding

```mermaid
flowchart TD
    A([Mulai]) --> B[Pencari mengetik kueri bebas, mis. 'kost putri dekat UNRI dibawah 800rb ada WiFi']
    B --> C[Sanitasi input prompt dari karakter/injeksi berbahaya]
    C --> D{Lolos rate limit fcntl.flock?}
    D -- Tidak --> E[Kembalikan 429 Too Many Requests]
    D -- Ya --> F[Parser kueri mengekstrak harga maks, tipe gender, area kampus Pekanbaru, fasilitas]
    F --> G[Query tabel public.kosts nyata via filter kompatibel list_public_kost]
    G --> H{Hasil kost nyata ditemukan?}
    H -- Tidak --> I[Jawab jujur bahwa kost dengan kriteria tersebut belum tersedia]
    H -- Ya --> J[Susun jawaban ringkas + validasi allowlist ID kost nyata]
    J --> K[Simpan log non-sensitif ke assistant_search_logs]
    K --> L[Tampilkan jawaban + kartu kost yang dapat diklik langsung ke detail]
    L --> M([Selesai])
    E --> M
    I --> M
```

---

## 3. Sequence Diagram v2.0 — Pencarian Asisten & Ringkasan Pro-Kontra Ulasan

```mermaid
sequenceDiagram
    actor Pencari
    participant Client as Web BFF / Android Retrofit
    participant API as FastAPI (app/assistant.py)
    participant KostSvc as app/kosts.py (list_public_kost)
    participant DB as PostgreSQL 16

    Note over Pencari,DB: Alur 1: Pencarian Kost Bahasa Natural
    Pencari->>Client: Kirim pesan pencarian bahasa natural
    Client->>API: POST /api/v1/assistant/search (JWT)
    API->>API: sanitize_user_prompt() + cek rate limit fcntl.flock
    API->>API: Parse harga, gender, kampus Pekanbaru, fasilitas
    API->>KostSvc: Cari kost APPROVED dari PostgreSQL nyata
    KostSvc->>DB: SELECT public.kosts ...
    DB-->>KostSvc: Daftar kost nyata
    KostSvc-->>API: Kost ter-enrich
    API->>API: Validasi allowlist ID (dilarang mengarang kost/harga)
    API->>DB: INSERT public.assistant_search_logs (opsional)
    API-->>Client: 200 OK (reply + parsed_filters + items nyata)

    Note over Pencari,DB: Alur 2: Ringkasan Pro-Kontra Ulasan Kost
    Pencari->>Client: Buka detail kost / klik Ringkas Ulasan
    Client->>API: GET /api/v1/assistant/reviews-summary/{kost_id}
    API->>DB: SELECT public.reviews WHERE kost_id = {kost_id}
    DB-->>API: Kumpulan ulasan nyata penghuni
    API->>API: Kelompokkan poin kelebihan (pros) & kekurangan (cons) nyata
    API-->>Client: 200 OK (summary, pros, cons, review_count)
```

---

## 4. Class Diagram v2.0

```mermaid
classDiagram
    class AssistantSearchRequest {
        +string query
        +int limit
    }

    class AssistantSearchResponse {
        +string reply
        +dict parsed_filters
        +list~dict~ items
        +int total_found
        +bool grounded
    }

    class ReviewSummaryResponse {
        +bigint kost_id
        +int review_count
        +float average_rating
        +string summary
        +list~string~ pros
        +list~string~ cons
    }

    class AssistantService {
        +sanitize_user_prompt(text) string
        +parse_natural_query(text) dict
        +search_grounded_kosts(query, user_id) AssistantSearchResponse
        +summarize_kost_reviews(kost_id) ReviewSummaryResponse
    }

    AssistantService ..> AssistantSearchRequest
    AssistantService ..> AssistantSearchResponse
    AssistantService ..> ReviewSummaryResponse
```

---

## 5. ERD v2.0 (Additive PostgreSQL 16)

```mermaid
erDiagram
    USERS ||--o{ ASSISTANT_SEARCH_LOGS : queries
    KOSTS ||--o{ REVIEWS : receives
    ASSISTANT_SEARCH_LOGS {
        bigint id PK
        bigint user_id FK
        text query_text
        jsonb parsed_filters
        int result_count
        timestamptz created_at
    }
```

---

## 6. Perbedaan Nyata v1.0 vs v2.0
- **v1.0:** Pencarian hanya memakai filter form manual (dropdown tipe, input harga, pencarian teks biasa) dan pengguna harus membaca seluruh ulasan satu per satu.
- **v2.0:** Menambahkan asisten pencarian bahasa natural ter-grounding data PostgreSQL nyata (`app/assistant.py`), proteksi anti-halusinasi & sanitasi prompt + rate limit lintas-worker (`fcntl.flock`), ringkasan otomatis poin pro-kontra dari `public.reviews` nyata, serta tampilan ruang chat penuh di Web (`/app/asisten`) dan Android (`AssistantAiActivity`).
