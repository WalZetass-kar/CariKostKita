# Rancangan UML v2.0 — Fitur I (Ezar)
**Modul:** Pembukuan Keuangan Pemilik, Catatan Pengeluaran Perbaikan & Ekspor Laporan  
**Penanggung Jawab:** Ezar Muhammad Akbar Firdaus (`202522001`)  
**Target Sistem:** Backend FastAPI (`app/owner_ledger.py`), PostgreSQL 16 (`database/migrations/`), Web Portal (`Landing Page/app/pemilik/pembukuan`), dan Android Java MVVM (`CariKostKita mobile app/`).

---

## 1. Use Case Diagram v2.0 (Fitur I)

```mermaid
flowchart LR
    Pemilik["Pemilik Kost (Owner)"]

    subgraph Fitur_I["CariKostKita v2.0 — Modul Pembukuan Keuangan Pemilik"]
        UC1(["Lihat Ringkasan Arus Kas & Okupansi"])
        UC2(["Catat Pengeluaran Operasional / Perbaikan"])
        UC3(["Tautkan Pengeluaran ke Tiket Maintenance"])
        UC4(["Lihat & Filter Riwayat Pengeluaran"])
        UC5(["Hapus Catatan Pengeluaran Milik Sendiri"])
        UC6(["Ekspor Laporan Pembukuan CSV / PDF"])
    end

    Pemilik --> UC1
    Pemilik --> UC2
    UC2 -.->|"extend (opsional)"| UC3
    Pemilik --> UC4
    Pemilik --> UC5
    Pemilik --> UC6
```

---

## 2. Activity Diagram v2.0 — Pencatatan Pengeluaran & Rekap Arus Kas

```mermaid
flowchart TD
    A([Mulai]) --> B[Pemilik membuka menu Pembukuan Keuangan]
    B --> C[Server ambil owner_id dari JWT via app/auth.py]
    C --> D[Agregasi invoices LUNAS = Pemasukan]
    D --> E[Agregasi invoices BELUM_BAYAR / MENUNGGU_VERIFIKASI = Tunggakan]
    E --> F[Agregasi kost_expenses = Total Pengeluaran]
    F --> G[Hitung Laba Bersih = Pemasukan - Pengeluaran & Okupansi Kamar]
    G --> H{Pemilik tambah pengeluaran baru?}
    H -- Ya --> I[Validasi kepemilikan kost_id & opsional ticket_id]
    I --> J[Simpan ke public.kost_expenses]
    J --> D
    H -- Ekspor Laporan --> K{Format ekspor?}
    K -- CSV --> L[Download file .csv dari GET /api/v1/owner/ledger/export]
    K -- PDF --> M[Cetak / Simpan PDF laporan terformat dari Web Portal]
    L --> N([Selesai])
    M --> N
```

---

## 3. Sequence Diagram v2.0 — Ringkasan Arus Kas & Ekspor CSV

```mermaid
sequenceDiagram
    actor Pemilik
    participant Client as Web /pemilik/pembukuan & Android
    participant API as FastAPI (app/owner_ledger.py)
    participant DB as PostgreSQL 16

    Pemilik->>Client: Buka Pembukuan (filter kost_id / bulan)
    Client->>API: GET /api/v1/owner/ledger/summary (JWT)
    API->>DB: SELECT kosts WHERE owner_id = caller_id
    API->>DB: SELECT invoices WHERE owner_id = caller_id
    API->>DB: SELECT kost_expenses WHERE owner_id = caller_id
    API-->>Client: Pemasukan, Tunggakan, Pengeluaran, Laba Bersih, Okupansi

    Pemilik->>Client: Tambah pengeluaran perbaikan (opsional ticket_id)
    Client->>API: POST /api/v1/owner/ledger/expenses (JWT)
    API->>DB: Verifikasi kost_id milik caller_id
    API->>DB: INSERT INTO public.kost_expenses
    API-->>Client: 201 Created

    Pemilik->>Client: Klik Ekspor CSV
    Client->>API: GET /api/v1/owner/ledger/export?format=csv (JWT)
    API-->>Client: text/csv Attachment
```

---

## 4. Class Diagram v2.0 — Backend Ledger Service & Schema

```mermaid
classDiagram
    class ExpenseCreate {
        +int kost_id
        +int ticket_id
        +string category
        +string title
        +float amount
        +date expense_date
        +string notes
    }

    class OwnerLedgerSummary {
        +float total_income
        +float total_arrears
        +float total_expenses
        +float net_profit
        +int total_rooms
        +int occupied_rooms
        +float occupancy_rate_pct
        +list~dict~ per_kost_breakdown
    }

    class OwnerLedgerService {
        +get_ledger_summary(context, kost_id, year, month) OwnerLedgerSummary
        +list_expenses(context, kost_id, year, month) list~dict~
        +create_expense(context, payload) dict
        +delete_expense(context, expense_id) dict
        +export_ledger_csv(context, kost_id, year, month) Response
    }

    OwnerLedgerService --> ExpenseCreate
    OwnerLedgerService --> OwnerLedgerSummary
```

---

## 5. Entity Relationship Diagram (ERD) v2.0 — Tabel `public.kost_expenses`

```mermaid
erDiagram
    users ||--o{ kost_expenses : "mencatat (owner_id)"
    kosts ||--o{ kost_expenses : "memiliki biaya"
    maintenance_tickets ||--o{ kost_expenses : "ditautkan (opsional)"

    kost_expenses {
        bigint id PK
        bigint owner_id FK
        bigint kost_id FK
        bigint ticket_id FK
        text category
        text title
        numeric amount
        date expense_date
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
```
