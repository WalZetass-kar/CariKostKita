'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bus,
  Calculator,
  CheckCircle2,
  Navigation,
  Receipt,
} from 'lucide-react';
import type {
  KostEnvironmentData,
  KostFeeComponent,
  KostFeeSummary,
  KostItem,
  KostRoom,
  LivingCostCalculation,
  NearbyLandmarkItem,
  TransportMode,
} from '@/lib/types';
import { PEKANBARU_CAMPUSES } from '@/lib/landing-catalog';
import { calculateHaversineKm, formatDistanceLabel, formatRupiah } from '@/lib/slug';

const TRANSPORT_OPTIONS: Array<{ value: TransportMode; label: string; hint: string }> = [
  { value: 'TRANS_METRO', label: 'Trans Metro', hint: 'Rp4.000/trip' },
  { value: 'MOTOR', label: 'Motor Pribadi', hint: 'Estimasi BBM' },
  { value: 'OJOL', label: 'Ojek Online', hint: 'Tarif jarak' },
  { value: 'JALAN_KAKI', label: 'Jalan Kaki', hint: 'Rp0' },
];

const DAILY_BUDGET_PRESETS: Array<{ label: string; amount: number }> = [
  { label: 'Hemat', amount: 450000 },
  { label: 'Standar', amount: 650000 },
  { label: 'Nyaman', amount: 1000000 },
];

function billingTypeLabel(billingType: string): string {
  switch (billingType) {
    case 'INCLUDED':
      return 'Termasuk Sewa';
    case 'USAGE_ESTIMATE':
      return 'Estimasi Pemakaian';
    case 'ONE_TIME':
      return 'Sekali Bayar Awal';
    default:
      return 'Tetap / Bulan';
  }
}

export function LivingCostCalculator({
  kost,
  rooms,
  selectedRoomId,
}: {
  kost: KostItem;
  rooms: KostRoom[];
  selectedRoomId?: number | '';
}) {
  const [fees, setFees] = useState<KostFeeComponent[]>([]);
  const [feeSummary, setFeeSummary] = useState<KostFeeSummary | null>(null);
  const [loadingFees, setLoadingFees] = useState(true);

  const [roomId, setRoomId] = useState<number | ''>(selectedRoomId ?? '');
  const [campusCode, setCampusCode] = useState<string>('UNRI');
  const [transportMode, setTransportMode] = useState<TransportMode>('MOTOR');
  const [commuteDays, setCommuteDays] = useState<number>(22);
  const [selectedOptionalIds, setSelectedOptionalIds] = useState<number[]>([]);
  const [extraBudget, setExtraBudget] = useState<number>(600000);
  const [serverCalc, setServerCalc] = useState<LivingCostCalculation | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [nearestTmpStop, setNearestTmpStop] = useState<NearbyLandmarkItem | null>(null);
  const [horizonMonths, setHorizonMonths] = useState<1 | 6 | 12>(1);

  useEffect(() => {
    let active = true;
    fetch(`/api/bff/api/v1/kost/${kost.id}/landmarks?radius_km=6&category=HALTE_TMP&limit=1`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json?.data) return;
        const env = json.data as KostEnvironmentData;
        const firstStop = Array.isArray(env.nearest_tmp_stops) && env.nearest_tmp_stops.length > 0
          ? env.nearest_tmp_stops[0]
          : null;
        setNearestTmpStop(firstStop);
      })
      .catch(() => {
        if (active) setNearestTmpStop(null);
      });
    return () => {
      active = false;
    };
  }, [kost.id]);

  useEffect(() => {
    if (selectedRoomId !== undefined) {
      setRoomId(selectedRoomId);
    }
  }, [selectedRoomId]);

  useEffect(() => {
    let active = true;
    setLoadingFees(true);
    fetch(`/api/bff/api/v1/kost/${kost.id}/fees`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const rows = Array.isArray(json.data) ? (json.data as KostFeeComponent[]) : [];
        setFees(rows);
        if (json.summary) setFeeSummary(json.summary as KostFeeSummary);
      })
      .catch(() => {
        // Non-blocking fallback when backend fees endpoint is unavailable
      })
      .finally(() => {
        if (active) setLoadingFees(false);
      });
    return () => {
      active = false;
    };
  }, [kost.id]);

  // Client-side instant preview while also syncing with server endpoint
  const fallbackCalc = useMemo<LivingCostCalculation>(() => {
    const selectedRoom = rooms.find((r) => Number(r.id) === Number(roomId));
    const baseRent =
      selectedRoom && Number(selectedRoom.price) > 0
        ? Number(selectedRoom.price)
        : Number(kost.harga || kost.price || kost.price_min || 0);

    let mandatoryTotal = 0;
    let optionalTotal = 0;
    let oneTimeTotal = 0;
    const optSet = new Set(selectedOptionalIds);

    for (const f of fees) {
      if (!f.is_active || f.billing_type === 'INCLUDED') continue;
      const amt = Number(f.amount || 0);
      if (f.billing_type === 'ONE_TIME') {
        if (f.is_mandatory || optSet.has(f.id)) oneTimeTotal += amt;
      } else if (f.is_mandatory) {
        mandatoryTotal += amt;
      } else if (optSet.has(f.id)) {
        optionalTotal += amt;
      }
    }

    const campusObj = PEKANBARU_CAMPUSES.find((c) => c.id === campusCode) || null;
    let distKm: number | null = null;
    const lat = Number(kost.latitude);
    const lng = Number(kost.longitude);
    if (campusObj && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      distKm = Number(calculateHaversineKm(lat, lng, campusObj.lat, campusObj.lng).toFixed(2));
    }

    let estTransport = 0;
    if (commuteDays > 0 && transportMode !== 'JALAN_KAKI') {
      if (transportMode === 'TRANS_METRO') {
        estTransport = 4000 * 2 * commuteDays;
      } else if (distKm !== null && distKm > 0) {
        if (transportMode === 'MOTOR') {
          estTransport = Math.round(Math.max(2000, distKm * 1000) * 2 * commuteDays);
        } else {
          estTransport = Math.round((8000 + distKm * 2500) * 2 * commuteDays);
        }
      }
    }

    const extra = Math.max(0, Number(extraBudget || 0));
    const totalMonthly = Math.round(baseRent + mandatoryTotal + optionalTotal + estTransport + extra);

    return {
      kost_id: kost.id,
      kost_name: kost.name || kost.nama_kost || 'Kost',
      room_id: roomId ? Number(roomId) : null,
      base_rent: baseRent,
      mandatory_fees_total: mandatoryTotal,
      optional_fees_total: optionalTotal,
      one_time_fees_total: oneTimeTotal,
      campus_code: campusObj?.id || null,
      campus_name: campusObj?.fullName || null,
      campus_distance_km: distKm,
      transport_mode: transportMode,
      commute_days_per_month: commuteDays,
      estimated_transport_monthly: estTransport,
      extra_monthly_budget: extra,
      total_monthly_living_cost: totalMonthly,
      first_month_total_estimate: Math.round(totalMonthly + oneTimeTotal),
      breakdown: [],
    };
  }, [kost, rooms, roomId, fees, selectedOptionalIds, campusCode, transportMode, commuteDays, extraBudget]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setCalculating(true);
      fetch('/api/bff/api/v1/utilities/calculator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          kost_id: kost.id,
          room_id: roomId ? Number(roomId) : null,
          campus_code: campusCode || null,
          transport_mode: transportMode,
          commute_days_per_month: commuteDays,
          selected_optional_fee_ids: selectedOptionalIds,
          extra_monthly_budget: Math.max(0, Number(extraBudget || 0)),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (active && json?.data) {
            setServerCalc(json.data as LivingCostCalculation);
          }
        })
        .catch(() => {
          // Keep client-side fallback calculation
        })
        .finally(() => {
          if (active) setCalculating(false);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [kost.id, roomId, campusCode, transportMode, commuteDays, selectedOptionalIds, extraBudget]);

  const activeCalc = serverCalc || fallbackCalc;
  const optionalFees = fees.filter(
    (f) => f.is_active && !f.is_mandatory && f.billing_type !== 'INCLUDED'
  );
  const includedOrMandatoryFees = fees.filter(
    (f) => f.is_active && (f.is_mandatory || f.billing_type === 'INCLUDED')
  );

  const rentPart = Math.max(0, Number(activeCalc.base_rent || 0));
  const utilPart = Math.max(0, Number(activeCalc.mandatory_fees_total || 0) + Number(activeCalc.optional_fees_total || 0));
  const transportPart = Math.max(0, Number(activeCalc.estimated_transport_monthly || 0));
  const foodPart = Math.max(0, Number(activeCalc.extra_monthly_budget || 0));
  const monthlyTotal = Math.max(0, Number(activeCalc.total_monthly_living_cost || 0));
  const horizonTotal = monthlyTotal * horizonMonths + (horizonMonths > 1 ? Math.max(0, Number(activeCalc.one_time_fees_total || 0)) : 0);
  const pct = (part: number) => (monthlyTotal > 0 ? Math.round((part / monthlyTotal) * 100) : 0);

  const toggleOptionalFee = (feeId: number) => {
    setSelectedOptionalIds((prev) =>
      prev.includes(feeId) ? prev.filter((id) => id !== feeId) : [...prev, feeId]
    );
  };

  return (
    <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-[#E8C589]">
            <Calculator className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-[#261B19]">
              Rincian Utilitas &amp; Kalkulator Biaya Hidup
            </h2>
            <p className="text-xs text-[#6A5D5A]">
              Hitung estimasi pengeluaran bulanan nyata: sewa kamar, utilitas kost, dan ongkos ke kampus Pekanbaru.
            </p>
          </div>
        </div>
        {feeSummary && feeSummary.total_components > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C589] bg-[#FCF6EC] px-3 py-1 text-[11px] font-extrabold text-[#790F13]">
            <Receipt className="h-3.5 w-3.5" />
            {feeSummary.total_components} komponen biaya tercatat
          </span>
        )}
      </div>

      {/* Transparansi Komponen Biaya dari Pemilik */}
      <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#5C4E4B]">
          Transparansi Biaya Utilitas &amp; Tambahan Kost
        </p>
        {loadingFees ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 animate-pulse">
            <div className="h-14 rounded-xl bg-[#EFE9DF]" />
            <div className="h-14 rounded-xl bg-[#EFE9DF]" />
          </div>
        ) : fees.length === 0 ? (
          <p className="text-xs text-[#6A5D5A]">
            Pemilik belum menambahkan rincian komponen utilitas terpisah. Anda tetap dapat mensimulasikan estimasi biaya hidup dan ongkos ke kampus di bawah ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {includedOrMandatoryFees.map((fee) => (
              <div
                key={fee.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E0D5] bg-white px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#261B19] truncate">{fee.name}</p>
                  <p className="text-[11px] text-[#6A5D5A]">
                    {billingTypeLabel(fee.billing_type)}
                    {fee.unit_label ? ` · ${fee.unit_label}` : ''}
                  </p>
                </div>
                {fee.billing_type === 'INCLUDED' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Gratis
                  </span>
                ) : (
                  <span className="shrink-0 text-xs font-extrabold text-[#790F13] tabular-nums">
                    {formatRupiah(fee.amount)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {optionalFees.length > 0 && (
          <div className="pt-2 border-t border-[#E8E0D5] space-y-2">
            <p className="text-[11px] font-bold text-[#5C4E4B]">
              Tambahan Opsional (centang jika Anda membutuhkannya):
            </p>
            <div className="flex flex-wrap gap-2">
              {optionalFees.map((fee) => {
                const checked = selectedOptionalIds.includes(fee.id);
                return (
                  <button
                    key={fee.id}
                    type="button"
                    onClick={() => toggleOptionalFee(fee.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      checked
                        ? 'border-[#790F13] bg-[#790F13] text-white'
                        : 'border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13]'
                    }`}
                  >
                    <span>{fee.name}</span>
                    <span className={checked ? 'text-[#E8C589]' : 'text-[#790F13]'}>
                      +{formatRupiah(fee.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Kontrol Interaktif Kalkulator */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {rooms.length > 0 && (
          <div>
            <label htmlFor="calc-room-select" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              Tipe / Unit Kamar
            </label>
            <select
              id="calc-room-select"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value ? Number(e.target.value) : '')}
              className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none"
            >
              <option value="">Harga Dasar Kost ({formatRupiah(kost.harga || kost.price || kost.price_min)})</option>
              {rooms.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.name || rm.room_type || `Kamar #${rm.id}`} — {formatRupiah(rm.price)}/bln
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="calc-campus-select" className="block text-xs font-bold text-[#5C4E4B] mb-1">
            Kampus Tujuan di Pekanbaru
          </label>
          <select
            id="calc-campus-select"
            value={campusCode}
            onChange={(e) => setCampusCode(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none"
          >
            <option value="">Tanpa estimasi ongkos kampus</option>
            {PEKANBARU_CAMPUSES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} ({c.areaLabel})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <span className="block text-xs font-bold text-[#5C4E4B] mb-1.5">
            Moda Transportasi Harian ke Kampus
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {TRANSPORT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTransportMode(opt.value)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  transportMode === opt.value
                    ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                    : 'border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#C5B9A8]'
                }`}
              >
                <p className="text-xs font-extrabold">{opt.label}</p>
                <p className="text-[11px] text-[#6A5D5A]">{opt.hint}</p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="calc-commute-days" className="flex items-center justify-between text-xs font-bold text-[#5C4E4B] mb-1">
            <span>Frekuensi Kuliah / Kerja per Bulan</span>
            <span className="text-[#790F13] font-extrabold tabular-nums">{commuteDays} hari</span>
          </label>
          <input
            id="calc-commute-days"
            type="range"
            min={0}
            max={30}
            step={1}
            value={commuteDays}
            onChange={(e) => setCommuteDays(Number(e.target.value))}
            className="w-full accent-[#790F13]"
          />
        </div>

        <div>
          <label htmlFor="calc-extra-budget" className="block text-xs font-bold text-[#5C4E4B] mb-1">
            Estimasi Makan &amp; Harian / Bulan (Rp)
          </label>
          <input
            id="calc-extra-budget"
            type="number"
            min={0}
            step={50000}
            value={extraBudget}
            onChange={(e) => setExtraBudget(Math.max(0, Number(e.target.value || 0)))}
            className="w-full min-h-[42px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none tabular-nums"
          />
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {DAILY_BUDGET_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setExtraBudget(preset.amount)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  extraBudget === preset.amount
                    ? 'border-[#790F13] bg-[#790F13] text-white'
                    : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13]'
                }`}
              >
                {preset.label} ({formatRupiah(preset.amount)})
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Ringkasan Hasil Kalkulator */}
      <div className="rounded-2xl border border-[#4B0B0E] bg-[#290406] text-[#FCFAF5] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#E8C589]">
              Ringkasan Anggaran Hidup
            </span>
            <p className="text-xs text-[#E8E0D5]/80">
              {horizonMonths === 1
                ? 'Proyeksi pengeluaran rutin per bulan'
                : `Proyeksi akumulasi ${horizonMonths} bulan (${horizonMonths === 6 ? '1 Semester' : '1 Tahun'})`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeCalc.campus_distance_km !== null && activeCalc.campus_distance_km !== undefined && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E8C589]/40 bg-[#4B0B0E] px-2.5 py-1 text-[11px] font-bold text-[#E8C589]">
                <Navigation className="h-3 w-3" />
                {activeCalc.campus_code}: {formatDistanceLabel(activeCalc.campus_distance_km)}
              </span>
            )}
            <div className="inline-flex rounded-xl border border-[#4B0B0E] bg-[#1C0204] p-0.5 text-[11px] font-bold">
              {([1, 6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setHorizonMonths(m)}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    horizonMonths === m
                      ? 'bg-[#790F13] text-[#E8C589]'
                      : 'text-[#E8E0D5]/75 hover:text-white'
                  }`}
                >
                  {m === 1 ? '1 Bln' : m === 6 ? '6 Bln' : '12 Bln'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-y border-[#4B0B0E] py-3.5">
          <div>
            <p className="text-3xl sm:text-4xl font-extrabold text-white tabular-nums tracking-tight">
              {monthlyTotal > 0 ? formatRupiah(horizonTotal) : 'Hubungi Pemilik'}
            </p>
            <p className="mt-1 text-xs text-[#E8E0D5]/80">
              {calculating
                ? 'Menyelaraskan simulasi server...'
                : horizonMonths === 1
                  ? 'Perkiraan pengeluaran rutin bulanan'
                  : `Rata-rata ${formatRupiah(monthlyTotal)}/bln × ${horizonMonths} bln`}
            </p>
          </div>
          {activeCalc.one_time_fees_total > 0 && (
            <div className="rounded-xl border border-[#E8C589]/35 bg-[#4B0B0E]/70 px-3 py-2 text-xs">
              <p className="text-[11px] text-[#E8C589]">Total Bulan Pertama (+Sekali Bayar)</p>
              <p className="font-extrabold text-white tabular-nums">
                {formatRupiah(activeCalc.first_month_total_estimate)}
              </p>
            </div>
          )}
        </div>

        {/* Proporsi Biaya Bar */}
        {monthlyTotal > 0 && (
          <div className="space-y-2">
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#4B0B0E]">
              {rentPart > 0 && <div style={{ width: `${pct(rentPart)}%` }} className="bg-[#E8C589]" />}
              {utilPart > 0 && <div style={{ width: `${pct(utilPart)}%` }} className="bg-[#D97706]" />}
              {transportPart > 0 && <div style={{ width: `${pct(transportPart)}%` }} className="bg-[#38BDF8]" />}
              {foodPart > 0 && <div style={{ width: `${pct(foodPart)}%` }} className="bg-[#A7F3D0]" />}
            </div>
          </div>
        )}

        {transportMode === 'TRANS_METRO' && nearestTmpStop && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8C589]/30 bg-[#4B0B0E]/60 px-3 py-2 text-[11px] text-[#FCFAF5]">
            <div className="flex items-center gap-2 min-w-0">
              <Bus className="h-3.5 w-3.5 shrink-0 text-[#E8C589]" />
              <span className="font-bold truncate">
                Halte terdekat: {nearestTmpStop.name}
                {nearestTmpStop.corridor_info ? ` (${nearestTmpStop.corridor_info})` : ''}
              </span>
            </div>
            <span className="shrink-0 font-extrabold text-[#E8C589] tabular-nums">
              {formatDistanceLabel(nearestTmpStop.distance_km)} · ~{nearestTmpStop.walking_minutes} mnt
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#E8E0D5]/80">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#E8C589]" />
                Sewa
              </span>
              <span className="tabular-nums font-bold">{pct(rentPart)}%</span>
            </div>
            <p className="mt-1 font-extrabold text-white tabular-nums">
              {rentPart > 0 ? formatRupiah(rentPart * horizonMonths) : 'Rp0'}
            </p>
          </div>
          <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#E8E0D5]/80">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                Utilitas
              </span>
              <span className="tabular-nums font-bold">{pct(utilPart)}%</span>
            </div>
            <p className="mt-1 font-extrabold text-white tabular-nums">
              {utilPart > 0 ? formatRupiah(utilPart * horizonMonths) : 'Rp0'}
            </p>
          </div>
          <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#E8E0D5]/80">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
                Ongkos
              </span>
              <span className="tabular-nums font-bold">{pct(transportPart)}%</span>
            </div>
            <p className="mt-1 font-extrabold text-white tabular-nums">
              {transportPart > 0 ? formatRupiah(transportPart * horizonMonths) : 'Rp0'}
            </p>
          </div>
          <div className="rounded-xl border border-[#4B0B0E] bg-[#3B080A] p-3">
            <div className="flex items-center justify-between text-[11px] text-[#E8E0D5]/80">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#A7F3D0]" />
                Harian
              </span>
              <span className="tabular-nums font-bold">{pct(foodPart)}%</span>
            </div>
            <p className="mt-1 font-extrabold text-white tabular-nums">
              {foodPart > 0 ? formatRupiah(foodPart * horizonMonths) : 'Rp0'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
