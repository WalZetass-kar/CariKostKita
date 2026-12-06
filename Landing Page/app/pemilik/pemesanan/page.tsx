'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, CheckCircle2, XCircle, Receipt, Compass } from 'lucide-react';
import type { BookingItem, InvoiceItem, SurveyItem } from '@/lib/types';
import { formatDateId, formatRupiah } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, ListRowSkeleton, StatusBadge } from '@/components/ui/Primitives';

export default function PemilikPemesananPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'bookings' | 'invoices' | 'surveys'>('bookings');
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, iRes, sRes] = await Promise.all([
        fetch('/api/bff/api/v1/bookings?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/invoices?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/surveys?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      ]);
      if (bRes?.ok) {
        const bj = await bRes.json();
        setBookings(Array.isArray(bj?.data) ? bj.data : []);
      }
      if (iRes?.ok) {
        const ij = await iRes.json();
        setInvoices(Array.isArray(ij?.data) ? ij.data : []);
      }
      if (sRes?.ok) {
        const sj = await sRes.json();
        setSurveys(Array.isArray(sj?.data) ? sj.data : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const decideBooking = async (bookingId: number, decision: 'DISETUJUI' | 'DITOLAK') => {
    try {
      await bffFetch(`/api/bff/api/v1/bookings/${bookingId}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      toast({
        title: decision === 'DISETUJUI' ? 'Booking disetujui & tagihan dibuat' : 'Booking ditolak',
        kind: decision === 'DISETUJUI' ? 'success' : 'info',
      });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal memproses booking', kind: 'error' });
    }
  };

  const verifyInvoice = async (invoiceId: number, approved: boolean) => {
    try {
      await bffFetch(`/api/bff/api/v1/invoices/${invoiceId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ approved }),
      });
      toast({
        title: approved ? 'Pembayaran terverifikasi LUNAS' : 'Bukti pembayaran ditolak',
        kind: approved ? 'success' : 'info',
      });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal verifikasi bukti', kind: 'error' });
    }
  };

  const generateNextInvoice = async (bookingId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/bookings/${bookingId}/generate-next-invoice`, { method: 'POST' });
      toast({ title: 'Tagihan bulan berikutnya diterbitkan', kind: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menerbitkan tagihan', kind: 'error' });
    }
  };

  const updateSurvey = async (surveyId: number, status: 'DIKONFIRMASI' | 'DITOLAK' | 'SELESAI') => {
    try {
      await bffFetch(`/api/bff/api/v1/surveys/${surveyId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      toast({ title: `Status survei diubah ke ${status}`, kind: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal update survei', kind: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#261B19]">Pemesanan, Pembayaran &amp; Survei</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Proses pengajuan sewa kamar, verifikasi bukti transfer penyewa, serta konfirmasi jadwal survei lokasi.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E8E0D5] pb-3">
        {[
          { id: 'bookings', label: `Booking Masuk (${bookings.length})`, icon: CalendarCheck },
          { id: 'invoices', label: `Verifikasi Tagihan (${invoices.length})`, icon: Receipt },
          { id: 'surveys', label: `Permintaan Survei (${surveys.length})`, icon: Compass },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as 'bookings' | 'invoices' | 'surveys')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#790F13] text-white'
                  : 'border border-[#E8E0D5] bg-white text-[#5C4E4B]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <ListRowSkeleton rows={4} />
      ) : tab === 'bookings' ? (
        bookings.length === 0 ? (
          <EmptyState title="Belum Ada Booking Masuk" description="Pengajuan sewa dari calon penghuni akan tampil di sini." />
        ) : (
          <div className="space-y-4">
            {bookings.map((bk) => (
              <div key={bk.id} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-extrabold">{bk.nama_kost || `Kost #${bk.kost_id}`}</p>
                    <StatusBadge status={bk.status} />
                  </div>
                  <p className="text-xs font-semibold text-[#5C4E4B]">
                    Pemesan: <strong>{bk.nama_pencari || `User #${bk.pencari_id}`}</strong> {bk.telepon_pencari ? `(${bk.telepon_pencari})` : ''}
                  </p>
                  <p className="text-xs text-[#5C4E4B]">
                    Masuk: {formatDateId(bk.check_in_date)} · Durasi: {bk.duration_months} bln · Total: <strong className="text-[#790F13]">{formatRupiah(bk.total_amount)}</strong>
                  </p>
                  {bk.notes && <p className="text-xs italic text-[#6A5D5A]">&ldquo;{bk.notes}&rdquo;</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {bk.status === 'MENUNGGU_KONFIRMASI' && (
                    <>
                      <button
                        type="button"
                        onClick={() => decideBooking(bk.id, 'DISETUJUI')}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Setujui &amp; Buat Tagihan
                      </button>
                      <button
                        type="button"
                        onClick={() => decideBooking(bk.id, 'DITOLAK')}
                        className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-extrabold text-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Tolak
                      </button>
                    </>
                  )}
                  {bk.status === 'LUNAS' && (
                    <button
                      type="button"
                      onClick={() => generateNextInvoice(bk.id)}
                      className="rounded-xl border border-[#790F13] bg-[#FDF2F2] px-4 py-2 text-xs font-extrabold text-[#790F13]"
                    >
                      Terbitkan Tagihan Bulan Berikutnya
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState title="Belum Ada Tagihan" description="Tagihan sewa otomatis muncul setelah Anda menyetujui booking." />
        ) : (
          <div className="space-y-4">
            {invoices.map((inv) => (
              <div key={inv.id} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold">{inv.invoice_number}</span>
                    <StatusBadge status={inv.status} />
                  </div>
                  <p className="text-sm font-extrabold">{inv.nama_kost} — {inv.nama_pencari || `Penghuni #${inv.pencari_id}`}</p>
                  <p className="text-xs text-[#5C4E4B]">
                    Jumlah: <strong className="text-[#790F13]">{formatRupiah(inv.amount)}</strong> · Jatuh Tempo: {formatDateId(inv.due_date)}
                  </p>
                  {inv.payment_proof_url && (
                    <a
                      href={inv.payment_proof_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-xs font-bold text-[#790F13] underline"
                    >
                      Lihat Foto Bukti Transfer
                    </a>
                  )}
                </div>
                {inv.status === 'MENUNGGU_VERIFIKASI' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => verifyInvoice(inv.id, true)}
                      className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white"
                    >
                      Konfirmasi Lunas
                    </button>
                    <button
                      type="button"
                      onClick={() => verifyInvoice(inv.id, false)}
                      className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-extrabold text-red-700"
                    >
                      Tolak Bukti
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : surveys.length === 0 ? (
        <EmptyState title="Belum Ada Jadwal Survei" description="Permintaan kunjungan survei dari calon penghuni akan tampil di sini." />
      ) : (
        <div className="space-y-4">
          {surveys.map((sv) => (
            <div key={sv.id} className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-extrabold">{sv.nama_kost || `Kost #${sv.kost_id}`}</p>
                  <StatusBadge status={sv.status} />
                </div>
                <p className="text-xs text-[#5C4E4B] mt-1">Jadwal: {formatDateId(sv.jadwal, true)}</p>
                {sv.catatan && <p className="text-xs italic text-[#6A5D5A] mt-1">&ldquo;{sv.catatan}&rdquo;</p>}
              </div>
              <div className="flex gap-2">
                {sv.status === 'MENUNGGU' && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateSurvey(sv.id, 'DIKONFIRMASI')}
                      className="rounded-xl bg-[#790F13] px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      Konfirmasi
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSurvey(sv.id, 'DITOLAK')}
                      className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700"
                    >
                      Tolak
                    </button>
                  </>
                )}
                {sv.status === 'DIKONFIRMASI' && (
                  <button
                    type="button"
                    onClick={() => updateSurvey(sv.id, 'SELESAI')}
                    className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white"
                  >
                    Tandai Survei Selesai
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
