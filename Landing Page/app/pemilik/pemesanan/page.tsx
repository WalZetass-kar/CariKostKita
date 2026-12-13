'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle, QrCode, FileText, Bell } from 'lucide-react';
import type { BookingItem, InvoiceItem, LeaseContractItem, SurveyItem, SurveySlotItem } from '@/lib/types';
import { formatDateId, formatRupiah } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, ListRowSkeleton, LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { InvoiceLineItemsModal } from '@/components/kost/InvoiceLineItemsDrawer';

type PemesananTab = 'bookings' | 'invoices' | 'surveys' | 'contracts';

function formatRupiahStrict(amount: number): string {
  return `Rp ${Math.max(0, Math.round(Number(amount || 0))).toLocaleString('id-ID')}`;
}

function formatLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function PemilikPemesananInner() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const resolvedTab: PemesananTab =
    tabParam === 'invoices'
      ? 'invoices'
      : tabParam === 'surveys'
        ? 'surveys'
        : tabParam === 'contracts'
          ? 'contracts'
          : 'bookings';

  const { toast } = useToast();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [contracts, setContracts] = useState<LeaseContractItem[]>([]);
  const [contractBookingId, setContractBookingId] = useState<number | ''>('');
  const [contractCustomTerms, setContractCustomTerms] = useState('');
  const [issuingContract, setIssuingContract] = useState(false);
  const [runningReminders, setRunningReminders] = useState(false);
  const [ownerKosts, setOwnerKosts] = useState<{ id: number; name?: string; nama_kost?: string }[]>([]);
  const [slots, setSlots] = useState<SurveySlotItem[]>([]);
  const [slotKostId, setSlotKostId] = useState<number | ''>('');
  const [slotStart, setSlotStart] = useState('');
  const [slotEnd, setSlotEnd] = useState('');
  const [checkInToken, setCheckInToken] = useState('');
  const [submittingSlot, setSubmittingSlot] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [lineItemsInvoice, setLineItemsInvoice] = useState<InvoiceItem | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSlotsForKost = useCallback(async (kostId: number | '') => {
    if (!kostId) {
      setSlots([]);
      return;
    }
    try {
      const res = await fetch(`/api/bff/api/v1/surveys/slots?kost_id=${kostId}&include_inactive=true`, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const json = res.ok ? await res.json() : null;
      setSlots(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setSlots([]);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, iRes, sRes, kRes, cRes] = await Promise.all([
        fetch('/api/bff/api/v1/bookings?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/invoices?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/surveys?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/me/owner-kosts?page_size=100', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/contracts?scope=owner&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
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
      if (kRes?.ok) {
        const kj = await kRes.json();
        const nextKosts = Array.isArray(kj?.data) ? kj.data : [];
        setOwnerKosts(nextKosts);
        const firstId = nextKosts[0]?.id ? Number(nextKosts[0].id) : '';
        setSlotKostId((prev) => prev || firstId);
      }
      if (cRes?.ok) {
        const cj = await cRes.json();
        setContracts(Array.isArray(cj?.data) ? cj.data : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadSlotsForKost(slotKostId);
  }, [slotKostId, loadSlotsForKost]);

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

  const createSlot = async (event: React.FormEvent) => {
    event.preventDefault();
    const numericKostId = Number(slotKostId);
    if (!slotKostId || !Number.isFinite(numericKostId) || numericKostId <= 0) {
      toast({ title: 'Pilih properti kost terlebih dahulu', kind: 'error' });
      return;
    }
    const startDate = new Date(slotStart);
    const endDate = new Date(slotEnd);
    if (!slotStart || !slotEnd || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      toast({ title: 'Lengkapi waktu mulai dan selesai slot', kind: 'error' });
      return;
    }
    if (startDate.getTime() <= Date.now()) {
      toast({ title: 'Waktu mulai slot harus lebih besar dari waktu sekarang', kind: 'error' });
      return;
    }
    if (endDate.getTime() <= startDate.getTime()) {
      toast({ title: 'Waktu selesai harus setelah waktu mulai', kind: 'error' });
      return;
    }

    setSubmittingSlot(true);
    try {
      await bffFetch('/api/bff/api/v1/surveys/slots', {
        method: 'POST',
        body: JSON.stringify({
          kost_id: numericKostId,
          starts_at: startDate.toISOString(),
          ends_at: endDate.toISOString(),
        }),
      });
      setSlotStart('');
      setSlotEnd('');
      toast({ title: 'Slot survei ditambahkan', kind: 'success' });
      await loadSlotsForKost(slotKostId);
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menambahkan slot', kind: 'error' });
    } finally {
      setSubmittingSlot(false);
    }
  };

  const setSlotActive = async (slot: SurveySlotItem, isActive: boolean) => {
    try {
      await bffFetch(`/api/bff/api/v1/surveys/slots/${slot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: isActive }),
      });
      await loadSlotsForKost(slotKostId);
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal memperbarui slot', kind: 'error' });
    }
  };

  const checkInSurvey = async (event: React.FormEvent) => {
    event.preventDefault();
    setCheckingIn(true);
    try {
      await bffFetch('/api/bff/api/v1/surveys/check-in', {
        method: 'POST',
        body: JSON.stringify({ qr_token: checkInToken.trim() }),
      });
      setCheckInToken('');
      toast({ title: 'Kedatangan survei berhasil dicatat', kind: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Tiket survei tidak valid', kind: 'error' });
    } finally {
      setCheckingIn(false);
    }
  };

  const issueContractDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!contractBookingId) {
      toast({ title: 'Pilih booking yang disetujui terlebih dahulu', kind: 'error' });
      return;
    }
    setIssuingContract(true);
    try {
      await bffFetch(`/api/bff/api/v1/contracts/from-booking/${contractBookingId}`, {
        method: 'POST',
        body: JSON.stringify({
          custom_terms: contractCustomTerms.trim() || null,
        }),
      });
      setContractCustomTerms('');
      setContractBookingId('');
      toast({ title: 'Draf kontrak digital diterbitkan', kind: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menerbitkan draf kontrak', kind: 'error' });
    } finally {
      setIssuingContract(false);
    }
  };

  const decideRenewal = async (renewalId: number, decision: 'DISETUJUI' | 'DITOLAK') => {
    try {
      await bffFetch(`/api/bff/api/v1/contracts/renewals/${renewalId}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({ decision }),
      });
      toast({
        title: decision === 'DISETUJUI' ? 'Pengajuan kontrak disetujui' : 'Pengajuan kontrak ditolak',
        kind: 'success',
      });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal memproses pengajuan kontrak', kind: 'error' });
    }
  };

  const runDueReminders = async () => {
    setRunningReminders(true);
    try {
      const res = await bffFetch<{ checked?: number; sent_h7?: number; sent_h3?: number }>(
        '/api/bff/api/v1/contracts/reminders/run',
        { method: 'POST', body: JSON.stringify({}) }
      );
      toast({
        title: `Pemeriksaan jatuh tempo selesai (${res.sent_h7 || 0} H-7, ${res.sent_h3 || 0} H-3)`,
        kind: 'success',
      });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menjalankan pengingat', kind: 'error' });
    } finally {
      setRunningReminders(false);
    }
  };

  const contractableBookings = bookings.filter(
    (bk) =>
      ['MENUNGGU_PEMBAYARAN', 'MENUNGGU_VERIFIKASI', 'LUNAS'].includes(bk.status) &&
      !contracts.some((ct) => ct.booking_id === bk.id && ct.status !== 'BERAKHIR')
  );

  const minSlotStart = formatLocalDateTimeInput(new Date(Date.now() + 60_000));
  const minSlotEnd = slotStart || minSlotStart;

  const sectionMeta =
    resolvedTab === 'invoices'
      ? {
          title: `Verifikasi Tagihan (${invoices.length})`,
          subtitle: 'Periksa bukti transfer penyewa dan konfirmasi pembayaran lunas.',
        }
      : resolvedTab === 'surveys'
        ? {
            title: `Permintaan & Slot Survei (${surveys.length})`,
            subtitle: 'Kelola slot jadwal survei tersedia, validasi check-in QR, serta konfirmasi kunjungan.',
          }
        : resolvedTab === 'contracts'
          ? {
              title: `Kontrak & Jatuh Tempo (${contracts.length})`,
              subtitle: 'Terbitkan draf kontrak digital, pantau tenggat sewa H-7/H-3, dan putuskan pengajuan perpanjangan.',
            }
          : {
              title: `Booking Masuk (${bookings.length})`,
              subtitle: 'Tinjau pengajuan sewa kamar dan setujui pembuatan tagihan penyewa.',
            };

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">{sectionMeta.title}</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">{sectionMeta.subtitle}</p>
      </div>

      {loading ? (
        <ListRowSkeleton rows={4} />
      ) : resolvedTab === 'bookings' ? (
        bookings.length === 0 ? (
          <EmptyState title="Belum Ada Booking Masuk" description="Pengajuan sewa dari calon penghuni akan tampil di sini." />
        ) : (
          <div className="space-y-4">
            {bookings.map((bk) => (
              <div
                key={bk.id}
                className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-extrabold break-words">{bk.nama_kost || `Kost #${bk.kost_id}`}</p>
                    <StatusBadge status={bk.status} />
                  </div>
                  <p className="text-xs font-semibold text-[#5C4E4B]">
                    Pemohon: {bk.nama_pencari || `User #${bk.pencari_id}`} · {bk.duration_months} bulan · Mulai{' '}
                    {formatDateId(bk.check_in_date)}
                  </p>
                  <p className="text-xs font-bold text-[#790F13]">
                    Total Awal: {formatRupiah(bk.total_amount)} (Sewa {formatRupiah(bk.monthly_price)})
                  </p>
                  {bk.notes && <p className="text-xs italic text-[#6A5D5A]">&ldquo;{bk.notes}&rdquo;</p>}
                </div>
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                  {bk.status === 'MENUNGGU_KONFIRMASI' && (
                    <>
                      <button
                        type="button"
                        onClick={() => decideBooking(bk.id, 'DISETUJUI')}
                        className="inline-flex min-h-[40px] flex-1 md:flex-initial items-center justify-center gap-1 rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Setujui &amp; Buat Tagihan
                      </button>
                      <button
                        type="button"
                        onClick={() => decideBooking(bk.id, 'DITOLAK')}
                        className="inline-flex min-h-[40px] flex-1 md:flex-initial items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-extrabold text-red-700"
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
                      className="min-h-[40px] w-full md:w-auto rounded-xl border border-[#790F13] bg-[#FDF2F2] px-4 py-2 text-xs font-extrabold text-[#790F13]"
                    >
                      Terbitkan Tagihan Bulan Berikutnya
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : resolvedTab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState title="Belum Ada Tagihan" description="Tagihan sewa otomatis muncul setelah Anda menyetujui booking." />
        ) : (
          <div className="space-y-4">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold">{inv.invoice_number}</span>
                    <StatusBadge status={inv.status} />
                  </div>
                  <p className="text-sm font-extrabold break-words">
                    {inv.nama_kost} — {inv.nama_pencari || `Penghuni #${inv.pencari_id}`}
                  </p>
                  <p className="text-xs text-[#5C4E4B]">
                    Jumlah: <strong className="text-[#790F13]">{formatRupiah(inv.amount)}</strong> · Jatuh Tempo:{' '}
                    {formatDateId(inv.due_date)}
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
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                  <button
                    type="button"
                    onClick={() => setLineItemsInvoice(inv)}
                    className="min-h-[40px] flex-1 md:flex-initial rounded-xl border border-[#E8C589] bg-[#FCF6EC] px-3.5 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2]"
                  >
                    {['BELUM_BAYAR', 'DITOLAK'].includes(String(inv.status).toUpperCase())
                      ? 'Rincian Utilitas'
                      : 'Lihat Rincian'}
                  </button>
                  {inv.status === 'MENUNGGU_VERIFIKASI' && (
                    <>
                      <button
                        type="button"
                        onClick={() => verifyInvoice(inv.id, true)}
                        className="min-h-[40px] flex-1 md:flex-initial rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white"
                      >
                        Konfirmasi Lunas
                      </button>
                      <button
                        type="button"
                        onClick={() => verifyInvoice(inv.id, false)}
                        className="min-h-[40px] flex-1 md:flex-initial rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-extrabold text-red-700"
                      >
                        Tolak Bukti
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : resolvedTab === 'contracts' ? (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-[#790F13]" />
                <h2 className="text-sm font-extrabold text-[#261B19]">Terbitkan Draf E-Contract &amp; Pengingat</h2>
              </div>
              <button
                type="button"
                disabled={runningReminders}
                onClick={runDueReminders}
                className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#E8C589] bg-white px-4 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2] disabled:opacity-60"
              >
                <Bell className="h-3.5 w-3.5" />
                {runningReminders ? 'Memeriksa...' : 'Cek & Kirim Pengingat H-7/H-3'}
              </button>
            </div>

            <form onSubmit={issueContractDraft} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div className="min-w-0">
                <label htmlFor="contract-booking-select" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
                  Booking Siap Dikontrak
                </label>
                <select
                  id="contract-booking-select"
                  value={contractBookingId}
                  onChange={(e) => setContractBookingId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full min-h-[44px] rounded-xl border border-[#D8CBB8] bg-white px-3 text-xs font-semibold text-[#261B19]"
                >
                  <option value="">
                    {contractableBookings.length === 0 ? 'Tidak ada booking siap kontrak' : 'Pilih booking...'}
                  </option>
                  {contractableBookings.map((bk) => (
                    <option key={bk.id} value={bk.id}>
                      {bk.nama_kost || `Kost #${bk.kost_id}`} - {bk.nama_pencari || `Penghuni #${bk.pencari_id}`} ({bk.duration_months} bln)
                    </option>
                  ))}
                </select>
              </div>
              <div className="min-w-0">
                <label htmlFor="contract-custom-terms" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
                  Catatan Tata Tertib Tambahan (Opsional)
                </label>
                <input
                  id="contract-custom-terms"
                  type="text"
                  value={contractCustomTerms}
                  onChange={(e) => setContractCustomTerms(e.target.value)}
                  placeholder="Contoh: Jam berkunjung maksimal pukul 22.00 WIB"
                  className="w-full min-h-[44px] rounded-xl border border-[#D8CBB8] bg-white px-3 text-xs text-[#261B19]"
                />
              </div>
              <button
                type="submit"
                disabled={issuingContract || !contractBookingId}
                className="min-h-[44px] w-full rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E0A0D] disabled:opacity-50"
              >
                {issuingContract ? 'Menerbitkan...' : 'Terbitkan Draf E-Contract'}
              </button>
            </form>
          </section>

          {contracts.length === 0 ? (
            <EmptyState
              title="Belum Ada Kontrak Sewa Digital"
              description="Terbitkan draf kontrak dari booking yang disetujui agar penghuni dapat menandatangani secara digital."
            />
          ) : (
            <div className="space-y-3">
              {contracts.map((ct) => {
                const pendingRenewal =
                  (ct.renewals || []).find((r) => r.status === 'MENUNGGU_PEMILIK') || null;
                return (
                  <article
                    key={ct.id}
                    className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-3"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-extrabold text-[#790F13]">{ct.contract_number}</span>
                          <StatusBadge status={ct.status} />
                          {ct.due_stage && <StatusBadge status={ct.due_stage} />}
                        </div>
                        <p className="text-base font-extrabold text-[#261B19] break-words">
                          {ct.kost_name || `Kost #${ct.kost_id}`} - {ct.tenant_name || `Penghuni #${ct.pencari_id}`}
                        </p>
                        <p className="text-xs text-[#5C4E4B]">
                          Periode {formatDateId(ct.start_date)} s.d. {formatDateId(ct.end_date)} ({ct.duration_months} bln) · Sewa{' '}
                          <strong className="text-[#790F13]">{formatRupiahStrict(ct.monthly_price)}</strong>/bln
                          {ct.days_remaining != null && (
                            <> · Sisa {ct.days_remaining >= 0 ? `${ct.days_remaining} hari` : `lewat ${Math.abs(ct.days_remaining)} hari`}</>
                          )}
                        </p>
                        {ct.document_hash && (
                          <p className="text-[11px] font-mono text-[#6A5D5A] break-all">
                            SHA-256: {ct.document_hash.slice(0, 24)}...
                          </p>
                        )}
                      </div>
                    </div>

                    {pendingRenewal && (
                      <div className="rounded-xl border border-[#E8C589] bg-[#FCFAF5] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#261B19]">
                            Pengajuan Penghuni:{' '}
                            {pendingRenewal.action_type === 'EXTEND'
                              ? `Perpanjang Sewa (+${pendingRenewal.additional_months} bulan)`
                              : 'Ajukan Berhenti Sewa (Check-out)'}
                          </p>
                          {pendingRenewal.notes && (
                            <p className="text-xs text-[#5C4E4B] mt-0.5 break-words">{pendingRenewal.notes}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => decideRenewal(pendingRenewal.id, 'DISETUJUI')}
                            className="min-h-[44px] flex-1 sm:flex-initial rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            onClick={() => decideRenewal(pendingRenewal.id, 'DITOLAK')}
                            className="min-h-[44px] flex-1 sm:flex-initial rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700 hover:bg-red-100"
                          >
                            Tolak
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <section className="rounded-2xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 shrink-0 text-[#790F13]" />
              <h2 className="text-sm font-extrabold text-[#261B19]">Slot Survei &amp; Check-In</h2>
            </div>

            <form onSubmit={createSlot} className="space-y-3">
              <div>
                <label htmlFor="slot-kost-select" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
                  Properti Kost
                </label>
                <select
                  id="slot-kost-select"
                  required
                  value={slotKostId}
                  onChange={(e) => setSlotKostId(e.target.value ? Number(e.target.value) : '')}
                  className="h-11 w-full min-w-0 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs sm:text-sm text-[#261B19]"
                >
                  <option value="">Pilih kost</option>
                  {ownerKosts.map((kost) => (
                    <option key={kost.id} value={kost.id}>
                      {kost.name || kost.nama_kost || `Kost #${kost.id}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label htmlFor="slot-start-input" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
                    Waktu Mulai
                  </label>
                  <input
                    id="slot-start-input"
                    required
                    type="datetime-local"
                    min={minSlotStart}
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                    className="h-11 w-full min-w-0 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs sm:text-sm text-[#261B19]"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="slot-end-input" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
                    Waktu Selesai
                  </label>
                  <input
                    id="slot-end-input"
                    required
                    type="datetime-local"
                    min={minSlotEnd}
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                    className="h-11 w-full min-w-0 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs sm:text-sm text-[#261B19]"
                  />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <p className="text-[11px] text-[#6A5D5A]">
                  Pilih tanggal &amp; jam di masa depan. 1 slot aktif hanya dapat dipesan 1 calon penghuni.
                </p>
                <button
                  type="submit"
                  disabled={submittingSlot || ownerKosts.length === 0}
                  className="min-h-[44px] w-full sm:w-auto shrink-0 rounded-xl bg-[#790F13] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
                >
                  {submittingSlot ? 'Menyimpan...' : 'Tambah Slot'}
                </button>
              </div>
            </form>

            {slots.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {slots.map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setSlotActive(slot, !slot.is_active)}
                    className="min-h-[40px] max-w-full rounded-xl border border-[#D8CEBF] bg-white px-3 py-2 text-left text-xs text-[#261B19] hover:border-[#790F13] transition break-words"
                  >
                    <span className="font-semibold">{formatDateId(slot.starts_at, true)}</span>
                    {' · '}
                    <span className={slot.is_active ? 'font-bold text-emerald-700' : 'font-bold text-[#6A5D5A]'}>
                      {slot.is_active ? 'Aktif (nonaktifkan)' : 'Nonaktif (aktifkan)'}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={checkInSurvey} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#E8E0D5]">
              <input
                required
                minLength={16}
                value={checkInToken}
                onChange={(e) => setCheckInToken(e.target.value)}
                placeholder="Tempel token dari tiket QR pencari"
                className="h-11 w-full min-w-0 sm:flex-1 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs sm:text-sm text-[#261B19]"
              />
              <button
                type="submit"
                disabled={checkingIn}
                className="min-h-[44px] w-full sm:w-auto shrink-0 rounded-xl border border-[#790F13] bg-white px-4 py-2.5 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2] disabled:opacity-50 transition"
              >
                {checkingIn ? 'Memvalidasi...' : 'Validasi Check-In'}
              </button>
            </form>
          </section>

          {surveys.length === 0 && (
            <EmptyState
              title="Belum Ada Jadwal Survei"
              description="Permintaan kunjungan survei dari calon penghuni akan tampil di sini."
            />
          )}
          {surveys.map((sv) => (
            <div
              key={sv.id}
              className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold break-words">{sv.nama_kost || `Kost #${sv.kost_id}`}</p>
                  <StatusBadge status={sv.status} />
                </div>
                <p className="text-xs text-[#5C4E4B] mt-1">Jadwal: {formatDateId(sv.jadwal, true)}</p>
                {sv.catatan && <p className="text-xs italic text-[#6A5D5A] mt-1">&ldquo;{sv.catatan}&rdquo;</p>}
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                {sv.status === 'MENUNGGU' && (
                  <>
                    <button
                      type="button"
                      onClick={() => updateSurvey(sv.id, 'DIKONFIRMASI')}
                      className="min-h-[42px] flex-1 sm:flex-initial rounded-xl bg-[#790F13] px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      Konfirmasi
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSurvey(sv.id, 'DITOLAK')}
                      className="min-h-[42px] flex-1 sm:flex-initial rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700"
                    >
                      Tolak
                    </button>
                  </>
                )}
                {sv.status === 'DIKONFIRMASI' && (
                  <button
                    type="button"
                    onClick={() => updateSurvey(sv.id, 'SELESAI')}
                    className="min-h-[42px] w-full sm:w-auto rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white"
                  >
                    Tandai Survei Selesai
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <InvoiceLineItemsModal
        invoice={lineItemsInvoice}
        editable
        onClose={() => setLineItemsInvoice(null)}
        onSaved={() => void loadAll()}
      />
    </div>
  );
}

export default function PemilikPemesananPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Memuat pemesanan & survei..." />}>
      <PemilikPemesananInner />
    </Suspense>
  );
}
