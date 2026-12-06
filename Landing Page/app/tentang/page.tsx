import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck, Smartphone, Globe, Building2, ArrowRight } from 'lucide-react';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { getApiBaseUrl } from '@/lib/api-config';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Tentang Kami | CariKostKita',
  description:
    'Mengenal platform pencarian dan pengelolaan kost terpadu CariKostKita yang menghubungkan mahasiswa, pekerja, dan pemilik kost secara transparan.',
  alternates: { canonical: '/tentang' },
};

async function fetchLiveTotalKosts(): Promise<number | null> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/kost?page=1&page_size=1`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.length > 0 ? list.length : null;
  } catch {
    return null;
  }
}

export default async function TentangPage() {
  const sampleCount = await fetchLiveTotalKosts();

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <PublicNavbar />
      <main className="flex-1">
        <section className="bg-[#790F13] text-white py-16 px-4 sm:px-6">
          <div className="mx-auto max-w-5xl space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#F6F2EA]/80">
              Tentang CariKostKita
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Menghubungkan Pencari Hunian dan Pemilik Kost Secara Transparan
            </h1>
            <p className="max-w-2xl text-sm sm:text-base text-white/85 leading-relaxed">
              Berawal di Pekanbaru untuk membantu mahasiswa UNRI, UIR, dan UIN Suska serta pekerja perantau, kini CariKostKita hadir serentak sebagai Aplikasi Android dan Unified Web Platform agar pencarian, pemesanan, hingga manajemen kamar berlangsung dalam satu ekosistem terpadu.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 space-y-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="text-base font-extrabold">Kurasi Terverifikasi</h2>
              <p className="text-sm text-[#5C4E4B] leading-relaxed">
                Setiap properti dan akun pemilik ditinjau tim moderasi admin sebelum tayang di katalog publik.
              </p>
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <Smartphone className="h-5 w-5" />
              </div>
              <h2 className="text-base font-extrabold">Sinkron Web &amp; Android</h2>
              <p className="text-sm text-[#5C4E4B] leading-relaxed">
                Akun, daftar favorit, chat, jadwal survei, serta booking kamar menggunakan satu backend API dan database yang sama.
              </p>
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-2.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <Globe className="h-5 w-5" />
              </div>
              <h2 className="text-base font-extrabold">Tanpa Perantara Calo</h2>
              <p className="text-sm text-[#5C4E4B] leading-relaxed">
                Pencari kost dapat langsung berdiskusi, menjadwalkan survei, dan mengajukan sewa kamar dengan pemilik sah.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                <Building2 className="h-4 w-4" />
                <span>Status Ekosistem Aktif</span>
              </div>
              <h2 className="text-2xl font-extrabold text-[#261B19]">
                Siap Mencari atau Memasarkan Kost Anda?
              </h2>
              <p className="text-sm text-[#5C4E4B]">
                {sampleCount
                  ? 'Katalog aktif sedang tersambung langsung ke basis data produksi CariKostKita.'
                  : 'Jelajahi listing terverifikasi atau kelola properti Anda lewat Dashboard Pemilik.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/cari"
                className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-5 py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
              >
                Cari Kost Sekarang
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/register?intent=owner"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-5 py-3 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA]"
              >
                Pasang Kost
              </Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
