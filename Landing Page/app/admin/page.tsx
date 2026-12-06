'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  Building2,
  ClipboardCheck,
  Flag,
  Wallet,
  CalendarCheck,
  ArrowRight,
  Activity,
} from 'lucide-react';
import { formatDateId, formatRupiah } from '@/lib/slug';
import { StatCard, LoadingSpinner } from '@/components/ui/Primitives';

interface AdminOverviewData {
  users: { total: number; active: number; owner_verification_pending: number };
  kosts: { total: number; approved: number; pending: number };
  reports: { total: number; new: number };
}

interface FunnelItem {
  event: string;
  total: number;
}

interface AuditLogRow {
  id: number;
  action_type: string;
  description: string;
  actor_name?: string | null;
  created_at?: string;
}

export default function AdminDashboardPage() {
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [revenue, setRevenue] = useState(0);
  const [totalBookings, setTotalBookings] = useState(0);
  const [funnel, setFunnel] = useState<FunnelItem[]>([]);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [ovRes, txRes, fnRes, logRes] = await Promise.all([
          fetch('/api/bff/api/v1/admin/overview', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/admin/transactions/overview?limit=30', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/admin/analytics/funnel?days=30', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/admin/activity-logs?page=1&page_size=8', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;

        if (ovRes?.ok) {
          const oj = await ovRes.json();
          setOverview(oj?.data || null);
        }
        if (txRes?.ok) {
          const tj = await txRes.json();
          setRevenue(Number(tj?.data?.summary?.total_verified_revenue || 0));
          setTotalBookings(Number(tj?.data?.summary?.total_bookings || 0));
        }
        if (fnRes?.ok) {
          const fj = await fnRes.json();
          setFunnel(Array.isArray(fj?.data) ? fj.data : []);
        }
        if (logRes?.ok) {
          const lj = await logRes.json();
          setLogs(Array.isArray(lj?.data) ? lj.data : []);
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

  if (loading) return <LoadingSpinner label="Memuat panel kendali admin..." />;

  const pendingKosts = overview?.kosts?.pending ?? 0;
  const pendingOwners = overview?.users?.owner_verification_pending ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
            Pusat Kendali Administrasi
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">
            Admin Overview CariKostKita
          </h1>
        </div>
        <Link
          href="/admin/verifikasi"
          className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
        >
          <ClipboardCheck className="h-4 w-4" />
          Antrean Verifikasi ({pendingKosts + pendingOwners})
        </Link>
      </div>

      {(pendingKosts > 0 || pendingOwners > 0) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-amber-950">
              Ada {pendingKosts} properti kost dan {pendingOwners} pengajuan pemilik menunggu tinjauan
            </p>
            <p className="text-xs text-amber-900">
              Properti yang baru ditambahkan pemilik menunggu verifikasi sebelum tampil ke publik.
            </p>
          </div>
          <Link
            href="/admin/verifikasi"
            className="inline-flex items-center gap-1 rounded-xl bg-amber-900 px-4 py-2 text-xs font-extrabold text-white shrink-0"
          >
            Tinjau Sekarang
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Pengguna"
          value={overview?.users?.total ?? 0}
          hint={`${overview?.users?.active ?? 0} aktif · ${pendingOwners} verifikasi pemilik`}
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Properti Kost"
          value={overview?.kosts?.total ?? 0}
          hint={`${overview?.kosts?.approved ?? 0} tayang · ${pendingKosts} pending`}
          icon={<Building2 className="h-5 w-5" />}
          tone="brand"
        />
        <StatCard
          label="Laporan Baru"
          value={overview?.reports?.new ?? 0}
          hint={`Total ${overview?.reports?.total ?? 0} laporan`}
          icon={<Flag className="h-5 w-5" />}
          tone={(overview?.reports?.new ?? 0) > 0 ? 'warning' : 'default'}
        />
        <StatCard
          label="Transaksi Lunas"
          value={formatRupiah(revenue)}
          hint={`${totalBookings} booking tercatat`}
          icon={<Wallet className="h-5 w-5" />}
          tone="success"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Product Funnel */}
        <section className="lg:col-span-5 rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#790F13]" />
              Corong Aktivitas (30 Hari)
            </h2>
            <Link href="/admin/laporan" className="text-xs font-bold text-[#790F13] hover:underline">
              Detail
            </Link>
          </div>
          {funnel.length === 0 ? (
            <p className="text-xs text-[#6A5D5A]">Belum ada data telemetry event.</p>
          ) : (
            <div className="space-y-3">
              {funnel.map((f) => {
                const maxVal = Math.max(1, ...funnel.map((x) => x.total));
                const pct = Math.round((f.total / maxVal) * 100);
                return (
                  <div key={f.event} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-[#261B19]">{f.event}</span>
                      <span className="text-[#790F13] tabular-nums">{f.total}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#F6F2EA] overflow-hidden">
                      <div className="h-full rounded-full bg-[#790F13]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Audit Logs */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#790F13]" />
              Audit Log Aktivitas Terbaru
            </h2>
            <Link href="/admin/system" className="text-xs font-bold text-[#790F13] hover:underline">
              Semua Log
            </Link>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-[#6A5D5A]">Belum ada aktivitas terekam.</p>
          ) : (
            <div className="divide-y divide-[#E8E0D5]">
              {logs.map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold text-[#790F13]">{log.action_type}</p>
                    <p className="text-xs text-[#261B19]">{log.description}</p>
                  </div>
                  <span className="text-[11px] text-[#6A5D5A] shrink-0">
                    {formatDateId(log.created_at, true)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
