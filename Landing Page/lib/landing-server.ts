import { cache } from 'react';
import { getApiBaseUrl } from './api-config';

/**
 * Server-side access to the landing-page CMS content.
 *
 * The durable store (FastAPI -> Supabase) is the only source of truth. The
 * server HTML and the SEO tags must not lag behind an Admin save, so the read
 * is always uncached. The page itself is `force-dynamic`; React `cache()` only
 * deduplicates the read within one request.
 */
const rawUrl =
  process.env.NEXT_PUBLIC_CARIKOSTKITA_API_URL ||
  process.env.CARIKOSTKITA_API_URL ||
  'https://api.carikostkita.my.id';

export const publicApiUrl = (
  rawUrl.includes('carikostkitafastapi.vercel.app')
    ? 'https://api.carikostkita.my.id'
    : rawUrl
).replace(/\/+$/, '');

export const loadLandingSettings = cache(async (): Promise<Record<string, any> | null> => {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/public/settings`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const data = json?.data;
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
});

export const loadLandingAds = cache(async (): Promise<any[]> => {
  try {
    const res = await fetch(`${getApiBaseUrl()}/api/v1/public/settings/ads`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const data = json?.data;
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
});

export const readSetting = (
  settings: Record<string, any> | null,
  camel: string,
  snake: string,
  fallback = ''
): string => {
  if (!settings) return fallback;
  const value = settings[camel] ?? settings[snake];
  if (value === undefined || value === null) return fallback;
  const text = String(value).trim();
  if ((camel === 'supportEmail' || snake === 'support_email') && text === 'support@carikostkita.id') {
    return 'support@carikostkita.my.id';
  }
  if ((camel === 'address' || snake === 'office_address') && text === 'Jl. Soekarno Hatta No. 1, Pekanbaru, Riau') {
    return 'Pekanbaru, Riau, Indonesia';
  }
  return text;
};
