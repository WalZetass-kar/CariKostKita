'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Heart, MapPin, Star, DoorOpen, Building2, Check, Scale } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import {
  buildKostSlug,
  extractFacilityList,
  extractKostImages,
  filterDisplayFacilities,
  formatDistanceLabel,
  formatRupiah,
  normalizeMediaUrl,
} from '@/lib/slug';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { bffFetch } from '@/lib/bff-client';
import { StatusBadge } from '@/components/ui/Primitives';
import { HeartBurst } from '@/components/kost/HeartBurst';

export function KostCard({
  kost,
  initialFavorited = false,
  distanceKm = null,
  onFavoriteChanged,
  detailBasePath = '/kost',
  compareSelectable = false,
  compareSelected = false,
  onToggleCompare,
  distanceBadgeText = null,
  className = '',
}: {
  kost: KostItem;
  initialFavorited?: boolean;
  distanceKm?: number | null;
  onFavoriteChanged?: (kostId: number, favorited: boolean) => void;
  detailBasePath?: string;
  compareSelectable?: boolean;
  compareSelected?: boolean;
  onToggleCompare?: (kost: KostItem) => void;
  distanceBadgeText?: string | null;
  className?: string;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [favorited, setFavorited] = useState(initialFavorited);
  const [burstKey, setBurstKey] = useState(0);
  const [busyFav, setBusyFav] = useState(false);
  const [imgError, setImgError] = useState(false);
  const coverImgRef = useRef<HTMLImageElement | null>(null);

  const images = extractKostImages(kost);
  const coverUrl = !imgError ? normalizeMediaUrl(images[0]) : null;

  useEffect(() => {
    const img = coverImgRef.current;
    if (img && img.complete && img.naturalWidth === 0) {
      setImgError(true);
    }
  }, [coverUrl]);
  const slug = buildKostSlug(kost);
  const displayName = kost.name || kost.nama_kost || 'Kost';
  const displayPrice = kost.harga || kost.price || kost.price_min || 0;
  const locationLabel =
    [kost.district || kost.kecamatan, kost.city || kost.kota].filter(Boolean).join(', ') ||
    kost.address ||
    kost.alamat ||
    'Indonesia';
  const facilities =
    kost.top_facilities && kost.top_facilities.length > 0
      ? filterDisplayFacilities(kost.top_facilities).slice(0, 3)
      : extractFacilityList(kost.facilities || kost.fasilitas).slice(0, 3);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      toast({
        title: 'Masuk untuk menyimpan favorit',
        description: 'Favorit Anda tersinkron otomatis ke platform web dan aplikasi Android.',
        kind: 'info',
      });
      return;
    }

    if (busyFav) return;
    setBusyFav(true);
    const nextState = !favorited;
    setFavorited(nextState);
    if (nextState) setBurstKey((k) => k + 1);

    try {
      if (nextState) {
        await bffFetch(`/api/bff/api/v1/favorites/${kost.id}`, { method: 'POST' });
        toast({ title: 'Disimpan ke Favorit', kind: 'success' });
      } else {
        await bffFetch(`/api/bff/api/v1/favorites/${kost.id}`, { method: 'DELETE' });
        toast({ title: 'Dihapus dari Favorit', kind: 'info' });
      }
      onFavoriteChanged?.(kost.id, nextState);
    } catch {
      setFavorited(!nextState);
      toast({ title: 'Gagal memperbarui favorit', kind: 'error' });
    } finally {
      setBusyFav(false);
    }
  };

  const resolvedDistanceLabel =
    distanceBadgeText ||
    (distanceKm !== null && Number.isFinite(distanceKm) ? formatDistanceLabel(distanceKm) : null);

  return (
    <article
      className={`group flex h-full flex-col overflow-hidden rounded-2xl border bg-white shadow-sm hover:shadow-md focus-within:ring-2 focus-within:ring-[#790F13]/20 transition ${
        compareSelected
          ? 'border-[#790F13] ring-2 ring-[#790F13]/20'
          : 'border-[#E8E0D5] hover:border-[#C5B9A8]'
      } ${className}`}
    >
      <Link href={`${detailBasePath}/${slug}`} className="relative block aspect-[16/10] w-full overflow-hidden bg-[#F6F2EA]">
        {coverUrl ? (
          <img
            ref={coverImgRef}
            src={coverUrl}
            alt={displayName}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#F6F2EA] text-[#6A5D5A] px-4 text-center">
            <Building2 className="h-9 w-9 text-[#790F13]/50 mb-1.5" />
            <span className="text-xs font-semibold text-[#5C4E4B]">Foto Kost Belum Diunggah</span>
          </div>
        )}

        <div className="absolute left-3 top-3 right-14 flex flex-wrap gap-1.5">
          <StatusBadge status={kost.gender_type || kost.tipe_kost || 'CAMPUR'} />
        </div>

        {resolvedDistanceLabel && (
          <span className="pointer-events-none absolute bottom-3 left-3 z-10 inline-flex items-center gap-1 rounded-full border border-[#E8E0D5] bg-white/95 px-2.5 py-1 text-xs font-extrabold text-[#790F13] shadow-sm tabular-nums">
            <MapPin className="h-3.5 w-3.5" />
            {resolvedDistanceLabel}
          </span>
        )}

        <button
          type="button"
          onClick={handleToggleFavorite}
          disabled={busyFav}
          aria-label={favorited ? 'Hapus dari favorit' : 'Simpan ke favorit'}
          className={`absolute right-2.5 top-2.5 z-10 flex h-11 w-11 items-center justify-center rounded-full border transition shadow-sm overflow-visible ${
            favorited
              ? 'border-[#790F13] bg-[#790F13] text-white'
              : 'border-white/70 bg-white/90 text-[#261B19] hover:text-[#790F13]'
          }`}
        >
          <HeartBurst burstKey={burstKey} />
          <Heart
            key={`heart-${burstKey}-${favorited ? 1 : 0}`}
            className={`h-4 w-4 ${favorited ? 'fill-current' : ''} ${burstKey > 0 && favorited ? 'ckk-heart-pop' : ''}`}
          />
        </button>
      </Link>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <Link href={`${detailBasePath}/${slug}`} className="min-w-0 flex-1 min-h-[2.75rem]">
            <h3 className="line-clamp-2 text-base font-extrabold text-[#261B19] group-hover:text-[#790F13] transition leading-snug">
              {displayName}
            </h3>
          </Link>
          {(kost.rating_avg || 0) > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FCF6EC] px-2 py-0.5 text-xs font-extrabold text-[#261B19]">
              <Star className="h-3.5 w-3.5 fill-[#C58B39] text-[#C58B39]" />
              {Number(kost.rating_avg).toFixed(1)}
            </span>
          )}
        </div>

        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#5C4E4B] line-clamp-1">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#790F13]" />
          <span className="truncate">{locationLabel}</span>
        </p>

        {facilities.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {facilities.map((fac) => (
              <span
                key={fac}
                className="rounded-md bg-[#F6F2EA] px-2 py-0.5 text-xs font-semibold text-[#5C4E4B]"
              >
                {fac}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-end justify-between gap-2 border-t border-[#E8E0D5]/70">
          <div>
            <p className="text-xs font-semibold text-[#6A5D5A]">Mulai dari</p>
            <p className="text-base font-extrabold text-[#790F13] tabular-nums">
              {formatRupiah(displayPrice)}
              {displayPrice > 0 && <span className="text-xs font-semibold text-[#6A5D5A]"> / bln</span>}
            </p>
          </div>
          <div className="text-right">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#261B19]">
              <DoorOpen className="h-3.5 w-3.5 text-[#5C4E4B]" />
              {typeof kost.kamar_tersedia === 'number'
                ? kost.kamar_tersedia > 0
                  ? `${kost.kamar_tersedia} kamar`
                  : 'Penuh'
                : kost.status || 'Tersedia'}
            </span>
          </div>
        </div>

        {compareSelectable && onToggleCompare && (
          <button
            type="button"
            onClick={() => onToggleCompare(kost)}
            className={`mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-extrabold transition ${
              compareSelected
                ? 'border-[#790F13] bg-[#790F13] text-white'
                : 'border-[#D8CEBF] bg-[#FCFAF5] text-[#261B19] hover:border-[#790F13] hover:text-[#790F13]'
            }`}
          >
            {compareSelected ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
            {compareSelected ? 'Dipilih untuk Bandingkan' : 'Pilih untuk Bandingkan'}
          </button>
        )}
      </div>
    </article>
  );
}
