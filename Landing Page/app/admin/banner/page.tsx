'use client';

import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Save, Upload } from 'lucide-react';
import { bffFetch, uploadImageViaBff, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { LoadingSpinner } from '@/components/ui/Primitives';
import { ConfirmModal } from '@/components/ui/Modal';

export default function AdminBannerPage() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  const [bannerActive, setBannerActive] = useState(false);
  const [bannerText, setBannerText] = useState('');
  const [bannerLink, setBannerLink] = useState('');
  const [heroHeadline, setHeroHeadline] = useState('');
  const [heroSubheadline, setHeroSubheadline] = useState('');
  const [popupActive, setPopupActive] = useState(false);
  const [popupTitle, setPopupTitle] = useState('');
  const [popupContent, setPopupContent] = useState('');
  const [popupImageUrl, setPopupImageUrl] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await bffFetch<{ data: Record<string, unknown> }>('/api/bff/api/v1/admin/settings');
        const d = res?.data || {};
        setBannerActive(Boolean(d.banner_active ?? d.bannerActive));
        setBannerText(String(d.banner_text ?? d.bannerText ?? ''));
        setBannerLink(String(d.banner_link ?? d.bannerLink ?? ''));
        setHeroHeadline(String(d.hero_headline ?? d.heroHeadline ?? ''));
        setHeroSubheadline(String(d.hero_subheadline ?? d.heroSubheadline ?? ''));
        setPopupActive(Boolean(d.popup_active ?? d.popupActive));
        setPopupTitle(String(d.popup_title ?? d.popupTitle ?? ''));
        setPopupContent(String(d.popup_content ?? d.popupContent ?? ''));
        setPopupImageUrl(String(d.popup_image_url ?? d.popupImageUrl ?? ''));
      } catch {
        toast({ title: 'Gagal memuat konfigurasi CMS banner', kind: 'error' });
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [toast]);

  const handleUploadPopup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadImageViaBff(file);
      setPopupImageUrl(uploaded.url);
      toast({ title: 'Gambar popup diunggah', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal unggah gambar', kind: 'error' });
    }
  };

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
          banner_active: bannerActive,
          banner_text: bannerText,
          banner_link: bannerLink,
          hero_headline: heroHeadline,
          hero_subheadline: heroSubheadline,
          popup_active: popupActive,
          popup_title: popupTitle,
          popup_content: popupContent,
          popup_image_url: popupImageUrl,
        }),
      });
      setConfirmSaveOpen(false);
      toast({ title: 'Banner & Konten CMS tersimpan dan tersinkron ke Landing Page', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan pengaturan banner', kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner label="Memuat konten CMS..." />;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-extrabold text-[#261B19]">Manajemen Banner &amp; Konten Landing</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Perubahan yang disimpan akan langsung memengaruhi Hero, Announcement Bar, dan Popup di situs publik.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[#790F13]" />
            Teks Hero Landing Page
          </h2>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Hero Headline</label>
            <input
              type="text"
              value={heroHeadline}
              onChange={(e) => setHeroHeadline(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Hero Subheadline</label>
            <textarea
              rows={3}
              value={heroSubheadline}
              onChange={(e) => setHeroSubheadline(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>
        </section>

        <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
          <label className="flex items-center gap-2 text-sm font-extrabold">
            <input type="checkbox" checked={bannerActive} onChange={(e) => setBannerActive(e.target.checked)} className="accent-[#790F13]" />
            Aktifkan Pita Pengumuman Atas (Top Banner)
          </label>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Teks Pengumuman</label>
            <input
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tautan Klik Banner (Opsional)</label>
            <input
              type="text"
              value={bannerLink}
              onChange={(e) => setBannerLink(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
        </section>

        <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
          <label className="flex items-center gap-2 text-sm font-extrabold">
            <input type="checkbox" checked={popupActive} onChange={(e) => setPopupActive(e.target.checked)} className="accent-[#790F13]" />
            Aktifkan Popup Pengumuman Landing Page
          </label>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Judul Popup</label>
            <input
              type="text"
              value={popupTitle}
              onChange={(e) => setPopupTitle(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Isi Pesan Popup</label>
            <textarea
              rows={3}
              value={popupContent}
              onChange={(e) => setPopupContent(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">URL Gambar Popup</label>
            <div className="flex gap-2 mb-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-xs font-bold">
                <Upload className="h-3.5 w-3.5 text-[#790F13]" />
                Unggah Gambar
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUploadPopup} className="hidden" />
              </label>
            </div>
            <input
              type="text"
              value={popupImageUrl}
              onChange={(e) => setPopupImageUrl(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-xs"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-6 py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving ? 'Menyimpan...' : 'Simpan Konten Banner & CMS'}
        </button>
      </form>

      <ConfirmModal
        open={confirmSaveOpen}
        onClose={() => !saving && setConfirmSaveOpen(false)}
        onConfirm={() => void executeSave()}
        title="Simpan Konten Banner & CMS?"
        message="Perubahan teks Hero, announcement bar, dan popup di Landing Page akan langsung ditayangkan ke publik."
        confirmLabel="Ya, Simpan Konten"
        loading={saving}
      />
    </div>
  );
}
