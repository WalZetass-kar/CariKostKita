'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, XCircle, AlertCircle, Eye, Building2, UserCheck } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { formatDateId, formatRupiah, extractKostImages, normalizeMediaUrl } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';

interface OwnerVerifApp {
  id: number;
  user_id: number;
  submission_note: string;
  status: string;
  review_note?: string | null;
  created_at?: string;
  owner?: {
    id: number;
    name?: string;
    email?: string;
    no_hp?: string;
  };
}

export default function AdminVerifikasiPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<'kosts' | 'owners'>('kosts');
  const [pendingKosts, setPendingKosts] = useState<KostItem[]>([]);
  const [ownerApps, setOwnerApps] = useState<OwnerVerifApp[]>([]);
  const [loading, setLoading] = useState(true);

  const [previewKost, setPreviewKost] = useState<KostItem | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    type: 'kost' | 'owner';
    id: number;
    targetStatus: 'REJECTED' | 'REVISION_REQUIRED';
    title: string;
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [processing, setProcessing] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pkRes, revRes, owRes] = await Promise.all([
        fetch('/api/bff/api/v1/admin/kosts?verification_status=PENDING&page_size=100', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/admin/kosts?verification_status=REVISION_REQUIRED&page_size=50', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        fetch('/api/bff/api/v1/admin/owner-verifications?status=PENDING&page_size=100', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      ]);

      const combined: KostItem[] = [];
      if (pkRes?.ok) {
        const j = await pkRes.json();
        if (Array.isArray(j?.data)) combined.push(...j.data);
      }
      if (revRes?.ok) {
        const j = await revRes.json();
        if (Array.isArray(j?.data)) combined.push(...j.data);
      }
      setPendingKosts(combined);

      if (owRes?.ok) {
        const oj = await owRes.json();
        setOwnerApps(Array.isArray(oj?.data) ? oj.data : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const approveKost = async (kostId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/kosts/${kostId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status: 'APPROVED', status: 'TERSEDIA' }),
      });
      toast({ title: 'Properti disetujui & langsung tayang ke publik', kind: 'success' });
      setPreviewKost(null);
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyetujui properti', kind: 'error' });
    }
  };

  const bulkApprovePending = async () => {
    const ids = pendingKosts
      .filter((k) => k.verification_status === 'PENDING')
      .map((k) => k.id);
    if (ids.length === 0) return;
    try {
      await bffFetch('/api/bff/api/v1/admin/kosts/bulk-verify', {
        method: 'POST',
        body: JSON.stringify({ kost_ids: ids, verification_status: 'APPROVED' }),
      });
      toast({ title: `${ids.length} properti PENDING disetujui sekaligus`, kind: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal verifikasi massal', kind: 'error' });
    }
  };

  const approveOwnerApp = async (appId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/owner-verifications/${appId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      toast({ title: 'Akun Pemilik Kost disetujui!', kind: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyetujui pemilik', kind: 'error' });
    }
  };

  const submitReasonAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reasonModal || !reasonText.trim()) return;
    setProcessing(true);
    try {
      if (reasonModal.type === 'kost') {
        await bffFetch(`/api/bff/api/v1/admin/kosts/${reasonModal.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            verification_status: reasonModal.targetStatus,
            reason: reasonText.trim(),
          }),
        });
      } else {
        await bffFetch(`/api/bff/api/v1/admin/owner-verifications/${reasonModal.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: reasonModal.targetStatus,
            review_note: reasonText.trim(),
          }),
        });
      }
      toast({ title: 'Keputusan moderasi dikirim ke pemilik', kind: 'info' });
      setReasonModal(null);
      setReasonText('');
      setPreviewKost(null);
      await loadAll();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan keputusan', kind: 'error' });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Antrean Verifikasi Terpadu</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Tinjau properti kost baru/revisi dan permohonan kemitraan pemilik kost sebelum aktif di platform.
          </p>
        </div>

        {tab === 'kosts' && pendingKosts.some((k) => k.verification_status === 'PENDING') && (
          <button
            type="button"
            onClick={bulkApprovePending}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
          >
            Setujui Semua PENDING
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[#E8E0D5] pb-3">
        <button
          type="button"
          onClick={() => setTab('kosts')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            tab === 'kosts'
              ? 'bg-[#790F13] text-white'
              : 'border border-[#E8E0D5] bg-white text-[#5C4E4B]'
          }`}
        >
          <Building2 className="h-4 w-4" />
          Verifikasi Properti Kost ({pendingKosts.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('owners')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
            tab === 'owners'
              ? 'bg-[#790F13] text-white'
              : 'border border-[#E8E0D5] bg-white text-[#5C4E4B]'
          }`}
        >
          <UserCheck className="h-4 w-4" />
          Verifikasi Akun Pemilik ({ownerApps.length})
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat antrean verifikasi..." />
      ) : tab === 'kosts' ? (
        pendingKosts.length === 0 ? (
          <EmptyState
            title="Antrean Properti Kosong"
            description="Seluruh properti kost telah selesai ditinjau."
          />
        ) : (
          <div className="space-y-4">
            {pendingKosts.map((k) => {
              const thumb = normalizeMediaUrl(extractKostImages(k)[0]);
              return (
                <div
                  key={k.id}
                  className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#F6F2EA] border border-[#E8E0D5]">
                      {thumb ? (
                        <img src={thumb} alt={k.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-[#6A5D5A]">
                          <Building2 className="h-6 w-6" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={k.verification_status} />
                        <StatusBadge status={k.gender_type} />
                        <span className="text-xs text-[#6A5D5A]">ID #{k.id}</span>
                      </div>
                      <h2 className="text-base font-extrabold text-[#261B19]">{k.name}</h2>
                      <p className="text-xs text-[#5C4E4B]">{k.address}</p>
                      <p className="text-xs text-[#5C4E4B]">
                        Pemilik: <strong>{k.owner?.name || `Owner #${k.owner_id}`}</strong> ({k.owner?.email || '-'}) ·{' '}
                        <strong className="text-[#790F13]">{formatRupiah(k.price_min || k.harga)}/bln</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewKost(k)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#D8CEBF] bg-white px-3 py-2 text-xs font-bold hover:bg-[#F6F2EA]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Detail
                    </button>
                    <button
                      type="button"
                      onClick={() => approveKost(k.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Setujui
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReasonModal({
                          type: 'kost',
                          id: k.id,
                          targetStatus: 'REVISION_REQUIRED',
                          title: `Minta Revisi: ${k.name}`,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-amber-100 px-3 py-2 text-xs font-extrabold text-amber-900"
                    >
                      <AlertCircle className="h-3.5 w-3.5" />
                      Revisi
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReasonModal({
                          type: 'kost',
                          id: k.id,
                          targetStatus: 'REJECTED',
                          title: `Tolak Properti: ${k.name}`,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-extrabold text-red-700"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Tolak
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : ownerApps.length === 0 ? (
        <EmptyState
          title="Antrean Pengajuan Pemilik Kosong"
          description="Belum ada permohonan upgrade menjadi Pemilik Kost."
        />
      ) : (
        <div className="space-y-4">
          {ownerApps.map((app) => (
            <div
              key={app.id}
              className="rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <StatusBadge status={app.status} />
                  <span className="text-xs text-[#6A5D5A]">{formatDateId(app.created_at, true)}</span>
                </div>
                <p className="text-base font-extrabold">{app.owner?.name || `User #${app.user_id}`}</p>
                <p className="text-xs text-[#5C4E4B]">
                  {app.owner?.email} {app.owner?.no_hp ? `· ${app.owner.no_hp}` : ''}
                </p>
                <p className="whitespace-pre-line rounded-xl bg-[#FCFAF5] border border-[#E8E0D5] p-3 text-xs text-[#261B19]">
                  {app.submission_note}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => approveOwnerApp(app.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Setujui Pemilik
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setReasonModal({
                      type: 'owner',
                      id: app.id,
                      targetStatus: 'REVISION_REQUIRED',
                      title: 'Minta Revisi Berkas Pemilik',
                    })
                  }
                  className="rounded-xl bg-amber-100 px-3.5 py-2 text-xs font-extrabold text-amber-900"
                >
                  Minta Revisi
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setReasonModal({
                      type: 'owner',
                      id: app.id,
                      targetStatus: 'REJECTED',
                      title: 'Tolak Pengajuan Pemilik',
                    })
                  }
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-extrabold text-red-700"
                >
                  Tolak
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview Kost Modal */}
      <Modal
        open={Boolean(previewKost)}
        onClose={() => setPreviewKost(null)}
        title={previewKost?.name || 'Detail Properti'}
        subtitle={previewKost?.address || ''}
        maxWidthClass="max-w-2xl"
      >
        {previewKost && (
          <div className="space-y-4 text-sm text-[#5C4E4B]">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {extractKostImages(previewKost).map((u) => (
                <img key={u} src={normalizeMediaUrl(u) || ''} alt="" className="h-28 w-full object-cover rounded-xl border border-[#E8E0D5]" />
              ))}
            </div>
            <p><strong>Harga:</strong> {formatRupiah(previewKost.price_min || previewKost.harga)}/bln</p>
            <p><strong>Tipe / Kamar:</strong> {previewKost.gender_type} · {previewKost.kamar_tersedia}/{previewKost.total_kamar} kamar</p>
            <p><strong>Koordinat:</strong> {previewKost.latitude ?? '-'}, {previewKost.longitude ?? '-'}</p>
            <p><strong>Deskripsi:</strong> {previewKost.description || '-'}</p>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E8E0D5]">
              <button
                type="button"
                onClick={() => approveKost(previewKost.id)}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-extrabold text-white"
              >
                Setujui &amp; Tayangkan
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Reason Modal */}
      <Modal
        open={Boolean(reasonModal)}
        onClose={() => setReasonModal(null)}
        title={reasonModal?.title || 'Catatan Moderasi'}
      >
        <form onSubmit={submitReasonAction} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Catatan / Alasan (Wajib)</label>
            <textarea
              rows={3}
              required
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Tuliskan bagian yang perlu dilengkapi atau alasan penolakan..."
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={processing}
            className="w-full rounded-xl bg-[#790F13] py-2.5 text-sm font-extrabold text-white disabled:opacity-50"
          >
            {processing ? 'Menyimpan...' : 'Kirim Keputusan'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
