'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calculator,
  ExternalLink,
  MapPin,
  Search,
} from 'lucide-react';
import type { KostItem, KostRoom, TransportMode } from '@/lib/types';
import { buildKostSlug, formatRupiah } from '@/lib/slug';
import { PEKANBARU_CAMPUSES } from '@/lib/landing-catalog';
import { LivingCostCalculator } from '@/components/kost/LivingCostCalculator';
import { ListRowSkeleton } from '@/components/ui/Primitives';

const MANUAL_TRANSPORT_OPTIONS: Array<{ value: TransportMode; label: string; hint: string }> = [
  { value: 'TRANS_METRO', label: 'Trans Metro', hint: 'Rp4.000/trip' },
  { value: 'MOTOR', label: 'Motor Pribadi', hint: 'Estimasi BBM' },
  { value: 'OJOL', label: 'Ojek Online', hint: 'Tarif jarak' },
  { value: 'JALAN_KAKI', label: 'Jalan Kaki', hint: 'Rp0' },
];

export default function AppKalkulatorBiayaHidupPage() {
  const [mode, setMode] = useState<'kost' | 'manual'>('kost');
  const [kosts, setKosts] = useState<KostItem[]>([]);
  const [loadingKosts, setLoadingKosts] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKostId, setSelectedKostId] = useState<number | null>(null);
  const [rooms, setRooms] = useState<KostRoom[]>([]);

  // Mode simulasi mandiri (tanpa memilih kost tertentu)
  const [manualRent, setManualRent] = useState<number>(850000);
  const [manualElectricity, setManualElectricity] = useState<number>(150000);
  const [manualWaterWifi, setManualWaterWifi] = useState<number>(75000);
  const [manualOtherUtility, setManualOtherUtility] = useState<number>(30000);
  const [manualCampus, setManualCampus] = useState<string>('UNRI');
  const [manualDistanceKm, setManualDistanceKm] = useState<number>(2.5);
  const [manualTransport, setManualTransport] = useState<TransportMode>('TRANS_METRO');
  const [manualCommuteDays, setManualCommuteDays] = useState<number>(22);
  const [manualFoodBudget, setManualFoodBudget] = useState<number>(650000);
  const [manualHorizon, setManualHorizon] = useState<1 | 6 | 12>(1);

  useEffect(() => {
    let active = true;
    setLoadingKosts(true);
    fetch('/api/bff/api/v1/kost?page=1&page_size=100&sort=TERBARU', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        const rows = Array.isArray(json?.data) ? (json.data as KostItem[]) : [];
        setKosts(rows);
        if (rows.length > 0) {
          setSelectedKostId(rows[0].id);
        }
      })
      .catch(() => {
        if (active) setKosts([]);
      })
      .finally(() => {
        if (active) setLoadingKosts(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredKosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return kosts;
    return kosts.filter((k) => {
      const text = [
        k.name,
        k.nama_kost,
        k.district,
        k.kecamatan,
        k.address,
        k.alamat,
        k.city,
        k.kota,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [kosts, searchQuery]);

  const selectedKost = useMemo(
    () => kosts.find((k) => k.id === selectedKostId) || filteredKosts[0] || null,
    [kosts, filteredKosts, selectedKostId]
  );

  useEffect(() => {
    if (!selectedKost) {
      setRooms([]);
      return;
    }
    let active = true;
    fetch(`/api/bff/api/v1/kost/${selectedKost.id}/rooms`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        setRooms(Array.isArray(json?.data) ? (json.data as KostRoom[]) : []);
      })
      .catch(() => {
        if (active) setRooms([]);
      });
    return () => {
      active = false;
    };
  }, [selectedKost]);

  const manualTransportCost = useMemo(() => {
    if (manualCommuteDays <= 0 || manualTransport === 'JALAN_KAKI') return 0;
    if (manualTransport === 'TRANS_METRO') return 4000 * 2 * manualCommuteDays;
    const dist = Math.max(0, Number(manualDistanceKm || 0));
    if (dist <= 0) return 0;
    if (manualTransport === 'MOTOR') {
      return Math.round(Math.max(2000, dist * 1000) * 2 * manualCommuteDays);
    }
    return Math.round((8000 + dist * 2500) * 2 * manualCommuteDays);
  }, [manualCommuteDays, manualDistanceKm, manualTransport]);

  const manualUtilityTotal =
    Math.max(0, manualElectricity) +
    Math.max(0, manualWaterWifi) +
    Math.max(0, manualOtherUtility);
  const manualGrandTotal =
    Math.max(0, manualRent) +
    manualUtilityTotal +
    manualTransportCost +
    Math.max(0, manualFoodBudget);

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Header */}
      <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-[#E8C589]">
              <Calculator className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#261B19]">
                Kalkulator Biaya Hidup Kost
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-[#5C4E4B]">
                Rencanakan anggaran bulanan kuliah atau kerja di Pekanbaru: sewa kamar, utilitas kost, dan ongkos transportasi ke kampus.
              </p>
            </div>
          </div>

          <div className="inline-flex rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-1 self-start sm:self-center">
            <button
              type="button"
              onClick={() => setMode('kost')}
              className={`rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                mode === 'kost'
                  ? 'bg-[#790F13] text-white shadow-sm'
                  : 'text-[#5C4E4B] hover:text-[#790F13]'
              }`}
            >
              Berdasarkan Kost Nyata
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`rounded-lg px-3.5 py-2 text-xs font-extrabold transition ${
                mode === 'manual'
                  ? 'bg-[#790F13] text-white shadow-sm'
                  : 'text-[#5C4E4B] hover:text-[#790F13]'
              }`}
            >
              Simulasi Mandiri
            </button>
          </div>
        </div>
      </div>

      {mode === 'kost' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Picker Kost */}
          <aside className="lg:col-span-4 rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-[#261B19]">Pilih Kost Tujuan</h2>
              <span className="text-[11px] font-bold text-[#6A5D5A]">
                {filteredKosts.length} kost
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6A5D5A]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama kost atau area (Panam, Marpoyan)..."
                className="w-full min-h-[40px] rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-9 pr-3 text-xs text-[#261B19] focus:border-[#790F13] focus:bg-white focus:outline-none"
              />
            </div>

            {loadingKosts ? (
              <ListRowSkeleton rows={4} />
            ) : filteredKosts.length === 0 ? (
              <p className="text-xs text-[#6A5D5A] py-4 text-center">
                Kost tidak ditemukan. Coba kata kunci lain atau gunakan mode Simulasi Mandiri.
              </p>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                {filteredKosts.map((k) => {
                  const active = selectedKost?.id === k.id;
                  const price = k.harga || k.price || k.price_min || 0;
                  const loc =
                    [k.district || k.kecamatan, k.city || k.kota].filter(Boolean).join(', ') ||
                    k.address ||
                    'Pekanbaru';
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setSelectedKostId(k.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-[#790F13] bg-[#FDF2F2] ring-1 ring-[#790F13]/20'
                          : 'border-[#E8E0D5] bg-[#FCFAF5]/70 hover:border-[#C5B9A8] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#261B19] line-clamp-1">
                          {k.name || k.nama_kost}
                        </p>
                        <span className="shrink-0 rounded-md bg-white border border-[#E8E0D5] px-1.5 py-0.5 text-[10px] font-bold text-[#790F13]">
                          {k.gender_type || k.tipe_kost || 'CAMPUR'}
                        </span>
                      </div>
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-[#6A5D5A] line-clamp-1">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {loc}
                      </p>
                      <p className="mt-1.5 text-xs font-extrabold text-[#790F13] tabular-nums">
                        {formatRupiah(price)}
                        {price > 0 ? ' / bln' : ''}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Kalkulator Kost Terpilih */}
          <div className="lg:col-span-8 space-y-4">
            {selectedKost ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8C589] bg-[#FCF6EC] px-4 py-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Building2 className="h-4 w-4 shrink-0 text-[#790F13]" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#261B19] truncate">
                        {selectedKost.name || selectedKost.nama_kost}
                      </p>
                      <p className="text-[11px] text-[#5C4E4B] truncate">
                        {selectedKost.address || selectedKost.alamat || selectedKost.district || 'Pekanbaru'}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/app/kost/${buildKostSlug(selectedKost)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#790F13] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#5E0A0D]"
                  >
                    Lihat Detail Kost
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <LivingCostCalculator kost={selectedKost} rooms={rooms} />
              </>
            ) : (
              <div className="rounded-2xl border border-[#E8E0D5] bg-white p-8 text-center text-sm text-[#6A5D5A]">
                Pilih salah satu kost di sebelah kiri untuk mulai menghitung biaya hidup bulanan.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Mode Simulasi Mandiri */
        <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-extrabold text-[#261B19]">
              Simulasi Anggaran Biaya Hidup Mandiri
            </h2>
            <p className="text-xs text-[#6A5D5A]">
              Atur sendiri target harga sewa, utilitas bulanan, jarak ke kampus Pekanbaru, dan biaya makan harian.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="m-rent" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Sewa Kamar / Bulan (Rp)
              </label>
              <input
                id="m-rent"
                type="number"
                min={0}
                step={50000}
                value={manualRent}
                onChange={(e) => setManualRent(Math.max(0, Number(e.target.value || 0)))}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] px-3 text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-elec" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Listrik / Token (Rp)
              </label>
              <input
                id="m-elec"
                type="number"
                min={0}
                step={25000}
                value={manualElectricity}
                onChange={(e) => setManualElectricity(Math.max(0, Number(e.target.value || 0)))}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] px-3 text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-wifi" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Air &amp; WiFi (Rp)
              </label>
              <input
                id="m-wifi"
                type="number"
                min={0}
                step={10000}
                value={manualWaterWifi}
                onChange={(e) => setManualWaterWifi(Math.max(0, Number(e.target.value || 0)))}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] px-3 text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-other" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Sampah / Parkir / Lain (Rp)
              </label>
              <input
                id="m-other"
                type="number"
                min={0}
                step={10000}
                value={manualOtherUtility}
                onChange={(e) => setManualOtherUtility(Math.max(0, Number(e.target.value || 0)))}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] px-3 text-xs font-semibold tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="m-campus" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Kampus Tujuan
              </label>
              <select
                id="m-campus"
                value={manualCampus}
                onChange={(e) => setManualCampus(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold"
              >
                {PEKANBARU_CAMPUSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="m-dist" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Perkiraan Jarak ke Kampus (km)
              </label>
              <input
                id="m-dist"
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={manualDistanceKm}
                onChange={(e) => setManualDistanceKm(Math.max(0, Number(e.target.value || 0)))}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] px-3 text-xs font-semibold tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="m-food" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Anggaran Makan &amp; Harian / Bulan (Rp)
              </label>
              <input
                id="m-food"
                type="number"
                min={0}
                step={50000}
                value={manualFoodBudget}
                onChange={(e) => setManualFoodBudget(Math.max(0, Number(e.target.value || 0)))}
                className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] px-3 text-xs font-semibold tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MANUAL_TRANSPORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setManualTransport(opt.value)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  manualTransport === opt.value
                    ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                    : 'border-[#E8E0D5] bg-white text-[#261B19]'
                }`}
              >
                <p className="text-xs font-extrabold">{opt.label}</p>
                <p className="text-[11px] text-[#6A5D5A]">{opt.hint}</p>
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="m-days" className="flex items-center justify-between text-xs font-bold text-[#5C4E4B] mb-1">
              <span>Hari Kuliah / Aktivitas ke {manualCampus} per Bulan</span>
              <span className="font-extrabold text-[#790F13] tabular-nums">{manualCommuteDays} hari</span>
            </label>
            <input
              id="m-days"
              type="range"
              min={0}
              max={30}
              value={manualCommuteDays}
              onChange={(e) => setManualCommuteDays(Number(e.target.value))}
              className="w-full accent-[#790F13]"
            />
          </div>

          <div className="rounded-2xl border border-[#4B0B0E] bg-[#290406] text-[#FCFAF5] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#E8C589]">
                  Ringkasan Simulasi Mandiri
                </p>
                <p className="text-xs text-[#E8E0D5]/80">
                  {manualHorizon === 1 ? 'Estimasi bulanan' : `Proyeksi ${manualHorizon} bulan (${manualHorizon === 6 ? '1 Semester' : '1 Tahun'})`}
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-[#4B0B0E] bg-[#1C0204] p-0.5 text-[11px] font-bold">
                {([1, 6, 12] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setManualHorizon(m)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      manualHorizon === m
                        ? 'bg-[#790F13] text-[#E8C589]'
                        : 'text-[#E8E0D5]/75 hover:text-white'
                    }`}
                  >
                    {m === 1 ? '1 Bln' : m === 6 ? '6 Bln' : '12 Bln'}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-y border-[#4B0B0E] py-3.5 flex flex-wrap items-end justify-between gap-2">
              <p className="text-3xl sm:text-4xl font-extrabold text-white tabular-nums">
                {formatRupiah(manualGrandTotal * manualHorizon)}
              </p>
              <span className="text-xs text-[#E8E0D5]/80 tabular-nums">
                {manualHorizon === 1 ? 'per bulan' : `${formatRupiah(manualGrandTotal)}/bln`}
              </span>
            </div>

            {manualGrandTotal > 0 && (
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#4B0B0E]">
                {manualRent > 0 && (
                  <div style={{ width: `${Math.round((manualRent / manualGrandTotal) * 100)}%` }} className="bg-[#E8C589]" />
                )}
                {manualUtilityTotal > 0 && (
                  <div style={{ width: `${Math.round((manualUtilityTotal / manualGrandTotal) * 100)}%` }} className="bg-[#D97706]" />
                )}
                {manualTransportCost > 0 && (
                  <div style={{ width: `${Math.round((manualTransportCost / manualGrandTotal) * 100)}%` }} className="bg-[#38BDF8]" />
                )}
                {manualFoodBudget > 0 && (
                  <div style={{ width: `${Math.round((manualFoodBudget / manualGrandTotal) * 100)}%` }} className="bg-[#A7F3D0]" />
                )}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
                <p className="text-[11px] text-[#E8E0D5]/80">Sewa Kamar</p>
                <p className="mt-1 font-extrabold text-white tabular-nums">{formatRupiah(manualRent * manualHorizon)}</p>
              </div>
              <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
                <p className="text-[11px] text-[#E8E0D5]/80">Total Utilitas</p>
                <p className="mt-1 font-extrabold text-white tabular-nums">
                  {manualUtilityTotal > 0 ? formatRupiah(manualUtilityTotal * manualHorizon) : 'Rp0'}
                </p>
              </div>
              <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
                <p className="text-[11px] text-[#E8E0D5]/80">Transport ({manualCampus})</p>
                <p className="mt-1 font-extrabold text-white tabular-nums">
                  {manualTransportCost > 0 ? formatRupiah(manualTransportCost * manualHorizon) : 'Rp0'}
                </p>
              </div>
              <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
                <p className="text-[11px] text-[#E8E0D5]/80">Makan &amp; Harian</p>
                <p className="mt-1 font-extrabold text-white tabular-nums">
                  {manualFoodBudget > 0 ? formatRupiah(manualFoodBudget * manualHorizon) : 'Rp0'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
