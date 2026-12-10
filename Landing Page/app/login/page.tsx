'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Eye, EyeOff, LogIn, MapPin, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { isAdminRole, isOwnerRole, normalizeMediaUrl, resolvePostLoginPath } from '@/lib/slug';
import { LoadingSpinner } from '@/components/ui/Primitives';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import type { SessionUser } from '@/lib/types';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const { setUser } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [transitionState, setTransitionState] = useState<{
    user: SessionUser;
    target: string;
    roleLabel: string;
  } | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    if (!transitionState) return;
    router.prefetch(transitionState.target);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delayMs = reduced ? 160 : 1050;
    const timer = window.setTimeout(() => {
      window.location.assign(transitionState.target);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [router, transitionState]);

  const completeSignIn = (loggedUser: SessionUser) => {
    setUser(loggedUser);
    setAvatarBroken(false);
    const target = resolvePostLoginPath(loggedUser.role, nextParam);
    const roleLabel = isAdminRole(loggedUser.role)
      ? 'Menyiapkan Panel Admin CariKostKita...'
      : isOwnerRole(loggedUser.role) || target.startsWith('/pemilik')
        ? 'Membuka Dashboard Pemilik Kost...'
        : 'Membuka Portal Pencari Kost...';
    toast({ title: `Selamat datang, ${loggedUser.nama || 'Pengguna'}!`, kind: 'success' });
    setTransitionState({ user: loggedUser, target, roleLabel });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
        credentials: 'same-origin',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.user) {
        setError(json?.detail || 'Email atau kata sandi salah.');
        return;
      }
      completeSignIn(json.user as SessionUser);
    } catch {
      setError('Gagal terhubung ke server. Coba lagi sebentar.');
    } finally {
      setLoading(false);
    }
  };

  if (transitionState) {
    const avatarSrc = !avatarBroken ? normalizeMediaUrl(transitionState.user.avatar_url) : null;
    const initial = (transitionState.user.nama || transitionState.user.email || 'C')
      .slice(0, 1)
      .toUpperCase();
    return (
      <AuthPageShell>
        <div
          role="status"
          aria-live="polite"
          className="ckk-login-portal-in py-4 text-center space-y-5"
        >
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            <span
              aria-hidden="true"
              className="ckk-portal-ring absolute inset-0 rounded-full border-2 border-[#E8C589]/75 border-t-white"
            />
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={transitionState.user.nama || 'Profil'}
                referrerPolicy="no-referrer"
                onError={() => setAvatarBroken(true)}
                className="relative z-10 h-20 w-20 rounded-full object-cover border-2 border-[#E8C589] bg-white shadow-lg"
              />
            ) : (
              <span className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#E8C589] bg-gradient-to-br from-[#E8C589] to-[#C58B39] text-2xl font-extrabold text-[#261B19] shadow-lg">
                {initial}
              </span>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 z-20 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#520A0D] bg-emerald-500 text-white shadow-md">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-[#E8C589]/40 bg-white/10 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#E8C589]">
              <Sparkles className="h-3.5 w-3.5" />
              Sesi Terkonfirmasi
            </p>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">
              Selamat datang, {transitionState.user.nama || 'Pengguna'}!
            </h1>
            <p className="text-sm text-[#F8E5E5]/90">{transitionState.roleLabel}</p>
          </div>

          <div className="mx-auto max-w-xs space-y-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div className="ckk-portal-progress h-full rounded-full bg-gradient-to-r from-[#E8C589] via-white to-[#E8C589]" />
            </div>
            <p className="text-xs font-semibold text-[#E8C589]/85">
              Menyinkronkan profil, favorit &amp; percakapan...
            </p>
          </div>
        </div>
      </AuthPageShell>
    );
  }

  const welcomeAside = (
    <>
      <div className="space-y-3 lg:space-y-5">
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
              Selamat Datang Kembali
            </h1>
            <p className="text-xs lg:hidden text-[#F8E5E5]/90 truncate">
              Masuk untuk akses favorit, chat &amp; aplikasi Android.
            </p>
          </div>
        </div>

        <p className="hidden lg:block text-sm text-[#F8E5E5]/90 leading-relaxed max-w-md">
          Masuk ke satu akun CariKostKita Anda yang tersinkron langsung antara portal web dan aplikasi Android untuk memantau kost favorit, survei, dan percakapan dengan pemilik.
        </p>

        <ul className="hidden lg:flex flex-col gap-3 pt-1 text-sm text-[#F8E5E5]/95">
          <li className="flex items-start gap-2.5">
            <MapPin className="h-4 w-4 shrink-0 text-[#E8C589] mt-0.5" />
            <span>Pencarian peta interaktif &amp; kost strategis dekat kampus Pekanbaru</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Smartphone className="h-4 w-4 shrink-0 text-[#E8C589] mt-0.5" />
            <span>Favorit, Roommate &amp; riwayat chat langsung tersinkron ke Android v1.0</span>
          </li>
          <li className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#E8C589] mt-0.5" />
            <span>Pengajuan survei &amp; sewa langsung ke pemilik sah tanpa komisi</span>
          </li>
        </ul>
      </div>

      <p className="hidden lg:block pt-6 border-t border-white/15 text-xs font-semibold text-[#E8C589]/90">
        Satu akun untuk Pencari Kost &amp; Dashboard Pemilik Properti.
      </p>
    </>
  );

  return (
    <AuthPageShell splitAside={welcomeAside}>
      <div className="hidden lg:block space-y-1">
        <h2 className="text-xl font-extrabold text-[#261B19] tracking-tight">
          Masuk ke Akun Anda
        </h2>
        <p className="text-xs text-[#6A5D5A]">
          Gunakan Google Sign-In atau email yang terdaftar di CariKostKita.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800"
        >
          {error}
        </div>
      )}

      <div className="space-y-2 sm:space-y-2.5">
        <div className="rounded-xl border border-[#E8E0D5] bg-white p-0.5 shadow-sm">
          <GoogleSignInButton
            mode="signin"
            disabled={loading}
            onSuccess={completeSignIn}
            onError={(msg) => setError(msg)}
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E8E0D5]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#6A5D5A] whitespace-nowrap">
            atau masuk dengan email
          </span>
          <div className="h-px flex-1 bg-[#E8E0D5]" />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5 sm:space-y-3">
        <div>
          <label htmlFor="login-email" className="block text-xs font-bold text-[#5C4E4B] mb-1">
            Alamat Email
          </label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="login-password" className="block text-xs font-bold text-[#5C4E4B]">
              Kata Sandi
            </label>
            <Link href="/forgot-password" className="text-xs font-bold text-[#790F13] hover:underline">
              Lupa kata sandi?
            </Link>
          </div>
          <div className="relative">
            <input
              id="login-password"
              type={showPwd ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="h-10 sm:h-11 w-full rounded-xl border border-[#D8CEBF] bg-white px-3.5 pr-11 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              aria-label="Lihat kata sandi"
              className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center text-[#5C4E4B] hover:text-[#790F13]"
            >
              {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] text-sm font-extrabold text-white shadow-sm hover:bg-[#5F0C0F] disabled:opacity-50 transition"
        >
          <LogIn className="h-4 w-4" />
          {loading ? 'Memeriksa Akun...' : 'Masuk Sekarang'}
        </button>
      </form>

      <p className="text-center text-xs text-[#5C4E4B]">
        Belum punya akun?{' '}
        <Link href="/register" className="font-extrabold text-[#790F13] hover:underline">
          Daftar Akun Baru
        </Link>
      </p>
    </AuthPageShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Memuat halaman masuk..." />}>
      <LoginFormInner />
    </Suspense>
  );
}
