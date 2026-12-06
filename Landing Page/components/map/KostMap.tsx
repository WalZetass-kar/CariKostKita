'use client';

import dynamic from 'next/dynamic';
import type { LeafletCatalogMapProps } from './LeafletMapInner';

const DynamicCatalogMap = dynamic(
  () => import('./LeafletMapInner').then((m) => m.LeafletCatalogMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-[460px] rounded-2xl border border-[#E8E0D5] bg-[#F6F2EA] flex items-center justify-center text-sm font-semibold text-[#5C4E4B]">
        Memuat peta interaktif CariKostKita...
      </div>
    ),
  }
);

export function KostMap(props: LeafletCatalogMapProps) {
  return <DynamicCatalogMap {...props} />;
}
