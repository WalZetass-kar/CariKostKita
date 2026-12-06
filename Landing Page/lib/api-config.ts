export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://carikostkita.my.id'
).replace(/\/+$/, '');

export const GOOGLE_CLIENT_ID = (
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  '905816170776-ddlv291umfne4np0o6s1tv1tnkhcgs65.apps.googleusercontent.com'
).trim();

function normalizeApiUrl(raw: string): string {
  const normalized = raw.includes('carikostkitafastapi.vercel.app')
    ? 'https://api.carikostkita.my.id'
    : raw;
  return normalized.replace(/\/+$/, '');
}

export function getApiBaseUrl(): string {
  const raw =
    process.env.CARIKOSTKITA_API_URL ||
    process.env.NEXT_PUBLIC_CARIKOSTKITA_API_URL ||
    'https://api.carikostkita.my.id';
  return normalizeApiUrl(raw);
}

export function getWsBaseUrl(): string {
  // Always derive browser-reachable WebSocket base URL from NEXT_PUBLIC_CARIKOSTKITA_API_URL,
  // never internal Docker service URLs like CARIKOSTKITA_API_URL=http://api:8000.
  const api = normalizeApiUrl(
    process.env.NEXT_PUBLIC_CARIKOSTKITA_API_URL || 'https://api.carikostkita.my.id'
  );
  if (api.startsWith('https://')) return `wss://${api.slice('https://'.length)}`;
  if (api.startsWith('http://')) return `ws://${api.slice('http://'.length)}`;
  return 'wss://api.carikostkita.my.id';
}

export const ACCESS_COOKIE = 'ckk_access_token';
export const REFRESH_COOKIE = 'ckk_refresh_token';

export function buildCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  };
}
