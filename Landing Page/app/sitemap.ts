import type { MetadataRoute } from 'next';
import { SITE_URL, getApiBaseUrl } from '@/lib/api-config';
import { buildKostSlug } from '@/lib/slug';
import type { KostItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths = [
    '',
    '/cari',
    '/tentang',
    '/cara-kerja',
    '/kontak',
    '/faq',
    '/kebijakan-privasi',
    '/syarat-ketentuan',
    '/privacy',
    '/terms',
  ];

  const now = new Date();
  const entries: MetadataRoute.Sitemap = staticPaths.map((path) => ({
    url: `${SITE_URL}${path || '/'}`,
    lastModified: now,
    changeFrequency: path === '' || path === '/cari' ? 'daily' : 'weekly',
    priority: path === '' ? 1.0 : path === '/cari' ? 0.9 : 0.7,
  }));

  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/kost?page=1&page_size=200`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const json = await res.json();
      const rows = Array.isArray(json?.data) ? (json.data as KostItem[]) : [];
      for (const item of rows) {
        entries.push({
          url: `${SITE_URL}/kost/${buildKostSlug(item)}`,
          lastModified: item.updated_at ? new Date(item.updated_at) : now,
          changeFrequency: 'daily',
          priority: 0.8,
        });
      }
    }
  } catch {
    // Keep static sitemap entries on transient API error
  }

  return entries;
}
