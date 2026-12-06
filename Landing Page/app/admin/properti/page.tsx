'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Plus, Trash2, CheckCircle2, ExternalLink, Building2 } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import { buildKostSlug, formatRupiah } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal, Modal } from '@/components/ui/Modal';

export default function AdminPropertiPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<KostItem[]>([]);
  const [q, setQ] = useState('');
  const [verifFilter, setVerifFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<KostItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [createModal, setCreateModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newOwnerId, setNewOwnerId] = useState('1');
  const [newAddress, setNewAddress] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newGender, setNewGender] = useState<'PUTRA' | 'PUTRI' | 'CAMPUR'>('CAMPUR');
  const [creating, setCreating] = useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: '1', page_size: '80' });
      if (q.trim()) params.set('q', q.trim());
      if (verifFilter) params.set('verification_status', verifFilter);
      const res = await bffFetch<{ data: KostItem[] }>(`/api/bff/api/v1/admin/kosts?${params.toString()}`);
      setItems(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [q, verifFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 220);
    return () => clearTimeout(t);
  }, [load]);

  const handleQuickApprove = async (id: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/kosts/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status: 'APPROVED', status: 'TERSEDIA' }),
      });
      toast({ title: 'Properti disetujui', kind: 'success' });
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal update', kind: 'error' });
    }
  };

  const handleToggleAvail = async (kost: KostItem) => {
    const next = kost.status === 'TERSEDIA' ? 'TIDAK_AKTIF' : 'TERSEDIA';
    try {
      await bffFetch(`/api/bff/api/v1/admin/kosts/${kost.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      setItems((prev) => prev.map((k) => (k.id === kost.id ? { ...k, status: next } : k)));
      toast({ title: `Status properti diubah ke ${next}`, kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengubah status', kind: 'error' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await bffFetch(`/api/bff/api/v1/admin/kosts/${deleteTarget.id}`, { method: 'DELETE' });
      toast({ title: 'Properti berhasil dihapus', kind: 'info' });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menghapus properti', kind: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmCreateOpen(true);
  };

  const executeCreate = async () => {
    setCreating(true);
    try {
      await bffFetch('/api/bff/api/v1/admin/kosts', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          owner_id: Number(newOwnerId) || 1,
          address: newAddress.trim(),
          price_min: Number(newPrice) || 0,
          gender_type: newGender,
          verification_status: 'APPROVED',
          status: 'TERSEDIA',
        }),
      });
      setConfirmCreateOpen(false);
      setCreateModal(false);
      setNewName('');
      setNewAddress('');
      setNewPrice('');
      toast({ title: 'Properti ditambahkan oleh Admin', kind: 'success' });
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menambah properti', kind: 'error' });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Manajemen Semua Properti Kost</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Kelola, cari, ubah status tayang, dan bersihkan data properti lintas seluruh platform.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-4 py-2.5 text-xs font-extrabold text-white"
        >
          <Plus className="h-4 w-4" />
          Tambah Listing Langsung
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#790F13]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama kost, alamat, kota, atau kecamatan..."
            className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-white pl-10 pr-4 text-sm focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15"
          />
        </div>
        <select
          value={verifFilter}
          onChange={(e) => setVerifFilter(e.target.value)}
          className="h-11 rounded-xl border border-[#D8CEBF] bg-white px-4 text-sm font-semibold focus:border-[#790F13] focus:outline-none"
        >
          <option value="">Semua Status Verifikasi</option>
          <option value="PENDING">PENDING</option>
          <option value="APPROVED">APPROVED</option>
          <option value="REVISION_REQUIRED">REVISION_REQUIRED</option>
          <option value="REJECTED">REJECTED</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat inventaris kost..." />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="Tidak Ada Properti yang Cocok"
          description="Coba ubah kata kunci pencarian atau filter status verifikasi untuk menampilkan daftar properti."
        />
      ) : (
        <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
                <tr>
                  <th className="px-5 py-3">Properti</th>
                  <th className="px-5 py-3">Pemilik</th>
                  <th className="px-5 py-3">Harga</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E0D5]">
                {items.map((k) => (
                  <tr key={k.id} className="hover:bg-[#FCFAF5]">
                    <td className="px-5 py-3.5 align-middle">
                      <p className="font-extrabold text-[#261B19]">{k.name}</p>
                      <p className="text-xs text-[#5C4E4B] line-clamp-1">{k.address}</p>
                    </td>
                    <td className="px-5 py-3.5 align-middle text-xs">
                      <p className="font-bold">{k.owner?.name || `Owner #${k.owner_id}`}</p>
                      <p className="text-[#6A5D5A]">{k.owner?.email || ''}</p>
                    </td>
                    <td className="px-5 py-3.5 align-middle font-bold text-[#790F13] tabular-nums whitespace-nowrap">
                      {formatRupiah(k.price_min || k.harga)}
                    </td>
                    <td className="px-5 py-3.5 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={k.verification_status} />
                        <StatusBadge status={k.status} />
                      </div>
                    </td>
                    <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {k.verification_status === 'APPROVED' && (
                          <Link
                            href={`/kost/${buildKostSlug(k)}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBF] text-xs font-bold hover:bg-[#F6F2EA]"
                            title="Lihat halaman publik"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                        )}
                        {k.verification_status !== 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => handleQuickApprove(k.id)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-700 px-2.5 text-xs font-bold text-white whitespace-nowrap"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleAvail(k)}
                          className="inline-flex h-8 items-center rounded-lg border border-[#D8CEBF] px-2.5 text-xs font-bold hover:bg-[#F6F2EA] whitespace-nowrap"
                        >
                          {k.status === 'TERSEDIA' ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(k)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                          aria-label="Hapus kost"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={createModal} onClose={() => setCreateModal(false)} title="Tambah Listing Kost (Admin)">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Nama Kost *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">ID Pemilik *</label>
              <input
                type="number"
                required
                min={1}
                value={newOwnerId}
                onChange={(e) => setNewOwnerId(e.target.value)}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tipe</label>
              <select
                value={newGender}
                onChange={(e) => setNewGender(e.target.value as 'PUTRA' | 'PUTRI' | 'CAMPUR')}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
              >
                <option value="PUTRA">PUTRA</option>
                <option value="PUTRI">PUTRI</option>
                <option value="CAMPUR">CAMPUR</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Alamat *</label>
            <input
              type="text"
              required
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Harga Mulai / Bulan (Rp)</label>
            <input
              type="number"
              required
              min={0}
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-[#790F13] py-2.5 text-sm font-extrabold text-white"
          >
            {creating ? 'Menyimpan...' : 'Simpan & Tayangkan'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmCreateOpen}
        onClose={() => !creating && setConfirmCreateOpen(false)}
        onConfirm={() => void executeCreate()}
        loading={creating}
        title="Simpan & Tayangkan Properti?"
        message={`Listing kost "${newName.trim() || '-'}" akan disimpan dengan status APPROVED dan langsung tayang di situs publik.`}
        confirmLabel="Ya, Simpan & Tayangkan"
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        destructive
        title="Hapus Properti Kost Permanen?"
        message={`Properti "${deleteTarget?.name}" beserta kamar dan relasi terkait akan dihapus dari database. Tindakan ini diaudit di activity log.`}
        confirmLabel="Hapus Permanen"
      />
    </div>
  );
}
