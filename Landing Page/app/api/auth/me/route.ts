import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  buildCookieOptions,
  getApiBaseUrl,
} from '@/lib/api-config';

export async function GET(request: NextRequest) {
  let token = request.cookies.get(ACCESS_COOKIE)?.value || null;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value || null;

  if (!token && !refreshToken) {
    return NextResponse.json({ authenticated: false, user: null }, { status: 200 });
  }

  const apiUrl = getApiBaseUrl();
  let newTokens: { access_token?: string; refresh_token?: string; expires_in?: number } | null = null;

  async function tryFetchProfile(bearer: string) {
    const res = await fetch(`${apiUrl}/api/v1/me/profile`, {
      headers: { Authorization: `Bearer ${bearer}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    return res;
  }

  let profileRes = token ? await tryFetchProfile(token).catch(() => null) : null;

  if ((!profileRes || profileRes.status === 401) && refreshToken) {
    try {
      const refRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: 'no-store',
      });
      if (refRes.ok) {
        newTokens = await refRes.json();
        if (newTokens?.access_token) {
          token = newTokens.access_token;
          profileRes = await tryFetchProfile(token).catch(() => null);
        }
      }
    } catch {
      // Ignore refresh failure
    }
  }

  if (!profileRes || !profileRes.ok) {
    const res = NextResponse.json({ authenticated: false, user: null }, { status: 200 });
    if (profileRes?.status === 401) {
      res.cookies.set(ACCESS_COOKIE, '', buildCookieOptions(0));
      res.cookies.set(REFRESH_COOKIE, '', buildCookieOptions(0));
    }
    return res;
  }

  const json = await profileRes.json().catch(() => ({}));
  const res = NextResponse.json(
    { authenticated: true, user: json?.data || null },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );

  if (newTokens?.access_token) {
    res.cookies.set(
      ACCESS_COOKIE,
      newTokens.access_token,
      buildCookieOptions(Number(newTokens.expires_in) || 60 * 60 * 24 * 30)
    );
  }
  if (newTokens?.refresh_token) {
    res.cookies.set(REFRESH_COOKIE, newTokens.refresh_token, buildCookieOptions(60 * 60 * 24 * 90));
  }
  return res;
}
