"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Building2, Camera, Clock3, Eye, FileCheck2, Image as ImageIcon, MapPin, MessageCircle, Phone, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { parseSubmissionNote as parseNoteUtil } from "@/lib/format";
import { useApp } from "../AppContext";
import { ActionDropdown, Avatar, Badge, DataTable, EmptyState, ErrorState, GhostButton, Modal, Panel, PanelTitle, PrimaryButton, DangerButton, SkeletonTable, Td, TextArea, useToast } from "../ui";

const STATUS_TABS = [
  ["PENDING", "Menunggu Verifikasi"],
  ["APPROVED", "Telah Disetujui"],
  ["REVISION_REQUIRED", "Perlu Revisi"],
  ["REJECTED", "Ditolak"],
];

const dateTime = (value) => value
  ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

function isUrl(str) {
  if (!str || typeof str !== "string") return false;
  const s = str.trim().toLowerCase();
  return s.startsWith("http://") || s.startsWith("https://") || s.startsWith("data:image/") || s.startsWith("/");
}

function PhotoCard({ title, src }) {
  if (!src) return null;
  const valid = isUrl(src);
  return (
    <div className="rounded-xl border border-line bg-paper p-3 shadow-2xs">
      <div className="flex items-center justify-between mb-2">
        <p className="text-xs font-bold text-muted">{title}</p>
        {valid && (
          <a
            href={src}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-semibold text-accent hover:underline inline-flex items-center gap-1"
          >
            Buka Penuh ↗
          </a>
        )}
      </div>
      {valid ? (
        <a href={src} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg border border-line group">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={title}
            className="h-36 w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        </a>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-line bg-field/60 p-3 text-center min-h-[8rem]">
          <ImageIcon size={20} className="text-muted mb-1.5" />
          <span className="inline-block rounded-md bg-warn-bg px-2.5 py-0.5 text-[11px] font-bold text-warn-fg">
            Lampiran Menyusul / Offline
          </span>
          <p className="mt-1.5 text-[11px] text-muted leading-tight">
            Pemohon belum mengunggah tautan foto langsung pada bagian ini. Konfirmasi fisik dapat dilakukan melalui WhatsApp.
          </p>
        </div>
      )}
    </div>
  );
}

function parseApplicationNote(rawNote) {
  const parsed = parseNoteUtil(rawNote);
  if (!parsed) {
    return {
      isPropertyFlow: false,
      verificationCode: "",
      propertyName: "",
      propertyAddress: "",
      whatsapp: "",
      note: "",
      facadePhoto: "",
      codePhoto: "",
      roomPhoto: "",
      photoCount: 0,
      photoStatusText: "Belum ada lampiran",
      summaryText: "Tidak ada catatan tambahan.",
    };
  }
  return {
    isPropertyFlow: parsed.isStructured,
    verificationCode: parsed.verificationCode || "",
    propertyName: parsed.propertyName || "",
    propertyAddress: parsed.propertyAddress || "",
    whatsapp: parsed.whatsapp || "",
    note: parsed.note || "",
    facadePhoto: parsed.photoDepan || "",
    codePhoto: parsed.photoKode || "",
    roomPhoto: parsed.photoKamar || "",
    photoCount: parsed.photoCount || 0,
    photoStatusText: parsed.photoStatusText || (parsed.photoCount > 0 ? `${parsed.photoCount} foto bukti terlampir` : "Menunggu foto bukti"),
    summaryText: parsed.cleanSummary || "Pengajuan verifikasi kepemilikan kost",
  };
}

export function OwnerVerificationQueueView() {
  const appCtx = useApp();
  const [status, setStatus] = useState("PENDING");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedApp, setSelectedApp] = useState(null);
  const [decision, setDecision] = useState(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api(`owner-verifications?status=${encodeURIComponent(status)}&page=1&page_size=100`);
      setRows(result.data || []);
    } catch (err) {
      setError(err.message || "Antrean verifikasi tidak dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const submitDecision = async () => {
    if (!decision) return;
    if (decision.status !== "APPROVED" && !note.trim()) {
      toast("Catatan wajib diisi untuk penolakan atau permintaan revisi.", "error");
      return;
    }
    setSaving(true);
    try {
      await api(`owner-verifications/${decision.id}`, {
        method: "PATCH",
        body: { status: decision.status, review_note: note.trim() || null },
      });
      toast(
        decision.status === "APPROVED"
          ? "Pengajuan disetujui; akun pemilik telah diaktifkan."
          : decision.status === "REJECTED"
          ? "Pengajuan pemilik kost telah ditolak."
          : "Permintaan revisi verifikasi telah dikirim."
      );
      setDecision(null);
      setSelectedApp(null);
      setNote("");
      await load();
      if (appCtx?.reload) {
        appCtx.reload();
      }
    } catch (err) {
      toast(err.message || "Keputusan tidak dapat disimpan.", "error");
    } finally {
      setSaving(false);
    }
  };

  const buildRowActions = (application, contactPhone) => {
    const cleanPhone = String(contactPhone || "").replace(/[^0-9]/g, "");
    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone.startsWith("0") ? `62${cleanPhone.slice(1)}` : cleanPhone}`
      : "";
    return [
      {
        label: "Lihat Detail & Bukti Foto",
        description: "Tinjau profil, alamat & foto lokasi",
        icon: Eye,
        onClick: () => setSelectedApp(application),
      },
      {
        label: "Hubungi via WhatsApp",
        description: contactPhone || "Konfirmasi langsung ke pemilik",
        icon: MessageCircle,
        hidden: !waUrl,
        onClick: () => window.open(waUrl, "_blank", "noopener,noreferrer"),
      },
      {
        label: "Setujui Pengajuan",
        description: "Aktifkan akses pemilik kost",
        icon: BadgeCheck,
        tone: "success",
        dividerBefore: true,
        hidden: application.status === "APPROVED",
        onClick: () => { setDecision({ id: application.id, status: "APPROVED" }); setNote(""); },
      },
      {
        label: "Minta Revisi Dokumen",
        description: "Kirim instruksi perbaikan bukti",
        icon: FileCheck2,
        tone: "warning",
        hidden: application.status === "REVISION_REQUIRED",
        onClick: () => { setDecision({ id: application.id, status: "REVISION_REQUIRED" }); setNote(""); },
      },
      {
        label: "Tolak Pengajuan",
        description: "Batalkan permohonan verifikasi",
        icon: XCircle,
        tone: "danger",
        hidden: application.status === "REJECTED",
        onClick: () => { setDecision({ id: application.id, status: "REJECTED" }); setNote(""); },
      },
    ];
  };

  const selectedParsed = selectedApp ? parseApplicationNote(selectedApp.submission_note) : null;
  const selectedOwner = selectedApp?.owner || {};

  return (
    <div className="grid gap-5">
      <Panel>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <PanelTitle eyebrow="Moderasi Kepemilikan" title="Antrean Verifikasi Pemilik Kost" />
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Tinjau permohonan verifikasi properti pemilik kost secara terstruktur. Setiap pengajuan mencakup identitas properti, kode verifikasi lokasi, dan dokumentasi foto bangunan.
            </p>
          </div>
          <PrimaryButton onClick={load} disabled={loading} className="w-auto self-start sm:self-auto shrink-0">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> <span>Perbarui Data</span>
          </PrimaryButton>
        </div>
        <div className="mt-4 sm:mt-5 flex items-center overflow-x-auto gap-2 pb-1 touch-pan-x [-webkit-overflow-scrolling:touch]" role="tablist" aria-label="Filter status pengajuan">
          {STATUS_TABS.map(([key, label]) => (
            <button
              key={key}
              role="tab"
              aria-selected={status === key}
              onClick={() => setStatus(key)}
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
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState title="Antrean Kosong" message="Tidak ada pengajuan verifikasi pemilik kost pada status ini." />
        </Panel>
      ) : (
        <Panel className="p-0 overflow-hidden">
          {/* Desktop Next.js Table View */}
          <div className="hidden lg:block">
            <DataTable
              framed={false}
              headers={[
                "Pemohon & Kontak",
                "Properti Kost & Alamat",
                "Kode & Bukti Lokasi",
                "Catatan Pengajuan",
                "Waktu Pengajuan",
                "Status",
                { title: "Aksi", align: "text-right" },
              ]}
            >
              {rows.map((application) => {
                const owner = application.owner || {};
                const parsed = parseApplicationNote(application.submission_note);
                const contactPhone = parsed.whatsapp || owner.no_hp || owner.phone || "";
                return (
                  <tr
                    key={application.id}
                    onClick={() => setSelectedApp(application)}
                    className="cursor-pointer"
                  >
                    <Td>
                      <div className="flex items-center gap-3">
                        <Avatar name={owner.name || "Pemohon"} src={owner.avatar_url} size={38} />
                        <div className="min-w-0">
                          <strong className="block truncate text-ink font-extrabold">
                            {owner.name || "Nama belum diisi"}
                          </strong>
                          <span className="block truncate text-xs text-muted">
                            {owner.email || "—"}
                          </span>
                          {contactPhone && (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                              <Phone size={11} /> {contactPhone}
                            </span>
                          )}
                        </div>
                      </div>
                    </Td>
                    <Td className="max-w-[250px]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-extrabold text-ink">
                          <Building2 size={14} className="shrink-0 text-maroon" />
                          <span className="truncate">{parsed.propertyName || "Nama kost belum diisi"}</span>
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                          {parsed.propertyAddress || "Alamat properti belum dicantumkan"}
                        </p>
                      </div>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1.5">
                        {parsed.verificationCode ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-maroon/25 bg-maroon/10 px-2 py-0.5 text-xs font-extrabold text-maroon">
                            <ShieldCheck size={12} /> {parsed.verificationCode}
                          </span>
                        ) : (
                          <span className="text-xs text-muted">Tanpa kode</span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
                          <Camera size={12} className="text-accent" />
                          {parsed.photoCount > 0 ? `${parsed.photoCount} foto terlampir` : parsed.photoStatusText}
                        </span>
                      </div>
                    </Td>
                    <Td className="max-w-[220px]">
                      {parsed.note ? (
                        <p className="line-clamp-2 text-xs text-ink">{parsed.note}</p>
                      ) : (
                        <span className="text-xs text-muted italic">Tidak ada catatan tambahan</span>
                      )}
                      {application.review_note && (
                        <p className="mt-1 line-clamp-1 rounded bg-field px-2 py-0.5 text-[11px] text-muted">
                          <strong className="text-ink">Admin:</strong> {application.review_note}
                        </p>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 size={13} />
                        {dateTime(application.created_at)}
                      </span>
                    </Td>
                    <Td>
                      <Badge status={application.status} />
                    </Td>
                    <Td align="right" onClick={(e) => e.stopPropagation()}>
                      <ActionDropdown items={buildRowActions(application, contactPhone)} />
                    </Td>
                  </tr>
                );
              })}
            </DataTable>
          </div>

          {/* Mobile Responsive Card View */}
          <div className="grid divide-y divide-line lg:hidden">
            {rows.map((application) => {
              const owner = application.owner || {};
              const parsed = parseApplicationNote(application.submission_note);
              const contactPhone = parsed.whatsapp || owner.no_hp || owner.phone || "";
              return (
                <div key={application.id} className="p-4 space-y-3 hover:bg-field/30 transition">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={owner.name || "Pemohon"} src={owner.avatar_url} size={40} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-extrabold text-ink truncate">
                            {owner.name || "Nama tidak tersedia"}
                          </h3>
                          {parsed.verificationCode && (
                            <span className="inline-flex items-center gap-1 rounded border border-maroon/30 bg-maroon/10 px-1.5 py-0.5 text-[10px] font-extrabold text-maroon">
                              <ShieldCheck size={11} /> {parsed.verificationCode}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted truncate">
                          {owner.email || "—"} {contactPhone ? `· ${contactPhone}` : ""}
                        </p>
                      </div>
                    </div>
                    <Badge status={application.status} size="sm" />
                  </div>

                  <div className="grid gap-2 rounded-xl border border-line bg-field/50 p-3 text-xs sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">Nama Properti Kost</p>
                      <p className="mt-0.5 font-bold text-ink">{parsed.propertyName || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">Dokumentasi Bukti</p>
                      <p className="mt-0.5 font-semibold text-ink">
                        {parsed.photoCount > 0 ? `${parsed.photoCount} Foto Bukti Terlampir` : parsed.photoStatusText}
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">Alamat Lengkap Properti</p>
                      <p className="mt-0.5 text-ink">{parsed.propertyAddress || "—"}</p>
                    </div>
                    {parsed.note && (
                      <div className="sm:col-span-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-muted">Catatan Pemohon</p>
                        <p className="mt-0.5 text-ink">{parsed.note}</p>
                      </div>
                    )}
                  </div>

                  {application.review_note && (
                    <div className="rounded-lg border border-line bg-paper p-2.5 text-xs text-muted">
                      <strong className="text-ink">Catatan Keputusan Admin:</strong> {application.review_note}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-1">
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <Clock3 size={12} /> {dateTime(application.created_at)}
                    </span>
                    <ActionDropdown items={buildRowActions(application, contactPhone)} />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {selectedApp && selectedParsed && (
        <Modal
          open={Boolean(selectedApp)}
          onClose={() => setSelectedApp(null)}
          title="Detail Pengajuan Pemilik Kost"
          maxWidth="max-w-2xl"
          footer={
            <div className="flex w-full items-center justify-between gap-2">
              <GhostButton onClick={() => setSelectedApp(null)}>Tutup</GhostButton>
              <ActionDropdown
                label="Tindakan Verifikasi"
                items={buildRowActions(
                  selectedApp,
                  selectedParsed.whatsapp || selectedOwner.no_hp || selectedOwner.phone || ""
                ).filter((item) => item.label !== "Lihat Detail & Bukti Foto")}
              />
            </div>
          }
        >
          <div className="grid gap-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-field/60 p-3.5">
              <div className="flex items-center gap-3">
                <Avatar name={selectedOwner.name || "Pemohon"} src={selectedOwner.avatar_url} size={44} />
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Identitas Pemohon</p>
                  <p className="text-base font-extrabold text-ink">{selectedOwner.name || "—"}</p>
                  <p className="text-xs text-muted">{selectedOwner.email || "—"}</p>
                </div>
              </div>
              <div className="text-right">
                <Badge status={selectedApp.status} />
                <p className="mt-1.5 text-xs text-muted">Diajukan: {dateTime(selectedApp.created_at)}</p>
              </div>
            </div>

            <div className="grid gap-3.5 rounded-xl border border-line bg-paper p-4 sm:grid-cols-2">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Nama Properti Kost</p>
                <p className="mt-1 font-extrabold text-ink">{selectedParsed.propertyName || "—"}</p>
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Kode Verifikasi Lokasi</p>
                <p className="mt-1 inline-flex items-center gap-1.5 rounded-md bg-maroon/10 px-2.5 py-0.5 font-extrabold text-maroon">
                  <ShieldCheck size={14} /> {selectedParsed.verificationCode || "Tidak dicantumkan"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Nomor WhatsApp Aktif</p>
                <p className="mt-1 font-semibold text-ink inline-flex items-center gap-1.5">
                  <Phone size={13} className="text-accent" />
                  {selectedParsed.whatsapp || selectedOwner.no_hp || selectedOwner.phone || "—"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Status Lampiran Foto</p>
                <p className="mt-1 font-semibold text-ink">
                  {selectedParsed.photoCount > 0
                    ? `${selectedParsed.photoCount} foto dokumentasi tersedia`
                    : selectedParsed.photoStatusText}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Alamat Lengkap Properti Kost</p>
                <p className="mt-1 text-ink leading-relaxed">{selectedParsed.propertyAddress || "—"}</p>
              </div>
              {selectedParsed.note && (
                <div className="sm:col-span-2 rounded-lg border border-line/70 bg-field/50 p-3">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">Catatan Tambahan Pemohon</p>
                  <p className="mt-1 text-ink leading-relaxed">{selectedParsed.note}</p>
                </div>
              )}
            </div>

            {(selectedParsed.facadePhoto || selectedParsed.codePhoto || selectedParsed.roomPhoto) && (
              <div className="space-y-2.5">
                <p className="text-xs font-extrabold text-muted uppercase tracking-wider">
                  Dokumentasi Bukti Properti Kost
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <PhotoCard title="Foto Tampak Depan" src={selectedParsed.facadePhoto} />
                  <PhotoCard title="Foto Kode Verifikasi" src={selectedParsed.codePhoto} />
                  <PhotoCard title="Foto Kamar / Fasilitas" src={selectedParsed.roomPhoto} />
                </div>
              </div>
            )}

            {selectedApp.review_note && (
              <div className="rounded-xl border border-line bg-field/60 p-3.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-muted">Catatan Keputusan Admin</p>
                <p className="mt-1 text-sm font-semibold text-ink">{selectedApp.review_note}</p>
              </div>
            )}
          </div>
        </Modal>
      )}

      {decision && (
        <Modal
          open={Boolean(decision)}
          onClose={saving ? undefined : () => setDecision(null)}
          title={
            decision.status === "APPROVED"
              ? "Setujui Verifikasi Pemilik"
              : decision.status === "REJECTED"
              ? "Tolak Verifikasi Pemilik"
              : "Minta Revisi Dokumen Pemilik"
          }
          maxWidth="max-w-lg"
          footer={
            <>
              <GhostButton disabled={saving} onClick={() => setDecision(null)}>
                Batal
              </GhostButton>
              {decision.status === "REJECTED" ? (
                <DangerButton loading={saving} onClick={submitDecision}>
                  Tolak Pengajuan
                </DangerButton>
              ) : (
                <PrimaryButton loading={saving} onClick={submitDecision}>
                  {decision.status === "APPROVED" ? "Konfirmasi Persetujuan" : "Kirim Permintaan Revisi"}
                </PrimaryButton>
              )}
            </>
          }
        >
          <p className="text-sm leading-relaxed text-muted">
            {decision.status === "APPROVED"
              ? "Akun akan diverifikasi resmi sebagai pemilik kost dan listing kost miliknya dapat segera dipublikasikan."
              : "Berikan catatan atau instruksi yang jelas kepada pemohon mengenai kelengkapan dokumen yang diperlukan."}
          </p>
          {decision.status !== "APPROVED" && (
            <div className="mt-4">
              <TextArea
                label="Catatan untuk pemohon"
                rows={4}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={1000}
                required
                hint="Catatan ini akan ditampilkan kepada pemilik di aplikasi Android CariKostKita."
              />
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
