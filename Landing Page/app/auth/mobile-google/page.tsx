'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ExternalLink, ShieldCheck, Smartphone } from 'lucide-react';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import { GoogleSignInButton } from '@/components/auth/GoogleSignInButton';
import { LoadingSpinner } from '@/components/ui/Primitives';

const DEFAULT_CALLBACK = 'carikostkita://login-callback';

function MobileGoogleInner() {
  const searchParams = useSearchParams();
  const rawRedirect = (searchParams.get('redirect_to') || '').trim();
  const safeRedirect = rawRedirect === DEFAULT_CALLBACK ? DEFAULT_CALLBACK : DEFAULT_CALLBACK;

  const [error, setError] = useState('');
  const [completed, setCompleted] = useState<{
    callbackUrl: string;
    email: string;
    name: string;
  } | null>(null);

  const handleMobileCredential = async (idToken: string) => {
    setError('');
    const res = await fetch('/api/auth/google-mobile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id_token: idToken, redirect_to: safeRedirect }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.callback_url) {
      setError(json?.detail || 'Gagal memverifikasi akun Google. Silakan coba lagi.');
      return;
    }

    const result = {
      callbackUrl: String(json.callback_url),
      email: String(json.email || ''),
      name: String(json.name || ''),
    };
    setCompleted(result);
    window.location.assign(result.callbackUrl);
  };

  return (
    <AuthPageShell>
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#790F13]/10 text-[#790F13] border border-[#E8C589]">
          <Smartphone className="h-6 w-6" />
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-extrabold text-[#261B19] tracking-tight">
            Login Google CariKostKita
          </h1>
          <p className="text-xs text-[#6A5D5A] leading-relaxed">
            Pilih akun Google Anda di bawah ini untuk langsung masuk ke aplikasi Android CariKostKita.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs font-semibold text-red-800"
          >
            {error}
          </div>
        )}

        {completed ? (
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 p-4 text-left">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-emerald-950">
                  Akun Google Terverifikasi
                </p>
                <p className="text-xs text-emerald-800 truncate">
                  {completed.name ? `${completed.name} (${completed.email})` : completed.email}
                </p>
              </div>
            </div>

            <a
              href={completed.callbackUrl}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#5E0B0E] transition"
            >
              <span>Buka Aplikasi CariKostKita</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-xl border border-[#E8E0D5] bg-white p-1 shadow-sm">
              <GoogleSignInButton
                mode="signin"
                onCredential={handleMobileCredential}
                onError={(msg) => setError(msg)}
              />
            </div>

            <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#6A5D5A]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#790F13]" />
              <span>Terhubung aman dengan server autentikasi CariKostKita</span>
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-[#E8E0D5]">
          <a
            href="carikostkita://login"
            className="inline-flex min-h-[40px] items-center justify-center text-xs font-bold text-[#790F13] hover:underline"
          >
            Kembali ke Aplikasi (Login Email &amp; Password)
          </a>
        </div>
      </div>
    </AuthPageShell>
  );
}

export default function MobileGoogleAuthPage() {
  return (
    <Suspense
      fallback={
        <AuthPageShell>
          <div className="flex min-h-[220px] items-center justify-center">
            <LoadingSpinner label="Menyiapkan Login Google..." />
          </div>
        </AuthPageShell>
      }
    >
      <MobileGoogleInner />
    </Suspense>
  );
}
