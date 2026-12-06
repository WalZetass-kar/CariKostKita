import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/api-config';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/cari', '/kost/', '/tentang', '/cara-kerja', '/kontak', '/faq', '/privacy', '/terms', '/kebijakan-privasi', '/syarat-ketentuan'],
        disallow: ['/api/', '/admin/', '/pemilik/', '/app/', '/offline'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
