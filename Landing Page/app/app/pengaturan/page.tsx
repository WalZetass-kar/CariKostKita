'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Lock, LogOut, Shield, Eye, EyeOff, CheckCircle2, Circle, User } from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { normalizeMediaUrl } from '@/lib/slug';
import { StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal } from '@/components/ui/Modal';

const INPUT_CLASS =
  'h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 pr-11 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition';

export default function AppPengaturanPage() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { toast } = useToast();

  const isOwnerPortal = Boolean(pathname?.startsWith('/pemilik'));
  const profileHref = isOwnerPortal ? '/pemilik/profil' : '/app/profil';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [avatarErr, setAvatarErr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmSavePwd, setConfirmSavePwd] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const hasMinLength = password.length >= 6;
  const passwordsMatch = confirm.length > 0 && password === confirm;
  const avatarSrc = !avatarErr ? normalizeMediaUrl(user?.avatar_url) : null;

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasMinLength) {
      toast({ title: 'Kata sandi baru minimal 6 karakter', kind: 'error' });
      return;
    }
    if (password !== confirm) {
      toast({ title: 'Konfirmasi kata sandi tidak cocok', kind: 'error' });
      return;
    }
    setConfirmSavePwd(true);
  };

  const executeChangePassword = async () => {
    setSaving(true);
    try {
      await bffFetch('/api/bff/api/v1/auth/password', {
        method: 'PUT',
        body: JSON.stringify({ password }),
      });
      setPassword('');
      setConfirm('');
      setConfirmSavePwd(false);
      toast({ title: 'Kata sandi berhasil diperbarui', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal memperbarui sandi', kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setConfirmLogoutOpen(false);
      router.push('/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">Pengaturan Akun</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Kelola keamanan kata sandi, autentikasi akun, dan sesi aktif di perangkat ini.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Account Security Summary + Logout */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-3.5 border-b border-[#E8E0D5] pb-4">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={user?.nama || 'Profil'}
                  onError={() => setAvatarErr(true)}
                  className="h-12 w-12 shrink-0 rounded-xl object-cover border border-[#E8E0D5] bg-[#F6F2EA]"
                />
              ) : (
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-base font-extrabold text-white">
                  {(user?.nama || user?.email || 'U').slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-extrabold text-[#261B19] truncate">{user?.nama || 'Pengguna'}</p>
                  <StatusBadge status={user?.role || 'user'} />
                </div>
                <p className="text-xs text-[#5C4E4B] truncate mt-0.5">{user?.email || '-'}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                <Shield className="h-3.5 w-3.5" />
                <span>Informasi Keamanan Sesi</span>
              </div>
              <dl className="divide-y divide-[#E8E0D5] text-xs">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="font-semibold text-[#5C4E4B]">Metode Masuk</dt>
                  <dd className="font-bold text-[#261B19] text-right">Email &amp; Google Sign-In</dd>
                </div>
              </dl>
            </div>

            <Link
              href={profileHref}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
            >
              <User className="h-3.5 w-3.5 text-[#790F13]" />
              Edit Biodata &amp; Foto Profil
            </Link>
          </section>

          <section className="rounded-2xl border border-red-200 bg-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold text-red-900">Keluar dari Perangkat Ini</p>
              <p className="text-xs text-[#5C4E4B] mt-0.5">
                Akhiri sesi akun Anda pada perangkat ini.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              className="inline-flex h-10 w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-red-700 px-4 text-xs font-extrabold text-white hover:bg-red-800 transition"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </section>
        </div>

        {/* Right Column: Password Management */}
        <form
          onSubmit={handleChangePassword}
          className="lg:col-span-7 rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center gap-2.5 border-b border-[#E8E0D5] pb-4">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#261B19]">Ubah Kata Sandi</h2>
              <p className="text-xs text-[#5C4E4B]">
                Berlaku juga jika Anda masuk via Google dan ingin mengaktifkan login email &amp; kata sandi.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Kata Sandi Baru</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label="Lihat kata sandi baru"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6A5D5A] hover:text-[#261B19]"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">
                Konfirmasi Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label="Lihat konfirmasi kata sandi baru"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6A5D5A] hover:text-[#261B19]"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3.5 space-y-1.5 text-xs">
            <div className={`flex items-center gap-2 font-semibold ${hasMinLength ? 'text-emerald-700' : 'text-[#5C4E4B]'}`}>
              {hasMinLength ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
              <span>Minimal 6 karakter</span>
            </div>
            <div className={`flex items-center gap-2 font-semibold ${passwordsMatch ? 'text-emerald-700' : 'text-[#5C4E4B]'}`}>
              {passwordsMatch ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <Circle className="h-3.5 w-3.5 shrink-0" />}
              <span>Konfirmasi kata sandi cocok</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E8E0D5] pt-4">
            <p className="text-xs text-[#6A5D5A]">
              Gunakan kombinasi huruf dan angka agar akun lebih aman.
            </p>
            <button
              type="submit"
              disabled={saving || !hasMinLength || !passwordsMatch}
              className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl bg-[#790F13] px-6 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
            >
              {saving ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
            </button>
          </div>
        </form>
      </div>

      <ConfirmModal
        open={confirmSavePwd}
        onClose={() => !saving && setConfirmSavePwd(false)}
        onConfirm={() => void executeChangePassword()}
        title="Simpan Kata Sandi Baru?"
        message="Kata sandi akun CariKostKita Anda akan diperbarui. Pastikan Anda mengingat sandi baru tersebut."
        confirmLabel="Ya, Simpan Sandi"
        loading={saving}
      />

      <ConfirmModal
        open={confirmLogoutOpen}
        onClose={() => !loggingOut && setConfirmLogoutOpen(false)}
        onConfirm={() => void handleLogout()}
        title="Keluar dari Perangkat Ini?"
        message="Sesi masuk Anda di browser ini akan diakhiri dan Anda perlu login kembali untuk mengakses akun."
        confirmLabel="Ya, Keluar"
        destructive
        loading={loggingOut}
      />
    </div>
  );
}
