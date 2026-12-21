# UML v2.0 — G: Grup Patungan & Kecocokan Roommate

## Use case

```mermaid
flowchart LR
  P[Pencari kost] --> I[Pasang profil roommate]
  P --> M[Lihat skor kecocokan]
  P --> C[Buat grup patungan]
  P --> J[Gabung dengan kode undangan]
  C --> S[Estimasi sewa per anggota]
  J --> S
```

## Activity

```mermaid
flowchart TD
  A[Profil & preferensi] --> B[Hitung kesamaan gender, kampus, budget, gaya hidup]
  B --> C[Tampilkan skor dan rincian faktor]
  A --> D[Buat grup: sewa, area, kapasitas 2–6]
  D --> E[Server membuat kapten dan kode undangan]
  E --> F[Anggota memasukkan kode]
  F --> G{Kapasitas tersedia?}
  G -- Ya --> H[Tambahkan anggota & hitung patungan]
  G -- Tidak --> I[Tolak tanpa mengubah grup]
```

## ERD

```mermaid
erDiagram
  USERS ||--o{ ROOMMATE_POSTS : publishes
  USERS ||--o{ ROOMMATE_GROUPS : creates
  ROOMMATE_GROUPS ||--|{ ROOMMATE_GROUP_MEMBERS : contains
  USERS ||--o{ ROOMMATE_GROUP_MEMBERS : joins
  KOSTS ||--o{ ROOMMATE_GROUPS : optional_target
```

Skor hanya memakai preferensi yang diisi pengguna. Preferensi kosong tidak
dianggap cocok maupun tidak cocok, sehingga hasil tidak mengarang profil.
