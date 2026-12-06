"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, CheckCircle2, Clock3, Flag, RefreshCw, User, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { ActionDropdown, Badge, DangerButton, DataTable, EmptyState, ErrorState, GhostButton, Modal, Panel, PanelTitle, PrimaryButton, SkeletonTable, Td, TextArea, useToast } from "../ui";

const TABS = [
  ["BARU", "Laporan Baru"],
  ["DITINJAU", "Sedang Ditinjau"],
  ["SELESAI", "Selesai Ditindak"],
  ["DITOLAK", "Ditolak"],
];
const formatDateTime = (value) => value
  ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

export function FastApiReportQueueView() {
  const [status, setStatus] = useState("BARU");
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [action, setAction] = useState(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const requestId = useRef(0);
  const toast = useToast();

  const load = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const result = await api(`fastapi-reports?status=${status}&page=${page}&page_size=100`);
      if (!Array.isArray(result.data) || typeof result.pagination?.has_more !== "boolean") {
        throw new Error("Respons paginasi antrean laporan tidak valid.");
      }
      if (result.pagination.has_more && result.data.length === 0) {
        throw new Error("API menandai antrean berlanjut tetapi halaman ini kosong.");
      }
      if (activeRequest === requestId.current) {
        setReports(result.data);
        setHasMore(result.pagination.has_more);
      }
    } catch (err) {
      if (activeRequest === requestId.current) {
        setError(err.message || "Antrean laporan tidak dapat dimuat.");
      }
    } finally {
      if (activeRequest === requestId.current) setLoading(false);
    }
  }, [status, page]);

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, [load]);

  const submit = async () => {
    if (!action) return;
    setSaving(true);
    try {
      await api(`fastapi-reports/${action.report.id}`, {
        method: "PATCH",
        body: { status: action.status, admin_action: note.trim() || null },
      });
      toast("Keputusan laporan tersimpan.");
      setAction(null);
      setNote("");
      await load();
    } catch (err) {
      toast(err.message || "Keputusan tidak dapat disimpan.", "error");
    } finally {
      setSaving(false);
    }
  };

  const buildReportActions = (report) => [
    {
      label: "Tandai Sedang Ditinjau",
      description: "Ubah status ke tahap investigasi",
      icon: Flag,
      tone: "info",
      hidden: report.status === "DITINJAU",
      onClick: () => { setAction({ report, status: "DITINJAU" }); setNote(""); },
    },
    {
      label: "Selesaikan Laporan",
      description: "Tandai keluhan telah ditindaklanjuti",
      icon: CheckCircle2,
      tone: "success",
      hidden: report.status === "SELESAI",
      onClick: () => { setAction({ report, status: "SELESAI" }); setNote(""); },
    },
    {
      label: "Tolak Laporan",
      description: "Laporan tidak valid / tanpa bukti",
      icon: XCircle,
      tone: "danger",
      dividerBefore: true,
      hidden: report.status === "DITOLAK",
      onClick: () => { setAction({ report, status: "DITOLAK" }); setNote(""); },
    },
  ];

  return (
    <div className="grid gap-5">
      <Panel>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <PanelTitle eyebrow="Moderasi Keluhan" title="Laporan Pelanggaran Kost" />
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Tinjau dan tindak lanjuti laporan keluhan pengguna atau indikasi ketidaksesuaian informasi listing kost.
            </p>
          </div>
          <PrimaryButton onClick={load} disabled={loading} className="w-auto self-start sm:self-auto shrink-0">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> <span>Perbarui Data</span>
          </PrimaryButton>
        </div>
        <div className="mt-4 flex overflow-x-auto gap-2 pb-1 scrollbar-none touch-pan-x [-webkit-overflow-scrolling:touch]" role="tablist" aria-label="Status laporan">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={status === key}
              onClick={() => { setPage(1); setStatus(key); }}
              className={`rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-extrabold shrink-0 transition ${
                status === key
                  ? "border-maroon bg-maroon text-[#EEEAD7] shadow-2xs"
                  : "border-line bg-paper text-muted hover:bg-field hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </Panel>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading ? (
        <SkeletonTable rows={5} cols={6} />
      ) : reports.length === 0 ? (
        <Panel>
          <EmptyState title="Tidak Ada Laporan" message="Belum ada laporan pengguna pada status ini." />
          {page > 1 && (
            <div className="mt-4 flex justify-center">
              <GhostButton onClick={() => setPage((current) => Math.max(1, current - 1))}>
                Kembali ke halaman sebelumnya
              </GhostButton>
            </div>
          )}
        </Panel>
      ) : (
        <Panel className="p-0 overflow-hidden">
          {/* Desktop Next.js Table View */}
          <div className="hidden lg:block">
            <DataTable
              framed={false}
              headers={[
                "Properti Kost & Pelapor",
                "Kategori & Deskripsi Keluhan",
                "Catatan Moderasi",
                "Waktu Laporan",
                "Status",
                { title: "Aksi", align: "text-right", className: "w-32" },
              ]}
            >
              {reports.map((report) => (
                <tr key={report.id}>
                  <Td className="max-w-[240px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-extrabold text-ink">
                        <Building2 size={14} className="shrink-0 text-maroon" />
                        <span className="truncate">{report.kost_name || "Properti Kost"}</span>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted truncate">
                        <User size={12} /> {report.reporter_name || "Pengguna Pencari Kost"}
                      </p>
                    </div>
                  </Td>
                  <Td className="max-w-[320px]">
                    <span className="inline-block rounded bg-field px-2 py-0.5 text-[11px] font-extrabold text-accent">
                      {report.reason || "Keluhan Pengguna"}
                    </span>
                    <p className="mt-1 text-xs text-ink leading-relaxed whitespace-pre-wrap">
                      {report.description || "Tidak ada deskripsi tambahan."}
                    </p>
                  </Td>
                  <Td className="max-w-[200px]">
                    {report.admin_action ? (
                      <p className="text-xs text-ink">{report.admin_action}</p>
                    ) : (
                      <span className="text-xs text-muted italic">Belum ada catatan</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock3 size={13} /> {formatDateTime(report.created_at)}
                    </span>
                  </Td>
                  <Td>
                    <Badge status={report.status} />
                  </Td>
                  <Td align="right">
                    <ActionDropdown items={buildReportActions(report)} />
                  </Td>
                </tr>
              ))}
            </DataTable>
          </div>

          {/* Mobile Card View */}
          <div className="grid divide-y divide-line lg:hidden">
            {reports.map((report) => (
              <div key={report.id} className="p-4 space-y-3 hover:bg-field/30 transition">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-ink truncate">
                      {report.kost_name || "Properti Kost Dilaporkan"}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted truncate">
                      Pelapor: {report.reporter_name || "Pengguna Terdaftar"}
                    </p>
                  </div>
                  <Badge status={report.status} size="sm" />
                </div>

                <div className="rounded-xl border border-line bg-field/50 p-3">
                  <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-accent">
                    {report.reason || "Detail Keluhan"}
                  </p>
                  <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink">
                    {report.description || "Tidak ada deskripsi tambahan."}
                  </p>
                </div>

                {report.admin_action && (
                  <p className="text-xs text-muted">
                    <strong className="text-ink">Catatan Moderasi:</strong> {report.admin_action}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                    <Clock3 size={12} /> {formatDateTime(report.created_at)}
                  </span>
                  <ActionDropdown items={buildReportActions(report)} />
                </div>
              </div>
            ))}
          </div>

          <nav className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-line px-5 py-4" aria-label="Halaman antrean laporan">
            <span className="text-xs text-muted text-center sm:text-left" aria-live="polite">
              Halaman {page} · {reports.length} laporan ditampilkan
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={loading || page === 1}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-paper px-3 text-xs font-bold text-ink hover:bg-track disabled:opacity-40 transition"
              >
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => current + 1)}
                disabled={loading || !hasMore}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-line bg-paper px-3 text-xs font-bold text-ink hover:bg-track disabled:opacity-40 transition"
              >
                <span>Berikutnya</span>
              </button>
            </div>
          </nav>
        </Panel>
      )}

      {action && (
        <Modal
          open={Boolean(action)}
          onClose={saving ? undefined : () => setAction(null)}
          title="Konfirmasi Keputusan Laporan"
          maxWidth="max-w-lg"
          footer={
            <>
              <GhostButton disabled={saving} onClick={() => setAction(null)}>
                Batal
              </GhostButton>
              {action.status === "DITOLAK" ? (
                <DangerButton loading={saving} onClick={submit}>
                  Tolak Laporan
                </DangerButton>
              ) : (
                <PrimaryButton loading={saving} onClick={submit}>
                  Simpan Keputusan
                </PrimaryButton>
              )}
            </>
          }
        >
          <p className="text-sm leading-relaxed text-muted">
            Status laporan pada properti <strong className="text-ink">{action.report.kost_name || "Kost"}</strong> akan diubah menjadi <strong className="text-ink">{TABS.find(([key]) => key === action.status)?.[1] || action.status}</strong>.
          </p>
          <div className="mt-4">
            <TextArea
              label="Catatan tindakan moderasi (opsional)"
              rows={4}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={1000}
              hint="Catatan ini disimpan ke riwayat audit moderasi laporan."
            />
          </div>
        </Modal>
      )}
    </div>
  );
}
