# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Pencari Kost (Mahasiswa & Pekerja di Pekanbaru)**: Mahasiswa baru/lama (UNRI, UIN Suska Riau, UIR, PCR, UMRI, Unilak), pekerja, serta pendatang di Pekanbaru dan wilayah Riau/Sumatra yang mencari hunian bulanan terjangkau dengan lokasi jelas terhadap kampus/kantor dan kontak pemilik langsung.
- **Pemilik Kost**: Pemilik atau pengelola rumah kost/kontrakan yang ingin memasarkan kamar kosong, mengatur unit kamar dan tarif, serta melayani survei, booking, tagihan, dan chat calon penghuni lewat Web maupun Android.
- **Admin Moderasi**: Pengelola internal platform untuk verifikasi pemilik/properti, moderasi ulasan/chat, serta pengelolaan konfigurasi konten.

## Product Purpose

CariKostKita membantu pencari kost di Pekanbaru menemukan, membandingkan, mengevaluasi jarak lokasi, dan menghubungi pemilik kost secara langsung dengan friksi minimal—sekaligus memberi pemilik kost portal manajemen properti, kamar, booking, dan komunikasi penghuni yang tersinkron real-time antara Web Portal dan aplikasi Android (`v1.0`).

## Positioning

Marketplace hunian kost terfokus untuk pasar Pekanbaru dengan identitas visual maroon (`#790F13`) dan putih tulang hangat (`#FCFAF5`), mengutamakan kedekatan terhadap 6 kampus utama Pekanbaru, peta interaktif spasial Leaflet, komunikasi langsung tanpa komisi perantara (Chat WebSocket + WhatsApp pemilik), serta sinkronisasi penuh ke aplikasi Android.

## Operating Context

- Web berjalan sebagai Next.js 15 App Router (`output: 'standalone'`) di `https://carikostkita.my.id/` dengan BFF proxy ke FastAPI (`https://api.carikostkita.my.id`) dan PostgreSQL/PostgREST produksi.
- Pengguna mobile juga mengakses ekosistem yang sama melalui APK Android resmi (`/releases/CariKostKita-v1.0-release.apk`).
- Pengajuan booking dan jadwal survei dilakukan di platform untuk koordinasi dengan pemilik tanpa kewajiban pembayaran di muka sebelum konfirmasi pemilik.

## Capabilities and Constraints

- **Fitur inti wajib dipertahankan**: Pencarian & filter lokasi/harga/tipe/fasilitas, peta interaktif `/cari?view=map`, detail properti `/kost/[slug]` & `/app/kost/[slug]` dengan simulasi sewa & daftar kamar, favorit & perbandingan kost (`CompareKostModal`), chat real-time (termasuk kirim foto/video) dengan pemilik, autentikasi HttpOnly cookie + Google OAuth, portal pencari (`/app/*`), portal pemilik (`/pemilik/*`), portal admin (`/admin/*`).
- **Kendala teknis yang dijaga**: Tidak mengubah skema database, kontrak endpoint FastAPI, autentikasi/role, metadata SEO, atau konfigurasi produksi VPS. Tidak memakai data dummy palsu atau badge/statistik unit promosi yang dibuat-buat.

## Brand Commitments

- **Identitas warna tetap**: Maroon (`#790F13` / `#5F0C0F` / `#3A090B`), off-white / putih tulang (`#FCFAF5` / `#F6F2EA`), aksen emas hangat (`#C58B39` / `#E8C589` di latar gelap, `#7E5111` di latar terang), teks gelap `#261B19` & sekunder `#5C4E4B` / `#6A5D5A`.
- **Aset wajib dijaga**: Logo CariKostKita, 6 logo resmi kampus Pekanbaru (`/campuses/{unri,uin-suska,uir,pcr,umri,unilak}.png`), landmark Pekanbaru (`/landmark-pekanbaru.webp`), dan showcase mockup aplikasi di Hero.
- **Keputusan ruang lingkup terkonfirmasi (2026-12-06)**: Redesign dijalankan bertahap penuh (Critical → High-Priority → Secondary); Hero memakai chip kampus cepat (`UNRI`, `UIN Suska`, `UIR`, `PCR`) menggantikan marquee bergerak; section showcase aplikasi memakai tab interaktif menggantikan pinned scroll-jacking `316vh`; label jumlah unit dan badge `Terverifikasi` generik dihapus dari halaman publik.

## Evidence on Hand

- Katalog kost produksi via FastAPI & SSR (`/api/kost`, `/api/kost/map`, `lib/landing-catalog.ts`).
- Enam logo resmi universitas Pekanbaru di `Landing Page/public/campuses/`.
- Mockup layar aplikasi Android (`public/images/mockup-*.webp`, `public/mockup-app-*.webp`).
- Catatan gambar eksternal: sebagian URL foto lama dari Google Places dapat mengembalikan HTTP `429` (`ERR_BLOCKED_BY_ORB`), sehingga seluruh komponen penampil foto wajib memiliki fallback UI yang rapi saat `onError`.

## Product Principles

1. **Penemuan & Keputusan Cepat**: Antarkan pencari dari beranda/kampus ke daftar yang relevan, peta, perbandingan, dan detail kost dalam hitungan detik tanpa pengalihan visual berlebih.
2. **Kejujuran Data Properti**: Tampilkan harga, lokasi, ketersediaan kamar, dan foto pemilik secara apa adanya—tanpa klaim statistik palsu atau badge terverifikasi kosong.
3. **Kontinuitas Lintas Halaman**: Filter, koordinat kampus, dan niat pengguna (pencari maupun calon pemilik) tetap terjaga sepanjang perjalanan di web.
4. **Mobile First-Class**: Aksi utama, kontrol peta, target sentuh (`>=44px`), dan kontras keterbacaan di luar ruangan diprioritaskan di layar 360–430px.

## Accessibility & Inclusion

- Target minimum kontras WCAG 2.1 AA (`>=4.5:1` teks normal/placeholder, `>=3:1` teks besar/ikon UI), menggunakan `--text-muted: #6A5D5A` di atas permukaan terang alih-alih `#827471`.
- Target sentuh interaktif minimum `44×44px`, asosiasi label input yang eksplisit (`htmlFor`/`id`), dukungan navigasi keyboard, dan tidak ada overflow horizontal dari `360px` hingga `1440px`.
