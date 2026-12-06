'use client';

import React, { useEffect, useState } from 'react';
import { BarChart3, BedDouble, Heart, Wallet, Users, Wrench } from 'lucide-react';
import { formatRupiah } from '@/lib/slug';
import type { KostItem } from '@/lib/types';
import { StatCard, StatusBadge, DashboardBodySkeleton } from '@/components/ui/Primitives';
import { OwnerAnalyticsCharts } from '@/components/owner/OwnerAnalyticsCharts';

interface OwnerPerf {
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

export default function PemilikStatistikPage() {
  const [perf, setPerf] = useState<OwnerPerf | null>(null);
  const [kosts, setKosts] = useState<KostItem[]>([]);
  const [tenantsCount, setTenantsCount] = useState(0);
  const [ticketsCount, setTicketsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [pRes, kRes, tRes, mRes] = await Promise.all([
          fetch('/api/bff/api/v1/me/owner-stats/performance', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/me/owner-kosts?page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/owner/tenants', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/owner/maintenance-tickets', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;
        if (pRes?.ok) {
          const pj = await pRes.json();
          setPerf(pj?.data || null);
        }
        if (kRes?.ok) {
          const kj = await kRes.json();
          setKosts(Array.isArray(kj?.data) ? kj.data : []);
        }
        if (tRes?.ok) {
          const tj = await tRes.json();
          setTenantsCount(Array.isArray(tj?.data) ? tj.data.length : 0);
        }
        if (mRes?.ok) {
          const mj = await mRes.json();
          setTicketsCount(Array.isArray(mj?.data) ? mj.data.length : 0);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const totalRooms = perf?.total_rooms || 0;
  const occupiedRooms = perf?.occupied_rooms || 0;
  const occupancyPct = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[#261B19]">Statistik &amp; Okupansi Properti</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Metrik performa riil dari database produksi: okupansi kamar, minat favorit, penyewa aktif, &amp; pendapatan.
        </p>
      </div>

      {loading ? (
        <DashboardBodySkeleton />
      ) : (
        <>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Tingkat Okupansi"
          value={`${occupancyPct}%`}
          hint={`${occupiedRooms} dari ${totalRooms} kamar terisi`}
          icon={<BedDouble className="h-5 w-5" />}
          tone="brand"
        />
        <StatCard
          label="Total Favorit Pencari"
          value={perf?.favorite_count ?? 0}
          icon={<Heart className="h-5 w-5" />}
        />
        <StatCard
          label="Penghuni KMS"
          value={tenantsCount}
          hint={`${ticketsCount} tiket keluhan tercatat`}
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Total Pemasukan Lunas"
          value={formatRupiah(perf?.total_verified_revenue ?? 0)}
          icon={<Wallet className="h-5 w-5" />}
          tone="success"
        />
      </div>

      <OwnerAnalyticsCharts perf={perf} kosts={kosts} />

      <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-5">
        <h2 className="text-base font-extrabold flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-[#790F13]" />
          Okupansi per Properti
        </h2>
        {kosts.length === 0 ? (
          <p className="text-xs text-[#6A5D5A]">Belum ada data properti untuk ditampilkan.</p>
        ) : (
          <div className="space-y-4">
            {kosts.map((k) => {
              const tot = Number(k.total_kamar || 1);
              const avail = Number(k.kamar_tersedia ?? 0);
              const occ = Math.max(0, tot - avail);
              const pct = Math.min(100, Math.round((occ / Math.max(1, tot)) * 100));
              return (
                <div key={k.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-[#261B19]">{k.name}</span>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={k.verification_status} />
                      <span className="font-bold text-[#5C4E4B] tabular-nums">
                        {occ}/{tot} kamar terisi ({pct}%)
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F6F2EA]">
                    <div
                      className="h-full rounded-full bg-[#790F13] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex items-center gap-3 text-xs text-[#5C4E4B]">
        <Wrench className="h-4 w-4 text-[#790F13]" />
        <span>
          Ringkasan KMS saat ini mencatat <strong>{tenantsCount}</strong> data penghuni aktif dan{' '}
          <strong>{ticketsCount}</strong> tiket keluhan pemeliharaan.
        </span>
      </div>
        </>
      )}
    </div>
  );
}
