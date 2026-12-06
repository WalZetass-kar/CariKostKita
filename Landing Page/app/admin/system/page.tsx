'use client';

import React, { useEffect, useState } from 'react';
import { ServerCog, Smartphone, Shield, Save } from 'lucide-react';
import { formatDateId } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { LoadingSpinner, StatCard, StatusBadge } from '@/components/ui/Primitives';

interface ActivityLogRow {
  id: number;
  user_id: number;
  actor_name?: string | null;
  action_type: string;
  description: string;
  target_type?: string | null;
  target_id?: string | null;
  created_at?: string;
}

export default function AdminSystemPage() {
  const { toast } = useToast();
  const [healthStatus, setHealthStatus] = useState<'ok' | 'degraded' | 'unknown'>('unknown');
  const [contractLabel, setContractLabel] = useState('-');
  const [logs, setLogs] = useState<ActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [apkUrl, setApkUrl] = useState('');
  const [versionName, setVersionName] = useState('');
  const [versionCode, setVersionCode] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [savingApk, setSavingApk] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const [hRes, cRes, sRes, lRes] = await Promise.all([
          fetch('/api/bff/ready', { cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/contract', { cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/admin/settings', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/admin/activity-logs?page=1&page_size=40', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        ]);

        setHealthStatus(hRes?.ok ? 'ok' : 'degraded');
        if (cRes?.ok) {
          const cj = await cRes.json();
          setContractLabel(cj?.data?.label ? `${cj.data.label} (${cj.data.api_version || ''})` : 'v1');
        }
        if (sRes?.ok) {
          const sj = await sRes.json();
          const d = sj?.data || {};
          setApkUrl(String(d.apk_url ?? d.apkUrl ?? ''));
          setVersionName(String(d.version_name ?? d.versionName ?? ''));
          setVersionCode(String(d.version_code ?? ''));
          setReleaseNotes(String(d.release_notes ?? d.releaseNotes ?? ''));
        }
        if (lRes?.ok) {
          const lj = await lRes.json();
          setLogs(Array.isArray(lj?.data) ? lj.data : []);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const handleSaveApk = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingApk(true);
    try {
      await bffFetch('/api/bff/api/v1/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          apk_url: apkUrl.trim(),
          version_name: versionName.trim(),
          version_code: versionCode ? Number(versionCode) : undefined,
          release_notes: releaseNotes.trim(),
        }),
      });
      toast({ title: 'Konfigurasi rilis APK Android diperbarui', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal memperbarui rilis APK', kind: 'error' });
    } finally {
      setSavingApk(false);
    }
  };

  if (loading) return <LoadingSpinner label="Memuat status sistem & audit log..." />;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-[#261B19]">Kesehatan Sistem, Rilis APK &amp; Audit Log</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Pantau konektivitas backend FastAPI, kelola tautan rilis aplikasi Android, dan periksa jejak audit admin.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl">
        <StatCard
          label="Status Backend & DB"
          value={healthStatus === 'ok' ? 'Ready (Connected)' : 'Terbatas'}
          icon={<ServerCog className="h-5 w-5" />}
          tone={healthStatus === 'ok' ? 'success' : 'warning'}
        />
        <StatCard
          label="Kontrak API Aktif"
          value={contractLabel}
          icon={<Shield className="h-5 w-5" />}
          tone="brand"
        />
      </div>

      <form onSubmit={handleSaveApk} className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4 max-w-3xl">
        <h2 className="text-base font-extrabold flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-[#790F13]" />
          Konfigurasi Rilis Android APK
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Version Name</label>
            <input
              type="text"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="1.0"
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Version Code</label>
            <input
              type="number"
              min={1}
              value={versionCode}
              onChange={(e) => setVersionCode(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">APK URL</label>
            <input
              type="text"
              value={apkUrl}
              onChange={(e) => setApkUrl(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Catatan Rilis (Release Notes)</label>
          <textarea
            rows={2}
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={savingApk}
          className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-xs font-extrabold text-white"
        >
          <Save className="h-4 w-4" />
          {savingApk ? 'Menyimpan...' : 'Perbarui Rilis APK'}
        </button>
      </form>

      <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8E0D5]">
          <h2 className="text-base font-extrabold">Audit Log Sistem ({logs.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
              <tr>
                <th className="px-5 py-3">Aksi</th>
                <th className="px-5 py-3">Deskripsi</th>
                <th className="px-5 py-3">Target</th>
                <th className="px-5 py-3">Waktu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E0D5]">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="px-5 py-3">
                    <StatusBadge status={log.action_type} />
                  </td>
                  <td className="px-5 py-3 text-xs text-[#261B19]">{log.description}</td>
                  <td className="px-5 py-3 text-xs text-[#6A5D5A]">
                    {log.target_type ? `${log.target_type} #${log.target_id || '-'}` : '-'}
                  </td>
                  <td className="px-5 py-3 text-xs text-[#5C4E4B] whitespace-nowrap">
                    {formatDateId(log.created_at, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
