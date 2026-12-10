import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Search,
  Calendar,
  MessageSquare,
  CheckCircle2,
  UserPlus,
  Building2,
  ShieldCheck,
  BedDouble,
} from 'lucide-react';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { LottieIllustration } from '@/components/ui/LottieIllustration';

export const metadata: Metadata = {
  title: 'Cara Kerja | CariKostKita',
  description: 'Panduan lengkap cara mencari kost, menjadwalkan survei, booking kamar, hingga mendaftarkan properti kost sebagai pemilik.',
  alternates: { canonical: '/cara-kerja' },
};

export default function CaraKerjaPage() {
  const seekerSteps = [
    {
      icon: Search,
      title: '1. Cari & Filter Sesuai Kriteria',
      desc: 'Gunakan pencarian lokasi, rentang harga bulanan, tipe (Putra/Putri/Campur), fasilitas wajib, serta peta interaktif.',
    },
    {
      icon: MessageSquare,
      title: '2. Chat Langsung & Jadwalkan Survei',
      desc: 'Tanyakan detail kamar kepada pemilik lewat fitur Chat Real-time di portal web/Android atau ajukan jadwal survei lokasi.',
    },
    {
      icon: Calendar,
      title: '3. Ajukan Booking & Unggah Bukti Bayar',
      desc: 'Pilih unit kamar dan tanggal masuk. Setelah pemilik menyetujui, tagihan terbit otomatis dan Anda dapat mengunggah bukti transfer.',
    },
    {
      icon: CheckCircle2,
      title: '4. Huni Kamar & Pantau Tagihan',
      desc: 'Akses kontrak sewa digital (E-Contract), riwayat pembayaran, serta kirim tiket pemeliharaan langsung dari akun Anda.',
    },
  ];

  const ownerSteps = [
    {
      icon: UserPlus,
      title: '1. Daftar & Ajukan Verifikasi Pemilik',
      desc: 'Buat akun lalu ajukan verifikasi Pemilik Kost dari halaman Profil Anda dengan melampirkan identitas/dokumen properti.',
    },
    {
      icon: ShieldCheck,
      title: '2. Persetujuan Admin & Publikasi',
      desc: 'Tim admin meninjau pengajuan akun dan properti baru Anda di antrean verifikasi agar penyewa merasa aman.',
    },
    {
      icon: Building2,
      title: '3. Kelola Properti, Foto, & Titik Peta',
      desc: 'Unggah foto asli, tentukan harga, lengkapi fasilitas, dan pasang titik koordinat peta agar mudah ditemukan mahasiswa/pekerja.',
    },
    {
      icon: BedDouble,
      title: '4. Terima Booking, Verifikasi Bayar, & KMS',
      desc: 'Kelola kuota kamar real-time, setujui pengajuan sewa, verifikasi bukti pembayaran, dan pantau statistik okupansi.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 space-y-14">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <LottieIllustration name="guide" size={96} className="mb-1" />
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
            Panduan Platform
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Cara Kerja CariKostKita</h1>
          <p className="text-sm sm:text-base text-[#5C4E4B]">
            Alur terstruktur dan transparan untuk pencari tempat tinggal maupun pemilik properti kost.
          </p>
        </div>

        {/* Pencari Kost */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E0D5] pb-4">
            <div>
              <h2 className="text-xl font-extrabold text-[#790F13]">Untuk Pencari Kost</h2>
              <p className="text-xs text-[#5C4E4B]">Dari pencarian hingga resmi menjadi penghuni terverifikasi.</p>
            </div>
            <Link
              href="/cari"
              className="inline-flex items-center justify-center rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
            >
              Mulai Cari Kost
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {seekerSteps.map((st) => {
              const Icon = st.icon;
              return (
                <div key={st.title} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-extrabold">{st.title}</h3>
                  <p className="text-xs text-[#5C4E4B] leading-relaxed">{st.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Pemilik Kost */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E0D5] pb-4">
            <div>
              <h2 className="text-xl font-extrabold text-[#790F13]">Untuk Pemilik Kost</h2>
              <p className="text-xs text-[#5C4E4B]">Pasarkan properti dan kelola penyewa dari Web Dashboard maupun Android.</p>
            </div>
            <Link
              href="/register?intent=owner"
              className="inline-flex items-center justify-center rounded-xl border border-[#790F13] bg-[#FDF2F2] px-4 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
            >
              Daftar Sebagai Pemilik
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {ownerSteps.map((st) => {
              const Icon = st.icon;
              return (
                <div key={st.title} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6F2EA] text-[#261B19]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-extrabold">{st.title}</h3>
                  <p className="text-xs text-[#5C4E4B] leading-relaxed">{st.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
