import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Syarat & Ketentuan (Terms of Service) | CariKostKita',
  description: 'Syarat dan Ketentuan penggunaan aplikasi dan situs web CariKostKita.',
  alternates: { canonical: '/syarat-ketentuan' },
};

export { default } from '../terms/page';
