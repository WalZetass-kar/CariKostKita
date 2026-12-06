'use client';

import React, { useEffect, useState } from 'react';
import { Settings, Save, Globe, Phone, Mail, MapPin, ExternalLink } from 'lucide-react';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { LoadingSpinner } from '@/components/ui/Primitives';
import { ConfirmModal } from '@/components/ui/Modal';

const INPUT_CLASS =
  'h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition';

export default function AdminPengaturanPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const [appName, setAppName] = useState('CariKostKita');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [officeAddress, setOfficeAddress] = useState('');
  const [siteTitle, setSiteTitle] = useState('');
  const [siteDescription, setSiteDescription] = useState('');
  const [instagram, setInstagram] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await bffFetch<{ data: Record<string, unknown> }>('/api/bff/api/v1/admin/settings');
        const d = res?.data || {};
        setAppName(String(d.app_name ?? d.appName ?? 'CariKostKita'));
        setContactWhatsapp(String(d.contact_whatsapp ?? d.whatsapp ?? ''));
        setSupportEmail(String(d.support_email ?? d.supportEmail ?? ''));
        setContactPhone(String(d.contact_phone ?? d.contactPhone ?? ''));
        setOfficeAddress(String(d.office_address ?? d.address ?? ''));
        setSiteTitle(String(d.site_title ?? d.siteTitle ?? ''));
        setSiteDescription(String(d.site_description ?? d.siteDescription ?? ''));
        setInstagram(String(d.instagram ?? ''));
      } catch {
        toast({ title: 'Gagal memuat pengaturan platform', kind: 'error' });
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [toast]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmSaveOpen(true);
  };

  const executeSave = async () => {
    setSaving(true);
    try {
      await bffFetch('/api/bff/api/v1/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          app_name: appName,
          contact_whatsapp: contactWhatsapp,
          support_email: supportEmail,
          contact_phone: contactPhone,
          office_address: officeAddress,
          site_title: siteTitle,
          site_description: siteDescription,
          instagram,
        }),
      });
      setConfirmSaveOpen(false);
      toast({ title: 'Pengaturan platform disimpan permanen', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan pengaturan', kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Memuat pengaturan platform..." />;

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">
          Pengaturan Umum &amp; SEO Platform
        </h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Konfigurasi identitas resmi, kontak WhatsApp admin, email support, dan metadata SEO publik.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSave} className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 border-b border-[#E8E0D5] pb-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <Settings className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#261B19]">Identitas &amp; Kontak Resmi</h2>
                <p className="text-xs text-[#5C4E4B]">Ditampilkan di footer publik, halaman kontak, dan bantuan.</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Nama Platform</label>
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">WhatsApp Resmi</label>
                <input
                  type="text"
                  value={contactWhatsapp}
                  onChange={(e) => setContactWhatsapp(e.target.value)}
                  placeholder="628xxxxxxxxxx"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Email Dukungan</label>
                <input
                  type="email"
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  placeholder="support@carikostkita.my.id"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Telepon Kantor</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Alamat Operasional</label>
              <input
                type="text"
                value={officeAddress}
                onChange={(e) => setOfficeAddress(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Instagram URL</label>
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="https://instagram.com/..."
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-2.5 border-b border-[#E8E0D5] pb-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#261B19]">SEO Metadata Global</h2>
                <p className="text-xs text-[#5C4E4B]">Mengatur judul dan deskripsi mesin pencari Google.</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Meta Site Title</label>
              <input
                type="text"
                value={siteTitle}
                onChange={(e) => setSiteTitle(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-[#5C4E4B]">Meta Description</label>
                <span className="text-[11px] font-semibold text-[#6A5D5A] tabular-nums">
                  {siteDescription.length}/160 disarankan
                </span>
              </div>
              <textarea
                rows={3}
                value={siteDescription}
                onChange={(e) => setSiteDescription(e.target.value)}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3.5 text-sm text-[#261B19] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E8E0D5] pt-4">
              <p className="text-xs text-[#6A5D5A]">
                Perubahan langsung aktif di situs publik dan metadata halaman.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#790F13] px-6 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          </div>
        </form>

        {/* Live Preview Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-5">
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
              Pratinjau Hasil Pencarian Google
            </p>
            <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-1.5">
              <p className="text-[11px] font-semibold text-emerald-700 truncate">
                https://carikostkita.my.id
              </p>
              <p className="text-sm font-extrabold text-[#1A0DAB] leading-snug line-clamp-2">
                {siteTitle || `${appName || 'CariKostKita'} — Cari Kost Terpercaya`}
              </p>
              <p className="text-xs text-[#5C4E4B] leading-relaxed line-clamp-3">
                {siteDescription ||
                  'Platform pencarian dan manajemen kost terverifikasi dengan harga transparan dan peta interaktif.'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm space-y-3">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
              Ringkasan Kontak Publik
            </p>
            <dl className="divide-y divide-[#E8E0D5] text-xs">
              <div className="flex items-start gap-2.5 py-2.5">
                <Phone className="h-3.5 w-3.5 text-[#790F13] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <dt className="text-[#6A5D5A] font-semibold">WhatsApp / Telepon</dt>
                  <dd className="font-bold text-[#261B19] break-all">
                    {contactWhatsapp || contactPhone || '-'}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5 py-2.5">
                <Mail className="h-3.5 w-3.5 text-[#790F13] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <dt className="text-[#6A5D5A] font-semibold">Email Dukungan</dt>
                  <dd className="font-bold text-[#261B19] break-all">{supportEmail || '-'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5 py-2.5">
                <MapPin className="h-3.5 w-3.5 text-[#790F13] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <dt className="text-[#6A5D5A] font-semibold">Alamat Operasional</dt>
                  <dd className="font-bold text-[#261B19]">{officeAddress || '-'}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5 py-2.5">
                <ExternalLink className="h-3.5 w-3.5 text-[#790F13] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <dt className="text-[#6A5D5A] font-semibold">Instagram</dt>
                  <dd className="font-bold text-[#261B19] break-all">{instagram || '-'}</dd>
                </div>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      <ConfirmModal
        open={confirmSaveOpen}
        onClose={() => !saving && setConfirmSaveOpen(false)}
        onConfirm={() => void executeSave()}
        title="Simpan Pengaturan Platform?"
        message="Identitas resmi, kontak dukungan, dan metadata SEO publik akan langsung diperbarui di situs CariKostKita."
        confirmLabel="Ya, Simpan"
        loading={saving}
      />
    </div>
  );
}
