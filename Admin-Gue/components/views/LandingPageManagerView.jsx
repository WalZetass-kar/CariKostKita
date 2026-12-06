"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import {
  Globe,
  Save,
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Upload,
  Sparkles,
  Megaphone,
  Palette,
  ShieldCheck,
  CheckCircle,
  FileArchive,
  Image as ImageIcon,
  HelpCircle,
  ListOrdered,
  Users,
  Building2,
  ExternalLink,
  Phone,
  Mail,
  MapPin,
  FileText,
  MessageSquare,
  Shield,
  Layers,
  Search,
  Sliders,
  Compass,
  Bolt,
  Lock,
  ChevronDown,
  Check,
} from "lucide-react";
import { useApp } from "../AppContext";
import { api, prepareImageFile } from "@/lib/api";
import { evaluateBrandColor } from "@/lib/color-contrast";
import { broadcastSettingsUpdated } from "@/lib/realtime";
import BrandColorField from "../BrandColorField";
import {
  ActionDropdown,
  Badge,
  CollapsibleSection,
  ConfirmDialog,
  DataTable,
  ErrorState,
  Field,
  FilterTabs,
  GhostButton,
  IconButton,
  ImageField,
  LoadingState,
  Modal,
  Panel,
  PanelTitle,
  PrimaryButton,
  DangerButton,
  SelectField,
  Td,
  TextArea,
  Toggle,
  useToast,
} from "../ui";

const LANDING_MENU_SECTIONS = [
  { key: "Branding & SEO", title: "Branding, Visual & SEO", subtitle: "Identitas brand, warna tema, logo & metadata SEO", icon: Palette },
  { key: "Navigasi", title: "Menu Navigasi Header", subtitle: "Tautan menu navbar atas & mobile drawer", icon: Layers, countKey: "navLinks" },
  { key: "Hero & Banner", title: "Hero, Pop-up & Banner", subtitle: "Headline utama, berkas APK, pop-up & pengumuman", icon: Sparkles },
  { key: "Kepercayaan", title: "Kartu Kepercayaan (Trust)", subtitle: "Pilar keunggulan & jaminan keamanan aplikasi", icon: ShieldCheck, countKey: "trustItems" },
  { key: "Fitur Aplikasi", title: "Kartu Fitur Aplikasi", subtitle: "Daftar fitur unggulan pada section #fitur", icon: Sliders, countKey: "featureItems" },
  { key: "Panduan Install", title: "Langkah Panduan Instalasi", subtitle: "Tahapan unduh & pasang APK interaktif", icon: ListOrdered, countKey: "installSteps" },
  { key: "Pemilik Kost", title: "Kemitraan Pemilik Kost", subtitle: "Ajakan bergabung & langkah pendaftaran pemilik", icon: Building2, countKey: "ownerSteps" },
  { key: "Tentang & Kontak", title: "Profil Tentang & Kontak", subtitle: "Cerita platform, alamat kantor & media sosial", icon: Users },
  { key: "FAQ", title: "Tanya Jawab (FAQ)", subtitle: "Daftar pertanyaan umum pengunjung website", icon: HelpCircle, countKey: "faqItems" },
  { key: "Feedback & CTA", title: "Masukan & Call To Action", subtitle: "Formulir umpan balik & ajakan unduh penutup", icon: MessageSquare },
  { key: "Footer & Legal", title: "Footer, Keamanan & Legalitas", subtitle: "Hak cipta, dialog Play Protect & kebijakan privasi", icon: FileText },
];

export function LandingPageManagerView() {
  const { admin } = useApp();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [activeTab, setActiveTab] = useState("Branding & SEO");
  const [menuDropdownOpen, setMenuDropdownOpen] = useState(false);
  const [showAllDropdowns, setShowAllDropdowns] = useState(false);
  const menuDropdownRef = useRef(null);

  // Form State
  const [settings, setSettings] = useState({
    appName: "CariKostKita",
    tagline: "",
    targetCity: "Pekanbaru",
    brandColor: "#6D0808",
    logoUrl: "",
    footerLogoUrl: "",
    appIconUrl: "",
    faviconUrl: "",
    ogImageUrl: "",
    siteTitle: "",
    siteDescription: "",
    metaKeywords: "",
    apkUrl: "https://carikostkita.my.id/releases/CariKostKita-v1.0-release.apk",
    versionName: "v1.0",
    apkSize: "8.3 MB",
    minAndroid: "Android 8.0+",
    releaseNotes: "",
    // Banner
    bannerActive: false,
    bannerType: "promo",
    bannerText: "",
    bannerLink: "",
    // Pop-up Modal Dialog
    popupActive: false,
    popupTitle: "",
    popupContent: "",
    popupImageUrl: "",
    popupButtonLabel: "",
    popupButtonUrl: "",
    // Hero
    heroHeadline: "",
    heroSubheadline: "",
    heroCtaPrimaryLabel: "Download APK",
    heroCtaSecondaryLabel: "Lihat Fitur",
    heroCtaSecondaryLink: "#fitur",
    heroAdFreeText: "Bebas Iklan",
    heroTrustBadge1: "Mudah Digunakan",
    heroTrustBadge2: "Data Terpercaya",
    heroTrustBadge3: "Update Rutin",
    heroBadge1: "Lokasi dekat kampus & area strategis",
    heroBadge2: "Detail kost & foto kamar lengkap",
    heroImageUrl: "",
    // Contact
    whatsapp: "6281270008899",
    contactPhone: "0761-555-0123",
    supportEmail: "support@carikostkita.id",
    address: "Jl. Soekarno Hatta No. 1, Pekanbaru, Riau",
    githubUrl: "https://github.com/WalZetass-kar/CariKostKita",
    instagram: "https://instagram.com/carikostkita",
    facebook: "https://facebook.com/carikostkita",
    tiktok: "https://tiktok.com/@carikostkita",
    youtube: "",
    linkedin: "",
    // Sections
    ownerTitle: "Anda punya kost di Pekanbaru?",
    ownerIntro: "Daftarkan kost Anda di CariKostKita agar lebih mudah ditemukan calon penyewa mahasiswa dan pekerja tanpa komisi perantara.",
    ownerWaLabel: "Daftar via WhatsApp",
    aboutTitle: "Dibangun untuk Kebutuhan Pencari Kost",
    aboutStory: "CariKostKita adalah aplikasi yang dikembangkan untuk membantu masyarakat, terutama anak rantau dan mahasiswa, dalam mencari kost dengan lebih mudah, cepat, dan terpercaya.",
    feedbackActive: true,
    feedbackTitle: "Bantu kami menyempurnakan CariKostKita",
    feedbackDesc: "Menemukan bug atau punya usulan fitur untuk CariKostKita? Sampaikan masukan Anda langsung ke admin WhatsApp kami.",
    feedbackButtonLabel: "Kirim Masukan via WhatsApp",
    finalCtaEyebrow: "JANGAN TUNGGU LAGI!",
    finalCtaTitle: "Yuk, Temukan Kost Terbaikmu Sekarang!",
    finalCtaDesc: "Download CariKostKita sekarang dan mulai pencarian kost impianmu.",
    finalCtaButtonLabel: "Download APK Sekarang",
    footerTagline: "Kost terbaik, untuk masa depanmu.",
    footerCopyright: "© 2026 CariKostKita. All rights reserved.",
    securityModalActive: true,
    securityModalTitle: "Panduan Dialog Download Android",
    securityModalDesc: "Saat mengunduh berkas APK di luar Google Play Store, peramban (Chrome) akan menampilkan pesan standar keamanan:",
    securityModalNote: "Berkas APK CariKostKita 100% aman dan diverifikasi langsung dari repositori resmi proyek.",
    legalPrivacy: "Kebijakan Privasi CariKostKita: Kami menghargai privasi Anda dan hanya menggunakan data untuk keperluan operasional layanan pencarian kost.",
    legalTerms: "Syarat & Ketentuan CariKostKita: Layanan ini disediakan secara gratis untuk mempermudah pencarian kost di Pekanbaru.",
    // Lists
    navLinks: [],
    trustItems: [],
    featureItems: [],
    installSteps: [],
    ownerSteps: [],
    faqItems: [],
  });

  // Modal editors state
  const [modalItem, setModalItem] = useState(null); // { type, mode, index, data }
  const [confirmDelete, setConfirmDelete] = useState(null); // { type, index, title }
  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Baseline of the last confirmed content. Only the difference against this
  // baseline is sent to the backend, so a save can never reset a field the
  // administrator did not touch.
  const baselineRef = useRef(null);
  const [saveReport, setSaveReport] = useState(null);

  const tabs = [
    "Branding & SEO",
    "Navigasi",
    "Hero & Banner",
    "Kepercayaan",
    "Fitur Aplikasi",
    "Panduan Install",
    "Pemilik Kost",
    "Tentang & Kontak",
    "FAQ",
    "Feedback & CTA",
    "Footer & Legal",
  ];

  // Load settings on mount
  useEffect(() => {
    let active = true;
    setLoading(true);
    api("settings/landing")
      .then((res) => {
        if (!active) return;
        const s = res?.system || res?.data || res || {};
        const merged = { ...s };
        setSettings((prev) => {
          const next = {
            ...prev,
            ...merged,
            navLinks: Array.isArray(s.navLinks) && s.navLinks.length ? s.navLinks : (Array.isArray(s.nav_links) && s.nav_links.length ? s.nav_links : prev.navLinks),
            trustItems: Array.isArray(s.trustItems) && s.trustItems.length ? s.trustItems : (Array.isArray(s.trust_items) && s.trust_items.length ? s.trust_items : prev.trustItems),
            featureItems: Array.isArray(s.featureItems) && s.featureItems.length ? s.featureItems : (Array.isArray(s.feature_items) && s.feature_items.length ? s.feature_items : prev.featureItems),
            installSteps: Array.isArray(s.installSteps) && s.installSteps.length ? s.installSteps : (Array.isArray(s.install_steps) && s.install_steps.length ? s.install_steps : prev.installSteps),
            ownerSteps: Array.isArray(s.ownerSteps) && s.ownerSteps.length ? s.ownerSteps : (Array.isArray(s.owner_steps) && s.owner_steps.length ? s.owner_steps : prev.ownerSteps),
            faqItems: Array.isArray(s.faqItems) && s.faqItems.length ? s.faqItems : (Array.isArray(s.faq_items) && s.faq_items.length ? s.faq_items : prev.faqItems),
          };
          // Remember exactly what the server confirmed so the next save can
          // send only the fields that actually changed.
          baselineRef.current = next;
          return next;
        });
      })
      .catch((err) => {
        if (active) setError(err.message || "Gagal memuat pengaturan Landing Page.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleChange = (field, value) => {
    setSettings((prev) => ({ ...prev, [field]: value }));
  };

  /** Only the fields that differ from the confirmed baseline are submitted. */
  const buildDiff = () => {
    const baseline = baselineRef.current || {};
    const diff = {};
    for (const [key, value] of Object.entries(settings)) {
      if (key === "revision" || key === "updated_at") continue;
      const before = baseline[key];
      const same =
        Array.isArray(value) && Array.isArray(before)
          ? JSON.stringify(value) === JSON.stringify(before)
          : value === before;
      if (!same) diff[key] = value;
    }
    return diff;
  };

  const saveSettings = async () => {
    setSaving(true);
    setSaveError("");
    setSaveReport(null);
    try {
      const diff = buildDiff();
      if (Object.keys(diff).length === 0) {
        toast("Tidak ada perubahan yang perlu disimpan.");
        setSaving(false);
        return;
      }
      // Warna brand harus lolos kontras WCAG; server juga akan menolaknya,
      // tapi dicek di sini supaya admin dapat pesan yang jelas.
      const brandDiff = diff.brandColor ?? diff.brand_color;
      if (brandDiff !== undefined) {
        const evaluation = evaluateBrandColor(brandDiff);
        if (!evaluation.valid) {
          toast("Format warna brand tidak valid. Gunakan hex 3 atau 6 digit, contoh #6D0808.");
          setSaving(false);
          return;
        }
        if (!evaluation.allPass) {
          const worst = evaluation.worst;
          toast(
            `Warna brand ditolak: kontras ${worst.ratio.toFixed(2)}:1 pada "${worst.label}" ` +
              `(minimal 4.5:1). Pakai warna aman terdekat dari palet.`
          );
          setSaving(false);
          return;
        }
      }
      const res = await api("settings/landing", {
        method: "PATCH",
        body: diff,
      });
      const saved = res?.system || res?.data || null;
      if (saved) {
        setSettings((prev) => {
          const next = { ...prev, ...saved };
          baselineRef.current = next;
          return next;
        });
      } else {
        baselineRef.current = { ...settings };
      }
      // Invalidation is published ONLY after the backend confirms the commit.
      // The revision comes from FastAPI (single authority); subscribers use
      // it to dedupe and order rapid sequential saves.
      const revision = res?.revision ?? saved?.revision ?? 0;
      const updated_at = res?.updated_at ?? saved?.updated_at ?? null;
      const changedKeys = res?.changed_keys ?? saved?.changed_keys ?? Object.keys(diff);
      const persistence = res?.persistence ?? null;
      const inlineImages = res?.inline_images_migrated ?? [];
      setSaveReport({ revision, updated_at, changedKeys, persistence, inlineImages });
      broadcastSettingsUpdated({ revision, updated_at, changedKeys }).then((delivered) => {
        if (!delivered) {
          console.info(
            "Perubahan tersimpan di server; event real-time tidak terkirim " +
              "(Supabase Realtime belum dikonfigurasi atau offline). " +
              "Landing Page akan mengejar via version check 10 detik / saat tab fokus."
          );
        }
      });
      toast("Semua perubahan Landing Page berhasil disimpan!");
    } catch (err) {
      const message = err.message || "Gagal menyimpan perubahan.";
      setSaveError(message);
      toast(message, "error");
    } finally {
      setSaving(false);
    }
  };

  // Generic List Manipulators (Reorder, Toggle, Delete, Save)
  const moveItem = (listKey, index, direction) => {
    setSettings((prev) => {
      const list = [...(prev[listKey] || [])];
      const target = index + direction;
      if (target < 0 || target >= list.length) return prev;
      const temp = list[index];
      list[index] = list[target];
      list[target] = temp;
      // Re-assign order indices
      const updated = list.map((item, i) => ({ ...item, order: i + 1 }));
      return { ...prev, [listKey]: updated };
    });
  };

  const toggleItemActive = (listKey, index) => {
    setSettings((prev) => {
      const list = [...(prev[listKey] || [])];
      list[index] = { ...list[index], is_active: !list[index].is_active };
      return { ...prev, [listKey]: list };
    });
  };

  const deleteItem = (listKey, index) => {
    setSettings((prev) => {
      const list = [...(prev[listKey] || [])];
      list.splice(index, 1);
      const updated = list.map((item, i) => ({ ...item, order: i + 1 }));
      return { ...prev, [listKey]: updated };
    });
    setConfirmDelete(null);
  };

  const saveModalItem = (itemData) => {
    if (!modalItem) return;
    const { type, mode, index } = modalItem;
    setSettings((prev) => {
      const list = [...(prev[type] || [])];
      if (mode === "add") {
        list.push({ ...itemData, id: `${type}-${Date.now()}`, order: list.length + 1, is_active: true });
      } else {
        list[index] = { ...list[index], ...itemData };
      }
      return { ...prev, [type]: list };
    });
    setModalItem(null);
  };

  useEffect(() => {
    if (!menuDropdownOpen) return;
    const onOutside = (e) => {
      if (!menuDropdownRef.current?.contains(e.target)) {
        setMenuDropdownOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuDropdownOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuDropdownOpen]);

  const buildListItemActions = (listKey, item, idx, total, itemLabel, allowToggle = true) => [
    {
      label: "Edit Konten Item",
      description: "Ubah teks, tautan atau ikon",
      icon: Pencil,
      onClick: () =>
        setModalItem({
          type: listKey,
          mode: "edit",
          index: idx,
          data: { ...item },
        }),
    },
    {
      label: item.is_active !== false ? "Sembunyikan (Nonaktifkan)" : "Tampilkan (Aktifkan)",
      description: item.is_active !== false ? "Sembunyikan dari halaman utama" : "Tampilkan kembali di halaman utama",
      icon: item.is_active !== false ? EyeOff : Eye,
      tone: item.is_active !== false ? "warning" : "success",
      hidden: !allowToggle,
      onClick: () => toggleItemActive(listKey, idx),
    },
    {
      label: "Pindahkan ke Atas",
      description: "Naikkan urutan tampilan",
      icon: ArrowUp,
      dividerBefore: true,
      disabled: idx === 0,
      onClick: () => moveItem(listKey, idx, -1),
    },
    {
      label: "Pindahkan ke Bawah",
      description: "Turunkan urutan tampilan",
      icon: ArrowDown,
      disabled: idx === total - 1,
      onClick: () => moveItem(listKey, idx, 1),
    },
    {
      label: "Hapus Item",
      description: "Hapus dari daftar konten",
      icon: Trash2,
      tone: "danger",
      dividerBefore: true,
      onClick: () =>
        setConfirmDelete({
          type: listKey,
          index: idx,
          title: `Hapus "${itemLabel}"?`,
        }),
    },
  ];

  // Upload handlers
  const handleFileUpload = async (event, fieldName, isApk = false) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (isApk) setUploadingApk(true);
    else setUploadingImg(true);

    try {
      const uploadFile = isApk
        ? file
        : await prepareImageFile(file, fieldName === "heroImageUrl" ? 1600 : 1200);
      const formData = new FormData();
      formData.append("file", uploadFile, uploadFile.name || file.name);
      if (isApk) formData.append("version", settings.versionName || "");

      const endpoint = isApk ? "/api/admin/upload-apk" : "/api/admin/upload-image";
      const res = await fetch(endpoint, { method: "POST", body: formData });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(json.error || "Gagal mengunggah berkas.");
      }
      handleChange(fieldName, json.url);
      if (isApk) {
        if (json.size) handleChange("apkSize", json.size);
        toast(
          "APK berhasil diunggah. Klik Simpan Perubahan untuk menerbitkannya di Landing Page."
        );
      } else {
        toast("Gambar berhasil diunggah dan siap disimpan.");
      }
    } catch (err) {
      toast(err.message || "Gagal upload.", "error");
    } finally {
      if (isApk) setUploadingApk(false);
      else setUploadingImg(false);
      event.target.value = "";
    }
  };

  if (loading) {
    return (
      <Panel>
        <LoadingState rows={6} />
      </Panel>
    );
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => window.location.reload()} />;
  }

  const legacyInlineImageFields = Array.from(
    new Set(
      Object.entries(settings)
        .filter(([, value]) => typeof value === "string" && value.startsWith("data:image/"))
        .map(([key]) => key)
    )
  );

  const currentSectionMeta =
    LANDING_MENU_SECTIONS.find((sec) => sec.key === activeTab) || LANDING_MENU_SECTIONS[0];
  const CurrentSectionIcon = currentSectionMeta.icon || Layers;
  const isSectionVisible = (key) => showAllDropdowns || activeTab === key;

  return (
    <div className="space-y-4">
      {/* Header bar */}
      <Panel className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <PanelTitle eyebrow="Manajemen Konten CMS" title="Pengelolaan 100% Landing Page" />
          <p className="text-xs sm:text-sm text-muted">
            Atur dan kendalikan seluruh teks, gambar, navigasi, fitur, FAQ, warna brand, dan legalitas Landing Page secara langsung.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="https://www.carikostkita.my.id"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-line bg-paper text-xs font-bold text-ink hover:border-muted transition"
          >
            <Globe size={15} />
            <span>Lihat Live Website</span>
            <ExternalLink size={13} className="text-muted" />
          </a>
          <PrimaryButton onClick={saveSettings} loading={saving}>
            <Save size={16} />
            <span>Simpan Perubahan</span>
          </PrimaryButton>
        </div>
      </Panel>

      {saveError && (
        <div className="rounded-lg border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          {saveError}
        </div>
      )}

      {legacyInlineImageFields.length > 0 && (
        <div className="rounded-lg border border-warn-fg/40 bg-warn-bg/40 px-4 py-3 text-xs text-ink">
          <p className="font-bold">Gambar lama masih tersimpan sebagai Base64.</p>
          <p className="mt-1 text-muted">
            Klik <strong>Simpan Perubahan</strong> sekali. Dashboard akan memindahkan{" "}
            <span className="font-mono">{legacyInlineImageFields.join(", ")}</span> ke penyimpanan
            objek secara otomatis sebelum menyimpan teks lainnya.
          </p>
        </div>
      )}

      {saveReport && (
        <div className="rounded-lg border border-line bg-paper px-4 py-3 text-xs text-muted space-y-1">
          <p className="font-bold text-ink">
            Perubahan tersimpan di database (revisi {saveReport.revision || "—"})
          </p>
          <p>
            Field yang diperbarui:{" "}
            <span className="font-mono">
              {(saveReport.changedKeys || []).join(", ") || "—"}
            </span>
          </p>
          {(saveReport.inlineImages || []).length > 0 && (
            <p className="text-accent">
              Gambar Base64 dipindahkan ke penyimpanan objek:{" "}
              <span className="font-mono">{saveReport.inlineImages.join(", ")}</span>
            </p>
          )}
          {saveReport.persistence && saveReport.persistence.revision_durable === false && (
            <p className="text-warn-fg">
              Penyimpanan berjalan, tetapi revisi belum dipatok di database. Jalankan ulang
              migration <span className="font-mono">supabase_landing_settings_persistence.sql</span>.
            </p>
          )}
        </div>
      )}

      {/* Dropdown Selector Menu Konten Landing Page */}
      <Panel className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div ref={menuDropdownRef} className="relative flex-1 max-w-xl">
            <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wider text-muted">
              Pilih Menu Bagian Konten Landing Page ({LANDING_MENU_SECTIONS.length} Modul)
            </span>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={menuDropdownOpen}
              onClick={() => setMenuDropdownOpen((o) => !o)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-field/70 px-3.5 py-2.5 text-left shadow-2xs transition hover:border-maroon/50 hover:bg-field"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-maroon text-[#EEEAD7]">
                  <CurrentSectionIcon size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <strong className="truncate text-sm font-extrabold text-ink">
                      {currentSectionMeta.title}
                    </strong>
                    {currentSectionMeta.countKey && Array.isArray(settings[currentSectionMeta.countKey]) && (
                      <span className="rounded-full bg-maroon/12 px-2 py-0.5 text-[10px] font-extrabold text-maroon">
                        {settings[currentSectionMeta.countKey].length} item
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted">{currentSectionMeta.subtitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="hidden sm:inline text-xs font-bold text-accent">Ganti Menu</span>
                <ChevronDown
                  size={17}
                  className={`text-muted transition-transform duration-200 ${menuDropdownOpen ? "rotate-180 text-maroon" : ""}`}
                />
              </div>
            </button>

            {menuDropdownOpen && (
              <div
                role="listbox"
                className="animate-fade-in absolute left-0 right-0 z-40 mt-2 max-h-[26rem] overflow-y-auto rounded-xl border border-line bg-paper p-2 shadow-2xl ring-1 ring-black/5"
              >
                <div className="px-2.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-muted border-b border-line/60 mb-1">
                  Daftar Menu Konten Landing Page
                </div>
                <div className="grid gap-1 sm:grid-cols-2">
                  {LANDING_MENU_SECTIONS.map((sec, idx) => {
                    const SecIcon = sec.icon || Layers;
                    const selected = activeTab === sec.key && !showAllDropdowns;
                    const itemCount = sec.countKey && Array.isArray(settings[sec.countKey])
                      ? settings[sec.countKey].length
                      : null;
                    return (
                      <button
                        key={sec.key}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          setActiveTab(sec.key);
                          setShowAllDropdowns(false);
                          setMenuDropdownOpen(false);
                        }}
                        className={`flex items-start gap-2.5 rounded-lg p-2.5 text-left transition ${
                          selected
                            ? "border border-maroon/30 bg-maroon/10 text-ink"
                            : "hover:bg-field/80 text-ink"
                        }`}
                      >
                        <div
                          className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                            selected ? "bg-maroon text-[#EEEAD7]" : "bg-track text-muted"
                          }`}
                        >
                          <SecIcon size={15} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-extrabold">
                              {idx + 1}. {sec.title}
                            </span>
                            {itemCount !== null && (
                              <span className="rounded bg-track px-1.5 py-0.5 text-[10px] font-bold text-muted">
                                {itemCount}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">{sec.subtitle}</p>
                        </div>
                        {selected && <Check size={14} className="mt-1 shrink-0 text-maroon" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-end">
            <button
              type="button"
              onClick={() => setShowAllDropdowns((v) => !v)}
              className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-xs font-extrabold transition ${
                showAllDropdowns
                  ? "border-maroon bg-maroon text-[#EEEAD7]"
                  : "border-line bg-paper text-ink hover:bg-field"
              }`}
            >
              <Layers size={15} />
              <span>{showAllDropdowns ? "Tampilan Per Menu Dropdown" : "Tampilkan Semua Menu"}</span>
            </button>
          </div>
        </div>
      </Panel>

      {/* Tab 1: Branding, Warna & SEO */}
      {isSectionVisible("Branding & SEO") && (
        <div className="max-w-5xl space-y-4">
          <CollapsibleSection
            eyebrow="Branding & Tema"
            title="Identitas Brand, Wilayah & Warna Utama"
            description="Sesuaikan nama aplikasi, tagline, wilayah layanan, dan warna aksen utama website."
            icon={Palette}
            defaultOpen
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Nama Aplikasi / Brand"
                value={settings.appName || ""}
                onChange={(e) => handleChange("appName", e.target.value)}
                placeholder="CariKostKita"
                required
              />
              <Field
                label="Tagline Brand"
                value={settings.tagline || ""}
                onChange={(e) => handleChange("tagline", e.target.value)}
                placeholder="Temukan Kost Nyaman & Terpercaya di Pekanbaru"
              />
              <Field
                label="Kota / Wilayah Layanan Utama"
                value={settings.targetCity || ""}
                onChange={(e) => handleChange("targetCity", e.target.value)}
                placeholder="Pekanbaru"
                hint="Otomatis menyatu di seluruh teks website"
                required
              />
              <div className="sm:col-span-2">
                <BrandColorField
                  value={settings.brandColor || "#6D0808"}
                  onChange={(next) => handleChange("brandColor", next)}
                />
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Aset Visual"
            title="Logo Navbar, Logo Footer, Favicon & Ikon Aplikasi"
            description="Unggah atau atur URL logo header, logo footer, favicon browser, dan ikon APK."
            icon={ImageIcon}
            defaultOpen={false}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              {/* 1. Logo Navbar Header */}
              <div className="rounded-xl border border-line bg-track/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-ink">1. Logo Navbar Header</span>
                  {settings.logoUrl && (
                    <button
                      type="button"
                      onClick={() => handleChange("logoUrl", "")}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg border border-line bg-field flex items-center justify-center overflow-hidden shrink-0">
                    {settings.logoUrl ? (
                      <img src={settings.logoUrl} alt="Navbar Logo" className="w-full h-full object-contain p-1" />
                    ) : (
                      <Globe size={20} className="text-muted" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Field
                      value={settings.logoUrl || ""}
                      onChange={(e) => handleChange("logoUrl", e.target.value)}
                      placeholder="https://... atau upload file"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-accent cursor-pointer hover:underline">
                  <Upload size={13} />
                  <span>Upload Logo Navbar</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "logoUrl")}
                    disabled={uploadingImg}
                  />
                </label>
              </div>

              {/* 2. Logo Footer Website */}
              <div className="rounded-xl border border-line bg-track/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-ink">2. Logo Footer Website</span>
                  {settings.footerLogoUrl && (
                    <button
                      type="button"
                      onClick={() => handleChange("footerLogoUrl", "")}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg border border-line bg-field flex items-center justify-center overflow-hidden shrink-0">
                    {settings.footerLogoUrl || settings.logoUrl ? (
                      <img src={settings.footerLogoUrl || settings.logoUrl} alt="Footer Logo" className="w-full h-full object-contain p-1" />
                    ) : (
                      <Globe size={20} className="text-muted" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Field
                      value={settings.footerLogoUrl || ""}
                      onChange={(e) => handleChange("footerLogoUrl", e.target.value)}
                      placeholder="Jika kosong, gunakan logo navbar"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-accent cursor-pointer hover:underline">
                  <Upload size={13} />
                  <span>Upload Logo Footer</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "footerLogoUrl")}
                    disabled={uploadingImg}
                  />
                </label>
              </div>

              {/* 3. Favicon Browser */}
              <div className="rounded-xl border border-line bg-track/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-ink">3. Favicon Browser Tab</span>
                  {settings.faviconUrl && (
                    <button
                      type="button"
                      onClick={() => handleChange("faviconUrl", "")}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg border border-line bg-field flex items-center justify-center overflow-hidden shrink-0">
                    {settings.faviconUrl ? (
                      <img src={settings.faviconUrl} alt="Favicon" className="w-6 h-6 object-contain" />
                    ) : (
                      <Globe size={20} className="text-muted" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Field
                      value={settings.faviconUrl || ""}
                      onChange={(e) => handleChange("faviconUrl", e.target.value)}
                      placeholder="/favicon.ico atau https://..."
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-accent cursor-pointer hover:underline">
                  <Upload size={13} />
                  <span>Upload Favicon</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "faviconUrl")}
                    disabled={uploadingImg}
                  />
                </label>
              </div>

              {/* 4. Ikon Aplikasi (App Icon) */}
              <div className="rounded-xl border border-line bg-track/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-ink">4. Ikon Aplikasi (App Icon)</span>
                  {settings.appIconUrl && (
                    <button
                      type="button"
                      onClick={() => handleChange("appIconUrl", "")}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl border border-line bg-field flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                    {settings.appIconUrl || settings.logoUrl ? (
                      <img src={settings.appIconUrl || settings.logoUrl} alt="App Icon" className="w-full h-full object-cover" />
                    ) : (
                      <Bolt size={20} className="text-muted" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Field
                      value={settings.appIconUrl || ""}
                      onChange={(e) => handleChange("appIconUrl", e.target.value)}
                      placeholder="Ikon APK / mockup aplikasi"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-accent cursor-pointer hover:underline">
                  <Upload size={13} />
                  <span>Upload Ikon Aplikasi</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "appIconUrl")}
                    disabled={uploadingImg}
                  />
                </label>
              </div>
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Pencarian & Sosial"
            title="Optimasi Mesin Pencari (SEO) & OpenGraph"
            description="Pengaturan judul halaman, deskripsi meta, kata kunci, dan gambar pratinjau WhatsApp/sosial media."
            icon={Search}
            defaultOpen={false}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="SEO Meta Title"
                className="sm:col-span-2"
                value={settings.siteTitle || ""}
                onChange={(e) => handleChange("siteTitle", e.target.value)}
                placeholder="CariKostKita — Download Aplikasi Pencarian Kost Pekanbaru (APK)"
              />
              <TextArea
                label="SEO Meta Description"
                className="sm:col-span-2"
                value={settings.siteDescription || ""}
                onChange={(e) => handleChange("siteDescription", e.target.value)}
                placeholder="Aplikasi Android ringan untuk mencari kost di Pekanbaru. Foto asli, lokasi presisi..."
              />
              <Field
                label="Meta Keywords (Pisahkan dengan koma)"
                className="sm:col-span-2"
                value={settings.metaKeywords || ""}
                onChange={(e) => handleChange("metaKeywords", e.target.value)}
                placeholder="cari kost pekanbaru, kost UIR, kost UNRI, kost Bukit Raya, APK CariKostKita"
              />
              <div className="sm:col-span-2 rounded-xl border border-line bg-track/20 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-ink">OpenGraph Social Share Preview Image (1200x630)</span>
                  {settings.ogImageUrl && (
                    <button
                      type="button"
                      onClick={() => handleChange("ogImageUrl", "")}
                      className="text-[11px] font-bold text-red-600 hover:underline"
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-20 h-12 rounded-lg border border-line bg-field flex items-center justify-center overflow-hidden shrink-0">
                    {settings.ogImageUrl ? (
                      <img src={settings.ogImageUrl} alt="OG Preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={20} className="text-muted" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Field
                      value={settings.ogImageUrl || ""}
                      onChange={(e) => handleChange("ogImageUrl", e.target.value)}
                      placeholder="/og-image.jpg atau https://..."
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-accent cursor-pointer hover:underline">
                  <Upload size={13} />
                  <span>Upload Gambar OpenGraph</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "ogImageUrl")}
                    disabled={uploadingImg}
                  />
                </label>
              </div>
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* Tab 2: Header & Navigasi */}
      {isSectionVisible("Navigasi") && (
        <Panel className="max-w-5xl p-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="font-extrabold text-base text-ink mb-0.5 flex items-center gap-2">
                <Layers size={18} className="text-accent" />
                <span>Menu Navigasi Header & Mobile Drawer</span>
              </h3>
              <p className="text-xs text-muted">Kelola item menu navbar atas dan navigasi drawer smartphone.</p>
            </div>
            <PrimaryButton
              onClick={() =>
                setModalItem({
                  type: "navLinks",
                  mode: "add",
                  data: { label: "", href: "#", is_active: true },
                })
              }
              className="w-auto self-start sm:self-auto"
            >
              <Plus size={16} />
              <span>Tambah Menu</span>
            </PrimaryButton>
          </div>

          {(!settings.navLinks || settings.navLinks.length === 0) ? (
            <p className="text-xs text-muted italic p-6 text-center">
              Belum ada menu navigasi kustom. Menu standar bawaan akan ditampilkan.
            </p>
          ) : (
            <DataTable
              framed={false}
              minWidth="520px"
              headers={[
                "Urutan",
                "Label Menu Navigasi",
                "Target / Tautan",
                "Status Tampil",
                { title: "Aksi", align: "text-right", className: "w-32" },
              ]}
            >
              {(settings.navLinks || []).map((item, idx) => (
                <tr key={item.id || idx}>
                  <Td className="w-16">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-maroon/10 text-xs font-extrabold text-maroon">
                      {idx + 1}
                    </span>
                  </Td>
                  <Td className="font-extrabold text-ink">{item.label}</Td>
                  <Td className="font-mono text-xs text-muted">{item.href}</Td>
                  <Td>
                    <Badge status={item.is_active !== false ? "Aktif" : "Nonaktif"} size="sm" />
                  </Td>
                  <Td align="right">
                    <ActionDropdown
                      items={buildListItemActions("navLinks", item, idx, settings.navLinks.length, item.label, true)}
                    />
                  </Td>
                </tr>
              ))}
            </DataTable>
          )}
        </Panel>
      )}

      {/* Tab 3: Hero & Banner */}
      {isSectionVisible("Hero & Banner") && (
        <div className="max-w-5xl space-y-4">
          <CollapsibleSection
            eyebrow="Headline & APK"
            title="Teks Utama Hero & Berkas Download APK"
            description="Atur headline H1, subheadline, tombol CTA utama, dan unggah file APK rilis terbaru."
            icon={Sparkles}
            defaultOpen
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Headline Utama (H1)"
                className="sm:col-span-2"
                value={settings.heroHeadline || ""}
                onChange={(e) => handleChange("heroHeadline", e.target.value)}
                placeholder="Temukan Kost Nyaman & Terpercaya di Pekanbaru"
              />
              <TextArea
                label="Subheadline / Deskripsi Hero"
                className="sm:col-span-2"
                value={settings.heroSubheadline || ""}
                onChange={(e) => handleChange("heroSubheadline", e.target.value)}
                placeholder="CariKostKita hadir untuk memudahkan kamu menemukan kost terbaik..."
              />
              <Field
                label="Label Tombol Utama (CTA 1)"
                value={settings.heroCtaPrimaryLabel || "Download APK"}
                onChange={(e) => handleChange("heroCtaPrimaryLabel", e.target.value)}
              />
              <Field
                label="URL Download APK"
                value={settings.apkUrl || ""}
                onChange={(e) => handleChange("apkUrl", e.target.value)}
                placeholder="https://carikostkita.my.id/releases/CariKostKita-v1.0-release.apk"
              />
              <div className="sm:col-span-2 rounded-xl border border-dashed border-accent/40 bg-accent/5 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-extrabold text-ink">
                      <FileArchive size={17} className="text-accent shrink-0" />
                      <span>Unggah Berkas APK Langsung</span>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Berkas disimpan di penyimpanan objek dan URL-nya otomatis mengisi kolom di atas.
                      Maksimal 4 MB. Setelah unggah, klik <strong>Simpan Perubahan</strong>.
                    </p>
                    {settings.apkUrl && (
                      <p className="mt-1 truncate font-mono text-[11px] text-muted" title={settings.apkUrl}>
                        {settings.apkUrl}
                      </p>
                    )}
                  </div>
                  <label className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3.5 py-2 text-xs font-bold text-accent transition hover:bg-accent/20 sm:w-auto cursor-pointer">
                    <Upload size={14} className={uploadingApk ? "animate-spin" : ""} />
                    <span>{uploadingApk ? "Mengunggah..." : "Pilih File APK"}</span>
                    <input
                      type="file"
                      accept=".apk,application/vnd.android.package-archive"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, "apkUrl", true)}
                      disabled={uploadingApk}
                    />
                  </label>
                </div>
              </div>
              <Field
                label="Label Tombol Kedua (CTA 2)"
                value={settings.heroCtaSecondaryLabel || "Lihat Fitur"}
                onChange={(e) => handleChange("heroCtaSecondaryLabel", e.target.value)}
              />
              <Field
                label="Tautan Tombol Kedua"
                value={settings.heroCtaSecondaryLink || "#fitur"}
                onChange={(e) => handleChange("heroCtaSecondaryLink", e.target.value)}
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Pengumuman Atas"
            title="Bilah Pengumuman & Promosi (Top Banner)"
            description="Pita informasi atau promosi yang tampil di bagian paling atas halaman utama."
            icon={Megaphone}
            badge={settings.bannerActive ? "Aktif" : "Nonaktif"}
            defaultOpen={false}
          >
            <div className="mb-4 flex items-center justify-between rounded-lg border border-line bg-field/50 px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink">Tampilkan Bilah Pengumuman di Website</span>
              <input
                type="checkbox"
                checked={Boolean(settings.bannerActive)}
                onChange={(e) => handleChange("bannerActive", e.target.checked)}
                className="w-4 h-4 rounded border-line text-accent focus:ring-accent"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Pesan Banner"
                className="sm:col-span-2"
                value={settings.bannerText || ""}
                onChange={(e) => handleChange("bannerText", e.target.value)}
                placeholder="Promo Rilis Resmi: Listing Kost Gratis untuk Pemilik Kost di Pekanbaru!"
              />
              <Field
                label="Tautan Tombol Banner"
                value={settings.bannerLink || ""}
                onChange={(e) => handleChange("bannerLink", e.target.value)}
                placeholder="#pemilik atau https://..."
              />
              <SelectField
                label="Tipe Tampilan Banner"
                value={settings.bannerType || "promo"}
                onChange={(e) => handleChange("bannerType", e.target.value)}
                options={[
                  ["promo", "Promo (Gradien Aksen Menarik)"],
                  ["info", "Informasi Penting (Elegan Netral)"],
                  ["warning", "Pemberitahuan Sistem (Kuning Waspada)"],
                ]}
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Dialog Interaktif"
            title="Modal Pop-up Beranda Otomatis"
            description="Dialog pengumuman yang muncul otomatis saat pengunjung membuka Landing Page."
            icon={Layers}
            badge={settings.popupActive ? "Aktif" : "Nonaktif"}
            defaultOpen={false}
          >
            <div className="mb-4 flex items-center justify-between rounded-lg border border-line bg-field/50 px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink">Aktifkan Dialog Pop-up Beranda</span>
              <input
                type="checkbox"
                checked={Boolean(settings.popupActive)}
                onChange={(e) => handleChange("popupActive", e.target.checked)}
                className="w-4 h-4 rounded border-line text-accent focus:ring-accent"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Judul Pop-up"
                className="sm:col-span-2"
                value={settings.popupTitle || ""}
                onChange={(e) => handleChange("popupTitle", e.target.value)}
                placeholder="Selamat Datang di CariKostKita!"
              />
              <TextArea
                label="Konten / Pesan Pop-up"
                className="sm:col-span-2"
                value={settings.popupContent || ""}
                onChange={(e) => handleChange("popupContent", e.target.value)}
                placeholder="Tulis pesan pengumuman penting, diskon, atau event khusus di sini..."
              />
              <div className="sm:col-span-2">
                <Field
                  label="URL Banner / Gambar Pop-up (Opsional)"
                  value={settings.popupImageUrl || ""}
                  onChange={(e) => handleChange("popupImageUrl", e.target.value)}
                  placeholder="https://... atau upload berkas"
                />
                <div className="flex items-center gap-3 mt-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-accent cursor-pointer hover:underline">
                    <Upload size={13} />
                    <span>Upload Gambar Pop-up</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, "popupImageUrl")}
                      disabled={uploadingImg}
                    />
                  </label>
                  {settings.popupImageUrl && (
                    <button
                      type="button"
                      onClick={() => handleChange("popupImageUrl", "")}
                      className="text-xs font-bold text-red-600 hover:underline"
                    >
                      Hapus Gambar
                    </button>
                  )}
                </div>
              </div>
              <Field
                label="Label Tombol Aksi Pop-up (Opsional)"
                value={settings.popupButtonLabel || ""}
                onChange={(e) => handleChange("popupButtonLabel", e.target.value)}
                placeholder="Lihat Sekarang"
              />
              <Field
                label="Tautan Tombol Aksi Pop-up (Opsional)"
                value={settings.popupButtonUrl || ""}
                onChange={(e) => handleChange("popupButtonUrl", e.target.value)}
                placeholder="#pemilik atau https://..."
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Spesifikasi & Visual 3D"
            title="Spesifikasi Rilis APK & Layar Showcase 3D"
            description="Versi rilis, ukuran file, minimum Android, trust badge, dan gambar mockup smartphone 3D."
            icon={ImageIcon}
            defaultOpen={false}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Spesifikasi: Versi Rilis"
                value={settings.versionName || ""}
                onChange={(e) => handleChange("versionName", e.target.value)}
                placeholder="v1.0"
              />
              <Field
                label="Spesifikasi: Ukuran File APK"
                value={settings.apkSize || ""}
                onChange={(e) => handleChange("apkSize", e.target.value)}
                placeholder="8.3 MB"
              />
              <Field
                label="Spesifikasi: Minimum OS Android"
                value={settings.minAndroid || ""}
                onChange={(e) => handleChange("minAndroid", e.target.value)}
                placeholder="Android 8.0+"
              />
              <Field
                label="Spesifikasi: Teks Keunggulan"
                value={settings.heroAdFreeText || "Bebas Iklan"}
                onChange={(e) => handleChange("heroAdFreeText", e.target.value)}
                placeholder="Bebas Iklan"
              />
              <Field
                label="Trust Badge Bawah 1"
                value={settings.heroTrustBadge1 || "Mudah Digunakan"}
                onChange={(e) => handleChange("heroTrustBadge1", e.target.value)}
              />
              <Field
                label="Trust Badge Bawah 2"
                value={settings.heroTrustBadge2 || "Data Terpercaya"}
                onChange={(e) => handleChange("heroTrustBadge2", e.target.value)}
              />
              <Field
                label="Trust Badge Bawah 3"
                className="sm:col-span-2"
                value={settings.heroTrustBadge3 || "Update Rutin"}
                onChange={(e) => handleChange("heroTrustBadge3", e.target.value)}
              />
              <Field
                label="Kartu Melayang Atas (Floating Card 1)"
                value={settings.heroBadge1 || ""}
                onChange={(e) => handleChange("heroBadge1", e.target.value)}
                placeholder="Lokasi dekat kampus & area strategis"
              />
              <Field
                label="Kartu Melayang Bawah (Floating Card 2)"
                value={settings.heroBadge2 || ""}
                onChange={(e) => handleChange("heroBadge2", e.target.value)}
                placeholder="Detail kost & foto kamar lengkap"
              />
              <div className="sm:col-span-2">
                <Field
                  label="URL Gambar Showcase Layar Ponsel 3D (Opsional)"
                  value={settings.heroImageUrl || ""}
                  onChange={(e) => handleChange("heroImageUrl", e.target.value)}
                  placeholder="/uploads/showcase.png atau https://..."
                  hint="Jika diisi, gambar ini langsung menggantikan mockup default pada layar smartphone 3D hero."
                />
                <label className="inline-flex items-center gap-1.5 mt-2 text-xs font-bold text-accent cursor-pointer hover:underline">
                  <Upload size={13} />
                  <span>{uploadingImg ? "Mengunggah..." : "Upload Gambar Showcase Baru"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileUpload(e, "heroImageUrl")}
                    disabled={uploadingImg}
                  />
                </label>
              </div>
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* Tab 4: Kepercayaan (Trust Cards) */}
      {isSectionVisible("Kepercayaan") && (
        <Panel className="max-w-5xl p-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="font-extrabold text-base text-ink mb-0.5 flex items-center gap-2">
                <ShieldCheck size={18} className="text-accent" />
                <span>Kartu Kepercayaan Aplikasi</span>
              </h3>
              <p className="text-xs text-muted">
                Pilar keunggulan aplikasi (resmi terverifikasi, hemat kuota, izin masuk akal, dsb).
              </p>
            </div>
            <PrimaryButton
              onClick={() =>
                setModalItem({
                  type: "trustItems",
                  mode: "add",
                  data: { icon: "shield", title: "", desc: "", is_active: true },
                })
              }
              className="w-auto self-start sm:self-auto"
            >
              <Plus size={16} />
              <span>Tambah Kartu</span>
            </PrimaryButton>
          </div>

          <DataTable
            framed={false}
            minWidth="560px"
            headers={[
              "No",
              "Judul & Penjelasan Kartu Kepercayaan",
              "Ikon",
              "Status",
              { title: "Aksi", align: "text-right", className: "w-32" },
            ]}
          >
            {(settings.trustItems || []).map((item, idx) => (
              <tr key={item.id || idx}>
                <Td className="w-14">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-accent/10 text-xs font-extrabold text-accent">
                    {idx + 1}
                  </span>
                </Td>
                <Td className="max-w-md">
                  <p className="font-extrabold text-sm text-ink">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted leading-relaxed">{item.desc}</p>
                </Td>
                <Td>
                  <span className="rounded bg-field px-2 py-0.5 font-mono text-xs text-muted">
                    {item.icon || "shield"}
                  </span>
                </Td>
                <Td>
                  <Badge status={item.is_active !== false ? "Aktif" : "Nonaktif"} size="sm" />
                </Td>
                <Td align="right">
                  <ActionDropdown
                    items={buildListItemActions("trustItems", item, idx, settings.trustItems.length, item.title, true)}
                  />
                </Td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}

      {/* Tab 5: Fitur Aplikasi */}
      {isSectionVisible("Fitur Aplikasi") && (
        <Panel className="max-w-5xl p-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="font-extrabold text-base text-ink mb-0.5 flex items-center gap-2">
                <Sliders size={18} className="text-accent" />
                <span>Kartu Fitur Aplikasi</span>
              </h3>
              <p className="text-xs text-muted">Fitur-fitur unggulan yang ditampilkan di section #fitur.</p>
            </div>
            <PrimaryButton
              onClick={() =>
                setModalItem({
                  type: "featureItems",
                  mode: "add",
                  data: { icon: "search", title: "", desc: "", is_active: true },
                })
              }
              className="w-auto self-start sm:self-auto"
            >
              <Plus size={16} />
              <span>Tambah Fitur</span>
            </PrimaryButton>
          </div>

          <DataTable
            framed={false}
            minWidth="560px"
            headers={[
              "No",
              "Nama Fitur & Deskripsi",
              "Ikon",
              "Status",
              { title: "Aksi", align: "text-right", className: "w-32" },
            ]}
          >
            {(settings.featureItems || []).map((item, idx) => (
              <tr key={item.id || idx}>
                <Td className="w-14">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-accent/10 text-xs font-extrabold text-accent">
                    {idx + 1}
                  </span>
                </Td>
                <Td className="max-w-md">
                  <p className="font-extrabold text-sm text-ink">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted leading-relaxed">{item.desc}</p>
                </Td>
                <Td>
                  <span className="rounded bg-field px-2 py-0.5 font-mono text-xs text-muted">
                    {item.icon || "search"}
                  </span>
                </Td>
                <Td>
                  <Badge status={item.is_active !== false ? "Aktif" : "Nonaktif"} size="sm" />
                </Td>
                <Td align="right">
                  <ActionDropdown
                    items={buildListItemActions("featureItems", item, idx, settings.featureItems.length, item.title, true)}
                  />
                </Td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}

      {/* Tab 6: Panduan Install */}
      {isSectionVisible("Panduan Install") && (
        <Panel className="max-w-5xl p-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="font-extrabold text-base text-ink mb-0.5 flex items-center gap-2">
                <ListOrdered size={18} className="text-accent" />
                <span>Langkah Panduan Instalasi APK</span>
              </h3>
              <p className="text-xs text-muted">Langkah instalasi interaktif yang terhubung ke mockup simulasi 3D.</p>
            </div>
            <PrimaryButton
              onClick={() =>
                setModalItem({
                  type: "installSteps",
                  mode: "add",
                  data: { step_number: String((settings.installSteps || []).length + 1), title: "", desc: "", is_active: true },
                })
              }
              className="w-auto self-start sm:self-auto"
            >
              <Plus size={16} />
              <span>Tambah Langkah</span>
            </PrimaryButton>
          </div>

          <DataTable
            framed={false}
            minWidth="520px"
            headers={[
              "Langkah",
              "Judul & Instruksi Instalasi",
              { title: "Aksi", align: "text-right", className: "w-32" },
            ]}
          >
            {(settings.installSteps || []).map((item, idx) => (
              <tr key={item.id || idx}>
                <Td className="w-20">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-maroon text-xs font-extrabold text-[#EEEAD7]">
                    {item.step_number || idx + 1}
                  </span>
                </Td>
                <Td>
                  <p className="font-extrabold text-sm text-ink">{item.title}</p>
                  <p className="mt-0.5 text-xs text-muted leading-relaxed">{item.desc}</p>
                </Td>
                <Td align="right">
                  <ActionDropdown
                    items={buildListItemActions("installSteps", item, idx, settings.installSteps.length, item.title, false)}
                  />
                </Td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}

      {/* Tab 7: Khusus Pemilik Kost */}
      {isSectionVisible("Pemilik Kost") && (
        <div className="max-w-5xl space-y-4">
          <CollapsibleSection
            eyebrow="Kemitraan Pemilik"
            title="Konten Ajakan & Hotline Pemilik Kost"
            description="Judul, deskripsi ajakan bergabung, dan nomor WhatsApp pendaftaran pemilik kost."
            icon={Building2}
            defaultOpen
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Judul Section Pemilik"
                className="sm:col-span-2"
                value={settings.ownerTitle || ""}
                onChange={(e) => handleChange("ownerTitle", e.target.value)}
                placeholder="Anda punya kost di Pekanbaru?"
              />
              <TextArea
                label="Deskripsi / Ajakan"
                className="sm:col-span-2"
                value={settings.ownerIntro || ""}
                onChange={(e) => handleChange("ownerIntro", e.target.value)}
                placeholder="Daftarkan kost Anda di CariKostKita agar lebih mudah ditemukan..."
              />
              <Field
                label="Label Tombol WhatsApp Pemilik"
                value={settings.ownerWaLabel || "Daftar via WhatsApp"}
                onChange={(e) => handleChange("ownerWaLabel", e.target.value)}
              />
              <Field
                label="Nomor WhatsApp Hotline"
                value={settings.whatsapp || ""}
                onChange={(e) => handleChange("whatsapp", e.target.value)}
                placeholder="6281270008899"
              />
            </div>
          </CollapsibleSection>

          <Panel className="p-0 overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h4 className="font-extrabold text-sm sm:text-base text-ink">Tahapan Pendaftaran Pemilik Kost</h4>
                <p className="text-xs text-muted">Urutan langkah mendaftarkan properti kost di platform.</p>
              </div>
              <PrimaryButton
                onClick={() =>
                  setModalItem({
                    type: "ownerSteps",
                    mode: "add",
                    data: { title: "", is_active: true },
                  })
                }
                className="w-auto self-start sm:self-auto"
              >
                <Plus size={15} />
                <span>Tambah Langkah</span>
              </PrimaryButton>
            </div>

            <DataTable
              framed={false}
              minWidth="480px"
              headers={[
                "Tahap",
                "Deskripsi Langkah Pendaftaran",
                { title: "Aksi", align: "text-right", className: "w-32" },
              ]}
            >
              {(settings.ownerSteps || []).map((step, idx) => (
                <tr key={step.id || idx}>
                  <Td className="w-20">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 text-xs font-extrabold text-accent">
                      {idx + 1}
                    </span>
                  </Td>
                  <Td className="font-semibold text-sm text-ink">{step.title}</Td>
                  <Td align="right">
                    <ActionDropdown
                      items={buildListItemActions("ownerSteps", step, idx, settings.ownerSteps.length, step.title, false)}
                    />
                  </Td>
                </tr>
              ))}
            </DataTable>
          </Panel>
        </div>
      )}

      {/* Tab 8: Tentang & Kontak */}
      {isSectionVisible("Tentang & Kontak") && (
        <Panel className="max-w-5xl space-y-6">
          <div>
            <h3 className="font-extrabold text-base text-ink mb-1 flex items-center gap-2">
              <Users size={18} className="text-accent" />
              <span>Profil Tentang Kami & Kontak Resmi</span>
            </h3>
            <p className="text-xs text-muted">Informasi kantor, kontak narahubung, dan tautan jejaring sosial resmi.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Judul Tentang Kami"
              className="sm:col-span-2"
              value={settings.aboutTitle || ""}
              onChange={(e) => handleChange("aboutTitle", e.target.value)}
              placeholder="Dibangun untuk Kebutuhan Pencari Kost"
            />
            <TextArea
              label="Cerita / Deskripsi Tentang Kami"
              className="sm:col-span-2"
              value={settings.aboutStory || ""}
              onChange={(e) => handleChange("aboutStory", e.target.value)}
              placeholder="CariKostKita adalah aplikasi yang dikembangkan untuk membantu..."
            />
            <Field
              label="Alamat Kantor Resmi"
              className="sm:col-span-2"
              value={settings.address || ""}
              onChange={(e) => handleChange("address", e.target.value)}
              placeholder="Jl. Soekarno Hatta No. 1, Pekanbaru, Riau"
            />
            <Field
              label="Nomor Telepon Kantor"
              value={settings.contactPhone || ""}
              onChange={(e) => handleChange("contactPhone", e.target.value)}
              placeholder="0761-555-0123"
            />
            <Field
              label="Email Bantuan / Dukungan"
              type="email"
              value={settings.supportEmail || ""}
              onChange={(e) => handleChange("supportEmail", e.target.value)}
              placeholder="support@carikostkita.id"
            />
            <Field
              label="WhatsApp Hotline"
              value={settings.whatsapp || ""}
              onChange={(e) => handleChange("whatsapp", e.target.value)}
              placeholder="6281270008899"
            />
            <Field
              label="URL Repositori GitHub"
              value={settings.githubUrl || ""}
              onChange={(e) => handleChange("githubUrl", e.target.value)}
              placeholder="https://github.com/..."
            />
            <Field
              label="Instagram URL"
              value={settings.instagram || ""}
              onChange={(e) => handleChange("instagram", e.target.value)}
              placeholder="https://instagram.com/carikostkita"
            />
            <Field
              label="Facebook URL"
              value={settings.facebook || ""}
              onChange={(e) => handleChange("facebook", e.target.value)}
              placeholder="https://facebook.com/carikostkita"
            />
            <Field
              label="TikTok URL"
              value={settings.tiktok || ""}
              onChange={(e) => handleChange("tiktok", e.target.value)}
              placeholder="https://tiktok.com/@carikostkita"
            />
            <Field
              label="YouTube URL (Opsional)"
              value={settings.youtube || ""}
              onChange={(e) => handleChange("youtube", e.target.value)}
              placeholder="https://youtube.com/@carikostkita"
            />
          </div>
        </Panel>
      )}

      {/* Tab 9: FAQ */}
      {isSectionVisible("FAQ") && (
        <Panel className="max-w-5xl p-0 overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h3 className="font-extrabold text-base text-ink mb-0.5 flex items-center gap-2">
                <HelpCircle size={18} className="text-accent" />
                <span>Pertanyaan yang Sering Diajukan (FAQ)</span>
              </h3>
              <p className="text-xs text-muted">Daftar tanya-jawab akordeon yang tampil pada halaman utama.</p>
            </div>
            <PrimaryButton
              onClick={() =>
                setModalItem({
                  type: "faqItems",
                  mode: "add",
                  data: { question: "", answer: "", is_active: true },
                })
              }
              className="w-auto self-start sm:self-auto"
            >
              <Plus size={16} />
              <span>Tambah FAQ</span>
            </PrimaryButton>
          </div>

          <DataTable
            framed={false}
            minWidth="560px"
            headers={[
              "No",
              "Pertanyaan & Jawaban FAQ",
              "Status",
              { title: "Aksi", align: "text-right", className: "w-32" },
            ]}
          >
            {(settings.faqItems || []).map((faq, idx) => (
              <tr key={faq.id || idx}>
                <Td className="w-16">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 text-xs font-extrabold text-accent">
                    Q{idx + 1}
                  </span>
                </Td>
                <Td className="max-w-lg">
                  <p className="font-extrabold text-sm text-ink">{faq.question}</p>
                  <p className="mt-1 text-xs text-muted leading-relaxed">{faq.answer}</p>
                </Td>
                <Td>
                  <Badge status={faq.is_active !== false ? "Aktif" : "Nonaktif"} size="sm" />
                </Td>
                <Td align="right">
                  <ActionDropdown
                    items={buildListItemActions("faqItems", faq, idx, settings.faqItems.length, faq.question, true)}
                  />
                </Td>
              </tr>
            ))}
          </DataTable>
        </Panel>
      )}

      {/* Tab 10: Feedback & CTA Akhir */}
      {isSectionVisible("Feedback & CTA") && (
        <div className="max-w-5xl space-y-4">
          <CollapsibleSection
            eyebrow="Umpan Balik"
            title="Bagian Uji Coba & Masukan Pengguna (Feedback Section)"
            description="Ajakan bagi pengguna untuk mengirimkan saran fitur atau laporan kendala via WhatsApp."
            icon={MessageSquare}
            badge={settings.feedbackActive ? "Aktif" : "Nonaktif"}
            defaultOpen
          >
            <div className="mb-4 flex items-center justify-between rounded-lg border border-line bg-field/50 px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink">Tampilkan Section Feedback di Halaman Utama</span>
              <input
                type="checkbox"
                checked={Boolean(settings.feedbackActive)}
                onChange={(e) => handleChange("feedbackActive", e.target.checked)}
                className="w-4 h-4 rounded border-line text-accent focus:ring-accent"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Judul Feedback"
                className="sm:col-span-2"
                value={settings.feedbackTitle || ""}
                onChange={(e) => handleChange("feedbackTitle", e.target.value)}
                placeholder="Bantu kami menyempurnakan CariKostKita"
              />
              <TextArea
                label="Deskripsi Ajakan Masukan"
                className="sm:col-span-2"
                value={settings.feedbackDesc || ""}
                onChange={(e) => handleChange("feedbackDesc", e.target.value)}
                placeholder="Menemukan bug atau punya usulan fitur..."
              />
              <Field
                label="Teks Tombol WhatsApp Feedback"
                value={settings.feedbackButtonLabel || "Kirim Masukan via WhatsApp"}
                onChange={(e) => handleChange("feedbackButtonLabel", e.target.value)}
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Ajakan Penutup"
            title="Section Penutup (Final Call To Action)"
            description="Blok ajakan unduh aplikasi di bagian bawah sebelum footer."
            icon={Sparkles}
            defaultOpen
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Teks Eyebrow"
                value={settings.finalCtaEyebrow || "JANGAN TUNGGU LAGI!"}
                onChange={(e) => handleChange("finalCtaEyebrow", e.target.value)}
              />
              <Field
                label="Judul Utama Final CTA"
                value={settings.finalCtaTitle || "Yuk, Temukan Kost Terbaikmu Sekarang!"}
                onChange={(e) => handleChange("finalCtaTitle", e.target.value)}
              />
              <TextArea
                label="Deskripsi Ajakan Download"
                className="sm:col-span-2"
                value={settings.finalCtaDesc || ""}
                onChange={(e) => handleChange("finalCtaDesc", e.target.value)}
              />
              <Field
                label="Label Tombol Final CTA"
                value={settings.finalCtaButtonLabel || "Download APK Sekarang"}
                onChange={(e) => handleChange("finalCtaButtonLabel", e.target.value)}
              />
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* Tab 11: Footer & Legal */}
      {isSectionVisible("Footer & Legal") && (
        <div className="max-w-5xl space-y-4">
          <CollapsibleSection
            eyebrow="Footer Website"
            title="Tagline & Teks Hak Cipta Footer"
            description="Pengaturan kalimat penutup dan informasi hak cipta di bagian paling bawah website."
            icon={FileText}
            defaultOpen
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Tagline Footer"
                value={settings.footerTagline || ""}
                onChange={(e) => handleChange("footerTagline", e.target.value)}
                placeholder="Kost terbaik, untuk masa depanmu."
              />
              <Field
                label="Teks Hak Cipta (Copyright)"
                value={settings.footerCopyright || ""}
                onChange={(e) => handleChange("footerCopyright", e.target.value)}
                placeholder="© 2026 CariKostKita. All rights reserved."
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Panduan Unduh APK"
            title="Modal Panduan Dialog Keamanan Android (Play Protect)"
            description="Penjelasan yang tampil saat pengguna mengunduh berkas APK secara langsung."
            icon={Shield}
            badge={settings.securityModalActive !== false ? "Aktif" : "Nonaktif"}
            defaultOpen={false}
          >
            <div className="mb-4 flex items-center justify-between rounded-lg border border-line bg-field/50 px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink">Aktifkan Modal Panduan Saat Unduh APK</span>
              <input
                type="checkbox"
                checked={settings.securityModalActive !== false}
                onChange={(e) => handleChange("securityModalActive", e.target.checked)}
                className="w-4 h-4 rounded border-line text-accent focus:ring-accent"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Judul Modal"
                className="sm:col-span-2"
                value={settings.securityModalTitle || "Panduan Dialog Download Android"}
                onChange={(e) => handleChange("securityModalTitle", e.target.value)}
              />
              <TextArea
                label="Penjelasan Modal"
                className="sm:col-span-2"
                value={settings.securityModalDesc || ""}
                onChange={(e) => handleChange("securityModalDesc", e.target.value)}
              />
              <TextArea
                label="Catatan Keamanan di Bagian Bawah Modal"
                className="sm:col-span-2"
                value={settings.securityModalNote || ""}
                onChange={(e) => handleChange("securityModalNote", e.target.value)}
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection
            eyebrow="Dokumen Hukum"
            title="Kebijakan Privasi & Syarat Ketentuan Layanan"
            description="Dokumen privasi dan ketentuan penggunaan platform CariKostKita."
            icon={Lock}
            defaultOpen={false}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <TextArea
                label="Isi Kebijakan Privasi (Privacy Policy)"
                rows={6}
                value={settings.legalPrivacy || ""}
                onChange={(e) => handleChange("legalPrivacy", e.target.value)}
                placeholder="Tuliskan kebijakan privasi aplikasi di sini..."
              />
              <TextArea
                label="Isi Syarat & Ketentuan (Terms of Service)"
                rows={6}
                value={settings.legalTerms || ""}
                onChange={(e) => handleChange("legalTerms", e.target.value)}
                placeholder="Tuliskan syarat & ketentuan layanan di sini..."
              />
            </div>
          </CollapsibleSection>
        </div>
      )}

      {/* Item Modal Editor (Nav, Trust, Features, Install Steps, Owner Steps, FAQ) */}
      {modalItem && (
        <Modal
          title={
            modalItem.type === "navLinks"
              ? `${modalItem.mode === "add" ? "Tambah" : "Edit"} Menu Navigasi`
              : modalItem.type === "trustItems"
              ? `${modalItem.mode === "add" ? "Tambah" : "Edit"} Kartu Kepercayaan`
              : modalItem.type === "featureItems"
              ? `${modalItem.mode === "add" ? "Tambah" : "Edit"} Fitur Aplikasi`
              : modalItem.type === "installSteps"
              ? `${modalItem.mode === "add" ? "Tambah" : "Edit"} Langkah Install`
              : modalItem.type === "ownerSteps"
              ? `${modalItem.mode === "add" ? "Tambah" : "Edit"} Langkah Pemilik`
              : `${modalItem.mode === "add" ? "Tambah" : "Edit"} FAQ`
          }
          onClose={() => setModalItem(null)}
        >
          <div className="space-y-4">
            {modalItem.type === "navLinks" && (
              <>
                <Field
                  label="Label Menu"
                  value={modalItem.data.label || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, label: e.target.value },
                    }))
                  }
                  placeholder="Fitur"
                  required
                />
                <Field
                  label="Tautan / Target (#id atau URL)"
                  value={modalItem.data.href || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, href: e.target.value },
                    }))
                  }
                  placeholder="#fitur"
                  required
                />
              </>
            )}

            {(modalItem.type === "trustItems" || modalItem.type === "featureItems") && (
              <>
                <Field
                  label="Judul"
                  value={modalItem.data.title || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, title: e.target.value },
                    }))
                  }
                  placeholder="Pencarian Mudah"
                  required
                />
                <SelectField
                  label="Ikon"
                  value={modalItem.data.icon || (modalItem.type === "trustItems" ? "shield" : "search")}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, icon: e.target.value },
                    }))
                  }
                  options={[
                    ["search", "Search (Kaca Pembesar)"],
                    ["file-lines", "File / Dokumen Lengkap"],
                    ["location-dot", "Location / Peta Lokasi"],
                    ["sliders", "Sliders / Tampilan Sederhana"],
                    ["shield", "Shield / Keamanan Terverifikasi"],
                    ["bolt", "Bolt / Ringan Cepat"],
                    ["lock", "Lock / Privasi Aman"],
                    ["heart", "Heart / Favorit Nyaman"],
                    ["building", "Building / Gedung Kost"],
                  ]}
                />
                <TextArea
                  label="Deskripsi Penjelasan"
                  value={modalItem.data.desc || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, desc: e.target.value },
                    }))
                  }
                  placeholder="Tuliskan keterangan detail..."
                  required
                />
              </>
            )}

            {modalItem.type === "installSteps" && (
              <>
                <Field
                  label="Nomor Langkah"
                  value={modalItem.data.step_number || "1"}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, step_number: e.target.value },
                    }))
                  }
                  placeholder="1"
                  required
                />
                <Field
                  label="Judul Langkah"
                  value={modalItem.data.title || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, title: e.target.value },
                    }))
                  }
                  placeholder="Download APK"
                  required
                />
                <TextArea
                  label="Deskripsi Instruksi"
                  value={modalItem.data.desc || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, desc: e.target.value },
                    }))
                  }
                  placeholder="Klik tombol unduh untuk mendapatkan berkas..."
                  required
                />
              </>
            )}

            {modalItem.type === "ownerSteps" && (
              <>
                <TextArea
                  label="Deskripsi Langkah Pendaftaran"
                  value={modalItem.data.title || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, title: e.target.value },
                    }))
                  }
                  placeholder="Buka Profil, lalu pilih 'Daftar sebagai Pemilik Kost'..."
                  required
                />
              </>
            )}

            {modalItem.type === "faqItems" && (
              <>
                <Field
                  label="Pertanyaan (Question)"
                  value={modalItem.data.question || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, question: e.target.value },
                    }))
                  }
                  placeholder="Apakah mencari kost dikenakan biaya?"
                  required
                />
                <TextArea
                  label="Jawaban (Answer)"
                  rows={4}
                  value={modalItem.data.answer || ""}
                  onChange={(e) =>
                    setModalItem((prev) => ({
                      ...prev,
                      data: { ...prev.data, answer: e.target.value },
                    }))
                  }
                  placeholder="Tidak. Layanan pencarian kost 100% gratis..."
                  required
                />
              </>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-line">
              <GhostButton onClick={() => setModalItem(null)}>Batal</GhostButton>
              <PrimaryButton onClick={() => saveModalItem(modalItem.data)}>Simpan Item</PrimaryButton>
            </div>
          </div>
        </Modal>
      )}

      {/* Confirm Delete Dialog */}
      {confirmDelete && (
        <ConfirmDialog
          title="Konfirmasi Hapus"
          message={confirmDelete.title}
          confirmLabel="Hapus Sekarang"
          tone="danger"
          onConfirm={() => deleteItem(confirmDelete.type, confirmDelete.index)}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
