'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { UserPlus, Eye, EyeOff, Building2, HeartHandshake, ShieldCheck } from 'lucide-react';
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

  const welcomeAside = (
    <>
      <div className="space-y-3 lg:space-y-4">
        <div className="flex items-center gap-3">
          <img
            src="/icon.png"
            alt="CariKostKita"
            className="h-10 w-10 lg:h-12 lg:w-12 shrink-0 rounded-xl border border-white/30 bg-white object-cover shadow-sm"
          />
          <div className="min-w-0">
            <span className="hidden lg:inline-block rounded-full border border-[#E8C589]/40 bg-white/10 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-[#E8C589] mb-1">
              CariKostKita Pekanbaru
            </span>
            <h1 className="text-lg sm:text-xl lg:text-3xl font-extrabold text-white leading-tight tracking-tight">
              Buat Akun Baru
            </h1>
            <p className="text-xs lg:hidden text-[#F8E5E5]/90 truncate">
              Terhubung otomatis ke Portal Web &amp; Aplikasi Android.
            </p>
          </div>
        </div>

        <p className="hidden lg:block text-sm text-[#F8E5E5]/90 leading-relaxed max-w-md">
          Daftar sekali untuk mengakses portal web CariKostKita sekaligus aplikasi Android. Pilih peran Pencari Kost atau Pemilik Kost sesuai kebutuhan Anda.
        </p>

        <ul className="hidden lg:flex flex-col gap-3 pt-1 text-sm text-[#F8E5E5]/95">
          <li className="flex items-start gap-2.5">
            <HeartHandshake className="h-4 w-4 shrink-0 text-[#E8C589] mt-0.5" />
            <span>Simpan kost favorit, ajukan survei &amp; fitur Roommate</span>
          </li>
          <li className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#E8C589] mt-0.5" />
            <span>Terhubung langsung ke pemilik sah tanpa biaya perantara</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Building2 className="h-4 w-4 shrink-0 text-[#E8C589] mt-0.5" />
            <span>Kelola kamar, penyewa &amp; verifikasi properti bagi pemilik</span>
          </li>
        </ul>
      </div>

      <p className="hidden lg:block pt-5 border-t border-white/15 text-xs font-semibold text-[#E8C589]/90">
        Gratis mendaftar — data akun otomatis sinkron ke Android v1.0.
      </p>
    </>
  );

  return (
    <AuthPageShell splitAside={welcomeAside}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="hidden lg:block">
          <h2 className="text-xl font-extrabold text-[#261B19] tracking-tight">
            Daftar Akun CariKostKita
          </h2>
          <p className="text-xs text-[#6A5D5A]">
            Gunakan Google Sign-Up atau lengkapi formulir di bawah ini.
          </p>
        </div>

        <div className="grid w-full lg:w-auto grid-cols-2 gap-1 rounded-xl border border-[#E8E0D5] bg-[#EFE8DC] p-1">
          <button
            type="button"
            onClick={() => setIntent('seeker')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              intent === 'seeker'
                ? 'bg-[#790F13] text-white shadow-sm'
                : 'text-[#5C4E4B] hover:text-[#261B19]'
            }`}
          >
            Pencari Kost
          </button>
          <button
            type="button"
            onClick={() => setIntent('owner')}
            className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
              intent === 'owner'
                ? 'bg-[#790F13] text-white shadow-sm'
                : 'text-[#5C4E4B] hover:text-[#261B19]'
            }`}
          >
            Pemilik Kost
          </button>
        </div>
      </div>

      {intent === 'owner' && (
        <p className="rounded-xl border border-[#790F13]/25 bg-[#FDF2F2] px-3 py-2 text-xs text-[#790F13] font-semibold">
          Setelah akun dibuat, Anda diarahkan ke verifikasi Pemilik Kost untuk menayangkan properti.
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800"
        >
          {error}
        </div>
      )}

      <div className="space-y-2">
        <div className="rounded-xl border border-[#E8E0D5] bg-white p-0.5 shadow-sm">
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
          <div className="h-px flex-1 bg-[#E8E0D5]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#6A5D5A] whitespace-nowrap">
            atau daftar dengan email
          </span>
          <div className="h-px flex-1 bg-[#E8E0D5]" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2 sm:space-y-2.5">
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              Nama Lengkap
            </label>
            <input
              id="reg-name"
              type="text"
              required
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama Anda"
              className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
            />
          </div>

          <div>
            <label htmlFor="reg-phone" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              No. HP <span className="font-normal text-[#6A5D5A]">(Opsional)</span>
            </label>
            <input
              id="reg-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08xxxxxxxxxx"
              className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
            />
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-xs font-bold text-[#5C4E4B] mb-1">
            Alamat Email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <div>
            <label htmlFor="reg-password" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              Kata Sandi
            </label>
            <div className="relative">
              <input
                id="reg-password"
                type={showPwd ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 karakter"
                className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3 pr-9 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                aria-label="Lihat kata sandi"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center text-[#5C4E4B] hover:text-[#790F13]"
              >
                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="reg-confirm" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              Konfirmasi Sandi
            </label>
            <div className="relative">
              <input
                id="reg-confirm"
                type={showConfirmPwd ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="Ulangi sandi"
                className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3 pr-9 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPwd((v) => !v)}
                aria-label="Lihat konfirmasi kata sandi"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center text-[#5C4E4B] hover:text-[#790F13]"
              >
                {showConfirmPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] text-sm font-extrabold text-white shadow-sm hover:bg-[#5F0C0F] disabled:opacity-50 transition"
        >
          <UserPlus className="h-4 w-4" />
          {loading ? 'Mendaftarkan...' : 'Buat Akun Sekarang'}
        </button>
      </form>

      <p className="text-center text-xs text-[#5C4E4B]">
        Sudah punya akun?{' '}
        <Link href="/login" className="font-extrabold text-[#790F13] hover:underline">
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
