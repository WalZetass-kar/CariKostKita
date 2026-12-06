'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Heart, Scale, X } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { KostCard } from '@/components/kost/KostCard';
import { CompareKostModal } from '@/components/kost/CompareKostModal';
import { CardSkeleton, EmptyState } from '@/components/ui/Primitives';
import { useToast } from '@/components/providers/AppProviders';

interface FavoriteRow {
  id: number;
  kost_id: number;
  kost?: KostItem;
  nama_kost?: string;
  alamat?: string;
  harga?: number;
  thumbnail_url?: string | null;
  tipe_kost?: string;
  kamar_tersedia?: number;
  status?: string;
  verification_status?: string;
  top_facilities?: string[];
}

export default function AppFavoritPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<KostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch('/api/bff/api/v1/favorites', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (res.ok && active) {
          const json = await res.json();
          const rows = Array.isArray(json?.data) ? (json.data as FavoriteRow[]) : [];
          const mapped: KostItem[] = rows.map((row) =>
            row.kost
              ? row.kost
              : {
                  id: row.kost_id,
                  name: row.nama_kost || `Kost #${row.kost_id}`,
                  nama_kost: row.nama_kost,
                  address: row.alamat,
                  harga: row.harga,
                  price_min: row.harga,
                  thumbnail_url: row.thumbnail_url,
                  gender_type: row.tipe_kost,
                  kamar_tersedia: row.kamar_tersedia,
                  status: row.status,
                  verification_status: row.verification_status,
                  top_facilities: row.top_facilities,
                }
          );
          setItems(mapped);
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

  const selectedKosts = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds]
  );

  const toggleCompare = (kost: KostItem) => {
    setSelectedIds((prev) => {
      if (prev.includes(kost.id)) {
        return prev.filter((id) => id !== kost.id);
      }
      if (prev.length >= 3) {
        toast({ title: 'Maksimal 3 kost untuk dibandingkan sekaligus', kind: 'info' });
        return prev;
      }
      return [...prev, kost.id];
    });
  };

  const handleOpenCompare = () => {
    if (selectedKosts.length < 2) {
      toast({ title: 'Pilih 2 sampai 3 kost favorit terlebih dahulu', kind: 'info' });
      return;
    }
    setCompareOpen(true);
  };

  const canCompare = items.length >= 2;

  return (
    <div className="space-y-6 pb-20 lg:pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Kost Favorit Saya</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Daftar hunian yang Anda simpan tersinkron langsung dengan aplikasi Android CariKostKita.
          </p>
        </div>

        {canCompare && (
          <div className="flex items-center gap-2 shrink-0">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-bold text-[#5C4E4B] hover:border-[#790F13] hover:text-[#790F13] transition"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenCompare}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-extrabold transition shadow-sm ${
                selectedKosts.length >= 2
                  ? 'bg-[#790F13] text-white hover:bg-[#5F0C0F]'
                  : 'border border-[#790F13]/40 bg-[#FDF2F2] text-[#790F13] hover:bg-[#790F13] hover:text-white'
              }`}
            >
              <Scale className="h-4 w-4" />
              Bandingkan Kost {selectedIds.length > 0 ? `(${selectedIds.length}/3)` : ''}
            </button>
          </div>
        )}
      </div>

      {canCompare && (
        <div className="rounded-2xl border border-[#E8E0D5] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C4E4B]">
          <span>
            <strong className="text-[#790F13]">Tips Bandingkan:</strong> Pilih <strong>2–3 kost</strong>{' '}
            dari daftar favorit di bawah untuk membandingkan harga termurah, tipe hunian, ketersediaan kamar, dan fasilitasnya.
          </span>
          <span className="font-bold text-[#261B19] tabular-nums">
            Terpilih: {selectedIds.length} / 3
          </span>
        </div>
      )}

      {loading ? (
        <CardSkeleton count={3} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Heart className="h-6 w-6" />}
          title="Belum Ada Kost Favorit"
          description="Tekan ikon hati pada kartu atau halaman detail kost untuk menyimpannya di sini."
          action={
            <Link
              href="/app/cari"
              className="rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5F0C0F]"
            >
              Jelajahi Katalog Kost
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((kost) => (
            <KostCard
              key={kost.id}
              kost={kost}
              detailBasePath="/app/kost"
              initialFavorited
              compareSelectable={canCompare}
              compareSelected={selectedIds.includes(kost.id)}
              onToggleCompare={toggleCompare}
              onFavoriteChanged={(id, fav) => {
                if (!fav) {
                  setItems((prev) => prev.filter((item) => item.id !== id));
                  setSelectedIds((prev) => prev.filter((sid) => sid !== id));
                }
              }}
            />
          ))}
        </div>
      )}

      {selectedIds.length > 0 && (
        <div className="fixed bottom-16 lg:bottom-5 inset-x-4 lg:left-72 lg:right-8 z-30 mx-auto max-w-3xl rounded-2xl border border-[#790F13]/30 bg-[#290406] text-white px-4 py-3 shadow-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Scale className="h-4 w-4 text-[#E8C589] shrink-0" />
            <span className="text-xs font-extrabold truncate">
              {selectedKosts.map((k) => k.name || k.nama_kost).join(' vs ')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg border border-white/25 px-3 py-1.5 text-xs font-bold text-[#F8E5E5] hover:bg-white/10"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleOpenCompare}
              disabled={selectedKosts.length < 2}
              className="rounded-lg bg-gradient-to-b from-white to-[#FDF2DC] px-3.5 py-1.5 text-xs font-extrabold text-[#790F13] disabled:opacity-50"
            >
              Bandingkan ({selectedKosts.length}/3)
            </button>
          </div>
        </div>
      )}

      <CompareKostModal
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        selectedKosts={selectedKosts}
        detailBasePath="/app/kost"
      />
    </div>
  );
}
