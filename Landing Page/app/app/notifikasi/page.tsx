'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationItem } from '@/lib/types';
import { formatDateId } from '@/lib/slug';
import { bffFetch } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, ListRowSkeleton } from '@/components/ui/Primitives';

export default function AppNotifikasiPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filterUnread, setFilterUnread] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filterUnread ? '?is_read=false&page_size=50' : '?page_size=50';
      const res = await bffFetch<{ data: NotificationItem[] }>(`/api/bff/api/v1/notifications${qs}`);
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filterUnread]);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: number) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    await bffFetch(`/api/bff/api/v1/notifications/${id}/read`, { method: 'PATCH' }).catch(() => null);
  };

  const markAll = async () => {
    await bffFetch('/api/bff/api/v1/notifications/read-all', { method: 'PATCH' }).catch(() => null);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    toast({ title: 'Semua notifikasi ditandai sudah dibaca', kind: 'success' });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Notifikasi</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Pembaruan status booking, verifikasi properti, dan pengumuman resmi platform.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterUnread((v) => !v)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
              filterUnread
                ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                : 'border-[#D8CEBF] bg-white text-[#5C4E4B]'
            }`}
          >
            {filterUnread ? 'Semua Notifikasi' : 'Belum Dibaca Saja'}
          </button>
          <button
            type="button"
            onClick={markAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#790F13] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
          >
            <CheckCheck className="h-4 w-4" />
            Tandai Semua Dibaca
          </button>
        </div>
      </div>

      {loading ? (
        <ListRowSkeleton rows={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="Tidak Ada Notifikasi"
          description={filterUnread ? 'Semua notifikasi sudah Anda baca.' : 'Belum ada notifikasi masuk.'}
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              onClick={() => !item.is_read && markRead(item.id)}
              className={`rounded-2xl border p-4 transition cursor-pointer ${
                item.is_read
                  ? 'border-[#E8E0D5] bg-white'
                  : 'border-[#F0CECE] bg-[#FDF2F2]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!item.is_read && <span className="h-2 w-2 rounded-full bg-[#790F13]" />}
                    <h2 className="text-sm font-extrabold text-[#261B19]">{item.title}</h2>
                  </div>
                  <p className="text-sm text-[#5C4E4B] leading-relaxed">{item.message}</p>
                </div>
                <span className="text-[11px] font-semibold text-[#6A5D5A] shrink-0">
                  {formatDateId(item.created_at, true)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
