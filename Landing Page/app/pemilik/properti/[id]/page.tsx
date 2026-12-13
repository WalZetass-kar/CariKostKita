'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, BedDouble } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { bffFetch } from '@/lib/bff-client';
import { OwnerPropertyForm } from '@/components/owner/OwnerPropertyForm';
import { OwnerFeeComponentsPanel } from '@/components/owner/OwnerFeeComponentsPanel';
import { ListRowSkeleton, StatusBadge } from '@/components/ui/Primitives';

export default function PemilikEditPropertiPage() {
  const params = useParams<{ id: string }>();
  const [kost, setKost] = useState<KostItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    async function load() {
      try {
        const res = await bffFetch<{ data: KostItem }>(`/api/bff/api/v1/me/owner-kosts/${params.id}`);
        if (active) setKost(res?.data || null);
      } catch {
        if (active) setError('Properti tidak ditemukan atau Anda tidak memiliki akses.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [params?.id]);

  if (loading) return <ListRowSkeleton rows={5} />;
  if (error || !kost) {
    return (
      <div className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-700 space-y-3">
        <p className="font-bold">{error || 'Properti tidak ditemukan.'}</p>
        <Link href="/pemilik/properti" className="inline-block font-extrabold text-[#790F13] underline">
          Kembali ke Properti Saya
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href="/pemilik/properti"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4E4B] hover:text-[#790F13] mb-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Properti Saya
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#261B19]">Edit: {kost.name}</h1>
            <StatusBadge status={kost.verification_status} />
          </div>
        </div>
        <Link
          href={`/pemilik/kamar?kost_id=${kost.id}`}
          className="inline-flex items-center gap-2 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-4 py-2 text-xs font-extrabold text-[#790F13]"
        >
          <BedDouble className="h-4 w-4" />
          Kelola Kamar Properti Ini
        </Link>
      </div>
      <OwnerPropertyForm initialKost={kost} />
      <OwnerFeeComponentsPanel kostId={kost.id} />
    </div>
  );
}
