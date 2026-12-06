'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Send } from 'lucide-react';
import type { NotificationItem } from '@/lib/types';
import { formatDateId } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';

export default function AdminNotifikasiPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetScope, setTargetScope] = useState<'all' | 'owners' | 'users' | 'user'>('all');
  const [targetUserId, setTargetUserId] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await bffFetch<{ data: NotificationItem[] }>(
        '/api/bff/api/v1/admin/notifications?page=1&page_size=40'
      );
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await bffFetch<{ sent: number; message: string }>(
        '/api/bff/api/v1/admin/notifications/broadcast',
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            message: message.trim(),
            type: 'ANNOUNCEMENT',
            target_scope: targetScope,
            target_user_id: targetScope === 'user' ? Number(targetUserId) : null,
          }),
        }
      );
      toast({ title: res?.message || `Terkirim ke ${res?.sent ?? 0} akun`, kind: 'success' });
      setTitle('');
      setMessage('');
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengirim siaran', kind: 'error' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <h1 className="text-2xl font-extrabold text-[#261B19]">Pusat Notifikasi &amp; Siaran</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Kirim pengumuman sistem langsung ke kotak masuk Portal Web &amp; Aplikasi Android pengguna maupun pemilik.
        </p>
      </div>

      <form onSubmit={handleBroadcast} className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
        <h2 className="text-base font-extrabold flex items-center gap-2">
          <Send className="h-4 w-4 text-[#790F13]" />
          Kirim Broadcast Notifikasi
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Target Penerima</label>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value as 'all' | 'owners' | 'users' | 'user')}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm font-semibold"
            >
              <option value="all">Semua Pengguna Aktif</option>
              <option value="owners">Khusus Pemilik Kost</option>
              <option value="users">Khusus Pencari Kost</option>
              <option value="user">Satu ID Pengguna Spesifik</option>
            </select>
          </div>
          {targetScope === 'user' && (
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">User ID Penerima</label>
              <input
                type="number"
                required
                min={1}
                value={targetUserId}
                onChange={(e) => setTargetUserId(e.target.value)}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Judul Notifikasi *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Pembaruan Sistem CariKostKita v1.0"
            className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Isi Pesan *</label>
          <textarea
            rows={3}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tulis informasi penting untuk pengguna..."
            className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={sending}
          className="rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
        >
          {sending ? 'Mengirim...' : 'Kirim Notifikasi Sekarang'}
        </button>
      </form>

      <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8E0D5]">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#790F13]" />
            Riwayat Notifikasi Terkini ({items.length})
          </h2>
        </div>
        {loading ? (
          <LoadingSpinner label="Memuat riwayat notifikasi..." />
        ) : (
          <div className="divide-y divide-[#E8E0D5]">
            {items.map((n) => (
              <div key={n.id} className="px-6 py-3.5 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold">{n.title}</span>
                    <StatusBadge status={n.type} />
                  </div>
                  <p className="text-xs text-[#5C4E4B] mt-0.5">{n.message}</p>
                  <p className="text-[11px] text-[#6A5D5A] mt-1">Penerima User ID #{n.user_id}</p>
                </div>
                <span className="text-[11px] text-[#6A5D5A] shrink-0">{formatDateId(n.created_at, true)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
