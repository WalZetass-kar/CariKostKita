# Design System — CariKostKita (`Landing Page`)

Dokumen ini mendefinisikan sistem visual resmi platform web CariKostKita agar seluruh halaman publik, pencarian, detail kost, serta portal pengguna/pemilik/admin tetap konsisten dan mudah dipelihara.

## 1. Palet Warna & Token Semantik (`app/globals.css` & `tailwind.config.ts`)

| Peran | Token CSS | Nilai Hex | Kontras / Penggunaan |
|---|---|---|---|
| **Brand Utama** | `--brand` | `#790F13` | Tombol primer, fokus aktif, identitas header & aksen maroon |
| **Brand Hover** | `--brand-hover` | `#5F0C0F` | Hover tombol primer dan state aktif kuat |
| **Brand Gelap** | `--brand-deep` | `#3A090B` | Latar hero, footer gelap, card spotlight peta, floating bar perbandingan |
| **Brand Lembut** | `--brand-soft` | `#FDF2F2` | Latar chip aktif, badge terpilih, status info lembut |
| **Canvas Halaman** | `--bg-canvas` | `#FCFAF5` | Latar utama seluruh halaman (putih tulang hangat) |
| **Surface Kartu** | `--bg-surface` | `#FFFFFF` | Kartu kost, form, modal, sidebar panel |
| **Subtle Surface** | `--bg-subtle` | `#F6F2EA` | Section sekunder, tag fasilitas, placeholder gambar |
| **Teks Primer** | `--text-primary` | `#261B19` | Judul dan isi konten utama |
| **Teks Sekunder** | `--text-secondary` | `#5C4E4B` | Deskripsi dan subjudul |
| **Teks Redup (AA)** | `--text-muted` | `#6A5D5A` | Caption, label meta, placeholder (`>=6.05:1` pada `#FFFFFF`/`#FCFAF5`) |
| **Emas Aksen (Gelap)** | `--gold-light` | `#E8C589` | Label dan highlight di atas latar maroon gelap `#3A090B` |
| **Emas Aksen (Terang)** | `--gold-ink` | `#7E5111` | Label/nomor aksen di atas permukaan terang |
| **WhatsApp AA** | `--whatsapp` | `#15803D` | Tombol floating WhatsApp dengan teks putih (`>=5.1:1`) |

## 2. Tipografi & Skala

- **Font Family**: `Plus Jakarta Sans` (`--font-jakarta` dimuat lewat `next/font/google`), disinkronkan di `tailwind.config.ts` dan `globals.css`.
- **Angka Tabular**: Gunakan `tabular-nums` pada harga bulanan, jarak kampus (`m`/`km`), simulasi sewa, dan nomor halaman agar kolom angka tetap sejajar.
- **Keterbacaan Minimum**: Teks fungsional/meta minimum `text-xs` (`12px`); hindari teks `10px–11px` untuk konten interaktif.

## 3. Tata Letak, Radius & Aksesibilitas

- **Header & Footer Publik Terpadu**: Seluruh halaman publik (`/`, `/cari`, `/kost/[slug]`, `/cara-kerja`, `/tentang`, `/kontak`, `/faq`, `/terms`, `/privacy`, `/syarat-ketentuan`, `/kebijakan-privasi`) menggunakan `PublicNavbar` (`variant="floating"` di `/`, `variant="sticky"` di halaman lain) dan `PublicFooter`.
- **Target Sentuh Minimum**: Seluruh tombol aksi, tab, favorit, pagination, dan ikon menu memakai minimal `44×44px` (`min-h-[44px]` / `h-11`).
- **Radius & Border**: Kartu memakai `rounded-2xl` dengan border penuh `1px solid #E8E0D5` (hindari accent stripe satu sisi pada elemen membulat dan hindari kartu bersarang).
- **Browser Surfaces**: Seleksi teks memakai tint maroon `rgba(121, 15, 19, 0.14)`, `:focus-visible` menggunakan ring `2px solid #790F13`, dan `accent-color: #790F13`.

## 4. Komponen Inti yang Dipakai Ulang

- `KostCard` (`components/kost/KostCard.tsx`): Satu komponen kartu untuk koleksi unggulan di beranda, hasil `/cari`, `/app`, dan `/app/favorit` — mendukung toggle favorit, fallback `onError` untuk URL foto eksternal yang gagal muat, jarak kampus opsional, serta seleksi Bandingkan.
- `SearchWidget` (`components/kost/SearchWidget.tsx`): Form pencarian terpadu varian `hero` dan `wide` dengan validasi inline `hargaMin > hargaMax` (`role="alert"`) dan ikatan `htmlFor`/`id`.
- `KostDetailView` (`components/kost/KostDetailView.tsx`): Galeri dengan `onError` auto-fallback, pilihan kamar interaktif terhubung ke `Simulasi Biaya Sewa`, peta lokasi `singleLocationMode`, modal ajakan masuk kontekstual untuk tamu, serta sticky bottom conversion bar pada mobile (`<1024px`).
- `HorizontalScrollStory` (`components/landing/MotionPrimitives.tsx`): Showcase 4 tab aksesibel dengan dukungan keyboard (`ArrowLeft` / `ArrowRight`) tanpa scroll-jacking.
