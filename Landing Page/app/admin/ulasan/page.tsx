'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import type { ReviewItem } from '@/lib/types';
import { formatDateId } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner } from '@/components/ui/Primitives';
import { ConfirmModal } from '@/components/ui/Modal';

export default function AdminUlasanPage() {
  const { toast } = useToast();
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [ratingFilter, setRatingFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<ReviewItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = ratingFilter ? `?rating=${ratingFilter}&page_size=60` : '?page_size=60';
      const res = await bffFetch<{ data: ReviewItem[] }>(`/api/bff/api/v1/admin/reviews${qs}`);
      setReviews(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, [ratingFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await bffFetch(`/api/bff/api/v1/admin/reviews/${deleteTarget.id}`, { method: 'DELETE' });
      toast({ title: 'Ulasan dihapus dari platform', kind: 'info' });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menghapus ulasan', kind: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Moderasi Ulasan Penghuni</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Pantau ulasan masuk dan hapus ulasan yang mengandung spam atau pelanggaran kebijakan.
          </p>
        </div>
        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value)}
          className="rounded-xl border border-[#D8CEBF] bg-white px-4 py-2 text-sm font-semibold"
        >
          <option value="">Semua Rating</option>
          {[5, 4, 3, 2, 1].map((r) => (
            <option key={r} value={r}>
              Rating {r} Bintang
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat ulasan..." />
      ) : reviews.length === 0 ? (
        <EmptyState icon={<Star className="h-6 w-6" />} title="Belum Ada Ulasan" description="Belum ada ulasan yang cocok dengan filter." />
      ) : (
        <div className="space-y-3">
          {reviews.map((rev) => (
            <div key={rev.id} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold">{rev.nama_user || `User #${rev.user_id || '-'}`}</span>
                  <span className="text-xs font-bold text-[#790F13]">· {rev.kost_name || `Kost #${rev.kost_id}`}</span>
                  <span className="text-xs text-[#6A5D5A]">{formatDateId(rev.created_at)}</span>
                </div>
                <div className="flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-3.5 w-3.5 ${i < rev.rating ? 'fill-[#C58B39] text-[#C58B39]' : 'text-[#E8E0D5]'}`}
                    />
                  ))}
                </div>
                <p className="text-sm text-[#5C4E4B]">{rev.komentar || '(Tanpa komentar teks)'}</p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(rev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700 shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        destructive
        title="Hapus Ulasan Ini?"
        message="Ulasan akan dihapus permanen dan tercatat di log audit moderasi."
        confirmLabel="Hapus Ulasan"
      />
    </div>
  );
}
