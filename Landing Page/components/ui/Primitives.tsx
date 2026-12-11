'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { LottieIllustration, type LottiePresetName } from '@/components/ui/LottieIllustration';

export function StatusBadge({ status }: { status?: string | null }) {
  const val = String(status || 'NONE').toUpperCase();
  const styles: Record<string, string> = {
    APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    TERSEDIA: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    LUNAS: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    SELESAI: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    DIKONFIRMASI: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    DISETUJUI: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    AKTIF: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
    MENUNGGU: 'bg-amber-50 text-amber-800 border-amber-200',
    MENUNGGU_KONFIRMASI: 'bg-amber-50 text-amber-800 border-amber-200',
    MENUNGGU_PEMBAYARAN: 'bg-amber-50 text-amber-800 border-amber-200',
    MENUNGGU_VERIFIKASI: 'bg-amber-50 text-amber-800 border-amber-200',
    MENUNGGU_TTD_PENGHUNI: 'bg-amber-50 text-amber-800 border-amber-200',
    MENUNGGU_KEPUTUSAN_PEMILIK: 'bg-amber-50 text-amber-800 border-amber-200',
    PERLU_PERPANJANGAN: 'bg-orange-50 text-orange-800 border-orange-200',
    BELUM_BAYAR: 'bg-amber-50 text-amber-800 border-amber-200',
    BARU: 'bg-amber-50 text-amber-800 border-amber-200',
    DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
    BERAKHIR: 'bg-slate-100 text-slate-600 border-slate-200',
    LEWAT: 'bg-red-50 text-red-800 border-red-200',
    'H-7': 'bg-amber-50 text-amber-800 border-amber-200',
    'H-3': 'bg-orange-50 text-orange-800 border-orange-200',
    REVISION_REQUIRED: 'bg-orange-50 text-orange-800 border-orange-200',
    DITINJAU: 'bg-sky-50 text-sky-800 border-sky-200',
    BOOKING: 'bg-sky-50 text-sky-800 border-sky-200',
    PROSES: 'bg-sky-50 text-sky-800 border-sky-200',
    PENUH: 'bg-[#FDF2F2] text-[#790F13] border-[#F0CECE]',
    TERISI: 'bg-slate-100 text-slate-700 border-slate-200',
    REJECTED: 'bg-red-50 text-red-800 border-red-200',
    DITOLAK: 'bg-red-50 text-red-800 border-red-200',
    DIBATALKAN: 'bg-slate-100 text-slate-600 border-slate-200',
    TIDAK_AKTIF: 'bg-slate-100 text-slate-600 border-slate-200',
    MAINTENANCE: 'bg-orange-50 text-orange-800 border-orange-200',
    PUTRA: 'bg-sky-50 text-sky-800 border-sky-200',
    PUTRI: 'bg-rose-50 text-rose-800 border-rose-200',
    CAMPUR: 'bg-amber-50 text-amber-800 border-amber-200',
  };

  const labelMap: Record<string, string> = {
    APPROVED: 'Disetujui',
    PENDING: 'Menunggu Review',
    REVISION_REQUIRED: 'Perlu Revisi',
    REJECTED: 'Ditolak',
    TERSEDIA: 'Tersedia',
    PENUH: 'Penuh',
    TIDAK_AKTIF: 'Nonaktif',
    MENUNGGU_KONFIRMASI: 'Menunggu Konfirmasi',
    MENUNGGU_PEMBAYARAN: 'Menunggu Pembayaran',
    MENUNGGU_VERIFIKASI: 'Verifikasi Bukti',
    MENUNGGU_TTD_PENGHUNI: 'Menunggu TTD Penghuni',
    MENUNGGU_KEPUTUSAN_PEMILIK: 'Menunggu Pemilik',
    PERLU_PERPANJANGAN: 'Perlu Perpanjangan',
    AKTIF: 'Kontrak Aktif',
    DRAFT: 'Draf Kontrak',
    BERAKHIR: 'Berakhir',
    BELUM_BAYAR: 'Belum Bayar',
  };

  const cls = styles[val] || 'bg-[#F6F2EA] text-[#5C4E4B] border-[#E8E0D5]';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${cls}`}>
      {labelMap[val] || val.replace(/_/g, ' ')}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'brand' | 'warning' | 'success';
}) {
  const iconBox =
    tone === 'brand'
      ? 'bg-[#FDF2F2] text-[#790F13]'
      : tone === 'warning'
        ? 'bg-amber-50 text-amber-700'
        : tone === 'success'
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-[#F6F2EA] text-[#261B19]';

  return (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6A5D5A]">{label}</p>
          <p className="mt-2 text-xl sm:text-2xl font-extrabold text-[#261B19] tabular-nums leading-tight truncate">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-[#5C4E4B]">{hint}</p>}
        </div>
        {icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBox}`}>
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  lottie = 'search',
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  lottie?: LottiePresetName;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#D8CEBF] bg-white p-10 text-center">
      {icon ? (
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F6F2EA] text-[#790F13]">
          {icon}
        </div>
      ) : (
        <LottieIllustration name={lottie} size={92} className="mb-2" />
      )}
      <h3 className="text-base font-extrabold text-[#261B19]">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-[#5C4E4B]">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function CardSkeleton({
  count = 6,
  columnsClassName = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5',
}: {
  count?: number;
  columnsClassName?: string;
}) {
  return (
    <div className={columnsClassName}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden animate-pulse"
        >
          <div className="h-44 bg-[#EFE9DF]" />
          <div className="p-4 space-y-3">
            <div className="h-4 w-3/4 rounded bg-[#EFE9DF]" />
            <div className="h-3 w-1/2 rounded bg-[#F6F2EA]" />
            <div className="h-5 w-1/3 rounded bg-[#EFE9DF]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2.5 flex-1">
              <div className="h-3 w-24 rounded bg-[#EFE9DF]" />
              <div className="h-7 w-16 rounded bg-[#E8E0D5]" />
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#F6F2EA] shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 flex items-center justify-between gap-4"
        >
          <div className="space-y-2.5 flex-1 min-w-0">
            <div className="h-4 w-2/5 rounded bg-[#EFE9DF]" />
            <div className="h-3 w-3/4 rounded bg-[#F6F2EA]" />
          </div>
          <div className="h-8 w-20 rounded-xl bg-[#EFE9DF] shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function DashboardBodySkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <StatGridSkeleton count={4} />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 h-60 rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-4">
          <div className="h-4 w-40 rounded bg-[#EFE9DF]" />
          <div className="h-36 rounded-xl bg-[#F6F2EA]" />
        </div>
        <div className="lg:col-span-7 h-60 rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-4">
          <div className="h-4 w-48 rounded bg-[#EFE9DF]" />
          <div className="h-36 rounded-xl bg-[#F6F2EA]" />
        </div>
      </div>
    </div>
  );
}

export function ChatWorkspaceSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[330px_minmax(0,1fr)] xl:grid-cols-[370px_minmax(0,1fr)] h-full w-full flex-1 min-h-0 bg-white overflow-hidden animate-pulse">
      <div className="border-r border-[#E8E0D5] p-4 space-y-4">
        <div className="h-10 rounded-xl bg-[#F6F2EA]" />
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="flex items-center gap-3 py-2">
            <div className="h-10 w-10 rounded-full bg-[#EFE9DF] shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-32 rounded bg-[#EFE9DF]" />
              <div className="h-3 w-48 rounded bg-[#F6F2EA]" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden lg:flex flex-col justify-between p-6 bg-[#FCFAF5]">
        <div className="h-12 w-56 rounded-xl bg-white border border-[#E8E0D5]" />
        <div className="space-y-3 my-auto">
          <div className="h-12 w-72 rounded-2xl bg-white border border-[#E8E0D5]" />
          <div className="h-12 w-64 rounded-2xl bg-[#EFE9DF] ml-auto" />
          <div className="h-12 w-80 rounded-2xl bg-white border border-[#E8E0D5]" />
        </div>
        <div className="h-12 w-full rounded-xl bg-white border border-[#E8E0D5]" />
      </div>
    </div>
  );
}

export function LoadingSpinner({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm font-semibold text-[#5C4E4B]">
      <Loader2 className="h-5 w-5 animate-spin text-[#790F13]" />
      <span>{label}</span>
    </div>
  );
}
