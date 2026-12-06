'use client';

import Link from 'next/link';
import { WifiOff, RefreshCw, Home } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="min-h-screen bg-[#FCFAF5] text-[#261B19] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[#E8E0D5] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF2F2] text-[#790F13]">
          <WifiOff className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-[#261B19]">Koneksi Internet Terputus</h1>
        <p className="mt-2 text-sm text-[#5C4E4B] leading-relaxed">
          Anda sedang berada di mode offline. Periksa sambungan internet Anda untuk melihat katalog kost terbaru, percakapan, atau status pemesanan.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5F0C0F] transition"
          >
            <RefreshCw className="h-4 w-4" />
            Coba Muat Ulang
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-5 py-2.5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA] transition"
          >
            <Home className="h-4 w-4" />
            Beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
