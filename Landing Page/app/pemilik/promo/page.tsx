'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Tag, Trash2 } from 'lucide-react';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { formatRupiah } from '@/lib/slug';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, StatusBadge } from '@/components/ui/Primitives';

interface OwnerKostOption {
  id: number;
  name: string;
}

interface VoucherItem {
  id: number;
  kost_id: number | null;
  code: string;
  title: string;
  description?: string | null;
  discount_type: 'PERCENTAGE' | 'FIXED';
  discount_value: number;
  max_discount_amount?: number | null;
  min_duration_months: number;
  quota: number;
  used_count: number;
  is_active: boolean;
  expires_at?: string | null;
}

const PROMO_FEATURE_ENABLED = false;

export default function PemilikPromoPage() {
  const { toast } = useToast();
  const [kosts, setKosts] = useState<OwnerKostOption[]>([]);
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [kostId, setKostId] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('10');
  const [maxDiscount, setMaxDiscount] = useState('150000');
  const [minMonths, setMinMonths] = useState('1');
  const [quota, setQuota] = useState('25');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [kRes, vRes] = await Promise.all([
        bffFetch<{ data: OwnerKostOption[] }>('/api/bff/api/v1/me/owner-kosts'),
        bffFetch<{ data: VoucherItem[] }>('/api/bff/api/v1/vouchers/manage'),
      ]);
      const kList = Array.isArray(kRes.data) ? kRes.data : [];
      setKosts(kList);
      if (!kostId && kList.length > 0) setKostId(String(kList[0].id));
      setVouchers(Array.isArray(vRes.data) ? vRes.data : []);
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal memuat data promo',
      });
    } finally {
      setLoading(false);
    }
  }, [kostId, toast]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!PROMO_FEATURE_ENABLED) {
      toast({ kind: 'info', title: 'Fitur Promo & Voucher belum diaktifkan' });
      return;
    }
    if (!kostId) {
      toast({ kind: 'error', title: 'Pilih properti kost terlebih dahulu' });
      return;
    }
    setSubmitting(true);
    try {
      await bffFetch('/api/bff/api/v1/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          title: title.trim(),
          kost_id: Number(kostId),
          discount_type: discountType,
          discount_value: Number(discountValue),
          max_discount_amount: discountType === 'PERCENTAGE' && maxDiscount ? Number(maxDiscount) : null,
          min_duration_months: Number(minMonths),
          quota: Number(quota),
        }),
      });
      toast({ kind: 'success', title: 'Voucher promo berhasil dibuat' });
      setCode('');
      setTitle('');
      void loadData();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal membuat voucher',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async (id: number) => {
    if (!PROMO_FEATURE_ENABLED) {
      toast({ kind: 'info', title: 'Fitur Promo & Voucher belum diaktifkan' });
      return;
    }
    try {
      await bffFetch(`/api/bff/api/v1/vouchers/${id}`, { method: 'DELETE' });
      toast({ kind: 'success', title: 'Voucher dinonaktifkan' });
      void loadData();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal menonaktifkan voucher',
      });
    }
  };

  return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#261B19]">Promo &amp; Voucher Sewa</h1>
            <p className="text-sm text-[#5C4E4B]">
              Buat voucher masuk kuliah atau diskon sewa tahunan untuk menarik calon penghuni.
            </p>
          </div>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800">
            Segera Hadir · Belum Diaktifkan
          </span>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs sm:text-sm text-amber-900">
          <strong>Catatan:</strong> Modul tampilan Promo &amp; Voucher sudah tersedia, namun fitur pembuatan dan
          pengaktifan voucher sengaja belum diaktifkan untuk saat ini.
        </div>

        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm space-y-4 opacity-70"
        >
          <fieldset disabled className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#790F13]">
            <Plus className="h-4 w-4" />
            <span>Buat Voucher Baru</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Kode (mis. MABA2026)"
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm uppercase"
            />
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul Promo (mis. Promo Masuk Kuliah)"
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            />
            <select
              value={kostId}
              onChange={(e) => setKostId(e.target.value)}
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            >
              {kosts.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED')}
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            >
              <option value="PERCENTAGE">Persentase (%)</option>
              <option value="FIXED">Potongan Tetap (Rp)</option>
            </select>
            <input
              type="number"
              min={1}
              required
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              placeholder="Nilai Diskon"
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            />
            <input
              type="number"
              min={0}
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              placeholder="Maks Diskon (Rp)"
              disabled={discountType === 'FIXED'}
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm disabled:opacity-50"
            />
            <input
              type="number"
              min={1}
              max={24}
              value={minMonths}
              onChange={(e) => setMinMonths(e.target.value)}
              placeholder="Min Bulan"
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            />
            <input
              type="number"
              min={1}
              value={quota}
              onChange={(e) => setQuota(e.target.value)}
              placeholder="Kuota"
              className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={!PROMO_FEATURE_ENABLED || submitting}
            className="rounded-xl bg-[#790F13] px-5 py-2.5 text-xs font-extrabold text-white opacity-50 cursor-not-allowed"
          >
            {PROMO_FEATURE_ENABLED ? (submitting ? 'Menyimpan...' : 'Simpan Voucher') : 'Belum Diaktifkan'}
          </button>
          </fieldset>
        </form>

        {loading ? (
          <div
            className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse"
            aria-label="Memuat daftar voucher"
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex items-start justify-between gap-3"
              >
                <div className="space-y-2.5 flex-1">
                  <div className="flex items-center gap-2">
                    <div className="h-6 w-24 rounded-lg bg-[#EFE9DF]" />
                    <div className="h-5 w-16 rounded-full bg-[#F6F2EA]" />
                  </div>
                  <div className="h-4 w-2/3 rounded bg-[#EFE9DF]" />
                  <div className="h-3 w-1/2 rounded bg-[#F6F2EA]" />
                </div>
                <div className="h-8 w-8 rounded-xl bg-[#F6F2EA] shrink-0" />
              </div>
            ))}
          </div>
        ) : vouchers.length === 0 ? (
          <EmptyState
            title="Belum ada voucher promo"
            description="Buat kode voucher pertama Anda di formulir di atas."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {vouchers.map((v) => (
              <div
                key={v.id}
                className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[#FDF2F2] px-2.5 py-1 text-xs font-extrabold text-[#790F13]">
                      <Tag className="h-3.5 w-3.5" />
                      {v.code}
                    </span>
                    <StatusBadge status={v.is_active ? 'TERSEDIA' : 'TIDAK_AKTIF'} />
                  </div>
                  <p className="text-sm font-extrabold text-[#261B19]">{v.title}</p>
                  <p className="text-xs text-[#5C4E4B]">
                    Diskon:{' '}
                    {v.discount_type === 'PERCENTAGE'
                      ? `${v.discount_value}%`
                      : formatRupiah(v.discount_value)}{' '}
                    · Min {v.min_duration_months} bln · Kuota {v.used_count}/{v.quota}
                  </p>
                </div>
                {v.is_active && (
                  <button
                    type="button"
                    disabled={!PROMO_FEATURE_ENABLED}
                    onClick={() => void handleDeactivate(v.id)}
                    className="rounded-xl border border-red-200 p-2 text-red-700 opacity-40 cursor-not-allowed"
                    title="Fitur promo belum diaktifkan"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
  );
}
