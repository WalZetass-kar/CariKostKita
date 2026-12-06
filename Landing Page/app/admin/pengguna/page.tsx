'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search, KeyRound, Trash2, Users } from 'lucide-react';
import { formatDateId } from '@/lib/slug';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { EmptyState, LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal, Modal } from '@/components/ui/Modal';

interface AdminUserRow {
  id: number;
  email: string;
  name?: string;
  role: string;
  no_hp?: string | null;
  is_active: boolean;
  verification_status?: string | null;
  created_at?: string;
}

export default function AdminPenggunaPage({
  forcedRole = '',
  pageTitle = 'Manajemen Pengguna',
  pageDesc = 'Kelola direktori pencari, pemilik kost, moderator, dan status aktif akun.',
}: {
  forcedRole?: string;
  pageTitle?: string;
  pageDesc?: string;
}) {
  const { toast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState(forcedRole);
  const [loading, setLoading] = useState(true);

  const [resetTarget, setResetTarget] = useState<AdminUserRow | null>(null);
  const [newPwd, setNewPwd] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: '1', page_size: '80' });
      if (q.trim()) params.set('q', q.trim());
      if (roleFilter) params.set('role', roleFilter);
      const res = await bffFetch<{ data: AdminUserRow[] }>(`/api/bff/api/v1/admin/users?${params.toString()}`);
      setUsers(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 220);
    return () => clearTimeout(t);
  }, [load]);

  const handleToggleActive = async (u: AdminUserRow) => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/users/${u.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !u.is_active }),
      });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, is_active: !x.is_active } : x)));
      toast({ title: u.is_active ? 'Akun dinonaktifkan' : 'Akun diaktifkan', kind: 'info' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengubah status', kind: 'error' });
    }
  };

  const handleRoleChange = async (u: AdminUserRow, nextRole: string) => {
    try {
      await bffFetch(`/api/bff/api/v1/admin/users/${u.id}/details`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: nextRole } : x)));
      toast({ title: `Role ${u.name || u.email} diubah ke ${nextRole}`, kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal ubah role', kind: 'error' });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPwd.length < 6) return;
    setBusy(true);
    try {
      await bffFetch(`/api/bff/api/v1/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password: newPwd }),
      });
      toast({ title: 'Kata sandi pengguna direset', kind: 'success' });
      setResetTarget(null);
      setNewPwd('');
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal reset sandi', kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await bffFetch(`/api/bff/api/v1/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      toast({ title: 'Akun dihapus', kind: 'info' });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menghapus akun', kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#261B19]">{pageTitle}</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">{pageDesc}</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#790F13]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari nama pengguna..."
            className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-white pl-10 pr-4 text-sm focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15"
          />
        </div>
        {!forcedRole && (
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-11 rounded-xl border border-[#D8CEBF] bg-white px-4 text-sm font-semibold focus:border-[#790F13] focus:outline-none"
          >
            <option value="">Semua Role</option>
            <option value="user">user (Pencari)</option>
            <option value="owner">owner (Pemilik)</option>
            <option value="moderator">moderator</option>
            <option value="admin">admin</option>
            <option value="developer">developer</option>
          </select>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Memuat direktori akun..." />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="Tidak Ada Pengguna yang Cocok"
          description="Ubah kata kunci pencarian atau pilih filter role lain untuk melihat daftar akun."
        />
      ) : (
        <div className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#FCFAF5] text-xs font-extrabold uppercase text-[#6A5D5A] border-b border-[#E8E0D5]">
                <tr>
                  <th className="px-5 py-3">Pengguna</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Verifikasi / Status</th>
                  <th className="px-5 py-3">Bergabung</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E0D5]">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FCFAF5]">
                    <td className="px-5 py-3.5 align-middle">
                      <p className="font-extrabold text-[#261B19]">{u.name || `User #${u.id}`}</p>
                      <p className="text-xs text-[#5C4E4B]">{u.email}</p>
                    </td>
                    <td className="px-5 py-3.5 align-middle">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        className="h-8 rounded-lg border border-[#D8CEBF] bg-[#FCFAF5] px-2 text-xs font-bold"
                      >
                        <option value="user">user</option>
                        <option value="owner">owner</option>
                        <option value="moderator">moderator</option>
                        <option value="admin">admin</option>
                        <option value="developer">developer</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={u.verification_status || 'NONE'} />
                        <StatusBadge status={u.is_active ? 'TERSEDIA' : 'TIDAK_AKTIF'} />
                      </div>
                    </td>
                    <td className="px-5 py-3.5 align-middle text-xs text-[#5C4E4B] whitespace-nowrap">{formatDateId(u.created_at)}</td>
                    <td className="px-5 py-3.5 align-middle text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(u)}
                          className="inline-flex h-8 items-center rounded-lg border border-[#D8CEBF] px-2.5 text-xs font-bold hover:bg-[#F6F2EA] whitespace-nowrap"
                        >
                          {u.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setResetTarget(u)}
                          title="Reset Password"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#D8CEBF] text-[#5C4E4B] hover:text-[#790F13] hover:bg-[#F6F2EA]"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        {!['developer', 'super_admin'].includes(u.role) && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            title="Hapus Pengguna"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset Sandi: ${resetTarget?.email}`}>
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Kata Sandi Baru (min. 6 karakter)</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-[#790F13] py-2.5 text-sm font-extrabold text-white"
          >
            {busy ? 'Menyimpan...' : 'Reset Kata Sandi'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteUser}
        loading={busy}
        destructive
        title="Hapus Akun Pengguna?"
        message={`Akun ${deleteTarget?.email} beserta relasi terkait akan dihapus permanen.`}
        confirmLabel="Hapus Akun"
      />
    </div>
  );
}
