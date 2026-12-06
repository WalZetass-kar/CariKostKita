'use client';

import dynamic from 'next/dynamic';

const DynamicPicker = dynamic(
  () => import('./LeafletMapInner').then((m) => m.LeafletLocationPicker),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 rounded-2xl border border-[#E8E0D5] bg-[#F6F2EA] flex items-center justify-center text-sm font-semibold text-[#5C4E4B]">
        Memuat pemilih titik peta...
      </div>
    ),
  }
);

export function LocationPickerMap({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number, lng: number) => void;
}) {
  return <DynamicPicker latitude={latitude} longitude={longitude} onChange={onChange} />;
}
