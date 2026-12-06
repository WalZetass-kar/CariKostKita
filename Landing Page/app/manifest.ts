import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CariKostKita — Platform Pencarian & Pengelolaan Kost',
    short_name: 'CariKostKita',
    description:
      'Temukan kost terverifikasi, chat langsung pemilik, booking kamar, dan kelola properti kost di seluruh Indonesia.',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FCFAF5',
    theme_color: '#790F13',
    lang: 'id',
    categories: ['lifestyle', 'business', 'navigation'],
    icons: [
      {
        src: '/icon.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/custom-icon.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
