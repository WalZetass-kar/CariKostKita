import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Kebijakan Privasi (Privacy Policy) | CariKostKita',
  description:
    'Kebijakan Privasi aplikasi CariKostKita mengenai pengumpulan, penggunaan, dan perlindungan data pengguna sesuai standar privasi Google dan peraturan yang berlaku.',
  alternates: { canonical: '/kebijakan-privasi' },
};

export { default } from '../privacy/page';
