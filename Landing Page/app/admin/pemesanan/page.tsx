'use client';

import React, { useEffect, useState } from 'react';
import { Wallet, CalendarCheck, Receipt } from 'lucide-react';
import type { BookingItem, InvoiceItem } from '@/lib/types';
import { formatDateId, formatRupiah } from '@/lib/slug';
import { bffFetch } from '@/lib/bff-client';
import { LoadingSpinner, StatCard, StatusBadge } from '@/components/ui/Primitives';

interface TxSummary {
  total_bookings: number;
  pending_bookings: number;
  lunas_bookings: number;
  total_invoices: number;
  pending_verification_invoices: number;
  total_verified_revenue: number;
}

export default function AdminPemesananPage() {
  const [summary, setSummary] = useState<TxSummary | null>(null);
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}&limit=60` : '?limit=60';
        const res = await bffFetch<{
          data: { summary: TxSummary; bookings: BookingItem[]; invoices: InvoiceItem[] };
        }>(`/api/bff/api/v1/admin/transactions/overview${qs}`);
        if (!active) return;
        setSummary(res?.data?.summary || null);
        setBookings(Array.isArray(res?.data?.bookings) ? res.data.bookings : []);
        setInvoices(Array.isArray(res?.data?.invoices) ? res.data.invoices : []);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Pengawasan Pemesanan &amp; Tagihan</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Monitor seluruh transaksi booking kamar dan verifikasi invoice di platform.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#D8CEBF] bg-white px-4 py-2 text-sm font-semibold"
        >
          <option value="">Semua Status Booking</option>
          <option value="MENUNGGU_KONFIRMASI">MENUNGGU_KONFIRMASI</option>
          <option value="MENUNGGU_PEMBAYARAN">MENUNGGU_PEMBAYARAN</option>
          <option value="MENUNGGU_VERIFIKASI">MENUNGGU_VERIFIKASI</option>
          <option value="LUNAS">LUNAS</option>
          <option value="DITOLAK">DITOLAK</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat data transaksi platform..." />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard label="Total Booking" value={summary?.total_bookings ?? bookings.length} icon={<CalendarCheck className="h-5 w-5" />} />
            <StatCard label="Menunggu Verifikasi" value={summary?.pending_verification_invoices ?? 0} icon={<Receipt className="h-5 w-5" />} tone="warning" />
            <StatCard label="Total Nilai Lunas" value={formatRupiah(summary?.total_verified_revenue ?? 0)} icon={<Wallet className="h-5 w-5" />} tone="success" />
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8E0D5]">
              <h2 className="text-base font-extrabold">Daftar Booking Terbaru ({bookings.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
                  <tr>
                    <th className="px-5 py-3">Properti</th>
                    <th className="px-5 py-3">Pemesan</th>
                    <th className="px-5 py-3">Tgl Masuk</th>
                    <th className="px-5 py-3">Total</th>
                    <th className="px-5 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E0D5]">
                  {bookings.map((b) => (
                    <tr key={b.id}>
                      <td className="px-5 py-3.5 font-bold">{b.nama_kost || `Kost #${b.kost_id}`}</td>
                      <td className="px-5 py-3.5 text-xs">{b.nama_pencari || `User #${b.pencari_id}`}</td>
                      <td className="px-5 py-3.5 text-xs">{formatDateId(b.check_in_date)} ({b.duration_months} bln)</td>
                      <td className="px-5 py-3.5 font-extrabold text-[#790F13] tabular-nums">{formatRupiah(b.total_amount)}</td>
                      <td className="px-5 py-3.5"><StatusBadge status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E8E0D5]">
              <h2 className="text-base font-extrabold">Invoice Terbaru ({invoices.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
                  <tr>
                    <th className="px-5 py-3">No. Invoice</th>
                    <th className="px-5 py-3">Properti</th>
                    <th className="px-5 py-3">Nominal</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Bukti</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E0D5]">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-5 py-3.5 font-extrabold text-xs">{inv.invoice_number}</td>
                      <td className="px-5 py-3.5 text-xs">{inv.nama_kost || `Kost #${inv.kost_id}`}</td>
                      <td className="px-5 py-3.5 font-bold text-[#790F13] tabular-nums">{formatRupiah(inv.amount)}</td>
                      <td className="px-5 py-3.5"><StatusBadge status={inv.status} /></td>
                      <td className="px-5 py-3.5 text-xs">
                        {inv.payment_proof_url ? (
                          <a href={inv.payment_proof_url} target="_blank" rel="noopener noreferrer" className="text-[#790F13] font-bold underline">
                            Lihat Bukti
                          </a>
                        ) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
