'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Home, Search, Compass } from 'lucide-react';

export default function NotFoundPage() {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(8);
  const [autoRedirect, setAutoRedirect] = useState(true);

  useEffect(() => {
    if (!autoRedirect) return;
    if (secondsLeft <= 0) {
      router.replace('/');
      return;
    }
    const timer = setTimeout(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [autoRedirect, secondsLeft, router]);

  return (
    <main className="min-h-dvh bg-[#FCFAF5] text-[#261B19] flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-xl rounded-3xl border border-[#E8E0D5] bg-white p-7 sm:p-10 shadow-sm text-center space-y-6">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl bg-[#FDF2F2] border border-[#790F13]/15">
          <svg
            viewBox="0 0 96 96"
            className="h-16 w-16 text-[#790F13]"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M16 44L48 18L80 44" />
            <path d="M24 41V76H72V41" />
            <path d="M40 76V55H56V76" />
            <circle cx="48" cy="36" r="2.2" fill="currentColor" />
            <path d="M10 78H86" strokeOpacity="0.4" />
          </svg>
        </div>

        <div className="space-y-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#790F13]/20 bg-[#FDF2F2] px-3 py-1 text-xs font-extrabold tracking-wide text-[#790F13]">
            <Compass className="h-3.5 w-3.5" />
            404 · HALAMAN TIDAK DITEMUKAN
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#261B19]">
            Ups! Alamat Ini Belum Tersedia
          </h1>
          <p className="text-sm sm:text-base text-[#5C4E4B] leading-relaxed">
            Sepertinya halaman yang Anda tuju sudah berpindah, dihapus, atau alamat URL-nya keliru.
            Mari kembali ke beranda utama CariKostKita.
          </p>
        </div>

        {autoRedirect && (
          <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-4 py-2.5 text-xs font-semibold text-[#5C4E4B] flex flex-wrap items-center justify-center gap-2">
            <span>
              Mengalihkan otomatis ke Landing Page dalam{' '}
              <strong className="text-[#790F13] tabular-nums">{secondsLeft} detik</strong>...
            </span>
            <button
              type="button"
              onClick={() => setAutoRedirect(false)}
              className="underline font-bold text-[#790F13] hover:text-[#580B0F]"
            >
              Tetap di sini
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#580B0F] transition"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>Kembali ke Landing Page</span>
          </Link>
          <Link
            href="/cari"
            className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-5 text-sm font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
          >
            <Search className="h-4 w-4 shrink-0" />
            <span>Cari Kost Sekarang</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
