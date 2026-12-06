export const formatCurrency = (value) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value || 0);
export const formatNumber = (value) => new Intl.NumberFormat("id-ID").format(value || 0);

export const formatDate = (value) => {
  if (!value) return "-";
  const d = new Date(String(value).length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
};

export const formatDateLong = (value = new Date()) => {
  if (!value) return "-";
  const d = new Date(String(value).length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" });
};

export const formatDateTime = (value) => {
  if (!value) return "-";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

export const timeAgo = (value) => {
  const diff = Math.max(0, Date.now() - new Date(value).getTime());
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Baru saja";
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  return d < 7 ? `${d} hari lalu` : formatDate(value);
};

export const initials = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
export const todayString = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const inRange = (dateValue, from, to) => {
  const d = String(dateValue).slice(0, 10);
  return (!from || d >= from) && (!to || d <= to);
};

export const STATUS_LABEL_MAP = {
  PENDING: "Menunggu Verifikasi",
  APPROVED: "Terverifikasi",
  REVISION_REQUIRED: "Perlu Revisi",
  REJECTED: "Ditolak",
  NONE: "Belum Mengajukan",
  TERSEDIA: "Tersedia",
  PENUH: "Penuh",
  BARU: "Laporan Baru",
  DITINJAU: "Sedang Ditinjau",
  SELESAI: "Selesai",
  DITOLAK: "Ditolak",
  PUTRA: "Kost Putra",
  PUTRI: "Kost Putri",
  CAMPUR: "Kost Campur",
};

export const formatStatusLabel = (status) => {
  if (!status) return "-";
  const key = String(status).trim().toUpperCase();
  return STATUS_LABEL_MAP[key] || status;
};

/**
 * Mengurai teks submission_note / catatan_revisi yang berformat [verifikasi-properti]
 * atau pipe-delimited menjadi objek terstruktur yang bersih tanpa menampilkan tag/URL mentah.
 */
export function parseSubmissionNote(rawNote) {
  if (!rawNote || typeof rawNote !== "string") return null;
  const trimmed = rawNote.trim();
  if (!trimmed) return null;

  // Coba parse jika berformat JSON
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const obj = JSON.parse(trimmed);
      const photoDepan = obj.foto_properti || obj.photoDepan || "";
      const photoKode = obj.foto_kode || obj.photoKode || "";
      const photoKamar = obj.foto_kamar || obj.photoKamar || "";
      const photos = [photoDepan, photoKode, photoKamar].filter((p) => p && /^https?:\/\//i.test(p));
      return {
        isStructured: true,
        verificationCode: obj.kode || obj.verificationCode || "",
        propertyName: obj.nama_kost || obj.propertyName || "",
        propertyAddress: obj.alamat || obj.propertyAddress || "",
        whatsapp: obj.wa || obj.whatsapp || "",
        note: obj.catatan || obj.note || "",
        photoDepan,
        photoKode,
        photoKamar,
        photoCount: photos.length,
        cleanSummary: [
          obj.nama_kost ? `Kost: ${obj.nama_kost}` : "",
          obj.kode ? `Kode: ${obj.kode}` : "",
          obj.catatan && obj.catatan !== "-" ? obj.catatan : "",
        ].filter(Boolean).join(" · ") || "Pengajuan verifikasi properti kost",
      };
    } catch {
      // Lanjut ke parser teks
    }
  }

  const isPropertyTag = /^\[verifikasi-properti\]/i.test(trimmed) ||
    (trimmed.includes("|") && /(kode|nama kost|alamat|foto properti)\s*:/i.test(trimmed));

  const cleaned = trimmed.replace(/^\[verifikasi-properti\]\s*/i, "");
  const parts = cleaned.split("|").map((p) => p.trim()).filter(Boolean);
  const fields = {};

  for (const part of parts) {
    const idx = part.indexOf(":");
    if (idx > 0) {
      const key = part.slice(0, idx).trim().toLowerCase();
      const val = part.slice(idx + 1).trim();
      if (key === "kode" || key === "kode verifikasi") fields.verificationCode = val;
      else if (key === "nama kost" || key === "properti") fields.propertyName = val;
      else if (key === "alamat" || key === "alamat kost") fields.propertyAddress = val;
      else if (key === "wa" || key === "whatsapp" || key === "no wa") fields.whatsapp = val;
      else if (key === "catatan" || key === "keterangan") fields.note = val === "-" ? "" : val;
      else if (key === "foto properti" || key === "foto depan") fields.photoDepan = val;
      else if (key === "foto kode" || key === "foto kertas kode") fields.photoKode = val;
      else if (key === "foto kamar" || key === "foto fasilitas") fields.photoKamar = val;
      else if (key === "bukti foto") fields.photoStatusText = val;
    }
  }

  if (!isPropertyTag && Object.keys(fields).length === 0) {
    // Teks biasa (pastikan tidak ada URL mentah yang bocor ke tampilan ringkas)
    const cleanText = cleaned.replace(/https?:\/\/\S+/gi, "[Lampiran Foto]").trim();
    return {
      isStructured: false,
      note: cleanText,
      photoCount: 0,
      cleanSummary: cleanText,
    };
  }

  const validPhotos = [fields.photoDepan, fields.photoKode, fields.photoKamar].filter(
    (p) => p && (/^https?:\/\//i.test(p) || p.startsWith("/"))
  );

  const summaryParts = [];
  if (fields.propertyName) summaryParts.push(fields.propertyName);
  if (fields.propertyAddress) summaryParts.push(fields.propertyAddress);
  if (fields.verificationCode) summaryParts.push(`Kode ${fields.verificationCode}`);
  if (fields.note) summaryParts.push(fields.note);

  return {
    isStructured: true,
    verificationCode: fields.verificationCode || "",
    propertyName: fields.propertyName || "",
    propertyAddress: fields.propertyAddress || "",
    whatsapp: fields.whatsapp || "",
    note: fields.note || "",
    photoDepan: fields.photoDepan || "",
    photoKode: fields.photoKode || "",
    photoKamar: fields.photoKamar || "",
    photoStatusText: fields.photoStatusText || (validPhotos.length > 0 ? `${validPhotos.length} foto bukti terlampir` : ""),
    photoCount: validPhotos.length,
    cleanSummary: summaryParts.join(" · ") || "Pengajuan verifikasi kepemilikan kost",
  };
}

/**
 * Menghasilkan teks bersih untuk kolom catatan revisi / catatan pengajuan
 * agar tidak pernah menampilkan string mentah [verifikasi-properti] atau URL.
 */
export function formatCleanNote(rawNote) {
  if (!rawNote) return "";
  const parsed = parseSubmissionNote(rawNote);
  if (!parsed) return "";
  if (parsed.isStructured) {
    return parsed.cleanSummary;
  }
  return parsed.note || "";
}

