'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { HousingSilhouetteBackdrop } from '@/components/layout/HousingSilhouetteBackdrop';

/** Shared Pekanbaru backdrop + patterned maroon card shell for auth pages. */
export function AuthPageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#290406] text-white flex flex-col justify-center py-10 sm:py-12 px-4 sm:px-6">
      {/* Hero-style Pekanbaru landmark backdrop with dark maroon overlay */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <img
          src="/landmark-pekanbaru.webp"
          alt=""
          className="h-full w-full object-cover object-center opacity-50 scale-[1.03]"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(155deg, rgba(41,4,6,0.88) 0%, rgba(95,12,15,0.78) 52%, rgba(28,3,5,0.92) 100%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-[460px] space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/30 px-3.5 py-1.5 text-xs font-bold text-[#F8E5E5] backdrop-blur-sm hover:border-[#E8C589] hover:text-[#E8C589] transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Beranda
        </Link>

        <div
          className="relative overflow-hidden rounded-3xl border border-[#E8C589]/30 p-7 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.52)]"
          style={{
            background: 'linear-gradient(158deg, #7B1116 0%, #520A0D 52%, #2B0507 100%)',
          }}
        >
          <HousingSilhouetteBackdrop tone="dark" className="opacity-95" />
          <div className="relative z-10 space-y-5">{children}</div>
        </div>
      </div>
    </div>
  );
}
