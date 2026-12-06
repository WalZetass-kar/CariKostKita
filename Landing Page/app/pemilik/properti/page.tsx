'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { PlusCircle, Edit, RefreshCw, Archive, Building2 } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { formatRupiah, normalizeMediaUrl, extractKostImages } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { CardSkeleton, EmptyState, StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal } from '@/components/ui/Modal';

export default function PemilikPropertiPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<KostItem[]>([]);
  const [filterVerif, setFilterVerif] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [archiveTarget, setArchiveTarget] = useState<KostItem | null>(null);
  const [archiving, setArchiving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filterVerif !== 'ALL' ? `?verification_status=${filterVerif}&page_size=100` : '?page_size=100';
      const res = await bffFetch<{ data: KostItem[] }>(`/api/bff/api/v1/me/owner-kosts${qs}`);
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filterVerif]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleStatus = async (kost: KostItem) => {
    const nextStatus = kost.status === 'TERSEDIA' ? 'PENUH' : 'TERSEDIA';
    try {
      await bffFetch(`/api/bff/api/v1/me/owner-kosts/${kost.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setItems((prev) => prev.map((k) => (k.id === kost.id ? { ...k, status: nextStatus } : k)));
      toast({ title: `Status diubah menjadi ${nextStatus}`, kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal ubah status', kind: 'error' });
    }
  };

  const handleResubmit = async (kostId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/me/owner-kosts/${kostId}/resubmit`, { method: 'POST' });
      toast({ title: 'Properti diajukan ulang untuk verifikasi admin', kind: 'success' });
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengajukan ulang', kind: 'error' });
    }
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await bffFetch(`/api/bff/api/v1/me/owner-kosts/${archiveTarget.id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((k) => k.id !== archiveTarget.id));
      toast({ title: 'Properti dinonaktifkan (diarsipkan)', kind: 'info' });
      setArchiveTarget(null);
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengarsipkan properti', kind: 'error' });
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Properti Kost Saya</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Tambah properti baru, perbarui ketersediaan kamar, atau ajukan ulang properti yang perlu revisi.
          </p>
        </div>
        <Link
          href="/pemilik/properti/tambah"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
        >
          <PlusCircle className="h-4 w-4" />
          Tambah Properti
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: 'ALL', label: 'Semua' },
          { key: 'APPROVED', label: 'Disetujui' },
          { key: 'PENDING', label: 'Menunggu Review' },
          { key: 'REVISION_REQUIRED', label: 'Perlu Revisi' },
          { key: 'REJECTED', label: 'Ditolak' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilterVerif(tab.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
              filterVerif === tab.key
                ? 'bg-[#790F13] text-white'
                : 'border border-[#E8E0D5] bg-white text-[#5C4E4B] hover:bg-[#F6F2EA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <CardSkeleton count={4} columnsClassName="grid grid-cols-1 md:grid-cols-2 gap-5" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="Belum Ada Properti pada Kategori Ini"
          description="Tambahkan properti kost baru agar dapat ditinjau oleh Admin dan ditemukan ribuan pencari kost."
          action={
            <Link
              href="/pemilik/properti/tambah"
              className="rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-bold text-white"
            >
              Tambah Properti Sekarang
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {items.map((kost) => {
            const thumb = normalizeMediaUrl(extractKostImages(kost)[0]);
            return (
              <div
                key={kost.id}
                className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden flex flex-col sm:flex-row"
              >
                <div className="sm:w-44 h-44 sm:h-auto bg-[#F6F2EA] shrink-0">
                  {thumb ? (
                    <img src={thumb} alt={kost.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-[#6A5D5A]">
                      <Building2 className="h-8 w-8 text-[#790F13]/40" />
                    </div>
                  )}
                </div>

                <div className="flex-1 p-4 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      <StatusBadge status={kost.verification_status} />
                      <StatusBadge status={kost.status} />
                    </div>
                    <h2 className="text-base font-extrabold text-[#261B19] line-clamp-1">{kost.name}</h2>
                    <p className="text-xs text-[#5C4E4B] line-clamp-1 mt-0.5">
                      {kost.address || [kost.district, kost.city].filter(Boolean).join(', ') || '-'}
                    </p>
                    <p className="mt-2 text-sm font-extrabold text-[#790F13] tabular-nums">
                      {formatRupiah(kost.price_min || kost.harga)} / bln · {kost.kamar_tersedia ?? 0}/{kost.total_kamar ?? 1} kamar
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E0D5]">
                    <Link
                      href={`/pemilik/properti/${kost.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FDF2F2] px-3 py-1.5 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
                    >
                      <Edit className="h-3.5 w-3.5" />
                      Edit
                    </Link>

                    {kost.status !== 'TIDAK_AKTIF' && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(kost)}
                        className="rounded-lg border border-[#D8CEBF] px-3 py-1.5 text-xs font-bold text-[#261B19] hover:bg-[#F6F2EA]"
                      >
                        Set {kost.status === 'TERSEDIA' ? 'Penuh' : 'Tersedia'}
                      </button>
                    )}

                    {['REJECTED', 'REVISION_REQUIRED'].includes(String(kost.verification_status || '').toUpperCase()) && (
                      <button
                        type="button"
                        onClick={() => handleResubmit(kost.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-900"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Ajukan Ulang
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setArchiveTarget(kost)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 ml-auto"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Arsipkan
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleArchive}
        loading={archiving}
        destructive
        title="Arsipkan Properti Kost?"
        message={`Properti "${archiveTarget?.name}" akan diubah statusnya menjadi TIDAK AKTIF sehingga tidak muncul di pencarian publik, namun riwayat booking dan percakapan tetap tersimpan.`}
        confirmLabel="Ya, Arsipkan"
      />
    </div>
  );
}
