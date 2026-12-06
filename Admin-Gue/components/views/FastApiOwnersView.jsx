"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, Eye, MessageCircle, Pencil, Power, RefreshCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { formatCleanNote, parseSubmissionNote } from "@/lib/format";
import {
  ActionDropdown,
  Avatar,
  Badge,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  GhostButton,
  Modal,
  Panel,
  PanelTitle,
  PrimaryButton,
  SelectField,
  SkeletonTable,
  Td,
  useToast,
} from "../ui";

const PAGE_SIZE = 25;
const VERIFICATION = [
  ["", "Semua status verifikasi"],
  ["PENDING", "Menunggu verifikasi"],
  ["APPROVED", "Disetujui"],
  ["REVISION_REQUIRED", "Perlu revisi"],
  ["REJECTED", "Ditolak"],
];
const dateLabel = (value) =>
  value ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(value)) : "—";

export function FastApiOwnersView() {
  const toast = useToast();
  const [owners, setOwners] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [verification, setVerification] = useState("");
  const [active, setActive] = useState("");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modals state
  const [detailOwner, setDetailOwner] = useState(null);
  const [editOwner, setEditOwner] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", no_hp: "", verification_status: "" });
  const [editSaving, setEditSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
    if (query) params.set("q", query);
    if (verification) params.set("verification_status", verification);
    if (active) params.set("is_active", active);
    try {
      const result = await api(`fastapi-owners?${params}`);
      setOwners(result.data || []);
      setHasMore(Boolean(result.pagination?.has_more));
    } catch (err) {
      setError(err.message || "Direktori pemilik FastAPI tidak dapat dimuat.");
      setOwners([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [active, page, query, verification]);

  useEffect(() => {
    load();
  }, [load]);

  const search = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(queryInput.trim().slice(0, 100));
  };

  const handleToggleStatus = async (owner) => {
    setTogglingId(owner.id);
    try {
      await api(`fastapi-users/${owner.id}`, {
        method: "PATCH",
        body: { is_active: !owner.is_active },
      });
      toast(`Akun pemilik ${owner.name || owner.email} ${!owner.is_active ? "diaktifkan" : "dinonaktifkan"}.`);
      await load();
    } catch (err) {
      toast(err.message || "Gagal mengubah status akun pemilik.", "error");
    } finally {
      setTogglingId(null);
    }
  };

  const openEditModal = (owner) => {
    setEditOwner(owner);
    setEditForm({
      name: owner.name || "",
      no_hp: owner.no_hp || "",
      verification_status: owner.verification_status || "NONE",
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editOwner) return;
    setEditSaving(true);
    try {
      await api(`fastapi-users/${editOwner.id}/details`, {
        method: "PATCH",
        body: {
          name: editForm.name.trim() || undefined,
          no_hp: editForm.no_hp.trim() || undefined,
          verification_status: editForm.verification_status || undefined,
        },
      });
      toast(`Profil pemilik ${editOwner.name || editOwner.email} berhasil diperbarui.`);
      setEditOwner(null);
      await load();
    } catch (err) {
      toast(err.message || "Gagal memperbarui profil pemilik.", "error");
    } finally {
      setEditSaving(false);
    }
  };

  const handleDeleteOwner = async () => {
    if (!confirmDelete) return;
    try {
      await api(`fastapi-users/${confirmDelete.id}`, { method: "DELETE" });
      toast(`Akun pemilik ${confirmDelete.name || confirmDelete.email} berhasil dihapus.`);
      setConfirmDelete(null);
      await load();
    } catch (err) {
      toast(err.message || "Gagal menghapus akun pemilik.", "error");
    }
  };

  return (
    <div className="grid gap-5">
      <Panel>
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <PanelTitle eyebrow="Mitra" title="Direktori Pemilik Kost" />
            <p className="max-w-3xl text-sm leading-6 text-muted">
              Kelola data akun mitra pemilik kost, kontak WhatsApp, verifikasi berkas, serta keaktifan akun.
            </p>
          </div>
          <PrimaryButton onClick={load} disabled={loading} className="w-auto self-start sm:self-auto shrink-0">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> <span>Perbarui</span>
          </PrimaryButton>
        </div>
        <form
          onSubmit={search}
          className="mt-4 flex flex-col sm:flex-row sm:items-end gap-2.5"
        >
          <label className="relative block flex-1 min-w-0">
            <span className="sr-only">Cari nama pemilik</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={queryInput}
              maxLength={100}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="Cari nama pemilik…"
              className="h-10 w-full rounded-lg border border-line bg-field pl-9 pr-3 text-sm text-ink"
            />
          </label>
          <div className="w-full sm:w-48 shrink-0">
            <SelectField
              label="Verifikasi"
              value={verification}
              onChange={(event) => {
                setVerification(event.target.value);
                setPage(1);
              }}
              options={VERIFICATION}
            />
          </div>
          <div className="w-full sm:w-40 shrink-0">
            <SelectField
              label="Status akun"
              value={active}
              onChange={(event) => {
                setActive(event.target.value);
                setPage(1);
              }}
              options={[
                ["", "Semua akun"],
                ["true", "Aktif"],
                ["false", "Nonaktif"],
              ]}
            />
          </div>
          <PrimaryButton type="submit" className="h-10 px-4 w-auto self-end sm:self-auto shrink-0 justify-center">
            <Search size={15} /> <span>Cari</span>
          </PrimaryButton>
        </form>
      </Panel>

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading ? (
        <SkeletonTable rows={6} cols={5} />
      ) : owners.length === 0 ? (
        <EmptyState title="Pemilik tidak ditemukan" message="Tidak ada profil pemilik pada filter ini yang terlihat." />
      ) : (
        <Panel className="p-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="font-extrabold text-ink">Profil Pemilik Kost</h3>
              <p className="mt-0.5 text-xs text-muted">Halaman {page} · {PAGE_SIZE} akun per permintaan</p>
            </div>
          </div>
          {/* Desktop Table View */}
          <div className="hidden lg:block">
            <DataTable
              framed={false}
              headers={[
                "Pemilik & Kontak",
                "Status Verifikasi & Properti",
                "Status Akun",
                "Terdaftar",
                { title: "Aksi", align: "text-right", className: "w-32" },
              ]}
            >
              {owners.map((owner) => {
                const cleanNote = formatCleanNote(owner.catatan_revisi);
                const rowActions = [
                  {
                    label: "Lihat Detail Pemilik",
                    description: "Informasi akun & status properti",
                    icon: Eye,
                    onClick: () => setDetailOwner(owner),
                  },
                  {
                    label: "Edit Profil & Verifikasi",
                    description: "Perbarui nama, WA & status",
                    icon: Pencil,
                    onClick: () => openEditModal(owner),
                  },
                  {
                    label: owner.is_active ? "Nonaktifkan Akun" : "Aktifkan Akun",
                    description: owner.is_active ? "Tangguhkan akses login pemilik" : "Pulihkan akses login pemilik",
                    icon: Power,
                    tone: owner.is_active ? "warning" : "success",
                    disabled: togglingId === owner.id,
                    dividerBefore: true,
                    onClick: () => handleToggleStatus(owner),
                  },
                  {
                    label: "Hapus Akun Pemilik",
                    description: "Hapus permanen dari sistem",
                    icon: Trash2,
                    tone: "danger",
                    onClick: () => setConfirmDelete(owner),
                  },
                ];
                return (
                  <tr
                    key={owner.id}
                    onClick={() => setDetailOwner(owner)}
                    className="cursor-pointer"
                  >
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={owner.name || owner.email} src={owner.avatar_url} size={38} />
                        <div className="min-w-0">
                          <p className="truncate font-extrabold text-ink">{owner.name || "Tanpa nama"}</p>
                          <p className="truncate text-xs text-muted">
                            {owner.email || "—"}{owner.no_hp ? ` · ${owner.no_hp}` : ""}
                          </p>
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-[260px]">
                      <Badge status={owner.verification_status || "NONE"} size="sm" />
                      {cleanNote && (
                        <p className="mt-1.5 line-clamp-1 text-xs text-muted" title={cleanNote}>
                          {cleanNote}
                        </p>
                      )}
                    </Td>
                    <Td>
                      <Badge status={owner.is_active === true ? "Aktif" : "Nonaktif"} size="sm" />
                    </Td>
                    <Td>
                      <span className="whitespace-nowrap text-xs text-muted">{dateLabel(owner.created_at)}</span>
                    </Td>
                    <Td align="right" onClick={(e) => e.stopPropagation()}>
                      <ActionDropdown items={rowActions} />
                    </Td>
                  </tr>
                );
              })}
            </DataTable>
          </div>

          {/* Mobile Card View */}
          <div className="block lg:hidden divide-y divide-line/70">
            {owners.map((owner) => {
              const cleanNote = formatCleanNote(owner.catatan_revisi);
              const rowActions = [
                {
                  label: "Lihat Detail Pemilik",
                  icon: Eye,
                  onClick: () => setDetailOwner(owner),
                },
                {
                  label: "Edit Profil & Verifikasi",
                  icon: Pencil,
                  onClick: () => openEditModal(owner),
                },
                {
                  label: owner.is_active ? "Nonaktifkan Akun" : "Aktifkan Akun",
                  icon: Power,
                  tone: owner.is_active ? "warning" : "success",
                  disabled: togglingId === owner.id,
                  dividerBefore: true,
                  onClick: () => handleToggleStatus(owner),
                },
                {
                  label: "Hapus Akun Pemilik",
                  icon: Trash2,
                  tone: "danger",
                  onClick: () => setConfirmDelete(owner),
                },
              ];
              return (
                <div key={owner.id} className="p-4 space-y-3 hover:bg-field/30 transition">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={owner.name || owner.email} src={owner.avatar_url} size={42} className="shrink-0" />
                      <div className="min-w-0">
                        <p className="font-extrabold text-sm text-ink truncate">{owner.name || "Tanpa nama"}</p>
                        <p className="text-xs text-muted truncate">{owner.email || "—"}</p>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge status={owner.verification_status || "NONE"} size="sm" />
                      <Badge status={owner.is_active === true ? "Aktif" : "Nonaktif"} size="sm" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs rounded-xl border border-line/70 bg-field/50 p-3">
                    <div>
                      <span className="text-muted block text-[10px] font-bold uppercase">WhatsApp / No HP</span>
                      <span className="font-semibold text-ink truncate block">{owner.no_hp || "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted block text-[10px] font-bold uppercase">Terdaftar</span>
                      <span className="font-semibold text-ink">{dateLabel(owner.created_at)}</span>
                    </div>
                    {cleanNote && (
                      <div className="sm:col-span-2">
                        <span className="text-muted block text-[10px] font-bold uppercase">Info Verifikasi</span>
                        <span className="font-medium text-ink block">{cleanNote}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end pt-1">
                    <ActionDropdown items={rowActions} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5 sm:py-4">
            <span aria-live="polite" aria-atomic="true" className="text-xs text-muted text-center sm:text-left">
              Menampilkan {owners.length} pemilik pada halaman {page}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => value - 1)}
                className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-lg border border-line bg-paper px-3 text-xs font-bold text-ink hover:bg-track disabled:opacity-40 transition shrink-0"
              >
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={!hasMore || loading}
                onClick={() => setPage((value) => value + 1)}
                className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-lg border border-line bg-paper px-3 text-xs font-bold text-ink hover:bg-track disabled:opacity-40 transition shrink-0"
              >
                <span>Berikutnya</span>
              </button>
            </div>
          </div>
        </Panel>
      )}

      {/* Modal Detail Pemilik */}
      <Modal
        open={Boolean(detailOwner)}
        onClose={() => setDetailOwner(null)}
        title="Detail Akun Pemilik Kost"
        maxWidth="max-w-md"
      >
        {detailOwner && (() => {
          const parsedNote = parseSubmissionNote(detailOwner.catatan_revisi);
          const cleanNote = formatCleanNote(detailOwner.catatan_revisi);
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-3 border-b border-line pb-4">
                <Avatar name={detailOwner.name || detailOwner.email} src={detailOwner.avatar_url} size={54} />
                <div>
                  <h4 className="font-extrabold text-base text-ink">{detailOwner.name || "Tanpa nama"}</h4>
                  <p className="text-xs text-muted">{detailOwner.email || "—"}</p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm">
                <div className="flex justify-between py-1.5 border-b border-line/60">
                  <span className="text-muted">Nomor WhatsApp:</span>
                  <span className="font-bold text-ink">
                    {detailOwner.no_hp ? (
                      <a
                        href={`https://wa.me/${detailOwner.no_hp.replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-accent hover:underline font-bold"
                      >
                        <MessageCircle size={13} /> {detailOwner.no_hp}
                      </a>
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-line/60">
                  <span className="text-muted">Status Akun:</span>
                  <Badge status={detailOwner.is_active ? "Aktif" : "Nonaktif"} size="sm" />
                </div>
                <div className="flex justify-between py-1.5 border-b border-line/60">
                  <span className="text-muted">Status Verifikasi:</span>
                  <Badge status={detailOwner.verification_status || "NONE"} size="sm" />
                </div>
                <div className="flex justify-between py-1.5 border-b border-line/60">
                  <span className="text-muted">Terdaftar Sejak:</span>
                  <span className="font-semibold text-ink">{dateLabel(detailOwner.created_at)}</span>
                </div>
                {parsedNote?.isStructured ? (
                  <div className="rounded-xl border border-line bg-field/60 p-3 space-y-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Ringkasan Properti Pengajuan</p>
                    {parsedNote.propertyName && (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
                        <Building2 size={13} className="text-maroon shrink-0" />
                        <span>{parsedNote.propertyName}</span>
                      </div>
                    )}
                    {parsedNote.verificationCode && (
                      <div className="flex items-center gap-1.5 text-xs font-bold text-maroon">
                        <ShieldCheck size={13} className="shrink-0" />
                        <span>Kode Verifikasi: {parsedNote.verificationCode}</span>
                      </div>
                    )}
                    {parsedNote.propertyAddress && (
                      <p className="text-xs text-muted">{parsedNote.propertyAddress}</p>
                    )}
                    {parsedNote.note && (
                      <p className="text-xs text-ink border-t border-line/60 pt-1.5">{parsedNote.note}</p>
                    )}
                  </div>
                ) : cleanNote ? (
                  <div className="py-1">
                    <span className="text-muted block mb-1 text-xs font-bold">Catatan Verifikasi:</span>
                    <p className="rounded-lg bg-field/70 p-2.5 text-xs text-ink">{cleanNote}</p>
                  </div>
                ) : null}
              </div>

              <div className="pt-2 flex justify-end">
                <GhostButton onClick={() => setDetailOwner(null)}>Tutup</GhostButton>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Modal Edit Pemilik */}
      <Modal
        open={Boolean(editOwner)}
        onClose={() => setEditOwner(null)}
        title="Edit Profil Pemilik Kost"
        maxWidth="max-w-md"
      >
        {editOwner && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-muted mb-1">Nama Lengkap</label>
              <input
                type="text"
                required
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                className="h-10 w-full rounded-lg border border-line bg-field px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-muted mb-1">Nomor WhatsApp / HP</label>
              <input
                type="text"
                value={editForm.no_hp}
                onChange={(e) => setEditForm({ ...editForm, no_hp: e.target.value })}
                placeholder="08123456789"
                className="h-10 w-full rounded-lg border border-line bg-field px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-muted mb-1">Status Verifikasi</label>
              <select
                value={editForm.verification_status}
                onChange={(e) => setEditForm({ ...editForm, verification_status: e.target.value })}
                className="h-10 w-full rounded-lg border border-line bg-field px-3 text-sm text-ink"
              >
                <option value="NONE">Belum Mengajukan Verifikasi</option>
                <option value="PENDING">Menunggu Verifikasi</option>
                <option value="APPROVED">Terverifikasi (Disetujui)</option>
                <option value="REVISION_REQUIRED">Perlu Revisi Berkas</option>
                <option value="REJECTED">Ditolak</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-line">
              <GhostButton type="button" onClick={() => setEditOwner(null)} disabled={editSaving}>
                Batal
              </GhostButton>
              <PrimaryButton type="submit" loading={editSaving}>
                Simpan Perubahan
              </PrimaryButton>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Konfirmasi Hapus Pemilik */}
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Hapus Akun Pemilik"
        tone="danger"
        message={`Apakah Anda yakin ingin menghapus akun pemilik "${confirmDelete?.name || confirmDelete?.email || ""}"? Tindakan ini akan menghapus akses pemilik ke platform.`}
        confirmLabel="Ya, Hapus Pemilik"
        onConfirm={handleDeleteOwner}
        onClose={() => setConfirmDelete(null)}
      />
    </div>
  );
}
