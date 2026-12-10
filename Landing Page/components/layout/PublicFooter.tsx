import Link from 'next/link';
import { HousingSilhouetteBackdrop } from '@/components/layout/HousingSilhouetteBackdrop';

export function PublicFooter({
  onOpenApkGuide,
  versionName = 'v1.0',
  address = 'Pekanbaru, Riau, Indonesia',
  githubUrl = 'https://github.com/WalZetass-kar/CariKostKita',
}: {
  onOpenApkGuide?: () => void;
  versionName?: string;
  address?: string;
  githubUrl?: string;
}) {
  return (
    <footer className="relative overflow-hidden border-t border-[#E8E0D5] bg-[#3A090B] text-[#F6F2EA]">
      <HousingSilhouetteBackdrop tone="dark" />
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/icon.png"
                alt="CariKostKita"
                className="h-9 w-9 rounded-xl object-cover bg-white"
              />
              <span className="text-lg font-extrabold tracking-tight text-white">CariKostKita</span>
            </div>
            <p className="max-w-md text-sm text-[#E8E0D5]/85 leading-relaxed">
              Platform pencarian dan pengelolaan kost terpadu di Pekanbaru dan Indonesia. Terhubung langsung antara aplikasi Android dan portal web sehingga data hunian, favorit, percakapan, serta pemesanan selalu sinkron.
            </p>
            <div className="pt-2 flex flex-wrap gap-2.5">
              <Link
                href="/cari"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-white/12 px-4 text-xs font-bold text-white hover:bg-white/20 transition"
              >
                Jelajahi Katalog Kost
              </Link>
              <Link
                href="/app"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-[#E8C589] px-4 text-xs font-extrabold text-[#261B19] hover:bg-white transition"
              >
                Masuk Dashboard
              </Link>
              {onOpenApkGuide && (
                <button
                  type="button"
                  onClick={onOpenApkGuide}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-white/25 px-4 text-xs font-bold text-white hover:border-[#E8C589] hover:text-[#E8C589] transition"
                >
                  Panduan Unduh APK
                </button>
              )}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E8C589]">
              Navigasi
            </h3>
            <ul className="mt-3 space-y-1 text-sm text-[#E8E0D5]/90">
              <li><Link href="/" className="inline-flex min-h-[44px] items-center hover:text-white">Beranda</Link></li>
              <li><Link href="/cari" className="inline-flex min-h-[44px] items-center hover:text-white">Cari Kost</Link></li>
              <li><Link href="/cara-kerja" className="inline-flex min-h-[44px] items-center hover:text-white">Cara Kerja</Link></li>
              <li><Link href="/tentang" className="inline-flex min-h-[44px] items-center hover:text-white">Tentang Kami</Link></li>
              <li><Link href="/faq" className="inline-flex min-h-[44px] items-center hover:text-white">Pertanyaan Umum (FAQ)</Link></li>
              <li><Link href="/kontak" className="inline-flex min-h-[44px] items-center hover:text-white">Kontak</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#E8C589]">
              Akun &amp; Legal
            </h3>
            <ul className="mt-3 space-y-1 text-sm text-[#E8E0D5]/90">
              <li><Link href="/login" className="inline-flex min-h-[44px] items-center hover:text-white">Masuk Akun</Link></li>
              <li><Link href="/register" className="inline-flex min-h-[44px] items-center hover:text-white">Daftar Pencari / Pemilik</Link></li>
              <li><Link href="/pemilik" className="inline-flex min-h-[44px] items-center hover:text-white">Dashboard Pemilik Kost</Link></li>
              <li><Link href="/kebijakan-privasi" className="inline-flex min-h-[44px] items-center hover:text-white">Kebijakan Privasi</Link></li>
              <li><Link href="/syarat-ketentuan" className="inline-flex min-h-[44px] items-center hover:text-white">Syarat &amp; Ketentuan</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-[#E8E0D5]/80">
          <p>
            &copy; {new Date().getFullYear()} CariKostKita. Seluruh hak cipta dilindungi.{' '}
            <span className="text-[#E8C589] font-semibold">· Developed by GhostZetass</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <span>{address} · carikostkita.my.id · Rilis {versionName}</span>
            {githubUrl && (
              <a
                href={githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center font-semibold text-[#E8C589] hover:text-white underline underline-offset-4 transition"
              >
                Repositori Proyek
              </a>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
