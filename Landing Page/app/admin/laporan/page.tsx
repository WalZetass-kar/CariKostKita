'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Flag, Download, AlertTriangle } from 'lucide-react';
import { formatDateId } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner, StatCard, StatusBadge } from '@/components/ui/Primitives';

interface ReportRow {
  id: number;
  kost_id: number;
  kost_name?: string | null;
  reporter_name?: string | null;
  reason: string;
  description: string;
  status: string;
  admin_action?: string | null;
  created_at?: string;
}

export default function AdminLaporanPage() {
  const { toast } = useToast();
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [crashCount, setCrashCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}&page_size=50` : '?page_size=50';
      const [repRes, crRes] = await Promise.all([
        fetch(`/api/bff/api/v1/admin/reports${qs}`, { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/admin/analytics/crashes?days=7', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      ]);
      if (repRes?.ok) {
        const rj = await repRes.json();
        setReports(Array.isArray(rj?.data) ? rj.data : []);
      }
      if (crRes?.ok) {
        const cj = await crRes.json();
        setCrashCount(Number(cj?.data?.count || 0));
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateReport = async (id: number, status: 'DITINJAU' | 'SELESAI' | 'DITOLAK') => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, admin_action: `Ditandai ${status} melalui Admin Web` }),
      });
      toast({ title: `Status laporan diubah ke ${status}`, kind: 'success' });
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal memperbarui laporan', kind: 'error' });
    }
  };

  const exportCsv = () => {
    if (reports.length === 0) return;
    const header = ['ID', 'Kost', 'Pelapor', 'Alasan', 'Status', 'Tanggal'];
    const lines = [
      header.join(','),
      ...reports.map((r) =>
        [
          r.id,
          `"${(r.kost_name || `Kost #${r.kost_id}`).replace(/"/g, '""')}"`,
          `"${(r.reporter_name || '').replace(/"/g, '""')}"`,
          `"${(r.reason || '').replace(/"/g, '""')}"`,
          r.status,
          r.created_at || '',
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `carikostkita-laporan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Laporan Pengguna &amp; Analitik</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Moderasi laporan listing bermasalah, pantau stabilitas APK, dan ekspor laporan CSV.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-[#D8CEBF] bg-white px-3.5 py-2 text-xs font-bold"
          >
            <option value="">Semua Status</option>
            <option value="BARU">BARU</option>
            <option value="DITINJAU">DITINJAU</option>
            <option value="SELESAI">SELESAI</option>
            <option value="DITOLAK">DITOLAK</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            disabled={reports.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-4 py-2 text-xs font-extrabold hover:bg-[#F6F2EA] disabled:opacity-40"
          >
            <Download className="h-4 w-4 text-[#790F13]" />
            Ekspor CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
        <StatCard label="Total Laporan Terfilter" value={reports.length} icon={<Flag className="h-5 w-5" />} tone="warning" />
        <StatCard label="Crash Android (7 Hari)" value={crashCount} icon={<AlertTriangle className="h-5 w-5" />} />
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat daftar laporan..." />
      ) : reports.length === 0 ? (
        <EmptyState icon={<Flag className="h-6 w-6" />} title="Tidak Ada Laporan" description="Tidak ada laporan yang cocok dengan filter." />
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div key={rep.id} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={rep.status} />
                  <span className="text-sm font-extrabold">{rep.kost_name || `Kost #${rep.kost_id}`}</span>
                  <span className="text-xs text-[#6A5D5A]">{formatDateId(rep.created_at, true)}</span>
                </div>
                <p className="text-xs font-bold text-[#790F13]">Alasan: {rep.reason}</p>
                <p className="text-xs text-[#5C4E4B]">{rep.description}</p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                {rep.status === 'BARU' && (
                  <button
                    type="button"
                    onClick={() => updateReport(rep.id, 'DITINJAU')}
                    className="rounded-xl border border-[#D8CEBF] px-3 py-1.5 text-xs font-bold"
                  >
                    Tandai Ditinjau
                  </button>
                )}
                {rep.status !== 'SELESAI' && (
                  <button
                    type="button"
                    onClick={() => updateReport(rep.id, 'SELESAI')}
                    className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-extrabold text-white"
                  >
                    Selesai
                  </button>
                )}
                {rep.status !== 'DITOLAK' && (
                  <button
                    type="button"
                    onClick={() => updateReport(rep.id, 'DITOLAK')}
                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700"
                  >
                    Tolak
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
