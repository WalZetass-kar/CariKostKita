'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Building2, Check, Minus, RefreshCw, Scale, Star } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import {
  buildKostSlug,
  extractFacilityList,
  extractKostImages,
  formatRupiah,
  normalizeMediaUrl,
} from '@/lib/slug';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/Primitives';

interface CompareKostModalProps {
  open: boolean;
  onClose: () => void;
  selectedKosts: KostItem[];
  detailBasePath?: string;
}

export function CompareKostModal({
  open,
  onClose,
  selectedKosts,
  detailBasePath = '/app/kost',
}: CompareKostModalProps) {
  const [detailedKosts, setDetailedKosts] = useState<KostItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedIdsKey = selectedKosts.map((k) => k.id).join(',');

  const fetchDetails = useCallback(async () => {
    if (!open || selectedKosts.length < 2) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const results = await Promise.all(
        selectedKosts.map(async (fallbackItem) => {
          const res = await fetch(`/api/bff/api/v1/kost/${fallbackItem.id}`, {
            credentials: 'same-origin',
            cache: 'no-store',
          });
          if (!res.ok) {
            throw new Error(`Gagal memuat detail kost #${fallbackItem.id}`);
          }
          const json = await res.json().catch(() => null);
          return (json?.data as KostItem) || fallbackItem;
        })
      );
      setDetailedKosts(results);
    } catch {
      setDetailedKosts([]);
      setErrorMsg('Sebagian atau semua data perbandingan gagal dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      setLoading(false);
    }
  }, [open, selectedIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (open && selectedKosts.length >= 2) {
      void fetchDetails();
    } else if (!open) {
      setDetailedKosts([]);
      setErrorMsg(null);
    }
  }, [open, selectedIdsKey, fetchDetails, selectedKosts.length]);

  const compareList = detailedKosts.length >= 2 ? detailedKosts : [];

  const lowestPrice = useMemo(() => {
    const prices = compareList
      .map((k) => Number(k.harga || k.price || k.price_min || 0))
      .filter((p) => p > 0);
    return prices.length > 0 ? Math.min(...prices) : 0;
  }, [compareList]);

  const allFacilities = useMemo(() => {
    const seen = new Map<string, string>();
    for (const k of compareList) {
      const list = extractFacilityList(k.facilities || k.fasilitas);
      const fallback = Array.isArray(k.top_facilities) ? k.top_facilities : [];
      for (const item of [...list, ...fallback]) {
        const key = item.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.set(key, item.trim());
        }
      }
    }
    return Array.from(seen.values());
  }, [compareList]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Bandingkan Kost Favorit"
      subtitle="Geser ke samping pada layar kecil untuk membandingkan spesifikasi setiap kost."
      maxWidthClass="max-w-5xl"
    >
      {loading ? (
        <div className="space-y-3 animate-pulse" aria-label="Memuat perbandingan kost">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="rounded-xl border border-[#E8E0D5] bg-white p-3 space-y-2.5">
                <div className="h-24 w-full rounded-lg bg-[#EFE9DF]" />
                <div className="h-4 w-3/4 rounded bg-[#EFE9DF]" />
                <div className="h-3 w-1/2 rounded bg-[#F6F2EA]" />
              </div>
            ))}
          </div>
          {Array.from({ length: 5 }).map((_, r) => (
            <div key={r} className="h-10 w-full rounded-xl bg-[#F6F2EA]" />
          ))}
        </div>
      ) : errorMsg ? (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center space-y-3">
          <Scale className="h-8 w-8 text-[#790F13] mx-auto" />
          <p className="text-sm font-bold text-[#261B19]">{errorMsg}</p>
          <button
            type="button"
            onClick={() => void fetchDetails()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Coba Lagi
          </button>
        </div>
      ) : compareList.length < 2 ? (
        <p className="text-sm text-[#5C4E4B]">Pilih minimal 2 kost untuk dibandingkan.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E8E0D5]">
          <table className="w-full min-w-[620px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#FCFAF5] border-b border-[#E8E0D5]">
                <th className="w-36 sm:w-44 p-3.5 font-extrabold text-[#5C4E4B] align-top">
                  Kriteria
                </th>
                {compareList.map((k) => {
                  const imgs = extractKostImages(k);
                  const thumb = normalizeMediaUrl(imgs[0]);
                  const title = k.name || k.nama_kost || `Kost #${k.id}`;
                  const href = `${detailBasePath}/${buildKostSlug(k)}`;
                  return (
                    <th key={k.id} className="p-3.5 align-top min-w-[185px]">
                      <Link href={href} onClick={onClose} className="group block space-y-2">
                        <div className="h-28 w-full overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#F6F2EA]">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={title}
                              className="h-full w-full object-cover transition group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#790F13]/45">
                              <Building2 className="h-7 w-7" />
                            </div>
                          )}
                        </div>
                        <p className="text-sm font-extrabold text-[#261B19] group-hover:text-[#790F13] line-clamp-2 leading-snug">
                          {title}
                        </p>
                      </Link>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E0D5]">
              <tr>
                <td className="p-3.5 font-bold text-[#5C4E4B] bg-[#FCFAF5]">Harga / Bulan</td>
                {compareList.map((k) => {
                  const price = Number(k.harga || k.price || k.price_min || 0);
                  const isCheapest = lowestPrice > 0 && price === lowestPrice;
                  return (
                    <td key={k.id} className="p-3.5 align-middle">
                      <span
                        className={`font-extrabold tabular-nums ${
                          isCheapest ? 'text-emerald-700' : 'text-[#790F13]'
                        }`}
                      >
                        {formatRupiah(price)}
                      </span>
                      {isCheapest && (
                        <span className="ml-2 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                          Termurah
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr className="bg-[#FDFBF8]">
                <td className="p-3.5 font-bold text-[#5C4E4B] bg-[#FCFAF5]">Tipe Hunian</td>
                {compareList.map((k) => (
                  <td key={k.id} className="p-3.5 align-middle">
                    <StatusBadge status={k.gender_type || k.tipe_kost || 'CAMPUR'} />
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-bold text-[#5C4E4B] bg-[#FCFAF5]">Ketersediaan</td>
                {compareList.map((k) => {
                  const avail = Number(k.kamar_tersedia ?? 0);
                  const total = Number(k.total_kamar ?? 0);
                  return (
                    <td key={k.id} className="p-3.5 align-middle font-semibold text-[#261B19] tabular-nums">
                      {avail > 0
                        ? total > 0
                          ? `${avail} / ${total} kamar tersedia`
                          : `${avail} kamar tersedia`
                        : 'Penuh'}
                    </td>
                  );
                })}
              </tr>

              <tr className="bg-[#FDFBF8]">
                <td className="p-3.5 font-bold text-[#5C4E4B] bg-[#FCFAF5]">Rating Ulasan</td>
                {compareList.map((k) => (
                  <td key={k.id} className="p-3.5 align-middle">
                    {(k.rating_avg || 0) > 0 ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#261B19] tabular-nums">
                        <Star className="h-3.5 w-3.5 fill-[#C58B39] text-[#C58B39]" />
                        {Number(k.rating_avg).toFixed(1)}
                        {k.rating_count ? (
                          <span className="text-[#6A5D5A] font-normal">({k.rating_count})</span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="text-[#6A5D5A]">Belum ada ulasan</span>
                    )}
                  </td>
                ))}
              </tr>

              <tr>
                <td className="p-3.5 font-bold text-[#5C4E4B] bg-[#FCFAF5]">Lokasi</td>
                {compareList.map((k) => (
                  <td key={k.id} className="p-3.5 align-top text-[#5C4E4B]">
                    <p className="font-semibold text-[#261B19]">
                      {[k.district || k.kecamatan, k.city || k.kota].filter(Boolean).join(', ') ||
                        'Pekanbaru'}
                    </p>
                    {(k.address || k.alamat) && (
                      <p className="text-xs text-[#6A5D5A] mt-0.5 line-clamp-2">
                        {k.address || k.alamat}
                      </p>
                    )}
                  </td>
                ))}
              </tr>

              {allFacilities.map((facName, idx) => (
                <tr key={facName} className={idx % 2 === 0 ? 'bg-[#FDFBF8]' : ''}>
                  <td className="p-3 font-semibold text-[#5C4E4B] bg-[#FCFAF5]">{facName}</td>
                  {compareList.map((k) => {
                    const owned = new Set(
                      [
                        ...extractFacilityList(k.facilities || k.fasilitas),
                        ...(Array.isArray(k.top_facilities) ? k.top_facilities : []),
                      ].map((f) => f.trim().toLowerCase())
                    );
                    const has = owned.has(facName.toLowerCase());
                    return (
                      <td key={k.id} className="p-3 align-middle">
                        {has ? (
                          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                            <Check className="h-3.5 w-3.5" />
                            Ada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#6A5D5A]">
                            <Minus className="h-3.5 w-3.5" />
                            Tidak ada
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              <tr className="bg-[#FCFAF5]">
                <td className="p-3.5 font-bold text-[#5C4E4B]">Aksi</td>
                {compareList.map((k) => (
                  <td key={k.id} className="p-3.5 align-middle">
                    <Link
                      href={`${detailBasePath}/${buildKostSlug(k)}`}
                      onClick={onClose}
                      className="inline-flex h-9 w-full items-center justify-center rounded-xl bg-[#790F13] px-3 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
                    >
                      Lihat Detail Kost
                    </Link>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}
