'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Megaphone, Plus, Trash2, Upload } from 'lucide-react';
import { bffFetch, uploadImageViaBff, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal, Modal } from '@/components/ui/Modal';

interface AdRow {
  id: number;
  title: string;
  image_url: string;
  target_url: string;
  is_active: boolean;
  start_date?: string;
  end_date?: string;
}

export default function AdminIklanPage() {
  const { toast } = useToast();
  const [ads, setAds] = useState<AdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [targetUrl, setTargetUrl] = useState('https://carikostkita.my.id/cari');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await bffFetch<{ data: AdRow[] }>('/api/bff/api/v1/admin/ads?page_size=50');
      setAds(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setAds([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadImageViaBff(file);
      setImageUrl(uploaded.url);
      toast({ title: 'Gambar banner iklan diunggah', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal unggah gambar', kind: 'error' });
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmCreateOpen(true);
  };

  const executeCreate = async () => {
    setSaving(true);
    try {
      await bffFetch('/api/bff/api/v1/admin/ads', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          image_url: imageUrl.trim(),
          target_url: targetUrl.trim(),
          is_active: isActive,
        }),
      });
      setConfirmCreateOpen(false);
      setModalOpen(false);
      setTitle('');
      setImageUrl('');
      toast({ title: 'Iklan baru ditambahkan', kind: 'success' });
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan iklan', kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (ad: AdRow) => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/ads/${ad.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !ad.is_active }),
      });
      setAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, is_active: !a.is_active } : a)));
      toast({ title: ad.is_active ? 'Iklan dinonaktifkan' : 'Iklan diaktifkan', kind: 'info' });
    } catch {
      toast({ title: 'Gagal ubah status iklan', kind: 'error' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await bffFetch(`/api/bff/api/v1/admin/ads/${deleteTarget.id}`, { method: 'DELETE' });
      setAds((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast({ title: 'Iklan dihapus', kind: 'info' });
    } catch {
      toast({ title: 'Gagal hapus iklan', kind: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Manajemen Iklan &amp; Promosi</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Slot iklan aktif tampil otomatis di landing page CariKostKita.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4" />
          Buat Iklan Baru
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat iklan..." />
      ) : ads.length === 0 ? (
        <EmptyState icon={<Megaphone className="h-6 w-6" />} title="Belum Ada Iklan" description="Buat iklan promosi baru untuk tampil di beranda." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {ads.map((ad) => (
            <div key={ad.id} className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden flex flex-col">
              {ad.image_url && <img src={ad.image_url} alt={ad.title} className="h-44 w-full object-cover bg-[#F6F2EA]" />}
              <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <StatusBadge status={ad.is_active ? 'TERSEDIA' : 'TIDAK_AKTIF'} />
                  <h2 className="mt-2 text-base font-extrabold">{ad.title}</h2>
                  <p className="text-xs text-[#5C4E4B] truncate mt-0.5">{ad.target_url}</p>
                </div>
                <div className="flex justify-between items-center pt-3 border-t border-[#E8E0D5]">
                  <button
                    type="button"
                    onClick={() => handleToggle(ad)}
                    className="rounded-xl border border-[#D8CEBF] px-3 py-1.5 text-xs font-bold"
                  >
                    {ad.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ad)}
                    aria-label="Hapus iklan"
                    className="rounded-xl border border-red-200 p-1.5 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Iklan Promosi Baru">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Judul Promosi *</label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">URL Gambar / Upload *</label>
            <div className="flex gap-2 mb-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-xs font-bold">
                <Upload className="h-3.5 w-3.5 text-[#790F13]" />
                Unggah Gambar
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageUpload} className="hidden" />
              </label>
            </div>
            <input
              type="url"
              required
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://api.carikostkita.my.id/media/uploads/..."
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tautan Tujuan *</label>
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#790F13]" />
            Aktifkan segera
          </label>
          <button type="submit" disabled={saving} className="w-full rounded-xl bg-[#790F13] py-2.5 text-sm font-extrabold text-white">
            {saving ? 'Menyimpan...' : 'Publikasikan Iklan'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmCreateOpen}
        onClose={() => !saving && setConfirmCreateOpen(false)}
        onConfirm={() => void executeCreate()}
        title="Simpan & Publikasikan Iklan?"
        message={`Slot promosi "${title.trim() || '-'}" akan disimpan${isActive ? ' dan langsung ditampilkan di halaman publik' : ''}.`}
        confirmLabel="Ya, Simpan Iklan"
        loading={saving}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Hapus Iklan Promosi?"
        message={`Iklan "${deleteTarget?.title || '-'}" akan dihapus permanen dari daftar promosi.`}
        confirmLabel="Ya, Hapus Iklan"
        destructive
        loading={deleting}
      />
    </div>
  );
}
