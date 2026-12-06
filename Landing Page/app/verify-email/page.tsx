'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ArrowRight } from 'lucide-react';

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const [isOwnerIntent, setIsOwnerIntent] = useState(
    () => searchParams.get('intent') === 'owner'
  );

  useEffect(() => {
    if (searchParams.get('intent') === 'owner') {
      setIsOwnerIntent(true);
      return;
    }
    try {
      if (sessionStorage.getItem('ckk_pending_intent') === 'owner') {
        setIsOwnerIntent(true);
      }
    } catch {
      // Ignore storage unavailability
    }
  }, [searchParams]);

  const loginHref = isOwnerIntent
    ? `/login?next=${encodeURIComponent('/app/profil?upgrade=owner')}`
    : '/login';

  return (
    <div className="min-h-screen bg-[#FCFAF5] text-[#261B19] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-[#E8E0D5] bg-white p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-extrabold">Verifikasi Email Akun</h1>
        <p className="text-sm text-[#5C4E4B] leading-relaxed">
          {isOwnerIntent
            ? 'Silakan cek kotak masuk/spam Anda untuk verifikasi email, lalu masuk untuk langsung mengajukan aktivasi akun Pemilik Kost.'
            : 'Pendaftaran native CariKostKita langsung mengaktifkan akun Anda. Jika Anda mendaftar melalui tautan verifikasi email, silakan cek kotak masuk/spam Anda lalu masuk melalui halaman Login.'}
        </p>
        <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href={loginHref}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
          >
            Masuk Sekarang
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8CEBF] px-5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA]"
          >
            Ke Beranda
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FCFAF5]" />}>
      <VerifyEmailInner />
    </Suspense>
  );
}
