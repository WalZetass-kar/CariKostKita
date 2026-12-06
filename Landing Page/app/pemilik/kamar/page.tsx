'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BedDouble, Plus, Trash2 } from 'lucide-react';
import type { KostItem, KostRoom } from '@/lib/types';
import { formatRupiah } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, ListRowSkeleton, StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal, Modal } from '@/components/ui/Modal';

function PemilikKamarInner() {
  const searchParams = useSearchParams();
  const initialKostId = searchParams.get('kost_id') || '';
  const { toast } = useToast();

  const [kosts, setKosts] = useState<KostItem[]>([]);
  const [selectedKostId, setSelectedKostId] = useState<string>(initialKostId);
  const [rooms, setRooms] = useState<KostRoom[]>([]);
  const [loading, setLoading] = useState(true);
  const [addModal, setAddModal] = useState(false);

  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState('Standar AC');
  const [roomPrice, setRoomPrice] = useState('');
  const [roomStatus, setRoomStatus] = useState<'TERSEDIA' | 'TERISI' | 'BOOKING' | 'MAINTENANCE'>('TERSEDIA');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KostRoom | null>(null);
  const [deletingRoom, setDeletingRoom] = useState(false);

  useEffect(() => {
    async function loadKosts() {
      try {
        const res = await bffFetch<{ data: KostItem[] }>('/api/bff/api/v1/me/owner-kosts?page_size=100');
        const list = Array.isArray(res?.data) ? res.data : [];
        setKosts(list);
        if (!selectedKostId && list.length > 0) {
          setSelectedKostId(String(list[0].id));
        }
      } finally {
        setLoading(false);
      }
    }
    void loadKosts();
  }, [selectedKostId]);

  const loadRooms = useCallback(async () => {
    if (!selectedKostId) return;
    try {
      const res = await bffFetch<{ data: KostRoom[] }>(
        `/api/bff/api/v1/owner/kosts/${selectedKostId}/rooms`
      );
      setRooms(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setRooms([]);
    }
  }, [selectedKostId]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  const handleAddRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKostId) return;
    void executeAddRoom();
  };

  const executeAddRoom = async () => {
    if (!selectedKostId) return;
    setSaving(true);
    try {
      await bffFetch(`/api/bff/api/v1/owner/kosts/${selectedKostId}/rooms`, {
        method: 'POST',
        body: JSON.stringify({
          name: roomName.trim(),
          room_type: roomType.trim() || 'Standar',
          price: Number(roomPrice) || 0,
          status: roomStatus,
        }),
      });
      await loadRooms();
      setAddModal(false);
      setRoomName('');
      setRoomPrice('');
      toast({ title: 'Unit kamar ditambahkan & kuota kost tersinkron', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal tambah kamar', kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (roomId: number, status: string) => {
    if (!selectedKostId) return;
    try {
      await bffFetch(`/api/bff/api/v1/owner/kosts/${selectedKostId}/rooms/${roomId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, status } : r)));
      toast({ title: 'Status kamar diperbarui', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal update kamar', kind: 'error' });
    }
  };

  const handleDeleteRoom = async () => {
    if (!selectedKostId || !deleteTarget?.id) return;
    setDeletingRoom(true);
    try {
      await bffFetch(`/api/bff/api/v1/owner/kosts/${selectedKostId}/rooms/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setRooms((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast({ title: 'Kamar dihapus', kind: 'info' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal hapus kamar', kind: 'error' });
    } finally {
      setDeletingRoom(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#261B19]">Manajemen Unit Kamar</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            Setiap perubahan kamar otomatis menyinkronkan jumlah kamar tersedia pada listing publik Anda.
          </p>
        </div>
        {!loading && selectedKostId && (
          <button
            type="button"
            onClick={() => setAddModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-4 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
          >
            <Plus className="h-4 w-4" />
            Tambah Kamar
          </button>
        )}
      </div>

      {loading ? (
        <ListRowSkeleton rows={5} />
      ) : (
        <>

      {kosts.length === 0 ? (
        <EmptyState
          icon={<BedDouble className="h-6 w-6" />}
          title="Belum Ada Properti"
          description="Buat properti kost terlebih dahulu sebelum menambahkan unit kamar."
        />
      ) : (
        <>
          <div className="max-w-md">
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Pilih Properti Kost</label>
            <select
              value={selectedKostId}
              onChange={(e) => setSelectedKostId(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3.5 text-sm font-bold focus:border-[#790F13] focus:outline-none"
            >
              {kosts.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </div>

          {rooms.length === 0 ? (
            <EmptyState
              icon={<BedDouble className="h-6 w-6" />}
              title="Belum Ada Unit Kamar Terdaftar"
              description="Tambahkan nomor atau tipe kamar agar calon penyewa dapat memilih kamar secara spesifik saat booking."
            />
          ) : (
            <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
                    <tr>
                      <th className="px-5 py-3">Nama / Nomor Kamar</th>
                      <th className="px-5 py-3">Tipe</th>
                      <th className="px-5 py-3">Tarif / Bulan</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Ubah Status / Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E0D5]">
                    {rooms.map((rm) => (
                      <tr key={rm.id} className="hover:bg-[#FCFAF5]">
                        <td className="px-5 py-3.5 align-middle font-extrabold">{rm.name}</td>
                        <td className="px-5 py-3.5 align-middle text-[#5C4E4B]">{rm.room_type || 'Standar'}</td>
                        <td className="px-5 py-3.5 align-middle font-bold text-[#790F13] tabular-nums whitespace-nowrap">
                          {formatRupiah(rm.price)}
                        </td>
                        <td className="px-5 py-3.5 align-middle">
                          <StatusBadge status={rm.status} />
                        </td>
                        <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <select
                              value={rm.status}
                              onChange={(e) => rm.id && handleStatusChange(rm.id, e.target.value)}
                              className="h-8 rounded-lg border border-[#D8CEBF] bg-[#FCFAF5] px-2.5 text-xs font-bold"
                            >
                              <option value="TERSEDIA">TERSEDIA</option>
                              <option value="TERISI">TERISI</option>
                              <option value="BOOKING">BOOKING</option>
                              <option value="MAINTENANCE">MAINTENANCE</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => rm.id && setDeleteTarget(rm)}
                              aria-label="Hapus kamar"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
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
        </>
      )}

      <Modal open={addModal} onClose={() => setAddModal(false)} title="Tambah Unit Kamar">
        <form onSubmit={handleAddRoom} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Nama / Nomor Kamar *</label>
            <input
              type="text"
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Contoh: Kamar 101 / Deluxe A2"
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tipe Kamar</label>
              <input
                type="text"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Harga / Bulan (Rp) *</label>
              <input
                type="number"
                required
                min={0}
                value={roomPrice}
                onChange={(e) => setRoomPrice(e.target.value)}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Status Awal</label>
            <select
              value={roomStatus}
              onChange={(e) => setRoomStatus(e.target.value as 'TERSEDIA' | 'TERISI' | 'BOOKING' | 'MAINTENANCE')}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            >
              <option value="TERSEDIA">TERSEDIA</option>
              <option value="TERISI">TERISI</option>
              <option value="BOOKING">BOOKING</option>
              <option value="MAINTENANCE">MAINTENANCE</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-[#790F13] py-2.5 text-sm font-extrabold text-white"
          >
            {saving ? 'Menyimpan...' : 'Simpan Kamar'}
          </button>
        </form>
      </Modal>
        </>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => !deletingRoom && setDeleteTarget(null)}
        onConfirm={() => void handleDeleteRoom()}
        title="Hapus Unit Kamar?"
        message={`Unit kamar "${deleteTarget?.name || '-'}" akan dihapus permanen dan kuota kamar tersedia akan disinkronkan ulang.`}
        confirmLabel="Ya, Hapus Kamar"
        destructive
        loading={deletingRoom}
      />
    </div>
  );
}

export default function PemilikKamarPage() {
  return (
    <Suspense fallback={<ListRowSkeleton rows={5} />}>
      <PemilikKamarInner />
    </Suspense>
  );
}
