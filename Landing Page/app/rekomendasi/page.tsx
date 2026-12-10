import React from 'react';
import type { Metadata } from 'next';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { SmartRecommendationPanel } from '@/components/kost/SmartRecommendationPanel';

export const metadata: Metadata = {
  title: 'Rekomendasi Kost Cerdas | CariKostKita',
  description:
    'Hitung skor kecocokan kost Pekanbaru berdasarkan anggaran, jarak kampus, fasilitas, dan rating penghuni.',
  alternates: { canonical: '/rekomendasi' },
};

export default function RekomendasiPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        <SmartRecommendationPanel detailBasePath="/kost" />
      </main>
      <PublicFooter />
    </div>
  );
}
