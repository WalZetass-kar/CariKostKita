# Rancangan UML v2.0 — Fitur B (Ihwal)
**Modul:** Kontrak Sewa Digital (*E-Contract*) & Pengingat Jatuh Tempo Sewa  
**Penanggung Jawab:** Ihwal Maulana  
**Target Sistem:** Backend FastAPI (`app/contracts.py`), PostgreSQL 16 (`database/migrations/20261211_v2_feature_b_contracts.sql`), Web Portal (`Landing Page/app/app/kontrak/`, `Landing Page/app/pemilik/pemesanan/`, `Landing Page/components/contracts/SignatureCanvas.tsx`), dan Android Java MVVM (`ContractDetailActivity.java`, `OwnerContractListActivity.java`, `SignaturePadView.java`).

---

## 1. Use Case Diagram v2.0 (Fitur B)

```mermaid
flowchart LR
    Pemilik["Pemilik Kost (Owner)"]
    Pencari["Pencari / Penghuni (Seeker)"]
    Scheduler["Trigger Pengingat Jatuh Tempo"]

    subgraph Fitur_B["CariKostKita v2.0 — Modul E-Contract & Jatuh Tempo"]
        UC1(["Terbitkan / Perbarui Draf E-Contract dari Booking"])
        UC2(["Lihat Ringkasan Kontrak & Tata Tertib"])
        UC3(["Setujui Tata Tertib & Tanda Tangan Digital"])
        UC4(["Verifikasi Segel Digital SHA-256 Kontrak"])
        UC5(["Ajukan Perpanjangan Sewa / Check-Out"])
        UC6(["Setujui / Tolak Pengajuan Perpanjangan / Check-Out"])
        UC7(["Kirim Pengingat Jatuh Tempo H-7 & H-3 (In-App & Email)"])
    end

    Pemilik --> UC1
    Pemilik --> UC2
    Pemilik --> UC6
    Pemilik --> UC7
    Pencari --> UC2
    Pencari --> UC3
    Pencari --> UC4
    Pencari --> UC5
    Scheduler --> UC7
```

---

## 2. Activity Diagram v2.0 — Siklus Hidup Kontrak Sewa Digital

```mermaid
flowchart TD
    A([Mulai]) --> B[Booking disetujui / lunas oleh Pemilik]
    B --> C[Pemilik menerbitkan Draf E-Contract + tata tertib & catatan]
    C --> D[Status kontrak: MENUNGGU_TTD_PENGHUNI]
    D --> E[Calon penghuni membaca ringkasan sewa, deposit & tata tertib]
    E --> F[Penghuni mencentang persetujuan & membubuhkan tanda tangan kanvas/ketik]
    F --> G[Server menghitung hash SHA-256 dokumen & end_date sewa]
    G --> H[Status kontrak: AKTIF]
    H --> I{Mendekati end_date H-7 / H-3?}
    I -- Ya --> J[Kirim notifikasi in-app & email pengingat jatuh tempo]
    J --> K{Keputusan penghuni}
    I -- Tidak --> K
    K -- Perpanjang --> L[Ajukan EXTEND + jumlah bulan ke lease_renewals]
    K -- Check-Out --> M[Ajukan CHECKOUT ke lease_renewals]
    L --> N{Keputusan Pemilik}
    M --> N
    N -- DISETUJUI --> O[Perpanjang end_date atau tutup kontrak & selesaikan sewa]
    N -- DITOLAK --> P[Catat alasan & beri tahu penghuni]
    O --> Q([Selesai])
    P --> Q
```

---

## 3. Sequence Diagram v2.0 — Penerbitan, Tanda Tangan & Perpanjangan Kontrak

```mermaid
sequenceDiagram
    actor Pemilik
    actor Pencari
    participant Client as Web BFF / Android Retrofit
    participant API as FastAPI (app/contracts.py)
    participant DB as PostgreSQL 16
    participant Mailer as app/mailer.py

    Note over Pemilik,DB: Alur 1: Penerbitan Draf Kontrak dari Booking
    Pemilik->>Client: Terbitkan Draf E-Contract (booking_id, custom_terms)
    Client->>API: POST /api/v1/contracts/from-booking/{booking_id} (JWT)
    API->>DB: Validasi kepemilikan booking & kost dari JWT
    API->>DB: INSERT/UPDATE public.lease_contracts (status='MENUNGGU_TTD_PENGHUNI')
    API->>DB: INSERT public.notifications untuk pencari
    API-->>Client: 201 Created + contract detail

    Note over Pencari,DB: Alur 2: Tanda Tangan Digital Penghuni
    Pencari->>Client: Centang persetujuan + gambar tanda tangan
    Client->>API: POST /api/v1/contracts/{id}/sign (JWT)
    API->>API: Hitung document_hash (SHA-256)
    API->>DB: UPDATE public.lease_contracts SET status='AKTIF', signed_at=NOW()
    API->>DB: INSERT public.notifications untuk pemilik
    API-->>Client: 200 OK + kontrak aktif & segel SHA-256

    Note over Pencari,Mailer: Alur 3: Pengingat Jatuh Tempo & Perpanjangan
    Pemilik->>API: POST /api/v1/contracts/reminders/run (JWT)
    API->>DB: Cari kontrak AKTIF dengan sisa hari <= 7 atau <= 3
    API->>DB: INSERT public.notifications + update reminder_h7/h3_sent_at
    API->>Mailer: Kirim email pengingat jatuh tempo
    Pencari->>API: POST /api/v1/contracts/{id}/renewal (EXTEND / CHECKOUT)
    Pemilik->>API: PATCH /api/v1/contracts/renewals/{renewal_id}/decision
    API->>DB: Perbarui status lease_renewals & end_date lease_contracts
```

---

## 4. Class Diagram v2.0

```mermaid
classDiagram
    class ContractCreateRequest {
        +list~string~ custom_rules
        +string custom_terms
    }

    class ContractSignRequest {
        +bool agree_terms
        +string signature_data
    }

    class ContractRenewalRequest {
        +Literal action_type
        +int additional_months
        +string notes
    }

    class RenewalDecisionRequest {
        +Literal decision
        +string owner_note
    }

    class LeaseContract {
        +bigint id
        +string contract_number
        +bigint booking_id
        +bigint kost_id
        +bigint room_id
        +bigint owner_id
        +bigint tenant_user_id
        +date start_date
        +date end_date
        +int duration_months
        +numeric monthly_price
        +numeric deposit_amount
        +jsonb rules_snapshot
        +string status
        +string document_hash
        +timestamptz signed_at
    }

    class LeaseRenewal {
        +bigint id
        +bigint contract_id
        +bigint requester_id
        +string action_type
        +int additional_months
        +string status
        +string notes
        +string owner_note
    }

    LeaseContract "1" --> "0..*" LeaseRenewal : has
```

---

## 5. ERD v2.0 (Additive PostgreSQL 16)

```mermaid
erDiagram
    USERS ||--o{ LEASE_CONTRACTS : "owns / signs"
    BOOKINGS ||--o| LEASE_CONTRACTS : generates
    KOSTS ||--o{ LEASE_CONTRACTS : covers
    ROOMS ||--o{ LEASE_CONTRACTS : assigns
    LEASE_CONTRACTS ||--o{ LEASE_RENEWALS : tracks
    USERS ||--o{ NOTIFICATIONS : receives
```

---

## 6. Perbedaan Nyata v1.0 vs v2.0
- **v1.0:** Hanya menyediakan ringkasan teks statis kontrak pada `GET /api/v1/bookings/{id}/contract` tanpa penyimpanan dokumen, tanpa tanda tangan digital, dan tanpa pengingat jatuh tempo.
- **v2.0:** Menambahkan tabel additive `public.lease_contracts` dan `public.lease_renewals` (`BIGINT` FK), tanda tangan digital kanvas + segel integritas SHA-256, alur perpanjangan/check-out dua arah, pengingat jatuh tempo H-7 & H-3 (in-app & email), serta dukungan penuh di Web dan Android (Pencari & Pemilik).
