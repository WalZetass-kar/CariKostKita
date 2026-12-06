'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  PlusCircle,
  BedDouble,
  Heart,
  CalendarCheck,
  MessageSquare,
  Wallet,
  ArrowRight,
} from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { formatRupiah } from '@/lib/slug';
import { useAuth } from '@/components/providers/AppProviders';
import { PortalWelcomeBanner } from '@/components/layout/PortalWelcomeBanner';
import { StatCard, StatusBadge, DashboardBodySkeleton } from '@/components/ui/Primitives';
import { OwnerAnalyticsCharts } from '@/components/owner/OwnerAnalyticsCharts';

interface OwnerPerf {
  total_kosts: number;
  total_rooms: number;
  available_rooms: number;
  occupied_rooms: number;
  favorite_count: number;
  pending_bookings: number;
  active_bookings: number;
  pending_invoices: number;
  total_verified_revenue: number;
}

export default function PemilikOverviewPage() {
  const { user } = useAuth();
  const [perf, setPerf] = useState<OwnerPerf | null>(null);
  const [kosts, setKosts] = useState<KostItem[]>([]);
  const [chatsCount, setChatsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [perfRes, kostRes, chatRes] = await Promise.all([
          fetch('/api/bff/api/v1/me/owner-stats/performance', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/me/owner-kosts?page_size=20', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/chats?page_size=20', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;
        if (perfRes?.ok) {
          const pj = await perfRes.json();
          setPerf(pj?.data || null);
        }
        if (kostRes?.ok) {
          const kj = await kostRes.json();
          setKosts(Array.isArray(kj?.data) ? kj.data : []);
        }
        if (chatRes?.ok) {
          const cj = await chatRes.json();
          setChatsCount(Array.isArray(cj?.data) ? cj.data.length : 0);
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

  const pendingVerif = kosts.filter((k) => k.verification_status === 'PENDING').length;

  return (
    <div className="space-y-8">
      <PortalWelcomeBanner
        eyebrow="Dashboard Pemilik Kost"
        title={`Selamat datang, ${user?.nama || 'Pemilik Kost'}!`}
        subtitle="Pantau okupansi kamar, ulasan penyewa, serta pengajuan sewa dan survei properti Anda."
        variant="owner"
        rightAction={
          <Link
            href="/pemilik/properti/tambah"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-white px-4 sm:px-5 text-xs sm:text-sm font-extrabold text-[#790F13] shadow-sm hover:bg-[#FCFAF5] transition whitespace-nowrap"
          >
            <PlusCircle className="h-4 w-4" />
            Tambah Properti Baru
          </Link>
        }
      />

      {loading ? (
        <DashboardBodySkeleton />
      ) : (
        <>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Properti"
          value={perf?.total_kosts ?? kosts.length}
          hint={pendingVerif > 0 ? `${pendingVerif} menunggu verifikasi admin` : 'Semua terdata'}
          icon={<Building2 className="h-5 w-5" />}
          tone="brand"
        />
        <StatCard
          label="Kamar Tersedia"
          value={`${perf?.available_rooms ?? 0} / ${perf?.total_rooms ?? 0}`}
          hint={`${perf?.occupied_rooms ?? 0} kamar terisi`}
          icon={<BedDouble className="h-5 w-5" />}
        />
        <StatCard
          label="Booking & Tagihan"
          value={(perf?.pending_bookings ?? 0) + (perf?.pending_invoices ?? 0)}
          hint={`${perf?.active_bookings ?? 0} penyewa lunas aktif`}
          icon={<CalendarCheck className="h-5 w-5" />}
          tone={(perf?.pending_bookings ?? 0) > 0 ? 'warning' : 'default'}
        />
        <StatCard
          label="Pendapatan Terverifikasi"
          value={formatRupiah(perf?.total_verified_revenue ?? 0)}
          hint={`${perf?.favorite_count ?? 0} total favorit pencari`}
          icon={<Wallet className="h-5 w-5" />}
          tone="success"
        />
      </div>

      {/* Owner Analytics Charts */}
      <OwnerAnalyticsCharts perf={perf} kosts={kosts} />

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          href="/pemilik/kamar"
          className="rounded-2xl border border-[#E8E0D5] bg-white p-5 hover:border-[#790F13] transition flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
              <BedDouble className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold">Kelola Unit Kamar</p>
              <p className="text-xs text-[#5C4E4B]">Update harga &amp; status kamar</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#6A5D5A]" />
        </Link>

        <Link
          href="/pemilik/pemesanan"
          className="rounded-2xl border border-[#E8E0D5] bg-white p-5 hover:border-[#790F13] transition flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FCF6EC] text-[#C58B39]">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold">Konfirmasi Booking &amp; Bukti</p>
              <p className="text-xs text-[#5C4E4B]">{perf?.pending_bookings ?? 0} booking menunggu</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#6A5D5A]" />
        </Link>

        <Link
          href="/pemilik/pesan"
          className="rounded-2xl border border-[#E8E0D5] bg-white p-5 hover:border-[#790F13] transition flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F6F2EA] text-[#261B19]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold">Inbox Calon Penyewa</p>
              <p className="text-xs text-[#5C4E4B]">{chatsCount} percakapan aktif</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-[#6A5D5A]" />
        </Link>
      </div>

      {/* Properties Table */}
      <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E8E0D5]">
          <h2 className="text-base font-extrabold">Daftar Properti Kost Anda</h2>
          <Link href="/pemilik/properti" className="text-xs font-extrabold text-[#790F13] hover:underline">
            Kelola Semua
          </Link>
        </div>

        {kosts.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5C4E4B]">
            Anda belum memiliki properti terdaftar. Klik &ldquo;Tambah Properti Baru&rdquo; untuk memulai.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
                <tr>
                  <th className="px-6 py-3">Nama Kost</th>
                  <th className="px-6 py-3">Harga Mulai</th>
                  <th className="px-6 py-3">Ketersediaan</th>
                  <th className="px-6 py-3">Verifikasi Admin</th>
                  <th className="px-6 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E0D5]">
                {kosts.slice(0, 8).map((k) => (
                  <tr key={k.id} className="hover:bg-[#FCFAF5]">
                    <td className="px-6 py-3.5">
                      <p className="font-extrabold text-[#261B19]">{k.name}</p>
                      <p className="text-xs text-[#6A5D5A]">{k.district || k.city || '-'}</p>
                    </td>
                    <td className="px-6 py-3.5 font-bold text-[#790F13] tabular-nums">
                      {formatRupiah(k.price_min || k.harga)}
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={k.status} />
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={k.verification_status} />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        href={`/pemilik/properti/${k.id}`}
                        className="text-xs font-extrabold text-[#790F13] hover:underline"
                      >
                        Edit Detail
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs text-[#6A5D5A]">
        <Heart className="h-3.5 w-3.5 text-[#790F13]" />
        <span>Properti yang berstatus PENDING langsung muncul di antrean verifikasi Admin.</span>
      </div>
        </>
      )}
    </div>
  );
}
