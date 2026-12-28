import React from 'react';
import type { Metadata } from 'next';
import { SmartRecommendationPanel } from '@/components/kost/SmartRecommendationPanel';

export const metadata: Metadata = {
  title: 'Rekomendasi Kost Cerdas | CariKostKita',
  description:
    'Hitung skor kecocokan kost Pekanbaru berdasarkan anggaran, jarak kampus, fasilitas, dan rating penghuni di dalam portal CariKostKita.',
};

export default function SeekerRekomendasiPage() {
  return <SmartRecommendationPanel detailBasePath="/app/kost" />;
}
