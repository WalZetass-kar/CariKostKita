import type { Metadata } from 'next';
import React from 'react';

export const metadata: Metadata = {
  title: 'FAQ | CariKostKita',
  description:
    'Jawaban lengkap mengenai pencarian kost, akun terpadu Web & Android, verifikasi properti, dan booking di CariKostKita.',
  alternates: { canonical: '/faq' },
};

export default function FaqLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
