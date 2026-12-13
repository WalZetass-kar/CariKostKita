'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Plus, Receipt, Save, Trash2 } from 'lucide-react';
import type {
  InvoiceItem,
  InvoiceLineItem,
  InvoiceLineItemType,
  InvoiceLineItemsResponse,
  KostFeeComponent,
} from '@/lib/types';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { formatRupiah } from '@/lib/slug';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/providers/AppProviders';

interface DraftLine {
  fee_component_id?: number | null;
  item_type: InvoiceLineItemType;
  description: string;
  quantity: number;
  unit_price: number;
  notes?: string;
}

export function InvoiceLineItemsModal({
  invoice,
  editable = false,
  onClose,
  onSaved,
}: {
  invoice: InvoiceItem | null;
  editable?: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingTemplate, setLoadingTemplate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState<InvoiceLineItemsResponse | null>(null);
  const [drafts, setDrafts] = useState<DraftLine[]>([]);

  const canEdit =
    editable &&
    invoice &&
    ['BELUM_BAYAR', 'DITOLAK'].includes(String(invoice.status || '').toUpperCase());

  const loadItems = useCallback(async () => {
    if (!invoice) return;
    setLoading(true);
    try {
      const res = await bffFetch<InvoiceLineItemsResponse>(
        `/api/bff/api/v1/invoices/${invoice.id}/line-items`
      );
      setDetail(res);
      if (Array.isArray(res.data) && res.data.length > 0) {
        setDrafts(
          res.data.map((item: InvoiceLineItem) => ({
            item_type: item.item_type,
            description: item.description,
            quantity: Number(item.quantity || 1),
            unit_price: Number(item.unit_price || 0),
            notes: item.notes || '',
          }))
        );
      } else {
        setDrafts([
          {
            item_type: 'BASE_RENT',
            description: `Sewa Kamar ${invoice.nama_kost || ''}`.trim(),
            quantity: 1,
            unit_price: Number(invoice.amount || 0),
            notes: '',
          },
        ]);
      }
    } catch {
      setDetail(null);
      setDrafts([]);
    } finally {
      setLoading(false);
    }
  }, [invoice]);

  useEffect(() => {
    if (invoice) {
      void loadItems();
    }
  }, [invoice, loadItems]);

  const draftSubtotal = drafts.reduce(
    (sum, item) => sum + Math.max(0, Number(item.quantity || 0)) * Math.max(0, Number(item.unit_price || 0)),
    0
  );
  const discountAmount = Number(detail?.discount_amount || 0);
  const projectedTotal = Math.max(0, Math.round(draftSubtotal - discountAmount));

  const handleLoadFromKostFees = async () => {
    if (!invoice || !canEdit) return;
    setLoadingTemplate(true);
    try {
      const res = await bffFetch<{ data: KostFeeComponent[] }>(
        `/api/bff/api/v1/owner/kosts/${invoice.kost_id}/fees`
      );
      const fees = Array.isArray(res?.data)
        ? res.data.filter((f) => f.is_active && f.billing_type !== 'INCLUDED')
        : [];
      if (fees.length === 0) {
        toast({ title: 'Belum ada komponen biaya aktif pada kost ini', kind: 'info' });
        return;
      }
      const existingBase =
        drafts.find((d) => d.item_type === 'BASE_RENT') || {
          item_type: 'BASE_RENT' as InvoiceLineItemType,
          description: `Sewa Kamar ${invoice.nama_kost || ''}`.trim(),
          quantity: 1,
          unit_price: Number(invoice.amount || 0),
          notes: '',
        };
      const feeLines: DraftLine[] = fees.map((f) => ({
        fee_component_id: f.id,
        item_type: 'UTILITY',
        description: f.name,
        quantity: 1,
        unit_price: Number(f.amount || 0),
        notes: f.unit_label || '',
      }));
      setDrafts([existingBase, ...feeLines]);
      toast({ title: `${feeLines.length} komponen utilitas kost dimuat ke tagihan`, kind: 'success' });
    } catch {
      toast({ title: 'Gagal memuat komponen biaya kost', kind: 'error' });
    } finally {
      setLoadingTemplate(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice || !canEdit) return;
    const cleaned = drafts.filter((d) => d.description.trim().length >= 2);
    if (cleaned.length === 0) {
      toast({ title: 'Minimal isi 1 baris rincian tagihan', kind: 'error' });
      return;
    }
    setSaving(true);
    try {
      await bffFetch(`/api/bff/api/v1/invoices/${invoice.id}/line-items`, {
        method: 'PUT',
        body: JSON.stringify({
          items: cleaned.map((d) => ({
            fee_component_id: d.fee_component_id ?? null,
            item_type: d.item_type,
            description: d.description.trim(),
            quantity: Math.max(0.01, Number(d.quantity || 1)),
            unit_price: Math.max(0, Number(d.unit_price || 0)),
            notes: d.notes?.trim() || null,
          })),
        }),
      });
      toast({ title: 'Rincian tagihan disimpan & total invoice disinkronkan', kind: 'success' });
      onSaved?.();
      onClose();
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan rincian tagihan',
        kind: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(invoice)}
      onClose={onClose}
      title={canEdit ? 'Atur Rincian Item Tagihan' : 'Rincian Item Tagihan'}
      subtitle={invoice?.invoice_number}
    >
      {loading ? (
        <p className="text-xs text-[#6A5D5A]">Memuat rincian tagihan...</p>
      ) : canEdit ? (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
            {drafts.map((row, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={row.item_type}
                    onChange={(e) =>
                      setDrafts((prev) =>
                        prev.map((it, i) =>
                          i === idx ? { ...it, item_type: e.target.value as InvoiceLineItemType } : it
                        )
                      )
                    }
                    className="rounded-lg border border-[#D8CEBF] bg-white px-2 py-1 text-[11px] font-bold text-[#261B19]"
                  >
                    <option value="BASE_RENT">Sewa Kamar</option>
                    <option value="UTILITY">Utilitas (Listrik/Air/dll)</option>
                    <option value="DEPOSIT">Deposit</option>
                    <option value="OTHER">Lainnya</option>
                  </select>
                  {drafts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== idx))}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={row.description}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((it, i) => (i === idx ? { ...it, description: e.target.value } : it))
                    )
                  }
                  placeholder="Deskripsi item (mis. Listrik Token, Air, Sampah)"
                  className="w-full min-h-[38px] rounded-lg border border-[#D8CEBF] bg-white px-3 text-xs text-[#261B19]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[10px] font-bold text-[#6A5D5A]">Qty</span>
                    <input
                      type="number"
                      min={0.1}
                      step={0.5}
                      value={row.quantity}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, quantity: Number(e.target.value || 1) } : it
                          )
                        )
                      }
                      className="w-full min-h-[36px] rounded-lg border border-[#D8CEBF] bg-white px-2.5 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <span className="block text-[10px] font-bold text-[#6A5D5A]">Harga Satuan (Rp)</span>
                    <input
                      type="number"
                      min={0}
                      step={5000}
                      value={row.unit_price}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, unit_price: Number(e.target.value || 0) } : it
                          )
                        )
                      }
                      className="w-full min-h-[36px] rounded-lg border border-[#D8CEBF] bg-white px-2.5 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setDrafts((prev) => [
                  ...prev,
                  { item_type: 'UTILITY', description: '', quantity: 1, unit_price: 0, notes: '' },
                ])
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-3 py-1.5 text-xs font-extrabold text-[#790F13]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Baris Utilitas / Item
            </button>
            <button
              type="button"
              disabled={loadingTemplate}
              onClick={() => void handleLoadFromKostFees()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8C589] bg-[#FCF6EC] px-3 py-1.5 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2] disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {loadingTemplate ? 'Memuat...' : 'Muat dari Komponen Biaya Kost'}
            </button>
          </div>

          <div className="rounded-xl border border-[#E8C589] bg-[#FCF6EC] p-3.5 space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-[#5C4E4B]">Subtotal Item</span>
              <span className="font-bold tabular-nums">{formatRupiah(draftSubtotal)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-800">
                <span>Diskon Voucher ({detail?.voucher_code || 'Promo'})</span>
                <span className="font-bold tabular-nums">-{formatRupiah(discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E8C589]/70 pt-1.5 text-sm font-extrabold text-[#790F13]">
              <span>Total Tagihan Tersinkron</span>
              <span className="tabular-nums">{formatRupiah(projectedTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E0A0D] disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Rincian & Sinkronkan Total'}
          </button>
        </form>
      ) : (
        <div className="space-y-3">
          {!detail || detail.is_legacy_invoice || detail.data.length === 0 ? (
            <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#261B19]">
                <Receipt className="h-4 w-4 text-[#790F13]" />
                Tagihan Paket Standar
              </p>
              <p className="text-xs text-[#5C4E4B]">
                Tagihan ini belum dipecah per komponen utilitas. Nominal total tagihan adalah{' '}
                <strong className="text-[#790F13]">{formatRupiah(invoice?.amount)}</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {detail.data.map((item, idx) => (
                <div
                  key={item.id ?? idx}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-[#261B19]">{item.description}</p>
                    <p className="text-[11px] text-[#6A5D5A]">
                      {item.quantity} x {formatRupiah(item.unit_price)}
                    </p>
                  </div>
                  <span className="font-extrabold text-[#790F13] tabular-nums shrink-0">
                    {formatRupiah(item.amount)}
                  </span>
                </div>
              ))}
              {detail.discount_amount > 0 && (
                <div className="flex items-center justify-between text-xs font-bold text-emerald-800 px-1">
                  <span>Diskon Voucher ({detail.voucher_code || 'Promo'})</span>
                  <span>-{formatRupiah(detail.discount_amount)}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-[#E8E0D5] pt-2.5 px-1 text-sm font-extrabold text-[#790F13]">
                <span>Total Tagihan</span>
                <span className="tabular-nums">{formatRupiah(detail.invoice_amount)}</span>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
