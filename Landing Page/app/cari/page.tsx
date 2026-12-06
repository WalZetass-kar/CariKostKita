import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { KostSearchWorkspace } from '@/components/kost/KostSearchWorkspace';
import { LoadingSpinner } from '@/components/ui/Primitives';

export const metadata: Metadata = {
  title: 'Cari Kost | CariKostKita',
  description:
    'Cari dan bandingkan kost putra, putri, dan campur dengan foto asli, harga transparan, serta peta interaktif di CariKostKita.',
  alternates: { canonical: '/cari' },
};

export default function CariPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        <Suspense fallback={<LoadingSpinner label="Memuat pencarian kost..." />}>
          <KostSearchWorkspace basePath="/cari" />
        </Suspense>
      </main>
      <PublicFooter />
    </div>
  );
}
