'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { EmptyState, ListRowSkeleton, StatGridSkeleton } from '@/components/ui/Primitives';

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

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  PERBAIKAN: 'Perbaikan & Maintenance',
  LISTRIK: 'Listrik',
  AIR: 'Air / PDAM',
  KEBERSIHAN: 'Kebersihan & Sampah',
  INTERNET: 'Internet / WiFi',
  PAJAK: 'Pajak & Retribusi',
  LAINNYA: 'Lainnya',
};

export default function PemilikPembukuanPage() {
  const { user } = useAuth();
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

  const selectedKostLabel = useMemo(() => {
    if (!filterKostId) return 'Semua Properti Kost';
    const match = kosts.find((k) => String(k.id) === String(filterKostId));
    return match?.name || `Kost #${filterKostId}`;
  }, [filterKostId, kosts]);

  const periodLabel = useMemo(() => {
    const monthText = filterMonth
      ? MONTH_NAMES[Number(filterMonth) - 1] || `Bulan ${filterMonth}`
      : 'Semua Bulan';
    const yearText = filterYear || 'Semua Tahun';
    return `${monthText} ${yearText}`.trim();
  }, [filterMonth, filterYear]);

  const expenseByCategory = useMemo(() => {
    const grouped = new Map<string, { category: string; count: number; total: number }>();
    for (const row of expenses) {
      const key = String(row.category || 'LAINNYA').toUpperCase();
      const prev = grouped.get(key) || { category: key, count: 0, total: 0 };
      prev.count += 1;
      prev.total += Number(row.amount || 0);
      grouped.set(key, prev);
    }
    return Array.from(grouped.values()).sort((a, b) => b.total - a.total);
  }, [expenses]);

  const handlePrintPdf = () => {
    const prevTitle = document.title;
    const safePeriod = periodLabel.replace(/\s+/g, '-');
    document.title = `Laporan-Pembukuan-CariKostKita-${safePeriod}`;
    window.print();
    window.setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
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
            disabled={loading}
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#790F13] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition disabled:opacity-50"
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
        <div className="space-y-6 print:hidden" aria-label="Memuat pembukuan keuangan">
          <StatGridSkeleton count={4} />
          <ListRowSkeleton rows={4} />
        </div>
      ) : (
        <>
          <div className="space-y-6 print:hidden">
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
          </div>

          {/* ===============================================================
              DEDICATED A4 FORMAL PDF / PRINT REPORT
             =============================================================== */}
          <section className="hidden print:block text-[#261B19] space-y-5">
            {/* Kop Laporan */}
            <header className="border-b-2 border-[#790F13] pb-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#790F13] text-xs font-extrabold text-white">
                    CK
                  </span>
                  <span className="text-base font-extrabold tracking-tight text-[#790F13]">
                    CariKostKita
                  </span>
                </div>
                <h2 className="text-lg font-extrabold uppercase tracking-wide text-[#261B19] pt-1">
                  Laporan Pembukuan Keuangan Properti
                </h2>
                <p className="text-xs text-[#5C4E4B]">
                  Ringkasan arus kas pemasukan sewa, tunggakan aktif, dan biaya operasional properti kost.
                </p>
              </div>

              <div className="text-right text-[11px] text-[#5C4E4B] space-y-0.5 shrink-0">
                <p>
                  <span className="font-bold text-[#261B19]">Pemilik:</span>{' '}
                  {user?.nama || 'Pemilik Kost'}
                </p>
                <p>
                  <span className="font-bold text-[#261B19]">Properti:</span>{' '}
                  {selectedKostLabel}
                </p>
                <p>
                  <span className="font-bold text-[#261B19]">Periode:</span>{' '}
                  {periodLabel}
                </p>
                <p>
                  <span className="font-bold text-[#261B19]">Dicetak:</span>{' '}
                  {new Date().toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </p>
              </div>
            </header>

            {/* Ringkasan Eksekutif */}
            <div className="print-avoid-break space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                1. Ringkasan Eksekutif Arus Kas
              </h3>
              <div className="grid grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#D8CEBF] bg-[#FCFAF5] p-3">
                  <p className="text-[10px] font-bold uppercase text-[#5C4E4B]">Pemasukan Lunas</p>
                  <p className="mt-1 text-sm font-extrabold text-emerald-800 tabular-nums">
                    {formatLedgerRupiah(summary?.total_income || 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#D8CEBF] bg-[#FCFAF5] p-3">
                  <p className="text-[10px] font-bold uppercase text-[#5C4E4B]">Tunggakan Aktif</p>
                  <p className="mt-1 text-sm font-extrabold text-amber-800 tabular-nums">
                    {formatLedgerRupiah(summary?.total_arrears || 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#D8CEBF] bg-[#FCFAF5] p-3">
                  <p className="text-[10px] font-bold uppercase text-[#5C4E4B]">Total Pengeluaran</p>
                  <p className="mt-1 text-sm font-extrabold text-red-800 tabular-nums">
                    {formatLedgerRupiah(summary?.total_expenses || 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#790F13]/40 bg-[#FDF2F2] p-3">
                  <p className="text-[10px] font-bold uppercase text-[#790F13]">
                    Laba Bersih ({summary?.occupancy_rate_pct ?? 0}% Okupansi)
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-[#790F13] tabular-nums">
                    {formatLedgerRupiah(summary?.net_profit || 0)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#5C4E4B]">
                Total kamar terisi:{' '}
                <strong className="text-[#261B19]">
                  {summary?.occupied_rooms ?? 0} dari {summary?.total_rooms ?? 0} kamar
                </strong>{' '}
                ({summary?.occupancy_rate_pct ?? 0}% tingkat hunian).
              </p>
            </div>

            {/* Rincian Per Properti */}
            {summary && summary.per_kost_breakdown.length > 0 && (
              <div className="print-avoid-break space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                  2. Rincian Kinerja Per Properti
                </h3>
                <table className="w-full border border-[#D8CEBF] text-[11px]">
                  <thead className="bg-[#790F13] text-white">
                    <tr>
                      <th className="border border-[#790F13] px-2.5 py-2 text-left font-bold">Properti Kost</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-center font-bold">Okupansi</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-right font-bold">Pemasukan</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-right font-bold">Tunggakan</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-right font-bold">Pengeluaran</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-right font-bold">Laba Bersih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.per_kost_breakdown.map((row) => (
                      <tr key={row.kost_id} className="even:bg-[#FCFAF5]">
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 font-bold">{row.kost_name}</td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-center tabular-nums">
                          {row.occupied_rooms}/{row.total_rooms}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right tabular-nums text-emerald-800">
                          {formatLedgerRupiah(row.income)}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right tabular-nums text-amber-800">
                          {formatLedgerRupiah(row.arrears)}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right tabular-nums text-red-800">
                          {formatLedgerRupiah(row.expenses)}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right font-extrabold tabular-nums text-[#790F13]">
                          {formatLedgerRupiah(row.net_profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#F6F2EA] font-extrabold">
                    <tr>
                      <td className="border border-[#D8CEBF] px-2.5 py-2">TOTAL</td>
                      <td className="border border-[#D8CEBF] px-2.5 py-2 text-center tabular-nums">
                        {summary.occupied_rooms}/{summary.total_rooms}
                      </td>
                      <td className="border border-[#D8CEBF] px-2.5 py-2 text-right tabular-nums text-emerald-800">
                        {formatLedgerRupiah(summary.total_income)}
                      </td>
                      <td className="border border-[#D8CEBF] px-2.5 py-2 text-right tabular-nums text-amber-800">
                        {formatLedgerRupiah(summary.total_arrears)}
                      </td>
                      <td className="border border-[#D8CEBF] px-2.5 py-2 text-right tabular-nums text-red-800">
                        {formatLedgerRupiah(summary.total_expenses)}
                      </td>
                      <td className="border border-[#D8CEBF] px-2.5 py-2 text-right tabular-nums text-[#790F13]">
                        {formatLedgerRupiah(summary.net_profit)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* Ringkasan Pengeluaran per Kategori */}
            {expenseByCategory.length > 0 && (
              <div className="print-avoid-break space-y-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                  3. Ringkasan Pengeluaran Per Kategori
                </h3>
                <table className="w-full border border-[#D8CEBF] text-[11px]">
                  <thead className="bg-[#F6F2EA] text-[#261B19]">
                    <tr>
                      <th className="border border-[#D8CEBF] px-2.5 py-1.5 text-left font-bold">Kategori</th>
                      <th className="border border-[#D8CEBF] px-2.5 py-1.5 text-center font-bold">Jumlah Transaksi</th>
                      <th className="border border-[#D8CEBF] px-2.5 py-1.5 text-right font-bold">Porsi</th>
                      <th className="border border-[#D8CEBF] px-2.5 py-1.5 text-right font-bold">Total Nominal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenseByCategory.map((cat) => {
                      const totalExp = summary?.total_expenses || expenses.reduce((s, r) => s + Number(r.amount || 0), 0);
                      const pct = totalExp > 0 ? Math.round((cat.total / totalExp) * 100) : 0;
                      return (
                        <tr key={cat.category} className="even:bg-[#FCFAF5]">
                          <td className="border border-[#E8E0D5] px-2.5 py-1.5 font-semibold">
                            {EXPENSE_CATEGORY_LABELS[cat.category] || cat.category}
                          </td>
                          <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-center tabular-nums">
                            {cat.count}
                          </td>
                          <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right tabular-nums">
                            {pct}%
                          </td>
                          <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right font-bold tabular-nums text-red-800">
                            {formatLedgerRupiah(cat.total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Tabel Rincian Transaksi Pengeluaran */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                {expenseByCategory.length > 0 ? '4.' : '3.'} Rincian Transaksi Pengeluaran
              </h3>
              {expenses.length === 0 ? (
                <p className="rounded-lg border border-[#E8E0D5] bg-[#FCFAF5] p-3 text-xs text-[#5C4E4B]">
                  Tidak ada catatan pengeluaran pada periode dan properti yang dipilih.
                </p>
              ) : (
                <table className="w-full border border-[#D8CEBF] text-[11px]">
                  <thead className="bg-[#790F13] text-white">
                    <tr>
                      <th className="border border-[#790F13] px-2 py-2 text-center font-bold w-8">No</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-left font-bold">Tanggal</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-left font-bold">Properti</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-left font-bold">Kategori</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-left font-bold">Keterangan</th>
                      <th className="border border-[#790F13] px-2.5 py-2 text-right font-bold">Nominal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.map((exp, idx) => (
                      <tr key={exp.id} className="even:bg-[#FCFAF5]">
                        <td className="border border-[#E8E0D5] px-2 py-1.5 text-center tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 tabular-nums whitespace-nowrap">
                          {exp.expense_date}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5">
                          {exp.kost_name || `Kost #${exp.kost_id}`}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 font-semibold">
                          {exp.category}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5">
                          <span className="font-bold">{exp.title}</span>
                          {exp.notes ? (
                            <span className="block text-[10px] text-[#5C4E4B]">{exp.notes}</span>
                          ) : null}
                        </td>
                        <td className="border border-[#E8E0D5] px-2.5 py-1.5 text-right font-bold tabular-nums text-red-800 whitespace-nowrap">
                          {formatLedgerRupiah(exp.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#F6F2EA] font-extrabold">
                    <tr>
                      <td colSpan={5} className="border border-[#D8CEBF] px-2.5 py-2 text-right">
                        TOTAL PENGELUARAN
                      </td>
                      <td className="border border-[#D8CEBF] px-2.5 py-2 text-right tabular-nums text-red-800 whitespace-nowrap">
                        {formatLedgerRupiah(expenses.reduce((acc, item) => acc + Number(item.amount || 0), 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            {/* Footer & Pengesahan */}
            <footer className="print-avoid-break pt-6 border-t border-[#E8E0D5] flex items-end justify-between text-[10px] text-[#5C4E4B]">
              <div className="max-w-sm space-y-1">
                <p className="font-bold text-[#261B19]">Catatan Sistem CariKostKita</p>
                <p>
                  Dokumen ini dihasilkan secara otomatis dari data pembukuan resmi pemilik di portal CariKostKita.
                </p>
              </div>
              <div className="text-center min-w-[160px]">
                <p>Disahkan oleh Pemilik Kost,</p>
                <div className="h-12" />
                <p className="font-extrabold text-[#261B19] border-t border-[#261B19] pt-1">
                  {user?.nama || 'Pemilik Properti'}
                </p>
              </div>
            </footer>
          </section>
        </>
      )}
    </div>
  );
}
