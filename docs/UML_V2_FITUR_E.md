# Rancangan UML v2.0 — Fitur E (Iqbal)
**Modul:** Rincian Tagihan Utilitas & Kalkulator Biaya Hidup Kost  
**Penanggung Jawab:** M. Iqbal Maulana  
**Target Sistem:** Backend FastAPI (`app/utilities.py`), PostgreSQL 16 (`database/migrations/20261213_v2_feature_e_utilities_calculator.sql`), Web Portal (`Landing Page/`), dan Android Java (`CariKostKita mobile app/`).

---

## Ringkasan Peningkatan v2.0 & Kompatibilitas v1.0

| Aspek | Kondisi v1.0 | Peningkatan v2.0 (Fitur E) | Guardrail Kompatibilitas v1.0 |
|---|---|---|---|
| **Biaya Tambahan Kost** | Teks bebas tunggal (`biaya_tambahan`) / harga dasar `price_min` | Tabel terstruktur `public.kost_fee_components` (listrik, air, kebersihan, parkir, WiFi, dll.) dengan tipe tagihan & sifat wajib/opsional | Tidak menghapus/mengubah kolom `public.kosts` maupun output `_enrich_kost()` di `app/kosts.py` |
| **Rincian Tagihan (Invoice)** | Hanya nominal total `public.invoices.amount` | Tabel additive `public.invoice_line_items` (FK `BIGINT` ke `invoices.id`), sinkron otomatis dengan `invoices.amount` serta menjaga `discount_amount` (Fitur H) | Invoice v1 tanpa `invoice_line_items` tetap mengembalikan `200 OK` (`line_items: []`, `is_legacy_invoice: true`); tidak merusak modul Pembayaran (Ihwal) & Pembukuan (Ezar) |
| **Estimasi Biaya Bulanan** | Simulasi perkalian `harga * bulan` sederhana | **Kalkulator Biaya Hidup Bulanan** interaktif (sewa kamar + utilitas + ongkos Haversine ke kampus + preset anggaran + sinergi Halte TMP terdekat), tersedia di halaman detail kost, menu sidebar `/app/kalkulator` (Web), serta menu Profil -> `LivingCostCalculatorActivity` (Android) lengkap dengan mode Simulasi Mandiri | Di-load client-side non-blocking di halaman detail kost agar tidak memperlambat SSR `/` atau `/cari` |

---

## 1. Use Case Diagram v2.0 (Fitur E)

```mermaid
flowchart LR
    Pencari["Pencari / Penghuni Kost (User)"]
    Pemilik["Pemilik Kost (Owner)"]
    System["Sistem Kalkulasi & Sinkronisasi Tagihan"]

    subgraph Fitur_E["CariKostKita v2.0 - Modul Rincian Utilitas & Kalkulator Biaya Hidup"]
        UC1(["Kelola Komponen Biaya Tambahan per Kost"])
        UC2(["Susun & Perbarui Rincian Item Tagihan (Invoice Line Items)"])
        UC3(["Lihat Transparansi Komponen Biaya di Detail Kost"])
        UC4(["Gunakan Kalkulator Total Biaya Hidup Bulanan"])
        UC5(["Lihat Rincian Item pada Tagihan Saya (My Kost)"])
        UC6(["Sinkronkan Total Invoice & Validasi Status Tagihan"])
    end

    Pemilik --> UC1
    Pemilik --> UC2
    Pencari --> UC3
    Pencari --> UC4
    Pencari --> UC5
    UC2 -.->|"include / wajib sinkron"| UC6
    System --> UC6
```

---

## 2. Activity Diagram v2.0 — Pengelolaan Utilitas, Kalkulator & Rincian Invoice

```mermaid
flowchart TD
    A(["Mulai"]) --> B{"Peran Pengguna?"}

    B -- "Pemilik (Login JWT)" --> C["Pilih properti kost milik sendiri"]
    C --> D["Tambah / ubah komponen biaya ke public.kost_fee_components"]
    D --> E{"Ingin merinci tagihan penyewa?"}
    E -- "Tidak" --> Z(["Selesai"])
    E -- "Ya" --> F["Pilih invoice milik kost dengan status BELUM_BAYAR atau DITOLAK"]
    F --> G{"Status invoice sudah LUNAS / MENUNGGU_VERIFIKASI?"}
    G -- "Ya" --> H["Tolak perubahan dengan HTTP 409 Conflict"]
    H --> Z
    G -- "Tidak" --> I["Simpan item ke public.invoice_line_items"]
    I --> J["Hitung subtotal item dikurangi discount_amount (Fitur H)"]
    J --> K["Update public.invoices.amount secara konsisten"]
    K --> Z

    B -- "Pencari / Penghuni" --> L["Buka halaman Detail Kost (/kost/[slug] atau APK)"]
    L --> M["Muat komponen biaya aktif via GET /api/v1/kost/{kost_id}/fees"]
    M --> N["Pilih tipe kamar, komponen opsional, kampus tujuan & moda transport"]
    N --> O["Kirim kalkulasi ke POST /api/v1/utilities/calculator"]
    O --> P["Tampilkan rincian Sewa + Utilitas + Ongkos Haversine + Total Bulanan"]
    P --> Q{"Penghuni membuka Riwayat Tagihan?"}
    Q -- "Tidak" --> Z
    Q -- "Ya" --> R["Panggil GET /api/v1/invoices/{invoice_id}/line-items"]
    R --> S{"Invoice memiliki baris line_items?"}
    S -- "Ya" --> T["Tampilkan rincian item tagihan per komponen"]
    S -- "Tidak (Invoice v1)" --> U["Fallback tampilkan nominal total invoices.amount tanpa error"]
    T --> Z
    U --> Z
```

---

## 3. Sequence Diagram v2.0 — Kalkulator Biaya Hidup & Rincian Item Tagihan

```mermaid
sequenceDiagram
    actor Pencari
    actor Pemilik
    participant Client as Web BFF / Android Retrofit
    participant API as FastAPI (app/utilities.py)
    participant Auth as app/auth.py
    participant DB as PostgreSQL 16

    Note over Pemilik,DB: Alur 1 - Pemilik Mengelola Komponen Biaya Kost
    Pemilik->>Client: Input komponen (Listrik, Air, Sampah, Parkir)
    Client->>API: POST /api/v1/owner/kosts/{kost_id}/fees (JWT)
    API->>Auth: get_authenticated_context() & get_app_user_id()
    Auth-->>API: owner_id dari token (bukan body klien)
    API->>DB: SELECT id, owner_id FROM public.kosts WHERE id = kost_id
    DB-->>API: Verifikasi kepemilikan kost
    API->>DB: INSERT INTO public.kost_fee_components
    DB-->>API: Data komponen tersimpan
    API-->>Client: 201 Created

    Note over Pencari,DB: Alur 2 - Pencari Memakai Kalkulator Biaya Hidup (Publik)
    Pencari->>Client: Pilih kamar, kampus tujuan (UNRI/UIN/UIR/dll), moda transport
    Client->>API: POST /api/v1/utilities/calculator
    API->>DB: SELECT kosts, rooms, kost_fee_components (APPROVED & aktif)
    DB-->>API: Harga sewa, koordinat kost, daftar komponen biaya
    API->>API: Hitung jarak Haversine ke kampus & estimasi ongkos bulanan
    API-->>Client: 200 OK (sewa + utilitas + transport + total biaya hidup)

    Note over Pemilik,DB: Alur 3 - Pemilik Merinci Item Tagihan & Sinkronisasi Amount
    Pemilik->>Client: Simpan daftar rincian item invoice
    Client->>API: PUT /api/v1/invoices/{invoice_id}/line-items (JWT)
    API->>Auth: Validasi JWT & owner_id == invoice.owner_id
    API->>DB: SELECT invoice (cek status BELUM_BAYAR / DITOLAK & discount_amount)
    API->>DB: Replace baris public.invoice_line_items untuk invoice_id
    API->>DB: UPDATE public.invoices SET amount = MAX(0, subtotal - discount_amount)
    DB-->>API: Invoice tersinkron
    API-->>Client: 200 OK (line_items + updated_invoice_amount)

    Note over Pencari,DB: Alur 4 - Penghuni Melihat Rincian Tagihan (Kompatibel v1)
    Pencari->>Client: Buka detail tagihan di /app/profil atau MyKostActivity
    Client->>API: GET /api/v1/invoices/{invoice_id}/line-items (JWT)
    API->>Auth: Validasi pencari_id == user_id atau owner_id == user_id
    API->>DB: SELECT invoices & public.invoice_line_items
    DB-->>API: Data invoice + daftar item (bisa kosong untuk invoice v1)
    API-->>Client: 200 OK (line_items, is_legacy_invoice, total_amount)
```

---

## 4. Class Diagram v2.0 — Backend Service & Schema (`app/utilities.py`)

```mermaid
classDiagram
    class KostFeeComponentIn {
        +string name
        +string category
        +string billing_type
        +float amount
        +string unit_label
        +bool is_mandatory
        +bool is_active
        +string notes
    }

    class KostFeeComponentOut {
        +int id
        +int kost_id
        +string name
        +string category
        +string billing_type
        +float amount
        +string unit_label
        +bool is_mandatory
        +bool is_active
        +string notes
        +datetime created_at
        +datetime updated_at
    }

    class InvoiceLineItemIn {
        +int fee_component_id
        +string item_type
        +string description
        +float quantity
        +float unit_price
        +string notes
    }

    class InvoiceLineItemOut {
        +int id
        +int invoice_id
        +int fee_component_id
        +string item_type
        +string description
        +float quantity
        +float unit_price
        +float amount
        +string notes
    }

    class LivingCostCalculatorRequest {
        +int kost_id
        +int room_id
        +string campus_code
        +string transport_mode
        +int commute_days_per_month
        +list~int~ selected_optional_fee_ids
        +float extra_monthly_budget
    }

    class LivingCostCalculatorResponse {
        +int kost_id
        +float base_rent
        +float mandatory_fees_total
        +float optional_fees_total
        +float campus_distance_km
        +float estimated_transport_monthly
        +float extra_monthly_budget
        +float total_monthly_living_cost
        +list~dict~ breakdown
    }

    class UtilitiesService {
        +list_public_kost_fees(kost_id) dict
        +calculate_living_cost(payload) LivingCostCalculatorResponse
        +create_owner_fee(context, kost_id, payload) KostFeeComponentOut
        +update_owner_fee(context, kost_id, fee_id, payload) KostFeeComponentOut
        +delete_owner_fee(context, kost_id, fee_id) dict
        +get_invoice_line_items(context, invoice_id) dict
        +replace_invoice_line_items(context, invoice_id, items) dict
    }

    UtilitiesService --> KostFeeComponentIn
    UtilitiesService --> KostFeeComponentOut
    UtilitiesService --> InvoiceLineItemIn
    UtilitiesService --> InvoiceLineItemOut
    UtilitiesService --> LivingCostCalculatorRequest
    UtilitiesService --> LivingCostCalculatorResponse
```

---

## 5. Entity Relationship Diagram (ERD) v2.0 — Tambahan Tabel Fitur E

```mermaid
erDiagram
    users ||--o{ kosts : "memiliki"
    kosts ||--o{ kost_fee_components : "mendefinisikan biaya"
    kosts ||--o{ invoices : "menagih"
    invoices ||--o{ invoice_line_items : "dirinci menjadi"
    kost_fee_components ||--o{ invoice_line_items : "menjadi referensi"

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
        numeric price_min
        numeric price_max
        double latitude
        double longitude
    }

    invoices {
        bigint id PK
        bigint booking_id FK
        bigint kost_id FK
        bigint pencari_id FK
        bigint owner_id FK
        text invoice_number
        numeric amount
        text voucher_code
        numeric discount_amount
        text status
        date due_date
    }

    kost_fee_components {
        bigint id PK
        bigint kost_id FK
        text name
        text category
        text billing_type
        numeric amount
        text unit_label
        boolean is_mandatory
        boolean is_active
        text notes
        timestamptz created_at
        timestamptz updated_at
    }

    invoice_line_items {
        bigint id PK
        bigint invoice_id FK
        bigint fee_component_id FK
        text item_type
        text description
        numeric quantity
        numeric unit_price
        numeric amount
        text notes
        timestamptz created_at
        timestamptz updated_at
    }
```

---

## 6. Kontrak Endpoint & Keamanan Ringkas

| Method | Path | Akses | Fungsi |
|---|---|---|---|
| `GET` | `/api/v1/kost/{kost_id}/fees` | Publik | Daftar komponen biaya aktif suatu kost + ringkasan total wajib/opsional |
| `POST` | `/api/v1/utilities/calculator` | Publik | Kalkulator total biaya hidup bulanan (sewa + utilitas + estimasi ongkos kampus + budget tambahan) |
| `GET` | `/api/v1/owner/kosts/{kost_id}/fees` | Pemilik / Admin (`JWT`) | Daftar seluruh komponen biaya milik properti pemilik |
| `POST` | `/api/v1/owner/kosts/{kost_id}/fees` | Pemilik / Admin (`JWT`) | Tambah komponen biaya utilitas baru |
| `PATCH` | `/api/v1/owner/kosts/{kost_id}/fees/{fee_id}` | Pemilik / Admin (`JWT`) | Ubah komponen biaya utilitas |
| `DELETE` | `/api/v1/owner/kosts/{kost_id}/fees/{fee_id}` | Pemilik / Admin (`JWT`) | Hapus komponen biaya utilitas |
| `GET` | `/api/v1/invoices/{invoice_id}/line-items` | Pencari / Pemilik / Admin (`JWT`) | Baca rincian item tagihan (aman untuk invoice lama v1 tanpa line items) |
| `PUT` | `/api/v1/invoices/{invoice_id}/line-items` | Pemilik / Admin (`JWT`) | Perbarui rincian item tagihan & sinkronkan `invoices.amount` (hanya saat `BELUM_BAYAR`/`DITOLAK`) |

**Catatan BFF (`Landing Page/app/api/bff/[...path]/route.ts`):** Prefix `api/v1/owner` dan `api/v1/invoices` sudah terdaftar pada `PRIVATE_PREFIXES`, sedangkan `api/v1/kost/{kost_id}/fees` dan `api/v1/utilities/calculator` tetap terbuka untuk pengunjung publik di `/kost/[slug]`.

**Titik Akses UI Web & Android:**
- **Pencari (Web):** Sidebar Portal Pencari (`/app/kalkulator`) dengan mode *Berdasarkan Kost Nyata* & *Simulasi Mandiri*, widget di `/kost/[slug]` & `/app/kost/[slug]`, serta modal rincian tagihan di `/app/profil`.
- **Pencari (Android):** Menu Profil (`ProfileFragment` -> `LivingCostCalculatorActivity`), kartu utilitas & kalkulator di `DetailKostActivity`, serta dialog rincian tagihan di `MyKostActivity` & `BookingListActivity`.
- **Pemilik (Web & Android):** Pengelolaan komponen biaya di `/pemilik/properti/[id]` & `OwnerUtilityFeesActivity` (menu Profil Pemilik), serta editor rincian item tagihan (dengan 1-klik *Muat dari Komponen Biaya Kost*) di `/pemilik/pemesanan` & `BookingListActivity`.
