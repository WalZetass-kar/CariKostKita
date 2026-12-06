'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { KeyRound, ArrowLeft } from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { bffFetch, ApiClientError } from '@/lib/bff-client';

function ResetPasswordContent() {
  const { user, loading } = useAuth();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast({ title: 'Kata sandi minimal 6 karakter', kind: 'error' });
      return;
    }
    if (password !== confirm) {
      toast({ title: 'Konfirmasi kata sandi tidak cocok', kind: 'error' });
      return;
    }
    setSaving(true);
    try {
      if (token) {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ token, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.detail || 'Token pemulihan tidak valid atau kedaluwarsa.');
        }
      } else {
        await bffFetch('/api/bff/api/v1/auth/password', {
          method: 'PUT',
          body: JSON.stringify({ password }),
        });
      }
      setDone(true);
      toast({ title: 'Kata sandi berhasil diperbarui', kind: 'success' });
    } catch (err) {
      const msg =
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Gagal memperbarui kata sandi';
      toast({ title: msg, kind: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const canRenderForm = Boolean(token) || Boolean(user);

  return (
    <div className="min-h-screen bg-[#FCFAF5] text-[#261B19] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link href="/login" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4E4B] hover:text-[#790F13]">
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Login
        </Link>

        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-7 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold">Atur Ulang Kata Sandi</h1>
              <p className="text-xs text-[#5C4E4B]">
                {token
                  ? 'Masukkan kata sandi baru Anda melalui tautan pemulihan'
                  : 'Perbarui kata sandi akun CariKostKita Anda'}
              </p>
            </div>
          </div>

          {!loading && !canRenderForm ? (
            <div className="space-y-4 text-sm text-[#5C4E4B]">
              <p>
                Untuk mengatur ulang kata sandi, gunakan tautan pemulihan dari Lupa Kata Sandi atau masuk ke akun Anda terlebih dahulu.
              </p>
              <div className="flex gap-3">
                <Link href="/forgot-password" className="rounded-xl bg-[#790F13] px-4 py-2.5 text-xs font-extrabold text-white">
                  Lupa Kata Sandi
                </Link>
                <Link href="/login" className="rounded-xl border border-[#D8CEBF] px-4 py-2.5 text-xs font-bold text-[#261B19]">
                  Masuk
                </Link>
              </div>
            </div>
          ) : done ? (
            <div className="space-y-4">
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900">
                Kata sandi berhasil diperbarui.
              </p>
              <Link
                href={token ? '/login' : '/app'}
                className="inline-block rounded-xl bg-[#790F13] px-5 py-2.5 text-xs font-extrabold text-white"
              >
                {token ? 'Masuk Sekarang' : 'Lanjutkan ke Dashboard'}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleReset} className="space-y-4" data-reset-mode={token ? 'token' : 'session'}>
              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Kata Sandi Baru</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Ulangi Kata Sandi</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-[#790F13] py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FCFAF5] text-[#261B19] flex items-center justify-center p-6 text-sm font-semibold">
          Memuat formulir pemulihan...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
