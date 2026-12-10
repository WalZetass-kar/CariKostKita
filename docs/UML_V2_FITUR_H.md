# Rancangan UML v2.0 — Fitur H (Ezar)
**Modul:** Mesin Promo, Voucher Masuk Kuliah & Diskon Sewa Tahunan  
**Penanggung Jawab:** Ezar Muhammad Akbar Firdaus (`202522001`)  
**Target Sistem:** Backend FastAPI (`app/vouchers.py`, `app/bookings.py`), PostgreSQL 16 (`database/migrations/`), Web Portal (`Landing Page/`), dan Android Java MVVM (`CariKostKita mobile app/`).

---

## 1. Use Case Diagram v2.0 (Fitur H)

```mermaid
flowchart LR
    Pemilik["Pemilik Kost (Owner)"]
    Admin["Admin / Staff"]
    Pencari["Pencari Kost (User)"]

    subgraph Fitur_H["CariKostKita v2.0 — Modul Mesin Promo & Voucher"]
        UC1(["Kelola Voucher Properti (CRUD)"])
        UC2(["Kelola Voucher Global Platform (Admin)"])
        UC3(["Lihat Daftar Promo / Voucher Aktif"])
        UC4(["Validasi & Simulasi Diskon Kode Voucher"])
        UC5(["Terapkan Voucher saat Ajukan Booking"])
        UC6(["Catat Penukaran & Kurangi Kuota Voucher"])
    end

    Pemilik --> UC1
    Admin --> UC2
    Pencari --> UC3
    Pencari --> UC4
    Pencari --> UC5
    UC5 -.->|"include"| UC4
    UC5 -.->|"include"| UC6
```

---

## 2. Activity Diagram v2.0 — Validasi & Penerapan Voucher Saat Booking

```mermaid
flowchart TD
    A([Mulai]) --> B[Pencari memilih kost, tanggal masuk, & durasi sewa]
    B --> C{Memasukkan kode voucher?}
    C -- Tidak --> D[Hitung total normal v1 tanpa diskon]
    C -- Ya --> E[Cek kode voucher di public.vouchers]
    E --> F{Voucher aktif, dalam masa berlaku, & kuota > 0?}
    F -- Tidak --> G[Kembalikan pesan error validasi spesifik]
    F -- Ya --> H{Cek scope kost_id & min_duration_months?}
    H -- Tidak memenuhi --> G
    H -- Memenuhi --> I[Hitung diskon PERCENTAGE atau FIXED dengan max_discount_amount]
    I --> J[Kurangi total_amount secara aman >= 0]
    J --> K[Simpan booking dengan voucher_code & discount_amount]
    K --> L[Catat voucher_redemptions & increment used_count]
    D --> M([Booking Tersimpan])
    L --> M
```

---

## 3. Sequence Diagram v2.0 — Validasi & Redeem Voucher

```mermaid
sequenceDiagram
    actor Pemilik
    actor Pencari
    participant Client as Web BFF / Android Retrofit
    participant VoucherAPI as FastAPI (app/vouchers.py)
    participant BookingAPI as FastAPI (app/bookings.py)
    participant DB as PostgreSQL 16

    Pemilik->>Client: Buat voucher (kode, tipe diskon, kuota, min bulan)
    Client->>VoucherAPI: POST /api/v1/vouchers (JWT Owner/Admin)
    VoucherAPI->>DB: INSERT INTO public.vouchers
    DB-->>VoucherAPI: Voucher created

    Pencari->>Client: Input kode voucher di form booking
    Client->>VoucherAPI: POST /api/v1/vouchers/validate
    VoucherAPI->>DB: SELECT voucher + cek kuota, tanggal, & durasi
    VoucherAPI-->>Client: Valid + nominal diskon & total akhir

    Pencari->>Client: Submit Booking dengan voucher_code
    Client->>BookingAPI: POST /api/v1/bookings (JWT Pencari)
    BookingAPI->>VoucherAPI: validate_and_apply_voucher(...)
    BookingAPI->>DB: INSERT bookings (total_amount terpotong)
    BookingAPI->>DB: INSERT voucher_redemptions + UPDATE vouchers.used_count
    BookingAPI-->>Client: 201 Created (booking + info diskon)
```

---

## 4. Class Diagram v2.0 — Domain Voucher & Redemption

```mermaid
classDiagram
    class VoucherCreate {
        +string code
        +string title
        +string description
        +string discount_type
        +float discount_value
        +float max_discount_amount
        +int min_duration_months
        +int quota
        +int kost_id
        +datetime starts_at
        +datetime expires_at
    }

    class VoucherValidateRequest {
        +string code
        +int kost_id
        +int duration_months
        +float base_amount
    }

    class VoucherService {
        +evaluate_voucher(db, code, kost_id, duration_months, base_amount, user_id) dict
        +record_redemption(db, voucher_id, user_id, booking_id, discount_amount) void
        +list_public_vouchers(db, kost_id) list~dict~
        +create_voucher(context, payload) dict
    }

    class VoucherRedemption {
        +int id
        +int voucher_id
        +int user_id
        +int booking_id
        +int invoice_id
        +float discount_amount
        +datetime redeemed_at
    }

    VoucherService --> VoucherCreate
    VoucherService --> VoucherValidateRequest
    VoucherService --> VoucherRedemption
```

---

## 5. Entity Relationship Diagram (ERD) v2.0 — Tambahan Tabel & Kolom Fitur H

```mermaid
erDiagram
    users ||--o{ vouchers : "membuat (owner/admin)"
    kosts ||--o{ vouchers : "berlaku pada (opsional)"
    vouchers ||--o{ voucher_redemptions : "ditukar"
    users ||--o{ voucher_redemptions : "menukar"
    bookings ||--o{ voucher_redemptions : "menerapkan"

    vouchers {
        bigint id PK
        bigint owner_id FK
        bigint kost_id FK
        text code UK
        text title
        text discount_type
        numeric discount_value
        numeric max_discount_amount
        int min_duration_months
        int quota
        int used_count
        boolean is_active
        timestamptz starts_at
        timestamptz expires_at
    }

    voucher_redemptions {
        bigint id PK
        bigint voucher_id FK
        bigint user_id FK
        bigint booking_id FK
        bigint invoice_id FK
        numeric discount_amount
        timestamptz redeemed_at
    }

    bookings {
        bigint id PK
        numeric total_amount
        text voucher_code
        numeric discount_amount
    }
```
