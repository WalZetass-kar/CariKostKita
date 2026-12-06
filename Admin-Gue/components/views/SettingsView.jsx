"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  LogOut,
  Monitor,
  Moon,
  Save,
  Sun,
  Users,
  Plus,
  Pencil,
  Trash2,
  Power,
  ShieldCheck,
  CheckCircle,
  Upload,
  FileArchive,
  Image as ImageIcon,
  Sparkles,
  Megaphone,
  Link as LinkIcon,
} from "lucide-react";
import { useApp } from "../AppContext";
import { api, prepareImageFile } from "@/lib/api";
import {
  ActionDropdown,
  Avatar,
  Badge,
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
  SelectField,
  Td,
  TextArea,
  Toggle,
  useForm,
  useToast,
} from "../ui";
import { ROLES, ROLE_LABELS } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { broadcastSettingsUpdated } from "@/lib/realtime";

export function SettingsView() {
  const { admin } = useApp();
  const isSuperAdmin = admin?.role === "super_admin";

  const tabs = [
    "Profil",
    "Keamanan",
    "Notifikasi",
    "Tampilan",
    ...(isSuperAdmin ? ["Kelola Admin"] : []),
  ];

  const [tab, setTab] = useState("Profil");

  return (
    <div className="space-y-4">
      <FilterTabs options={tabs} value={tab} onChange={setTab} />
      {tab === "Profil" && <ProfileTab />}
      {tab === "Keamanan" && <SecurityTab />}
      {tab === "Notifikasi" && <NotificationTab />}
      {tab === "Tampilan" && <AppearanceTab />}
      {tab === "Kelola Admin" && isSuperAdmin && <AdminsTab />}
    </div>
  );
}

function useSave(path, method = "PATCH") {
  const { act } = useApp();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const save = async (body, success) => {
    setSaving(true);
    setErrors({});
    try {
      const res = await act(path, { method, body });
      // SettingsView used to save without notifying open Landing tabs. Keep the
      // same realtime invalidation contract as LandingPageManagerView so an
      // already-open landing page does not wait for the polling safety net.
      if (res && (path === "settings/system" || path === "settings/landing")) {
        const revision = Number(res.revision ?? res.system?.revision ?? 0) || 0;
        const updatedAt = res.updated_at ?? res.system?.updated_at ?? null;
        const changedKeys = Array.isArray(res.changed_keys)
          ? res.changed_keys
          : Object.keys(body || {});
        void broadcastSettingsUpdated({
          revision,
          updated_at: updatedAt,
          changedKeys,
        });
      }
      toast(success);
      return res;
    } catch (e) {
      setErrors(e.fields || {});
      toast(e.message, "error");
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { save, saving, errors };
}

function ProfileTab() {
  const { admin } = useApp();
  const form = useForm({
    name: admin?.name || "",
    email: admin?.email || "",
    phone: admin?.phone || "",
    photo: admin?.photo || "",
  });
  const { save, saving, errors } = useSave("settings/profile");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [source, setSource] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    api("settings/profile")
      .then((response) => {
        if (!active) return;
        const profile = response.profile || {};
        form.setValues({
          name: profile.name || "",
          email: profile.email || admin?.email || "",
          phone: profile.phone || "",
          photo: profile.photo || "",
        });
        setSource(response.source || "fastapi");
      })
      .catch((error) => active && setLoadError(error.message || "Profil tidak bisa dimuat."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [admin?.id, attempt]);

  const submit = async (event) => {
    event.preventDefault();
    const response = await save(form.values, "Profil berhasil diperbarui.");
    if (response?.admin) {
      form.setValues({
        name: response.admin.name || "",
        email: response.admin.email || "",
        phone: response.admin.phone || "",
        photo: response.admin.photo || "",
      });
    }
    if (response?.source) setSource(response.source);
  };

  if (loading) return <Panel className="max-w-3xl"><LoadingState rows={3} /></Panel>;
  if (loadError) return <ErrorState message={loadError} onRetry={() => setAttempt((value) => value + 1)} />;

  return (
    <Panel className="max-w-3xl">
      {source === "legacy" && (
        <div role="status" className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          FastAPI profile endpoint belum tersedia. Perubahan memakai fallback lokal dan belum tersinkron ke Supabase.
        </div>
      )}
      <div className="mb-5 flex items-center gap-3">
        <Avatar name={form.values.name} src={form.values.photo} size={64} />
        <div>
          <h2 className="text-2xl font-extrabold text-ink">{form.values.name}</h2>
          <p className="text-muted">
            {form.values.email} · <Badge status={admin.role} label={ROLE_LABELS[admin.role] || admin.role} />
          </p>
        </div>
      </div>
      <form
        noValidate
        onSubmit={submit}
        className="grid gap-4 sm:grid-cols-2"
      >
        <Field label="Nama" {...form.bind("name")} error={errors.name} required />
        <Field label="Email login" type="email" {...form.bind("email")} readOnly hint="Email dikelola Supabase dan tidak dapat diubah di sini." />
        <Field label="Nomor Telepon" {...form.bind("phone")} error={errors.phone} />
        <ImageField
          label="Foto Profil"
          round
          value={form.values.photo}
          onChange={(v) => form.set("photo", v)}
          error={errors.photo}
        />
        <div className="sm:col-span-2 pt-2 border-t border-line">
          <PrimaryButton type="submit" loading={saving}>
            <Save size={18} />
            <span>Simpan Perubahan</span>
          </PrimaryButton>
        </div>
      </form>
    </Panel>
  );
}

function PasswordField({ label, error, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Field label={label} type={show ? "text" : "password"} error={error} autoComplete="off" {...props} />
      <button
        type="button"
        aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
        onClick={() => setShow(!show)}
        className="absolute right-3 top-[34px] text-muted hover:text-ink"
      >
        {show ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

function SecurityTab() {
  const { act } = useApp();
  const toast = useToast();
  const form = useForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const { save, saving, errors } = useSave("settings/password", "POST");
  const [confirm, setConfirm] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const res = await save(form.values, "Password Supabase berhasil diubah.");
    if (res) {
      form.reset();
    }
  };

  const revoke = async () => {
    try {
      const res = await act("sessions/revoke-others");
      if (res.revoked) toast("Refresh token sesi perangkat lain berhasil dicabut.");
    } catch (error) {
      toast(error.message || "Gagal mencabut sesi perangkat lain.", "error");
    } finally {
      setConfirm(null);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel>
        <PanelTitle eyebrow="Keamanan" title="Ubah Password" />
        <form noValidate onSubmit={submit} className="grid gap-4">
          <PasswordField label="Password saat ini" {...form.bind("currentPassword")} error={errors.currentPassword} required />
          <PasswordField label="Password baru" {...form.bind("newPassword")} error={errors.newPassword} placeholder="Minimal 8 karakter, huruf dan angka" required />
          <PasswordField label="Konfirmasi password baru" {...form.bind("confirmPassword")} error={errors.confirmPassword} required />
          <div className="pt-2">
            <PrimaryButton type="submit" loading={saving}>
              <Save size={18} />
              <span>Ubah Password</span>
            </PrimaryButton>
          </div>
        </form>
      </Panel>
      <Panel>
        <div className="mb-3 flex items-start justify-between gap-3">
          <PanelTitle eyebrow="Session Supabase" title="Perangkat Login" />
          <GhostButton onClick={() => setConfirm("others")}>
              <LogOut size={16} />
              <span>Keluar dari perangkat lain</span>
          </GhostButton>
        </div>
        <p className="text-sm leading-6 text-muted">
          Supabase tidak menyediakan daftar perangkat yang aman untuk ditampilkan panel ini. Kamu bisa mencabut refresh token sesi lain; perangkat tersebut mungkin masih memakai access token sampai token itu kedaluwarsa. Sesi Admin-Gue ini tetap aktif.
        </p>
      </Panel>
      <ConfirmDialog
        open={Boolean(confirm)}
        tone="danger"
        title="Keluar dari perangkat lain"
        message="Refresh token sesi Supabase pada perangkat lain akan dicabut. Access token aktifnya tetap berlaku sampai kedaluwarsa; perangkat Admin-Gue ini tetap masuk."
        confirmLabel="Keluarkan"
        onConfirm={revoke}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

function NotificationTab() {
  const { admin } = useApp();
  const [prefs, setPrefs] = useState(admin.notifications || {});
  const { save, saving } = useSave("settings/notifications");
  const items = [
    ["newReport", "Notifikasi laporan baru", "Tampilkan notifikasi jika ada laporan kost berstatus Baru."],
    ["newOwner", "Notifikasi pemilik baru", "Tampilkan notifikasi jika ada akun pemilik kost baru menunggu verifikasi."],
    ["pendingKost", "Notifikasi kost menunggu verifikasi", "Tampilkan notifikasi jika ada pendaftaran kost baru."],
    ["other", "Notifikasi lainnya", "Pengingat iklan promosi yang akan berakhir dalam 3 hari ke depan."],
  ];

  return (
    <Panel className="max-w-3xl">
      <PanelTitle eyebrow="Notifikasi" title="Pengaturan Notifikasi" />
      <div className="space-y-3">
        {items.map(([k, label, desc]) => (
          <Toggle key={k} label={label} description={desc} checked={Boolean(prefs[k])} onChange={(v) => setPrefs({ ...prefs, [k]: v })} />
        ))}
      </div>
      <div className="mt-5 pt-3 border-t border-line">
        <PrimaryButton onClick={() => save(prefs, "Pengaturan notifikasi disimpan.")} loading={saving}>
          <Save size={18} />
          <span>Simpan Notifikasi</span>
        </PrimaryButton>
      </div>
    </Panel>
  );
}

function AppearanceTab() {
  const { theme, setTheme, collapsed, setSidebarPref } = useApp();
  const toast = useToast();
  const themes = [
    ["light", "Terang", Sun],
    ["dark", "Gelap", Moon],
    ["system", "Ikuti Sistem", Monitor],
  ];

  return (
    <Panel className="max-w-3xl">
      <PanelTitle eyebrow="Tampilan" title="Tema & Tampilan Admin" />
      <p className="mb-2 text-sm font-extrabold text-muted">Tema Antarmuka</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {themes.map(([v, l, Icon]) => (
          <button
            key={v}
            type="button"
            aria-pressed={theme === v}
            onClick={() => {
              setTheme(v);
              toast(`Tema ${l} diterapkan.`);
            }}
            className={`flex items-center gap-2 rounded-xl border p-4 font-bold transition ${
              theme === v ? "border-maroon bg-maroon text-[#EEEAD7] shadow-sm" : "border-line bg-field text-ink hover:bg-track"
            }`}
          >
            <Icon size={18} />
            {l}
          </button>
        ))}
      </div>
      <div className="mt-5 pt-4 border-t border-line">
        <Toggle
          label="Sidebar mode ciut (Collapsed)"
          description="Pada desktop, sidebar akan menciut hanya menampilkan icon navigasi dengan tooltip."
          checked={collapsed}
          onChange={setSidebarPref}
        />
      </div>
    </Panel>
  );
}

function SystemTab() {
  const { data, admin } = useApp();
  const form = useForm({
    appName: "",
    tagline: "",
    whatsapp: "",
    apkUrl: "",
    versionName: "",
    versionCode: "",
    releaseNotes: "",
    supportEmail: "",
    contactPhone: "",
    address: "",
    targetCity: "",
    apkSize: "",
    minAndroid: "",
    heroBadge1: "",
    heroBadge2: "",
    instagram: "",
    facebook: "",
    tiktok: "",
    siteTitle: "",
    siteDescription: "",
    bannerActive: false,
    bannerText: "",
    bannerLink: "",
    bannerType: "promo",
    heroImageUrl: "",
    logoUrl: "",
    githubUrl: "",
  });
  const { save, saving, errors } = useSave("settings/system");
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadApkMsg, setUploadApkMsg] = useState("");
  const [uploadApkErr, setUploadApkErr] = useState("");
  const [uploadingHeroImg, setUploadingHeroImg] = useState(false);
  const [uploadHeroMsg, setUploadHeroMsg] = useState("");
  const [uploadHeroErr, setUploadHeroErr] = useState("");

  const locked = !["super_admin", "admin"].includes(admin?.role);
  const b = (n) => ({ ...form.bind(n), disabled: locked });

  const populate = (s) => {
    if (!s) return;
    form.setValues((prev) => ({
      ...prev,
      appName: s.appName ?? s.app_name ?? prev.appName ?? "",
      tagline: s.tagline ?? prev.tagline ?? "",
      whatsapp: s.whatsapp ?? s.contact_whatsapp ?? prev.whatsapp ?? "",
      apkUrl: s.apkUrl ?? s.apk_url ?? prev.apkUrl ?? "",
      versionName: s.versionName ?? s.version_name ?? prev.versionName ?? "",
      versionCode: s.versionCode ?? s.version_code ?? prev.versionCode ?? "",
      releaseNotes: s.releaseNotes ?? s.release_notes ?? prev.releaseNotes ?? "",
      supportEmail: s.supportEmail ?? s.support_email ?? prev.supportEmail ?? "",
      contactPhone: s.contactPhone ?? s.contact_phone ?? prev.contactPhone ?? "",
      address: s.address ?? s.office_address ?? prev.address ?? "",
      targetCity: s.targetCity ?? s.target_city ?? prev.targetCity ?? "Pekanbaru",
      apkSize: s.apkSize ?? s.apk_size ?? prev.apkSize ?? "3.3 MB",
      minAndroid: s.minAndroid ?? s.min_android ?? prev.minAndroid ?? "Android 8.0+",
      heroBadge1: s.heroBadge1 ?? s.hero_badge_1 ?? prev.heroBadge1 ?? "",
      heroBadge2: s.heroBadge2 ?? s.hero_badge_2 ?? prev.heroBadge2 ?? "",
      instagram: s.instagram ?? prev.instagram ?? "",
      facebook: s.facebook ?? prev.facebook ?? "",
      tiktok: s.tiktok ?? prev.tiktok ?? "",
      siteTitle: s.siteTitle ?? s.site_title ?? prev.siteTitle ?? "",
      siteDescription: s.siteDescription ?? s.site_description ?? prev.siteDescription ?? "",
      bannerActive: Boolean(s.bannerActive ?? s.banner_active ?? prev.bannerActive),
      bannerText: s.bannerText ?? s.banner_text ?? prev.bannerText ?? "",
      bannerLink: s.bannerLink ?? s.banner_link ?? prev.bannerLink ?? "",
      bannerType: s.bannerType ?? s.banner_type ?? prev.bannerType ?? "promo",
      heroImageUrl: s.heroImageUrl ?? s.hero_image_url ?? prev.heroImageUrl ?? "",
      logoUrl: s.logoUrl ?? s.logo_url ?? prev.logoUrl ?? "",
      githubUrl: s.githubUrl ?? s.github_url ?? prev.githubUrl ?? "https://github.com/WalZetass-kar/CariKostKita",
    }));
  };

  useEffect(() => {
    if (data?.system) {
      populate(data.system);
    }
  }, [data?.system]);

  useEffect(() => {
    let active = true;
    api("settings/system")
      .then((res) => {
        if (!active || !res?.system) return;
        populate(res.system);
      })
      .catch(() => {
        if (data?.system) populate(data.system);
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleApkUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingApk(true);
    setUploadApkErr("");
    setUploadApkMsg("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("version", form.values.versionName || "");
      const res = await fetch("/api/admin/upload-apk", {
        method: "POST",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(json.error || "Gagal mengunggah berkas APK.");
      }
      form.set("apkUrl", json.url);
      if (json.size) form.set("apkSize", json.size);
      setUploadApkMsg(
        `Berkas ${json.fileName} (${json.size}) berhasil diunggah. Klik Simpan Perubahan untuk menerbitkannya di Landing Page.`
      );
    } catch (err) {
      setUploadApkErr(err.message || "Gagal mengunggah berkas APK.");
    } finally {
      setUploadingApk(false);
      event.target.value = "";
    }
  };

  const handleHeroImgUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingHeroImg(true);
    setUploadHeroErr("");
    setUploadHeroMsg("");
    try {
      const uploadFile = await prepareImageFile(file, 1600);
      const formData = new FormData();
      formData.append("file", uploadFile, uploadFile.name || file.name);
      const res = await fetch("/api/admin/upload-image", {
        method: "POST",
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.error) {
        throw new Error(json.error || "Gagal mengunggah gambar showcase.");
      }
      form.set("heroImageUrl", json.url);
      setUploadHeroMsg(`Gambar showcase berhasil diunggah. Klik Simpan Perubahan untuk menerbitkannya di Landing Page.`);
    } catch (err) {
      setUploadHeroErr(err.message || "Gagal mengunggah gambar showcase.");
    } finally {
      setUploadingHeroImg(false);
      event.target.value = "";
    }
  };

  if (loadingInitial && !data?.system) {
    return (
      <Panel className="max-w-4xl">
        <LoadingState rows={6} />
      </Panel>
    );
  }

  return (
    <Panel className="max-w-4xl">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <PanelTitle eyebrow="Sistem & Landing Page" title="Pengaturan Platform & Rilis APK" />
          <p className="text-sm text-muted">
            Semua perubahan pada form ini langsung tersinkronkan ke <strong>Landing Page</strong> CariKostKita tanpa perlu ubah kode manual.
            {locked && " Hanya Administrator yang memiliki hak akses untuk mengubah data ini."}
          </p>
        </div>
      </div>

      <form
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await save(form.values, "Pengaturan sistem, banner, dan rilis APK berhasil disimpan.");
          if (res?.system) {
            populate(res.system);
          }
        }}
        className="mt-6 grid gap-6"
      >
        {/* Bagian 1: Sinkronisasi Rilis APK Landing Page */}
        <div className="rounded-xl border border-line bg-track/30 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2">
            <h4 className="font-extrabold text-ink text-sm uppercase tracking-wider flex items-center gap-2">
              <FileArchive size={17} className="text-accent shrink-0" />
              <span>Rilis Berkas Aplikasi Android (APK)</span>
            </h4>
            {!locked && (
              <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 sm:py-1.5 text-xs font-bold rounded-lg border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 cursor-pointer transition w-full sm:w-auto">
                <Upload size={14} className={uploadingApk ? "animate-spin" : ""} />
                <span>{uploadingApk ? "Mengunggah..." : "Unggah File .apk Baru"}</span>
                <input
                  type="file"
                  accept=".apk"
                  className="hidden"
                  onChange={handleApkUpload}
                  disabled={uploadingApk}
                />
              </label>
            )}
          </div>
          <p className="text-xs text-muted mb-3">
            Unggah file APK langsung dari komputer (maksimal 4 MB) atau masukkan link download APK. Tombol <em>&ldquo;Download APK&rdquo;</em> di Landing Page akan otomatis mengunduh dari tautan ini setelah Anda menekan <strong>Simpan</strong>.
          </p>

          {uploadApkMsg && (
            <div className="mb-3 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle size={15} />
              <span>{uploadApkMsg}</span>
            </div>
          )}
          {uploadApkErr && (
            <div className="mb-3 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 text-xs">
              {uploadApkErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="URL Download Berkas APK Terbaru"
              className="sm:col-span-2"
              {...b("apkUrl")}
              error={errors.apkUrl}
              placeholder="https://carikostkita.my.id/releases/CariKostKita-v1.0-release.apk"
              hint="Dapat berupa URL hasil unggahan (Vercel Blob), GitHub Release, atau CDN. Jangan gunakan data Base64."
              required
            />
            <Field
              label="Versi Aplikasi"
              {...b("versionName")}
              error={errors.versionName}
              placeholder="v1.0"
              hint="Contoh: v1.0"
            />
            <Field
              label="Version Code (build)"
              type="number"
              min="1"
              {...b("versionCode")}
              error={errors.versionCode}
              placeholder="1"
              hint="Harus naik setiap rilis dan sama dengan versionCode di build.gradle."
            />
            <Field
              label="Ukuran File APK"
              {...b("apkSize")}
              error={errors.apkSize}
              placeholder="3.3 MB"
              hint="Ditampilkan di badge spesifikasi dan panduan unduh"
            />
            <Field
              label="Minimum Versi Android"
              {...b("minAndroid")}
              error={errors.minAndroid}
              placeholder="Android 8.0+"
              hint="Contoh: Android 8.0+ atau Android 9.0+"
            />
            <Field
              label="WhatsApp Hotline Layanan"
              {...b("whatsapp")}
              error={errors.whatsapp}
              placeholder="6281270008899"
              hint="Dipakai tombol chat WhatsApp di Landing Page (gunakan format 62...)"
              required
            />
            <TextArea
              label="Catatan Rilis (Changelog)"
              className="sm:col-span-2"
              {...b("releaseNotes")}
              error={errors.releaseNotes}
              placeholder="Rangkuman pembaruan penting pada versi ini..."
            />
          </div>
        </div>

        {/* Bagian 2: Banner Pengumuman & Promosi Landing Page */}
        <div className="rounded-xl border border-line bg-track/30 p-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-extrabold text-ink text-sm uppercase tracking-wider flex items-center gap-2">
              <Megaphone size={17} className="text-accent" />
              <span>Banner Pengumuman & Promosi</span>
            </h4>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-ink">
              <input
                type="checkbox"
                checked={Boolean(form.values.bannerActive)}
                onChange={(e) => form.set("bannerActive", e.target.checked)}
                disabled={locked}
                className="w-4 h-4 rounded border-line text-accent focus:ring-accent"
              />
              <span>Aktifkan Banner di Landing Page</span>
            </label>
          </div>
          <p className="text-xs text-muted mb-4">
            Menampilkan bilah banner pengumuman / promosi di bagian paling atas Landing Page untuk menyambut pengunjung.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Teks Banner Pengumuman"
              className="sm:col-span-2"
              {...b("bannerText")}
              error={errors.bannerText}
              placeholder="Promo Rilis Resmi: Listing Kost Gratis untuk Pemilik Kost di Pekanbaru!"
              hint="Pesan utama yang ditampilkan di banner atas"
            />
            <Field
              label="Tautan Tombol Banner (Opsional)"
              {...b("bannerLink")}
              error={errors.bannerLink}
              placeholder="#pemilik atau https://..."
              hint="Anchor section (#pemilik, #install) atau URL tautan luar"
            />
            <SelectField
              label="Tipe Tampilan Banner"
              value={form.values.bannerType || "promo"}
              onChange={(e) => form.set("bannerType", e.target.value)}
              disabled={locked}
              options={[
                ["promo", "Promo (Gradien Menarik)"],
                ["info", "Informasi Penting (Elegan)"],
                ["warning", "Pemberitahuan Sistem (Waspada)"],
              ]}
            />
          </div>
        </div>

        {/* Bagian 3: Gambar Mockup Hero & Logo Aplikasi */}
        <div className="rounded-xl border border-line bg-track/30 p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2">
            <h4 className="font-extrabold text-ink text-sm uppercase tracking-wider flex items-center gap-2">
              <ImageIcon size={17} className="text-accent shrink-0" />
              <span>Gambar Tampilan Hero & Wilayah Layanan</span>
            </h4>
            {!locked && (
              <label className="inline-flex items-center justify-center gap-2 px-3.5 py-2 sm:py-1.5 text-xs font-bold rounded-lg border border-accent/40 bg-accent/10 text-accent hover:bg-accent/20 cursor-pointer transition w-full sm:w-auto">
                <Upload size={14} className={uploadingHeroImg ? "animate-spin" : ""} />
                <span>{uploadingHeroImg ? "Mengunggah..." : "Unggah Gambar Showcase"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleHeroImgUpload}
                  disabled={uploadingHeroImg}
                />
              </label>
            )}
          </div>
          <p className="text-xs text-muted mb-3">
            Sesuaikan kota operasional, kartu sorotan, dan screenshot/mockup aplikasi yang tampil pada layar 3D hero.
          </p>

          {uploadHeroMsg && (
            <div className="mb-3 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle size={15} />
              <span>{uploadHeroMsg}</span>
            </div>
          )}
          {uploadHeroErr && (
            <div className="mb-3 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-800 dark:text-red-300 text-xs">
              {uploadHeroErr}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="URL Gambar Showcase Hero (Layar Ponsel 3D)"
              className="sm:col-span-2"
              {...b("heroImageUrl")}
              error={errors.heroImageUrl}
              placeholder="/uploads/my-mockup.png atau https://.../image.png"
              hint="Jika diisi, gambar ini akan langsung menggantikan mockup default pada layar ponsel 3D di Hero Landing Page."
            />
            <Field
              label="Kota / Wilayah Layanan Utama"
              {...b("targetCity")}
              error={errors.targetCity}
              placeholder="Pekanbaru"
              hint="Otomatis menyesuaikan nama wilayah di seluruh teks Landing Page"
              required
            />
            <Field
              label="Kartu Sorotan 1 (Floating Card Atas)"
              {...b("heroBadge1")}
              error={errors.heroBadge1}
              placeholder="Lokasi dekat kampus & area strategis"
            />
            <Field
              label="Kartu Sorotan 2 (Floating Card Bawah)"
              className="sm:col-span-2"
              {...b("heroBadge2")}
              error={errors.heroBadge2}
              placeholder="Detail kost & foto kamar lengkap"
            />
          </div>
        </div>

        {/* Bagian 4: Identitas Platform, Kontak & Tautan Media Sosial */}
        <div>
          <h4 className="font-extrabold text-ink text-sm uppercase tracking-wider mb-3 flex items-center gap-2">
            <LinkIcon size={17} className="text-accent" />
            <span>Informasi Aplikasi, Kontak & Tautan Resmi</span>
          </h4>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Aplikasi" {...b("appName")} error={errors.appName} required />
            <Field label="Tagline Aplikasi" {...b("tagline")} />
            <Field label="Email Support" type="email" {...b("supportEmail")} error={errors.supportEmail} required />
            <Field label="Nomor Kontak Kantor" {...b("contactPhone")} error={errors.contactPhone} />
            <Field label="Alamat Kantor" className="sm:col-span-2" {...b("address")} />
            <Field label="Tautan Repositori GitHub" {...b("githubUrl")} error={errors.githubUrl} placeholder="https://github.com/..." />
            <Field label="Instagram URL" {...b("instagram")} error={errors.instagram} placeholder="https://instagram.com/carikostkita" />
            <Field label="Facebook URL" {...b("facebook")} error={errors.facebook} placeholder="https://facebook.com/carikostkita" />
            <Field label="TikTok URL" {...b("tiktok")} error={errors.tiktok} placeholder="https://tiktok.com/@carikostkita" />
            <Field label="Judul Website (SEO Meta Title)" className="sm:col-span-2" {...b("siteTitle")} error={errors.siteTitle} required />
            <TextArea label="Deskripsi Website (SEO Meta Description)" className="sm:col-span-2" {...b("siteDescription")} />
          </div>
        </div>

        {!locked && (
          <div className="pt-3 border-t border-line flex justify-end">
            <PrimaryButton type="submit" loading={saving} className="w-auto px-5 shrink-0">
              <Save size={16} />
              <span>Simpan Pengaturan</span>
            </PrimaryButton>
          </div>
        )}
      </form>
    </Panel>
  );
}

/** Tab Khusus Super Admin: Manajemen Admin & Role Permission */
function AdminsTab() {
  const { data, act, admin: currentAdmin } = useApp();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editAdmin, setEditAdmin] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const form = useForm({
    name: "",
    username: "",
    email: "",
    phone: "",
    role: "admin",
    password: "",
  });

  const openCreate = () => {
    setEditAdmin(null);
    form.setValues({
      name: "",
      username: "",
      email: "",
      phone: "",
      role: "admin",
      password: "",
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (adm) => {
    setEditAdmin(adm);
    form.setValues({
      name: adm.name,
      username: adm.username,
      email: adm.email,
      phone: adm.phone || "",
      role: adm.role,
      password: "",
    });
    setErrors({});
    setModalOpen(true);
  };

  const submitForm = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      if (editAdmin) {
        const body = {
          name: form.values.name,
          email: form.values.email,
          phone: form.values.phone,
          role: form.values.role,
        };
        if (form.values.password) body.password = form.values.password;
        await act(`admins/${editAdmin.id}`, { method: "PATCH", body });
        toast(`Data admin ${form.values.name} berhasil diperbarui.`);
      } else {
        await act("admins", { method: "POST", body: form.values });
        toast(`Admin baru ${form.values.name} berhasil ditambahkan.`);
      }
      setModalOpen(false);
    } catch (err) {
      setErrors(err.fields || {});
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (adm) => {
    try {
      await act(`admins/${adm.id}`, { method: "PATCH", body: { active: !adm.active } });
      toast(`Akun admin ${adm.name} ${!adm.active ? "diaktifkan" : "dinonaktifkan"}.`);
      setConfirm(null);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removeAdmin = async (adm) => {
    try {
      await act(`admins/${adm.id}`, { method: "DELETE" });
      toast(`Admin ${adm.name} berhasil dihapus.`);
      setConfirm(null);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const [localAdmins, setLocalAdmins] = useState(null);
  useEffect(() => {
    let active = true;
    api("admins")
      .then((res) => {
        if (active && Array.isArray(res?.admins)) {
          setLocalAdmins(res.admins);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const adminList = (localAdmins && localAdmins.length > 0)
    ? localAdmins
    : (data?.admins && data.admins.length > 0)
    ? data.admins
    : (currentAdmin ? [currentAdmin] : []);

  return (
    <div className="space-y-6">
      <Panel>
        <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <PanelTitle eyebrow="Hak Akses" title="Kelola Admin & Akun Tim" />
            <p className="text-xs text-muted mt-1">
              Atur daftar staf pengelola, penetapan role, dan batas kewenangan sistem.
            </p>
          </div>
          <PrimaryButton onClick={openCreate} className="w-auto shrink-0 self-start sm:self-auto">
            <Plus size={16} />
            <span>Tambah Admin</span>
          </PrimaryButton>
        </div>

        <DataTable headers={["Admin Pengelola", "Role Akses", "Status", "Dibuat", { title: "Aksi", align: "text-right", className: "w-32" }]}>
          {adminList.map((adm) => {
            const isSelf = adm.id === currentAdmin?.id;
            const rowActions = [
              {
                label: "Edit Data Admin",
                description: "Ubah nama, kontak & role",
                icon: Pencil,
                onClick: () => openEdit(adm),
              },
              {
                label: adm.active ? "Nonaktifkan Akun" : "Aktifkan Akun",
                description: adm.active ? "Tangguhkan akses login" : "Pulihkan akses login",
                icon: Power,
                tone: adm.active ? "warning" : "success",
                dividerBefore: true,
                hidden: isSelf,
                onClick: () => setConfirm({ type: "toggle", admin: adm }),
              },
              {
                label: "Hapus Akun Admin",
                description: "Cabut akses tim secara permanen",
                icon: Trash2,
                tone: "danger",
                hidden: isSelf,
                onClick: () => setConfirm({ type: "delete", admin: adm }),
              },
            ];
            return (
              <tr key={adm.id}>
                <Td>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={adm.name} size={36} />
                    <div className="min-w-0">
                      <strong className="block truncate text-ink">{adm.name}</strong>
                      <div className="text-xs text-muted truncate">
                        <span className="font-mono font-semibold text-ink">@{adm.username}</span>
                        {adm.email && <span> · {adm.email}</span>}
                      </div>
                      {adm.phone && <span className="text-[11px] text-muted font-mono block">{adm.phone}</span>}
                    </div>
                  </div>
                </Td>
                <Td>
                  <Badge
                    status={adm.role}
                    label={ROLE_LABELS[adm.role] || adm.role}
                    tone={
                      adm.role === "super_admin"
                        ? "brand"
                        : adm.role === "admin"
                        ? "info"
                        : adm.role === "moderator"
                        ? "warning"
                        : "neutral"
                    }
                    size="sm"
                  />
                </Td>
                <Td>
                  <Badge status={adm.active ? "Aktif" : "Nonaktif"} size="sm" />
                </Td>
                <Td className="text-xs text-muted whitespace-nowrap">{formatDate(adm.createdAt)}</Td>
                <Td align="right">
                  <ActionDropdown items={rowActions} />
                </Td>
              </tr>
            );
          })}
        </DataTable>
      </Panel>

      {/* Matriks Kewenangan Role */}
      <Panel>
        <PanelTitle eyebrow="Hak Akses" title="Matriks Kewenangan Role (RBAC)" />
        <div className="mt-3">
          <DataTable
            headers={[
              "Fitur / Menu Sistem",
              { title: "Super Admin", align: "text-center" },
              { title: "Admin", align: "text-center" },
              { title: "Moderator", align: "text-center" },
              { title: "Marketing", align: "text-center" },
            ]}
          >
            {[
              ["Dashboard & Action Center", "✓", "✓", "✓", "✓"],
              ["Manajemen Kost (Review/CRUD)", "✓", "✓", "✓ (Review)", "-"],
              ["Verifikasi Pemilik", "✓", "✓", "✓", "-"],
              ["Manajemen Pengguna", "✓", "✓", "-", "-"],
              ["Laporan Masalah Kost", "✓", "✓", "✓", "-"],
              ["Iklan & Promosi Banner", "✓", "-", "-", "✓"],
              ["Statistik & Analisis", "✓", "✓", "-", "✓ (Iklan)"],
              ["Audit Log Aktivitas", "✓", "-", "-", "-"],
              ["Kelola Admin & Role", "✓", "-", "-", "-"],
              ["Hapus Permanen Data", "✓", "-", "-", "-"],
            ].map(([item, sa, adm, mod, mkt]) => (
              <tr key={item}>
                <Td className="font-extrabold text-ink">{item}</Td>
                <Td align="center" className="font-extrabold text-maroon">{sa}</Td>
                <Td align="center" className="font-semibold text-muted">{adm}</Td>
                <Td align="center" className="font-semibold text-muted">{mod}</Td>
                <Td align="center" className="font-semibold text-muted">{mkt}</Td>
              </tr>
            ))}
          </DataTable>
        </div>
      </Panel>

      {/* Modal Tambah / Edit Admin */}
      <Modal
        open={modalOpen}
        onClose={saving ? undefined : () => setModalOpen(false)}
        title={editAdmin ? `Edit Admin: ${editAdmin.name}` : "Tambah Admin Baru"}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitForm} noValidate className="grid gap-4">
          <Field label="Nama Lengkap" {...form.bind("name")} error={errors.name} required />
          {!editAdmin && (
            <Field label="Username Login" {...form.bind("username")} error={errors.username} required />
          )}
          <Field label="Email" type="email" {...form.bind("email")} error={errors.email} required />
          <Field label="Nomor Telepon" {...form.bind("phone")} error={errors.phone} />
          <SelectField
            label="Role Kewenangan"
            value={form.values.role}
            onChange={(e) => form.set("role", e.target.value)}
            error={errors.role}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]} ({r})
              </option>
            ))}
          </SelectField>
          <Field
            label={editAdmin ? "Password Baru (Opsional)" : "Password Awal"}
            type="password"
            {...form.bind("password")}
            error={errors.password}
            placeholder={editAdmin ? "Kosongkan jika tidak diganti" : "Minimal 8 karakter"}
            required={!editAdmin}
          />
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <GhostButton onClick={() => setModalOpen(false)} disabled={saving} className="w-auto shrink-0">
              Batal
            </GhostButton>
            <PrimaryButton type="submit" loading={saving} className="w-auto shrink-0">
              <Save size={16} />
              <span>{editAdmin ? "Simpan Perubahan" : "Buat Akun Admin"}</span>
            </PrimaryButton>
          </div>
        </form>
      </Modal>

      {/* Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(confirm)}
        tone={confirm?.type === "delete" ? "danger" : "warning"}
        title={confirm?.type === "delete" ? "Hapus Akun Admin" : confirm?.admin?.active ? "Nonaktifkan Admin" : "Aktifkan Admin"}
        message={
          confirm &&
          (confirm.type === "delete"
            ? `Apakah Anda yakin ingin menghapus akun admin "${confirm.admin.name}"? Staf ini tidak akan dapat login lagi.`
            : `Apakah Anda yakin ingin ${confirm.admin.active ? "menonaktifkan" : "mengaktifkan"} akses admin "${confirm.admin.name}"?`)
        }
        confirmLabel={confirm?.type === "delete" ? "Hapus Admin" : confirm?.admin?.active ? "Nonaktifkan" : "Aktifkan"}
        onConfirm={() => (confirm.type === "delete" ? removeAdmin(confirm.admin) : toggleActive(confirm.admin))}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
