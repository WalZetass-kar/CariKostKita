'use client';

import React from 'react';
import { BarChart3, PieChart } from 'lucide-react';
import type { KostItem } from '@/lib/types';

export interface OwnerPerfSummary {
  total_kosts: number;
  total_rooms: number;
  available_rooms: number;
  occupied_rooms: number;
  favorite_count: number;
  pending_bookings: number;
  active_bookings: number;
  pending_invoices: number;
  total_verified_revenue: number;
}

export function OwnerAnalyticsCharts({
  perf,
  kosts,
}: {
  perf: OwnerPerfSummary | null;
  kosts: KostItem[];
}) {
  const totalRooms = Math.max(0, perf?.total_rooms ?? 0);
  const occupied = Math.max(0, perf?.occupied_rooms ?? 0);
  const available = Math.max(0, perf?.available_rooms ?? Math.max(0, totalRooms - occupied));
  const occPct = totalRooms > 0 ? Math.min(100, Math.round((occupied / totalRooms) * 100)) : 0;

  // SVG donut circle geometry (r = 52, circumference ~ 326.73)
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const occupiedArc = (occPct / 100) * circumference;

  const propertyBars = kosts.slice(0, 6).map((k) => {
    const tot = Math.max(1, Number(k.total_kamar || 1));
    const avail = Math.max(0, Number(k.kamar_tersedia ?? 0));
    const occ = Math.max(0, tot - avail);
    return {
      id: k.id,
      name: (k.name || k.nama_kost || 'Kost').slice(0, 18),
      total: tot,
      occupied: occ,
      available: avail,
      pct: Math.min(100, Math.round((occ / tot) * 100)),
    };
  });

  const maxBarRooms = Math.max(1, ...propertyBars.map((b) => b.total));

  const approvedCount = kosts.filter((k) => k.verification_status === 'APPROVED').length;
  const pendingCount = kosts.filter((k) => k.verification_status === 'PENDING').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Occupancy Ratio Donut Chart */}
      <div className="lg:col-span-5 rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[#261B19] flex items-center gap-2">
            <PieChart className="h-4 w-4 text-[#790F13]" />
            Grafik Okupansi Kamar
          </h2>
          <span className="text-[11px] font-bold text-[#6A5D5A] tabular-nums">
            {totalRooms} total unit
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative h-36 w-36 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#F2ECE2"
                strokeWidth="16"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#790F13"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={`${occupiedArc} ${circumference}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-2xl font-extrabold text-[#261B19] tabular-nums">{occPct}%</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#6A5D5A]">
                Terisi
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-xl bg-[#FDF2F2] px-3 py-2">
              <span className="inline-flex items-center gap-2 font-bold text-[#261B19]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#790F13]" />
                Kamar Terisi
              </span>
              <span className="font-extrabold text-[#790F13] tabular-nums">{occupied}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-[#FCFAF5] border border-[#E8E0D5] px-3 py-2">
              <span className="inline-flex items-center gap-2 font-bold text-[#5C4E4B]">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E8E0D5]" />
                Kamar Tersedia
              </span>
              <span className="font-extrabold text-[#261B19] tabular-nums">{available}</span>
            </div>
            <div className="flex items-center justify-between px-1 pt-1 text-[11px] text-[#5C4E4B]">
              <span>Status properti:</span>
              <span className="font-bold text-[#261B19] tabular-nums">
                {approvedCount} aktif · {pendingCount} review
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Per-Property Bar Comparison Chart */}
      <div className="lg:col-span-7 rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#261B19] flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#790F13]" />
            Grafik Kapasitas vs Terisi per Properti
          </h2>
          <div className="flex items-center gap-3 text-[11px] font-bold text-[#5C4E4B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#790F13]" />
              Terisi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#E8E0D5]" />
              Total
            </span>
          </div>
        </div>

        {propertyBars.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-[#E8E0D5] bg-[#FCFAF5] text-xs text-[#6A5D5A]">
            Belum ada properti kost untuk divisualisasikan pada grafik.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 pt-2 items-end h-48">
            {propertyBars.map((bar) => {
              const totalH = Math.max(18, Math.round((bar.total / maxBarRooms) * 124));
              const occH = Math.round((bar.occupied / Math.max(1, bar.total)) * totalH);
              return (
                <div key={bar.id} className="flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-[11px] font-extrabold text-[#261B19] tabular-nums">
                    {bar.occupied}/{bar.total}
                  </span>
                  <div
                    className="w-10 rounded-t-xl bg-[#EFE8DC] relative overflow-hidden flex items-end justify-center"
                    style={{ height: `${totalH}px` }}
                    title={`${bar.name}: ${bar.occupied} terisi dari ${bar.total} kamar (${bar.pct}%)`}
                  >
                    <div
                      className="w-full rounded-t-lg bg-[#790F13] transition-all duration-300"
                      style={{ height: `${occH}px` }}
                    />
                  </div>
                  <span className="w-full text-center text-[11px] font-semibold text-[#5C4E4B] truncate">
                    {bar.name}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
