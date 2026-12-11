'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  FileText,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type { LeaseContractItem } from '@/lib/types';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { formatDateId } from '@/lib/slug';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { EmptyState, ListRowSkeleton, StatusBadge } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import { SignatureCanvas } from '@/components/contracts/SignatureCanvas';

function formatRupiahStrict(amount?: number | null): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0);
}

export default function AppKontrakPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [contracts, setContracts] = useState<LeaseContractItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [signTarget, setSignTarget] = useState<LeaseContractItem | null>(null);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [signatureData, setSignatureData] = useState('');
  const [signing, setSigning] = useState(false);

  const [renewTarget, setRenewTarget] = useState<LeaseContractItem | null>(null);
  const [actionType, setActionType] = useState<'EXTEND' | 'CHECKOUT'>('EXTEND');
  const [additionalMonths, setAdditionalMonths] = useState(3);
  const [renewalNotes, setRenewalNotes] = useState('');
  const [submittingRenewal, setSubmittingRenewal] = useState(false);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await bffFetch<{ data: LeaseContractItem[] }>('/api/bff/api/v1/contracts?scope=seeker');
      setContracts(Array.isArray(res?.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Gagal memuat kontrak sewa.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadContracts();
  }, [loadContracts]);

  const handleOpenSign = (contract: LeaseContractItem) => {
    setSignTarget(contract);
    setAgreeTerms(false);
    setSignatureData('');
  };

  const handleSignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signTarget) return;
    if (!agreeTerms) {
      toast({ kind: 'error', title: 'Centang persetujuan tata tertib terlebih dahulu' });
      return;
    }
    if (!signatureData) {
      toast({ kind: 'error', title: 'Buat tanda tangan digital pada kanvas atau ketik nama lengkap' });
      return;
    }

    setSigning(true);
    try {
      await bffFetch(`/api/bff/api/v1/contracts/${signTarget.id}/sign`, {
        method: 'POST',
        body: JSON.stringify({
          agree_terms: true,
          signature_data: signatureData,
        }),
      });
      toast({ kind: 'success', title: 'E-Contract berhasil ditandatangani & aktif' });
      setSignTarget(null);
      await loadContracts();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal menandatangani kontrak',
      });
    } finally {
      setSigning(false);
    }
  };

  const handleOpenRenewal = (contract: LeaseContractItem, defaultAction: 'EXTEND' | 'CHECKOUT') => {
    setRenewTarget(contract);
    setActionType(defaultAction);
    setAdditionalMonths(3);
    setRenewalNotes('');
  };

  const handleRenewalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewTarget) return;
    setSubmittingRenewal(true);
    try {
      await bffFetch(`/api/bff/api/v1/contracts/${renewTarget.id}/renewal`, {
        method: 'POST',
        body: JSON.stringify({
          action_type: actionType,
          additional_months: actionType === 'EXTEND' ? Number(additionalMonths) : 0,
          notes: renewalNotes.trim() || null,
        }),
      });
      toast({
        kind: 'success',
        title: actionType === 'EXTEND' ? 'Pengajuan perpanjangan dikirim ke pemilik' : 'Pengajuan checkout dikirim ke pemilik',
      });
      setRenewTarget(null);
      await loadContracts();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal mengirim pengajuan',
      });
    } finally {
      setSubmittingRenewal(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">
            Kontrak Sewa Digital (E-Contract)
          </h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Tinjau perjanjian sewa, tanda tangani secara digital, pantau jatuh tempo, dan ajukan perpanjangan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadContracts()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Muat Ulang
        </button>
      </div>

      {loading ? (
        <ListRowSkeleton rows={3} />
      ) : errorMsg ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-red-800">Gagal Memuat Kontrak</p>
            <p className="text-xs text-red-700">{errorMsg}</p>
          </div>
          <button
            type="button"
            onClick={() => void loadContracts()}
            className="min-h-[44px] rounded-xl bg-red-700 px-4 text-xs font-extrabold text-white"
          >
            Coba Lagi
          </button>
        </div>
      ) : contracts.length === 0 ? (
        <EmptyState
          title="Belum Ada Kontrak Sewa Digital"
          description="Kontrak sewa akan muncul di sini setelah pemilik menerbitkan draf E-Contract dari booking Anda yang disetujui atau lunas."
          action={
            <Link
              href="/app/profil?tab=stay"
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white"
            >
              Lihat Riwayat Booking
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {contracts.map((ct) => {
            const awaitingSign = ct.status === 'MENUNGGU_TTD_PENGHUNI' || ct.status === 'DRAFT';
            const isActive = ct.status === 'AKTIF';
            const dueWarning =
              ct.due_stage === 'H-3' || ct.due_stage === 'LEWAT'
                ? 'border-red-200 bg-red-50 text-red-800'
                : ct.due_stage === 'H-7'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : '';

            return (
              <article
                key={ct.id}
                className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E8E0D5] pb-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#790F13]">
                        <FileText className="h-4 w-4" />
                        {ct.contract_number}
                      </span>
                      <StatusBadge status={ct.status} />
                    </div>
                    <h2 className="text-lg font-extrabold text-[#261B19] break-words">
                      {ct.kost_name || `Kost #${ct.kost_id}`}
                    </h2>
                    <p className="text-xs text-[#5C4E4B]">
                      Unit: {ct.room_name || 'Unit Standar'} · Pemilik: {ct.owner_name} ({ct.owner_phone})
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 print:hidden">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 text-xs font-bold text-[#261B19] hover:border-[#790F13]"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak
                    </button>
                    {awaitingSign && (
                      <button
                        type="button"
                        onClick={() => handleOpenSign(ct)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" />
                        Tanda Tangani Kontrak
                      </button>
                    )}
                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenRenewal(ct, 'EXTEND')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          Perpanjang Sewa
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenRenewal(ct, 'CHECKOUT')}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-3.5 text-xs font-extrabold text-[#261B19] hover:border-red-300 hover:text-red-700"
                        >
                          Ajukan Checkout
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {dueWarning && (
                  <div className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2 ${dueWarning}`}>
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      {ct.days_remaining != null && ct.days_remaining < 0
                        ? `Masa sewa telah melewati tanggal akhir (${formatDateId(ct.end_date)}). Segera ajukan perpanjangan atau checkout.`
                        : `Pengingat ${ct.due_stage}: masa sewa berakhir pada ${formatDateId(ct.end_date)} (tersisa ${ct.days_remaining} hari).`}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3">
                    <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Periode Sewa</p>
                    <p className="mt-1 font-extrabold text-[#261B19]">
                      {formatDateId(ct.start_date)} s.d. {formatDateId(ct.end_date)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3">
                    <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Durasi &amp; Sisa Hari</p>
                    <p className="mt-1 font-extrabold text-[#261B19]">
                      {ct.duration_months} bulan
                      {ct.days_remaining != null && ` (${ct.days_remaining >= 0 ? `${ct.days_remaining} hari lagi` : 'Lewat batas'})`}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3">
                    <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Tarif Bulanan</p>
                    <p className="mt-1 font-extrabold text-[#790F13] tabular-nums">
                      {formatRupiahStrict(ct.monthly_price)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3">
                    <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Status TTD</p>
                    <p className="mt-1 font-bold text-[#261B19]">
                      {ct.tenant_signed_at
                        ? `Ditandatangani ${formatDateId(ct.tenant_signed_at)}`
                        : 'Menunggu tanda tangan Anda'}
                    </p>
                  </div>
                </div>

                {ct.rules_snapshot && ct.rules_snapshot.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-extrabold text-[#261B19]">Tata Tertib Properti</p>
                    <ul className="list-disc pl-5 text-xs text-[#5C4E4B] space-y-1">
                      {ct.rules_snapshot.map((rule, idx) => (
                        <li key={idx}>{rule}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {ct.custom_terms && (
                  <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3.5 text-xs text-[#261B19]">
                    <p className="font-extrabold mb-1">Kesepakatan Tambahan Pemilik</p>
                    <p className="whitespace-pre-line text-[#5C4E4B]">{ct.custom_terms}</p>
                  </div>
                )}

                {ct.document_hash && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="inline-flex items-center gap-1.5 font-extrabold text-emerald-800">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        Terverifikasi Integritas SHA-256
                      </p>
                      <p className="font-mono text-[11px] text-emerald-900 break-all">{ct.document_hash}</p>
                    </div>
                    {ct.tenant_signature_data?.startsWith('data:image/png;base64,') && (
                      <img
                        src={ct.tenant_signature_data}
                        alt="Tanda tangan penghuni"
                        className="h-14 w-auto rounded-lg border border-emerald-200 bg-white p-1 shrink-0"
                      />
                    )}
                  </div>
                )}

                {ct.renewals && ct.renewals.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#E8E0D5]">
                    <p className="text-xs font-extrabold text-[#261B19]">Riwayat Perpanjangan / Checkout</p>
                    <div className="space-y-2">
                      {ct.renewals.map((rn) => (
                        <div
                          key={rn.id}
                          className="rounded-xl border border-[#E8E0D5] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-extrabold text-[#261B19]">
                              {rn.action_type === 'EXTEND' ? `Perpanjangan ${rn.additional_months} bulan` : 'Pengajuan Checkout'}
                            </span>
                            {rn.notes && <span className="text-[#5C4E4B]"> · {rn.notes}</span>}
                            {rn.owner_note && <p className="text-[11px] text-[#6A5D5A] mt-0.5">Catatan pemilik: {rn.owner_note}</p>}
                          </div>
                          <StatusBadge status={rn.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(signTarget)}
        onClose={() => setSignTarget(null)}
        title="Tanda Tangani E-Contract"
        subtitle={signTarget ? `${signTarget.contract_number} - ${signTarget.kost_name}` : ''}
      >
        <form onSubmit={handleSignSubmit} className="space-y-4">
          <label className="flex items-start gap-2.5 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3 text-xs text-[#261B19] cursor-pointer">
            <input
              type="checkbox"
              checked={agreeTerms}
              onChange={(e) => setAgreeTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#790F13]"
            />
            <span>
              Saya telah membaca dan menyetujui seluruh tata tertib, durasi sewa, dan kewajiban pembayaran pada kontrak ini.
            </span>
          </label>

          <SignatureCanvas
            onChange={setSignatureData}
            signerNameHint={user?.nama || signTarget?.tenant_name || ''}
          />

          <button
            type="submit"
            disabled={signing}
            className="min-h-[44px] w-full rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
          >
            {signing ? 'Menyimpan Tanda Tangan...' : 'Sahkan & Aktifkan Kontrak'}
          </button>
        </form>
      </Modal>

      <Modal
        open={Boolean(renewTarget)}
        onClose={() => setRenewTarget(null)}
        title={actionType === 'EXTEND' ? 'Ajukan Perpanjangan Sewa' : 'Ajukan Checkout Kamar'}
        subtitle={renewTarget ? `${renewTarget.contract_number} - ${renewTarget.kost_name}` : ''}
      >
        <form onSubmit={handleRenewalSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setActionType('EXTEND')}
              className={`min-h-[42px] rounded-xl border text-xs font-extrabold transition ${
                actionType === 'EXTEND'
                  ? 'border-[#790F13] bg-[#790F13] text-white'
                  : 'border-[#D8CEBF] bg-white text-[#5C4E4B]'
              }`}
            >
              Perpanjang Sewa
            </button>
            <button
              type="button"
              onClick={() => setActionType('CHECKOUT')}
              className={`min-h-[42px] rounded-xl border text-xs font-extrabold transition ${
                actionType === 'CHECKOUT'
                  ? 'border-[#790F13] bg-[#790F13] text-white'
                  : 'border-[#D8CEBF] bg-white text-[#5C4E4B]'
              }`}
            >
              Checkout
            </button>
          </div>

          {actionType === 'EXTEND' && (
            <div>
              <label htmlFor="extend-months-input" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Tambahan Durasi (Bulan)
              </label>
              <input
                id="extend-months-input"
                type="number"
                min={1}
                max={24}
                required
                value={additionalMonths}
                onChange={(e) => setAdditionalMonths(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              />
            </div>
          )}

          <div>
            <label htmlFor="renewal-notes-input" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              Catatan untuk Pemilik (Opsional)
            </label>
            <textarea
              id="renewal-notes-input"
              rows={3}
              value={renewalNotes}
              onChange={(e) => setRenewalNotes(e.target.value)}
              placeholder="Contoh: ingin lanjut sewa 3 bulan atau jadwal serah kunci checkout"
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submittingRenewal}
            className="min-h-[44px] w-full rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
          >
            {submittingRenewal ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan ke Pemilik'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
