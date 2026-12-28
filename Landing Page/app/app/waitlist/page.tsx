'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BellRing, Building2, ExternalLink, Trash2 } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { buildKostSlug, formatRupiah, normalizeMediaUrl } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, StatusBadge } from '@/components/ui/Primitives';

interface WaitlistEntry {
  id: number;
  kost_id: number;
  status: 'ACTIVE' | 'NOTIFIED' | 'CANCELLED' | string;
  note?: string | null;
  notified_at?: string | null;
  created_at?: string | null;
  kost?: KostItem | null;
}

export default function AppWaitlistPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<WaitlistEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadWaitlists = useCallback(async () => {
    setLoading(true);
    try {
      const res = await bffFetch<{ data: WaitlistEntry[] }>('/api/bff/api/v1/waitlists/my');
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal memuat daftar waitlist',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadWaitlists();
  }, [loadWaitlists]);

  const handleCancel = async (kostId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/waitlists/${kostId}`, { method: 'DELETE' });
      toast({ kind: 'success', title: 'Dihapus dari daftar tunggu' });
      void loadWaitlists();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal membatalkan waitlist',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Waitlist Kamar Penuh</h1>
          <p className="text-sm text-[#5C4E4B]">
            Pantau kost penuh yang Anda tunggu. Anda akan mendapat notifikasi &amp; email saat kamar kembali tersedia.
          </p>
        </div>
        <Link
          href="/app/rekomendasi"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#790F13]/30 bg-[#FDF2F2] px-4 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
        >
          <BellRing className="h-4 w-4" />
          Cari Rekomendasi Lain
        </Link>
      </div>

      {loading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse"
          aria-label="Memuat daftar tunggu"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex gap-4 items-start"
            >
              <div className="h-20 w-20 shrink-0 rounded-xl bg-[#EFE9DF]" />
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-5 w-28 rounded-full bg-[#EFE9DF]" />
                  <div className="h-5 w-16 rounded-full bg-[#F6F2EA]" />
                </div>
                <div className="h-4 w-3/4 rounded bg-[#EFE9DF]" />
                <div className="h-3.5 w-1/3 rounded bg-[#F6F2EA]" />
                <div className="flex items-center gap-2 pt-1">
                  <div className="h-7 w-24 rounded-lg bg-[#EFE9DF]" />
                  <div className="h-7 w-20 rounded-lg bg-[#F6F2EA]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="Belum ada kost di daftar tunggu"
          description="Klik tombol 'Kabari Jika Tersedia' pada kost yang sedang penuh untuk masuk daftar tunggu."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((entry) => {
            const kost = entry.kost;
            const title = kost?.name || kost?.nama_kost || `Kost #${entry.kost_id}`;
            const cover = normalizeMediaUrl(kost?.thumbnail_url);
            const slug = kost ? buildKostSlug(kost) : String(entry.kost_id);
            const price = Number(kost?.harga || kost?.price_min || 0);
            const isNotified = entry.status === 'NOTIFIED';
            const isActive = entry.status === 'ACTIVE';

            return (
              <div
                key={entry.id}
                className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex gap-4 items-start"
              >
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#F6F2EA]">
                  {cover ? (
                    <img src={cover} alt={title} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#790F13]/40">
                      <Building2 className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                        isNotified
                          ? 'bg-emerald-100 text-emerald-800'
                          : isActive
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {isNotified ? 'Sudah Dikabari' : isActive ? 'Menunggu Kamar' : 'Dibatalkan'}
                    </span>
                    {kost?.status && <StatusBadge status={kost.status} />}
                  </div>

                  <Link
                    href={`/app/kost/${slug}`}
                    className="block text-sm font-extrabold text-[#261B19] hover:text-[#790F13] truncate"
                  >
                    {title}
                  </Link>

                  {price > 0 && (
                    <p className="text-xs font-bold text-[#790F13] tabular-nums">
                      {formatRupiah(price)}/bln
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <Link
                      href={`/app/kost/${slug}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#790F13] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Lihat Kost
                    </Link>
                    {isActive && (
                      <button
                        type="button"
                        onClick={() => void handleCancel(entry.kost_id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
