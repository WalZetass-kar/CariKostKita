"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CheckCircle2, Clock3, ExternalLink, ReceiptText, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { Badge, ErrorState, GhostButton, Panel, PanelTitle, SkeletonCard } from "../ui";

const formatRupiah = (val) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(val || 0));

const STATUS_BADGE = {
  LUNAS: "bg-emerald-50 text-emerald-700 border-emerald-200",
  MENUNGGU_VERIFIKASI: "bg-amber-50 text-amber-700 border-amber-200",
  MENUNGGU_PEMBAYARAN: "bg-blue-50 text-blue-700 border-blue-200",
  MENUNGGU_KONFIRMASI: "bg-slate-100 text-slate-700 border-slate-200",
  BELUM_BAYAR: "bg-orange-50 text-orange-700 border-orange-200",
  DITOLAK: "bg-rose-50 text-rose-700 border-rose-200",
  DIBATALKAN: "bg-slate-100 text-slate-500 border-slate-200",
};

export function FastApiTransactionsView() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("bookings");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api("fastapi-transactions");
      setData(res.data || null);
    } catch (err) {
      setData(null);
      setError(err.message || "Gagal memuat data transaksi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const summary = data?.summary || {};
  const bookings = data?.bookings || [];
  const invoices = data?.invoices || [];

  return (
    <div className="grid gap-4 sm:gap-5">
      <Panel className="p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <PanelTitle eyebrow="Keuangan & Transaksi" title="Pengawasan Booking & Tagihan Platform" />
            <p className="mt-1 text-sm text-slate-500">
              Pantau pengajuan sewa, verifikasi bukti transfer manual, dan total pendapatan terverifikasi.
            </p>
          </div>
          <GhostButton onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Muat Ulang
          </GhostButton>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Booking</span>
              <ReceiptText className="h-4 w-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{summary.total_bookings ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500">{summary.pending_bookings ?? 0} menunggu konfirmasi pemilik</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Booking Lunas / Aktif</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700">{summary.lunas_bookings ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500">Penghuni aktif terverifikasi</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Menunggu Verifikasi Bukti</span>
              <Clock3 className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-700">{summary.pending_verification_invoices ?? 0}</p>
            <p className="mt-1 text-xs text-slate-500">Dari {summary.total_invoices ?? 0} total invoice</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Total Transaksi Lunas</span>
              <Banknote className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">{formatRupiah(summary.total_verified_revenue)}</p>
            <p className="mt-1 text-xs text-slate-500">Akumulasi tagihan berstatus LUNAS</p>
          </div>
        </div>
      </Panel>

      {error ? (
        <ErrorState title="Gagal Memuat Transaksi" message={error} onRetry={load} />
      ) : loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <Panel className="p-4 sm:p-6">
          <div className="mb-4 flex gap-2 border-b border-slate-200 pb-3">
            <button
              type="button"
              onClick={() => setTab("bookings")}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                tab === "bookings" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Daftar Booking ({bookings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("invoices")}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                tab === "invoices" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Daftar Tagihan &amp; Bukti ({invoices.length})
            </button>
          </div>

          {tab === "bookings" ? (
            bookings.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">Belum ada pengajuan booking tercatat.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2.5 pr-4">Kost / Kamar</th>
                      <th className="py-2.5 pr-4">Pemesan</th>
                      <th className="py-2.5 pr-4">Check-in</th>
                      <th className="py-2.5 pr-4">Total</th>
                      <th className="py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {b.nama_kost || `Kost #${b.kost_id}`}
                          {b.nama_kamar ? <span className="block text-xs text-slate-500">{b.nama_kamar}</span> : null}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{b.nama_pencari || `User #${b.pencari_id}`}</td>
                        <td className="py-3 pr-4 text-slate-600">{b.check_in_date} ({b.duration_months} bln)</td>
                        <td className="py-3 pr-4 font-semibold text-slate-900">{formatRupiah(b.total_amount)}</td>
                        <td className="py-3">
                          <Badge className={STATUS_BADGE[b.status] || "bg-slate-100 text-slate-700"}>{b.status}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : invoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Belum ada tagihan tercatat.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 pr-4">No. Invoice</th>
                    <th className="py-2.5 pr-4">Kost / Pemesan</th>
                    <th className="py-2.5 pr-4">Nominal</th>
                    <th className="py-2.5 pr-4">Bukti Transfer</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">{inv.invoice_number}</td>
                      <td className="py-3 pr-4 text-slate-700">
                        {inv.nama_kost || `Kost #${inv.kost_id}`}
                        <span className="block text-xs text-slate-500">{inv.nama_pencari || `User #${inv.pencari_id}`}</span>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-slate-900">{formatRupiah(inv.amount)}</td>
                      <td className="py-3 pr-4">
                        {inv.payment_proof_url ? (
                          <a
                            href={inv.payment_proof_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                          >
                            Lihat Bukti <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">Belum diunggah</span>
                        )}
                      </td>
                      <td className="py-3">
                        <Badge className={STATUS_BADGE[inv.status] || "bg-slate-100 text-slate-700"}>{inv.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
