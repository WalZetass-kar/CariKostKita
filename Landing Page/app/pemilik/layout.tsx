import React from 'react';
import Link from 'next/link';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { fetchServerBff, requireAuth } from '@/lib/auth-server';
import { isOwnerRole } from '@/lib/slug';
import { PortalShell } from '@/components/layout/PortalShell';
import { StatusBadge } from '@/components/ui/Primitives';

export const dynamic = 'force-dynamic';

export default async function PemilikLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth('/pemilik');

  if (!isOwnerRole(user.role)) {
    const verifRes = await fetchServerBff<{
      data?: { verification_status?: string; catatan_revisi?: string | null };
    }>('/api/v1/me/owner-verification');
    const verifStatus = verifRes?.data?.verification_status || user.verification_status || 'NONE';

    return (
      <PortalShell roleMode="user" initialUser={user}>
        <div className="mx-auto max-w-xl rounded-2xl border border-[#E8E0D5] bg-white p-8 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FDF2F2] text-[#790F13]">
            <ShieldCheck className="h-7 w-7" />
          </div>
          <div className="flex justify-center">
            <StatusBadge status={verifStatus} />
          </div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">
            Aktivasi Akun Pemilik Kost Diperlukan
          </h1>
          <p className="text-sm text-[#5C4E4B] leading-relaxed">
            {verifStatus === 'PENDING'
              ? 'Pengajuan kemitraan Pemilik Kost Anda sedang ditinjau oleh Admin. Anda akan mendapat notifikasi segera setelah akun diaktifkan.'
              : 'Untuk menambah properti kost, mengelola kamar, dan memverifikasi penyewa, ajukan verifikasi kepemilikan properti terlebih dahulu.'}
          </p>
          {verifRes?.data?.catatan_revisi && (
            <p className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs font-semibold text-orange-900">
              Catatan Admin: {verifRes.data.catatan_revisi}
            </p>
          )}
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <Link
              href="/app/profil?upgrade=owner"
              className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
            >
              Lengkapi Pengajuan Pemilik
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/app"
              className="rounded-xl border border-[#D8CEBF] px-5 py-2.5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA]"
            >
              Kembali ke Pencari Kost
            </Link>
          </div>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell roleMode="owner" initialUser={user}>
      {children}
    </PortalShell>
  );
}
