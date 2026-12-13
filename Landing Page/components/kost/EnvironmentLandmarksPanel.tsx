'use client';

import React, { useEffect, useState } from 'react';
import {
  Bus,
  CheckCircle2,
  Compass,
  Footprints,
  GraduationCap,
  HeartPulse,
  MapPin,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import type { KostEnvironmentData, LandmarkCategory, NearbyLandmarkItem } from '@/lib/types';
import { formatDistanceLabel } from '@/lib/slug';

const CATEGORY_TABS: Array<{ key: 'ALL' | LandmarkCategory; label: string }> = [
  { key: 'ALL', label: 'Semua' },
  { key: 'HALTE_TMP', label: 'Halte Trans Metro' },
  { key: 'KAMPUS', label: 'Kampus' },
  { key: 'KESEHATAN', label: 'Kesehatan' },
  { key: 'MINIMARKET', label: 'Minimarket' },
  { key: 'IBADAH', label: 'Ibadah' },
  { key: 'LAUNDRY', label: 'Laundry' },
];

function categoryLabel(cat: string): string {
  switch (cat) {
    case 'HALTE_TMP':
      return 'Halte Trans Metro';
    case 'KAMPUS':
      return 'Kampus';
    case 'KESEHATAN':
      return 'Kesehatan';
    case 'MINIMARKET':
      return 'Minimarket';
    case 'IBADAH':
      return 'Tempat Ibadah';
    case 'LAUNDRY':
      return 'Laundry';
    default:
      return 'Fasilitas Sekitar';
  }
}

function badgeToneClass(tone: string): string {
  switch (tone) {
    case 'emerald':
      return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    case 'maroon':
      return 'border-[#790F13]/25 bg-[#FDF2F2] text-[#790F13]';
    case 'blue':
      return 'border-sky-200 bg-sky-50 text-sky-900';
    case 'gold':
    case 'amber':
      return 'border-[#E8C589] bg-[#FCF6EC] text-[#6B4A14]';
    default:
      return 'border-[#E8E0D5] bg-[#FCFAF5] text-[#261B19]';
  }
}

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case 'HALTE_TMP':
      return <Bus className="h-4 w-4 text-[#790F13]" />;
    case 'KAMPUS':
      return <GraduationCap className="h-4 w-4 text-[#790F13]" />;
    case 'KESEHATAN':
      return <HeartPulse className="h-4 w-4 text-sky-700" />;
    case 'MINIMARKET':
    case 'LAUNDRY':
      return <ShoppingBag className="h-4 w-4 text-amber-700" />;
    default:
      return <MapPin className="h-4 w-4 text-[#790F13]" />;
  }
}

export function EnvironmentLandmarksPanel({
  kostId,
  onLandmarksLoaded,
}: {
  kostId: number;
  onLandmarksLoaded?: (items: NearbyLandmarkItem[]) => void;
}) {
  const [data, setData] = useState<KostEnvironmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<'ALL' | LandmarkCategory>('ALL');

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/bff/api/v1/kost/${kostId}/landmarks?radius_km=6&limit=30`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        const parsed = json.data as KostEnvironmentData;
        setData(parsed);
        if (onLandmarksLoaded && Array.isArray(parsed.nearby_landmarks)) {
          onLandmarksLoaded(parsed.nearby_landmarks);
        }
      })
      .catch(() => {
        // Non-blocking: fail silently without breaking v1 detail page
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kostId, onLandmarksLoaded]);

  if (loading) {
    return (
      <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 space-y-4 animate-pulse" aria-label="Memuat indikator lingkungan">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#EFE9DF]" />
          <div className="space-y-2 flex-1">
            <div className="h-4 w-1/2 rounded bg-[#EFE9DF]" />
            <div className="h-3 w-3/4 rounded bg-[#F6F2EA]" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="h-14 rounded-xl bg-[#F6F2EA]" />
          <div className="h-14 rounded-xl bg-[#F6F2EA]" />
        </div>
      </section>
    );
  }

  if (!data || !data.coordinates_available) {
    return null;
  }

  const filteredItems =
    activeCategory === 'ALL'
      ? data.nearby_landmarks
      : data.nearby_landmarks.filter((item) => item.category === activeCategory);

  return (
    <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-[#E8C589]">
            <Compass className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[#261B19]">
              Indikator Lingkungan &amp; Halte Trans Metro Pekanbaru
            </h2>
            <p className="text-xs text-[#6A5D5A]">
              Pemetaan jarak nyata ke Halte Trans Metro Pekanbaru, kampus, fasilitas kesehatan, dan kebutuhan harian.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[#E8C589] bg-[#FCF6EC] px-3 py-1.5">
          <ShieldCheck className="h-4 w-4 text-[#790F13]" />
          <div className="text-right">
            <p className="text-[11px] font-bold text-[#5C4E4B]">Skor Lingkungan</p>
            <p className="text-xs font-extrabold text-[#790F13] tabular-nums">
              {data.environment_score}/100 · {data.environment_label}
            </p>
          </div>
        </div>
      </div>

      {/* Badge Indikator Lingkungan Terkurasi */}
      {data.badges.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {data.badges.map((badge) => (
            <div
              key={badge.key}
              className={`rounded-xl border px-3.5 py-2.5 ${badgeToneClass(badge.tone)}`}
            >
              <p className="flex items-center gap-1.5 text-xs font-extrabold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {badge.label}
              </p>
              <p className="mt-0.5 text-[11px] opacity-90">{badge.detail}</p>
            </div>
          ))}
        </div>
      )}

      {/* Highlight Halte Trans Metro Pekanbaru Terdekat */}
      {data.nearest_tmp_stops.length > 0 && (
        <div className="rounded-xl border border-[#790F13]/20 bg-[#FDF2F2]/60 p-4 space-y-2.5">
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
            <Bus className="h-4 w-4" />
            Rute Halte Trans Metro Pekanbaru Terdekat
          </p>
          <div className="space-y-2">
            {data.nearest_tmp_stops.map((stop) => (
              <div
                key={stop.landmark_id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#E8E0D5] bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#261B19]">{stop.name}</p>
                  {stop.corridor_info && (
                    <p className="text-[11px] font-semibold text-[#790F13]">{stop.corridor_info}</p>
                  )}
                  {stop.address && <p className="text-[11px] text-[#6A5D5A]">{stop.address}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0 text-[11px] font-bold text-[#5C4E4B]">
                  <span className="rounded-lg bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-1 text-[#790F13] tabular-nums">
                    {formatDistanceLabel(stop.distance_km)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-1 tabular-nums">
                    <Footprints className="h-3 w-3" />
                    ~{stop.walking_minutes} mnt
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Kategori & Daftar Fasilitas Sekitar */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => {
            const count =
              tab.key === 'ALL'
                ? data.nearby_landmarks.length
                : data.summary_by_category[tab.key]?.count || 0;
            if (tab.key !== 'ALL' && count === 0) return null;
            const active = activeCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveCategory(tab.key)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[#790F13] bg-[#790F13] text-white'
                    : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13]'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        {filteredItems.length === 0 ? (
          <p className="text-xs text-[#6A5D5A]">
            Belum ada titik fasilitas tercatat pada radius {data.radius_km} km untuk kategori ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredItems.slice(0, 10).map((item) => (
              <div
                key={item.landmark_id}
                className="flex items-start justify-between gap-2.5 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5]/70 p-3"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-[#E8E0D5]">
                    <CategoryIcon category={item.category} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#261B19] leading-snug">{item.name}</p>
                    <p className="text-[11px] text-[#6A5D5A]">
                      {categoryLabel(item.category)}
                      {item.district ? ` · ${item.district}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-extrabold text-[#790F13] tabular-nums">
                    {formatDistanceLabel(item.distance_km)}
                  </p>
                  <p className="text-[10px] text-[#6A5D5A] tabular-nums">
                    ~{item.driving_minutes} mnt motor
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
