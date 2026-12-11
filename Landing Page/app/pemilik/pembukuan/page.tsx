'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Plus,
  Printer,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner } from '@/components/ui/Primitives';

function formatLedgerRupiah(amount?: number | null): string {
  const numeric = Number(amount ?? 0);
  const safe = Number.isFinite(numeric) ? numeric : 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(safe);
}

interface OwnerKostOption {
  id: number;
  name: string;
}

interface KostBreakdown {
  kost_id: number;
  kost_name: string;
  total_rooms: number;
  occupied_rooms: number;
  income: number;
  arrears: number;
  expenses: number;
  net_profit: number;
}

interface LedgerSummary {
  total_income: number;
  total_arrears: number;
  total_expenses: number;
  net_profit: number;
  total_rooms: number;
  occupied_rooms: number;
  occupancy_rate_pct: number;
  per_kost_breakdown: KostBreakdown[];
}

interface ExpenseRow {
  id: number;
  kost_id: number;
  kost_name?: string | null;
  ticket_id?: number | null;
  category: string;
  title: string;
  amount: number;
  expense_date: string;
  notes?: string | null;
}

export default function PemilikPembukuanPage() {
  const { toast } = useToast();
  const [kosts, setKosts] = useState<OwnerKostOption[]>([]);
  const [filterKostId, setFilterKostId] = useState('');
  const [filterYear, setFilterYear] = useState(String(new Date().getFullYear()));
  const [filterMonth, setFilterMonth] = useState('');

  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [expKostId, setExpKostId] = useState('');
  const [expCategory, setExpCategory] = useState('PERBAIKAN');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expTicketId, setExpTicketId] = useState('');
  const [expNotes, setExpNotes] = useState('');

  const buildQuery = useCallback(() => {
    const p = new URLSearchParams();
    if (filterKostId) p.set('kost_id', filterKostId);
    if (filterYear) p.set('year', filterYear);
    if (filterMonth) p.set('month', filterMonth);
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }, [filterKostId, filterYear, filterMonth]);

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery();
      const [kRes, sRes, eRes] = await Promise.all([
        bffFetch<{ data: OwnerKostOption[] }>('/api/bff/api/v1/me/owner-kosts'),
        bffFetch<{ data: LedgerSummary }>(`/api/bff/api/v1/owner/ledger/summary${qs}`),
        bffFetch<{ data: ExpenseRow[] }>(`/api/bff/api/v1/owner/ledger/expenses${qs}`),
      ]);
      const kList = Array.isArray(kRes.data) ? kRes.data : [];
      setKosts(kList);
      if (!expKostId && kList.length > 0) setExpKostId(String(kList[0].id));
      setSummary(sRes.data || null);
      setExpenses(Array.isArray(eRes.data) ? eRes.data : []);
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal memuat pembukuan',
      });
    } finally {
      setLoading(false);
    }
  }, [buildQuery, expKostId, toast]);

  useEffect(() => {
    void loadLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKostId, filterYear, filterMonth]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expKostId) {
      toast({ kind: 'error', title: 'Pilih properti kost terlebih dahulu' });
      return;
    }
    setSubmitting(true);
    try {
      await bffFetch('/api/bff/api/v1/owner/ledger/expenses', {
        method: 'POST',
        body: JSON.stringify({
          kost_id: Number(expKostId),
          ticket_id: expTicketId ? Number(expTicketId) : null,
          category: expCategory,
          title: expTitle.trim(),
          amount: Number(expAmount),
          expense_date: expDate,
          notes: expNotes.trim() || null,
        }),
      });
      toast({ kind: 'success', title: 'Pengeluaran berhasil dicatat' });
      setExpTitle('');
      setExpAmount('');
      setExpTicketId('');
      setExpNotes('');
      void loadLedger();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal mencatat pengeluaran',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/owner/ledger/expenses/${id}`, { method: 'DELETE' });
      toast({ kind: 'success', title: 'Catatan pengeluaran dihapus' });
      void loadLedger();
    } catch (err) {
      toast({
        kind: 'error',
        title: err instanceof ApiClientError ? err.message : 'Gagal menghapus catatan',
      });
    }
  };

  const exportCsvUrl = `/api/bff/api/v1/owner/ledger/export${buildQuery()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">
            Pembukuan Keuangan Pemilik
          </h1>
          <p className="text-sm text-[#5C4E4B]">
            Pantau arus kas pemasukan, tunggakan, biaya perbaikan, dan ekspor laporan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <a
            href={exportCsvUrl}
            download="pembukuan-carikostkita.csv"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-3.5 py-2 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
          >
            <Download className="h-4 w-4" />
            Ekspor CSV
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#790F13] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
          >
            <Printer className="h-4 w-4" />
            Cetak / PDF
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-[#E8E0D5] bg-white p-4 print:hidden">
        <select
          value={filterKostId}
          onChange={(e) => setFilterKostId(e.target.value)}
          className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm font-semibold"
        >
          <option value="">Semua Properti Kost</option>
          {kosts.map((k) => (
            <option key={k.id} value={k.id}>
              {k.name}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={2020}
          max={2100}
          value={filterYear}
          onChange={(e) => setFilterYear(e.target.value)}
          placeholder="Tahun"
          className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm font-semibold"
        />

        <select
          value={filterMonth}
          onChange={(e) => setFilterMonth(e.target.value)}
          className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm font-semibold"
        >
          <option value="">Semua Bulan</option>
          {[
            'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
          ].map((mName, idx) => (
            <option key={mName} value={idx + 1}>
              {mName}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Menghitung arus kas properti..." />
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-[#5C4E4B]">
                <span>Pemasukan Lunas</span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="text-xl font-extrabold text-emerald-700 tabular-nums">
                {formatLedgerRupiah(summary?.total_income || 0)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-[#5C4E4B]">
                <span>Tunggakan Aktif</span>
                <Wallet className="h-4 w-4 text-amber-600" />
              </div>
              <p className="text-xl font-extrabold text-amber-700 tabular-nums">
                {formatLedgerRupiah(summary?.total_arrears || 0)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-[#5C4E4B]">
                <span>Pengeluaran</span>
                <TrendingDown className="h-4 w-4 text-red-600" />
              </div>
              <p className="text-xl font-extrabold text-red-700 tabular-nums">
                {formatLedgerRupiah(summary?.total_expenses || 0)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#790F13]/30 bg-[#FDF2F2] p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-bold text-[#790F13]">
                <span>Laba Bersih</span>
                <span>Okupansi {summary?.occupancy_rate_pct ?? 0}%</span>
              </div>
              <p className="text-xl font-extrabold text-[#790F13] tabular-nums">
                {formatLedgerRupiah(summary?.net_profit || 0)}
              </p>
            </div>
          </div>

          {/* Per Kost Breakdown */}
          {summary && summary.per_kost_breakdown.length > 0 && (
            <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FCFAF5] border-b border-[#E8E0D5] text-[#5C4E4B]">
                  <tr>
                    <th className="px-4 py-3 font-extrabold">Properti Kost</th>
                    <th className="px-4 py-3 font-extrabold">Okupansi</th>
                    <th className="px-4 py-3 font-extrabold">Pemasukan</th>
                    <th className="px-4 py-3 font-extrabold">Tunggakan</th>
                    <th className="px-4 py-3 font-extrabold">Pengeluaran</th>
                    <th className="px-4 py-3 font-extrabold">Laba Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E0D5]">
                  {summary.per_kost_breakdown.map((row) => (
                    <tr key={row.kost_id}>
                      <td className="px-4 py-3 font-bold text-[#261B19]">{row.kost_name}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {row.occupied_rooms}/{row.total_rooms} kamar
                      </td>
                      <td className="px-4 py-3 font-bold text-emerald-700 tabular-nums">
                        {formatLedgerRupiah(row.income)}
                      </td>
                      <td className="px-4 py-3 text-amber-700 tabular-nums">
                        {formatLedgerRupiah(row.arrears)}
                      </td>
                      <td className="px-4 py-3 text-red-700 tabular-nums">
                        {formatLedgerRupiah(row.expenses)}
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#790F13] tabular-nums">
                        {formatLedgerRupiah(row.net_profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Add Expense Form */}
          <form
            onSubmit={handleAddExpense}
            className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-4 print:hidden"
          >
            <div className="flex items-center gap-2 text-sm font-extrabold text-[#790F13]">
              <Plus className="h-4 w-4" />
              <span>Catat Pengeluaran Operasional / Perbaikan</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={expKostId}
                onChange={(e) => setExpKostId(e.target.value)}
                className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              >
                {kosts.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>

              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              >
                <option value="PERBAIKAN">Perbaikan &amp; Maintenance</option>
                <option value="LISTRIK">Listrik</option>
                <option value="AIR">Air / PDAM</option>
                <option value="KEBERSIHAN">Kebersihan &amp; Sampah</option>
                <option value="INTERNET">Internet / WiFi</option>
                <option value="PAJAK">Pajak &amp; Retribusi</option>
                <option value="LAINNYA">Lainnya</option>
              </select>

              <input
                type="date"
                required
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="Judul (mis. Perbaikan AC Kamar 02)"
                className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              />
              <input
                type="number"
                min={1000}
                required
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="Nominal (Rp)"
                className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              />
              <input
                type="number"
                min={1}
                value={expTicketId}
                onChange={(e) => setExpTicketId(e.target.value)}
                placeholder="ID Tiket Komplain (Opsional)"
                className="h-10 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
              />
            </div>

            <input
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Catatan tambahan (opsional)"
              className="h-10 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"
            />

            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#790F13] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Pengeluaran'}
            </button>
          </form>

          {/* Expenses History */}
          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-[#261B19]">Riwayat Pengeluaran</h2>
            {expenses.length === 0 ? (
              <EmptyState
                title="Belum ada catatan pengeluaran"
                description="Catat biaya listrik, air, atau perbaikan kamar di formulir di atas."
              />
            ) : (
              <div className="space-y-2.5">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-2xl border border-[#E8E0D5] bg-white p-4 flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5 text-[11px] font-extrabold text-[#790F13]">
                          {exp.category}
                        </span>
                        <span className="text-xs text-[#6A5D5A]">{exp.expense_date}</span>
                        {exp.kost_name && (
                          <span className="text-xs font-semibold text-[#5C4E4B]">
                            · {exp.kost_name}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-extrabold text-[#261B19]">{exp.title}</p>
                      {exp.notes && <p className="text-xs text-[#6A5D5A]">{exp.notes}</p>}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-extrabold text-red-700 tabular-nums">
                        -{formatLedgerRupiah(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleDeleteExpense(exp.id)}
                        className="rounded-xl border border-red-200 p-2 text-red-700 hover:bg-red-50 transition print:hidden"
                        title="Hapus catatan"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
