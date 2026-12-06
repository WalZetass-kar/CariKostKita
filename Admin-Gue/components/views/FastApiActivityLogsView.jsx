"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock3, RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { Badge, DataTable, EmptyState, ErrorState, Panel, PanelTitle, PrimaryButton, SkeletonTable, Td } from "../ui";

const PAGE_SIZE = 100;

export function FastApiActivityLogsView() {
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [visibleCount, setVisibleCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const activeRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const result = await api(`fastapi-activity-logs?page=${page}&page_size=${PAGE_SIZE}`);
      if (!Array.isArray(result.data) || typeof result.pagination?.has_more !== "boolean") {
        throw new Error("Respons paginasi audit log tidak valid.");
      }
      if (result.pagination.has_more && result.data.length === 0) {
        throw new Error("API menandai audit log berlanjut tetapi halaman ini kosong.");
      }
      if (activeRequest === requestId.current) {
        setLogs(result.data);
        setHasMore(result.pagination.has_more);
        setVisibleCount(Number.isInteger(result.pagination.count) ? result.pagination.count : null);
      }
    } catch (err) {
      if (activeRequest === requestId.current) setError(err.message || "Audit log FastAPI tidak dapat dimuat.");
    } finally {
      if (activeRequest === requestId.current) setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, [load]);

  return (
    <div className="grid gap-4">
      <Panel>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <PanelTitle eyebrow="Keamanan" title="Audit Log Aktivitas" />
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Riwayat seluruh aktivitas administratif dan perubahan data penting yang tercatat secara terverifikasi.
            </p>
          </div>
          <PrimaryButton onClick={load} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Perbarui
          </PrimaryButton>
        </div>
      </Panel>

      {error ? <ErrorState message={error} onRetry={load} /> : loading ? <SkeletonTable rows={5} cols={3} /> : logs.length === 0 ? (
        <>
          <EmptyState title="Belum ada log FastAPI" message="Tidak ada catatan aktivitas yang terlihat melalui RLS untuk akun ini." />
          {page > 1 && <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="min-h-10 justify-self-start rounded-lg border border-line px-3 text-sm text-ink">
            Kembali ke halaman sebelumnya
          </button>}
        </>
      ) : (
        <Panel className="p-0 overflow-hidden">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-line px-5 py-4">
            <div>
              <PanelTitle eyebrow="Catatan Terbaru" title="Log Aktivitas Server" />
              {visibleCount !== null && <p className="mt-0.5 text-xs text-muted">{visibleCount} catatan audit terlihat pada akun ini.</p>}
            </div>
          </div>
          <DataTable
            framed={false}
            headers={[
              "Waktu Kejadian",
              "Jenis Aktivitas",
              "Deskripsi Tindakan",
              "Entitas Target",
            ]}
          >
            {logs.map((log) => (
              <tr key={log.id}>
                <Td className="whitespace-nowrap text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock3 size={13} className="text-accent" />
                    {log.created_at ? formatDateTime(log.created_at) : "—"}
                  </span>
                </Td>
                <Td>
                  <Badge status={log.action_type || "AKTIVITAS"} tone="info" size="sm" />
                </Td>
                <Td className="max-w-[360px]">
                  <p className="text-xs sm:text-sm font-semibold text-ink break-words">{log.description || "—"}</p>
                </Td>
                <Td className="whitespace-nowrap text-xs text-muted">
                  <span className="inline-flex items-center gap-1 rounded bg-field px-2 py-0.5 font-semibold text-ink">
                    <ShieldCheck size={12} className="text-maroon" />
                    {log.target_type ? `${log.target_type}` : "Sistem"}
                  </span>
                </Td>
              </tr>
            ))}
          </DataTable>
          <nav className="flex items-center justify-between gap-3 border-t border-line px-5 py-4" aria-label="Halaman audit log">
            <span className="text-xs text-muted" aria-live="polite">Halaman {page} · {logs.length} log ditampilkan</span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={loading || page === 1}
                className="inline-flex h-9 items-center rounded-lg border border-line bg-paper px-3 text-xs font-bold text-ink hover:bg-track disabled:cursor-not-allowed disabled:opacity-40">
                Sebelumnya
              </button>
              <button type="button" onClick={() => setPage((current) => current + 1)} disabled={loading || !hasMore}
                className="inline-flex h-9 items-center rounded-lg border border-line bg-paper px-3 text-xs font-bold text-ink hover:bg-track disabled:cursor-not-allowed disabled:opacity-40">
                Berikutnya
              </button>
            </div>
          </nav>
        </Panel>
      )}
    </div>
  );
}
