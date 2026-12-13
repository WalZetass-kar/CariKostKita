'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Compass, Plus, Receipt, Trash2 } from 'lucide-react';
import type { FeeBillingType, FeeCategory, KostFeeComponent } from '@/lib/types';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { formatRupiah } from '@/lib/slug';
import { useToast } from '@/components/providers/AppProviders';

const FEE_CATEGORIES: Array<{ value: FeeCategory; label: string }> = [
  { value: 'LISTRIK', label: 'Listrik' },
  { value: 'AIR', label: 'Air' },
  { value: 'WIFI', label: 'WiFi' },
  { value: 'KEBERSIHAN', label: 'Kebersihan & Sampah' },
  { value: 'PARKIR', label: 'Parkir' },
  { value: 'KEAMANAN', label: 'Keamanan' },
  { value: 'LAINNYA', label: 'Lainnya' },
];

const BILLING_TYPES: Array<{ value: FeeBillingType; label: string }> = [
  { value: 'FIXED_MONTHLY', label: 'Tetap / Bulan' },
  { value: 'USAGE_ESTIMATE', label: 'Estimasi Pemakaian / Bulan' },
  { value: 'INCLUDED', label: 'Sudah Termasuk Sewa (Gratis)' },
  { value: 'ONE_TIME', label: 'Sekali Bayar di Awal' },
];

export function OwnerFeeComponentsPanel({ kostId }: { kostId: number }) {
  const { toast } = useToast();
  const [fees, setFees] = useState<KostFeeComponent[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncingLandmarks, setSyncingLandmarks] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<FeeCategory>('LISTRIK');
  const [billingType, setBillingType] = useState<FeeBillingType>('FIXED_MONTHLY');
  const [amount, setAmount] = useState<number>(100000);
  const [unitLabel, setUnitLabel] = useState('per bulan');
  const [isMandatory, setIsMandatory] = useState(true);

  const loadFees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await bffFetch<{ data: KostFeeComponent[] }>(
        `/api/bff/api/v1/owner/kosts/${kostId}/fees`
      );
      setFees(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setFees([]);
    } finally {
      setLoading(false);
    }
  }, [kostId]);

  useEffect(() => {
    void loadFees();
  }, [loadFees]);

  const handleAddFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast({ title: 'Nama komponen biaya wajib diisi', kind: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      await bffFetch(`/api/bff/api/v1/owner/kosts/${kostId}/fees`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          billing_type: billingType,
          amount: billingType === 'INCLUDED' ? 0 : Math.max(0, Number(amount || 0)),
          unit_label: unitLabel.trim() || null,
          is_mandatory: isMandatory,
          is_active: true,
        }),
      });
      setName('');
      setAmount(100000);
      toast({ title: 'Komponen biaya utilitas ditambahkan', kind: 'success' });
      await loadFees();
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal menambahkan komponen biaya',
        kind: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteFee = async (feeId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/owner/kosts/${kostId}/fees/${feeId}`, {
        method: 'DELETE',
      });
      toast({ title: 'Komponen biaya dihapus', kind: 'info' });
      await loadFees();
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal menghapus komponen biaya',
        kind: 'error',
      });
    }
  };

  const handleSyncLandmarks = async () => {
    setSyncingLandmarks(true);
    try {
      const res = await bffFetch<{ synced_count?: number; message?: string }>(
        `/api/bff/api/v1/landmarks/sync/${kostId}`,
        { method: 'POST' }
      );
      toast({
        title: res?.message || `Berhasil sinkron ${res?.synced_count ?? 0} fasilitas sekitar`,
        kind: 'success',
      });
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal menyinkronkan jarak fasilitas sekitar',
        kind: 'error',
      });
    } finally {
      setSyncingLandmarks(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-[#E8C589]">
            <Receipt className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#261B19]">
              Komponen Biaya Utilitas &amp; Indikator Lokasi (v2.0)
            </h2>
            <p className="text-xs text-[#6A5D5A]">
              Tampilkan transparansi biaya listrik, air, sampah, dan parkir di halaman detail kost serta kalkulator penyewa.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={syncingLandmarks}
          onClick={handleSyncLandmarks}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E8C589] bg-[#FCF6EC] px-3.5 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2] disabled:opacity-60"
        >
          <Compass className="h-3.5 w-3.5" />
          {syncingLandmarks ? 'Menyinkronkan...' : 'Sinkronkan Jarak Halte TMP & Sekitar'}
        </button>
      </div>

      <form onSubmit={handleAddFee} className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-3">
        <p className="text-xs font-extrabold text-[#261B19]">Tambah Komponen Biaya</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="fee-name" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
              Nama Komponen
            </label>
            <input
              id="fee-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Listrik Token / Sampah"
              className="w-full min-h-[40px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs text-[#261B19]"
            />
          </div>
          <div>
            <label htmlFor="fee-category" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
              Kategori
            </label>
            <select
              id="fee-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FeeCategory)}
              className="w-full min-h-[40px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold text-[#261B19]"
            >
              {FEE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fee-billing" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
              Skema Tagihan
            </label>
            <select
              id="fee-billing"
              value={billingType}
              onChange={(e) => setBillingType(e.target.value as FeeBillingType)}
              className="w-full min-h-[40px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold text-[#261B19]"
            >
              {BILLING_TYPES.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fee-amount" className="block text-[11px] font-bold text-[#5C4E4B] mb-1">
              Nominal (Rp)
            </label>
            <input
              id="fee-amount"
              type="number"
              min={0}
              step={5000}
              disabled={billingType === 'INCLUDED'}
              value={billingType === 'INCLUDED' ? 0 : amount}
              onChange={(e) => setAmount(Math.max(0, Number(e.target.value || 0)))}
              className="w-full min-h-[40px] rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold text-[#261B19] disabled:bg-[#F3EFE8] tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <input
              type="text"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              placeholder="Satuan (mis. per bulan)"
              className="min-h-[38px] w-44 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs text-[#261B19]"
            />
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#5C4E4B]">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="h-4 w-4 accent-[#790F13]"
              />
              Biaya Wajib
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E0A0D] disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? 'Menyimpan...' : 'Simpan Komponen'}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-xs text-[#6A5D5A]">Memuat komponen biaya...</p>
      ) : fees.length === 0 ? (
        <p className="text-xs text-[#6A5D5A]">
          Belum ada komponen biaya tambahan yang diatur untuk kost ini.
        </p>
      ) : (
        <div className="space-y-2">
          {fees.map((fee) => (
            <div
              key={fee.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5]/70 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#261B19]">
                  {fee.name}{' '}
                  <span className="font-semibold text-[#6A5D5A]">({fee.category})</span>
                </p>
                <p className="text-[11px] text-[#5C4E4B]">
                  {fee.billing_type === 'INCLUDED'
                    ? 'Sudah termasuk sewa'
                    : `${formatRupiah(fee.amount)} · ${fee.unit_label || fee.billing_type}`}{' '}
                  · {fee.is_mandatory ? 'Wajib' : 'Opsional'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteFee(fee.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
