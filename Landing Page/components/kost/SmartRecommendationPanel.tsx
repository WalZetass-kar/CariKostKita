'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Building2,
  Check,
  MapPin,
  Scale,
  Sliders,
  Sparkles,
  Star,
} from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { buildKostSlug, formatRupiah, normalizeMediaUrl } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { CompareKostModal } from './CompareKostModal';
import { CardSkeleton, EmptyState, StatusBadge } from '@/components/ui/Primitives';

interface CampusOption {
  code: string;
  name: string;
  lat: number;
  lng: number;
}

interface ScoredKost extends KostItem {
  match_score?: number;
  campus_distance_km?: number;
  match_reasons?: string[];
  score_breakdown?: {
    price_score: number;
    distance_score: number;
    facilities_score: number;
    rating_score: number;
  };
}

const FACILITY_OPTIONS = ['WiFi', 'AC', 'Kamar Mandi Dalam', 'Parkir', 'CCTV', 'Dapur', 'Kasur'];

const DEFAULT_CAMPUSES: CampusOption[] = [
  { code: 'UNRI', name: 'Universitas Riau (Panam)', lat: 0.4791, lng: 101.3789 },
  { code: 'UIR', name: 'Universitas Islam Riau (Marpoyan)', lat: 0.4431, lng: 101.4552 },
  { code: 'UIN', name: 'UIN Suska Riau (Panam)', lat: 0.4578, lng: 101.3655 },
  { code: 'LP3I', name: 'Politeknik LP3I Pekanbaru', lat: 0.5178, lng: 101.4495 },
  { code: 'PCR', name: 'Politeknik Caltex Riau (Rumbai)', lat: 0.5705, lng: 101.4259 },
  { code: 'UMRI', name: 'Universitas Muhammadiyah Riau', lat: 0.5008, lng: 101.4184 },
  { code: 'UNILAK', name: 'Universitas Lancang Kuning', lat: 0.5698, lng: 101.4342 },
  { code: 'SUDIRMAN', name: 'Pusat Kota / Jl. Sudirman', lat: 0.5255, lng: 101.4475 },
];

export function SmartRecommendationPanel({ detailBasePath = '/kost' }: { detailBasePath?: string }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [campuses, setCampuses] = useState<CampusOption[]>(DEFAULT_CAMPUSES);
  const [campus, setCampus] = useState('UNRI');
  const [maxBudget, setMaxBudget] = useState('1200000');
  const [genderType, setGenderType] = useState<'SEMUA' | 'PUTRA' | 'PUTRI' | 'CAMPUR'>('SEMUA');
  const [requiredFacilities, setRequiredFacilities] = useState<string[]>(['WiFi']);
  const [includeFull, setIncludeFull] = useState(true);

  const [weightPrice, setWeightPrice] = useState(35);
  const [weightDistance, setWeightDistance] = useState(30);
  const [weightFacilities, setWeightFacilities] = useState(20);
  const [weightRating, setWeightRating] = useState(15);

  const [results, setResults] = useState<ScoredKost[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingPref, setSavingPref] = useState(false);

  const [compareList, setCompareList] = useState<KostItem[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/bff/api/v1/recommendations/campuses', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.data) && json.data.length > 0) {
            setCampuses(json.data);
          }
        }
      } catch {
        // Keep defaults
      }
    })();
  }, []);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const res = await bffFetch<{ data?: Record<string, unknown> }>(
          '/api/bff/api/v1/recommendations/preferences'
        );
        const p = res.data;
        if (!p) return;
        if (p.preferred_campus) setCampus(String(p.preferred_campus));
        if (p.max_budget) setMaxBudget(String(p.max_budget));
        if (p.gender_type) {
          const g = String(p.gender_type).toUpperCase();
          if (g === 'PUTRA' || g === 'PUTRI' || g === 'CAMPUR' || g === 'SEMUA') {
            setGenderType(g);
          }
        }
        if (Array.isArray(p.required_facilities)) {
          setRequiredFacilities(p.required_facilities.map((x) => String(x)));
        }
        if (typeof p.weight_price === 'number') setWeightPrice(p.weight_price);
        if (typeof p.weight_distance === 'number') setWeightDistance(p.weight_distance);
        if (typeof p.weight_facilities === 'number') setWeightFacilities(p.weight_facilities);
        if (typeof p.weight_rating === 'number') setWeightRating(p.weight_rating);
      } catch {
        // Ignore if unauthenticated or not set
      }
    })();
  }, [user]);

  const handleCalculate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/bff/api/v1/recommendations/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          max_budget: maxBudget ? Number(maxBudget) : null,
          campus: campus || null,
          gender_type: genderType,
          required_facilities: requiredFacilities,
          weight_price: weightPrice,
          weight_distance: weightDistance,
          weight_facilities: weightFacilities,
          weight_rating: weightRating,
          include_full: includeFull,
          limit: 12,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.detail || 'Gagal menghitung skor rekomendasi.');
      setResults(Array.isArray(json?.data) ? json.data : []);
    } catch (err) {
      toast({
        kind: 'error',
        title: 'Gagal memuat rekomendasi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghitung skor.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void handleCalculate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSavePreferences = async () => {
    if (!user) {
      toast({
        kind: 'error',
        title: 'Perlu login',
        description: 'Masuk terlebih dahulu untuk menyimpan preferensi pencarian Anda.',
      });
      return;
    }
    setSavingPref(true);
    try {
      await bffFetch('/api/bff/api/v1/recommendations/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          max_budget: maxBudget ? Number(maxBudget) : null,
          preferred_campus: campus || null,
          gender_type: genderType,
          required_facilities: requiredFacilities,
          weight_price: weightPrice,
          weight_distance: weightDistance,
          weight_facilities: weightFacilities,
          weight_rating: weightRating,
        }),
      });
      toast({ kind: 'success', title: 'Preferensi pencarian disimpan' });
    } catch (err) {
      toast({
        kind: 'error',
        title: 'Gagal menyimpan preferensi',
        description: err instanceof ApiClientError ? err.message : 'Silakan coba lagi.',
      });
    } finally {
      setSavingPref(false);
    }
  };

  const toggleFacility = (fac: string) => {
    setRequiredFacilities((prev) =>
      prev.includes(fac) ? prev.filter((item) => item !== fac) : [...prev, fac]
    );
  };

  const toggleCompare = (kost: KostItem) => {
    setCompareList((prev) => {
      const exists = prev.some((k) => Number(k.id) === Number(kost.id));
      if (exists) return prev.filter((k) => Number(k.id) !== Number(kost.id));
      if (prev.length >= 3) {
        toast({
          kind: 'error',
          title: 'Maksimal 3 kost',
          description: 'Anda dapat membandingkan 2 sampai 3 kost secara bersamaan.',
        });
        return prev;
      }
      return [...prev, kost];
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#E8E0D5] bg-white p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDF2F2] px-3 py-1 text-xs font-extrabold text-[#790F13]">
              <Sparkles className="h-3.5 w-3.5" />
              Weighted Scoring v2.0
            </span>
            <h1 className="mt-2 text-2xl font-extrabold text-[#261B19]">
              Rekomendasi Kost Cerdas
            </h1>
            <p className="text-sm text-[#5C4E4B]">
              Atur prioritas bobot harga, jarak kampus Pekanbaru, fasilitas, dan rating untuk menemukan kost paling cocok.
            </p>
          </div>
          {user && (
            <button
              type="button"
              disabled={savingPref}
              onClick={handleSavePreferences}
              className="rounded-xl border border-[#790F13]/30 bg-[#FDF2F2] px-4 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition disabled:opacity-60"
            >
              {savingPref ? 'Menyimpan...' : 'Simpan Preferensi'}
            </button>
          )}
        </div>

        <form onSubmit={handleCalculate} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-extrabold text-[#261B19]">Kampus / Area Target</span>
              <select
                value={campus}
                onChange={(e) => setCampus(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none"
              >
                {campuses.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-extrabold text-[#261B19]">Maksimal Budget / Bulan (Rp)</span>
              <input
                type="number"
                min={0}
                step={50000}
                value={maxBudget}
                onChange={(e) => setMaxBudget(e.target.value)}
                placeholder="Contoh: 1000000"
                className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-extrabold text-[#261B19]">Tipe Kost</span>
              <select
                value={genderType}
                onChange={(e) =>
                  setGenderType(e.target.value as 'SEMUA' | 'PUTRA' | 'PUTRI' | 'CAMPUR')
                }
                className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none"
              >
                <option value="SEMUA">Semua Tipe</option>
                <option value="PUTRA">Khusus Putra</option>
                <option value="PUTRI">Khusus Putri</option>
                <option value="CAMPUR">Campur</option>
              </select>
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-extrabold text-[#261B19]">Fasilitas Prioritas</span>
            <div className="flex flex-wrap gap-2">
              {FACILITY_OPTIONS.map((fac) => {
                const active = requiredFacilities.includes(fac);
                return (
                  <button
                    key={fac}
                    type="button"
                    onClick={() => toggleFacility(fac)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'border-[#790F13] bg-[#790F13] text-white'
                        : 'border-[#D8CEBF] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13]'
                    }`}
                  >
                    {fac}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#790F13]">
              <Sliders className="h-4 w-4" />
              <span>Bobot Penilaian Multi-Kriteria</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Harga', value: weightPrice, setter: setWeightPrice },
                { label: 'Jarak Kampus', value: weightDistance, setter: setWeightDistance },
                { label: 'Fasilitas', value: weightFacilities, setter: setWeightFacilities },
                { label: 'Rating', value: weightRating, setter: setWeightRating },
              ].map((w) => (
                <label key={w.label} className="block space-y-1">
                  <div className="flex justify-between text-xs font-bold text-[#261B19]">
                    <span>{w.label}</span>
                    <span className="text-[#790F13]">{w.value}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={w.value}
                    onChange={(e) => w.setter(Number(e.target.value))}
                    className="w-full accent-[#790F13]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4E4B] cursor-pointer">
              <input
                type="checkbox"
                checked={includeFull}
                onChange={(e) => setIncludeFull(e.target.checked)}
                className="rounded border-[#D8CEBF] accent-[#790F13]"
              />
              Sertakan kost penuh (untuk daftar waitlist)
            </label>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition disabled:opacity-60"
            >
              <Award className="h-4 w-4" />
              {loading ? 'Menghitung...' : 'Hitung Skor Kecocokan'}
            </button>
          </div>
        </form>
      </div>

      {loading ? (
        <CardSkeleton
          count={6}
          columnsClassName="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
        />
      ) : results.length === 0 ? (
        <EmptyState
          title="Belum ada kost yang cocok"
          description="Coba ubah filter tipe kost atau perluas anggaran Anda."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {results.map((kost) => {
            const cover = normalizeMediaUrl(kost.thumbnail_url);
            const slug = buildKostSlug(kost);
            const price = Number(kost.harga || kost.price_min || 0);
            const isCompared = compareList.some((c) => Number(c.id) === Number(kost.id));
            return (
              <div
                key={kost.id}
                className="flex flex-col rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden shadow-sm hover:shadow-md transition"
              >
                <div className="relative h-44 bg-[#F6F2EA]">
                  {cover ? (
                    <img
                      src={cover}
                      alt={kost.name || 'Kost'}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#790F13]/40">
                      <Building2 className="h-10 w-10" />
                    </div>
                  )}
                  <div className="absolute top-3 left-3 rounded-full bg-[#790F13] px-3 py-1 text-xs font-extrabold text-[#E8C589] shadow">
                    Cocok {kost.match_score ?? 0}%
                  </div>
                  <div className="absolute top-3 right-3">
                    <StatusBadge status={kost.status || 'TERSEDIA'} />
                  </div>
                </div>

                <div className="flex-1 p-4 space-y-3">
                  <div>
                    <Link
                      href={`${detailBasePath}/${slug}`}
                      className="text-base font-extrabold text-[#261B19] hover:text-[#790F13] line-clamp-1"
                    >
                      {kost.name || kost.nama_kost}
                    </Link>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-[#6A5D5A] line-clamp-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#790F13]" />
                      {kost.campus_distance_km != null
                        ? `${kost.campus_distance_km} km dari ${campus} · `
                        : ''}
                      {kost.district || kost.address || 'Pekanbaru'}
                    </p>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <span className="text-base font-extrabold text-[#790F13] tabular-nums">
                      {formatRupiah(price)}
                      <span className="text-xs font-semibold text-[#6A5D5A]">/bln</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#261B19]">
                      <Star className="h-3.5 w-3.5 fill-[#E8C589] text-[#E8C589]" />
                      {Number(kost.rating_avg || 0).toFixed(1)}
                    </span>
                  </div>

                  {Array.isArray(kost.match_reasons) && kost.match_reasons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {kost.match_reasons.slice(0, 3).map((reason) => (
                        <span
                          key={reason}
                          className="rounded-md bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5 text-[11px] font-semibold text-[#5C4E4B]"
                        >
                          {reason}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-2 border-t border-[#E8E0D5]">
                    <Link
                      href={`${detailBasePath}/${slug}`}
                      className="flex-1 rounded-xl bg-[#790F13] py-2 text-center text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
                    >
                      Lihat Detail
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleCompare(kost)}
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        isCompared
                          ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                          : 'border-[#D8CEBF] bg-white text-[#5C4E4B] hover:border-[#790F13]'
                      }`}
                    >
                      {isCompared ? <Check className="h-3.5 w-3.5" /> : <Scale className="h-3.5 w-3.5" />}
                      Bandingkan
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {compareList.length > 0 && (
        <div className="sticky bottom-4 z-30 mx-auto max-w-xl rounded-2xl border border-[#790F13]/30 bg-[#261B19] px-4 py-3 text-white shadow-xl flex items-center justify-between gap-3">
          <span className="text-xs font-bold">
            {compareList.length} kost dipilih untuk dibandingkan (2–3 kost)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareList([])}
              className="rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#E8C589] hover:underline"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={compareList.length < 2}
              onClick={() => setCompareOpen(true)}
              className="rounded-xl bg-[#790F13] px-3.5 py-1.5 text-xs font-extrabold text-white disabled:opacity-50"
            >
              Bandingkan Sekarang
            </button>
          </div>
        </div>
      )}

      <CompareKostModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        selectedKosts={compareList}
        detailBasePath={detailBasePath}
      />
    </div>
  );
}
