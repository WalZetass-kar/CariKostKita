'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserPlus, Eye, EyeOff } from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { LoadingSpinner } from '@/components/ui/Primitives';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import { isOwnerRole, resolvePostLoginPath } from '@/lib/slug';
import type { SessionUser } from '@/lib/types';

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialIntent = searchParams.get('intent') === 'owner' ? 'owner' : 'seeker';
  const { setUser } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [intent, setIntent] = useState<'seeker' | 'owner'>(initialIntent);
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password !== confirmPwd) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
        }),
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.detail || 'Pendaftaran gagal.');
        return;
      }

      if (json?.requires_verification) {
        try {
          sessionStorage.setItem('ckk_pending_intent', intent);
        } catch {}
        toast({ title: 'Pendaftaran berhasil', description: 'Silakan verifikasi email Anda sebelum masuk.', kind: 'success' });
        router.push(intent === 'owner' ? '/verify-email?intent=owner' : '/verify-email');
        return;
      }

      if (json?.user) {
        setUser(json.user);
      }
      toast({ title: 'Akun CariKostKita siap digunakan!', kind: 'success' });
      const target = intent === 'owner' ? '/app/profil?upgrade=owner' : '/app';
      window.location.assign(target);
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell>
      <div className="flex items-center gap-3">
        <img
          src="/icon.png"
          alt="CariKostKita"
          className="h-11 w-11 shrink-0 rounded-xl border border-white/30 bg-white object-cover shadow-sm"
        />
        <div>
          <h1 className="text-xl font-extrabold text-white leading-tight">Daftar Akun CariKostKita</h1>
          <p className="text-xs text-[#F8E5E5]/85 mt-0.5">Terhubung ke Portal Web dan Aplikasi Android</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-black/30 p-1">
        <button
          type="button"
          onClick={() => setIntent('seeker')}
          className={`rounded-lg py-2 text-xs font-extrabold transition ${
            intent === 'seeker'
              ? 'bg-gradient-to-b from-white to-[#FDF2DC] text-[#790F13] shadow-sm'
              : 'text-[#F8E5E5]/85 hover:text-white'
          }`}
        >
          Pencari Kost
        </button>
        <button
          type="button"
          onClick={() => setIntent('owner')}
          className={`rounded-lg py-2 text-xs font-extrabold transition ${
            intent === 'owner'
              ? 'bg-gradient-to-b from-white to-[#FDF2DC] text-[#790F13] shadow-sm'
              : 'text-[#F8E5E5]/85 hover:text-white'
          }`}
        >
          Pemilik Kost
        </button>
      </div>

      {intent === 'owner' && (
        <p className="rounded-xl border border-[#E8C589]/35 bg-[#E8C589]/15 px-3.5 py-2.5 text-xs text-[#FDF2DC] font-medium">
          Setelah akun dibuat, Anda langsung diarahkan ke formulir verifikasi Pemilik Kost agar dapat mengelola &amp; menayangkan properti.
        </p>
      )}

      {error && (
        <div className="rounded-xl border border-red-300/45 bg-red-950/60 px-4 py-3 text-xs font-semibold text-red-100">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div className="rounded-xl bg-white p-1 shadow-sm">
          <GoogleSignInButton
            mode="signup"
            disabled={loading}
            onSuccess={(loggedUser: SessionUser) => {
              setUser(loggedUser);
              toast({ title: `Akun ${loggedUser.nama || 'CariKostKita'} siap digunakan!`, kind: 'success' });
              const target =
                intent === 'owner' && !isOwnerRole(loggedUser.role)
                  ? '/app/profil?upgrade=owner'
                  : resolvePostLoginPath(loggedUser.role, null);
              window.location.assign(target);
            }}
            onError={(msg) => setError(msg)}
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-white/20" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#E8C589] whitespace-nowrap">
            atau daftar dengan email
          </span>
          <div className="h-px flex-1 bg-white/20" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-bold text-[#F8E5E5] mb-1">Nama Lengkap</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama sesuai KTP / panggilan"
            className="h-11 w-full rounded-xl border border-white/25 bg-white/95 px-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#E8C589] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E8C589]/35 transition"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#F8E5E5] mb-1">Alamat Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="h-11 w-full rounded-xl border border-white/25 bg-white/95 px-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#E8C589] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E8C589]/35 transition"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#F8E5E5] mb-1">No. HP / WhatsApp (Opsional)</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="08xxxxxxxxxx"
            className="h-11 w-full rounded-xl border border-white/25 bg-white/95 px-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#E8C589] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E8C589]/35 transition"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#F8E5E5] mb-1">Kata Sandi</label>
          <div className="relative">
            <input
              type={showPwd ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="h-11 w-full rounded-xl border border-white/25 bg-white/95 px-3.5 pr-10 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#E8C589] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E8C589]/35 transition"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label="Lihat kata sandi"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5C4E4B] hover:text-[#790F13]"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#F8E5E5] mb-1">Konfirmasi Kata Sandi</label>
          <div className="relative">
            <input
              type={showConfirmPwd ? 'text' : 'password'}
              required
              minLength={6}
              autoComplete="new-password"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              placeholder="Ulangi kata sandi"
              className="h-11 w-full rounded-xl border border-white/25 bg-white/95 px-3.5 pr-10 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#E8C589] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#E8C589]/35 transition"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPwd((v) => !v)}
              aria-label="Lihat konfirmasi kata sandi"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5C4E4B] hover:text-[#790F13]"
            >
              {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-white to-[#FDF2DC] text-sm font-extrabold text-[#790F13] shadow-md hover:brightness-95 disabled:opacity-50 transition"
        >
          <UserPlus className="h-4 w-4" />
          {loading ? 'Mendaftarkan...' : 'Buat Akun Sekarang'}
        </button>
      </form>

      <p className="text-center text-xs text-[#F8E5E5]/85">
        Sudah punya akun?{' '}
        <Link href="/login" className="font-extrabold text-[#E8C589] hover:underline">
          Masuk di sini
        </Link>
      </p>
    </AuthPageShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Memuat formulir pendaftaran..." />}>
      <RegisterFormInner />
    </Suspense>
  );
}
